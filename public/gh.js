// Minimal GitHub client for the private data repository.
// The token is a fine-grained personal access token limited to that one
// repository (Contents: read & write). It stays on this device.
const KEY = 'lcs.gh';

export function conn() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}

export async function saveConn(c) {
  localStorage.setItem(KEY, JSON.stringify(c));
  await idbSet('conn', c); // for the service worker (media requests)
}

export async function clearConn() {
  localStorage.removeItem(KEY);
  await idbSet('conn', null);
}

// ---- tiny IndexedDB key/value store shared with sw.js ----
function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('lcs', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function idbSet(k, v) {
  try {
    const d = await idb();
    await new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); });
  } catch { /* private mode */ }
}

const API = 'https://api.github.com';
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

async function gh(path, { method = 'GET', body, accept = 'application/vnd.github+json', headers = {} } = {}) {
  const c = conn();
  if (!c?.token) throw Object.assign(new Error('Nicht verbunden'), { code: 'NOCONN' });
  const res = await fetch(`${API}${path}`, {
    method, cache: 'no-store',
    headers: { Authorization: `Bearer ${c.token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) throw Object.assign(new Error('Der Zugangsschlüssel ist ungültig oder abgelaufen.'), { code: 'NOCONN', status: 401 });
  return res;
}

const repoPath = (p = '') => { const c = conn(); return `/repos/${enc(c.owner)}/${enc(c.repo)}${p}`; };

/** Check token + repository access. */
export async function verify(c) {
  const res = await fetch(`${API}/repos/${enc(c.owner)}/${enc(c.repo)}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json' } });
  if (res.status === 404 || res.status === 401) throw new Error('Repository nicht gefunden oder kein Zugriff mit diesem Schlüssel.');
  if (!res.ok) throw new Error(`GitHub antwortet mit ${res.status}`);
  const r = await res.json();
  if (!r.private) throw new Error('Das Daten-Repository muss privat sein.');
  if (r.permissions && !r.permissions.push) throw new Error('Der Schlüssel braucht Schreibrecht (Contents: Read and write).');
  return r;
}

// ---- JSON documents with ETag caching ----
const etags = new Map(); // path -> { etag, data }

export async function readJson(path, fallback = null) {
  const cached = etags.get(path);
  const res = await gh(repoPath(`/contents/${enc(path)}`), { accept: 'application/vnd.github.raw+json', headers: cached ? { 'If-None-Match': cached.etag } : {} });
  if (res.status === 304 && cached) return cached.data;
  if (res.status === 404) return fallback;
  if (!res.ok) throw new Error(`Laden fehlgeschlagen (${res.status})`);
  const data = await res.json();
  etags.set(path, { etag: res.headers.get('ETag'), data });
  return data;
}

export async function listDir(path) {
  const res = await gh(repoPath(`/contents/${enc(path)}`));
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Laden fehlgeschlagen (${res.status})`);
  return res.json();
}

function toBase64(bytes) {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(s);
}

/** Create a new file (never overwrites). */
const dataUrlBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).slice(String(r.result).indexOf(',') + 1));
  r.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'));
  r.readAsDataURL(blob);
});

/** Upload a (large) file with real progress; base64 via the browser's native encoder, body as Blob (no giant JS strings). */
function putWithProgress(path, blobBody, onProgress) {
  const c = conn();
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', `${API}${repoPath(`/contents/${enc(path)}`)}`);
    x.setRequestHeader('Authorization', `Bearer ${c.token}`);
    x.setRequestHeader('Accept', 'application/vnd.github+json');
    x.setRequestHeader('X-GitHub-Api-Version', '2022-11-28');
    x.setRequestHeader('Content-Type', 'application/json');
    x.timeout = 15 * 60 * 1000;
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    x.onload = () => resolve({ ok: x.status >= 200 && x.status < 300, status: x.status, json: async () => JSON.parse(x.responseText || '{}') });
    x.onerror = () => reject(new Error('Keine Verbindung – bitte WLAN prüfen und erneut versuchen'));
    x.ontimeout = () => reject(new Error('Zeitüberschreitung – die Datei ist sehr groß, bitte im WLAN erneut versuchen'));
    x.send(blobBody);
  });
}

export async function createFile(path, data, message, onProgress) {
  if (typeof data !== 'string') {
    const b64 = await dataUrlBase64(data);
    for (let attempt = 0; attempt < 3; attempt++) {
      const body = new Blob(['{"message":', JSON.stringify(message), ',"content":"', b64, '"}'], { type: 'application/json' });
      const res = await putWithProgress(path, body, onProgress);
      if (res.ok) return res.json();
      if (res.status === 401) throw Object.assign(new Error('Der Zugangsschlüssel ist ungültig oder abgelaufen.'), { code: 'NOCONN', status: 401 });
      if (res.status === 409 || res.status >= 500) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Speichern fehlgeschlagen (${res.status})`);
    }
    throw new Error('GitHub ist gerade beschäftigt – bitte gleich noch einmal.');
  }
  const bytes = new TextEncoder().encode(data);
  const body = { message, content: toBase64(bytes) };
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await gh(repoPath(`/contents/${enc(path)}`), { method: 'PUT', body });
    if (res.ok) return res.json();
    if (res.status === 409 || res.status >= 500) { await new Promise((r) => setTimeout(r, 800 * (attempt + 1))); continue; }
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Speichern fehlgeschlagen (${res.status})`);
  }
  throw new Error('GitHub ist gerade beschäftigt – bitte gleich noch einmal.');
}

/** Raw file as Blob (used by the service worker too, see sw.js). */
export async function readBlob(path) {
  const res = await gh(repoPath(`/contents/${enc(path)}`), { accept: 'application/vnd.github.raw+json' });
  if (!res.ok) throw new Error(`Datei nicht gefunden (${res.status})`);
  return res.blob();
}
