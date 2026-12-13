/**
 * Supabase 연결 한 곳.
 *
 * 접속 정보는 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 환경변수를 먼저 보고,
 * 비어 있으면 부부 공용 DB(commonDB) 기본값을 쓴다.
 * 화면 코드는 이 파일의 fetchEntries / upsertEntry / deleteEntry 만 부른다.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { BudgetEntry } from '../types';
import { normalizeRow, sortEntries } from './entries';

const FALLBACK_URL = 'https://kerajdixknoosmqlbmgi.supabase.co';
const FALLBACK_KEY = 'sb_publishable_4AKCex__7A44oZdNKWtpKg_2vTqu0YX';

const envUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const SUPABASE_URL = envUrl || FALLBACK_URL;
export const SUPABASE_KEY = envKey || FALLBACK_KEY;
/** true 면 .env 값, false 면 commonDB 기본값을 쓰는 중. */
export const USING_ENV_CONFIG = Boolean(envUrl && envKey);

export const TABLE = 'budget_entries';
export const COLUMNS = 'id,tx_type,amount,tx_date,person,category,memo,created_at';

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

/** 전체 내역. 최신 날짜 먼저. */
export async function fetchEntries(): Promise<BudgetEntry[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .order('tx_date', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: true });

  if (error) throw new Error(`fetchEntries: ${error.message}`);

  const rows: unknown[] = Array.isArray(data) ? data : [];
  const entries: BudgetEntry[] = [];
  rows.forEach((row) => {
    const entry = normalizeRow(row);
    if (entry) entries.push(entry);
  });
  return sortEntries(entries);
}

/** 새 내역 저장 / 같은 id 면 덮어쓰기(upsert). 저장된 행을 돌려준다. */
export async function upsertEntry(entry: BudgetEntry): Promise<BudgetEntry> {
  const { data, error } = await supabase
    .from(TABLE)
    .upsert(entry, { onConflict: 'id' })
    .select(COLUMNS);

  if (error) throw new Error(`upsertEntry: ${error.message}`);

  const rows: unknown[] = Array.isArray(data) ? data : [];
  const saved = rows.length > 0 ? normalizeRow(rows[0]) : null;
  return saved ?? entry;
}

/** 내역 한 건 삭제. 없는 id 여도 오류로 보지 않는다. */
export async function deleteEntry(id: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('id', id);
  if (error) throw new Error(`deleteEntry: ${error.message}`);
}
