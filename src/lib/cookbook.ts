/**
 * 쿡북 — 해먹은 요리 기록 · 도전(해먹고 싶은 요리) · AI 자동완성 · AI 요리팁.
 *
 * 기록은 기기 저장(localStorage)을 먼저 보여 주고, DB 표
 * (cookbook_entries, supabase/cookbook.sql)가 있으면 그쪽과 맞춘다.
 * 표가 아직 없으면(SQL 미실행) 기기에만 저장되고 화면에 그 사실을 알린다.
 * 초대 멤버십은 cookbook_members 로 가계부·재무결산과 따로 관리한다.
 * AI는 설정의 Gemini 키(rb_gemini_api_key)를 그대로 쓴다.
 */

import { readGeminiKey, readGeminiModel } from './gemini';
import { guestKey } from './guest';
import { supabase } from './supabase';

export interface CookEntry {
  id: string;
  /** 해먹은 날 YYYY-MM-DD */
  date: string;
  title: string;
  /** 재료 — 한 줄에 하나 */
  ingredients: string;
  /** 조리법 — 한 줄에 한 단계 */
  steps: string;
  memo: string;
  /** AI 요리팁 — 한 줄에 하나 (없으면 빈 문자열) */
  aiTips: string;
  /** 0(평가 없음)~5 */
  rating: number;
  /** 만든 사람 이름 */
  cookName: string;
  /** 사진 참조 — `local:<id>`(이 기기) 또는 비공개 버킷 경로(src/lib/cookbookPhotos.ts) */
  photoUrl: string;
  createdBy: string;
  updatedAt: string;
  /** 기록이 속한 쿡북 공간 id — DB에서 읽을 때만 채워진다 (피드에서 어느 공간인지 표시) */
  spaceId?: string;
}

/** 도전 — 해먹고 싶은 요리 */
export interface CookChallenge {
  id: string;
  title: string;
  /** 재료 — 한 줄에 하나 (비어 있을 수 있음) */
  ingredients: string;
  /** 조리법 — 한 줄에 한 단계 (비어 있을 수 있음) */
  steps: string;
  memo: string;
  /** 사진 참조 — 기록과 같은 방식(`local:<id>` 또는 비공개 버킷 경로) */
  photoUrl: string;
  createdBy: string;
  updatedAt: string;
}

export interface CookbookMember {
  ledgerId: string;
  email: string;
  displayName: string;
  role: 'owner' | 'editor' | 'viewer';
  spaceName: string;
}

const ENTRIES = 'cookbook_entries';
const CHALLENGES = 'cookbook_challenges';
const MEMBERS = 'cookbook_members';
const CHALLENGE_COLUMNS =
  'ledger_id,id,title,ingredients,steps,memo,photo_url,created_by,updated_at';
/** photo_url 칸이 아직 없는 DB(아래 SQL 실행 전)용 */
const CHALLENGE_COLUMNS_NO_PHOTO =
  'ledger_id,id,title,ingredients,steps,memo,created_by,updated_at';
const ENTRY_COLUMNS =
  'ledger_id,id,date,title,ingredients,steps,memo,ai_tips,rating,cook_name,photo_url,created_by,updated_at';
/** ai_tips 칸이 아직 없는 DB(아래 SQL 실행 전)용 */
const ENTRY_COLUMNS_NO_TIPS =
  'ledger_id,id,date,title,ingredients,steps,memo,rating,cook_name,photo_url,created_by,updated_at';
const MEMBER_COLUMNS = 'ledger_id,email,display_name,role,space_name,created_at';

type EntryRow = {
  ledger_id: string;
  id: string;
  date: string | null;
  title: string | null;
  ingredients: string | null;
  steps: string | null;
  memo: string | null;
  ai_tips?: string | null;
  rating: number | null;
  cook_name: string | null;
  photo_url: string | null;
  created_by: string | null;
  updated_at: string | null;
};

type ChallengeRow = {
  ledger_id: string;
  id: string;
  title: string | null;
  ingredients: string | null;
  steps: string | null;
  memo: string | null;
  photo_url?: string | null;
  created_by: string | null;
  updated_at: string | null;
};

const toChallenge = (row: ChallengeRow): CookChallenge => ({
  id: row.id,
  title: row.title ?? '',
  ingredients: row.ingredients ?? '',
  steps: row.steps ?? '',
  memo: row.memo ?? '',
  photoUrl: row.photo_url ?? '',
  createdBy: row.created_by ?? '',
  updatedAt: row.updated_at ?? '',
});

const challengeToRow = (spaceId: string, challenge: CookChallenge) => ({
  ledger_id: spaceId,
  id: challenge.id,
  title: challenge.title.slice(0, 80),
  ingredients: challenge.ingredients.slice(0, 4000),
  steps: challenge.steps.slice(0, 8000),
  memo: challenge.memo.slice(0, 1000),
  photo_url: challenge.photoUrl.slice(0, 500),
  created_by: challenge.createdBy.slice(0, 120),
  updated_at: challenge.updatedAt || new Date().toISOString(),
});

const sortChallenges = (list: CookChallenge[]): CookChallenge[] =>
  [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

type MemberRow = {
  ledger_id: string;
  email: string;
  display_name: string | null;
  role: string | null;
  space_name: string | null;
  created_at: string | null;
};

const toEntry = (row: EntryRow): CookEntry => ({
  id: row.id,
  date: row.date ?? '',
  title: row.title ?? '',
  ingredients: row.ingredients ?? '',
  steps: row.steps ?? '',
  memo: row.memo ?? '',
  aiTips: row.ai_tips ?? '',
  rating: Math.max(0, Math.min(5, row.rating ?? 0)),
  cookName: row.cook_name ?? '',
  photoUrl: row.photo_url ?? '',
  createdBy: row.created_by ?? '',
  updatedAt: row.updated_at ?? '',
  spaceId: row.ledger_id,
});

const toRow = (spaceId: string, entry: CookEntry) => ({
  ledger_id: spaceId,
  id: entry.id,
  date: entry.date || null,
  title: entry.title.slice(0, 80),
  ingredients: entry.ingredients.slice(0, 4000),
  steps: entry.steps.slice(0, 8000),
  memo: entry.memo.slice(0, 1000),
  ai_tips: (entry.aiTips ?? '').slice(0, 4000),
  rating: Math.max(0, Math.min(5, Math.round(entry.rating))),
  cook_name: entry.cookName.slice(0, 20),
  photo_url: entry.photoUrl.slice(0, 500),
  created_by: entry.createdBy.slice(0, 120),
  updated_at: entry.updatedAt || new Date().toISOString(),
});

const sortEntries = (list: CookEntry[]): CookEntry[] =>
  [...list].sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt),
  );

/* ---------- 기기 저장 ---------- */

const localKey = (spaceId: string) => guestKey(`rb_cookbook:${spaceId}`);

export function peekCookbookLocal(spaceId: string): CookEntry[] | null {
  try {
    const raw = window.localStorage.getItem(localKey(spaceId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return sortEntries(
      (parsed as CookEntry[])
        .filter((entry) => entry && typeof entry.id === 'string')
        .map((entry) => ({ ...entry, aiTips: entry.aiTips ?? '' })),
    );
  } catch {
    return null;
  }
}

export function writeCookbookLocal(spaceId: string, list: CookEntry[]): void {
  try {
    window.localStorage.setItem(localKey(spaceId), JSON.stringify(list));
  } catch {
    /* 저장 공간이 막히면 이번 화면에서만 유지 */
  }
}

export function newCookId(): string {
  return `cook-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/* ---------- DB 기록 ---------- */

/** DB 기록 읽기 — 표가 없거나 막히면 던진다 (호출 쪽에서 기기 저장으로 버틴다) */
export async function fetchCookEntries(spaceId: string): Promise<CookEntry[]> {
  const first = await supabase.from(ENTRIES).select(ENTRY_COLUMNS).eq('ledger_id', spaceId);
  if (!first.error) {
    return sortEntries((Array.isArray(first.data) ? (first.data as EntryRow[]) : []).map(toEntry));
  }
  /* ai_tips 칸이 아직 없으면(SQL 실행 전) 팁 없이 읽는다 — 기록 자체는 보여야 한다 */
  const { data, error } = await supabase
    .from(ENTRIES)
    .select(ENTRY_COLUMNS_NO_TIPS)
    .eq('ledger_id', spaceId);
  if (error) throw new Error(error.message);
  return sortEntries((Array.isArray(data) ? (data as unknown as EntryRow[]) : []).map(toEntry));
}

const FEED_LIMIT = 100;
/* 기기에 남겨 둘 피드 상한 — 오래된 것부터 밀려난다 */
const FEED_CACHE_LIMIT = 200;

/**
 * 피드 — 내가 볼 수 있는 모든 쿡북 공간(내 공간 + 초대받은 공간)에서
 * 다른 사람이 쓴 기록만 최신순으로. 공간을 가리지 않고 읽으면 DB 권한(RLS)이
 * 볼 수 있는 공간의 기록만 돌려주므로, 공유받지 않은 기록은 섞이지 않는다.
 */
export async function fetchCookFeed(myEmail: string): Promise<CookEntry[]> {
  const query = (columns: string) =>
    supabase
      .from(ENTRIES)
      .select(columns)
      .order('date', { ascending: false, nullsFirst: false })
      .order('updated_at', { ascending: false })
      .limit(FEED_LIMIT);
  const first = await query(ENTRY_COLUMNS);
  const { data, error } = first.error ? await query(ENTRY_COLUMNS_NO_TIPS) : first;
  if (error) throw new Error(error.message);
  const mine = myEmail.trim().toLowerCase();
  return (Array.isArray(data) ? (data as unknown as EntryRow[]) : [])
    .map(toEntry)
    .filter((entry) => entry.createdBy.trim().toLowerCase() !== mine);
}

/* 피드 기기 저장 — 계정별로 나눠 다른 계정 기록이 섞이지 않게 한다.
   피드 탭을 열면 이걸 먼저 보여 주고, DB에서 새로 받은 내역을 합쳐 붙인다. */
const feedLocalKey = (email: string) => `rb_cookbook_feed:${email.trim().toLowerCase()}`;

export function peekCookFeedLocal(email: string): CookEntry[] | null {
  if (!email.trim()) return null;
  try {
    const raw = window.localStorage.getItem(feedLocalKey(email));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const mine = email.trim().toLowerCase();
    return sortEntries(
      (parsed as CookEntry[])
        .filter(
          (entry) =>
            entry &&
            typeof entry.id === 'string' &&
            entry.createdBy?.trim().toLowerCase() !== mine,
        )
        .map((entry) => ({ ...entry, aiTips: entry.aiTips ?? '' })),
    );
  } catch {
    return null;
  }
}

export function writeCookFeedLocal(email: string, list: CookEntry[]): void {
  if (!email.trim()) return;
  try {
    window.localStorage.setItem(
      feedLocalKey(email),
      JSON.stringify(list.slice(0, FEED_CACHE_LIMIT)),
    );
  } catch {
    /* 저장 공간이 막히면 이번 화면에서만 유지 */
  }
}

/**
 * 기기에 있던 피드에 새로 받은 내역을 합친다 — 새 기록은 더해지고,
 * 고쳐진 기록은 새 내용으로 바뀐다. 받은 목록이 상한까지 꽉 찼으면
 * 그보다 오래돼 목록 밖에 있는 기기 기록은 남기고, 목록 범위 안에 있는데
 * 사라진 기록(삭제·공유 해제)은 지운다.
 */
export function mergeCookFeed(cached: CookEntry[], remote: CookEntry[]): CookEntry[] {
  const keyOf = (entry: CookEntry) => `${entry.spaceId ?? ''}:${entry.id}`;
  const remoteKeys = new Set(remote.map(keyOf));
  const truncated = remote.length >= FEED_LIMIT;
  const oldest = remote[remote.length - 1];
  const kept = cached.filter((entry) => {
    if (remoteKeys.has(keyOf(entry))) return false;
    if (!truncated || !oldest) return false;
    return (
      entry.date < oldest.date ||
      (entry.date === oldest.date && entry.updatedAt < oldest.updatedAt)
    );
  });
  return sortEntries([...remote, ...kept]).slice(0, FEED_CACHE_LIMIT);
}

/**
 * 기록 저장. ai_tips 칸이 아직 없으면 팁만 빼고 저장하고 false 를 돌려준다
 * (나머지는 DB에, AI 요리팁은 이 기기에만 있는 상태 — SQL 실행 후 다음 저장부터 함께 간다).
 */
export async function upsertCookEntry(spaceId: string, entry: CookEntry): Promise<boolean> {
  const row = toRow(spaceId, entry);
  const { error } = await supabase
    .from(ENTRIES)
    .upsert(row, { onConflict: 'ledger_id,id' });
  if (!error) return true;
  const { ai_tips: _aiTips, ...withoutTips } = row;
  const retry = await supabase
    .from(ENTRIES)
    .upsert(withoutTips, { onConflict: 'ledger_id,id' });
  if (retry.error) throw new Error(retry.error.message);
  return !entry.aiTips;
}

export async function deleteCookEntry(spaceId: string, id: string): Promise<void> {
  const { error } = await supabase.from(ENTRIES).delete().eq('ledger_id', spaceId).eq('id', id);
  if (error) throw new Error(error.message);
}

/* ---------- 도전 (해먹고 싶은 요리) — 기록과 같은 저장 방식 ---------- */

const challengeLocalKey = (spaceId: string) => guestKey(`rb_cookbook_challenges:${spaceId}`);

export function peekChallengesLocal(spaceId: string): CookChallenge[] | null {
  try {
    const raw = window.localStorage.getItem(challengeLocalKey(spaceId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return sortChallenges(
      (parsed as CookChallenge[])
        .filter((item) => item && typeof item.id === 'string')
        .map((item) => ({ ...item, photoUrl: item.photoUrl ?? '' })),
    );
  } catch {
    return null;
  }
}

export function writeChallengesLocal(spaceId: string, list: CookChallenge[]): void {
  try {
    window.localStorage.setItem(challengeLocalKey(spaceId), JSON.stringify(list));
  } catch {
    /* 저장 공간이 막히면 이번 화면에서만 유지 */
  }
}

export async function fetchCookChallenges(spaceId: string): Promise<CookChallenge[]> {
  const first = await supabase.from(CHALLENGES).select(CHALLENGE_COLUMNS).eq('ledger_id', spaceId);
  if (!first.error) {
    return sortChallenges(
      (Array.isArray(first.data) ? (first.data as ChallengeRow[]) : []).map(toChallenge),
    );
  }
  /* photo_url 칸이 아직 없으면(SQL 실행 전) 사진 없이 읽는다 — 도전 목록 자체는 보여야 한다 */
  const { data, error } = await supabase
    .from(CHALLENGES)
    .select(CHALLENGE_COLUMNS_NO_PHOTO)
    .eq('ledger_id', spaceId);
  if (error) throw new Error(error.message);
  return sortChallenges(
    (Array.isArray(data) ? (data as ChallengeRow[]) : []).map(toChallenge),
  );
}

/**
 * 도전 저장. photo_url 칸이 아직 없으면 사진 참조만 빼고 저장하고 false 를 돌려준다
 * (글 내용은 DB에, 사진은 이 기기에만 있는 상태 — SQL 실행 후 다음 저장부터 함께 간다).
 */
export async function upsertCookChallenge(
  spaceId: string,
  challenge: CookChallenge,
): Promise<boolean> {
  const row = challengeToRow(spaceId, challenge);
  const { error } = await supabase
    .from(CHALLENGES)
    .upsert(row, { onConflict: 'ledger_id,id' });
  if (!error) return true;
  const { photo_url: _photoUrl, ...withoutPhoto } = row;
  const retry = await supabase
    .from(CHALLENGES)
    .upsert(withoutPhoto, { onConflict: 'ledger_id,id' });
  if (retry.error) throw new Error(retry.error.message);
  return !challenge.photoUrl;
}

export async function deleteCookChallenge(spaceId: string, id: string): Promise<void> {
  const { error } = await supabase.from(CHALLENGES).delete().eq('ledger_id', spaceId).eq('id', id);
  if (error) throw new Error(error.message);
}

/* ---------- 초대 멤버 ---------- */

const sortMembers = (rows: MemberRow[]): MemberRow[] =>
  [...rows].sort((a, b) => {
    const ownerRank = (row: MemberRow) => (row.role === 'owner' ? 0 : 1);
    if (ownerRank(a) !== ownerRank(b)) return ownerRank(a) - ownerRank(b);
    const byCreated = (a.created_at ?? '').localeCompare(b.created_at ?? '');
    if (byCreated !== 0) return byCreated;
    return a.email.localeCompare(b.email);
  });

const toMember = (row: MemberRow): CookbookMember => ({
  ledgerId: row.ledger_id,
  email: row.email,
  displayName: row.display_name?.trim() || row.email.split('@')[0],
  role: row.role === 'owner' || row.role === 'viewer' ? row.role : 'editor',
  spaceName: row.space_name?.trim() ?? '',
});

/** 내가 쿡북 멤버로 들어가 있는 공간들 (초대받은 곳 찾기) */
export async function fetchMyCookbookSpaces(email: string): Promise<CookbookMember[]> {
  const address = email.trim().toLowerCase();
  if (!address) return [];
  const { data, error } = await supabase.from(MEMBERS).select(MEMBER_COLUMNS).eq('email', address);
  if (error || !Array.isArray(data)) return [];
  return (data as MemberRow[]).map(toMember);
}

export async function fetchCookbookMembers(spaceId: string): Promise<CookbookMember[]> {
  const { data, error } = await supabase.from(MEMBERS).select(MEMBER_COLUMNS).eq('ledger_id', spaceId);
  if (error) throw new Error(error.message);
  return sortMembers(Array.isArray(data) ? (data as MemberRow[]) : []).map(toMember);
}

export async function addCookbookMember(
  spaceId: string,
  email: string,
  displayName: string,
  role: 'owner' | 'editor' | 'viewer',
  spaceName: string,
): Promise<void> {
  const { error } = await supabase.from(MEMBERS).insert({
    ledger_id: spaceId,
    email: email.trim().toLowerCase(),
    display_name: displayName.trim().slice(0, 20),
    role,
    space_name: spaceName.trim().slice(0, 40),
  });
  if (error) throw new Error(error.message);
}

export async function updateCookbookMemberRole(
  spaceId: string,
  email: string,
  role: 'editor' | 'viewer',
): Promise<void> {
  const { error } = await supabase
    .from(MEMBERS)
    .update({ role })
    .eq('ledger_id', spaceId)
    .eq('email', email.trim().toLowerCase());
  if (error) throw new Error(error.message);
}

export async function removeCookbookMember(spaceId: string, email: string): Promise<void> {
  const { error } = await supabase
    .from(MEMBERS)
    .delete()
    .eq('ledger_id', spaceId)
    .eq('email', email.trim().toLowerCase());
  if (error) throw new Error(error.message);
}

/* ---------- AI (Gemini) ---------- */

export interface CookDraft {
  title: string;
  ingredients: string;
  steps: string;
}

export function hasGeminiKey(): boolean {
  return readGeminiKey().trim().length > 0;
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

/*
 * AI 오류는 코드로 구분해 던지고 aiErrorText가 사유별 문구로 바꾼다.
 * 예전에는 한도 초과(429)·서버 혼잡(503)·네트워크·빈 답·JSON 깨짐이 전부
 * "AI가 답하지 못했어요" 하나로 뭉개져 원인을 알 수 없었다.
 * 일시적인 오류(429·5xx·네트워크·빈 답)는 잠깐 쉬었다 자동 재시도한다.
 */
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface GeminiErrorBody {
  error?: {
    message?: string;
    status?: string;
    details?: { '@type'?: string; retryDelay?: string }[];
  };
}

/** 구글 오류 본문에서 재시도 대기 시간(초)을 읽는다. 없으면 null */
function retryDelayMs(body: GeminiErrorBody): number | null {
  for (const detail of body.error?.details ?? []) {
    const match = detail.retryDelay?.match(/^([\d.]+)s$/);
    if (match) return Math.min(Number(match[1]) * 1000, 15000);
  }
  return null;
}

async function askGeminiOnce(parts: GeminiPart[]): Promise<string> {
  const key = readGeminiKey().trim();
  if (!key) throw new Error('no-key');
  const model = readGeminiModel();
  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model.id}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: 4096,
            /*
             * Gemini 3 계열은 temperature 가 폐지됐고 thinkingBudget 0 도 거부하므로
             * (3.5 Flash-Lite 는 400), 모델별 가장 낮은 thinkingLevel 을 쓴다.
             * 생각 토큰이 답을 밀어내 빈 답이 오는 일을 막고 응답을 빠르게 한다.
             */
            thinkingConfig: { thinkingLevel: model.thinkingLevel },
          },
        }),
      },
    );
  } catch {
    throw new Error('ai-network');
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as GeminiErrorBody;
    const message = body.error?.message ?? '';
    if ((response.status === 400 && /api key/i.test(message)) || response.status === 403) {
      throw new Error(`bad-key:${message.slice(0, 120)}`);
    }
    const wait = retryDelayMs(body);
    throw new Error(`ai-http-${response.status}${wait ? `:${wait}` : ''}`);
  }
  const body = (await response.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  } | null;
  const text = (body?.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? '')
    .join('')
    .trim();
  if (!text) {
    const reason = body?.promptFeedback?.blockReason ?? body?.candidates?.[0]?.finishReason ?? '';
    throw new Error(`ai-empty${reason ? `:${reason}` : ''}`);
  }
  return text;
}

const isTransient = (code: string): boolean =>
  code === 'ai-network' ||
  code.startsWith('ai-empty') ||
  /^ai-http-(429|500|502|503|504)(:|$)/.test(code);

async function askGemini(parts: GeminiPart[]): Promise<string> {
  let lastFailure: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await askGeminiOnce(parts);
    } catch (failure) {
      lastFailure = failure;
      const code = failure instanceof Error ? failure.message : '';
      if (!isTransient(code) || attempt === 2) throw failure;
      /* 구글이 알려 준 대기 시간이 있으면 그만큼, 없으면 1.5초→3.5초 쉬고 다시 */
      const hinted = Number(code.split(':')[1]);
      await sleep(Number.isFinite(hinted) && hinted > 0 ? hinted : attempt === 0 ? 1500 : 3500);
    }
  }
  throw lastFailure;
}

function parseJson<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  /* 앞뒤에 설명이 붙어 와도 첫 { 부터 마지막 } 까지만 골라 읽는다 */
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  try {
    return JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned) as T;
  } catch {
    throw new Error('ai-parse');
  }
}

/** 답 형식이 깨져 오면 한 번 더 물어본다 */
async function askGeminiJson<T>(parts: GeminiPart[]): Promise<T> {
  try {
    return parseJson<T>(await askGemini(parts));
  } catch (failure) {
    if (failure instanceof Error && failure.message === 'ai-parse') {
      return parseJson<T>(await askGemini(parts));
    }
    throw failure;
  }
}

/* AI가 붙인 번호·글머리 기호는 화면 목록(<ol>·<ul>)과 겹치므로 걷어 낸다 */
const stripMarker = (line: string): string =>
  line.replace(/^\s*(?:[-*•·]|\d+\s*[.)])\s*/, '').trim();

const asLines = (value: unknown): string =>
  Array.isArray(value)
    ? value.map((item) => stripMarker(String(item))).filter(Boolean).join('\n')
    : typeof value === 'string'
      ? value.split('\n').map(stripMarker).filter(Boolean).join('\n')
      : '';

export interface CookDraftRequest {
  title: string;
  photo?: { mimeType: string; data: string };
  /** 이미 적어 둔 내용 — 프롬프트에 함께 보내 빈 칸만 그 내용에 맞게 채운다 */
  ingredients?: string;
  steps?: string;
  memo?: string;
  /** AI가 쓸 항목 선택 — 없으면 비어 있는 칸만. 체크한 칸은 적어 둔 내용이 있어도 다시 쓴다 */
  want?: { ingredients: boolean; steps: boolean };
  /** 사용자가 팝업 기타 칸에 적은 추가 요청 (예: 맵게, 1인분으로) */
  note?: string;
}

/**
 * 음식 이름·사진으로 재료·조리법 초안 만들기.
 * 이미 적어 둔 재료·조리법이 있으면 그대로 전제로 보내고 빈 칸만 채우게 하며,
 * 채워진 칸은 AI 답과 무관하게 원래 내용을 돌려준다(덮어쓰지 않음).
 */
export async function draftFromAi(request: CookDraftRequest): Promise<CookDraft> {
  const title = request.title.trim();
  const existingIngredients = (request.ingredients ?? '').trim();
  const existingSteps = (request.steps ?? '').trim();
  const memo = (request.memo ?? '').trim();
  const needIngredients = request.want ? request.want.ingredients : !existingIngredients;
  const needSteps = request.want ? request.want.steps : !existingSteps;

  const lines: string[] = [
    '너는 집밥 레시피를 정리해 주는 도우미야. 아래 입력으로 2인분 기준 재료와 조리법을 완성해 줘.',
    '',
    '[입력]',
    title
      ? `- 음식 이름: ${title}`
      : '- 음식 이름: 없음. 첨부한 사진을 보고 음식 이름을 정해 줘.',
  ];
  if (request.photo) lines.push('- 사진: 첨부됨. 사진 속 음식과 보이는 재료를 기준으로 해 줘.');
  lines.push(
    existingIngredients
      ? needIngredients
        ? `- 이미 적어 둔 재료 (참고해서 다시 써 줘):\n${existingIngredients}`
        : `- 이미 적어 둔 재료 (바꾸지 말 것):\n${existingIngredients}`
      : '- 재료: 비어 있음. 새로 채워 줘.',
    existingSteps
      ? needSteps
        ? `- 이미 적어 둔 조리법 (참고해서 다시 써 줘):\n${existingSteps}`
        : `- 이미 적어 둔 조리법 (바꾸지 말 것):\n${existingSteps}`
      : '- 조리법: 비어 있음. 새로 채워 줘.',
  );
  if (memo) lines.push(`- 메모: ${memo}`);
  if (request.note?.trim()) lines.push(`- 추가 요청: ${request.note.trim()}`);
  lines.push(
    '',
    '[규칙]',
    '- 다시 써 달라고 한 칸만 새로 쓰고, 나머지 칸은 적어 둔 내용을 그대로 전제로 삼아 그 내용에 맞게 채워 줘.',
    '- 재료와 조리법이 서로 어긋나지 않게 해 줘. 조리법에 등장하는 재료는 재료 목록에 있어야 하고, 재료 목록에 없는 재료를 조리법에 새로 등장시키지 마.',
    '- 메모와 추가 요청에 취향이나 조건(맵게, 덜 짜게 등)이 있으면 반드시 반영해 줘.',
    '- 재료는 한 줄에 하나씩 "재료명 분량" 형식으로 적어 줘. 예: 돼지고기 앞다리살 300g / 양파 1개 / 간장 2큰술 / 다진 마늘 1작은술 / 물 500ml.',
    '- 분량 단위는 g·ml·개·쪽·대·큰술·작은술만 쓰고, 컵이나 "적당량" 같은 모호한 표기는 쓰지 마. 소금·후추만 "약간"을 허용해.',
    '- 재료 순서는 주재료, 채소 등 부재료, 양념 순으로 하고, 소금·후추·식용유 같은 기본 양념도 조리법에 쓰면 목록에 넣어 줘.',
    '- 마트에서 구하기 쉬운 재료로 구성하고, 구하기 힘든 재료는 흔한 재료로 바꿔 줘.',
    '- 조리법은 재료 손질부터 담기까지 4~7단계로, 한 단계에 한 문장씩 짧게 적어 줘. 단계 번호나 글머리 기호는 붙이지 마.',
    '- 조리법 각 단계에는 불 세기(강불·중불·약불)나 익히는 시간(분) 중 하나는 넣어 주고, "양파가 투명해질 때까지"처럼 익었는지 판단할 기준도 함께 적어 줘.',
    '- 사진이 있으면 확실하지 않은 재료를 단정하지 말고, 그 음식의 일반적인 구성으로 채워 줘.',
    `- 답은 JSON으로만 해 줘: {"title":"음식 이름","ingredients":[...],"steps":[...]}. 다시 쓰지 않는 칸은 빈 배열 []로 두고, 음식 이름이 이미 있으면 그대로 반환해 줘.`,
  );

  const parts: GeminiPart[] = [{ text: lines.join('\n') }];
  if (request.photo) parts.push({ inlineData: request.photo });
  /* 채워 달란 칸이 비어 오면 한 번 더 묻고, 그래도 일부만 오면 온 만큼만 쓴다 */
  for (let attempt = 0; ; attempt += 1) {
    const parsed = await askGeminiJson<{
      title?: unknown;
      ingredients?: unknown;
      steps?: unknown;
    }>(parts);
    const ingredients = needIngredients ? asLines(parsed.ingredients) : existingIngredients;
    const steps = needSteps ? asLines(parsed.steps) : existingSteps;
    const missing = (needIngredients && !ingredients) || (needSteps && !steps);
    if (!missing || attempt === 1) {
      if (missing && !ingredients && !steps) throw new Error('ai-empty:EMPTY_FIELDS');
      return {
        title: title || (typeof parsed.title === 'string' ? parsed.title.trim() : ''),
        ingredients,
        steps,
      };
    }
  }
}

/** 기록한 요리에 대한 AI 요리팁 — 재료 교체·추가, 조리법 변형 */
export async function variationTipsFromAi(entry: CookEntry): Promise<string[]> {
  const memo = entry.memo.trim();
  const lines: string[] = [
    '너는 집밥 요리 조언을 해 주는 셰프야. 아래 기록을 보고 다음에 해먹을 때 더 맛있어지는 팁을 알려 줘.',
    '',
    '[기록]',
    `- 음식 이름: ${entry.title}`,
    `- 재료:\n${entry.ingredients.trim() || '(적어 두지 않음)'}`,
    `- 조리법:\n${entry.steps.trim() || '(적어 두지 않음)'}`,
  ];
  if (memo) lines.push(`- 메모: ${memo}`);
  lines.push(
    '',
    '[규칙]',
    '- 팁은 3~4개, 각각 한 문장으로 짧게 적어 줘. 번호나 글머리 기호는 붙이지 마.',
    '- "맛있게 해 보세요" 같은 뻔한 말 말고, 무엇을 얼마만큼 바꾸면 맛이 어떻게 달라지는지 분량 수치까지 넣어 구체적으로 적어 줘. 예: 간장을 1큰술 줄이고 설탕 1작은술을 넣으면 단맛이 살아나요.',
    '- 간 맞추기, 식감, 향, 재료 교체·추가, 조리 순서·불 조절 중에서 서로 겹치지 않게 골고루 골라 줘.',
    '- 기록에 적힌 재료와 조리법을 전제로 하고, 없는 재료를 이미 있는 것처럼 말하지 마.',
    '- 집에 흔히 있거나 마트에서 구하기 쉬운 재료 위주로 제안하고, 비싸거나 구하기 힘든 재료는 피해 줘.',
    '- 메모에 아쉬웠던 점이 적혀 있으면 그걸 해결하는 팁을 먼저 넣어 줘.',
    '- 답은 JSON으로만 해 줘: {"tips":["팁", ...]}',
  );
  const parsed = await askGeminiJson<{ tips?: unknown }>([{ text: lines.join('\n') }]);
  const tips = asLines(parsed.tips).split('\n').filter(Boolean);
  if (!tips.length) throw new Error('ai-empty:EMPTY_FIELDS');
  return tips;
}

export function aiErrorText(failure: unknown): string {
  const code = failure instanceof Error ? failure.message : '';
  if (code === 'no-key') return '설정에서 Gemini API 키를 먼저 넣어 주세요.';
  if (code.startsWith('bad-key')) {
    return 'Gemini API 키를 확인해 주세요. 설정에서 다시 넣을 수 있어요.';
  }
  if (code.startsWith('ai-http-404')) {
    return '고른 AI 모델을 쓸 수 없어요. 설정 → AI 연결에서 다른 모델로 바꿔 주세요.';
  }
  if (code.startsWith('ai-http-429')) {
    return 'AI 사용 한도에 걸렸어요. 1분쯤 뒤에 다시 해 주세요.';
  }
  if (/^ai-http-(500|502|503|504)/.test(code)) {
    return 'AI 서버가 잠시 붐벼요. 잠시 뒤 다시 해 주세요.';
  }
  if (code === 'ai-network') return 'AI에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.';
  if (code.startsWith('ai-empty')) return 'AI 답이 비어 왔어요. 다시 한 번 해 주세요.';
  if (code === 'ai-parse') return 'AI 답 형식이 깨져 왔어요. 다시 한 번 해 주세요.';
  /* 모르는 사유는 코드를 함께 보여 줘 다음에 원인을 바로 알 수 있게 한다 */
  return `AI가 답하지 못했어요${code ? ` (${code})` : ''}. 잠시 뒤 다시 해 주세요.`;
}
