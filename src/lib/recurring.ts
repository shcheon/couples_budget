/**
 * 정기수입/정기지출 — 매달 들어오고 나가는 돈의 목록 (자동 등록은 하지 않는다).
 *
 * 저장: 가계부마다 localStorage(`rb_recurring:<가계부 id>`)에 먼저 남기고,
 * DB 표 `recurring_items`(supabase/recurring_items.sql)가 있으면 그쪽과 맞춘다.
 * - DB 에 행이 있으면 DB 가 기준(다른 기기 수정 반영), localStorage 를 덮는다.
 * - DB 가 비어 있고 처음 여는 가계부면 노션에서 가져온 초기 데이터
 *   (src/data/recurring.ts)를 localStorage 에 넣고 DB 에도 올린다.
 *   다 지운 뒤 다시 살아나지 않게 DB 에 표시 행(`__seeded__`)을 함께 남긴다.
 * - DB 표가 아직 없으면(SQL 미실행) 이 기기 localStorage 만으로 동작한다.
 */

import { BONUS_SEED, RECURRING_SEED } from '../data/recurring';
import { supabase } from './supabase';

export type RecurringKind = 'income' | 'expense';

export interface RecurringItem {
  id: string;
  /** 승현 · 세린 · 공용 (직접 적은 이름도 허용) */
  name: string;
  /** 용도 (월급 · 휴대폰 요금 …) */
  purpose: string;
  kind: RecurringKind;
  /** 원 단위, 항상 0 이상 — 수입/지출은 kind 로 가른다 */
  amount: number;
  year: number;
  /** 매월 며칠 (1~31, 모르면 null) */
  day: number | null;
  /** true=매월 정기 항목, false=비정기 수입(보너스) */
  regular: boolean;
  /** true=이체현황 전용 항목 — 월간 정기수입/지출·연간 합계와 따로 둔다 */
  transfer?: boolean;
  /** 목록에서 끌어 바꾼 순서 (같은 연도·정기/비정기 안에서). 없으면 수입 먼저·이름순 */
  sortOrder?: number | null;
}

export const RECURRING_PEOPLE = ['승현', '세린', '공용'] as const;

const TABLE = 'recurring_items';
const SEED_MARKER = '__seeded__';
const BONUS_MARKER = '__bonus_seeded__';
/* 2027년 월간 정기 항목을 이체현황으로 한 번 복사했다는 표시 */
const TRANSFER_2027_MARKER = '__transfer_2027_copied__';
const localKey = (ledgerId: string) => `rb_recurring:${ledgerId}`;
const bonusLocalKey = (ledgerId: string) => `rb_recurring_bonus_seeded:${ledgerId}`;
const transfer2027LocalKey = (ledgerId: string) => `rb_recurring_transfer_2027:${ledgerId}`;

function normalize(raw: unknown): RecurringItem | null {
  const row = (raw ?? {}) as Record<string, unknown>;
  const id = String(row.id ?? '').trim();
  const name = String(row.name ?? '').trim();
  const purpose = String(row.purpose ?? '').trim();
  const year = Number(row.year);
  if (!id || id.startsWith('__') || !name || !purpose || !Number.isFinite(year)) return null;
  const day = Number(row.day);
  return {
    id,
    name: name.slice(0, 20),
    purpose: purpose.slice(0, 80),
    kind: row.kind === 'income' ? 'income' : 'expense',
    amount: Math.max(0, Math.round(Number(row.amount) || 0)),
    year: Math.round(year),
    day: Number.isFinite(day) && day >= 1 && day <= 31 ? Math.round(day) : null,
    regular: row.regular !== false,
    transfer: row.transfer === true,
    sortOrder: (() => {
      const value = Number(row.sortOrder ?? row.sort_order);
      return row.sortOrder == null && row.sort_order == null
        ? null
        : Number.isFinite(value)
          ? value
          : null;
    })(),
  };
}

/**
 * 정기 먼저, 그다음 비정기. 같은 연도·종류 안에서는 끌어 바꾼 순서(sortOrder)를
 * 따르고, 순서가 없는 항목끼리는 수입 먼저·이름·용도 순으로 둔다.
 */
export function sortRecurring(items: readonly RecurringItem[]): RecurringItem[] {
  const group = (item: RecurringItem) => (item.transfer ? 1 : item.regular ? 0 : 2);
  return [...items].sort((a, b) => {
    if (group(a) !== group(b)) return group(a) - group(b);
    if (a.year === b.year) {
      const ao = a.sortOrder ?? null;
      const bo = b.sortOrder ?? null;
      if (ao !== null && bo !== null && ao !== bo) return ao - bo;
      if (ao !== null && bo === null) return -1;
      if (ao === null && bo !== null) return 1;
    }
    return (
      (a.kind === b.kind ? 0 : a.kind === 'income' ? -1 : 1) ||
      a.name.localeCompare(b.name, 'ko') ||
      a.purpose.localeCompare(b.purpose, 'ko')
    );
  });
}

function readLocal(ledgerId: string): RecurringItem[] | null {
  try {
    const raw = window.localStorage.getItem(localKey(ledgerId));
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.map(normalize).filter((item): item is RecurringItem => item !== null);
  } catch {
    return null;
  }
}

function writeLocal(ledgerId: string, items: readonly RecurringItem[]): void {
  try {
    window.localStorage.setItem(localKey(ledgerId), JSON.stringify(items));
  } catch {
    /* 저장이 막힌 브라우저에서는 이번 화면에서만 기억한다 */
  }
}

const toRow = (ledgerId: string, item: RecurringItem) => ({
  ledger_id: ledgerId,
  id: item.id,
  name: item.name,
  purpose: item.purpose,
  kind: item.kind,
  amount: item.amount,
  year: item.year,
  day: item.day,
  regular: item.regular,
  transfer: item.transfer === true,
  sort_order: item.sortOrder ?? null,
});

/**
 * 행 올리기 — sort_order 칸이 아직 없는 표(SQL 미실행)면 그 칸만 빼고 다시 올려
 * 항목 자체는 저장되게 한다. 순서 값은 기기 저장에 남아 있고, 칸이 생긴 뒤
 * 다음 저장부터 DB에도 함께 올라간다.
 * transfer 칸이 없으면 이체 항목은 올리지 않는다 — 칸을 빼고 올리면 월간
 * 정기 항목으로 섞여 버리므로, 기기에만 두고 synced=false 로 알린다.
 * 칸이 생긴 뒤 처음 열 때 loadRecurring 이 기기에 있던 이체 항목을 올린다.
 */
async function upsertRows(rows: ReturnType<typeof toRow>[]): Promise<boolean> {
  const { error } = await supabase.from(TABLE).upsert(rows, { onConflict: 'ledger_id,id' });
  if (!error) return true;
  const stripped = rows.map(({ sort_order: _sortOrder, ...rest }) => rest);
  const retry = await supabase.from(TABLE).upsert(stripped, { onConflict: 'ledger_id,id' });
  if (!retry.error) return true;
  const plain = rows
    .filter((row) => !row.transfer)
    .map(({ sort_order: _sortOrder, transfer: _transfer, ...rest }) => rest);
  if (plain.length === 0) return false;
  const retry2 = await supabase.from(TABLE).upsert(plain, { onConflict: 'ledger_id,id' });
  /* 이체 항목이 섞여 있었으면 그건 못 올린 것이라 false */
  return !retry2.error && plain.length === rows.length;
}

/**
 * 기기 저장(localStorage)에 남아 있는 목록을 기다리지 않고 바로 꺼낸다.
 * 화면이 이걸 먼저 보여 주고, DB 값은 loadRecurring 이 오면 갈아 끼운다 —
 * DB 응답을 기다리는 동안 숫자가 0으로 늦게 뜨지 않게.
 * 남아 있는 게 없으면 null (게스트는 초기 데이터가 곧바로 기준이라 그걸 준다).
 */
export function peekRecurringLocal(ledgerId: string, localOnly = false): RecurringItem[] | null {
  const local = readLocal(ledgerId);
  if (local !== null) return sortRecurring(local);
  return localOnly ? sortRecurring([...RECURRING_SEED, ...BONUS_SEED]) : null;
}

export interface RecurringLoad {
  items: RecurringItem[];
  /** DB 표와 맞췄는지 — false 면 이 기기에만 저장 중(SQL 미실행·오프라인 등) */
  synced: boolean;
}

const markerRow = (ledgerId: string, id: string) => ({
  ledger_id: ledgerId,
  id,
  name: '',
  purpose: '',
  kind: 'expense' as const,
  amount: 0,
  year: 0,
  day: null,
  regular: true,
  transfer: false,
  sort_order: null,
});

/** 비정기 수입 초기 데이터 중 아직 없는 것만 골라 붙인다 (이미 지운 건 표시 행이 막는다) */
function withBonusSeed(items: RecurringItem[]): { items: RecurringItem[]; added: RecurringItem[] } {
  const ids = new Set(items.map((item) => item.id));
  const added = BONUS_SEED.filter((item) => !ids.has(item.id));
  return { items: [...items, ...added], added };
}

function bonusSeededLocal(ledgerId: string): boolean {
  try {
    return window.localStorage.getItem(bonusLocalKey(ledgerId)) === '1';
  } catch {
    return false;
  }
}

function markBonusSeededLocal(ledgerId: string): void {
  try {
    window.localStorage.setItem(bonusLocalKey(ledgerId), '1');
  } catch {
    /* 무시 */
  }
}

function transfer2027CopiedLocal(ledgerId: string): boolean {
  try {
    return window.localStorage.getItem(transfer2027LocalKey(ledgerId)) === '1';
  } catch {
    return false;
  }
}

function markTransfer2027CopiedLocal(ledgerId: string): void {
  try {
    window.localStorage.setItem(transfer2027LocalKey(ledgerId), '1');
  } catch {
    /* 무시 */
  }
}

/**
 * 2027년 월간 정기 항목을 이체현황 항목으로 복사한다 (한 번만 — 표시 행이 막는다).
 * 이미 같은 이름·용도·수입/지출·금액의 이체 항목이 있으면 그만큼 빼고 복사해
 * 중복이 생기지 않게 하고, 복사본 id 는 원본 id 로 고정해 다른 기기에서
 * 다시 복사해도 같은 행으로 합쳐진다. 월간 원본은 그대로 둔다.
 */
function withTransfer2027Copy(items: RecurringItem[]): {
  items: RecurringItem[];
  added: RecurringItem[];
  sourceCount: number;
} {
  const source = sortRecurring(
    items.filter(
      (item) => item.year === 2027 && item.regular && !item.transfer && item.name !== '공용',
    ),
  );
  if (source.length === 0) return { items, added: [], sourceCount: 0 };
  const signature = (item: RecurringItem) =>
    `${item.name}|${item.purpose}|${item.kind}|${item.amount}`;
  const existing = new Map<string, number>();
  for (const item of items) {
    if (item.year === 2027 && item.transfer) {
      existing.set(signature(item), (existing.get(signature(item)) ?? 0) + 1);
    }
  }
  const ids = new Set(items.map((item) => item.id));
  const base =
    items
      .filter((item) => item.year === 2027 && item.transfer && item.sortOrder != null)
      .reduce((max, item) => Math.max(max, item.sortOrder as number), -10) + 10;
  const added: RecurringItem[] = [];
  source.forEach((item, index) => {
    const left = existing.get(signature(item)) ?? 0;
    if (left > 0) {
      existing.set(signature(item), left - 1);
      return;
    }
    const id = `transfer-2027-${item.id}`;
    if (ids.has(id)) return;
    added.push({
      ...item,
      id,
      regular: true,
      transfer: true,
      sortOrder: base + index * 10,
    });
  });
  return { items: [...items, ...added], added, sourceCount: source.length };
}

/** 기기 저장만 쓰는 경로(게스트·DB 연결 실패)에서의 2027 이체 복사 — 기기 표시로 한 번만 */
function withLocalTransfer2027Copy(ledgerId: string, items: RecurringItem[]): RecurringItem[] {
  if (transfer2027CopiedLocal(ledgerId)) return items;
  const copied = withTransfer2027Copy(items);
  if (copied.sourceCount > 0) markTransfer2027CopiedLocal(ledgerId);
  return copied.items;
}

/**
 * 목록 불러오기. DB 가 기준이고, DB 가 비어 있으면 초기 데이터(또는 이 기기에
 * 남아 있던 목록)를 DB 에 올려 맞춘다. 비정기 수입 초기 데이터는 표시 행
 * (`__bonus_seeded__`)이 없을 때 한 번만 붙여, 기존 사용자에게도 들어가고
 * 지운 뒤에는 다시 살아나지 않는다. 쓰기 권한이 없으면 올리지 않고 보기만 한다.
 */
export async function loadRecurring(
  ledgerId: string,
  canWrite: boolean,
  localOnly = false,
): Promise<RecurringLoad> {
  const local = readLocal(ledgerId);
  if (localOnly) {
    /* 게스트 모드 — DB를 건드리지 않고 이 기기 저장만 쓴다 */
    let items = local ?? [...RECURRING_SEED, ...BONUS_SEED];
    if (local !== null && !bonusSeededLocal(ledgerId)) items = withBonusSeed(items).items;
    items = withLocalTransfer2027Copy(ledgerId, items);
    writeLocal(ledgerId, items);
    markBonusSeededLocal(ledgerId);
    return { items: sortRecurring(items), synced: true };
  }
  let { data, error } = await supabase
    .from(TABLE)
    .select('id,name,purpose,kind,amount,year,day,regular,transfer,sort_order')
    .eq('ledger_id', ledgerId);
  if (error) {
    /* 칸이 아직 없는 표(SQL 미실행)면 있는 칸만으로 다시 읽는다 —
       transfer·sort_order·regular 순으로 하나씩 빼 본다 */
    for (const columns of [
      'id,name,purpose,kind,amount,year,day,regular,transfer',
      'id,name,purpose,kind,amount,year,day,regular,sort_order',
      'id,name,purpose,kind,amount,year,day,regular',
      'id,name,purpose,kind,amount,year,day',
    ]) {
      const retry = await supabase.from(TABLE).select(columns).eq('ledger_id', ledgerId);
      if (!retry.error) {
        data = retry.data as unknown as typeof data;
        error = null;
        break;
      }
    }
  }
  if (error) {
    let items = local ?? [...RECURRING_SEED, ...BONUS_SEED];
    if (local !== null && !bonusSeededLocal(ledgerId)) items = withBonusSeed(items).items;
    items = withLocalTransfer2027Copy(ledgerId, items);
    writeLocal(ledgerId, items);
    markBonusSeededLocal(ledgerId);
    return { items: sortRecurring(items), synced: false };
  }
  const rows = Array.isArray(data) ? data : [];
  const seeded = rows.some((row) => String((row as { id?: unknown }).id) === SEED_MARKER);
  const bonusSeeded = rows.some((row) => String((row as { id?: unknown }).id) === BONUS_MARKER);
  const transfer2027Copied = rows.some(
    (row) => String((row as { id?: unknown }).id) === TRANSFER_2027_MARKER,
  );
  const localOrder = new Map(
    (local ?? [])
      .filter((item) => item.sortOrder != null)
      .map((item) => [item.id, item.sortOrder as number]),
  );
  const remote = rows
    .map(normalize)
    .filter((item): item is RecurringItem => item !== null)
    .map((item) =>
      item.sortOrder == null && localOrder.has(item.id)
        ? { ...item, sortOrder: localOrder.get(item.id) }
        : item,
    );
  if (seeded || remote.length > 0) {
    let items = remote;
    let synced = true;
    /* 기기에만 있던 이체 항목(transfer 칸이 생기기 전에 넣은 것)은 DB 값에
       덮여 사라지지 않게 붙이고, 쓸 수 있으면 그 자리에서 DB에도 올린다 */
    const remoteIds = new Set(remote.map((item) => item.id));
    const localTransfer = (local ?? []).filter(
      (item) => item.transfer && !remoteIds.has(item.id),
    );
    if (localTransfer.length > 0) {
      items = [...items, ...localTransfer];
      if (canWrite) {
        synced = await upsertRows(localTransfer.map((item) => toRow(ledgerId, item)));
      } else {
        synced = false;
      }
    }
    if (!bonusSeeded) {
      const merged = withBonusSeed(items);
      items = merged.items;
      if (canWrite) {
        const ok = await upsertRows([
          markerRow(ledgerId, BONUS_MARKER),
          ...merged.added.map((item) => toRow(ledgerId, item)),
        ]);
        synced = synced && ok;
      }
    }
    /* 2027년 월간 정기 항목을 이체현황으로 한 번 복사한다 — 표시 행이 있으면
       이미 복사한 것이니, 복사본을 지워도 다시 살아나지 않는다 */
    if (!transfer2027Copied && canWrite) {
      const copied = withTransfer2027Copy(items);
      if (copied.sourceCount > 0) {
        items = copied.items;
        const ok = await upsertRows([
          markerRow(ledgerId, TRANSFER_2027_MARKER),
          ...copied.added.map((item) => toRow(ledgerId, item)),
        ]);
        synced = synced && ok;
        if (ok) markTransfer2027CopiedLocal(ledgerId);
      }
    }
    writeLocal(ledgerId, items);
    markBonusSeededLocal(ledgerId);
    return { items: sortRecurring(items), synced };
  }
  /* DB 가 비어 있는 첫 열기 — 이 기기 목록이 있으면 그걸, 없으면 초기 데이터를 올린다 */
  let items = local ?? [...RECURRING_SEED, ...BONUS_SEED];
  if (local !== null && !bonusSeededLocal(ledgerId)) items = withBonusSeed(items).items;
  const copied2027 = transfer2027CopiedLocal(ledgerId)
    ? { items, added: [] as RecurringItem[], sourceCount: 0 }
    : withTransfer2027Copy(items);
  items = copied2027.items;
  if (copied2027.sourceCount > 0) markTransfer2027CopiedLocal(ledgerId);
  writeLocal(ledgerId, items);
  markBonusSeededLocal(ledgerId);
  if (canWrite) {
    const ok = await upsertRows([
      markerRow(ledgerId, SEED_MARKER),
      markerRow(ledgerId, BONUS_MARKER),
      ...(copied2027.sourceCount > 0 ? [markerRow(ledgerId, TRANSFER_2027_MARKER)] : []),
      ...items.map((item) => toRow(ledgerId, item)),
    ]);
    if (!ok) return { items: sortRecurring(items), synced: false };
  }
  return { items: sortRecurring(items), synced: true };
}

/** 한 건 저장 — localStorage 먼저, DB 는 뒤따라 (실패하면 synced=false 로 알린다) */
export async function saveRecurringItem(
  ledgerId: string,
  items: readonly RecurringItem[],
  item: RecurringItem,
  localOnly = false,
): Promise<boolean> {
  writeLocal(ledgerId, items);
  if (localOnly) return true;
  return upsertRows([toRow(ledgerId, item)]);
}

/** 여러 건 한 번에 저장 — 다른 연도 항목 복사처럼 한꺼번에 추가할 때 쓴다 */
export async function saveRecurringItems(
  ledgerId: string,
  items: readonly RecurringItem[],
  added: readonly RecurringItem[],
  localOnly = false,
): Promise<boolean> {
  writeLocal(ledgerId, items);
  if (localOnly || added.length === 0) return true;
  return upsertRows(added.map((item) => toRow(ledgerId, item)));
}

export async function deleteRecurringItem(
  ledgerId: string,
  items: readonly RecurringItem[],
  id: string,
  localOnly = false,
): Promise<boolean> {
  writeLocal(ledgerId, items);
  if (localOnly) return true;
  const { error } = await supabase.from(TABLE).delete().eq('ledger_id', ledgerId).eq('id', id);
  return !error;
}

export function newRecurringId(): string {
  return `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
