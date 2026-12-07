import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import Busboy from 'busboy';
import { config, ROOT, assertProductionConfig } from './config.js';
import { db, newId, now, logActivity } from './db.js';
import { storage } from './storage.js';
import { registerUpload, ingestMedia, tmpDir } from './media/ingest.js';
import { tick, isRunning } from './pipeline/index.js';
import { planCalendar } from './pipeline/radar.js';
import { recordFeedback } from './pipeline/learn.js';
import { upcomingEvents } from './pipeline/seasons.js';
import { usageThisMonth, budgetLimitEur } from './ai/claude.js';
import { brandProfile, DEFAULT_BRAND_PROFILE } from './brand.js';
import { chat, chatHistory, clearChat } from './assistant.js';
import { subscribe, notify } from './push.js';
import { connectInstagram, disconnectInstagram, instagramStatus, publishDue, syncInsights } from './instagram.js';
import { hmac, verifyPublic } from './secrets.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  next();
});

// ---------- auth ----------
const COOKIE = 'lcs_session';
const sessionValue = () => {
  const exp = Math.floor(Date.now() / 1000) + 180 * 86400;
  return `${exp}.${hmac(`session:${exp}`)}`;
};
function validSession(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`${COOKIE}=([^;]+)`));
  if (!m || !config.sessionSecret) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const expected = hmac(`session:${exp}`);
  return expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
const safeEq = (a, b) => !!a && !!b && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
const requireAuth = (req, res, next) => (validSession(req) ? next() : res.status(401).json({ error: 'Bitte anmelden' }));

const attempts = new Map();
app.post('/api/login', (req, res) => {
  const ip = req.ip;
  const a = attempts.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 15 * 60000) { a.n = 0; a.t = Date.now(); }
  if (a.n >= 10) return res.status(429).json({ error: 'Zu viele Versuche – bitte später erneut.' });
  if (!config.appPassword || !safeEq(String(req.body?.password || ''), config.appPassword)) {
    a.n++; attempts.set(ip, a);
    return res.status(401).json({ error: 'Passwort stimmt nicht' });
  }
  attempts.delete(ip);
  res.set('Set-Cookie', `${COOKIE}=${sessionValue()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${180 * 86400}${config.publicUrl.startsWith('https') ? '; Secure' : ''}`);
  res.json({ ok: true });
});
app.post('/api/logout', (req, res) => {
  res.set('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Max-Age=0`);
  res.json({ ok: true });
});
app.get('/api/session', (req, res) => res.json({ authenticated: validSession(req) }));

// Wrap handlers: errors → JSON, always persist changes before answering.
const api = (fn) => async (req, res) => {
  try {
    const out = await fn(req, res);
    await db.flush();
    if (!res.headersSent) res.json(out ?? { ok: true });
  } catch (e) {
    console.error(e);
    await db.flush();
    if (!res.headersSent) res.status(e.status || 500).json({ error: e.message });
  }
};
const notFound = (what = 'Nicht gefunden') => Object.assign(new Error(what), { status: 404 });

// ---------- upload (PWA or iPhone Shortcut) ----------
app.post('/api/upload', (req, res) => {
  const tokenOk = safeEq(bearer(req), config.uploadToken) || safeEq(String(req.query.token || ''), config.uploadToken);
  if (!tokenOk && !validSession(req)) return res.status(401).json({ error: 'Nicht autorisiert' });
  let bb;
  try {
    bb = Busboy({ headers: req.headers, limits: { fileSize: 4 * 1024 * 1024 * 1024, files: 200 } });
  } catch {
    return res.status(400).json({ error: 'multipart/form-data erwartet' });
  }
  const jobs = [];
  let dirP = tmpDir('lcs-up-');
  bb.on('file', (_name, file, info) => {
    jobs.push((async () => {
      const dir = await dirP;
      const dest = path.join(dir, `${newId()}${path.extname(info.filename || '') || ''}`);
      await new Promise((resolve, reject) => file.pipe(fs.createWriteStream(dest)).on('finish', resolve).on('error', reject));
      try {
        const { media, duplicate } = await registerUpload(dest, { filename: info.filename || 'upload', mime: info.mimeType, source: tokenOk ? 'shortcut' : 'app' });
        return { id: media.id, duplicate, filename: info.filename };
      } catch (e) {
        return { error: e.message, filename: info.filename };
      }
    })());
  });
  bb.on('close', async () => {
    try {
      const results = await Promise.all(jobs);
      const fresh = results.filter((r) => r.id && !r.duplicate);
      // Make thumbnails available right away; analysis happens in the background loop.
      for (const r of fresh) await ingestMedia(db.get('media', r.id));
      if (fresh.length) logActivity('import', `${fresh.length} neue Medien importiert`, {});
      await db.flush();
      res.json({ imported: fresh.length, duplicates: results.filter((r) => r.duplicate).length, errors: results.filter((r) => r.error), results });
    } catch (e) {
      res.status(500).json({ error: e.message });
    } finally {
      fsp.rm(await dirP, { recursive: true, force: true });
    }
  });
  req.pipe(bb);
});

// ---------- cron (Cloud Scheduler) ----------
app.post('/api/cron/tick', async (req, res) => {
  if (!safeEq(String(req.headers['x-cron-secret'] || ''), config.cronSecret)) return res.status(401).json({ error: 'forbidden' });
  try {
    res.json(await tick());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------- signed public asset links (for Instagram) ----------
app.get(/^\/pub\/([^/]+)\/(\d+)\/(.+)$/, async (req, res) => {
  const [sig, exp, key] = [req.params[0], req.params[1], req.params[2]];
  if (!verifyPublic(sig, exp, key) || !key.startsWith('posts/')) return res.status(403).end();
  await sendBlob(req, res, key);
});

// ---------- protected media ----------
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.heic': 'image/heic', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
async function sendBlob(req, res, key) {
  try {
    const { size, contentType } = await storage.stat(key);
    const type = contentType || TYPES[path.extname(key).toLowerCase()] || 'application/octet-stream';
    res.set('Content-Type', type);
    res.set('Accept-Ranges', 'bytes');
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    if (req.query.download) res.set('Content-Disposition', `attachment; filename="${path.basename(key)}"`);
    const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
    if (range) {
      const start = range[1] ? Number(range[1]) : size - Number(range[2]);
      const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.status(206).set('Content-Range', `bytes ${start}-${end}/${size}`).set('Content-Length', String(end - start + 1));
      (await storage.stream(key, { start, end })).on('error', () => res.end()).pipe(res);
    } else {
      res.set('Content-Length', String(size));
      (await storage.stream(key)).on('error', () => res.end()).pipe(res);
    }
  } catch {
    res.status(404).end();
  }
}
app.get(/^\/media\/(.+)$/, requireAuth, (req, res) => sendBlob(req, res, req.params[0]));

// ---------- everything below requires login ----------
app.use('/api', requireAuth);

const thumb = (m) => (m?.thumbKey ? `/media/${m.thumbKey}` : null);
const mediaCard = (m) => m && ({
  id: m.id, kind: m.kind, thumb: thumb(m), display: m.displayKey ? `/media/${m.displayKey}` : null,
  original: m.kind === 'video' ? `/media/${m.originalKey}` : null, takenAt: m.takenAt, duration: m.duration, status: m.status,
  description: m.analysis?.description, tags: m.analysis?.tags || [], quality: m.analysis?.quality, potential: m.analysis?.contentPotential,
  storyId: m.storyId, restricted: !!m.restricted && !m.released, restrictedReason: m.restrictedReason, released: !!m.released,
  excluded: !!m.excluded, used: m.usedInPosts?.length || 0, error: m.error || null,
});
function ideaCard(i) {
  const stories = i.storyIds.map((id) => db.get('stories', id)).filter(Boolean);
  const media = stories.flatMap((s) => s.mediaIds.map((id) => db.get('media', id)))
    .filter((m) => m && !m.restricted && m.thumbKey)
    .sort((a, b) => (b.analysis?.contentPotential || 0) - (a.analysis?.contentPotential || 0)).slice(0, 4);
  return { ...i, stories: stories.map((s) => ({ id: s.id, title: s.title })), thumbs: media.map(thumb) };
}
function postCard(p) {
  const a = p.assets || {};
  return {
    ...p, history: undefined,
    cover: a.coverKey ? `/media/${a.coverKey}` : null,
    video: a.videoKey ? `/media/${a.videoKey}` : null,
    slides: (a.slideKeys || []).map((k) => `/media/${k}`),
    idea: p.ideaId ? (({ id, rationale, audience, value, reachPotential, reachReason, plannedDate, plannedTime }) => ({ id, rationale, audience, value, reachPotential, reachReason, plannedDate, plannedTime }))(db.get('ideas', p.ideaId) || {}) : null,
    versions: (p.history || []).length + (p.version ? 1 : 0),
  };
}

app.get('/api/today', api(() => {
  const today = new Date().toLocaleDateString('sv', { timeZone: config.timezone });
  const posts = db.all('posts');
  return {
    briefing: db.get('settings', 'briefing'),
    ready: posts.filter((p) => p.status === 'ready').map(postCard),
    approvedUnscheduled: posts.filter((p) => p.status === 'approved' && !p.scheduledAt && !p.publishedManually).map(postCard),
    inMaking: posts.filter((p) => ['in_making', 'revising'].includes(p.status)).map((p) => ({ id: p.id, title: p.title, step: p.step, status: p.status })),
    next: db.find('ideas', (i) => ['planned', 'producing', 'ready', 'approved'].includes(i.status) && i.plannedDate >= today)
      .sort((a, b) => (a.plannedDate < b.plannedDate ? -1 : 1)).slice(0, 4).map(ideaCard),
    newIdeas: db.find('ideas', (i) => i.status === 'suggested').sort((a, b) => (b.reachPotential || 0) - (a.reachPotential || 0)).slice(0, 3).map(ideaCard),
    activity: db.all('activity').sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 12),
    stats: {
      media: db.count('media'), pending: db.count('media', (m) => ['new', 'ingested'].includes(m.status)),
      stories: db.count('stories', (s) => s.title), restricted: db.count('media', (m) => m.restricted && !m.released),
    },
    usage: usageThisMonth(),
    events: upcomingEvents(new Date(), 21),
    lastTick: db.get('settings', 'lastTick'),
    running: isRunning(),
  };
}));

// ----- Radar / ideas -----
app.get('/api/ideas', api((req) => {
  const status = req.query.status;
  return db.find('ideas', (i) => (status ? status.split(',').includes(i.status) : i.status !== 'discarded'))
    .sort((a, b) => (b.reachPotential || 0) - (a.reachPotential || 0)).map(ideaCard);
}));
app.post('/api/ideas/:id/:action', api((req) => {
  const i = db.get('ideas', req.params.id);
  if (!i) throw notFound();
  const { action } = req.params;
  if (action === 'plan') return db.patch('ideas', i.id, { status: 'planned', plannedDate: req.body.date || i.recommendedDate, plannedTime: req.body.time || i.recommendedTime || '18:30', plannedBy: 'lisa' });
  if (action === 'discard') {
    db.put('feedback', { id: newId('fb_'), ideaId: i.id, postId: null, action: 'idea_discarded', comment: req.body.reason || '', at: now(), processed: true });
    db.put('learnings', { id: newId('l_'), text: `Idee verworfen: „${i.title}“ (${i.format})${req.body.reason ? ` – Grund: ${req.body.reason}` : ''}. Ähnliche Ansätze vermeiden.`, source: 'feedback', weight: 2, active: true });
    return db.patch('ideas', i.id, { status: 'discarded' });
  }
  if (action === 'unplan') return db.patch('ideas', i.id, { status: 'suggested', plannedDate: null });
  if (action === 'move') return db.patch('ideas', i.id, { plannedDate: req.body.date, plannedTime: req.body.time || i.plannedTime });
  if (action === 'format') return db.patch('ideas', i.id, { format: req.body.format === 'carousel' ? 'carousel' : 'reel' });
  throw notFound('Unbekannte Aktion');
}));

// ----- Posts -----
app.get('/api/posts', api((req) => {
  const status = req.query.status?.split(',');
  return db.find('posts', (p) => !status || status.includes(p.status)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).map(postCard);
}));
app.get('/api/posts/:id', api((req) => {
  const p = db.get('posts', req.params.id);
  if (!p) throw notFound();
  return { ...postCard(p), media: (p.mediaIds || []).map((id) => mediaCard(db.get('media', id))).filter(Boolean), history: (p.history || []).map((h) => ({ version: h.version, at: h.at, cover: h.assets?.coverKey ? `/media/${h.assets.coverKey}` : null, video: h.assets?.videoKey ? `/media/${h.assets.videoKey}` : null })) };
}));
app.post('/api/posts/:id/:action', api((req) => {
  const p = db.get('posts', req.params.id);
  if (!p) throw notFound();
  const { action } = req.params;
  const body = req.body || {};
  if (action === 'approve') {
    if (!['ready', 'error'].includes(p.status) && p.status !== 'approved') throw Object.assign(new Error('Nur fertige Beiträge können freigegeben werden'), { status: 409 });
    const caption = typeof body.caption === 'string' && body.caption.trim() ? body.caption : p.caption;
    const out = db.patch('posts', p.id, { status: 'approved', approvedAt: now(), caption, captionEdited: caption !== p.caption, feedback: [...(p.feedback || []), { action: 'approve', at: now() }] });
    recordFeedback({ postId: p.id, action: 'approve', comment: caption !== p.caption ? `Caption selbst angepasst. Vorher: „${p.caption.slice(0, 400)}“ Nachher: „${caption.slice(0, 400)}“` : '' });
    if (p.ideaId) db.patch('ideas', p.ideaId, { status: 'approved' });
    logActivity('approved', `Freigegeben: ${p.title}`, { postId: p.id });
    return postCard(out);
  }
  if (action === 'revise') {
    if (!body.comment?.trim()) throw Object.assign(new Error('Bitte kurz beschreiben, was anders werden soll'), { status: 400 });
    recordFeedback({ postId: p.id, action: 'revise', comment: body.comment });
    logActivity('revise', `Überarbeitung angefragt: ${p.title}`, { postId: p.id });
    return postCard(db.patch('posts', p.id, { status: 'revising', revisionRequest: body.comment, feedback: [...(p.feedback || []), { action: 'revise', comment: body.comment, at: now() }] }));
  }
  if (action === 'discard') {
    recordFeedback({ postId: p.id, action: 'discard', reason: body.reason || '' });
    if (p.ideaId) db.patch('ideas', p.ideaId, { status: 'discarded' });
    logActivity('discard', `Verworfen: ${p.title}`, { postId: p.id });
    return postCard(db.patch('posts', p.id, { status: 'discarded', discardReason: body.reason || '', feedback: [...(p.feedback || []), { action: 'discard', comment: body.reason || '', at: now() }] }));
  }
  if (action === 'schedule') {
    // Explicit approval to auto-publish at a given time (requires Instagram connection).
    if (p.status !== 'approved') throw Object.assign(new Error('Erst freigeben, dann einplanen'), { status: 409 });
    if (body.at && !instagramStatus().connected) throw Object.assign(new Error('Instagram ist noch nicht verbunden (Einstellungen)'), { status: 409 });
    return postCard(db.patch('posts', p.id, { scheduledAt: body.at || null, publishAttempts: 0, publishError: null }));
  }
  if (action === 'posted') {
    // Lisa posted herself (e.g. to add Instagram music)
    for (const id of p.mediaIds || []) {
      const m = db.get('media', id);
      if (m) db.patch('media', id, { usedInPosts: [...new Set([...(m.usedInPosts || []), p.id])] });
    }
    logActivity('published', `Von Lisa gepostet: ${p.title}`, { postId: p.id });
    return postCard(db.patch('posts', p.id, { status: 'published', publishedManually: true, publishedAt: now(), permalink: body.permalink || null }));
  }
  throw notFound('Unbekannte Aktion');
}));

// ----- Calendar -----
app.get('/api/calendar', api((req) => {
  const from = req.query.from || new Date().toISOString().slice(0, 10);
  const to = req.query.to || new Date(Date.now() + 42 * 86400000).toISOString().slice(0, 10);
  const ideas = db.find('ideas', (i) => i.plannedDate && i.plannedDate >= from && i.plannedDate <= to && i.status !== 'discarded').map(ideaCard);
  const published = db.find('posts', (p) => p.status === 'published' && p.publishedAt?.slice(0, 10) >= from && p.publishedAt?.slice(0, 10) <= to).map(postCard);
  const pillars = brandProfile().pillars;
  return { from, to, ideas, published, events: upcomingEvents(new Date(from), 60).filter((e) => e.date <= to), pillars };
}));

// ----- Library -----
app.get('/api/library', api((req) => {
  const q = (req.query.q || '').toLowerCase().trim();
  const filter = req.query.filter || 'all';
  let list = db.all('media');
  if (filter === 'unused') list = list.filter((m) => !m.usedInPosts?.length && !m.restricted);
  if (filter === 'video') list = list.filter((m) => m.kind === 'video');
  if (filter === 'restricted') list = list.filter((m) => m.restricted || m.excluded);
  if (filter === 'pending') list = list.filter((m) => ['new', 'ingested', 'error'].includes(m.status));
  if (q) {
    list = list.filter((m) => {
      const s = db.get('stories', m.storyId || '');
      return [m.analysis?.description, ...(m.analysis?.tags || []), m.analysis?.placeGuess, s?.title, s?.place, m.filename].join(' ').toLowerCase().includes(q);
    });
  }
  list.sort((a, b) => ((a.takenAt || '') < (b.takenAt || '') ? 1 : -1));
  const offset = Number(req.query.offset || 0);
  const stories = db.find('stories', (s) => s.title).sort((a, b) => (a.start < b.start ? 1 : -1)).map((s) => {
    const ms = s.mediaIds.map((id) => db.get('media', id)).filter((m) => m && !m.restricted);
    return { id: s.id, title: s.title, place: s.place, date: s.start.slice(0, 10), count: s.mediaIds.length, unused: ms.filter((m) => !m.usedInPosts?.length).length, thumbs: ms.slice(0, 3).map(thumb), summary: s.summary, pillar: s.pillar };
  });
  return { total: list.length, items: list.slice(offset, offset + 60).map(mediaCard), stories: offset ? undefined : stories };
}));
app.get('/api/media/:id', api((req) => {
  const m = db.get('media', req.params.id);
  if (!m) throw notFound();
  return { ...mediaCard(m), analysis: m.analysis, story: db.get('stories', m.storyId || '') || null, gps: m.gps || null, filename: m.filename };
}));
app.patch('/api/media/:id', api((req) => {
  const m = db.get('media', req.params.id);
  if (!m) throw notFound();
  const changes = {};
  if (typeof req.body.excluded === 'boolean') changes.excluded = req.body.excluded;
  // Lisa can release material the privacy gate held back – except identifiable children.
  if (typeof req.body.released === 'boolean') {
    if (req.body.released && m.analysis?.people?.childIdentifiable) throw Object.assign(new Error('Aufnahmen mit erkennbarem Kind bleiben gesperrt.'), { status: 409 });
    changes.released = req.body.released;
  }
  if (req.body.retry && m.status === 'error') changes.status = m.analysisKey ? 'ingested' : 'new';
  return mediaCard(db.patch('media', m.id, changes));
}));
app.patch('/api/stories/:id', api((req) => {
  const s = db.get('stories', req.params.id);
  if (!s) throw notFound();
  const { title, place } = req.body;
  return db.patch('stories', s.id, { ...(title ? { title } : {}), ...(place !== undefined ? { place } : {}), renamedBy: 'lisa' });
}));

// ----- Insights -----
app.get('/api/insights', api(() => {
  const metrics = db.all('metrics').sort((a, b) => ((a.timestamp || '') < (b.timestamp || '') ? 1 : -1));
  const feedback = db.all('feedback');
  return {
    instagram: instagramStatus(),
    metrics: metrics.slice(0, 40).map((m) => ({ ...m, post: m.postId ? postCard(db.get('posts', m.postId) || {}) : null })),
    followers: db.get('settings', 'followers')?.series || [],
    learnings: db.all('learnings').filter((l) => l.active !== false).sort((a, b) => (b.weight || 1) - (a.weight || 1)),
    feedback: { approved: feedback.filter((f) => f.action === 'approve').length, revised: feedback.filter((f) => f.action === 'revise').length, discarded: feedback.filter((f) => f.action === 'discard').length },
    usage: usageThisMonth(),
    history: db.all('usage').sort((a, b) => (a.id < b.id ? -1 : 1)).map((u) => ({ month: u.id, eur: u.costUsd / config.usdPerEur })),
  };
}));
app.post('/api/insights/sync', api(async () => ({ synced: await syncInsights() })));
app.post('/api/learnings', api((req) => db.put('learnings', { id: newId('l_'), text: String(req.body.text || '').slice(0, 500), source: 'lisa', weight: 5, active: true })));
app.delete('/api/learnings/:id', api((req) => db.patch('learnings', req.params.id, { active: false, retiredAt: now(), retiredBy: 'lisa' })));

// ----- Little Ideas (text + voice notes) -----
app.get('/api/notes', api(() => db.all('notes').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).map((n) => ({ ...n, audio: n.audioKey ? `/media/${n.audioKey}` : null }))));
app.post('/api/notes', (req, res) => {
  if ((req.headers['content-type'] || '').startsWith('application/json')) {
    const n = db.put('notes', { id: newId('n_'), text: String(req.body.text || '').slice(0, 5000), source: 'app' });
    return db.flush().then(() => res.json(n));
  }
  const bb = Busboy({ headers: req.headers, limits: { fileSize: 50 * 1024 * 1024, files: 1 } });
  const fields = {};
  let upload = null;
  bb.on('field', (k, v) => { fields[k] = v; });
  bb.on('file', (_n, file, info) => {
    const chunks = [];
    upload = new Promise((resolve) => { file.on('data', (c) => chunks.push(c)); file.on('end', () => resolve({ buf: Buffer.concat(chunks), info })); });
  });
  bb.on('close', async () => {
    try {
      const id = newId('n_');
      let audioKey = null;
      if (upload) {
        const { buf, info } = await upload;
        const ext = (info.mimeType || '').includes('mp4') ? '.m4a' : (info.mimeType || '').includes('ogg') ? '.ogg' : '.webm';
        audioKey = await storage.put(`notes/${id}${ext}`, buf, info.mimeType || 'audio/webm');
      }
      const n = db.put('notes', { id, text: (fields.text || '').slice(0, 5000), audioKey, source: 'app' });
      await db.flush();
      res.json(n);
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
  req.pipe(bb);
});
app.patch('/api/notes/:id', api((req) => db.patch('notes', req.params.id, { text: String(req.body.text || '').slice(0, 5000) })));
app.delete('/api/notes/:id', api(async (req) => {
  const n = db.get('notes', req.params.id);
  if (n?.audioKey) await storage.del(n.audioKey);
  db.del('notes', req.params.id);
}));

// ----- Assistant -----
app.get('/api/assistant', api(() => chatHistory()));
app.post('/api/assistant', api(async (req) => chat(String(req.body.text || '').slice(0, 4000))));
app.delete('/api/assistant', api(() => clearChat()));

// ----- Settings -----
app.get('/api/settings', api(() => ({
  brand: brandProfile(),
  budget: { monthlyEur: budgetLimitEur() },
  production: { postsPerWeek: config.postsPerWeek, maxReady: db.setting('production').maxReady || 4 },
  notifications: db.setting('notifications', { enabled: true }),
  instagram: instagramStatus(),
  push: { publicKey: config.vapidPublic || null, devices: db.count('pushSubs') },
  upload: { url: `${config.publicUrl}/api/upload`, token: config.uploadToken ? `${config.uploadToken.slice(0, 4)}…` : null },
  models: { strategy: config.modelStrategy, analysis: config.modelAnalysis },
})));
app.put('/api/settings/brand', api((req) => {
  const allowed = ['voice', 'pillars', 'audience', 'rules', 'focusThemes', 'extraNotes'];
  const cur = brandProfile();
  for (const k of allowed) if (req.body[k] !== undefined) cur[k] = req.body[k];
  return db.saveSetting('brand', cur);
}));
app.post('/api/settings/brand/reset', api(() => db.saveSetting('brand', { ...DEFAULT_BRAND_PROFILE })));
app.put('/api/settings/budget', api((req) => {
  const v = Math.max(0, Math.min(500, Number(req.body.monthlyEur)));
  if (!Number.isFinite(v)) throw Object.assign(new Error('Ungültiger Betrag'), { status: 400 });
  return db.saveSetting('budget', { monthlyEur: v });
}));
app.put('/api/settings/production', api((req) => db.saveSetting('production', { maxReady: Math.max(1, Math.min(10, Number(req.body.maxReady) || 4)) })));
app.put('/api/settings/notifications', api((req) => db.saveSetting('notifications', { enabled: !!req.body.enabled })));
app.get('/api/settings/upload-token', api(() => ({ token: config.uploadToken, url: `${config.publicUrl}/api/upload` })));
app.post('/api/instagram/connect', api(async (req) => connectInstagram(String(req.body.token || '').trim())));
app.delete('/api/instagram', api(() => disconnectInstagram()));

// ----- Push -----
app.post('/api/push/subscribe', api((req) => { subscribe(req.body, req.headers['user-agent'] || ''); return { ok: true }; }));
app.post('/api/push/test', api(async () => ({ sent: await notify({ title: 'Little Creative Studio', body: 'Benachrichtigungen funktionieren.', url: '/' }) })));

// ----- Run the studio loop now (from the app) -----
app.post('/api/run', api(async (req) => {
  const only = Array.isArray(req.body?.only) ? req.body.only : undefined;
  const r = await tick({ budgetMs: 9 * 60 * 1000, only });
  await publishDue().catch(() => 0);
  planCalendar();
  return r;
}));

// ---------- static PWA ----------
app.use(express.static(path.join(ROOT, 'public'), {
  setHeaders(res, file) {
    if (file.endsWith('sw.js') || file.endsWith('.html')) res.set('Cache-Control', 'no-cache');
  },
}));
app.get(/^\/(?!api|media|pub).*/, (req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));

export async function start() {
  assertProductionConfig();
  await db.init();
  return new Promise((resolve) => {
    const server = app.listen(config.port, () => {
      console.log(`Little Creative Studio läuft auf :${config.port} (storage=${config.storage})`);
      resolve(server);
    });
    server.requestTimeout = 0;
    server.headersTimeout = 120000;
  });
}

export { app };

if (import.meta.url === `file://${process.argv[1]}`) {
  start();
  const shutdown = async () => { await db.flush(); process.exit(0); };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
