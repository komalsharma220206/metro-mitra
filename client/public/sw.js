const CACHE_NAME = 'metro-reminder-v1';
const APP_SHELL = ['/', '/manifest.webmanifest', '/icons/metro-icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;

  // Network-first for API station/network metadata so offline PWA keeps working
  if (url.pathname.startsWith('/api/network') || url.pathname.startsWith('/api/stations')) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          return res;
        })
        .catch(() => caches.match(event.request)),
    );
    return;
  }

  if (url.origin === self.location.origin && !url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          return res;
        })
        .catch(() => caches.match(event.request).then((r) => r || caches.match('/'))),
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Metro Reminder',
    body: 'Approaching your metro destination.',
    tag: 'metro-reminder-alert',
    requireInteraction: true,
    sessionId: '',
    notificationId: '',
  };

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/metro-icon.svg',
      badge: '/icons/metro-icon.svg',
      tag: payload.tag,
      renotify: true,
      requireInteraction: payload.requireInteraction !== false,
      vibrate: [300, 120, 300, 120, 450],
      data: payload,
      actions: [
        { action: 'ack', title: 'Acknowledge' },
        { action: 'dismiss', title: 'Dismiss' },
      ],
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action || 'open';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        client.postMessage({
          type: 'NOTIFICATION_ACTION',
          action,
          notificationId: data.notificationId,
          sessionId: data.sessionId,
        });
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    }),
  );
});
