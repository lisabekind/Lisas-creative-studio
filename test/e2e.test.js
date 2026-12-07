// End-to-end test of the studio pipeline with a deterministic AI stub.
// Uses synthetic test images – no real AI calls, no real media.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lcs-test-'));
Object.assign(process.env, {
  STORAGE: 'local', DATA_DIR: dataDir, APP_PASSWORD: 'pw', SESSION_SECRET: 'test-secret', UPLOAD_TOKEN: 'up-token',
  CRON_SECRET: 'cron', PORT: '0', AI_PROVIDER: 'stub', SECRETS_KEY: 'a'.repeat(64), MONTHLY_BUDGET_EUR: '20',
});

const { setAiStub } = await import('../src/ai/claude.js');
const { stub } = await import('./ai-stub.js');
const { start } = await import('../src/server.js');
const { ffmpeg } = await import('../src/media/ffmpeg.js');

let server, base, cookie;

async function req(method, url, body, headers = {}) {
  const res = await fetch(base + url, {
    method, headers: { ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: body && !(body instanceof FormData) ? JSON.stringify(body) : body,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, res };
}

before(async () => {
  setAiStub(stub);
  server = await start();
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await fs.rm(dataDir, { recursive: true, force: true });
});

test('auth protects the API', async () => {
  assert.equal((await req('GET', '/api/today')).status, 401);
  assert.equal((await req('POST', '/api/login', { password: 'nope' })).status, 401);
  const r = await req('POST', '/api/login', { password: 'pw' });
  assert.equal(r.status, 200);
  cookie = r.res.headers.get('set-cookie').split(';')[0];
  assert.equal((await req('GET', '/api/today')).status, 200);
});

test('full pipeline: upload → analyse → stories → radar → production → approval', { timeout: 300000 }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lcs-media-'));
  const fd = new FormData();
  for (let i = 0; i < 4; i++) {
    const buf = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: ['#AD1F55', '#EC8A52', '#2B2024', '#E9B796'][i] } })
      .composite([{ input: Buffer.from(`<svg width="1600" height="1200"><circle cx="${400 + i * 200}" cy="600" r="300" fill="#F1E8DD"/></svg>`) }])
      .jpeg().withExif({ IFD0: { DateTime: '2025:12:06 17:3' + i + ':00' } }).toBuffer();
    fd.append('file', new Blob([buf], { type: 'image/jpeg' }), `test${i}.jpg`);
  }
  const vid = path.join(dir, 'clip.mp4');
  await ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-metadata', 'creation_time=2025-12-06T17:35:00Z', vid]);
  fd.append('file', new Blob([await fs.readFile(vid)], { type: 'video/mp4' }), 'clip.mp4');

  // Shortcut-style upload with bearer token (no cookie)
  const saved = cookie; cookie = null;
  const up = await req('POST', '/api/upload', fd, { authorization: 'Bearer up-token' });
  cookie = saved;
  assert.equal(up.status, 200, JSON.stringify(up.json));
  assert.equal(up.json.imported, 5);

  // duplicate detection
  const fd2 = new FormData();
  fd2.append('file', new Blob([await fs.readFile(vid)], { type: 'video/mp4' }), 'again.mp4');
  assert.equal((await req('POST', '/api/upload', fd2)).json.duplicates, 1);

  const run = await req('POST', '/api/run', {});
  assert.equal(run.status, 200, JSON.stringify(run.json));
  const s = run.json.steps;
  assert.equal(s.analyze, 5, JSON.stringify(s));
  assert.ok(s.radar === 2, JSON.stringify(s));
  assert.ok(Array.isArray(s.produce) && s.produce.length >= 1, JSON.stringify(s));

  const lib = await req('GET', '/api/library?filter=restricted');
  assert.equal(lib.json.items.length, 1, 'identifiable child is held back');

  const ready = (await req('GET', '/api/posts?status=ready')).json;
  assert.ok(ready.length >= 1);
  const reel = ready.find((p) => p.format === 'reel');
  assert.ok(reel?.video, 'reel rendered');
  const v = await fetch(base + reel.video, { headers: { cookie, range: 'bytes=0-99' } });
  assert.equal(v.status, 206);

  // the restricted media must never appear in a production
  const restrictedId = lib.json.items[0].id;
  for (const p of ready) assert.ok(!(p.mediaIds || []).includes(restrictedId));

  // revise → re-produce → approve
  assert.equal((await req('POST', `/api/posts/${reel.id}/revise`, { comment: 'Hook ruhiger' })).status, 200);
  const run2 = await req('POST', '/api/run', { only: ['produce'] });
  assert.ok(Array.isArray(run2.json.steps.produce), JSON.stringify(run2.json));
  const revised = (await req('GET', `/api/posts/${reel.id}`)).json;
  assert.equal(revised.version, 2);
  assert.equal(revised.status, 'ready');
  const ap = await req('POST', `/api/posts/${reel.id}/approve`, {});
  assert.equal(ap.json.status, 'approved');
  // scheduling without Instagram connection is refused
  assert.equal((await req('POST', `/api/posts/${reel.id}/schedule`, { at: new Date().toISOString() })).status, 409);

  const today = (await req('GET', '/api/today')).json;
  assert.ok(today.activity.length > 0);
  assert.ok(today.usage.calls > 0);
});

test('signed public links and media protection', async () => {
  const { publicAssetUrl } = await import('../src/secrets.js');
  const posts = (await req('GET', '/api/posts?status=approved,ready')).json;
  const key = posts[0].cover.replace('/media/', '');
  const url = publicAssetUrl(key).replace(/^https?:\/\/[^/]+/, '');
  assert.equal((await fetch(base + url)).status, 200);
  assert.equal((await fetch(base + url.replace(/\/pub\/[^/]+/, '/pub/forged'))).status, 403);
  assert.equal((await fetch(base + posts[0].cover)).status, 401);
});

test('budget cap blocks AI work', async () => {
  await req('PUT', '/api/settings/budget', { monthlyEur: 0 });
  const r = await req('POST', '/api/assistant', { text: 'Hallo' });
  assert.equal(r.status, 402);
  assert.match(r.json.error, /Budget/);
  await req('PUT', '/api/settings/budget', { monthlyEur: 20 });
  assert.equal((await req('POST', '/api/assistant', { text: 'Hallo' })).json.text, 'Hallo Lisa!');
});
