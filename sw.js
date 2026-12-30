// Service worker — Fairlawne Timesheet App
const CACHE_NAME = 'timesheet-v2';
const SHELL = './index.html';
const NET_TIMEOUT = 4000;

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.add(new Request(SHELL, { cache: 'reload' })))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('googleusercontent.com')) return;
  if (req.mode === 'navigate') { event.respondWith(page(event)); return; }
  if (url.origin === self.location.origin || url.hostname === 'cdn.jsdelivr.net') event.respondWith(asset(event));
});

function page(event) {
  const cachedP = caches.open(CACHE_NAME).then(c => c.match(SHELL));
  const fetched = fetch(event.request.url, { cache: 'no-cache', credentials: 'same-origin' });
  event.waitUntil(
    fetched.then(res => res.ok ? caches.open(CACHE_NAME).then(c => c.put(SHELL, res.clone())) : null).catch(() => {})
  );
  return new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done && r) { done = true; resolve(r); } };
    const timer = setTimeout(() => cachedP.then(finish), NET_TIMEOUT);
    fetched.then(res => {
      clearTimeout(timer);
      if (res.ok) finish(res); else cachedP.then(c => finish(c || res));
    }, () => {
      clearTimeout(timer);
      cachedP.then(c => finish(c || Response.error()));
    });
  });
}

async function asset(event) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(event.request);
  const net = fetch(event.request).then(res => {
    if (res.ok || res.type === 'opaque') cache.put(event.request, res.clone());
    return res;
  });
  if (hit) { event.waitUntil(net.catch(() => {})); return hit; }
  return net;
}
