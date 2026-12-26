/* BeaconHer PWA service worker. Notification sound is controlled by the recipient device/browser. */
const CACHE = 'beaconher-shell-v1';
const SHELL = ['./', './index.html', './contact.html', './track.html', './manifest.webmanifest', './config.js', './auth.js', './cloud.js', './activity.js', './assets/logo.svg', './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('beaconher-shell-') && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
    const key = path ? './' + path : './index.html';
    event.respondWith(fetch(req).then(res => { const copy=res.clone(); caches.open(CACHE).then(c=>c.put(key,copy)); return res; }).catch(() => caches.match(key).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  if (/\.(?:js|css|webmanifest|svg|png|ico)$/.test(url.pathname)) {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok) { const copy=res.clone(); caches.open(CACHE).then(c=>c.put(req,copy)); } return res; })));
  }
});
self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'BeaconHer', {
    body: d.body || '', tag: d.tag || 'beaconher-alert', icon: './assets/icons/icon-192.png', badge: './assets/icons/icon-192.png',
    requireInteraction: !!d.urgent, renotify: true, vibrate: d.urgent ? [300, 100, 300, 100, 300] : [150],
    data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.navigate?.(target); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});
