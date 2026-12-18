/**
 * 웹 푸시 켜기/끄기.
 *
 * VITE_VAPID_PUBLIC_KEY 가 빌드에 들어 있어야 브라우저가 구독을 만들 수 있다.
 * 없으면 화면은 'VAPID 키 설정 후 활성화됩니다'라고만 알려 준다.
 */

import { removePushSubscription, savePushSubscription, SUPABASE_KEY, SUPABASE_URL, supabase } from './supabase';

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

/** 푸시를 켠다 — 알림 허용 → 구독 → push_subscriptions 에 저장. */
export async function enablePush(email: string): Promise<PushResult> {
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
    const saved = await savePushSubscription(email, subscription.toJSON() as PushSubscriptionJSON);
    return saved ? 'ok' : 'save-failed';
  } catch {
    return 'error';
  }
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

/** 오늘 일정 푸시 — 앱을 연 날, 오늘 일정마다 한 번만 알림을 띄운다 (v1.18.42) */
export async function notifyTodayEvents(
  events: { id: string; title: string; start_date: string; end_date: string; start_time?: string | null }[],
): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' });
  const todays = events.filter((event) => event.start_date <= today && today <= event.end_date);
  if (!todays.length) return;
  const key = `rb_calendar_push_${today}`;
  let sent: string[] = [];
  try { sent = JSON.parse(localStorage.getItem(key) ?? '[]') as string[]; } catch { sent = []; }
  const fresh = todays.filter((event) => !sent.includes(event.id));
  if (!fresh.length) return;
  const reg = await registration();
  for (const event of fresh) {
    const when = event.start_time ? `${event.start_time.slice(0, 5)} · ` : '';
    const options = { body: `${when}${event.title}`, tag: `calendar-${event.id}-${today}`, icon: './icon-192.png' };
    if (reg) await reg.showNotification('오늘 일정', options);
    else new Notification('오늘 일정', options);
  }
  try { localStorage.setItem(key, JSON.stringify([...sent, ...fresh.map((event) => event.id)])); } catch { /* 저장 실패해도 알림은 이미 갔다 */ }
}
