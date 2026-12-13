/**
 * 구글 캘린더와 직접 주고받기.
 *
 * 구글 로그인 때 받은 access token(session.provider_token)으로
 * Google Calendar API 를 부른다. 토큰은 1시간이면 만료되므로 sessionStorage 에
 * 만료 시각과 함께 잠깐 담아 두고, 401 이 오면 화면에서 '다시 연결'을 안내한다.
 *
 * 내 기본 캘린더(primary)만이 아니라 나에게 공유된 캘린더(예: 가족 `Family`)까지
 * 함께 읽고, 일정을 넣을 때는 어느 캘린더에 넣을지 고를 수 있다.
 * - 목록: users/me/calendarList — `calendar.readonly` 권한이 필요하다.
 * - 일정: calendars/{calendarId}/events — `calendar.events` 권한.
 * 목록 권한만 없으면 primary 만으로 조용히 돌아가고, 일정 권한이 없으면 다시 연결.
 */

import type { CalendarEvent, EventDraft } from '../types';

const API_ROOT = 'https://www.googleapis.com/calendar/v3';
const TIMEZONE = 'Asia/Seoul';
const TOKEN_KEY = 'cb_gcal_token';

/** 계정의 기본(내) 캘린더 — API 에서 'primary' 로 부른다. */
export const PRIMARY_CALENDAR = 'primary';

/** 한 번에 훑는 캘린더 수 상한 — 실수로 수십 개를 다 돌지 않게. */
const MAX_CALENDARS = 12;

/** 캘린더 권한이 없거나 토큰이 만료됐을 때 — 화면은 '다시 연결'을 보여 준다. */
export class GcalAuthError extends Error {
  constructor(message = 'calendar_auth') {
    super(message);
    this.name = 'GcalAuthError';
  }
}

/**
 * 토큰은 살아 있지만 그 API 를 부를 권한(scope)이 없을 때.
 * 대표적으로 `calendar.readonly` 없이 `calendarList` 를 부르는 경우다.
 * 화면은 일정(primary)만 보여 주고 '다시 연결하면 가족 캘린더도 함께 보여요'로 안내한다.
 */
export class GcalScopeError extends Error {
  constructor(message = 'calendar_scope') {
    super(message);
    this.name = 'GcalScopeError';
  }
}

interface GcalDatePart {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}

export interface GcalEvent {
  id?: string;
  summary?: string;
  start?: GcalDatePart;
  end?: GcalDatePart;
  status?: string;
}

/** calendarList 가 돌려주는 캘린더 하나. */
export interface GcalCalendar {
  /** API 에 넘기는 캘린더 id (primary 또는 `...@group.calendar.google.com`) */
  id: string;
  /** 화면에 보여 줄 이름 (예: `Family`) */
  summary: string;
  /** owner / writer / reader / freeBusyReader */
  accessRole: string;
  /** 내 기본 캘린더인지 */
  primary: boolean;
}

/** 일정을 읽어 온 캘린더 (gcalToEvent 가 출처를 붙이는 데 쓴다). */
export interface GcalSource {
  id: string;
  summary: string;
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function nextDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  const next = new Date(year, month - 1, date + 1);
  return `${next.getFullYear()}-${pad2(next.getMonth() + 1)}-${pad2(next.getDate())}`;
}

function addHour(time: string): string {
  const [hour, minute] = time.split(':').map(Number);
  const next = (hour + 1) % 24;
  return `${pad2(next)}:${pad2(minute || 0)}`;
}

/* --------------------------------------------------------- 토큰 담아 두기 */

export function cacheGcalToken(token: string): void {
  if (!token) return;
  try {
    sessionStorage.setItem(
      TOKEN_KEY,
      JSON.stringify({ token, until: Date.now() + 50 * 60 * 1000 }),
    );
  } catch {
    /* 저장 못 해도 이번 화면에서는 session 의 토큰으로 부른다 */
  }
}

export function readCachedGcalToken(): string | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: string; until?: number };
    if (!parsed.token || !parsed.until || parsed.until < Date.now()) {
      sessionStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return parsed.token;
  } catch {
    return null;
  }
}

export function clearCachedGcalToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* nothing */
  }
}

/* ------------------------------------------------- 연동 해제 기억하기 */

/**
 * My Page 의 '연동 해제'를 기억한다.
 *
 * 로그인 세션(session.provider_token)에는 구글 캘린더 권한이 남아 있어서,
 * 토큰만 지우면 화면을 새로 열 때 그 토큰이 다시 담겨 저절로 붙어 버린다.
 * 사용자가 직접 해제한 뒤에는 스스로 붙지 않게 localStorage 에 표시를 남기고,
 * '연동하기'를 누르면 그 표시를 지운다.
 */
const RELEASED_KEY = 'cb_gcal_released';

export function markGcalReleased(): void {
  try {
    localStorage.setItem(RELEASED_KEY, '1');
  } catch {
    /* nothing */
  }
}

export function clearGcalReleased(): void {
  try {
    localStorage.removeItem(RELEASED_KEY);
  } catch {
    /* nothing */
  }
}

/** 사용자가 직접 '연동 해제'를 눌러 둔 상태인지. */
export function isGcalReleased(): boolean {
  try {
    return localStorage.getItem(RELEASED_KEY) === '1';
  } catch {
    return false;
  }
}

/* ------------------------------------------------ 캘린더 id 붙이고 떼기 */

/**
 * 표(`calendar_events.gcal_id`)에는 `calendarId::eventId` 로 담는다.
 * 내 기본 캘린더는 예전 값과 똑같이 eventId 만 담아, 이미 쌓인 일정이 그대로 이어진다.
 */
export function joinGcalId(calendarId: string, eventId: string): string {
  const event = String(eventId ?? '').trim();
  if (!event) return '';
  const calendar = String(calendarId ?? '').trim();
  if (!calendar || calendar === PRIMARY_CALENDAR || event.includes('::')) return event;
  return `${calendar}::${event}`;
}

/** `calendarId::eventId` → { calendarId, eventId }. 예전 값(구분자 없음)은 primary 로 본다. */
export function splitGcalId(raw: string | null | undefined): {
  calendarId: string;
  eventId: string;
} {
  const text = String(raw ?? '').trim();
  const at = text.indexOf('::');
  if (at <= 0) return { calendarId: PRIMARY_CALENDAR, eventId: text };
  return { calendarId: text.slice(0, at), eventId: text.slice(at + 2) };
}

/** 화면에 보여 줄 출처 이름 — `Google` 또는 `Google · Family`. */
export function calendarLabel(source: GcalSource | GcalCalendar | null | undefined): string {
  const summary = String(source?.summary ?? '').replace(/\s+/g, ' ').trim();
  if (!summary || source?.id === PRIMARY_CALENDAR) return 'Google';
  return `Google · ${summary.length > 12 ? `${summary.slice(0, 12)}…` : summary}`;
}

/** 캘린더 id 로 짧은 이름 — 이름을 몰라도 출처를 구분할 수 있게. */
export function calendarShortName(calendarId: string): string {
  const clean = String(calendarId ?? '').trim();
  if (!clean || clean === PRIMARY_CALENDAR) return '내 캘린더';
  const local = clean.split('@')[0] ?? clean;
  return local.replace(/[^A-Za-z0-9가-힣]/g, '').slice(0, 12) || '공유 캘린더';
}

/** 이 캘린더에 일정을 넣고 고치고 지울 수 있는지. */
export function canWriteCalendar(calendar: GcalCalendar | null | undefined): boolean {
  return calendar?.accessRole === 'owner' || calendar?.accessRole === 'writer';
}

/**
 * 그대로 두면 앱이 직접 표기하는 공휴일과 겹치거나, 읽기 전용이라 고칠 수 없는 캘린더.
 * (`#holiday@group.v.calendar.google.com`, `#contacts@group.v.calendar.google.com`)
 */
export function isExcludedCalendar(calendarId: string): boolean {
  return /#(holiday|contacts)@group\.v\.calendar\.google\.com$/i.test(String(calendarId ?? '').trim());
}

/** 일정을 훑을 캘린더 목록 — 공휴일·생일 캘린더는 빼고, primary 를 맨 앞에. */
export function calendarsToSync(calendars: readonly GcalCalendar[]): GcalSource[] {
  const usable = calendars
    .filter((calendar) => calendar.id && !isExcludedCalendar(calendar.id))
    .slice(0, MAX_CALENDARS)
    .map((calendar) => ({ id: calendar.id, summary: calendar.summary }));
  if (!usable.some((calendar) => calendar.id === PRIMARY_CALENDAR)) {
    usable.unshift({ id: PRIMARY_CALENDAR, summary: '' });
  } else {
    usable.sort((a, b) => (a.id === PRIMARY_CALENDAR ? -1 : b.id === PRIMARY_CALENDAR ? 1 : 0));
  }
  return usable;
}

/* ---------------------------------------------------------------- API */

interface GcalFailure {
  message: string;
  reasons: string;
}

/** 오류 본문에서 사람이 읽을 문구와 Google 의 reason 을 꺼낸다. */
async function failureDetail(response: Response): Promise<GcalFailure> {
  try {
    const body = (await response.json()) as {
      error?: { message?: string; status?: string; errors?: { reason?: string }[] };
    };
    const reasons = [
      body.error?.status ?? '',
      ...(body.error?.errors ?? []).map((item) => item.reason ?? ''),
    ]
      .filter(Boolean)
      .join(' ');
    return { message: body.error?.message ?? '', reasons };
  } catch {
    return { message: '', reasons: '' };
  }
}

async function call<T>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (response.status === 401) {
    clearCachedGcalToken();
    throw new GcalAuthError();
  }
  if (!response.ok) {
    const { message, reasons } = await failureDetail(response);
    const text = `${message} ${reasons}`.toLowerCase();
    if (response.status === 403 && /scope|insufficient|permission/.test(text)) {
      // 토큰은 살아 있다. 이 API 를 부를 권한이 없을 뿐이라 다시 연결로만 풀린다.
      throw new GcalScopeError(message || 'calendar_scope');
    }
    throw new Error(message || `gcal ${response.status}`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** 캘린더 id 를 경로에 넣는다 — @ 는 그대로 두고 # 같은 글자만 감싼다. */
function calendarPath(calendarId: string): string {
  const clean = String(calendarId ?? '').trim() || PRIMARY_CALENDAR;
  return encodeURIComponent(clean).replace(/%40/g, '@');
}

function eventsUrl(calendarId: string, eventId?: string): string {
  const base = `${API_ROOT}/calendars/${calendarPath(calendarId)}/events`;
  return eventId ? `${base}/${encodeURIComponent(eventId)}` : base;
}

/* ------------------------------------------------------- 캘린더 목록 */

/**
 * 나에게 열려 있는 캘린더 전부(내 캘린더 + 공유 캘린더).
 * `calendar.readonly` 권한이 없으면 GcalScopeError — 화면은 primary 만 쓰면 된다.
 */
export async function listGcalCalendars(token: string): Promise<GcalCalendar[]> {
  const params = new URLSearchParams({ minAccessRole: 'reader', maxResults: '250' });
  const out: GcalCalendar[] = [];
  let pageToken = '';
  for (let page = 0; page < 3; page += 1) {
    if (pageToken) params.set('pageToken', pageToken);
    const body = await call<{
      items?: {
        id?: string;
        summary?: string;
        summaryOverride?: string;
        accessRole?: string;
        primary?: boolean;
        deleted?: boolean;
      }[];
      nextPageToken?: string;
    }>(token, `${API_ROOT}/users/me/calendarList?${params.toString()}`);
    (body.items ?? []).forEach((item) => {
      const id = String(item.id ?? '').trim();
      if (!id || item.deleted) return;
      out.push({
        id,
        summary:
          String(item.summaryOverride ?? item.summary ?? '').replace(/\s+/g, ' ').trim() ||
          calendarShortName(id),
        accessRole: String(item.accessRole ?? 'reader'),
        primary: item.primary === true || id === PRIMARY_CALENDAR,
      });
    });
    pageToken = body.nextPageToken ?? '';
    if (!pageToken) break;
  }
  // 내 캘린더가 먼저, 그다음 이름 순.
  return out.sort((a, b) => {
    if (a.primary !== b.primary) return a.primary ? -1 : 1;
    return a.summary.localeCompare(b.summary, 'ko');
  });
}

/* ------------------------------------------------------------- 일정 */

/** [from, to] (YYYY-MM-DD) 사이의 일정. 반복 일정은 각 날짜로 펼쳐서 받는다. */
export async function listGcalEvents(
  token: string,
  from: string,
  to: string,
  calendarId: string = PRIMARY_CALENDAR,
): Promise<GcalEvent[]> {
  const params = new URLSearchParams({
    timeMin: `${from}T00:00:00+09:00`,
    timeMax: `${to}T23:59:59+09:00`,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
    timeZone: TIMEZONE,
  });
  let pageToken = '';
  const out: GcalEvent[] = [];
  for (let page = 0; page < 4; page += 1) {
    if (pageToken) params.set('pageToken', pageToken);
    const body = await call<{
      items?: GcalEvent[];
      nextPageToken?: string;
    }>(token, `${eventsUrl(calendarId)}?${params.toString()}`);
    (body.items ?? []).forEach((item) => out.push(item));
    pageToken = body.nextPageToken ?? '';
    if (!pageToken) break;
  }
  return out;
}

/** 캘린더 id 로 표에 담을 일정 id 를 만든다 — 같은 구글 일정이면 언제나 같은 id. */
export function mirroredEventId(ledgerId: string, gcalId: string): string {
  const { calendarId, eventId } = splitGcalId(gcalId);
  const head = `g_${String(ledgerId).replace(/-/g, '').slice(0, 8)}`;
  if (calendarId === PRIMARY_CALENDAR) return `${head}_${eventId}`;
  // 공유 캘린더끼리 같은 eventId 가 겹쳐도 표에서 섞이지 않게 짧은 표를 붙인다.
  let hash = 5381;
  for (let index = 0; index < calendarId.length; index += 1) {
    hash = ((hash * 33) ^ calendarId.charCodeAt(index)) >>> 0;
  }
  return `${head}_${hash.toString(36).slice(-5)}_${eventId}`;
}

/** 구글 일정 -> 표(calendar_events)의 한 줄. id 는 가계부·캘린더마다 다르게 붙인다. */
export function gcalToEvent(
  item: GcalEvent,
  ledgerId: string,
  source?: GcalSource | null,
): CalendarEvent | null {
  const eventId = String(item.id ?? '').trim();
  const startPart = item.start ?? {};
  const endPart = item.end ?? {};
  const startDate = String(startPart.date ?? startPart.dateTime ?? '').slice(0, 10);
  if (!eventId || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  const allDay = Boolean(startPart.date);
  let endDate = String(endPart.date ?? endPart.dateTime ?? startDate).slice(0, 10);
  if (allDay && endDate > startDate) {
    // 구글의 종일 일정 종료일은 '그 다음 날'이라 하루 뺀다.
    const [year, month, day] = endDate.split('-').map(Number);
    const before = new Date(year, month - 1, day - 1);
    endDate = `${before.getFullYear()}-${pad2(before.getMonth() + 1)}-${pad2(before.getDate())}`;
  }
  if (endDate < startDate) endDate = startDate;
  const startTime = allDay ? null : String(startPart.dateTime ?? '').slice(11, 16) || null;
  const endTime = allDay ? null : String(endPart.dateTime ?? '').slice(11, 16) || null;
  const calendarId = String(source?.id ?? '').trim() || PRIMARY_CALENDAR;
  const gcalId = joinGcalId(calendarId, eventId);
  return {
    id: mirroredEventId(ledgerId, gcalId),
    ledger_id: ledgerId,
    title: String(item.summary ?? '').trim().slice(0, 120) || '(제목 없음)',
    start_date: startDate,
    end_date: endDate,
    is_all_day: allDay,
    start_time: startTime,
    end_time: endTime,
    gcal_id: gcalId,
    owner_tag: calendarLabel({ id: calendarId, summary: String(source?.summary ?? '') }),
  };
}

function bodyOf(draft: EventDraft): Record<string, unknown> {
  const title = draft.title.trim().slice(0, 120);
  if (draft.all_day) {
    return {
      summary: title,
      start: { date: draft.date },
      end: { date: nextDay(draft.date) },
    };
  }
  const startTime = draft.start_time || '09:00';
  const endTime = draft.end_time || addHour(startTime);
  return {
    summary: title,
    start: { dateTime: `${draft.date}T${startTime}:00`, timeZone: TIMEZONE },
    end: { dateTime: `${draft.date}T${endTime}:00`, timeZone: TIMEZONE },
  };
}

/** 새 일정을 구글 캘린더에 넣는다. calendarId 를 비우면 내 기본 캘린더. */
export async function createGcalEvent(
  token: string,
  draft: EventDraft,
  calendarId: string = PRIMARY_CALENDAR,
): Promise<GcalEvent> {
  return call<GcalEvent>(token, eventsUrl(calendarId), {
    method: 'POST',
    body: JSON.stringify(bodyOf(draft)),
  });
}

/** 이미 있는 일정을 고친다. gcalId 는 `calendarId::eventId` 모양이어도 된다. */
export async function updateGcalEvent(
  token: string,
  gcalId: string,
  draft: EventDraft,
): Promise<GcalEvent> {
  const { calendarId, eventId } = splitGcalId(gcalId);
  return call<GcalEvent>(token, eventsUrl(calendarId, eventId), {
    method: 'PATCH',
    body: JSON.stringify(bodyOf(draft)),
  });
}

/** 일정을 지운다. 이미 지워진 일정(404)은 지운 것으로 본다. */
export async function deleteGcalEvent(token: string, gcalId: string): Promise<void> {
  const { calendarId, eventId } = splitGcalId(gcalId);
  try {
    await call<void>(token, eventsUrl(calendarId, eventId), { method: 'DELETE' });
  } catch (failure) {
    if (failure instanceof Error && /(^|\D)(404|410)(\D|$)|not ?found|gone/i.test(failure.message)) {
      return;
    }
    throw failure;
  }
}
