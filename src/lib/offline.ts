/**
 * 오프라인 모드 — 인터넷이 끊기면 자동으로 기기 저장으로 돌고,
 * 다시 연결되면 모아 둔 변경을 서버에 올린 뒤 최신을 내려받는다.
 *
 * 가계부 내역·일정은 원래 서버에 바로 쓰는 구조라, 오프라인 변경을
 * 이 기기 큐(outbox)에 모아 둔다. 삭제도 큐에 남겨(삭제 기록)
 * 온라인 동기화 때 서버 행을 지우므로, 지운 항목이 되살아나지 않는다.
 * 여행·재무결산·쿡북은 원래 기기 먼저 저장하고 진입 때 동기화하는
 * 구조라, 재연결 때 화면을 다시 열어 그 동기화를 다시 돌린다(App).
 *
 * 충돌: 같은 항목을 두 기기에서 고쳤으면 수정 시각이 늦은 쪽이 이긴다.
 * 서버 행의 updated_at(supabase/offline.sql)이 큐에 넣은 시각보다
 * 늦으면 그 변경은 버리고 서버 값을 따른다. 칸이 아직 없으면
 * 비교할 수 없어 큐 변경을 그대로 올린다(재연결한 쪽이 이김).
 */
import { sortEntries } from './entries';
import { CALENDAR, supabase, TABLE } from './supabase';
import type { BudgetEntry, CalendarEvent } from '../types';

export function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export type OutboxOp =
  | { kind: 'entry-upsert'; email: string; at: string; entry: BudgetEntry }
  | { kind: 'entry-delete'; email: string; at: string; id: string; ledgerId: string }
  | { kind: 'event-upsert'; email: string; at: string; event: CalendarEvent }
  | { kind: 'event-delete'; email: string; at: string; id: string; ledgerId: string };

const K_OUTBOX = 'rb_offline_outbox';

export function readOutbox(): OutboxOp[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(K_OUTBOX) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (op): op is OutboxOp =>
        Boolean(op) &&
        typeof op === 'object' &&
        typeof (op as OutboxOp).kind === 'string' &&
        typeof (op as OutboxOp).at === 'string',
    );
  } catch {
    return [];
  }
}

function writeOutbox(ops: OutboxOp[]): void {
  try {
    localStorage.setItem(K_OUTBOX, JSON.stringify(ops));
  } catch {
    /* 저장소가 막혀 있으면 이번 화면 값만 유지된다 */
  }
}

/** 같은 항목의 이전 변경은 새 변경으로 갈아 끼운다(마지막 상태만 올리면 된다). */
export function queueOp(op: OutboxOp): number {
  const idOf = (item: OutboxOp): string =>
    item.kind === 'entry-upsert'
      ? `entry:${item.entry.id}`
      : item.kind === 'event-upsert'
        ? `event:${item.event.id}`
        : `${item.kind.startsWith('entry') ? 'entry' : 'event'}:${item.id}`;
  const ops = readOutbox().filter((item) => idOf(item) !== idOf(op));
  ops.push(op);
  writeOutbox(ops);
  return ops.filter((item) => item.email === op.email).length;
}

export function pendingCount(email: string): number {
  if (!email) return 0;
  return readOutbox().filter((op) => op.email === email).length;
}

/** 서버 목록 위에 아직 안 올라간 내 변경을 얹는다 — 오프라인에서 고친 값이 화면에 남게. */
export function applyEntryOps(list: BudgetEntry[], ledgerId: string, email: string): BudgetEntry[] {
  let out = [...list];
  for (const op of readOutbox()) {
    if (op.email !== email) continue;
    if (op.kind === 'entry-upsert' && op.entry.ledger_id === ledgerId) {
      out = [...out.filter((entry) => entry.id !== op.entry.id), op.entry];
    } else if (op.kind === 'entry-delete' && op.ledgerId === ledgerId) {
      out = out.filter((entry) => entry.id !== op.id);
    }
  }
  return sortEntries(out);
}

export function applyEventOps(list: CalendarEvent[], ledgerId: string, email: string): CalendarEvent[] {
  let out = [...list];
  for (const op of readOutbox()) {
    if (op.email !== email) continue;
    if (op.kind === 'event-upsert' && op.event.ledger_id === ledgerId) {
      out = [...out.filter((event) => event.id !== op.event.id), op.event];
    } else if (op.kind === 'event-delete' && op.ledgerId === ledgerId) {
      out = out.filter((event) => event.id !== op.id);
    }
  }
  return out;
}

/** 서버 행의 수정 시각. 칸이 없거나 행이 없으면 null(비교 불가 → 큐 변경 적용). */
async function serverUpdatedAt(table: string, id: string): Promise<string | null> {
  const { data, error } = await supabase
    .from(table)
    .select('updated_at')
    .eq('id', id)
    .maybeSingle();
  if (error || !data) return null;
  const value = (data as { updated_at?: unknown }).updated_at;
  return typeof value === 'string' && value ? value : null;
}

const isColumnError = (message: string): boolean => /column|schema|cache/i.test(message);

async function flushOne(op: OutboxOp): Promise<'done' | 'skipped'> {
  if (op.kind === 'entry-upsert') {
    const serverAt = await serverUpdatedAt(TABLE, op.entry.id);
    if (serverAt && Date.parse(serverAt) > Date.parse(op.at)) return 'skipped';
    let result = await supabase
      .from(TABLE)
      .upsert({ ...op.entry, updated_at: op.at }, { onConflict: 'id' });
    if (result.error && isColumnError(result.error.message)) {
      result = await supabase.from(TABLE).upsert(op.entry, { onConflict: 'id' });
    }
    if (result.error) throw new Error(result.error.message);
    return 'done';
  }
  if (op.kind === 'entry-delete') {
    const serverAt = await serverUpdatedAt(TABLE, op.id);
    /* 지운 뒤 다른 기기에서 고쳤으면 그 수정이 이긴다 — 지우지 않는다. */
    if (serverAt && Date.parse(serverAt) > Date.parse(op.at)) return 'skipped';
    const { error } = await supabase.from(TABLE).delete().eq('id', op.id);
    if (error) throw new Error(error.message);
    return 'done';
  }
  if (op.kind === 'event-upsert') {
    const serverAt = await serverUpdatedAt(CALENDAR, op.event.id);
    if (serverAt && Date.parse(serverAt) > Date.parse(op.at)) return 'skipped';
    const event = op.event;
    const row: Record<string, unknown> = {
      id: event.id,
      ledger_id: event.ledger_id,
      title: event.title.slice(0, 120),
      start_date: event.start_date,
      end_date: event.end_date,
      is_all_day: event.is_all_day,
      owner_tag: event.owner_tag ?? '',
      synced_at: new Date().toISOString(),
      updated_at: op.at,
    };
    if (event.start_time) row.start_time = event.start_time;
    if (event.end_time) row.end_time = event.end_time;
    if (event.gcal_id) row.gcal_id = event.gcal_id;
    let result = await supabase.from(CALENDAR).upsert(row, { onConflict: 'id' });
    if (result.error && isColumnError(result.error.message)) {
      const { updated_at: _drop, ...rest } = row;
      result = await supabase.from(CALENDAR).upsert(rest, { onConflict: 'id' });
      if (result.error && isColumnError(result.error.message)) {
        const base: Record<string, unknown> = {
          id: event.id,
          ledger_id: event.ledger_id,
          title: event.title.slice(0, 120),
          start_date: event.start_date,
          end_date: event.end_date,
          is_all_day: event.is_all_day,
          owner_tag: event.owner_tag ?? '',
          synced_at: new Date().toISOString(),
        };
        result = await supabase.from(CALENDAR).upsert(base, { onConflict: 'id' });
      }
    }
    if (result.error) throw new Error(result.error.message);
    return 'done';
  }
  const serverAt = await serverUpdatedAt(CALENDAR, op.id);
  if (serverAt && Date.parse(serverAt) > Date.parse(op.at)) return 'skipped';
  const { error } = await supabase.from(CALENDAR).delete().eq('id', op.id);
  if (error) throw new Error(error.message);
  return 'done';
}

let flushing = false;

/**
 * 모아 둔 변경을 순서대로 올린다. 하나가 실패하면 거기서 멈추고
 * 남은 것은 큐에 남겨 다음 재연결 때 다시 시도한다.
 */
export async function flushOutbox(
  email: string,
): Promise<{ flushed: number; skipped: number; remaining: number }> {
  if (!email || flushing || !isOnline()) {
    return { flushed: 0, skipped: 0, remaining: pendingCount(email) };
  }
  flushing = true;
  let flushed = 0;
  let skipped = 0;
  try {
    for (const op of readOutbox().filter((item) => item.email === email)) {
      let outcome: 'done' | 'skipped';
      try {
        outcome = await flushOne(op);
      } catch {
        break;
      }
      if (outcome === 'done') flushed += 1;
      else skipped += 1;
      writeOutbox(readOutbox().filter((item) => item !== op && JSON.stringify(item) !== JSON.stringify(op)));
    }
  } finally {
    flushing = false;
  }
  return { flushed, skipped, remaining: pendingCount(email) };
}
