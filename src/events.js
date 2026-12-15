// Applies what Lisa did in the app. The app never edits the database directly:
// it adds small event files (events/*.json) and uploads (inbox/*) to the data
// repository. Each studio run applies them here and removes them, so the app
// and the run never edit the same file (no git conflicts).
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { db, newId, now, logActivity } from './db.js';
import { storage } from './storage.js';
import { registerUpload, ingestMedia } from './media/ingest.js';
import { recordFeedback } from './pipeline/learn.js';
import { brandProfile, DEFAULT_BRAND_PROFILE } from './brand.js';
import { subscribe } from './push.js';
import { addUserMessage, clearChat } from './assistant.js';
import { changeEmoji, setBlur } from './pipeline/faces.js';
import { moveMedia } from './pipeline/stories.js';
import { EMOJI } from './media/mask.js';

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.heic': 'image/heic', '.heif': 'image/heif', '.webp': 'image/webp', '.mov': 'video/quicktime', '.mp4': 'video/mp4', '.m4v': 'video/mp4' };

async function list(dir) {
  try { return (await fsp.readdir(dir)).filter((f) => !f.startsWith('.')).sort(); } catch { return []; }
}

/** Import everything in inbox/ (iPhone Shortcut or app upload). */
export async function importInbox() {
  const dir = path.join(config.dataDir, 'inbox');
  let fresh = 0, dupes = 0;
  const errors = [];
  // notes Lisa added while uploading: <stamp>-ctx-<id>.context.json { files: [...], text }
  const notes = new Map();
  for (const f of (await list(dir)).filter((x) => x.endsWith('.context.json'))) {
    try {
      const c = JSON.parse(await fsp.readFile(path.join(dir, f), 'utf8'));
      const text = String(c.text || '').trim().slice(0, 3000);
      // the app sends an array; the iPhone shortcut sends the names as text, one per line
      const files = Array.isArray(c.files) ? c.files : String(c.files || '').split(/[\n,]+/);
      if (text) for (const name of files.map((x) => String(x).trim()).filter(Boolean)) notes.set(name, text);
    } catch { /* ignore broken file */ }
    await fsp.rm(path.join(dir, f), { force: true });
  }
  // large app uploads arrive in parts: <name>.part-001-of-003 … join them once all are there
  const PART = /^(.*)\.part-(\d{3})-of-(\d{3})$/;
  const groups = new Map();
  for (const f of await list(dir)) {
    const m = f.match(PART);
    if (!m) continue;
    if (!groups.has(m[1])) groups.set(m[1], { total: Number(m[3]), parts: [] });
    groups.get(m[1]).parts.push(f);
  }
  for (const [name, g] of groups) {
    if (g.parts.length < g.total) continue; // still uploading – next run
    const target = path.join(dir, name);
    await fsp.rm(target, { force: true });
    for (const part of g.parts.sort()) await fsp.appendFile(target, await fsp.readFile(path.join(dir, part)));
    for (const part of g.parts) await fsp.rm(path.join(dir, part), { force: true });
  }
  for (const f of await list(dir)) {
    if (PART.test(f)) continue;
    const file = path.join(dir, f);
    const name = f.replace(/^\d{8,}[-_]([0-9a-f]{4}-)?/, '');
    try {
      const { media, duplicate } = await registerUpload(file, { filename: name, mime: MIME[path.extname(name).toLowerCase()], source: 'inbox' });
      if (notes.has(f)) addNote(media.id, notes.get(f));
      if (duplicate) dupes++;
      else { fresh++; await ingestMedia(media); }
      await fsp.rm(file, { force: true });
    } catch (e) {
      errors.push(`${name}: ${e.message}`);
      if (e.status === 415) await fsp.rename(file, path.join(config.dataDir, 'inbox', `.unsupported-${f}`)).catch(() => {});
    }
  }
  if (fresh) logActivity('import', `${fresh} neue Medien importiert`, {});
  return { imported: fresh, duplicates: dupes, errors };
}

function addNote(id, text) {
  const m = db.get('media', id);
  if (!m || !text) return;
  const lisaNote = m.lisaNote && !m.lisaNote.includes(text) ? `${m.lisaNote}\n${text}` : text;
  db.patch('media', id, { lisaNote });
  // let the story be re-named/re-planned with the new information
  if (m.storyId && db.get('stories', m.storyId)) db.patch('stories', m.storyId, { needsNaming: true });
}

const markUsed = (p) => {
  for (const id of p.mediaIds || []) {
    const m = db.get('media', id);
    if (m) db.patch('media', id, { usedInPosts: [...new Set([...(m.usedInPosts || []), p.id])] });
  }
};

const handlers = {
  // ----- posts -----
  'post.approve'(e) {
    const p = db.get('posts', e.id);
    if (!p || !['ready', 'approved'].includes(p.status)) return 'nicht freigebbar';
    const caption = typeof e.caption === 'string' && e.caption.trim() ? e.caption : p.caption;
    db.patch('posts', p.id, { status: 'approved', approvedAt: e.at, caption, captionEdited: caption !== p.caption, feedback: [...(p.feedback || []), { action: 'approve', at: e.at }] });
    recordFeedback({ postId: p.id, action: 'approve', comment: caption !== p.caption ? `Caption selbst angepasst. Vorher: „${p.caption.slice(0, 400)}“ Nachher: „${caption.slice(0, 400)}“` : '' });
    if (p.ideaId) db.patch('ideas', p.ideaId, { status: 'approved' });
    logActivity('approved', `Freigegeben: ${p.title}`, { postId: p.id });
  },
  'post.revise'(e) {
    const p = db.get('posts', e.id);
    if (!p || !e.comment?.trim() || !['ready', 'approved'].includes(p.status)) return 'nicht überarbeitbar';
    recordFeedback({ postId: p.id, action: 'revise', comment: e.comment });
    db.patch('posts', p.id, { status: 'revising', revisionRequest: e.comment, feedback: [...(p.feedback || []), { action: 'revise', comment: e.comment, at: e.at }] });
    logActivity('revise', `Überarbeitung angefragt: ${p.title}`, { postId: p.id });
  },
  'post.discard'(e) {
    const p = db.get('posts', e.id);
    if (!p) return 'unbekannt';
    recordFeedback({ postId: p.id, action: 'discard', reason: e.reason || '' });
    if (p.ideaId) db.patch('ideas', p.ideaId, { status: 'discarded' });
    db.patch('posts', p.id, { status: 'discarded', discardReason: e.reason || '', feedback: [...(p.feedback || []), { action: 'discard', comment: e.reason || '', at: e.at }] });
    logActivity('discard', `Verworfen: ${p.title}`, { postId: p.id });
  },
  'media.blur'(e) {
    setBlur(e.id, e.off);
  },
  'media.emoji'(e) {
    if (EMOJI[e.emoji] || e.size) changeEmoji(e.id, EMOJI[e.emoji] ? e.emoji : null, e.size);
  },
  'post.hook'(e) {
    const p = db.get('posts', e.id);
    const hook = String(e.hook || '').trim().slice(0, 140);
    if (!p || !hook || !['ready', 'approved'].includes(p.status)) return;
    const opts = [...(p.hookOptions || [p.hook]).filter(Boolean)];
    if (!opts.some((o) => o.trim().toLowerCase() === hook.toLowerCase())) opts.push(hook);
    const pending = hook === p.hook ? null : hook;
    if (pending) recordFeedback({ postId: p.id, action: 'hook', comment: `${e.custom ? 'Eigenen Hook geschrieben' : 'Anderen Hook-Vorschlag gewählt'}: „${hook}“ statt „${p.hook}“. Vorschläge waren: ${opts.map((o) => `„${o}“`).join(', ')}` });
    db.patch('posts', p.id, { hookOptions: opts, hookPending: pending, step: pending ? 'Hook wird eingebaut' : null, ...(pending && p.status === 'approved' ? { status: 'ready' } : {}), feedback: [...(p.feedback || []), { action: 'hook', comment: hook, custom: !!e.custom, at: e.at }] });
  },
  'post.recaption'(e) {
    const p = db.get('posts', e.id);
    if (!p || !['ready', 'approved'].includes(p.status)) return;
    db.patch('posts', p.id, { recaptionPending: true, ...(p.status === 'approved' ? { status: 'ready' } : {}), step: p.step || 'Caption wird neu geschrieben' });
  },
  'post.posted'(e) {
    const p = db.get('posts', e.id);
    if (!p || p.status !== 'approved') return 'erst freigeben';
    markUsed(p);
    db.patch('posts', p.id, { status: 'published', publishedManually: true, publishedAt: e.at, permalink: e.permalink || null });
    logActivity('published', `Von Lisa gepostet: ${p.title}`, { postId: p.id });
  },

  // ----- ideas -----
  // Lisa approves a pitch (and picks a hook) – only then is it planned and produced.
  'idea.approve'(e) {
    const i = db.get('ideas', e.id);
    if (!i || !['suggested', 'archived'].includes(i.status)) return 'nicht freigebbar';
    const hook = String(e.hook || i.hook || '').trim().slice(0, 140);
    const format = ['reel', 'carousel', 'story'].includes(e.format) ? e.format : i.format;
    const options = [...new Set([...(i.hookOptions || [i.hook]), hook].filter(Boolean))];
    const status = format === 'story' ? 'story' : e.date ? 'planned' : 'accepted';
    db.patch('ideas', i.id, {
      status, format, hook, hookOptions: options, approvedHook: hook, lisaApproved: true, approvedAt: e.at, plannedBy: 'lisa',
      ...(e.note ? { lisaPitchNote: String(e.note).slice(0, 1000) } : {}),
      ...(e.date ? { plannedDate: e.date, plannedTime: e.time || i.recommendedTime || '18:30' } : {}),
    });
    const picked = hook !== i.hook ? `Lisa hat einen anderen Hook gewählt${e.custom ? ' (selbst geschrieben)' : ''}: „${hook}“ statt „${i.hook}“. Vorschläge waren: ${(i.hookOptions || []).map((o) => `„${o}“`).join(', ')}` : `Lisa hat den Hook „${hook}“ freigegeben.`;
    db.put('feedback', { id: newId('fb_'), ideaId: i.id, postId: null, action: 'idea_approved', comment: `${picked}${e.note ? ` Anmerkung: ${e.note}` : ''}`, at: e.at, processed: false });
    logActivity('calendar', `Von dir freigegeben: ${i.title} (${{ reel: 'Reel', carousel: 'Carousel', story: 'Story' }[format]})`, {});
  },
  'idea.plan'(e) {
    const i = db.get('ideas', e.id);
    if (!i) return 'unbekannt';
    db.patch('ideas', i.id, { status: i.format === 'story' ? 'story' : 'planned', plannedDate: e.date || i.recommendedDate, plannedTime: e.time || i.recommendedTime || '18:30', plannedBy: 'lisa', lisaApproved: true, approvedHook: i.approvedHook || i.hook, approvedAt: i.approvedAt || e.at });
  },
  'idea.discard'(e) {
    const i = db.get('ideas', e.id);
    if (!i) return 'unbekannt';
    db.put('feedback', { id: newId('fb_'), ideaId: i.id, postId: null, action: 'idea_discarded', comment: e.reason || '', at: e.at, processed: true });
    db.put('learnings', { id: newId('l_'), text: `Idee verworfen: „${i.title}“ (${i.format})${e.reason ? ` – Grund: ${e.reason}` : ''}. Ähnliche Ansätze vermeiden.`, source: 'feedback', weight: 2, active: true });
    db.patch('ideas', i.id, { status: 'discarded' });
  },
  'idea.unplan'(e) { if (db.get('ideas', e.id)) db.patch('ideas', e.id, { status: 'suggested', plannedDate: null }); },
  'idea.move'(e) { const i = db.get('ideas', e.id); if (i && e.date) db.patch('ideas', i.id, { plannedDate: e.date, plannedTime: e.time || i.plannedTime }); },
  'idea.format'(e) { if (db.get('ideas', e.id)) db.patch('ideas', e.id, { format: ['carousel', 'story'].includes(e.format) ? e.format : 'reel' }); },

  // ----- little ideas -----
  'note.add'(e) {
    const audioKey = typeof e.audioKey === 'string' && /^notes\/[\w.-]+$/.test(e.audioKey) ? e.audioKey : null;
    db.put('notes', { id: e.noteId || newId('n_'), text: String(e.text || '').slice(0, 5000), audioKey, source: 'app', createdAt: e.at });
  },
  'note.update'(e) { if (db.get('notes', e.id)) db.patch('notes', e.id, { text: String(e.text || '').slice(0, 5000) }); },
  async 'note.delete'(e) {
    const n = db.get('notes', e.id);
    if (n?.audioKey) await storage.del(n.audioKey);
    db.del('notes', e.id);
  },

  // ----- learnings -----
  'learning.add'(e) { if (e.text?.trim()) db.put('learnings', { id: newId('l_'), text: String(e.text).slice(0, 500), source: 'lisa', weight: 5, active: true }); },
  'learning.delete'(e) { if (db.get('learnings', e.id)) db.patch('learnings', e.id, { active: false, retiredAt: e.at, retiredBy: 'lisa' }); },

  // ----- library -----
  'media.update'(e) {
    const m = db.get('media', e.id);
    if (!m) return 'unbekannt';
    const changes = {};
    if (typeof e.excluded === 'boolean') changes.excluded = e.excluded;
    // Lisa can release material the privacy gate held back – never identifiable children.
    if (typeof e.released === 'boolean') {
      if (e.released && m.analysis?.people?.childIdentifiable) return 'Kind erkennbar – bleibt gesperrt';
      changes.released = e.released;
    }
    if (e.retry && m.status === 'error') changes.status = m.analysisKey ? 'ingested' : 'new';
    db.patch('media', m.id, changes);
  },
  'media.note'(e) {
    const m = db.get('media', e.id);
    if (!m) return 'unbekannt';
    const text = String(e.text || '').trim().slice(0, 3000);
    db.patch('media', m.id, { lisaNote: text || null });
    if (text && m.storyId && db.get('stories', m.storyId)) db.patch('stories', m.storyId, { needsNaming: true });
  },
  'media.story'(e) {
    moveMedia(e.id, e.storyId, e.title);
  },
  'story.note'(e) {
    const s = db.get('stories', e.id);
    if (s) db.patch('stories', s.id, { lisaNote: String(e.text || '').trim().slice(0, 3000) || null });
  },
  'story.rename'(e) {
    const s = db.get('stories', e.id);
    if (s) db.patch('stories', s.id, { ...(e.title ? { title: String(e.title).slice(0, 120) } : {}), ...(e.place !== undefined ? { place: String(e.place).slice(0, 120) } : {}), renamedBy: 'lisa' });
  },

  // ----- settings -----
  'settings.brand'(e) {
    if (e.reset) return void db.saveSetting('brand', { ...DEFAULT_BRAND_PROFILE });
    const cur = brandProfile();
    for (const k of ['voice', 'pillars', 'audience', 'rules', 'focusThemes', 'extraNotes']) if (e.brand?.[k] !== undefined) cur[k] = e.brand[k];
    db.saveSetting('brand', cur);
  },
  'settings.production'(e) {
    const cur = db.setting('production');
    db.saveSetting('production', { ...cur, maxReady: Math.max(1, Math.min(10, Number(e.maxReady) || cur.maxReady || 4)), ...(e.postsPerWeek ? { postsPerWeek: Math.max(1, Math.min(14, Number(e.postsPerWeek))) } : {}) });
  },
  'settings.notifications'(e) { db.saveSetting('notifications', { enabled: !!e.enabled }); },
  'push.subscribe'(e) { subscribe(e.subscription, e.ua); },

  // ----- assistant -----
  'chat.message'(e) { if (e.text?.trim()) addUserMessage(e.text, e.msgId, e.at); },
  'chat.clear'() { clearChat(); },
};

/** Apply all events in events/ in chronological order; returns a summary. */
export async function applyEvents() {
  const dir = path.join(config.dataDir, 'events');
  const out = { applied: 0, skipped: [] };
  const events = [];
  for (const f of await list(dir)) {
    if (!f.endsWith('.json')) continue;
    try { events.push({ f, e: JSON.parse(await fsp.readFile(path.join(dir, f), 'utf8')) }); }
    catch { out.skipped.push(`${f}: unlesbar`); }
  }
  events.sort((a, b) => String(a.e.at || a.f).localeCompare(String(b.e.at || b.f)));
  for (const { f, e } of events) {
    const h = handlers[e.type];
    try {
      const r = h ? await h({ ...e, at: e.at || now() }) : 'unbekannter Typ';
      if (typeof r === 'string') out.skipped.push(`${e.type}: ${r}`); else out.applied++;
    } catch (err) {
      out.skipped.push(`${e.type}: ${err.message}`);
    }
    await fsp.rm(path.join(dir, f), { force: true });
  }
  // remember which events were handled so the app can drop its local overlay
  if (events.length) db.saveSetting('events', { lastAppliedAt: now(), lastBatch: events.map((x) => x.f).slice(-200) });
  return out;
}

export const EVENT_TYPES = Object.keys(handlers);
