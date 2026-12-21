/**
 * 쿡북 — 해먹은 요리 기록 · 도전(해먹고 싶은 요리) · AI 추천 · AI 셰프의 조언.
 *
 * 기록은 기기 저장(localStorage)을 먼저 보여 주고, DB 표
 * (cookbook_entries, supabase/cookbook.sql)가 있으면 그쪽과 맞춘다.
 * 표가 아직 없으면(SQL 미실행) 기기에만 저장되고 화면에 그 사실을 알린다.
 * 초대 멤버십은 cookbook_members 로 가계부·재무결산과 따로 관리한다.
 * AI는 설정의 Gemini 키(rb_gemini_api_key)를 그대로 쓴다.
 */

import { readGeminiKey } from './gemini';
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
  /** 0(평가 없음)~5 */
  rating: number;
  /** 만든 사람 이름 */
  cookName: string;
  /** 사진 참조 — `local:<id>`(이 기기) 또는 비공개 버킷 경로(src/lib/cookbookPhotos.ts) */
  photoUrl: string;
  createdBy: string;
  updatedAt: string;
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
const CHALLENGE_COLUMNS = 'ledger_id,id,title,ingredients,steps,memo,created_by,updated_at';
const ENTRY_COLUMNS =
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
  created_by: string | null;
  updated_at: string | null;
};

const toChallenge = (row: ChallengeRow): CookChallenge => ({
  id: row.id,
  title: row.title ?? '',
  ingredients: row.ingredients ?? '',
  steps: row.steps ?? '',
  memo: row.memo ?? '',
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
  rating: Math.max(0, Math.min(5, row.rating ?? 0)),
  cookName: row.cook_name ?? '',
  photoUrl: row.photo_url ?? '',
  createdBy: row.created_by ?? '',
  updatedAt: row.updated_at ?? '',
});

const toRow = (spaceId: string, entry: CookEntry) => ({
  ledger_id: spaceId,
  id: entry.id,
  date: entry.date || null,
  title: entry.title.slice(0, 80),
  ingredients: entry.ingredients.slice(0, 4000),
  steps: entry.steps.slice(0, 8000),
  memo: entry.memo.slice(0, 1000),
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
      (parsed as CookEntry[]).filter((entry) => entry && typeof entry.id === 'string'),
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
  const { data, error } = await supabase
    .from(ENTRIES)
    .select(ENTRY_COLUMNS)
    .eq('ledger_id', spaceId);
  if (error) throw new Error(error.message);
  return sortEntries((Array.isArray(data) ? (data as EntryRow[]) : []).map(toEntry));
}

export async function upsertCookEntry(spaceId: string, entry: CookEntry): Promise<void> {
  const { error } = await supabase
    .from(ENTRIES)
    .upsert(toRow(spaceId, entry), { onConflict: 'ledger_id,id' });
  if (error) throw new Error(error.message);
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
      (parsed as CookChallenge[]).filter((item) => item && typeof item.id === 'string'),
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
  const { data, error } = await supabase
    .from(CHALLENGES)
    .select(CHALLENGE_COLUMNS)
    .eq('ledger_id', spaceId);
  if (error) throw new Error(error.message);
  return sortChallenges(
    (Array.isArray(data) ? (data as ChallengeRow[]) : []).map(toChallenge),
  );
}

export async function upsertCookChallenge(
  spaceId: string,
  challenge: CookChallenge,
): Promise<void> {
  const { error } = await supabase
    .from(CHALLENGES)
    .upsert(challengeToRow(spaceId, challenge), { onConflict: 'ledger_id,id' });
  if (error) throw new Error(error.message);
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

export interface CookRecommendation extends CookDraft {
  reason: string;
}

const GEMINI_MODEL = 'gemini-2.5-flash';

export function hasGeminiKey(): boolean {
  return readGeminiKey().trim().length > 0;
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

async function askGemini(parts: GeminiPart[]): Promise<string> {
  const key = readGeminiKey().trim();
  if (!key) throw new Error('no-key');
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
      }),
    },
  );
  if (!response.ok) {
    throw new Error(response.status === 400 || response.status === 403 ? 'bad-key' : 'ai-failed');
  }
  const body = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = (body.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? '')
    .join('')
    .trim();
  if (!text) throw new Error('ai-failed');
  return text;
}

function parseJson<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return JSON.parse(cleaned) as T;
}

const asLines = (value: unknown): string =>
  Array.isArray(value)
    ? value.map((item) => String(item).trim()).filter(Boolean).join('\n')
    : typeof value === 'string'
      ? value.trim()
      : '';

/** 음식 이름이나 사진으로 재료·조리법 초안 만들기 */
export async function draftFromAi(
  title: string,
  photo?: { mimeType: string; data: string },
): Promise<CookDraft> {
  const parts: GeminiPart[] = [
    {
      text:
        '집에서 해먹는 요리 기록의 초안을 만들어 줘. ' +
        (title.trim()
          ? `음식 이름은 "${title.trim()}" 이야.`
          : '첨부한 사진 속 음식을 보고 음식 이름을 정해 줘.') +
        ' 2인분 기준으로 재료는 분량까지, 조리법은 단계별로 짧게 적어 줘. ' +
        'JSON 으로만 답해: {"title":"음식 이름","ingredients":["재료 분량", ...],"steps":["조리 단계", ...]}',
    },
  ];
  if (photo) parts.push({ inlineData: photo });
  const parsed = parseJson<{ title?: unknown; ingredients?: unknown; steps?: unknown }>(
    await askGemini(parts),
  );
  return {
    title: typeof parsed.title === 'string' ? parsed.title.trim() : title.trim(),
    ingredients: asLines(parsed.ingredients),
    steps: asLines(parsed.steps),
  };
}

/** 해먹은 기록을 바탕으로 좋아할 만한 새 요리 추천. kind를 주면 그 종류로 골라 준다 */
export async function recommendFromAi(
  entries: CookEntry[],
  kind = '',
): Promise<CookRecommendation[]> {
  const history = entries
    .slice(0, 30)
    .map((entry) => `- ${entry.title}`)
    .join('\n');
  const text = await askGemini([
    {
      text:
        '아래는 집에서 해먹은 요리 기록이야. 취향에 맞을 만한데 아직 안 해본 새 요리를 3개 추천해 줘. ' +
        (kind.trim() ? `이번에는 "${kind.trim()}" 종류의 음식으로 골라 줘. ` : '') +
        '너무 어렵지 않은 집밥으로, 2인분 기준 재료 분량과 조리 단계를 함께 적어 줘.\n' +
        (history || '(아직 기록이 없음 — 무난한 집밥으로 추천해 줘)') +
        '\nJSON 으로만 답해: {"items":[{"title":"음식 이름","reason":"추천 이유 한 줄",' +
        '"ingredients":["재료 분량", ...],"steps":["조리 단계", ...]}]}',
    },
  ]);
  const parsed = parseJson<{ items?: unknown }>(text);
  const items = Array.isArray(parsed.items) ? parsed.items : [];
  return items
    .map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      return {
        title: typeof row.title === 'string' ? row.title.trim() : '',
        reason: typeof row.reason === 'string' ? row.reason.trim() : '',
        ingredients: asLines(row.ingredients),
        steps: asLines(row.steps),
      };
    })
    .filter((item) => item.title);
}

/** 기록한 요리에 대한 AI 셰프의 조언 — 재료 교체·추가, 조리법 변형 */
export async function variationTipsFromAi(entry: CookEntry): Promise<string[]> {
  const text = await askGemini([
    {
      text:
        `집에서 해먹은 "${entry.title}" 기록이야.\n재료:\n${entry.ingredients || '(없음)'}\n` +
        `조리법:\n${entry.steps || '(없음)'}\n` +
        '다음에 해먹을 때 재료 교체·추가나 조리법을 바꾸면 더 맛있어지는 팁을 3~4개, ' +
        '각각 한 줄로 짧게 알려 줘. JSON 으로만 답해: {"tips":["팁", ...]}',
    },
  ]);
  const parsed = parseJson<{ tips?: unknown }>(text);
  return asLines(parsed.tips).split('\n').filter(Boolean);
}

export function aiErrorText(failure: unknown): string {
  const code = failure instanceof Error ? failure.message : '';
  if (code === 'no-key') return '설정에서 Gemini API 키를 먼저 넣어 주세요.';
  if (code === 'bad-key') return 'Gemini API 키를 확인해 주세요. 설정에서 다시 넣을 수 있어요.';
  return 'AI가 답하지 못했어요. 잠시 뒤 다시 해 주세요.';
}
