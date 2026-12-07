// Service worker: app shell cache, private media from the data repository, web push.
// Media URLs look like ./blob/<path in data repo>. They are fetched with the
// device's GitHub key (kept in IndexedDB) and cached on the device.
const SHELL_CACHE = 'lcs-shell-v2';
const MEDIA_CACHE = 'lcs-media-v1';
const BASE = new URL('./', self.location).pathname; // e.g. /little-creative-studio/
const SHELL = ['./', 'styles.css', 'app.js', 'store.js', 'gh.js', 'fonts/Fraunces.woff2', 'fonts/Fraunces-Italic.woff2', 'fonts/Manrope.woff2', 'icons/icon-192.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL_CACHE, MEDIA_CACHE].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function conn() {
  return new Promise((resolve) => {
    const r = indexedDB.open('lcs', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => {
      try {
        const q = r.result.transaction('kv').objectStore('kv').get('conn');
        q.onsuccess = () => resolve(q.result || null);
        q.onerror = () => resolve(null);
      } catch { resolve(null); }
    };
    r.onerror = () => resolve(null);
  });
}

const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/mp4', m4a: 'audio/mp4', webm: 'audio/webm', ogg: 'audio/ogg', mp3: 'audio/mpeg' };

async function mediaBlob(key) {
  const cache = await caches.open(MEDIA_CACHE);
  const cacheKey = `${BASE}blob/${key}`;
  const hit = await cache.match(cacheKey);
  if (hit) return hit.blob();
  const c = await conn();
  if (!c?.token) throw new Error('not connected');
  const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`https://api.github.com/repos/${enc(c.owner)}/${enc(c.repo)}/contents/${enc(key)}`, {
    headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = TYPES[key.split('.').pop().toLowerCase()] || res.headers.get('Content-Type') || 'application/octet-stream';
  const blob = new Blob([await res.arrayBuffer()], { type });
  // rendered/media files never change under the same path
  await cache.put(cacheKey, new Response(blob, { headers: { 'Content-Type': type, 'Content-Length': String(blob.size) } }));
  return blob;
}

async function serveMedia(request, key) {
  try {
    const blob = await mediaBlob(key);
    const range = request.headers.get('Range');
    // Safari plays video only with byte-range responses
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const size = blob.size;
      let start = m[1] ? Number(m[1]) : size - Number(m[2]);
      let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      if (!m[1] && m[2]) end = size - 1;
      start = Math.max(0, start);
      return new Response(blob.slice(start, end + 1), { status: 206, headers: { 'Content-Type': blob.type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
    }
    return new Response(blob, { headers: { 'Content-Type': blob.type, 'Content-Length': String(blob.size), 'Accept-Ranges': 'bytes' } });
  } catch (e) {
    return new Response('', { status: 404, statusText: e.message });
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith(`${BASE}blob/`)) {
    e.respondWith(serveMedia(e.request, decodeURIComponent(url.pathname.slice(BASE.length + 5))));
    return;
  }
  // network first for the shell so updates arrive immediately, cache as offline fallback
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(SHELL_CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('./'))));
});

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data.json(); } catch { data = { title: 'Little Creative Studio', body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(data.title || 'Little Creative Studio', { body: data.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: data.url || './' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => {
    for (const c of list) if ('focus' in c) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
