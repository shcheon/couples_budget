/* 부부 가계부 서비스 워커 — 웹 푸시 받기 + 알림 누르면 앱 열기.
 *
 * 빌드 도구 없이 public/ 에 그대로 두는 파일이라, 캐시·오프라인은 다루지 않는다.
 * (앱 화면은 늘 네트워크에서 최신 장부를 불러온다.)
 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function readPayload(event) {
  if (!event.data) return {};
  try {
    return event.data.json();
  } catch (error) {
    try {
      return { body: event.data.text() };
    } catch (inner) {
      return {};
    }
  }
}

self.addEventListener('push', (event) => {
  const data = readPayload(event);
  const title = data.title || '부부 가계부';
  const options = {
    body: data.body || '새 소식이 있어요.',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: data.tag || 'couple-budget',
    renotify: false,
    data: { url: data.url || './' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target =
    (event.notification.data && event.notification.data.url) || './';

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if ('focus' in client && client.url.indexOf(target.split('?')[0]) >= 0) {
          await client.focus();
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(target);
    })(),
  );
});
