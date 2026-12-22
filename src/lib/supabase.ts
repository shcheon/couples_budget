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
import type {
  BudgetEntry,
  CalendarEvent,
  Ledger,
  LedgerMember,
  ShareLink,
  SharedLedger,
} from '../types';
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
/** 로그인한 사람의 이름·이메일 (초대할 때 이름을 찾는 데 쓴다). */
export const PROFILES = 'profiles';
/** 1시간 임시 보기 링크 */
export const SHARES = 'ledger_share_links';
/** 웹 푸시 구독 */
export const PUSH_SUBSCRIPTIONS = 'push_subscriptions';

export const ENTRY_COLUMNS = 'id,ledger_id,tx_type,amount,tx_date,person,category,memo,created_at';
export const LEDGER_COLUMNS = 'id,name,owner_email,created_at';
export const MEMBER_COLUMNS = 'id,ledger_id,email,display_name,role,created_at';
// 일정 표는 Phase 3 에서 start_time·end_time·gcal_id 가 붙는다. 아직 붙기 전에도
// 앱이 돌아야 하므로 컬럼을 콕 집지 않고 '*' 로 읽고 화면에서 기본값을 채운다.
export const CALENDAR_COLUMNS = '*';

/** 초대 확인 창에서 이름을 먼저 채우려고 찾은 사람. */
export interface ProfileHit {
  email: string;
  display_name: string;
}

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
export async function signInWithGoogle(options: { calendar?: boolean } = {}): Promise<void> {
  // 일정 쓰기(calendar.events) + 캘린더 목록·읽기(calendar.readonly).
  // 목록 권한이 있어야 나에게 공유된 가족 캘린더(Family)까지 함께 보인다.
  const calendarScopes = [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.readonly',
  ].join(' ');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: REDIRECT_URL,
      // 한 기기를 같이 쓸 때도 지금 쓰는 구글 계정을 고를 수 있게.
      queryParams: { prompt: options.calendar ? 'select_account consent' : 'select_account' },
      // 일정관리의 'Google 캘린더 연결'은 일정 쓰기·읽기 권한까지 한 번 더 받는다.
      // (평소 로그인에는 넣지 않아, 캘린더 권한이 막힌 곳에서도 로그인이 깨지지 않게)
      ...(options.calendar ? { scopes: `openid email profile ${calendarScopes}` } : {}),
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

/**
 * 로그인한 계정에 비밀번호를 붙인다(처음 설정·변경 모두).
 *
 * 구글 OAuth 로 가입한 계정은 비밀번호가 없어서, 피클 미니앱에서 이메일+비밀번호로
 * 한 번 로그인하려면 여기서 한 번 정해 둬야 한다. 구글 로그인은 그대로 쓸 수 있다.
 */
export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (!error) return;

  const text = `${error.message ?? ''} ${(error as { code?: string }).code ?? ''}`.toLowerCase();
  if (text.includes('reauthentication') || text.includes('reauthenticate')) {
    throw new Error('보안을 위해 방금 로그인한 상태에서만 바꿀 수 있어요. Google로 다시 로그인한 뒤 다시 시도해 주세요.');
  }
  if (text.includes('different from the old password')) {
    throw new Error('지금 쓰는 비밀번호와 다른 비밀번호로 정해 주세요.');
  }
  if (text.includes('at least 6 characters') || text.includes('password should be')) {
    throw new Error('비밀번호는 6자 이상으로 정해 주세요.');
  }
  if (text.includes('weak') || text.includes('strength')) {
    throw new Error('너무 쉬운 비밀번호예요. 조금 더 길거나 다른 글자를 섞어 주세요.');
  }
  throw new Error(message(error, '비밀번호를 저장하지 못했어요.'));
}

export async function signOutNow(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(message(error, '로그아웃하지 못했어요.'));
}

export function myEmail(session: Session | null): string {
  const user = session?.user;
  // 로그인 방식에 따라 user.email 이 비어 있고 identity 쪽에만 이메일이 있을 수 있다.
  // 그때 빈 값으로 가면 새 가계부 만들기(owner_email)가 DB 정책에 막힌다. (v1.19.3)
  const fromIdentity = user?.identities?.find((identity) => identity.identity_data?.email)?.identity_data?.email;
  return (user?.email ?? fromIdentity ?? '').trim().toLowerCase();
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
  // 초대(addMember)와 같은 소문자 표기로 맞춘다 — DB 정책·멤버 비교가 이메일 표기에 기대기 때문. (v1.19.3)
  // 화면이 넘긴 이메일이 identity 쪽 값이면 DB 정책이 보는 로그인 이메일과 다를 수 있어,
  // 세션의 실제 계정 이메일이 있으면 그 값을 owner 로 쓴다. (v1.19.8)
  let owner = email.trim().toLowerCase();
  try {
    const { data } = await supabase.auth.getUser();
    const accountEmail = data.user?.email?.trim().toLowerCase();
    if (accountEmail) owner = accountEmail;
  } catch {
    /* 세션 확인이 안 되면 화면이 넘긴 이메일을 그대로 쓴다 */
  }
  if (!owner) throw new Error('0단계 로그인 확인 실패: 로그인 이메일을 확인하지 못했어요.');

  const stageError = (stage: string, error: { code?: string; message?: string; details?: string; hint?: string }) =>
    new Error(
      `${stage} 실패 (owner=${owner}): ${[error.code, error.message, error.details, error.hint]
        .filter(Boolean)
        .join(' · ')}`,
    );

  // id 를 앱에서 만들어 넣고 insert 결과를 돌려받지 않는다.
  // 돌려받기(.select())는 멤버 줄이 생기기 전이라 읽기 정책에 걸려
  // insert 자체가 RLS 오류로 보일 수 있다. (v1.19.8)
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
          const r = Math.floor(Math.random() * 16);
          return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
        });
  const ledgerName = name.trim().slice(0, 40);
  const { error } = await supabase
    .from(LEDGERS)
    .insert({ id, name: ledgerName, owner_email: owner });
  if (error) throw stageError('1단계 가계부 행 만들기', error);

  const { error: memberError } = await supabase.from(MEMBERS).insert({
    ledger_id: id,
    email: owner,
    display_name: displayName.trim().slice(0, 12) || '나',
    role: 'owner',
  });
  if (memberError) {
    // 멤버 줄을 못 넣으면 아무도 못 여는 빈 가계부가 남으므로 되돌린다.
    const { error: rollbackError } = await supabase.from(LEDGERS).delete().eq('id', id);
    const base = stageError('2단계 주인 멤버 넣기', memberError);
    if (rollbackError) {
      throw new Error(`${base.message} (되돌리기 삭제도 실패: ${rollbackError.message})`);
    }
    throw base;
  }

  // 멤버 줄이 생긴 뒤에 읽으면 읽기 정책을 통과한다. 읽기가 막히면 단계와 함께 알린다.
  const { data, error: readError } = await supabase
    .from(LEDGERS)
    .select(LEDGER_COLUMNS)
    .eq('id', id)
    .single();
  if (readError) throw stageError('3단계 만든 가계부 다시 읽기 (가계부는 만들어졌어요)', readError);
  return data as Ledger;
}

export async function addMember(
  ledgerId: string,
  email: string,
  displayName: string,
  role: 'editor' | 'viewer' = 'editor',
): Promise<LedgerMember> {
  const base = {
    ledger_id: ledgerId,
    email: email.trim().toLowerCase(),
    display_name: displayName.trim().slice(0, 12),
  };
  let result = await supabase
    .from(MEMBERS)
    .insert({ ...base, role })
    .select(MEMBER_COLUMNS)
    .single();

  // 아직 DB 의 role check 가 ('owner','member') 뿐이면 editor/viewer 가 거부된다.
  // 그때는 예전 값 'member'(= editor)로 한 번 더 넣어 초대 자체는 되게 한다.
  if (result.error && role !== 'editor' && /check|constraint|invalid input/i.test(result.error.message)) {
    result = await supabase
      .from(MEMBERS)
      .insert({ ...base, role: 'member' })
      .select(MEMBER_COLUMNS)
      .single();
  }
  if (result.error) throw new Error(`addMember: ${result.error.message}`);
  return result.data as LedgerMember;
}

/** 멤버의 권한을 바꾼다 (주인장만). 예전 표면 editor 를 'member' 로 저장한다. */
export async function updateMemberRole(memberId: string, role: 'editor' | 'viewer'): Promise<void> {
  let result = await supabase.from(MEMBERS).update({ role }).eq('id', memberId);
  if (result.error && role === 'editor' && /check|constraint|invalid input/i.test(result.error.message)) {
    result = await supabase.from(MEMBERS).update({ role: 'member' }).eq('id', memberId);
  }
  if (result.error) throw new Error(`updateMemberRole: ${result.error.message}`);
}

/** 로그인한 내 이름을 profiles 에 남긴다 — 초대할 때 상대가 이름을 찾을 수 있게. */
export async function syncProfile(email: string, displayName: string): Promise<boolean> {
  const address = email.trim().toLowerCase();
  if (!address) return false;
  try {
    const { error } = await supabase.from(PROFILES).upsert(
      {
        email: address,
        display_name: displayName.trim().slice(0, 20) || address.split('@')[0],
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'email' },
    );
    return !error;
  } catch {
    // profiles 표가 아직 없어도 앱은 그대로 돈다.
    return false;
  }
}

/**
 * 이메일로 가입한 사람의 이름을 찾는다.
 * RPC(find_user_by_email)가 없으면 profiles 표를 직접 읽어 보고,
 * 그것도 안 되면 null — 화면은 '직접 이름을 적어 주세요'로 안내한다.
 */
export async function findUserByEmail(email: string): Promise<ProfileHit | null> {
  const address = email.trim().toLowerCase();
  if (!address) return null;
  try {
    const { data, error } = await supabase.rpc('find_user_by_email', { target_email: address });
    if (!error) {
      const row = Array.isArray(data) ? data[0] : data;
      if (row && typeof row === 'object') {
        const hit = row as { email?: string; display_name?: string };
        if (hit.email) return { email: String(hit.email), display_name: String(hit.display_name ?? '') };
      }
      return null;
    }
  } catch {
    /* 아래 fallback */
  }
  try {
    const { data, error } = await supabase
      .from(PROFILES)
      .select('email,display_name')
      .eq('email', address)
      .maybeSingle();
    if (!error && data) {
      const hit = data as { email?: string; display_name?: string };
      return { email: String(hit.email ?? address), display_name: String(hit.display_name ?? '') };
    }
  } catch {
    /* 이름을 모르면 직접 적게 한다 */
  }
  return null;
}

/**
 * 이메일 일부로 가입한 사람 후보를 찾는다 (최대 8명).
 * RPC(search_users_by_email)가 아직 없으면 정확 일치 조회로 폴백한다.
 */
export async function searchUsersByEmail(prefix: string): Promise<ProfileHit[]> {
  const query = prefix.trim().toLowerCase();
  if (query.length < 2) return [];
  try {
    const { data, error } = await supabase.rpc('search_users_by_email', { prefix: query });
    if (!error && Array.isArray(data)) {
      return data
        .filter((row) => row && typeof row === 'object' && (row as { email?: string }).email)
        .map((row) => {
          const hit = row as { email?: string; display_name?: string };
          return { email: String(hit.email), display_name: String(hit.display_name ?? '') };
        })
        .slice(0, 8);
    }
  } catch {
    /* 아래 fallback */
  }
  const exact = await findUserByEmail(query);
  return exact ? [exact] : [];
}

/** 가계부 이름 바꾸기 (owner·editor). RLS 의 ledgers update 정책으로 멤버가 바꿀 수 있다. */
export async function updateLedgerName(ledgerId: string, name: string): Promise<void> {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!clean) throw new Error('empty name');
  const { error } = await supabase.from(LEDGERS).update({ name: clean }).eq('id', ledgerId);
  if (error) throw new Error(`updateLedgerName: ${error.message}`);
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

/** 표에서 읽은 한 줄을 화면이 쓰는 일정 모양으로 (없는 값은 기본값). */
export function normalizeCalendarRow(row: Record<string, unknown>): CalendarEvent | null {
  const id = String(row.id ?? '').trim();
  const start = String(row.start_date ?? '').slice(0, 10);
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const end = String(row.end_date ?? start).slice(0, 10);
  return {
    id,
    ledger_id: String(row.ledger_id ?? ''),
    title: String(row.title ?? '').trim().slice(0, 120) || '(제목 없음)',
    start_date: start,
    end_date: /^\d{4}-\d{2}-\d{2}$/.test(end) && end >= start ? end : start,
    is_all_day: row.is_all_day !== false,
    start_time: row.start_time ? String(row.start_time).slice(0, 5) : null,
    end_time: row.end_time ? String(row.end_time).slice(0, 5) : null,
    gcal_id: row.gcal_id ? String(row.gcal_id) : null,
    owner_tag: row.owner_tag ? String(row.owner_tag) : null,
  };
}

/** 그 가계부의 일정 중 [from, to] 와 겹치는 것. */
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
  const rows: unknown[] = Array.isArray(data) ? data : [];
  const out: CalendarEvent[] = [];
  rows.forEach((row) => {
    const event = normalizeCalendarRow((row ?? {}) as Record<string, unknown>);
    if (event) out.push(event);
  });
  return out;
}

/** 일정 한 건 저장(같은 id 면 덮어쓰기). 시간 컬럼이 아직 없는 표에서도 저장되게. */
export async function saveCalendarEvent(event: CalendarEvent): Promise<CalendarEvent | null> {
  const row: Record<string, unknown> = {
    id: event.id,
    ledger_id: event.ledger_id,
    title: event.title.slice(0, 120),
    start_date: event.start_date,
    end_date: event.end_date,
    is_all_day: event.is_all_day,
    owner_tag: event.owner_tag ?? '',
    synced_at: new Date().toISOString(),
  };
  // 표에 아직 없을 수 있는 칸은 따로 넣고, 거부되면 빼고 다시 저장한다.
  const extra: Record<string, unknown> = {};
  if (event.start_time) extra.start_time = event.start_time;
  if (event.end_time) extra.end_time = event.end_time;
  if (event.gcal_id) extra.gcal_id = event.gcal_id;

  let result = await supabase
    .from(CALENDAR)
    .upsert({ ...row, ...extra }, { onConflict: 'id' })
    .select('*');
  if (result.error && Object.keys(extra).length && /column|schema|cache/i.test(result.error.message)) {
    result = await supabase.from(CALENDAR).upsert(row, { onConflict: 'id' }).select('*');
  }
  if (result.error) throw new Error(`saveCalendarEvent: ${result.error.message}`);
  const rows: unknown[] = Array.isArray(result.data) ? result.data : [];
  return rows.length ? normalizeCalendarRow(rows[0] as Record<string, unknown>) : event;
}

/** 일정 한 건 삭제. */
export async function deleteCalendarEvent(id: string): Promise<void> {
  const { error } = await supabase.from(CALENDAR).delete().eq('id', id);
  if (error) throw new Error(`deleteCalendarEvent: ${error.message}`);
}

/* ------------------------------------------------------- 1시간 보기 링크 */

/** 공유 링크가 열리는 곳 — GitHub Pages 의 앱 화면. */
export const SHARE_BASE_URL = REDIRECT_URL;

export function shareUrlOf(token: string): string {
  return `${SHARE_BASE_URL}${SHARE_BASE_URL.includes('?') ? '&' : '?'}share=${encodeURIComponent(token)}`;
}

function randomToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * 1시간 동안 열리는 보기 링크를 만든다.
 * create_share_link RPC →(없으면) 표에 직접 넣기 → 둘 다 안 되면 'share_unavailable'.
 */
export async function createShareLink(
  ledgerId: string,
  email: string,
  minutes = 60,
): Promise<ShareLink> {
  const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString();
  try {
    const { data, error } = await supabase.rpc('create_share_link', {
      target_ledger: ledgerId,
      minutes,
    });
    if (!error) {
      const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
      const token = row
        ? String(
            (row.token as string) ??
              (row.share_token as string) ??
              ((row.link as { token?: string } | undefined)?.token as string) ??
              ((row.data as { token?: string } | undefined)?.token as string) ??
              '',
          )
        : '';
      if (token) {
        const until = String(row?.expires_at ?? (row?.data as { expires_at?: string } | undefined)?.expires_at ?? expiresAt);
        return { token, expiresAt: until, url: shareUrlOf(token) };
      }
    }
  } catch {
    /* 표에 직접 넣어 본다 */
  }

  // RPC 가 없거나 모양이 다르면 표에 직접 넣는다.
  // (다른 앱과 같은 DB 를 쓰는 경우 created_by 칸이 없을 수 있어 한 번 더 시도한다.)
  const token = randomToken();
  const base = { token, ledger_id: ledgerId, expires_at: expiresAt };
  let inserted = false;
  try {
    let result = await supabase.from(SHARES).insert({
      ...base,
      created_by: email.trim().toLowerCase(),
    });
    if (result.error && /column|schema/i.test(result.error.message)) {
      result = await supabase.from(SHARES).insert(base);
    }
    inserted = !result.error;
  } catch {
    inserted = false;
  }
  if (!inserted) throw new Error('share_unavailable');
  return { token, expiresAt, url: shareUrlOf(token) };
}

export type SharedLookup =
  | { status: 'ok'; data: SharedLedger }
  | { status: 'expired' }
  | { status: 'missing' }
  | { status: 'unavailable' };

/** 비로그인 보기 링크로 장부 한 벌을 받아 온다. */
export async function getSharedLedger(token: string): Promise<SharedLookup> {
  const clean = token.trim();
  if (!clean) return { status: 'missing' };
  try {
    const { data, error } = await supabase.rpc('get_shared_ledger', { share_token: clean });
    if (error) {
      const text = `${error.message} ${error.code ?? ''}`.toLowerCase();
      // 함수 자체가 아직 없으면 '못 찾음'이 아니라 '아직 준비 전'이다.
      if (
        text.includes('could not find the function') ||
        text.includes('does not exist') ||
        text.includes('pgrst202') ||
        text.includes('schema cache')
      ) {
        return { status: 'unavailable' };
      }
      if (text.includes('expired') || text.includes('만료')) return { status: 'expired' };
      if (text.includes('not found') || text.includes('no rows') || text.includes('missing')) {
        return { status: 'missing' };
      }
      return { status: 'unavailable' };
    }
    const raw = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
    if (!raw) return { status: 'missing' };
    if (raw.valid === false) {
      return String(raw.reason ?? '').includes('expired')
        ? { status: 'expired' }
        : { status: 'missing' };
    }
    const body =
      raw.ledger || raw.entries || raw.expires_at
        ? raw
        : (((raw.data ?? raw.result) as Record<string, unknown> | undefined) ?? raw);
    const ledgerRow = (body.ledger ?? null) as Record<string, unknown> | null;
    if (!ledgerRow) return { status: 'missing' };
    const members: LedgerMember[] = Array.isArray(body.members)
      ? (body.members as LedgerMember[])
      : [];
    const entries: BudgetEntry[] = [];
    (Array.isArray(body.entries) ? body.entries : []).forEach((row) => {
      const entry = normalizeRow(row);
      if (entry) entries.push(entry);
    });
    const events: CalendarEvent[] = [];
    (Array.isArray(body.events) ? body.events : []).forEach((row) => {
      const event = normalizeCalendarRow((row ?? {}) as Record<string, unknown>);
      if (event) events.push(event);
    });
    return {
      status: 'ok',
      data: {
        ledger: {
          id: String(ledgerRow.id ?? ''),
          name: String(ledgerRow.name ?? '리치봉봉'),
          owner_email: String(ledgerRow.owner_email ?? ''),
          created_at: String(ledgerRow.created_at ?? ''),
        },
        members,
        entries: sortEntries(entries),
        events,
        expiresAt: String(body.expires_at ?? raw.expires_at ?? new Date(Date.now() + 3_600_000).toISOString()),
      },
    };
  } catch {
    return { status: 'unavailable' };
  }
}

/* ------------------------------------------------------------- 웹 푸시 */

/** 이 기기로 받을 알림 종류 — 가계부(새 내역 기입) / 일정(설정한 시각에 오늘 일정) */
export interface PushPrefs {
  budget: boolean;
  calendar: boolean;
  /** 일정 알림 발송 시각 (HH:MM, 한국 시간). 칸이 아직 없으면 '' */
  calendarTime: string;
}

/** 'HH:MM' 모양인지 확인해 그대로, 아니면 기본값 09:00. */
export function normalizeCalendarTime(value: unknown): string {
  const text = String(value ?? '').trim().slice(0, 5);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : '09:00';
}

export type PushPrefsSaveResult = 'ok' | 'not-ready' | 'missing' | 'error';

/** 이 기기의 푸시 구독을 표에 남긴다 (표가 없으면 false). */
export async function savePushSubscription(
  email: string,
  subscription: PushSubscriptionJSON,
  prefs?: PushPrefs,
): Promise<boolean> {
  const endpoint = String(subscription.endpoint ?? '');
  if (!endpoint) return false;
  const address = email.trim().toLowerCase();
  const missingColumn = (message?: string) => /column|schema/i.test(message ?? '');
  try {
    let result = await supabase.from(PUSH_SUBSCRIPTIONS).upsert(
      {
        endpoint,
        email: address,
        subscription,
        notify_budget: prefs?.budget !== false,
        notify_calendar: prefs?.calendar !== false,
        notify_calendar_time: normalizeCalendarTime(prefs?.calendarTime),
        created_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' },
    );
    // 발송 시각 칸이 아직 없으면 그 칸만 빼고, 알림 종류 칸까지 없으면 그것도 빼고 저장한다.
    if (result.error && missingColumn(result.error.message)) {
      result = await supabase.from(PUSH_SUBSCRIPTIONS).upsert(
        {
          endpoint,
          email: address,
          subscription,
          notify_budget: prefs?.budget !== false,
          notify_calendar: prefs?.calendar !== false,
          created_at: new Date().toISOString(),
        },
        { onConflict: 'endpoint' },
      );
    }
    if (result.error && missingColumn(result.error.message)) {
      result = await supabase.from(PUSH_SUBSCRIPTIONS).upsert(
        { endpoint, email: address, subscription, created_at: new Date().toISOString() },
        { onConflict: 'endpoint' },
      );
    }
    // 같은 DB 를 쓰는 다른 앱이 p256dh/auth 칸으로 저장해 둔 표일 수 있다.
    if (result.error && missingColumn(result.error.message)) {
      result = await supabase.from(PUSH_SUBSCRIPTIONS).upsert(
        {
          endpoint,
          email: address,
          p256dh: subscription.keys?.p256dh ?? '',
          auth: subscription.keys?.auth ?? '',
          created_at: new Date().toISOString(),
        },
        { onConflict: 'endpoint' },
      );
    }
    return !result.error;
  } catch {
    return false;
  }
}

/** 이 기기 구독에 저장된 알림 종류 설정을 읽는다 (칸이 없거나 행이 없으면 null). */
export async function fetchPushSubscriptionPrefs(endpoint: string): Promise<PushPrefs | null> {
  if (!endpoint) return null;
  try {
    let result = await supabase
      .from(PUSH_SUBSCRIPTIONS)
      .select('notify_budget,notify_calendar,notify_calendar_time')
      .eq('endpoint', endpoint)
      .maybeSingle();
    // 발송 시각 칸이 아직 없으면 종류만 읽고 시각은 '' 로 둔다 (기기 저장값을 덮지 않게).
    if (result.error && /column|schema/i.test(result.error.message)) {
      result = await supabase
        .from(PUSH_SUBSCRIPTIONS)
        .select('notify_budget,notify_calendar')
        .eq('endpoint', endpoint)
        .maybeSingle();
    }
    if (result.error || !result.data) return null;
    const row = result.data as {
      notify_budget?: boolean | null;
      notify_calendar?: boolean | null;
      notify_calendar_time?: string | null;
    };
    return {
      budget: row.notify_budget !== false,
      calendar: row.notify_calendar !== false,
      calendarTime: row.notify_calendar_time ? normalizeCalendarTime(row.notify_calendar_time) : '',
    };
  } catch {
    return null;
  }
}

/**
 * 이 기기 구독의 알림 종류 설정을 바꾼다. 칸이 아직 없으면 'not-ready', 행이 없으면 'missing'.
 * email 을 주면 같은 계정의 다른 구독 행(옛 기기·옛 endpoint)에도 같은 설정을 맞춘다 —
 * 행마다 발송 시각이 다르면 알림이 시각마다 따로 온다 (v1.19.67).
 */
export async function updatePushSubscriptionPrefs(
  endpoint: string,
  prefs: PushPrefs,
  email?: string,
): Promise<PushPrefsSaveResult> {
  if (!endpoint) return 'error';
  const address = String(email ?? '').trim().toLowerCase();
  try {
    let result = await supabase
      .from(PUSH_SUBSCRIPTIONS)
      .update({
        notify_budget: prefs.budget,
        notify_calendar: prefs.calendar,
        notify_calendar_time: normalizeCalendarTime(prefs.calendarTime),
      })
      .eq('endpoint', endpoint)
      .select('endpoint');
    if (!result.error && address) {
      await supabase
        .from(PUSH_SUBSCRIPTIONS)
        .update({
          notify_budget: prefs.budget,
          notify_calendar: prefs.calendar,
          notify_calendar_time: normalizeCalendarTime(prefs.calendarTime),
        })
        .eq('email', address);
    }
    if (result.error && /column|schema/i.test(result.error.message)) {
      // 발송 시각 칸이 아직 없으면 종류만 저장한다. 기본 시각이 아닌 값을 고른 경우엔
      // 그 시각이 서버에 남지 않으므로 not-ready 로 알려 화면을 되돌리게 한다.
      result = await supabase
        .from(PUSH_SUBSCRIPTIONS)
        .update({ notify_budget: prefs.budget, notify_calendar: prefs.calendar })
        .eq('endpoint', endpoint)
        .select('endpoint');
      if (!result.error && normalizeCalendarTime(prefs.calendarTime) !== '09:00') return 'not-ready';
    }
    if (result.error) {
      return /column|schema/i.test(result.error.message) ? 'not-ready' : 'error';
    }
    const rows = result.data as unknown[] | null;
    if (!rows || rows.length === 0) return 'missing';
    return 'ok';
  } catch {
    return 'error';
  }
}

/** 이 기기의 푸시 구독을 표에서 지운다. */
export async function removePushSubscription(endpoint: string): Promise<void> {
  if (!endpoint) return;
  try {
    await supabase.from(PUSH_SUBSCRIPTIONS).delete().eq('endpoint', endpoint);
  } catch {
    /* 표가 없어도 괜찮다 */
  }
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
