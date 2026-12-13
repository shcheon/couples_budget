/**
 * 구글 캘린더와 직접 주고받기.
 *
 * 구글 로그인 때 받은 access token(session.provider_token)으로
 * Google Calendar API 를 부른다. 토큰은 1시간이면 만료되므로 sessionStorage 에
 * 만료 시각과 함께 잠깐 담아 두고, 401 이 오면 화면에서 '다시 연결'을 안내한다.
 */

import type { CalendarEvent, EventDraft } from '../types';

const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const TIMEZONE = 'Asia/Seoul';
const TOKEN_KEY = 'cb_gcal_token';

/** 캘린더 권한이 없거나 토큰이 만료됐을 때 — 화면은 '다시 연결'을 보여 준다. */
export class GcalAuthError extends Error {
  constructor(message = 'calendar_auth') {
    super(message);
    this.name = 'GcalAuthError';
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

/* ---------------------------------------------------------------- API */

async function call<T>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (response.status === 401 || response.status === 403) {
    clearCachedGcalToken();
    throw new GcalAuthError();
  }
  if (!response.ok) {
    let detail = '';
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      detail = body.error?.message ?? '';
    } catch {
      /* 본문이 없을 수 있다 */
    }
    throw new Error(detail || `gcal ${response.status}`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** [from, to] (YYYY-MM-DD) 사이의 일정. 반복 일정은 각 날짜로 펼쳐서 받는다. */
export async function listGcalEvents(
  token: string,
  from: string,
  to: string,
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
    }>(token, `${API}?${params.toString()}`);
    (body.items ?? []).forEach((item) => out.push(item));
    pageToken = body.nextPageToken ?? '';
    if (!pageToken) break;
  }
  return out;
}

/** 구글 일정 -> 표(calendar_events)의 한 줄. id 는 가계부마다 다르게 붙인다. */
export function gcalToEvent(item: GcalEvent, ledgerId: string): CalendarEvent | null {
  const gcalId = String(item.id ?? '').trim();
  const startPart = item.start ?? {};
  const endPart = item.end ?? {};
  const startDate = String(startPart.date ?? startPart.dateTime ?? '').slice(0, 10);
  if (!gcalId || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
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
  return {
    id: `g_${ledgerId.replace(/-/g, '').slice(0, 8)}_${gcalId}`,
    ledger_id: ledgerId,
    title: String(item.summary ?? '').trim().slice(0, 120) || '(제목 없음)',
    start_date: startDate,
    end_date: endDate,
    is_all_day: allDay,
    start_time: startTime,
    end_time: endTime,
    gcal_id: gcalId,
    owner_tag: 'Google',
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

/** 새 일정을 구글 캘린더(primary)에 넣는다. */
export async function createGcalEvent(token: string, draft: EventDraft): Promise<GcalEvent> {
  return call<GcalEvent>(token, API, {
    method: 'POST',
    body: JSON.stringify(bodyOf(draft)),
  });
}

/** 이미 있는 일정을 고친다. */
export async function updateGcalEvent(
  token: string,
  gcalId: string,
  draft: EventDraft,
): Promise<GcalEvent> {
  return call<GcalEvent>(token, `${API}/${encodeURIComponent(gcalId)}`, {
    method: 'PATCH',
    body: JSON.stringify(bodyOf(draft)),
  });
}

/** 일정을 지운다. */
export async function deleteGcalEvent(token: string, gcalId: string): Promise<void> {
  await call<void>(token, `${API}/${encodeURIComponent(gcalId)}`, { method: 'DELETE' });
}
