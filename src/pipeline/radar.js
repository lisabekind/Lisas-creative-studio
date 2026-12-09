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
  found: S.str('Pitch an Lisa, 1–2 Sätze in Du-Form: was du im Material gefunden hast und warum es gerade passt, z. B. „In deinen Salzburg-Aufnahmen steckt …“'),
  idea: S.str('die Content-Idee in 2–3 Sätzen: Dramaturgie, Einstieg, Payoff'),
  hook: S.str('der stärkste Hook (= erste Option in hookOptions)'),
  hookOptions: S.arr(S.str(), '2–4 klar unterschiedliche Hooks, die Neugier wecken und ohne Kontext funktionieren – NIE Sätze aus Lisas Notizen wörtlich übernehmen'),
  format: S.enum(['reel', 'carousel', 'story'], 'story = Instagram-Story (Material, das kein eigener Beitrag trägt)'),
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
  return db.count('stories', (s) => s.title) > 0 && open < 8 && (newSince > 0 || stale);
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
- Oberste Richtlinie ist das Design-Workbook mit Content-Filter, Fremden-Test und genau EINEM primären Mehrwert. Erst prüfen, dann Hooks entwickeln.
- Lisas Notizen sind Input (Fakten, Erlebnisse, ihre Perspektive) – nie wörtlich als Hook oder Titel übernehmen. Hooks entstehen aus dem Mehrwert für Fremde und wecken Neugier (z. B. „Wenn Weihnachten ein Ort wäre …“ statt „Die schönste Weihnachtszeit, die ich je hatte“). Kitsch und Superlative fliegen raus.
- Teaser-Regel: Wenn ein Hook etwas anteasert, muss die Auflösung schnell kommen – dazwischen keine anderen Texte, höchstens wenige kurze Bilder.
- Abwechslung: Hooks dürfen nicht die Bauart der zuletzt freigegebenen Beiträge kopieren (z. B. nicht wieder „Wenn … wäre …“, wenn das gerade lief). Jede Idee bekommt einen eigenen Einstieg, der zu ihrem Material passt.
- Jede Idee ist ein Pitch an Lisa: Sie entscheidet, ob und mit welchem Hook produziert wird. Schreib „found“ so, wie du es ihr persönlich vorschlagen würdest.
- Format-Vorschlag ehrlich: Reel oder Carousel nur ab 8/10 im Content-Filter; Material, das keinen eigenen Beitrag trägt, als Story vorschlagen.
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
    const hookOptions = [...new Set([i.hook, ...(i.hookOptions || [])].map((x) => String(x || '').trim()).filter(Boolean))].slice(0, 4);
    const format = i.decision === 'story' ? 'story' : i.format;
    db.put('ideas', { id: newId('i_'), ...i, format, hook: hookOptions[0] || i.hook, hookOptions, storyIds, status: i.decision === 'archiv' ? 'archived' : 'suggested', source: 'radar' });
    n++;
  }
  db.saveSetting('radar', { lastRunAt: now() });
  if (n) logActivity('radar', `Content Radar: ${n} neue Vorschläge warten auf dich`, {});
  return n;
}

/**
 * Lisa decides: an idea is only planned and produced after she approved the pitch
 * (and picked a hook). The calendar gives approved ideas without a date a free slot.
 */
export function filterScore(i) {
  const f = i.filter || {};
  return ['mehrwert', 'perspektive', 'visuell', 'payoff', 'stimme'].reduce((a, k) => a + (Number(f[k]) || 0), 0);
}
export function passesFilter(i) {
  if (!i.filter) return false;
  return filterScore(i) >= 8 && i.filter.mehrwert > 0 && i.filter.payoff > 0 && ['reel', 'carousel'].includes(i.decision);
}

export const lisaApproved = (i) => !!(i.lisaApproved || i.plannedBy === 'lisa');

/** Ideas/posts the studio planned on its own before the approval rule existed go back to Lisa as pitches. */
export function requireApproval() {
  let n = 0;
  for (const i of db.find('ideas', (x) => ['planned', 'producing'].includes(x.status) && !lisaApproved(x))) {
    const p = i.postId && db.get('posts', i.postId);
    if (p && (p.version || 0) > 0) continue; // already produced – stays with Lisa in the studio
    if (p) db.del('posts', p.id);
    db.patch('ideas', i.id, { status: 'suggested', plannedDate: null, postId: null });
    n++;
  }
  if (n) logActivity('radar', `${n} ${n === 1 ? 'Idee wartet' : 'Ideen warten'} jetzt auf deine Freigabe`, {});
  return n;
}

export function planCalendar() {
  requireApproval();
  const today = iso(new Date());
  const planned = db.find('ideas', (i) => ['planned', 'producing', 'ready', 'approved'].includes(i.status) && (i.plannedDate || '') >= today);
  const taken = new Set(planned.map((i) => i.plannedDate));
  const minGap = Math.max(1, Math.floor(7 / config.postsPerWeek) - 1);
  const tooClose = (date) => [...taken].some((d) => Math.abs((new Date(d) - new Date(date)) / 86400000) < minGap);
  let n = 0;
  for (const idea of db.find('ideas', (i) => i.status === 'accepted')) {
    let date = idea.recommendedDate && idea.recommendedDate > today ? idea.recommendedDate : iso(addDays(new Date(), 2));
    let guard = 0;
    while ((taken.has(date) || tooClose(date)) && guard++ < 30) date = iso(addDays(new Date(date), 1));
    db.patch('ideas', idea.id, { status: 'planned', plannedDate: date, plannedTime: idea.recommendedTime || '18:30' });
    taken.add(date);
    n++;
  }
  if (n) logActivity('calendar', `Redaktionsplan: ${n} freigegebene ${n === 1 ? 'Idee' : 'Ideen'} eingeplant`, {});
  return n;
}
