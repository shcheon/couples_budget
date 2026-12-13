/**
 * Supabase 연결 한 곳.
 *
 * 접속 정보는 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 환경변수를 먼저 보고,
 * 비어 있으면 부부 공용 DB(commonDB) 기본값을 쓴다.
 *
 * 이제 장부는 이메일 로그인(매직링크 + 6자리 코드)으로 들어가고, DB 의 RLS 가
 * "그 가계부 멤버의 이메일"만 읽고 쓰게 막는다. 그래서 모든 요청은 로그인 세션의
 * access_token 을 달고 나간다(supabase-js 가 알아서 붙인다).
 * 화면 코드는 이 파일의 함수만 부른다.
 */

import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type { BudgetEntry, CalendarEvent, Ledger, LedgerMember } from '../types';
import { normalizeRow, sortEntries } from './entries';

const FALLBACK_URL = 'https://kerajdixknoosmqlbmgi.supabase.co';
const FALLBACK_KEY = 'sb_publishable_4AKCex__7A44oZdNKWtpKg_2vTqu0YX';

const envUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const SUPABASE_URL = envUrl || FALLBACK_URL;
export const SUPABASE_KEY = envKey || FALLBACK_KEY;
/** true 면 .env 값, false 면 commonDB 기본값을 쓰는 중. */
export const USING_ENV_CONFIG = Boolean(envUrl && envKey);

/** 로그인하고 돌아올 주소 (Supabase Authentication → URL Configuration 에 등록된 값). */
export const REDIRECT_URL = 'https://shcheon.github.io/couples_budget/';

/** Google OAuth 가 돌아올 곳 — Supabase Providers → Google 의 승인된 리디렉션 URI. */
export const OAUTH_CALLBACK_URL = `${SUPABASE_URL}/auth/v1/callback`;

export const TABLE = 'budget_entries';
export const LEDGERS = 'ledgers';
export const MEMBERS = 'ledger_members';
export const CALENDAR = 'calendar_events';

export const ENTRY_COLUMNS = 'id,ledger_id,tx_type,amount,tx_date,person,category,memo,created_at';
export const LEDGER_COLUMNS = 'id,name,owner_email,created_at';
export const MEMBER_COLUMNS = 'id,ledger_id,email,display_name,role,created_at';
export const CALENDAR_COLUMNS = 'id,ledger_id,title,start_date,end_date,is_all_day';

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'cb_auth_v2',
    flowType: 'implicit',
  },
});

function message(error: { message?: string } | null, fallback: string): string {
  const text = (error?.message ?? '').trim();
  return text || fallback;
}

/* ------------------------------------------------------------------ 로그인 */

/**
 * Google 계정으로 로그인한다.
 * 성공하면 브라우저가 Google 동의 화면으로 넘어가고, 돌아오면 supabase-js 가
 * URL 의 토큰을 읽어 세션을 잡는다(App 이 그대로 장부를 그린다).
 */
export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: REDIRECT_URL,
      // 부부가 한 기기를 같이 쓸 때도 지금 쓰는 구글 계정을 고를 수 있게.
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw new Error(message(error, 'Google 로그인을 시작하지 못했어요.'));
}

/**
 * 이 Supabase 프로젝트에 Google 로그인이 켜져 있는지.
 * 꺼져 있으면 이동하지 않고 화면에서 안내하려고 미리 물어본다. 확인 못 하면 null.
 */
export async function googleLoginEnabled(): Promise<boolean | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 4000);
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY },
      signal: stop.signal,
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { external?: { google?: boolean } };
    return body.external?.google === true;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** 이메일로 6자리 코드 + 매직링크를 보낸다. 처음 보는 주소여도 계정이 만들어진다(초대받은 사람). */
export async function sendLoginCode(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: {
      emailRedirectTo: REDIRECT_URL,
      shouldCreateUser: true,
    },
  });
  if (error) throw new Error(message(error, '메일을 보내지 못했어요.'));
}

/** 메일로 받은 6자리 코드로 로그인. */
export async function verifyLoginCode(email: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: token.replace(/\s+/g, ''),
    type: 'email',
  });
  if (error) throw new Error(message(error, '코드가 맞지 않아요.'));
}

export async function signOutNow(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(message(error, '로그아웃하지 못했어요.'));
}

export function myEmail(session: Session | null): string {
  return (session?.user?.email ?? '').trim();
}

/* ------------------------------------------------------------------ 가계부 */

export async function fetchLedgers(): Promise<Ledger[]> {
  const { data, error } = await supabase
    .from(LEDGERS)
    .select(LEDGER_COLUMNS)
    .order('created_at', { ascending: true });
  if (error) throw new Error(`fetchLedgers: ${error.message}`);
  return (Array.isArray(data) ? data : []) as Ledger[];
}

export async function fetchMembers(ledgerIds: readonly string[]): Promise<LedgerMember[]> {
  if (!ledgerIds.length) return [];
  const { data, error } = await supabase
    .from(MEMBERS)
    .select(MEMBER_COLUMNS)
    .in('ledger_id', [...ledgerIds])
    .order('created_at', { ascending: true });
  if (error) throw new Error(`fetchMembers: ${error.message}`);
  const rows = (Array.isArray(data) ? data : []) as LedgerMember[];
  // 만든 사람(owner)이 먼저 보이게.
  return rows.slice().sort((a, b) => (a.role === b.role ? 0 : a.role === 'owner' ? -1 : 1));
}

export async function createLedger(name: string, email: string, displayName: string): Promise<Ledger> {
  const { data, error } = await supabase
    .from(LEDGERS)
    .insert({ name: name.trim().slice(0, 40), owner_email: email.trim() })
    .select(LEDGER_COLUMNS)
    .single();
  if (error) throw new Error(`createLedger: ${error.message}`);

  const ledger = data as Ledger;
  const { error: memberError } = await supabase.from(MEMBERS).insert({
    ledger_id: ledger.id,
    email: email.trim(),
    display_name: displayName.trim().slice(0, 12) || '나',
    role: 'owner',
  });
  if (memberError) {
    // 멤버 줄을 못 넣으면 아무도 못 여는 빈 가계부가 남으므로 되돌린다.
    await supabase.from(LEDGERS).delete().eq('id', ledger.id);
    throw new Error(`createLedgerMember: ${memberError.message}`);
  }
  return ledger;
}

export async function addMember(ledgerId: string, email: string, displayName: string): Promise<LedgerMember> {
  const { data, error } = await supabase
    .from(MEMBERS)
    .insert({
      ledger_id: ledgerId,
      email: email.trim().toLowerCase(),
      display_name: displayName.trim().slice(0, 12),
      role: 'member',
    })
    .select(MEMBER_COLUMNS)
    .single();
  if (error) throw new Error(`addMember: ${error.message}`);
  return data as LedgerMember;
}

export async function removeMember(memberId: string): Promise<void> {
  const { error } = await supabase.from(MEMBERS).delete().eq('id', memberId);
  if (error) throw new Error(`removeMember: ${error.message}`);
}

export async function deleteLedger(ledgerId: string): Promise<void> {
  const { error } = await supabase.from(LEDGERS).delete().eq('id', ledgerId);
  if (error) throw new Error(`deleteLedger: ${error.message}`);
}

/* -------------------------------------------------------------------- 내역 */

/** 한 가계부의 내역 전부. 최신 날짜 먼저. */
export async function fetchEntries(ledgerId: string): Promise<BudgetEntry[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select(ENTRY_COLUMNS)
    .eq('ledger_id', ledgerId)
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
    .select(ENTRY_COLUMNS);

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

/* ------------------------------------------------------------ 달력 일정 */

/** 그 가계부의 일정 중 [from, to] 와 겹치는 것. (동기화는 미니앱 백엔드가 맡는다) */
export async function fetchCalendarEvents(
  ledgerId: string,
  from: string,
  to: string,
): Promise<CalendarEvent[]> {
  const { data, error } = await supabase
    .from(CALENDAR)
    .select(CALENDAR_COLUMNS)
    .eq('ledger_id', ledgerId)
    .gte('end_date', from)
    .lte('start_date', to)
    .order('start_date', { ascending: true });
  if (error) throw new Error(`fetchCalendarEvents: ${error.message}`);
  return (Array.isArray(data) ? data : []) as CalendarEvent[];
}

/* ------------------------------------------------------------- 실시간 */

/**
 * 지금 가계부의 내역·멤버 변경을 실시간으로 받는다.
 * 돌려주는 함수를 부르면 구독을 끊는다.
 */
export function subscribeLedger(ledgerId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`ledger:${ledgerId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE, filter: `ledger_id=eq.${ledgerId}` },
      () => onChange(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: MEMBERS, filter: `ledger_id=eq.${ledgerId}` },
      () => onChange(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: LEDGERS, filter: `id=eq.${ledgerId}` },
      () => onChange(),
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
