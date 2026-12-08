// Content Radar: finds content potential across new AND older material and
// keeps the editorial calendar filled.
import { aiJson, S } from '../ai/claude.js';
import { brandBrief, brandProfile } from '../brand.js';
import { config } from '../config.js';
import { db, newId, now, logActivity } from '../db.js';
import { learningsBrief } from './learn.js';
import { upcomingEvents, iso, addDays } from './seasons.js';
import { storyMedia } from './stories.js';

const IDEA = S.obj({
  storyIds: S.arr(S.str(), 'eine oder mehrere Story-IDs, aus denen das Material stammt'),
  title: S.str('Arbeitstitel'),
  idea: S.str('die Content-Idee in 2–3 Sätzen'),
  hook: S.str('der erste Satz/Texteinstieg, der Nicht-Follower in 1–2 Sekunden stoppt'),
  format: S.enum(['reel', 'carousel']),
  rationale: S.str('strategische Begründung'),
  audience: S.str('für wen genau'),
  value: S.str('welchen Mehrwert der Beitrag stiftet (Inspiration, Anleitung, Ortstipp …)'),
  reachPotential: S.int('1–10'),
  reachReason: S.str('warum dieses Reichweitenpotenzial'),
  pillar: S.str(),
  recommendedDate: S.str('YYYY-MM-DD'),
  recommendedTime: S.str('HH:MM, Ortszeit'),
  timingReason: S.str(),
  seasonalHook: S.str('saisonaler Anlass oder leer'),
  storyLine: S.str('„Wer zuschaut, bekommt …, weil …“ – konkret'),
  why: S.str('„Lisa erzählt das, weil …“ – nur belegt (Material oder Lisas Notiz), sonst „offen: …“'),
  filter: S.obj({
    mehrwert: S.int('0–2 konkreter Mehrwert'), perspektive: S.int('0–2 persönliche Perspektive'), visuell: S.int('0–2 visuelle Tragfähigkeit'),
    payoff: S.int('0–2 ehrlicher Payoff'), stimme: S.int('0–2 Markenstimme'),
  }, 'Content-Filter aus dem Design-Workbook'),
  decision: S.enum(['reel', 'carousel', 'story', 'archiv'], 'ab 8/10 und ohne 0 bei Mehrwert/Payoff: reel oder carousel – sonst story oder archiv'),
});
const SCHEMA = S.obj({ ideas: S.arr(IDEA) });

const lisa = (m) => (m.lisaNote ? ` · Lisa sagt dazu: „${m.lisaNote.replace(/\s+/g, ' ').slice(0, 600)}“` : '');

function storyDigest(s) {
  const media = storyMedia(s);
  if (!media.length) return null;
  const used = media.filter((m) => m.usedInPosts?.length).length;
  const best = [...media].sort((a, b) => (b.analysis?.contentPotential || 0) - (a.analysis?.contentPotential || 0)).slice(0, 8);
  const photos = media.filter((m) => m.kind === 'photo').length;
  const videos = media.length - photos;
  const videoSecs = media.filter((m) => m.kind === 'video').reduce((a, m) => a + (m.duration || 0), 0);
  const avgQ = (media.reduce((a, m) => a + (m.analysis?.quality || 0), 0) / media.length).toFixed(1);
  return `## Story ${s.id}: ${s.title || 'unbenannt'}
${s.start.slice(0, 10)}${s.place ? ` · ${s.place}` : ''} · ${photos} Fotos, ${videos} Videos (${Math.round(videoSecs)} s) · Ø Qualität ${avgQ} · bereits verwendet: ${used}/${media.length}${s.focusTheme ? ` · Fokus-Thema: ${s.focusTheme}` : ''}
${s.summary || ''}
Stärkstes Material:
${best.map((m) => `- ${m.kind}${m.kind === 'video' ? ` ${Math.round(m.duration)}s` : ''} (Potenzial ${m.analysis?.contentPotential}): ${m.analysis?.description}${m.analysis?.videoMoments?.length ? ` Momente: ${m.analysis.videoMoments.map((v) => `${v.t}s ${v.description}`).join('; ')}` : ''}${lisa(m)}`).join('\n')}`;
}

export function shouldRunRadar() {
  const open = db.count('ideas', (i) => ['suggested', 'planned'].includes(i.status));
  const last = db.setting('radar').lastRunAt;
  const newSince = db.count('stories', (s) => s.title && (!last || s.namedAt > last));
  const stale = !last || Date.now() - new Date(last).getTime() > 24 * 3600 * 1000;
  return db.count('stories', (s) => s.title) > 0 && open < 14 && (newSince > 0 || stale);
}

export async function runRadar() {
  const stories = db.find('stories', (s) => s.title).sort((a, b) => (a.start < b.start ? 1 : -1));
  const digests = stories.map(storyDigest).filter(Boolean).slice(0, 40);
  if (!digests.length) return 0;
  const today = new Date();
  const ideas = db.find('ideas', (i) => i.status !== 'discarded').slice(-40)
    .map((i) => `- [${i.status}] ${i.title} (${i.format}, ${i.plannedDate || i.recommendedDate})`).join('\n') || '(keine)';
  const posts = db.find('posts', (p) => ['approved', 'published'].includes(p.status)).slice(-15)
    .map((p) => `- ${p.title} (${p.format}, ${p.publishedAt?.slice(0, 10) || 'freigegeben'})`).join('\n') || '(keine)';
  const events = upcomingEvents(today).map((e) => `- ${e.date}: ${e.name}`).join('\n');
  const b = brandProfile();

  const res = await aiJson({
    purpose: 'radar',
    key: `radar-${iso(today)}-${stories.length}`,
    system: `Du bist Content-Strategin in Lisas Creative Studio, dem eigenständig arbeitenden Social-Media-Team von Lisa (lisa.be.kind). Du entdeckst Content-Potenzial im vorhandenen Material – in neuen UND älteren Aufnahmen – und triffst strategische Entscheidungen für organisches Wachstum auf Instagram.

Prinzipien:
- Ideen entstehen ausschließlich aus tatsächlich vorhandenem Material. Erfinde keine Erlebnisse, Aussagen oder Gefühle.
- Starke Einstiege für Nicht-Follower: der Hook muss ohne Kontext funktionieren.
- Format folgt Material: Reel nur, wenn genug bewegtes oder sequenzierbares Material da ist (mehrere Videos/Momente oder eine klare Bildfolge); Carousel für Orte, Anleitungen, Prozesse und Detailreichtum.
- Saisonale Relevanz und Vorlaufzeit beachten (saisonale Themen 1–3 Wochen vor dem Anlass).
- Ungenutztes älteres Material aktiv wiederentdecken.
- Keine erzwungenen Community-Fragen, keine Clickbait-Versprechen, die das Material nicht hält.
- Abwechslung über die Content-Säulen.
- Fokus-Themen bevorzugt berücksichtigen, sofern Material vorhanden ist: ${b.focusThemes.join(', ')}.

${brandBrief()}

# Learnings des Teams
${learningsBrief()}`,
    content: `Heute ist ${iso(today)}. Geplante Frequenz: ${config.postsPerWeek} Beiträge pro Woche.

# Anstehende Anlässe
${events}

# Bereits vorhandene Ideen (nicht duplizieren)
${ideas}

# Zuletzt freigegebene/veröffentlichte Beiträge
${posts}

# Material (Stories)
${digests.join('\n\n')}

Entwickle 4–8 neue, unterschiedliche Content-Ideen mit dem größten strategischen Wert. Termine zwischen ${iso(addDays(today, 1))} und ${iso(addDays(today, 45))}.`,
    schema: SCHEMA,
    effort: 'high',
  });

  const validStory = new Set(stories.map((s) => s.id));
  let n = 0;
  for (const i of res.ideas || []) {
    const storyIds = i.storyIds.filter((id) => validStory.has(id));
    if (!storyIds.length) continue;
    db.put('ideas', { id: newId('i_'), ...i, storyIds, status: 'suggested', source: 'radar' });
    n++;
  }
  db.saveSetting('radar', { lastRunAt: now() });
  if (n) logActivity('radar', `Content Radar: ${n} neue Ideen`, {});
  planCalendar();
  return n;
}

/**
 * Keep the next 14 days filled at the configured cadence: pick the strongest
 * suggested ideas, respect recommended dates and avoid same-pillar clusters.
 */
export function filterScore(i) {
  const f = i.filter || {};
  return ['mehrwert', 'perspektive', 'visuell', 'payoff', 'stimme'].reduce((a, k) => a + (Number(f[k]) || 0), 0);
}
export function passesFilter(i) {
  if (!i.filter) return false;
  return filterScore(i) >= 8 && i.filter.mehrwert > 0 && i.filter.payoff > 0 && ['reel', 'carousel'].includes(i.decision);
}

export function planCalendar() {
  const today = iso(new Date());
  const horizon = iso(addDays(new Date(), 14));
  const planned = db.find('ideas', (i) => ['planned', 'producing', 'ready', 'approved'].includes(i.status) && (i.plannedDate || '') >= today);
  const target = Math.ceil((config.postsPerWeek * 14) / 7);
  let slotsFree = target - planned.filter((i) => i.plannedDate <= horizon).length;
  if (slotsFree <= 0) return 0;
  const taken = new Set(planned.map((i) => i.plannedDate));
  // Workbook: relevance is a release condition – only ideas that pass the content filter get produced
  const candidates = db.find('ideas', (i) => i.status === 'suggested' && passesFilter(i))
    .sort((a, b) => (b.reachPotential || 0) - (a.reachPotential || 0));
  const minGap = Math.max(1, Math.floor(7 / config.postsPerWeek) - 1);
  const tooClose = (date) => [...taken].some((d) => Math.abs((new Date(d) - new Date(date)) / 86400000) < minGap);
  let n = 0;
  for (const idea of candidates) {
    if (slotsFree <= 0) break;
    let date = idea.recommendedDate && idea.recommendedDate > today ? idea.recommendedDate : iso(addDays(new Date(), 2));
    let guard = 0;
    while ((taken.has(date) || tooClose(date)) && guard++ < 30) date = iso(addDays(new Date(date), 1));
    if (date > iso(addDays(new Date(), 45))) continue;
    db.patch('ideas', idea.id, { status: 'planned', plannedDate: date, plannedTime: idea.recommendedTime || '18:30' });
    taken.add(date);
    slotsFree--;
    n++;
  }
  if (n) logActivity('calendar', `Redaktionsplan aktualisiert: ${n} Beiträge eingeplant`, {});
  return n;
}
