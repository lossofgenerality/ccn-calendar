// CCN Calendar · service worker: the page works offline; reminders open the calendar when tapped.
// Calls to the kernel are never cached here (the page keeps its own cache of events).
// © Computational Classnotes · CC BY-NC-SA 4.0
const VERSION = 'CAL 1.0a1 · 2026.11.28-1500';
const CACHE = 'ccn-calendar-' + VERSION;
const SHELL = ['./', 'index.html', 'privacy.html', 'manifest.webmanifest', 'css/app.css', 'js/app.js', 'js/api.js', 'js/recur.js', 'js/ics.js', 'js/ui.js', 'js/views.js', 'js/dialogs.js',
  'fonts/ibm-plex-sans-latin-400-normal.woff2', 'fonts/ibm-plex-sans-latin-600-normal.woff2', 'fonts/ibm-plex-sans-latin-ext-400-normal.woff2', 'fonts/ibm-plex-sans-latin-ext-600-normal.woff2',
  'fonts/bricolage-grotesque-latin-700-normal.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-32.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  // older caches of this page are replaced by the new one
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ccn-calendar-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // the page itself: network first, so that a new release is seen at once; cached copy when offline
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(ws => { for (const w of ws) { w.navigate(url); return w.focus(); } return self.clients.openWindow(url); }));
});
