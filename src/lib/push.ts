/**
 * 웹 푸시 켜기/끄기.
 *
 * VITE_VAPID_PUBLIC_KEY 가 빌드에 들어 있어야 브라우저가 구독을 만들 수 있다.
 * 없으면 화면은 'VAPID 키 설정 후 활성화됩니다'라고만 알려 준다.
 */

import {
  fetchPushSubscriptionPrefs,
  removePushSubscription,
  savePushSubscription,
  SUPABASE_KEY,
  SUPABASE_URL,
  supabase,
  updatePushSubscriptionPrefs,
  normalizeCalendarTime,
  type PushPrefs,
} from './supabase';

export type { PushPrefs };
export type PushPrefKey = 'budget' | 'calendar';

export { normalizeCalendarTime };

export const DEFAULT_PUSH_PREFS: PushPrefs = { budget: true, calendar: true, calendarTime: '09:00' };

const PREFS_KEY = 'rb_push_prefs';

/** 이 기기에 저장해 둔 알림 종류 설정 (없으면 둘 다 켜짐). */
export function readPushPrefs(): PushPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<PushPrefs> | null;
    return {
      budget: raw?.budget !== false,
      calendar: raw?.calendar !== false,
      calendarTime: normalizeCalendarTime(raw?.calendarTime),
    };
  } catch {
    return { ...DEFAULT_PUSH_PREFS };
  }
}

/** 이 기기의 알림 종류 설정을 localStorage 에 남긴다 — 앱을 열 때 띄우는 오늘 일정 알림도 같은 값을 본다. */
export function writePushPrefs(prefs: PushPrefs): void {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        budget: prefs.budget !== false,
        calendar: prefs.calendar !== false,
        calendarTime: normalizeCalendarTime(prefs.calendarTime),
      }),
    );
  } catch {
    /* 저장하지 못해도 화면 상태는 유지된다 */
  }
}

export const PUSH_VAPID_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim();

export const pushSupported =
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;

export type PushResult =
  | 'ok'
  | 'denied'
  | 'no-key'
  | 'unsupported'
  | 'save-failed'
  | 'error';

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = `${base64}${'='.repeat((4 - (base64.length % 4)) % 4)}`
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported) return null;
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.ready);
  } catch {
    return null;
  }
}

/** 지금 이 기기가 푸시를 받도록 등록돼 있는지. */
export async function pushIsOn(): Promise<boolean> {
  const reg = await registration();
  if (!reg) return false;
  try {
    return Boolean(await reg.pushManager.getSubscription());
  } catch {
    return false;
  }
}

/** 푸시를 켠다 — 알림 허용 → 구독 → push_subscriptions 에 저장(지금 고른 알림 종류 포함). */
export async function enablePush(email: string, prefs?: PushPrefs): Promise<PushResult> {
  if (!pushSupported) return 'unsupported';
  if (!PUSH_VAPID_KEY) return 'no-key';
  if (typeof Notification === 'undefined') return 'unsupported';

  let permission = Notification.permission;
  if (permission === 'default') permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';

  try {
    const reg = await registration();
    if (!reg) return 'unsupported';
    const existing = await reg.pushManager.getSubscription();
    const subscription =
      existing ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(PUSH_VAPID_KEY) as BufferSource,
      }));
    const saved = await savePushSubscription(email, subscription.toJSON() as PushSubscriptionJSON, prefs);
    return saved ? 'ok' : 'save-failed';
  } catch {
    return 'error';
  }
}

/** 이 기기 구독에 저장된 알림 종류 설정을 불러온다 (없거나 칸이 아직 없으면 null). */
export async function loadPushPrefs(): Promise<PushPrefs | null> {
  const reg = await registration();
  if (!reg) return null;
  try {
    const subscription = await reg.pushManager.getSubscription();
    if (!subscription) return null;
    const prefs = await fetchPushSubscriptionPrefs(subscription.endpoint);
    if (!prefs) return null;
    // 서버에 발송 시각 칸이 아직 없으면('') 이 기기에 저장해 둔 시각을 그대로 둔다.
    const merged = { ...prefs, calendarTime: prefs.calendarTime || readPushPrefs().calendarTime };
    writePushPrefs(merged);
    return merged;
  } catch {
    return null;
  }
}

/**
 * 앱을 열 때 이 기기 구독을 표에 다시 남긴다 (v1.19.91).
 * 구독 행이 지워졌거나(발송 실패로 정리됨) endpoint 가 바뀌어도, 설정 화면은
 * '켜짐 + 설정 시각'으로 보이는데 서버에는 보낼 구독이 없어 알림이 안 오는
 * 상태가 될 수 있었다. 열 때마다 현재 구독·계정·설정을 다시 저장해 맞춘다.
 * 서버에 저장된 설정이 있으면 그 값을, 없으면 이 기기 저장값을 쓴다.
 */
export async function refreshPushSubscription(email: string): Promise<PushPrefs | null> {
  const address = email.trim().toLowerCase();
  if (!address) return loadPushPrefs();
  const reg = await registration();
  if (!reg) return null;
  try {
    const subscription = await reg.pushManager.getSubscription();
    if (!subscription) return null;
    const server = await fetchPushSubscriptionPrefs(subscription.endpoint);
    const prefs: PushPrefs = server
      ? { ...server, calendarTime: server.calendarTime || readPushPrefs().calendarTime }
      : readPushPrefs();
    await savePushSubscription(address, subscription.toJSON() as PushSubscriptionJSON, prefs);
    writePushPrefs(prefs);
    return prefs;
  } catch {
    return null;
  }
}

export type PushPrefSaveResult = 'ok' | 'no-subscription' | 'not-ready' | 'error';

/** 이 기기 구독의 알림 종류 설정(가계부 / 일정)을 저장한다. */
export async function updatePushPrefs(email: string, prefs: PushPrefs): Promise<PushPrefSaveResult> {
  const reg = await registration();
  if (!reg) return 'no-subscription';
  let subscription: PushSubscription | null = null;
  try {
    subscription = await reg.pushManager.getSubscription();
  } catch {
    subscription = null;
  }
  if (!subscription) return 'no-subscription';
  const result = await updatePushSubscriptionPrefs(subscription.endpoint, prefs, email);
  if (result === 'ok') return 'ok';
  if (result === 'not-ready') return 'not-ready';
  if (result === 'missing') {
    // 표에서 구독 행이 사라졌으면 지금 이 기기 구독으로 다시 저장한다.
    const saved = await savePushSubscription(email, subscription.toJSON() as PushSubscriptionJSON, prefs);
    return saved ? 'ok' : 'error';
  }
  return 'error';
}

/**
 * 지금 이 기기로 테스트 알림 한 건을 보낸다 — push-on-budget-entry Edge Function 의 test 모드.
 * 함수가 아직 배포되지 않았으면 'not-deployed' 로 알려 준다.
 */
export async function sendTestPush(email: string): Promise<{ sent: number } | 'no-subscription' | 'not-deployed' | 'error'> {
  const address = email.trim().toLowerCase();
  if (!address) return 'error';
  const url = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/push-on-budget-entry`;
  let bearer = SUPABASE_KEY;
  try {
    const { data } = await supabase.auth.getSession();
    bearer = data.session?.access_token ?? SUPABASE_KEY;
  } catch {
    /* 세션이 없으면 anon 키로 부른다 (함수는 --no-verify-jwt 로 배포된다) */
  }
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ test: true, email: address }),
    });
    if (response.status === 404) return 'not-deployed';
    let body: { ok?: boolean; sent?: number; error?: string } = {};
    try {
      body = (await response.json()) as { ok?: boolean; sent?: number; error?: string };
    } catch {
      /* 본문이 없을 수 있다 */
    }
    if (!response.ok || body.ok === false) return 'error';
    const sent = Number(body.sent ?? 0);
    return sent > 0 ? { sent } : 'no-subscription';
  } catch {
    return 'error';
  }
}

/** 푸시를 끈다 — 구독을 지우고 표에서도 지운다. */
export async function disablePush(): Promise<void> {
  const reg = await registration();
  if (!reg) return;
  try {
    const subscription = await reg.pushManager.getSubscription();
    if (!subscription) return;
    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();
    await removePushSubscription(endpoint);
  } catch {
    /* 이미 꺼졌으면 그대로 */
  }
}

/** 지금 한국 시간 HH:MM */
function nowKstTime(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00';
  return `${get('hour')}:${get('minute')}`;
}

/** 같은 일정 알림이 겹쳐 실행돼도 한 번만 뜨게, 표시 전에 먼저 차지한 일정 표시 */
const claimedToday = new Set<string>();
const todayTimers = new Set<string>();

/**
 * 오늘 일정 기기 알림 — 앱을 연 날, 설정한 발송 시각이 지난 뒤 일정마다 한 번만 띄운다.
 *
 * 중복 방지 (v1.19.66):
 * - 일정 목록이 여러 번 갱신돼 이 함수가 겹쳐 실행돼도, 표시 전에 동기적으로
 *   localStorage 에 먼저 기록해 두 번째 실행은 같은 일정을 다시 띄우지 않는다.
 *   (예전에는 표시가 끝난 뒤에 기록해서 겹친 실행이 둘 다 '아직 안 보냄'으로 봤다.)
 * - 같은 제목·시각 일정이 여러 캘린더/가계부에 겹쳐 있어도 한 번만 띄운다.
 * - 서버 푸시로 이미 떠 있는 알림(같은 tag)이 있으면 다시 띄우지 않는다.
 * - 설정한 발송 시각 전에는 띄우지 않는다 (서버 발송과 겹치지 않게).
 * - 발송 시각이 한참 지난 뒤 앱을 열어도 늦게 띄우지 않는다 (v1.19.67).
 *   예전에는 시각이 지난 뒤 언제 앱을 열든 그때 띄워서, 서버 푸시(기본 09:00)와
 *   기기 알림(설정 시각 이후 앱 연 때)이 제각각인 시각에 왔다.
 *   이제 설정 시각부터 15분 안에만 띄우고, 그 뒤에는 그날 기기 알림을 건너뛴다.
 */
export async function notifyTodayEvents(
  events: { id: string; title: string; start_date: string; end_date: string; start_time?: string | null }[],
): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const prefs = readPushPrefs();
  // 일정 알림을 꺼 둔 기기에는 띄우지 않는다 (v1.18.53).
  if (!prefs.calendar) return;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' });
  const wanted = normalizeCalendarTime(prefs.calendarTime);
  if (nowKstTime() < wanted) {
    // 발송 시각 전에 앱을 열었으면 그 시각에 한 번 다시 확인한다 (앱이 열려 있는 동안만).
    const [year, month, day] = today.split('-').map(Number);
    const [hour, minute] = wanted.split(':').map(Number);
    const target = Date.UTC(year, month - 1, day, hour - 9, minute);
    const wait = target - Date.now();
    const timerKey = `${today}:${wanted}`;
    if (wait > 0 && wait < 24 * 60 * 60 * 1000 && !todayTimers.has(timerKey)) {
      todayTimers.add(timerKey);
      window.setTimeout(() => {
        todayTimers.delete(timerKey);
        void notifyTodayEvents(events);
      }, wait + 1000);
    }
    return;
  }
  // 설정 시각부터 15분이 지났으면 늦게 띄우지 않는다 — 알림은 정한 시각에만 온다.
  const [wantedHour, wantedMinute] = wanted.split(':').map(Number);
  const [nowHour, nowMinute] = nowKstTime().split(':').map(Number);
  if (nowHour * 60 + nowMinute - (wantedHour * 60 + wantedMinute) >= 15) return;
  const todays = events.filter((event) => event.start_date <= today && today <= event.end_date);
  if (!todays.length) return;
  const key = `rb_calendar_push_${today}`;
  let sent: string[] = [];
  try { sent = JSON.parse(localStorage.getItem(key) ?? '[]') as string[]; } catch { sent = []; }
  const signature = (event: (typeof todays)[number]) =>
    `sig:${event.title.trim()}|${event.start_time ? event.start_time.slice(0, 5) : ''}`;
  const seen = new Set<string>();
  const fresh = todays.filter((event) => {
    const sig = signature(event);
    if (seen.has(event.id) || seen.has(sig)) return false;
    seen.add(event.id);
    seen.add(sig);
    return !sent.includes(event.id) && !sent.includes(sig) && !claimedToday.has(`${today}:${event.id}`) && !claimedToday.has(`${today}:${sig}`);
  });
  if (!fresh.length) return;
  // 표시하기 전에 먼저 기록한다 — 겹쳐 실행된 호출이 같은 일정을 다시 띄우지 못하게.
  fresh.forEach((event) => {
    claimedToday.add(`${today}:${event.id}`);
    claimedToday.add(`${today}:${signature(event)}`);
  });
  try {
    localStorage.setItem(
      key,
      JSON.stringify([...sent, ...todays.flatMap((event) => [event.id, signature(event)])]),
    );
  } catch { /* 저장 실패해도 claimedToday 가 이 실행 중 중복은 막는다 */ }
  const reg = await registration();
  for (const event of fresh) {
    const when = event.start_time ? `${event.start_time.slice(0, 5)} · ` : '';
    const tag = `calendar-${event.id}-${today}`;
    const options = { body: `${when}${event.title}`, tag, renotify: false, icon: './icon-192.png' };
    if (reg) {
      // 서버 푸시로 이미 떠 있는 같은 알림이 있으면 다시 띄우지 않는다.
      const existing = await reg.getNotifications({ tag }).catch(() => []);
      if (existing.length) continue;
      await reg.showNotification('오늘 일정', options);
    } else {
      new Notification('오늘 일정', options);
    }
  }
}
