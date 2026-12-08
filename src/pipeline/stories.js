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
    db.patch('stories', id, { ...rest, needsNaming: false, namedAt: now() });
    if (!s.title) logActivity('story', `Neue Story erkannt: ${r.title} (${s.mediaIds.length} Medien)`, { storyId: id });
  }
  for (const s of pending) if (db.get('stories', s.id)?.needsNaming) db.patch('stories', s.id, { needsNaming: false });
  return res.stories?.length || 0;
}

export function storyMedia(story, { includeRestricted = false } = {}) {
  return story.mediaIds.map((id) => db.get('media', id))
    .filter((m) => m && !m.excluded && (includeRestricted || !m.restricted || m.released));
}
