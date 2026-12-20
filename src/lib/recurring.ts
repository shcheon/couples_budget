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

import { RECURRING_SEED } from '../data/recurring';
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
}

export const RECURRING_PEOPLE = ['승현', '세린', '공용'] as const;

const TABLE = 'recurring_items';
const SEED_MARKER = '__seeded__';
const localKey = (ledgerId: string) => `rb_recurring:${ledgerId}`;

function normalize(raw: unknown): RecurringItem | null {
  const row = (raw ?? {}) as Record<string, unknown>;
  const id = String(row.id ?? '').trim();
  const name = String(row.name ?? '').trim();
  const purpose = String(row.purpose ?? '').trim();
  const year = Number(row.year);
  if (!id || id === SEED_MARKER || !name || !purpose || !Number.isFinite(year)) return null;
  const day = Number(row.day);
  return {
    id,
    name: name.slice(0, 20),
    purpose: purpose.slice(0, 80),
    kind: row.kind === 'income' ? 'income' : 'expense',
    amount: Math.max(0, Math.round(Number(row.amount) || 0)),
    year: Math.round(year),
    day: Number.isFinite(day) && day >= 1 && day <= 31 ? Math.round(day) : null,
  };
}

/** 수입 먼저, 그다음 지출 — 이름·용도 순 */
export function sortRecurring(items: readonly RecurringItem[]): RecurringItem[] {
  return [...items].sort(
    (a, b) =>
      (a.kind === b.kind ? 0 : a.kind === 'income' ? -1 : 1) ||
      a.name.localeCompare(b.name, 'ko') ||
      a.purpose.localeCompare(b.purpose, 'ko'),
  );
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
});

export interface RecurringLoad {
  items: RecurringItem[];
  /** DB 표와 맞췄는지 — false 면 이 기기에만 저장 중(SQL 미실행·오프라인 등) */
  synced: boolean;
}

/**
 * 목록 불러오기. DB 가 기준이고, DB 가 비어 있으면 초기 데이터(또는 이 기기에
 * 남아 있던 목록)를 DB 에 올려 맞춘다. 쓰기 권한이 없으면 올리지 않고 보기만 한다.
 */
export async function loadRecurring(ledgerId: string, canWrite: boolean): Promise<RecurringLoad> {
  const local = readLocal(ledgerId);
  const { data, error } = await supabase
    .from(TABLE)
    .select('id,name,purpose,kind,amount,year,day')
    .eq('ledger_id', ledgerId);
  if (error) {
    const items = local ?? [...RECURRING_SEED];
    if (local === null) writeLocal(ledgerId, items);
    return { items: sortRecurring(items), synced: false };
  }
  const rows = Array.isArray(data) ? data : [];
  const seeded = rows.some((row) => String((row as { id?: unknown }).id) === SEED_MARKER);
  const remote = rows.map(normalize).filter((item): item is RecurringItem => item !== null);
  if (seeded || remote.length > 0) {
    writeLocal(ledgerId, remote);
    return { items: sortRecurring(remote), synced: true };
  }
  /* DB 가 비어 있는 첫 열기 — 이 기기 목록이 있으면 그걸, 없으면 초기 데이터를 올린다 */
  const items = local ?? [...RECURRING_SEED];
  writeLocal(ledgerId, items);
  if (canWrite) {
    const marker = {
      ledger_id: ledgerId,
      id: SEED_MARKER,
      name: '',
      purpose: '',
      kind: 'expense',
      amount: 0,
      year: 0,
      day: null,
    };
    const { error: upsertError } = await supabase
      .from(TABLE)
      .upsert([marker, ...items.map((item) => toRow(ledgerId, item))], {
        onConflict: 'ledger_id,id',
      });
    if (upsertError) return { items: sortRecurring(items), synced: false };
  }
  return { items: sortRecurring(items), synced: true };
}

/** 한 건 저장 — localStorage 먼저, DB 는 뒤따라 (실패하면 synced=false 로 알린다) */
export async function saveRecurringItem(
  ledgerId: string,
  items: readonly RecurringItem[],
  item: RecurringItem,
): Promise<boolean> {
  writeLocal(ledgerId, items);
  const { error } = await supabase
    .from(TABLE)
    .upsert(toRow(ledgerId, item), { onConflict: 'ledger_id,id' });
  return !error;
}

export async function deleteRecurringItem(
  ledgerId: string,
  items: readonly RecurringItem[],
  id: string,
): Promise<boolean> {
  writeLocal(ledgerId, items);
  const { error } = await supabase.from(TABLE).delete().eq('ledger_id', ledgerId).eq('id', id);
  return !error;
}

export function newRecurringId(): string {
  return `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
