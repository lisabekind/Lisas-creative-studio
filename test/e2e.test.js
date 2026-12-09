// End-to-end test of the studio pipeline with a deterministic AI stub.
// Simulates the app (events/ + inbox/ files in the data repo) and the
// scheduled run (tick). No real AI calls, no real media.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lcs-test-'));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: 'stub' });

const { setAiStub } = await import('../src/ai/claude.js');
const { stub } = await import('./ai-stub.js');
const { db } = await import('../src/db.js');
const { applyEvents, importInbox } = await import('../src/events.js');
const { tick } = await import('../src/pipeline/index.js');
const { ffmpeg } = await import('../src/media/ffmpeg.js');

setAiStub(stub);
await db.init();
after(() => fs.rm(dataDir, { recursive: true, force: true }));

let seq = 0;
async function appEvent(type, payload = {}) {
  await fs.mkdir(path.join(dataDir, 'events'), { recursive: true });
  const at = new Date(Date.now() + seq++).toISOString();
  await fs.writeFile(path.join(dataDir, 'events', `${at.replace(/[:.]/g, '')}-${seq}.json`), JSON.stringify({ type, at, ...payload }));
}
async function run(opts = {}) {
  await applyEvents();
  const inbox = await importInbox();
  const r = await tick({ newRun: true, ...opts });
  await db.flush();
  return { ...r, inbox };
}

test('full pipeline: inbox → analyse → stories → radar → production → approval', { timeout: 300000 }, async () => {
  const inbox = path.join(dataDir, 'inbox');
  await fs.mkdir(inbox, { recursive: true });
  for (let i = 0; i < 4; i++) {
    const buf = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: ['#AD1F55', '#EC8A52', '#2B2024', '#E9B796'][i] } })
      .composite([{ input: Buffer.from(`<svg width="1600" height="1200"><circle cx="${400 + i * 200}" cy="600" r="300" fill="#F1E8DD"/></svg>`) }])
      .jpeg().withExif({ IFD0: { DateTime: '2025:12:06 17:3' + i + ':00' } }).toBuffer();
    await fs.writeFile(path.join(inbox, `20251206173${i}00-test${i}.jpg`), buf);
  }
  const vid = path.join(inbox, '20251206173500-clip.mp4');
  await ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-metadata', 'creation_time=2025-12-06T17:35:00Z', vid]);
  await fs.copyFile(vid, path.join(dataDir, 'clip-copy.mp4'));

  await fs.writeFile(path.join(inbox, '20251206180000-ctx-ab12.context.json'), JSON.stringify({ files: '20251206173000-test0.jpg\n', text: 'Weihnachtsmarkt in Westerstede' }));

  const r = await run();
  assert.equal(r.inbox.imported, 5, JSON.stringify(r.inbox));
  const noted = db.find('media', (m) => m.lisaNote === 'Weihnachtsmarkt in Westerstede');
  assert.equal(noted.length, 1, 'upload note attached to its file');
  assert.deepEqual(await fs.readdir(inbox), [], 'inbox emptied');
  const s = r.steps;
  assert.equal(s.analyze, 5, JSON.stringify(s));
  assert.equal(s.radar, 2, JSON.stringify(s));
  // Lisa decides: nothing is produced before she approves a pitch
  assert.equal(s.produce, 'nichts fällig', JSON.stringify(s));
  const pitches = db.find('ideas', (i) => i.status === 'suggested');
  assert.equal(pitches.length, 2);
  assert.ok(pitches.every((i) => i.found && i.hookOptions.length >= 2), 'pitch with hook options');
  for (const i of pitches) await appEvent('idea.approve', { id: i.id, hook: i.hookOptions[1] });
  const rp = await run();
  assert.ok(Array.isArray(rp.steps.produce) && rp.steps.produce.length >= 1, JSON.stringify(rp.steps));
  assert.ok(db.find('posts', (p) => p.status === 'ready').every((p) => p.hook === 'Neugier-Hook zwei'), 'approved hook is used');

  // duplicate detection
  await fs.rename(path.join(dataDir, 'clip-copy.mp4'), path.join(inbox, '20251207-again.mp4'));
  assert.equal((await importInbox()).duplicates, 1);

  // photo originals are dropped after ingest, display masters stay
  const photo = db.find('media', (m) => m.kind === 'photo')[0];
  assert.equal(photo.originalKey, null);
  await fs.access(path.join(dataDir, photo.displayKey));

  // child face covered with an emoji sticker, checked, then usable
  const masked = db.find('media', (m) => m.masked && m.mask.faces.length);
  assert.equal(masked.length, 1, 'child face covered');
  assert.equal(masked[0].restricted, false);
  assert.equal(masked[0].mask.state, 'ok');
  await fs.access(path.join(dataDir, masked[0].maskedKey));

  // strangers blurred (no lock, no extra check)
  const blurred = db.find('media', (m) => m.mask?.blur?.length);
  assert.equal(blurred.length, 1, 'stranger face blurred');
  assert.equal(blurred[0].masked, true);
  assert.equal(blurred[0].restricted, false);

  const restricted = db.find('media', (m) => m.restricted);
  assert.equal(restricted.length, 1, 'identifiable child is held back');
  const ready = db.find('posts', (p) => p.status === 'ready');
  assert.ok(ready.length >= 1);
  for (const p of ready) assert.ok(!(p.mediaIds || []).includes(restricted[0].id), 'restricted media never used');
  const reel = ready.find((p) => p.format === 'reel');
  assert.ok(reel, 'reel produced');
  assert.ok((await fs.stat(path.join(dataDir, reel.assets.videoKey))).size > 10000, 'reel rendered');

  // hook options: pick a custom hook → re-rendered without AI
  assert.ok(reel.hookOptions.length >= 3);
  await appEvent('post.hook', { id: reel.id, hook: 'Wer Schokolade liebt, ist hier richtig', custom: true });
  const rh = await run({ only: ['hooks'] });
  assert.ok(Array.isArray(rh.steps.hooks), JSON.stringify(rh.steps));
  const hooked = db.get('posts', reel.id);
  assert.equal(hooked.hook, 'Wer Schokolade liebt, ist hier richtig');
  assert.equal(hooked.hookPending, null);
  assert.ok(hooked.hookOptions.length >= 4);
  assert.ok(hooked.caption.startsWith('Wer Schokolade liebt'));
  assert.equal(hooked.plan.segments[0].text.content, 'Wer Schokolade liebt, ist hier richtig');
  assert.ok(hooked.version === reel.version + 1);
  assert.equal(hooked.title, 'Wer Schokolade liebt, ist hier richtig');
  assert.equal(hooked.plan.cover.title, 'Wer Schokolade liebt, ist hier richtig');
  assert.equal(hooked.recaptionPending, true, 'new hook gets a new caption');

  // caption rewritten to fit the hook
  await appEvent('post.recaption', { id: reel.id });
  await run({ only: ['captions'] });
  const recap = db.get('posts', reel.id);
  assert.ok(recap.caption.startsWith('Wer Schokolade liebt, ist hier richtig\n\nNeue Caption'), recap.caption);
  assert.equal(recap.recaptionPending, false);

  // releasing a child photo is refused
  await appEvent('media.update', { id: restricted[0].id, released: true });
  await applyEvents();
  assert.ok(!db.get('media', restricted[0].id).released);

  // revise → re-produce → approve → posted
  await appEvent('post.revise', { id: reel.id, comment: 'Hook ruhiger' });
  const r2 = await run({ only: ['produce'] });
  assert.ok(Array.isArray(r2.steps.produce), JSON.stringify(r2.steps));
  assert.equal(db.get('posts', reel.id).version, 3);
  assert.equal(db.get('posts', reel.id).status, 'ready');
  await appEvent('post.approve', { id: reel.id });
  await appEvent('post.posted', { id: reel.id });
  await applyEvents();
  assert.equal(db.get('posts', reel.id).status, 'published');
  assert.equal(db.find('feedback', (f) => f.postId === reel.id).length >= 2, true);

  // little ideas + assistant (asynchronous)
  await appEvent('note.add', { text: 'Schoko-Hotel Frühstück filmen' });
  await appEvent('chat.message', { msgId: 'c_test1', text: 'Was soll ich am Wochenende drehen?' });
  const r3 = await run({ only: ['assistant'] });
  assert.equal(r3.steps.assistant, 1);
  const chat = db.get('chat', 'main').messages;
  assert.equal(chat.at(-1).text, 'Hallo Lisa!');
  assert.equal(db.count('notes'), 2, 'note + assistant action');
  assert.deepEqual(await fs.readdir(path.join(dataDir, 'events')), [], 'events consumed');

  // database files are what the app reads
  const posts = JSON.parse(await fs.readFile(path.join(dataDir, 'db/posts.json'), 'utf8'));
  assert.ok(posts.some((p) => p.id === reel.id && p.status === 'published'));
  assert.ok(db.get('settings', 'lastTick'));

  // Lisa moves a photo into a new story
  await appEvent('media.story', { id: blurred[0].id, storyId: 'new', title: 'Schoko-Hotel' });
  await applyEvents();
  const moved = db.get('media', blurred[0].id);
  assert.equal(db.get('stories', moved.storyId).title, 'Schoko-Hotel');
  assert.equal(moved.storyLocked, true);
});
