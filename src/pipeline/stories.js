// Groups analysed media into "stories" (moments/projects) and names them.
import { aiJson, S } from '../ai/claude.js';
import { brandBrief } from '../brand.js';
import { db, newId, now, logActivity } from '../db.js';

const GAP_MS = 3 * 3600 * 1000;
const MAX_KM = 20;

function km(a, b) {
  if (!a || !b) return 0;
  const R = 6371, toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const t = (m) => new Date(m.takenAt).getTime();
const lisa = (m) => (m.lisaNote ? ` · Lisa sagt dazu: „${m.lisaNote.replace(/\s+/g, ' ').slice(0, 600)}“` : '');

// Same afternoon, different topic (hotel → market) must not become one story:
// themes are compatible when unknown or when they share a meaningful word.
const words = (x) => new Set(String(x || '').toLowerCase().split(/[^a-zäöüß0-9]+/).filter((w) => w.length > 4));
function sameTheme(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return true;
  for (const w of A) if (B.has(w)) return true;
  return false;
}

const topicText = (s) => [s.title, s.theme, s.place, ...(s.tags || [])].join(' ');
const mediaText = (m) => [m.analysis?.themeGuess, m.analysis?.placeGuess, m.analysis?.scene, m.lisaNote, ...(m.analysis?.tags || [])].join(' ');
function sharedWords(a, b) {
  const A = words(a), B = words(b);
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n;
}
function sameTopic(s, m) {
  const shared = sharedWords(topicText(s), mediaText(m));
  if (s.gps && m.gps) return km(s.gps, m.gps) < 2 && shared >= 1;
  return shared >= 2 && sharedWords(s.place, mediaText(m)) >= 1;
}

export function clusterMedia() {
  const unassigned = db.find('media', (m) => m.status === 'analyzed' && !m.storyId).sort((a, b) => t(a) - t(b));
  if (!unassigned.length) return 0;
  const stories = db.all('stories');
  let changed = 0;

  for (const m of unassigned) {
    const mt = t(m);
    let target = stories.find((s) => mt >= new Date(s.start).getTime() - GAP_MS && mt <= new Date(s.end).getTime() + GAP_MS
      && (!s.gps || !m.gps || km(s.gps, m.gps) < MAX_KM)
      && sameTheme(s.theme, m.analysis?.themeGuess));
    // older material for a known topic (e.g. more Schoko-Hotel footage from another day):
    // same place (GPS within 2 km, or the place named in the note/analysis) + shared theme word
    if (!target) target = stories.find((s) => s.title && sameTopic(s, m));
    if (!target) {
      target = { id: newId('s_'), mediaIds: [], start: m.takenAt, end: m.takenAt, gps: m.gps || null, theme: m.analysis?.themeGuess || '', title: null, needsNaming: true, createdAt: now() };
      stories.push(target);
    }
    target.mediaIds.push(m.id);
    if (m.takenAt < target.start) target.start = m.takenAt;
    if (m.takenAt > target.end) target.end = m.takenAt;
    if (!target.gps && m.gps) target.gps = m.gps;
    target.needsNaming = true;
    db.patch('media', m.id, { storyId: target.id });
    changed++;
  }
  for (const s of stories) if (s.needsNaming) db.put('stories', s);
  return changed;
}

const NAME_SCHEMA = S.obj({
  stories: S.arr(S.obj({
    id: S.str(),
    title: S.str('kurzer, konkreter Titel, z. B. "Weihnachtsmarkt Westerstede" oder "3D-Druck: Lampenschirm"'),
    summary: S.str('1–2 Sätze, was das Material zeigt'),
    place: S.str('Ort, falls erkennbar, sonst leer'),
    pillar: S.str('passende Content-Säule'),
    focusTheme: S.str('Name des passenden Fokus-Themas oder leer'),
    tags: S.arr(S.str()),
  })),
});

export async function nameStories(limit = 12) {
  const pending = db.find('stories', (s) => s.needsNaming).slice(0, limit);
  if (!pending.length) return 0;
  const lines = pending.map((s) => {
    const media = s.mediaIds.map((id) => db.get('media', id)).filter(Boolean);
    const desc = media.slice(0, 10).map((m) => `  - ${m.kind}: ${m.analysis?.description} [${m.analysis?.placeGuess || ''}; Thema: ${m.analysis?.themeGuess}]${lisa(m)}`).join('\n');
    return `Story ${s.id} · ${s.start.slice(0, 10)}${s.end.slice(0, 10) !== s.start.slice(0, 10) ? ` bis ${s.end.slice(0, 10)}` : ''} · ${media.length} Medien${s.gps ? ` · GPS ${s.gps.lat.toFixed(3)},${s.gps.lon.toFixed(3)}` : ''}${s.title ? ` · bisheriger Titel: ${s.title}` : ''}\n${desc}`;
  }).join('\n\n');

  const res = await aiJson({
    purpose: 'stories',
    key: `stories-${pending.map((s) => s.id).join('-')}`,
    system: `Du bist Redakteurin in Lisas Creative Studio. Du benennst zusammengehörige Aufnahmen (Stories) knapp und konkret, ohne etwas zu erfinden.\n\n${brandBrief()}`,
    content: `Benenne diese Stories:\n\n${lines}`,
    schema: NAME_SCHEMA,
    effort: 'low',
  });
  for (const r of res.stories || []) {
    const s = db.get('stories', r.id);
    if (!s) continue;
    const { id, ...rest } = r;
    // titles Lisa set herself stay
    if (s.renamedBy === 'lisa') { delete rest.title; if (s.place) delete rest.place; }
    db.patch('stories', id, { ...rest, needsNaming: false, namedAt: now() });
    if (!s.title) logActivity('story', `Neue Story erkannt: ${r.title} (${s.mediaIds.length} Medien)`, { storyId: id });
  }
  for (const s of pending) if (db.get('stories', s.id)?.needsNaming) db.patch('stories', s.id, { needsNaming: false });
  return res.stories?.length || 0;
}

function bounds(s) {
  const ms = s.mediaIds.map((id) => db.get('media', id)).filter(Boolean);
  if (!ms.length) return {};
  const ts = ms.map((m) => m.takenAt).filter(Boolean).sort();
  return { start: ts[0] || s.start, end: ts[ts.length - 1] || s.end };
}

/** Lisa moves a photo/video into another story (or a new one). */
export function moveMedia(mediaId, storyId, title) {
  const m = db.get('media', mediaId);
  if (!m) return null;
  let target = storyId && storyId !== 'new' ? db.get('stories', storyId) : null;
  if (!target) {
    target = db.put('stories', { id: newId('s_'), mediaIds: [], start: m.takenAt, end: m.takenAt, gps: m.gps || null, theme: m.analysis?.themeGuess || '',
      title: title ? String(title).slice(0, 120) : null, renamedBy: title ? 'lisa' : null, needsNaming: true, createdAt: now() });
  }
  const old = m.storyId ? db.get('stories', m.storyId) : null;
  if (old && old.id !== target.id) {
    const rest = old.mediaIds.filter((id) => id !== mediaId);
    const inUse = db.find('ideas', (i) => (i.storyIds || []).includes(old.id) && i.status !== 'discarded').length;
    if (!rest.length && !inUse) db.del('stories', old.id);
    else db.patch('stories', old.id, { mediaIds: rest, ...bounds({ ...old, mediaIds: rest }) });
  }
  const ids = [...new Set([...target.mediaIds, mediaId])];
  db.patch('stories', target.id, { mediaIds: ids, ...bounds({ ...target, mediaIds: ids }), needsNaming: true, updatedByLisa: now() });
  db.patch('media', mediaId, { storyId: target.id, storyLocked: true });
  logActivity('story', `${m.kind === 'video' ? 'Video' : 'Foto'} von dir zugeordnet: ${target.title || 'neue Story'}`, { storyId: target.id });
  return target.id;
}

export function storyMedia(story, { includeRestricted = false } = {}) {
  return story.mediaIds.map((id) => db.get('media', id))
    .filter((m) => m && !m.excluded && (includeRestricted || !m.restricted || m.released));
}
