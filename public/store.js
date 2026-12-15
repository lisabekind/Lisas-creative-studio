// Data layer of the app. Reads the studio database (db/*.json) straight from
// the private GitHub repository and turns Lisa's actions into small event
// files (events/*.json) that the next studio run applies. Until then the
// change is shown right away from a local "pending" list.
//
// api(path, opts) keeps the same shape the views have always used.
import * as gh from './gh.js';

const COLL = ['media', 'stories', 'ideas', 'posts', 'notes', 'learnings', 'feedback', 'activity', 'chat', 'settings', 'metrics', 'usage', 'pushSubs'];
const TZ = 'Europe/Berlin';
const PKEY = 'lcs.pending';
let D = null; // collection -> Map(id -> doc)
let loadedAt = 0;

const now = () => new Date().toISOString();
const isoDay = (d = new Date()) => new Date(d).toLocaleDateString('sv', { timeZone: TZ });
const rid = (p) => p + Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-6);
const err = (msg, status = 400) => Object.assign(new Error(msg), { status });
export const blobUrl = (key) => (key ? `blob/${key}` : null);

const all = (c) => [...(D?.[c]?.values() || [])];
const get = (c, id) => D?.[c]?.get(id);
const find = (c, f) => all(c).filter(f);
const put = (c, doc) => { D[c].set(doc.id, doc); return doc; };
const patch = (c, id, ch) => { const cur = get(c, id); if (!cur) return null; return put(c, { ...cur, ...ch, updatedAt: now() }); };
const setting = (id, fb = {}) => get('settings', id) || { id, ...fb };

// ---------- pending events ----------
function pending() { try { return JSON.parse(localStorage.getItem(PKEY) || '[]'); } catch { return []; } }
function savePending(list) { try { localStorage.setItem(PKEY, JSON.stringify(list)); } catch { /* full */ } }
export const pendingCount = () => pending().length;

function prunePending() {
  const done = new Set(setting('events').lastBatch || []);
  const appliedAt = setting('events').lastAppliedAt || '';
  const list = pending().filter((p) => !done.has(p.file) && !(appliedAt > p.event.at && Date.now() - new Date(p.event.at) > 3 * 86400000));
  savePending(list);
  return list;
}

const localApply = {
  'post.approve': (e) => { const p = get('posts', e.id); if (p) patch('posts', e.id, { status: 'approved', approvedAt: e.at, caption: e.caption || p.caption }); },
  'post.revise': (e) => patch('posts', e.id, { status: 'revising', revisionRequest: e.comment, step: 'Wartet auf den nächsten Studio-Lauf' }),
  'post.discard': (e) => patch('posts', e.id, { status: 'discarded' }),
  'media.emoji': (e) => { const m = get('media', e.id); if (m?.mask) patch('media', e.id, { restricted: true, masked: false, restrictedReason: 'Kind erkennbar – Gesicht wird mit Emoji abgedeckt', mask: { ...m.mask, state: 'pending', ...(e.size ? { pad: { klein: 1.2, normal: 1.6, gross: 2.0 }[e.size] } : {}), faces: m.mask.faces.map((f) => ({ ...f, emoji: e.emoji || f.emoji })) } }); },
  'media.story': (e) => { const m = get('media', e.id); if (!m) return; const old = m.storyId && get('stories', m.storyId); if (old) patch('stories', old.id, { mediaIds: old.mediaIds.filter((x) => x !== e.id) }); let t = e.storyId && e.storyId !== 'new' && get('stories', e.storyId); if (!t) t = put('stories', { id: `tmp_s_${e.at}`, mediaIds: [], title: e.title || 'Neue Story', start: m.takenAt, end: m.takenAt }); patch('stories', t.id, { mediaIds: [...new Set([...t.mediaIds, e.id])] }); patch('media', e.id, { storyId: t.id, storyLocked: true }); },
  'media.blur': (e) => { const m = get('media', e.id); if (m?.mask) patch('media', e.id, { noBlur: !!e.off, mask: { ...m.mask, state: 'pending' } }); },
  'post.recaption': (e) => { const p = get('posts', e.id); if (p) patch('posts', e.id, { recaptionPending: true, ...(p.status === 'approved' ? { status: 'ready' } : {}) }); },
  'post.hook': (e) => { const p = get('posts', e.id); if (!p) return; const opts = [...(p.hookOptions || [p.hook]).filter(Boolean)]; if (!opts.some((o) => o.toLowerCase() === e.hook.toLowerCase())) opts.push(e.hook); const pend = e.hook === p.hook ? null : e.hook; patch('posts', e.id, { hookOptions: opts, hookPending: pend, step: pend ? 'Hook wird eingebaut' : null, ...(pend && p.status === 'approved' ? { status: 'ready' } : {}) }); },
  'post.posted': (e) => patch('posts', e.id, { status: 'published', publishedManually: true, publishedAt: e.at, permalink: e.permalink || null }),
  'idea.approve': (e) => { const i = get('ideas', e.id); if (i) patch('ideas', e.id, { status: e.format === 'story' ? 'story' : e.date ? 'planned' : 'accepted', format: e.format || i.format, hook: e.hook || i.hook, approvedHook: e.hook || i.hook, lisaApproved: true, ...(e.date ? { plannedDate: e.date, plannedTime: e.time || i.recommendedTime || '18:30' } : {}) }); },
  'idea.plan': (e) => { const i = get('ideas', e.id); if (i) patch('ideas', e.id, { status: 'planned', lisaApproved: true, plannedDate: e.date || i.recommendedDate, plannedTime: e.time || i.recommendedTime || '18:30' }); },
  'idea.discard': (e) => patch('ideas', e.id, { status: 'discarded' }),
  'idea.unplan': (e) => patch('ideas', e.id, { status: 'suggested', plannedDate: null }),
  'idea.move': (e) => patch('ideas', e.id, { plannedDate: e.date, ...(e.time ? { plannedTime: e.time } : {}) }),
  'idea.format': (e) => patch('ideas', e.id, { format: e.format }),
  'note.add': (e) => put('notes', { id: e.noteId, text: e.text, audioKey: e.audioKey || null, createdAt: e.at, source: 'app' }),
  'note.update': (e) => patch('notes', e.id, { text: e.text }),
  'note.delete': (e) => D.notes.delete(e.id),
  'learning.add': (e) => put('learnings', { id: `tmp_${e.at}`, text: e.text, source: 'lisa', weight: 5, active: true, createdAt: e.at }),
  'learning.delete': (e) => patch('learnings', e.id, { active: false }),
  'media.update': (e) => {
    const ch = {};
    if (typeof e.excluded === 'boolean') ch.excluded = e.excluded;
    if (typeof e.released === 'boolean') ch.released = e.released;
    if (e.retry) ch.status = 'ingested';
    patch('media', e.id, ch);
  },
  'media.note': (e) => patch('media', e.id, { lisaNote: e.text || null }),
  'story.note': (e) => patch('stories', e.id, { lisaNote: String(e.text || '').trim() || null }),
  'story.rename': (e) => patch('stories', e.id, { ...(e.title ? { title: e.title } : {}), ...(e.place !== undefined ? { place: e.place } : {}) }),
  'settings.brand': (e) => { if (e.brand) put('settings', { ...setting('brand'), ...e.brand, id: 'brand' }); },
  'settings.production': (e) => put('settings', { ...setting('production'), maxReady: Number(e.maxReady) || 4, id: 'production' }),
  'settings.notifications': (e) => put('settings', { id: 'notifications', enabled: !!e.enabled }),
  'chat.message': (e) => { const c = get('chat', 'main') || { id: 'main', messages: [] }; put('chat', { ...c, messages: [...c.messages, { id: e.msgId, role: 'user', text: e.text, at: e.at }] }); },
  'chat.clear': () => put('chat', { id: 'main', messages: [] }),
  'push.subscribe': () => {},
};

async function send(type, payload = {}) {
  const at = now();
  const event = { type, at, ...payload };
  const file = `${at.replace(/[-:.]/g, '')}-${Math.random().toString(16).slice(2, 8)}.json`;
  await gh.createFile(`events/${file}`, JSON.stringify(event), `App: ${type}`);
  savePending([...pending(), { file, event }]);
  localApply[type]?.(event);
}

// ---------- loading ----------
export async function load(force = false) {
  if (D && !force && Date.now() - loadedAt < 15000) return;
  const lists = await Promise.all(COLL.map((c) => gh.readJson(`db/${c}.json`, [])));
  const next = {};
  COLL.forEach((c, i) => { next[c] = new Map((lists[i] || []).map((d) => [d.id, d])); });
  D = next;
  loadedAt = Date.now();
  for (const p of prunePending()) { try { localApply[p.event.type]?.(p.event); } catch { /* ignore */ } }
}
export const invalidate = () => { loadedAt = 0; };

// ---------- view models (ported from the former server) ----------
// photos with a covered child face show the sticker version everywhere
const thumb = (m) => blobUrl(m?.masked && m.maskedThumbKey ? m.maskedThumbKey : m?.thumbKey);
const mediaCard = (m) => m && ({
  id: m.id, kind: m.kind, thumb: thumb(m), display: blobUrl(m.displayKey), original: m.kind === 'video' ? blobUrl(m.originalKey) : null,
  takenAt: m.takenAt, duration: m.duration, status: m.status, description: m.analysis?.description, tags: m.analysis?.tags || [],
  quality: m.analysis?.quality, potential: m.analysis?.contentPotential, storyId: m.storyId, restricted: !!m.restricted && !m.released,
  restrictedReason: m.restrictedReason, released: !!m.released, blurCount: m.mask?.blur?.length || 0, noBlur: !!m.noBlur, storyLocked: !!m.storyLocked, masked: m.maskedKey ? blobUrl(m.maskedKey) : null, maskState: m.mask?.state || null, maskEmoji: m.mask?.faces?.[0]?.emoji || null, faceCount: m.mask?.faces?.length || 0, maskSize: m.mask?.pad ? (m.mask.pad < 1.4 ? 'klein' : m.mask.pad > 1.8 ? 'gross' : 'normal') : 'normal', excluded: !!m.excluded, used: m.usedInPosts?.length || 0, error: m.error || null, lisaNote: m.lisaNote || '',
});
function ideaCard(i) {
  const stories = (i.storyIds || []).map((id) => get('stories', id)).filter(Boolean);
  const media = stories.flatMap((s) => s.mediaIds.map((id) => get('media', id)))
    .filter((m) => m && !m.restricted && m.thumbKey)
    .sort((a, b) => (b.analysis?.contentPotential || 0) - (a.analysis?.contentPotential || 0)).slice(0, 4);
  return { ...i, stories: stories.map((s) => ({ id: s.id, title: s.title })), thumbs: media.map(thumb) };
}
function postCard(p) {
  const a = p.assets || {};
  const idea = p.ideaId ? get('ideas', p.ideaId) || {} : null;
  return {
    ...p, history: undefined, cover: blobUrl(a.coverKey), video: blobUrl(a.videoKey), slides: (a.slideKeys || []).map(blobUrl),
    idea: idea && { id: idea.id, rationale: idea.rationale, audience: idea.audience, value: idea.value, reachPotential: idea.reachPotential, reachReason: idea.reachReason, plannedDate: idea.plannedDate, plannedTime: idea.plannedTime },
    versions: (p.history || []).length + (p.version ? 1 : 0),
  };
}
const byStatus = (qs) => (qs ? qs.split(',') : null);

function studioRun() {
  const t = setting('lastTick');
  return { lastRunAt: t.finishedAt || null, openTasks: t.pending || 0, steps: t.steps || {}, pendingEvents: pendingCount(), schedule: setting('schedule').text || null };
}

const routes = [
  ['GET', /^\/api\/today$/, () => {
    const today = isoDay();
    const posts = all('posts');
    return {
      briefing: get('settings', 'briefing'),
      ready: posts.filter((p) => p.status === 'ready').map(postCard),
      approvedUnscheduled: posts.filter((p) => p.status === 'approved').map(postCard),
      inMaking: posts.filter((p) => ['in_making', 'revising'].includes(p.status)).map((p) => ({ id: p.id, title: p.title, step: p.step, status: p.status })),
      next: find('ideas', (i) => ['planned', 'producing', 'ready', 'approved'].includes(i.status) && i.plannedDate >= today)
        .sort((a, b) => (a.plannedDate < b.plannedDate ? -1 : 1)).slice(0, 4).map(ideaCard),
      newIdeas: find('ideas', (i) => i.status === 'suggested').sort((a, b) => (b.reachPotential || 0) - (a.reachPotential || 0)).slice(0, 3).map(ideaCard),
      activity: all('activity').sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 12),
      stats: {
        media: D.media.size, pending: find('media', (m) => ['new', 'ingested'].includes(m.status)).length,
        stories: find('stories', (s) => s.title).length, restricted: find('media', (m) => m.restricted && !m.released).length,
      },
      run: studioRun(),
    };
  }],
  ['GET', /^\/api\/ideas$/, (q) => {
    const st = byStatus(q.get('status'));
    return find('ideas', (i) => (st ? st.includes(i.status) : i.status !== 'discarded')).sort((a, b) => (b.reachPotential || 0) - (a.reachPotential || 0)).map(ideaCard);
  }],
  ['POST', /^\/api\/ideas\/([^/]+)\/(approve|plan|discard|unplan|move|format)$/, async (q, b, [, id, action]) => {
    if (!get('ideas', id)) throw err('Nicht gefunden', 404);
    await send(`idea.${action}`, { id, ...b });
    return ideaCard(get('ideas', id));
  }],
  ['GET', /^\/api\/posts$/, (q) => {
    const st = byStatus(q.get('status'));
    return find('posts', (p) => !st || st.includes(p.status)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).map(postCard);
  }],
  ['GET', /^\/api\/posts\/([^/]+)$/, (q, b, [, id]) => {
    const p = get('posts', id);
    if (!p) throw err('Nicht gefunden', 404);
    return { ...postCard(p), media: (p.mediaIds || []).map((m) => mediaCard(get('media', m))).filter(Boolean), history: (p.history || []).map((x) => ({ version: x.version, at: x.at, cover: blobUrl(x.assets?.coverKey), video: blobUrl(x.assets?.videoKey) })) };
  }],
  ['POST', /^\/api\/posts\/([^/]+)\/(approve|revise|discard|posted)$/, async (q, b, [, id, action]) => {
    const p = get('posts', id);
    if (!p) throw err('Nicht gefunden', 404);
    if (action === 'approve' && !['ready', 'approved'].includes(p.status)) throw err('Nur fertige Beiträge können freigegeben werden', 409);
    if (action === 'revise' && !b.comment?.trim()) throw err('Bitte kurz beschreiben, was anders werden soll');
    if (action === 'posted' && p.status !== 'approved') throw err('Bitte zuerst freigeben', 409);
    const payload = { id };
    if (action === 'approve' && typeof b.caption === 'string' && b.caption.trim() && b.caption !== p.caption) payload.caption = b.caption;
    if (action === 'revise') payload.comment = b.comment;
    if (action === 'discard') payload.reason = b.reason || '';
    if (action === 'posted') payload.permalink = b.permalink || null;
    await send(`post.${action}`, payload);
    return postCard(get('posts', id));
  }],
  ['PUT', /^\/api\/media\/([^/]+)\/emoji$/, async (q, b, [, id]) => {
    const m = get('media', id);
    if (!m?.mask?.faces?.length) throw err('Bei diesem Foto gibt es nichts abzudecken', 409);
    await send('media.emoji', { id, emoji: String(b.emoji || ''), ...(['klein', 'normal', 'gross'].includes(b.size) ? { size: b.size } : {}) });
    return mediaCard(get('media', id));
  }],
  ['PUT', /^\/api\/posts\/([^/]+)\/hook$/, async (q, b, [, id]) => {
    const p = get('posts', id);
    if (!p) throw err('Nicht gefunden', 404);
    if (!['ready', 'approved'].includes(p.status)) throw err('Der Hook lässt sich nur bei fertigen Beiträgen ändern', 409);
    const hook = String(b.hook || '').replace(/\s+/g, ' ').trim();
    if (!hook) throw err('Bitte einen Hook eingeben');
    if (hook.length > 140) throw err('Bitte kürzer – ein Hook sollte in 1–2 Sekunden lesbar sein');
    await send('post.hook', { id, hook, custom: !!b.custom });
    return postCard(get('posts', id));
  }],
  ['GET', /^\/api\/calendar$/, (q) => {
    const from = q.get('from') || isoDay();
    const to = q.get('to') || isoDay(Date.now() + 42 * 86400000);
    return {
      from, to,
      ideas: find('ideas', (i) => i.plannedDate && i.plannedDate >= from && i.plannedDate <= to && i.status !== 'discarded').map(ideaCard),
      published: find('posts', (p) => p.status === 'published' && p.publishedAt?.slice(0, 10) >= from && p.publishedAt?.slice(0, 10) <= to).map(postCard),
      events: (setting('calendarEvents').events || []).filter((e) => e.date >= from && e.date <= to),
      pillars: setting('brand').pillars || [],
    };
  }],
  ['GET', /^\/api\/library$/, (q) => {
    const term = (q.get('q') || '').toLowerCase().trim();
    const filter = q.get('filter') || 'all';
    let list = all('media');
    if (filter === 'unused') list = list.filter((m) => !m.usedInPosts?.length && !m.restricted);
    if (filter === 'video') list = list.filter((m) => m.kind === 'video');
    if (filter === 'restricted') list = list.filter((m) => m.restricted || m.excluded);
    if (filter === 'pending') list = list.filter((m) => ['new', 'ingested', 'error'].includes(m.status));
    if (term) list = list.filter((m) => { const s = get('stories', m.storyId || ''); return [m.analysis?.description, ...(m.analysis?.tags || []), m.analysis?.placeGuess, s?.title, s?.place, m.filename].join(' ').toLowerCase().includes(term); });
    list.sort((a, b) => ((a.takenAt || '') < (b.takenAt || '') ? 1 : -1));
    const offset = Number(q.get('offset') || 0);
    const stories = offset ? undefined : find('stories', (s) => s.title).sort((a, b) => (a.start < b.start ? 1 : -1)).map((s) => {
      const ms = s.mediaIds.map((id) => get('media', id)).filter((m) => m && !m.restricted);
      return { id: s.id, title: s.title, place: s.place, date: s.start.slice(0, 10), count: s.mediaIds.length, unused: ms.filter((m) => !m.usedInPosts?.length).length, thumbs: ms.slice(0, 3).map(thumb), summary: s.summary, pillar: s.pillar };
    });
    return { total: list.length, items: list.slice(offset, offset + 60).map(mediaCard), stories };
  }],
  ['GET', /^\/api\/media\/([^/]+)$/, (q, b, [, id]) => {
    const m = get('media', id);
    if (!m) throw err('Nicht gefunden', 404);
    return { ...mediaCard(m), analysis: m.analysis, story: get('stories', m.storyId || '') || null, gps: m.gps || null, filename: m.filename };
  }],
  ['PATCH', /^\/api\/media\/([^/]+)$/, async (q, b, [, id]) => {
    const m = get('media', id);
    if (!m) throw err('Nicht gefunden', 404);
    if (b.released && m.analysis?.people?.childIdentifiable) throw err('Aufnahmen mit erkennbarem Kind bleiben gesperrt.', 409);
    await send('media.update', { id, ...b });
    return mediaCard(get('media', id));
  }],
  ['PUT', /^\/api\/media\/([^/]+)\/note$/, async (q, b, [, id]) => { await send('media.note', { id, text: String(b.text || '').slice(0, 3000) }); }],
  ['GET', /^\/api\/uploads$/, async () => {
    let waiting = [];
    try { waiting = (await gh.listDir('inbox')).filter((f) => f.type !== 'dir' && !f.name.startsWith('.') && !f.name.endsWith('.context.json') && !/\.part-(?!001-)\d{3}-of-\d{3}$/.test(f.name)).map((f) => f.name.replace(/\.part-\d{3}-of-\d{3}$/, '').replace(/^\d{8,}[-_]([0-9a-f]{4}-)?/, '')); } catch { /* offline */ }
    const posts = find('posts', (p) => p.status !== 'discarded');
    const items = all('media').sort((a, b) => ((a.uploadedAt || a.createdAt || '') < (b.uploadedAt || b.createdAt || '') ? 1 : -1)).map((m) => {
      const usedIn = posts.filter((p) => (p.mediaIds || []).includes(m.id)).map((p) => ({ id: p.id, title: p.title, status: p.status }));
      const s = m.storyId && get('stories', m.storyId);
      const state = m.excluded ? ['excluded', 'Nie verwenden']
        : ['new', 'ingested'].includes(m.status) ? ['work', 'Wird gesichtet']
          : m.status === 'error' ? ['error', 'Fehler']
            : m.restricted && !m.released ? ['locked', m.mask?.state === 'pending' || m.mask?.state === 'check' ? 'Levi wird geschützt' : `Gesperrt: ${m.restrictedReason || 'Datenschutz'}`]
              : usedIn.length ? ['used', usedIn.some((p) => p.status === 'published') ? 'Veröffentlicht' : 'Im Beitrag'] : ['free', 'Noch nicht verwendet'];
      return { ...mediaCard(m), uploadedAt: m.uploadedAt || m.createdAt, story: s ? { id: s.id, title: s.title || 'Neue Story' } : null, usedIn, state: state[0], stateLabel: state[1] };
    });
    const count = (k) => items.filter((i) => i.state === k).length;
    const stories = find('stories', (s) => s.mediaIds?.length).sort((a, b) => ((a.end || a.start || '') < (b.end || b.start || '') ? 1 : -1)).map((s) => {
      const ideas = find('ideas', (i) => (i.storyIds || []).includes(s.id) && i.status !== 'discarded');
      return { id: s.id, title: s.title || 'Neue Story', place: s.place || '', start: s.start, end: s.end, lisaNote: s.lisaNote || '',
        posts: ideas.map((i) => { const p = i.postId && get('posts', i.postId); const fresh = p ? s.mediaIds.filter((id) => { const m = get('media', id); return m && m.storyLocked && m.status === 'analyzed' && !m.excluded && (!m.restricted || m.released) && !(p.mediaIds || []).includes(id); }).length : 0;
          return { ideaId: i.id, postId: p?.id || null, title: p?.title || i.title, format: i.format, status: p?.status || i.status, fresh }; }) };
    });
    return { waiting, items, stories, summary: { total: items.length, used: count('used'), free: count('free'), locked: count('locked'), work: count('work') + waiting.length }, run: studioRun() };
  }],
  ['GET', /^\/api\/stories$/, () => find('stories', (s) => s.mediaIds?.length).sort((a, b) => ((a.end || '') < (b.end || '') ? 1 : -1)).map((s) => {
    const ms = s.mediaIds.map((id) => get('media', id)).filter(Boolean);
    return { id: s.id, title: s.title || 'Neue Story', place: s.place || '', start: s.start, end: s.end, count: ms.length, thumbs: ms.filter((m) => !m.restricted || m.masked).slice(0, 4).map(thumb) };
  })],
  ['GET', /^\/api\/stories\/([^/]+)$/, (q, b, [, id]) => {
    const s = get('stories', id);
    if (!s) throw err('Nicht gefunden', 404);
    const posts = find('posts', (p) => p.status !== 'discarded');
    return { ...s, media: s.mediaIds.map((x) => get('media', x)).filter(Boolean).map((m) => ({ ...mediaCard(m), usedIn: posts.filter((p) => (p.mediaIds || []).includes(m.id)).length })),
      ideas: find('ideas', (i) => (i.storyIds || []).includes(id) && i.status !== 'discarded').map((i) => ({ id: i.id, title: i.title, status: i.status, postId: i.postId || null })) };
  }],
  ['PUT', /^\/api\/media\/([^/]+)\/story$/, async (q, b, [, id]) => {
    if (!get('media', id)) throw err('Nicht gefunden', 404);
    if (b.storyId === 'new' && !String(b.title || '').trim()) throw err('Bitte einen Namen für die neue Story eingeben');
    await send('media.story', { id, storyId: b.storyId, title: String(b.title || '').trim().slice(0, 120) || undefined });
    return mediaCard(get('media', id));
  }],
  ['PUT', /^\/api\/media\/([^/]+)\/blur$/, async (q, b, [, id]) => { await send('media.blur', { id, off: !!b.off }); return mediaCard(get('media', id)); }],
  ['POST', /^\/api\/posts\/([^/]+)\/recaption$/, async (q, b, [, id]) => {
    const p = get('posts', id);
    if (!p || !['ready', 'approved'].includes(p.status)) throw err('Nur bei fertigen Beiträgen möglich', 409);
    await send('post.recaption', { id });
    return postCard(get('posts', id));
  }],
  ['GET', /^\/api\/inbox$/, async () => {
    const files = (await gh.listDir('inbox')).filter((f) => f.type !== 'dir' && !f.name.startsWith('.') && !f.name.endsWith('.context.json') && !/\.part-(?!001-)\d{3}-of-\d{3}$/.test(f.name));
    return { count: files.length, run: studioRun() };
  }],
  ['PUT', /^\/api\/stories\/([^/]+)\/note$/, async (q, b, [, id]) => { if (!get('stories', id)) throw err('Nicht gefunden', 404); await send('story.note', { id, text: String(b.text || '').slice(0, 3000) }); }],
  ['PATCH', /^\/api\/stories\/([^/]+)$/, async (q, b, [, id]) => { await send('story.rename', { id, title: b.title, place: b.place }); return get('stories', id); }],
  ['GET', /^\/api\/insights$/, () => {
    const metrics = all('metrics').sort((a, b) => ((a.timestamp || '') < (b.timestamp || '') ? 1 : -1));
    const fb = all('feedback');
    const ig = setting('instagram');
    return {
      instagram: { connected: !!ig.username, username: ig.username, followers: ig.followers, lastSyncAt: ig.lastSyncAt, lastError: ig.lastError },
      metrics: metrics.slice(0, 40).map((m) => ({ ...m, post: m.postId && get('posts', m.postId) ? postCard(get('posts', m.postId)) : null })),
      followers: setting('followers').series || [],
      learnings: all('learnings').filter((l) => l.active !== false).sort((a, b) => (b.weight || 1) - (a.weight || 1)),
      feedback: { approved: fb.filter((f) => f.action === 'approve').length, revised: fb.filter((f) => f.action === 'revise').length, discarded: fb.filter((f) => f.action === 'discard').length },
      usage: all('usage').sort((a, b) => (a.id < b.id ? 1 : -1))[0] || { calls: 0, byPurpose: {} },
      run: studioRun(),
    };
  }],
  ['POST', /^\/api\/learnings$/, async (q, b) => { if (!b.text?.trim()) throw err('Bitte etwas eintragen'); await send('learning.add', { text: String(b.text).slice(0, 500) }); }],
  ['DELETE', /^\/api\/learnings\/([^/]+)$/, async (q, b, [, id]) => { if (id.startsWith('tmp_')) throw err('Wird gerade noch gespeichert – gleich noch einmal.'); await send('learning.delete', { id }); }],
  ['GET', /^\/api\/notes$/, () => all('notes').sort((a, b) => ((a.createdAt || '') < (b.createdAt || '') ? 1 : -1)).map((n) => ({ ...n, audio: blobUrl(n.audioKey) }))],
  ['POST', /^\/api\/notes$/, async (q, b) => {
    const noteId = rid('n_');
    let audioKey = null;
    let text = b.text || '';
    if (b instanceof FormData) {
      text = b.get('text') || '';
      const file = b.get('audio') || b.get('file');
      if (file && file.size) {
        const ext = (file.type || '').includes('mp4') ? 'm4a' : (file.type || '').includes('ogg') ? 'ogg' : 'webm';
        audioKey = `notes/${noteId}.${ext}`;
        await gh.createFile(audioKey, file, 'App: Sprachnotiz');
      }
    }
    await send('note.add', { noteId, text: String(text).slice(0, 5000), audioKey });
    return get('notes', noteId);
  }],
  ['PATCH', /^\/api\/notes\/([^/]+)$/, async (q, b, [, id]) => { await send('note.update', { id, text: String(b.text || '').slice(0, 5000) }); }],
  ['DELETE', /^\/api\/notes\/([^/]+)$/, async (q, b, [, id]) => { await send('note.delete', { id }); }],
  ['GET', /^\/api\/assistant$/, () => get('chat', 'main')?.messages || []],
  ['POST', /^\/api\/assistant$/, async (q, b) => {
    const text = String(b.text || '').slice(0, 4000);
    if (!text.trim()) throw err('Leere Nachricht');
    await send('chat.message', { msgId: rid('c_'), text });
    return { queued: true };
  }],
  ['DELETE', /^\/api\/assistant$/, async () => { await send('chat.clear'); }],
  ['GET', /^\/api\/settings$/, () => {
    const ig = setting('instagram');
    const c = gh.conn() || {};
    return {
      brand: setting('brand', { voice: '', pillars: [], audience: '', rules: '', focusThemes: [], extraNotes: '' }),
      production: { postsPerWeek: setting('calendarEvents').postsPerWeek || 3, maxReady: setting('production').maxReady || 4 },
      notifications: setting('notifications', { enabled: true }),
      instagram: { connected: !!ig.username, username: ig.username, followers: ig.followers, lastSyncAt: ig.lastSyncAt, lastError: ig.lastError },
      push: { publicKey: setting('push').publicKey || null, devices: D.pushSubs.size },
      repo: { owner: c.owner, repo: c.repo },
      run: studioRun(),
    };
  }],
  ['PUT', /^\/api\/settings\/brand$/, async (q, b) => { await send('settings.brand', { brand: b }); }],
  ['POST', /^\/api\/settings\/brand\/reset$/, async () => { await send('settings.brand', { reset: true }); }],
  ['PUT', /^\/api\/settings\/production$/, async (q, b) => { await send('settings.production', { maxReady: b.maxReady }); }],
  ['PUT', /^\/api\/settings\/notifications$/, async (q, b) => { await send('settings.notifications', { enabled: !!b.enabled }); }],
  ['POST', /^\/api\/push\/subscribe$/, async (q, b) => { await send('push.subscribe', { subscription: b, ua: navigator.userAgent }); }],
];

// a second tap on the same button while the first request is still running is ignored
const inflight = new Map();
export async function api(path, opts = {}) {
  const method = opts.method || (opts.body ? 'POST' : 'GET');
  if (method === 'GET') return run(path, opts, method);
  const key = `${method} ${path} ${JSON.stringify(opts.body || {})}`;
  if (inflight.has(key)) return inflight.get(key);
  const pr = run(path, opts, method).finally(() => setTimeout(() => inflight.delete(key), 1500));
  inflight.set(key, pr);
  return pr;
}
async function run(path, opts, method) {
  const [p, qs] = path.split('?');
  for (const [m, re, fn] of routes) {
    if (m !== method) continue;
    const match = p.match(re);
    if (!match) continue;
    await load();
    const out = await fn(new URLSearchParams(qs || ''), opts.body || {}, match);
    return out ?? { ok: true };
  }
  throw err(`Unbekannte Aktion: ${method} ${p}`, 404);
}

// ---------- uploads ----------
export const MAX_UPLOAD = 95 * 1024 * 1024;
const CHUNK = 20 * 1024 * 1024;
export async function uploadMedia(file, onProgress) {
  if (file.size > MAX_UPLOAD) throw err('Zu groß (max. ca. 95 MB). Bitte kürzer oder in 1080p exportieren.');
  const safe = (file.name || 'upload').normalize('NFKD').replace(/[^\w.-]+/g, '_').slice(-80);
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const name = `${stamp}-${Math.random().toString(16).slice(2, 6)}-${safe}`;
  // GitHub refuses single files above ~40 MB, so larger videos go up in parts;
  // the studio puts them back together (inbox/<name>.part-001-of-003).
  const parts = Math.max(1, Math.ceil(file.size / CHUNK));
  if (parts === 1) { await gh.createFile(`inbox/${name}`, file, 'App: Upload', onProgress); return name; }
  const pad = (n) => String(n).padStart(3, '0');
  for (let i = 0; i < parts; i++) {
    const piece = file.slice(i * CHUNK, Math.min(file.size, (i + 1) * CHUNK));
    await gh.createFile(`inbox/${name}.part-${pad(i + 1)}-of-${pad(parts)}`, piece, `App: Upload (Teil ${i + 1}/${parts})`, (p) => onProgress?.((i + p) / parts));
  }
  return name;
}

/** Lisa's note for a batch of uploads (text, also dictated). */
export async function uploadContext(names, text) {
  if (!names.length || !String(text || '').trim()) return;
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  await gh.createFile(`inbox/${stamp}-ctx-${Math.random().toString(16).slice(2, 8)}.context.json`, JSON.stringify({ files: names, text: String(text).slice(0, 3000), at: now() }), 'App: Notiz zum Upload');
}

// Remember what this device already uploaded, so nothing is sent twice by accident.
const UKEY = 'lcs.uploaded';
const sig = (f) => `${f.name}|${f.size}|${f.lastModified}`;
export function alreadyUploaded(f) { try { return (JSON.parse(localStorage.getItem(UKEY) || '[]')).includes(sig(f)); } catch { return false; } }
export function markUploaded(f) {
  try { const l = JSON.parse(localStorage.getItem(UKEY) || '[]'); l.push(sig(f)); localStorage.setItem(UKEY, JSON.stringify(l.slice(-2000))); } catch { /* ignore */ }
}
