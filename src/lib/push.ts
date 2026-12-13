/**
 * 웹 푸시 켜기/끄기.
 *
 * VITE_VAPID_PUBLIC_KEY 가 빌드에 들어 있어야 브라우저가 구독을 만들 수 있다.
 * 없으면 화면은 'VAPID 키 설정 후 활성화됩니다'라고만 알려 준다.
 */

import { removePushSubscription, savePushSubscription } from './supabase';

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
