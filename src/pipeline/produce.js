// Production: the AI "director" chooses material, dramaturgy, cuts, motion,
// typography, caption, music and timing; then the renderer builds the assets.
import { lisaApproved } from './radar.js';
import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { aiJson, imageBlock, S } from '../ai/claude.js';
import { brandBrief } from '../brand.js';
import { db, newId, now, logActivity } from '../db.js';
import { storage } from '../storage.js';
import { tmpDir } from '../media/ingest.js';
import { renderReel } from '../render/reel.js';
import { renderCarousel } from '../render/carousel.js';
import { learningsBrief } from './learn.js';
import { storyMedia } from './stories.js';
import { notify } from '../push.js';

const DIRECTOR = () => `Du bist Creative Director, Cutterin und Motion Designerin von Lisas Creative Studio – des Social-Media-Teams von Lisa (lisa.be.kind). Du produzierst aus echtem Material Instagram-Beiträge, die sich anfühlen wie von einer sehr guten Editorin gemacht – nicht wie ein KI-Template.

Handwerk:
- Die ersten 1–2 Sekunden entscheiden: stärkstes Bild + Hook-Text, der ohne Kontext neugierig macht (Nicht-Follower!). Kein Logo-Intro, keine Begrüßung.
- Dramaturgie: Einstieg → Aufbau/Spannung → Höhepunkt/Ergebnis → ruhiger Ausklang. Jede Einstellung hat eine Aufgabe. Keine reine Aufzählung von Motiven: Auch Orts- und Hoteltipps brauchen einen Spannungsbogen (z. B. über den Ablauf eines Aufenthalts mit kleinen Zeitmarken, das Beste zum Schluss) und enden mit einem ehrlichen Fazit, für wen es passt.
- Rhythmus: gleichmäßig, ruhig, edel – keine sprunghaften Wechsel zwischen viel zu kurz und viel zu lang. Bilder ohne Text 1,4–1,8 s (inkl. Überblendung), Einstellungen mit Text so lang, dass man ihn entspannt liest (2,4–3,2 s). Standard-Übergang „fade“ (weiche Überblendung); „cut“ nur bewusst auf Bewegung; „fadewhite“ nur direkt nach einem Stanz-Intro. Keine Slide-/Wisch-Effekte.
- Videos dürfen leicht verlangsamt laufen (speed 0.85) – das wirkt ruhiger und hochwertiger; bei Bewegung (Pferde, Menschen gehen) Momente wählen, in denen das Motiv ganz und gut sichtbar im Bild ist.
- Ton (sound): nur Originalgeräusche, die die Geschichte tragen (z. B. Pferdegetrappel, Knistern) – dort sound=true; sonst sound=false. Lisa legt Musik drüber.
- Motion: Fotos bekommen dezente Kamerabewegung (push-in, pull-out, pan-left/right/up, static); sanft, nicht hektisch.
- Typografie nach dem Design-Workbook (unten): Text pur oben links, keine Kästen. Text-Stile:
  · hook/step/label/end wie bisher (Hook-Bausteine label/feeling/connector/highlight).
  · knockout = Stanz-Intro für den ersten Clip: label (z. B. "WENN") + feeling (EIN großes Wort, darf mit Bindestrich in zwei Zeilen stehen, z. B. "Weih-nachten") + connector (z. B. "ein Ort wäre …"). Die Fläche ist Papier; durch die Buchstaben sieht man das Video, am Ende Zoom durch einen Buchstaben ins Bild. Höchstens einmal pro Reel, nur wenn der Hook es trägt.
  · reveal = Auflösung: connector (z. B. "… dann wär's") + highlight (das EINE Wort auf der Form, z. B. "Salzburg.").
  · counter = Zähler am Ende: label (z. B. "WEIHNACHTSGEFÜHL") + number als Endwert (z. B. "10/10."); danach Herz und „Lisa“.
  Danach höchstens wenige Einblendungen. Kein Text auf jedem Clip. Teaser-Regel beachten: zwischen Teaser und Auflösung kein anderer Text.
- Jeder Reel bekommt seinen EIGENEN Einstieg: nie denselben Einstiegs-Effekt (z. B. Stanz-Intro), dieselbe Hook-Bauart (z. B. Teaser „Wenn … wäre …“ → Auflösung) oder denselben Abschluss (z. B. Zähler) wie die letzten Reels (Liste im Auftrag). Entscheide selbst, was zu DIESEM Material passt – Lisa soll das nicht extra sagen müssen.
- Lisas Notizen („Lisa sagt dazu“) sind echte Informationen und Input für Inhalt und Caption – aber nie wörtlich als Hook oder Einblendung übernehmen; Hooks wecken Neugier und kommen aus dem Mehrwert für Fremde.
- Texte nur auf Basis des Materials, der Idee und von Lisas Notizen. KEINE erfundenen Erlebnisse, Gefühle, Zitate oder Fakten (Preise, Öffnungszeiten etc. nur wenn im Material sichtbar oder von Lisa genannt).
- Bildausschnitt: Geh nah ran. Das Motiv (Tresen, Detail, Person) soll das Hochformat füllen – setze focusX/focusY genau aufs Motiv und nutze zoom (1.2–1.8 für Details und Fotos, 1.0–1.3 für Videos), statt viel leeren Rand zu zeigen. Totale nur bewusst als Einordnung.
- Keine Aufnahme doppelt: Jedes Medium (jedes M) kommt in einem Reel höchstens EINMAL vor – auch nicht mit einem anderen Ausschnitt oder Zeitpunkt desselben Videos. Bei Carousels steht jedes Foto nur auf einer Slide. Lieber ein kürzeres Reel als Wiederholungen.
- Vor dem Schnitt: primären Mehrwert und „Wer zuschaut, bekommt …, weil …“ klären (in editorNotes festhalten), dazu offene Fragen/fehlendes Material.
- Der Hook benennt alles: Arbeitstitel = Hook, Cover-Titel = Hook, erste Caption-Zeile = Hook. Keine zusätzlichen, abweichenden Titel.
- Hooks: Liefere genau 3 klar unterschiedliche Hook-Varianten (max. 8 Wörter, z. B. Zielgruppen-Ansprache wie „Wer Schokolade liebt, ist hier richtig“, Neugier, konkreter Nutzen). Die stärkste ist „hook“ und steht auch in „hookOptions“ an erster Stelle.
- Caption und Einblendungen nach „Schreiben wie ein Mensch, nicht wie eine KI“ im Workbook (keine KI-Muster, keine Symmetrie, natürliche Satzlängen, Gedankenstrich höchstens einmal).
- Caption: erste Zeile trägt das Gefühl (= Hook), dann 2–4 kurze Absätze in Lisas Stimme (Ich-Perspektive, wie einer Freundin erzählt, konkret statt Superlative), ohne erfundene Erlebnisse; KEINE Community-Frage, kein CTA; KEINE Hashtags (Suchbegriffe stehen natürlich im Text).
- Musik: Instagram-Musik wird beim Posten in der App gewählt. Empfiehl Stimmung, Tempo (BPM), Genre und konkrete Suchbegriffe für die Instagram-Musiksuche; optional 2–3 Beispiel-Titel als Richtung.
- Datenschutz: Verwende nur die angebotenen Medien (sie sind bereits geprüft). Levis Gesicht ist auf Fotos mit einem kleinen, lustigen Emoji abgedeckt – das gehört so (auf Fotos ist das kein „Sticker auf dem Video“ im Sinne des Workbooks), nicht kommentieren oder wegschneiden; der Sticker muss ganz im Bild bleiben. Nenne Lisas Sohn in öffentlichen Texten nie beim Namen. Andere Gesichter sind auf Fotos weichgezeichnet; in Videos geht das nicht – wähle dort Momente ohne erkennbare fremde Gesichter und ohne Levi. Wohnort bleibt vage.

${brandBrief()}

# Learnings des Teams (verbindlich berücksichtigen)
${learningsBrief()}`;

const TEXT = S.obj({
  style: S.enum(['hook', 'knockout', 'reveal', 'step', 'label', 'counter', 'end', 'none'], 'hook = Einstieg (0–2 s) · knockout = Stanz-Intro (label + feeling + connector) · reveal = Auflösung (connector + highlight auf der Form) · step = Schritt mit Zahl · label = nur Versalien-Zeile · counter = Zähler (label + number als Endwert) · end = Ausblick mit Herz + „Lisa“ · none = kein Text'),
  label: S.str('Label: 1–3 Wörter, Versalien (Serie/Ort, z. B. "PROJEKTCHEN", "EIN BISSCHEN"), sonst leer'),
  number: S.str('Zahl in Fraunces Light (z. B. "01", "07", "Nº 08"), sonst leer'),
  feeling: S.str('nur hook: das EINE Gefühls-Wort/kurze Zeile in Fraunces Semibold, z. B. "Kindheit," – sonst leer'),
  connector: S.str('Bindeglied kursiv, 1–3 Wörter, z. B. "ein bisschen", sonst leer'),
  title: S.str('Titel/Hook-Satz in Manrope Bold, kurz (bei hook ohne feeling: der Hook-Text), sonst leer'),
  highlight: S.str('genau EIN Highlight-Wort (aus title, oder nach feeling/connector die Pointe), sonst leer'),
  body: S.str('nur step: ein kurzer erklärender Satz, sonst leer'),
  surface: S.enum(['papier', 'schnee'], 'nur knockout: Fläche, aus der das Wort gestanzt ist – schnee passt zu Winter/Weihnachten, sonst papier'),
});
const REEL_SCHEMA = S.obj({
  title: S.str('Arbeitstitel'),
  hook: S.str('Hook-Text (identisch mit Einblendung im ersten Segment)'),
  hookOptions: S.arr(S.str(), 'genau 3 unterschiedliche Hook-Varianten, die erste = hook'),
  kicker: S.str('sehr kurze Dachzeile, z. B. "DIY · 3D-Druck" oder Ort'),
  concept: S.str('kurze Beschreibung der Dramaturgie'),
  segments: S.arr(S.obj({
    mediaRef: S.str('z. B. M3'),
    start: S.num('Startsekunde im Video (0 bei Fotos)'),
    duration: S.num('Länge in Sekunden im fertigen Reel (1.2–3.5)'),
    motion: S.enum(['push-in', 'pull-out', 'pan-left', 'pan-right', 'pan-up', 'static']),
    focusX: S.num('0–1'),
    focusY: S.num('0–1'),
    zoom: S.num('Bildausschnitt: 1 = ganzes Bild, 1.2–1.8 = näher ans Motiv (Fokuspunkt)'),
    text: TEXT,
    transition: S.enum(['fade', 'cut', 'fadewhite'], 'Übergang VOR dieser Einstellung: fade = weiche Überblendung (Standard), cut = harter Schnitt, fadewhite = nur nach einem Stanz-Intro'),
    speed: S.num('Video-Tempo: 1 = normal, 0.85 = leicht verlangsamt (ruhiger); Fotos 1'),
    sound: S.bool('Originalton dieser Einstellung behalten (nur wenn er die Geschichte trägt, z. B. Pferdegetrappel)'),
    purpose: S.str('Aufgabe dieser Einstellung in der Dramaturgie'),
  })),
  cover: S.obj({ mediaRef: S.str(), frameTime: S.num('Sekunde bei Video, sonst 0'), number: S.str('Zahl (z. B. Serien-Nummer) oder leer'), label: S.str('Serie/Ort in Versalien oder leer'), title: S.str('Cover-Titel in Manrope, max. 5 Wörter'), highlight: S.str('EIN Wort aus dem Titel auf der Highlight-Form'), focusX: S.num(), focusY: S.num(), zoom: S.num('1–1.8') }),
  caption: S.str('vollständige Caption ohne Hashtags'),
  music: S.obj({ mood: S.str(), bpm: S.str(), genre: S.str(), searchTerms: S.arr(S.str()), examples: S.arr(S.str()), reason: S.str() }),
  publish: S.obj({ date: S.str('YYYY-MM-DD'), time: S.str('HH:MM'), reason: S.str() }),
  editorNotes: S.str('warum diese Schnitt- und Gestaltungsentscheidungen'),
});
const CAROUSEL_SCHEMA = S.obj({
  title: S.str(),
  hook: S.str('Hook (Headline auf Slide 1)'),
  hookOptions: S.arr(S.str(), 'genau 3 unterschiedliche Hook-Varianten, die erste = hook'),
  concept: S.str(),
  slides: S.arr(S.obj({
    layout: S.enum(['cover', 'photo', 'photo-caption', 'split', 'grid', 'text']),
    mediaRefs: S.arr(S.str(), 'cover/photo/photo-caption: 1, split: 2, grid: 3–4, text: 0'),
    kicker: S.str('kurze Dachzeile oder leer'),
    headline: S.str('oder leer'),
    body: S.str('kurzer Fließtext oder leer'),
    tone: S.enum(['linen', 'raspberry']),
    focusX: S.num(),
    focusY: S.num(),
    zoom: S.num("1 = ganzes Bild, 1.2–1.8 = näher ans Motiv"),
    purpose: S.str(),
  })),
  caption: S.str('vollständige Caption ohne Hashtags'),
  music: S.obj({ mood: S.str(), bpm: S.str(), genre: S.str(), searchTerms: S.arr(S.str()), examples: S.arr(S.str()), reason: S.str() }),
  publish: S.obj({ date: S.str('YYYY-MM-DD'), time: S.str('HH:MM'), reason: S.str() }),
  editorNotes: S.str(),
});

function candidateMedia(idea, previous) {
  const pool = idea.storyIds.flatMap((sid) => {
    const s = db.get('stories', sid);
    return s ? storyMedia(s) : [];
  });
  const preferred = new Set(previous?.mediaIds || []);
  return pool
    .filter((m) => m.status === 'analyzed')
    .sort((a, b) => {
      const score = (m) => (m.analysis?.contentPotential || 0) * 2 + (m.analysis?.quality || 0)
        + (m.usedInPosts?.length ? -3 : 0) + (preferred.has(m.id) ? 5 : 0) + (m.storyLocked ? 6 : 0) + (m.lisaNote ? 2 : 0) + (m.kind === 'video' ? 1 : 0);
      return score(b) - score(a);
    })
    .slice(0, 24);
}

const STYLE_NAMES = { hook: 'Hook-Text', knockout: 'Stanz-Intro', reveal: 'Auflösung auf Form', step: 'Einblendung', label: 'Versalien-Zeile', counter: 'Zähler', end: 'Herz + „Lisa“' };
/** How a reel opens and ends: post.opening (set by hand for hand-cut reels) or derived from its plan. */
export function openingOf(p) {
  if (p.opening) return p.opening;
  const segs = (p.plan?.segments || []).filter((s) => s.text && s.text.style !== 'none');
  if (!segs.length) return null;
  const first = segs[0].text, last = segs[segs.length - 1].text;
  const teaser = /…|\.\.\.$/.test(p.hook || '') ? ', Teaser mit Auflösung' : '';
  return `Einstieg: ${STYLE_NAMES[first.style] || first.style}${teaser} („${p.hook}“) · Abschluss: ${STYLE_NAMES[last.style] || last.style}`;
}
/** The openings of the latest reels (ready, approved, published) – a new reel must not repeat them. */
export function recentOpenings(excludeId, n = 5) {
  return db.find('posts', (p) => p.format === 'reel' && p.id !== excludeId && ['ready', 'approved', 'scheduled', 'published'].includes(p.status))
    .sort((a, b) => String(b.producedAt || b.updatedAt || '').localeCompare(String(a.producedAt || a.updatedAt || '')))
    .slice(0, n).map(openingOf).filter(Boolean);
}
/** Safety net: an effect used to open one of the latest reels is not used again as the opening. */
function varyOpening(plan, openings) {
  const first = plan.segments?.find((s) => s.text && s.text.style !== 'none');
  if (!first) return;
  const used = (style) => openings.some((o) => o.startsWith(`Einstieg: ${STYLE_NAMES[style]}`));
  if (first.text.style === 'knockout' && used('knockout')) {
    const t = first.text;
    first.text = { ...t, style: 'hook', title: plan.hook || [t.label, t.feeling, t.connector].filter(Boolean).join(' '), feeling: '', connector: '', surface: 'papier' };
    if (plan.segments[1]?.transition === 'fadewhite') plan.segments[1].transition = 'fade';
  }
}

async function directorCall(idea, media, post) {
  const refs = new Map();
  const content = [];
  for (const [i, m] of media.entries()) {
    const ref = `M${i + 1}`;
    refs.set(ref, m);
    content.push({ type: 'text', text: `${ref}: ${m.kind === 'video' ? `Video ${m.duration.toFixed(1)} s (Kontaktbogen, Zeitstempel oben links)` : `Foto ${m.width}×${m.height}`} · ${m.analysis.description}${m.analysis.videoMoments?.length ? ` · Momente: ${m.analysis.videoMoments.map((v) => `${v.t}s ${v.description} (${v.strength})`).join('; ')}` : ''} · Fokus ${m.analysis.focus?.x?.toFixed(2)},${m.analysis.focus?.y?.toFixed(2)}${m.usedInPosts?.length ? ' · schon verwendet' : ''}${m.lisaNote ? ` · Lisa sagt dazu: „${m.lisaNote.replace(/\s+/g, ' ').slice(0, 600)}“` : ''}` });
    content.push(imageBlock(await storage.get(m.analysisKey)));
  }
  const revision = post?.revisionRequest
    ? `\n\n# ÜBERARBEITUNG (Version ${post.version + 1})\nLisas Feedback zur vorherigen Version: „${post.revisionRequest}“\nVorherige Version: ${JSON.stringify({ hook: post.hook, caption: post.caption, plan: post.plan }).slice(0, 6000)}\nSetze das Feedback präzise um; behalte, was nicht kritisiert wurde.`
    : '';
  const format = idea.format;
  const storyNotes = (idea.storyIds || []).map((sid) => db.get('stories', sid)).filter((st) => st?.lisaNote).map((st) => `„${st.title || 'Story'}“: ${st.lisaNote.replace(/\s+/g, ' ').slice(0, 800)}`);
  content.push({
    type: 'text',
    text: `# Auftrag
Format: ${format === 'reel' ? 'Reel 9:16, 7–25 Sekunden, ohne Musikspur (Musik kommt in Instagram dazu)' : 'Carousel 4:5, 5–10 Slides'}
Idee: ${idea.title} – ${idea.idea}
${idea.approvedHook ? `VON LISA FREIGEGEBENER HOOK (exakt so verwenden, nicht umformulieren; er ist „hook“ und die erste hookOptions): „${idea.approvedHook}“` : `Hook-Vorschlag aus dem Radar: ${idea.hook}`}${idea.lisaPitchNote ? `\nLisas Anmerkung zum Pitch: „${idea.lisaPitchNote}“` : ''}
Wer zuschaut, bekommt: ${idea.storyLine || '–'}
Zielgruppe: ${idea.audience}
Mehrwert: ${idea.value}
Geplanter Termin: ${idea.plannedDate || idea.recommendedDate} ${idea.plannedTime || idea.recommendedTime || ''}${storyNotes.length ? `\nLisas Notizen zur Story (echt, in ihrer Stimme nutzbar): ${storyNotes.join(' | ')}` : ''}${revision}

Verwende nur die Medien M1–M${media.length}, jedes höchstens einmal. ${format === 'reel' ? 'Bei Videos: start + duration müssen innerhalb der Videolänge liegen.' : ''}`,
  });
  const openings = recentOpenings(post?.id);
  if (format === 'reel' && openings.length) content.push({ type: 'text', text: `# Einstiege der letzten Reels – NICHT wiederholen (weder Effekt noch Hook-Bauart noch Abschluss)\n${openings.map((o) => `- ${o}`).join('\n')}` });
  const plan = await aiJson({
    purpose: format === 'reel' ? 'produktion-reel' : 'produktion-carousel',
    key: `produce-${post.id}-v${(post.version || 0) + 1}`,
    system: DIRECTOR(),
    content,
    schema: format === 'reel' ? REEL_SCHEMA : CAROUSEL_SCHEMA,
    effort: 'high',
  });
  return { plan, refs };
}

const hookList = (...lists) => [...new Map(lists.flat().filter((x) => typeof x === 'string' && x.trim()).map((x) => [x.trim().toLowerCase(), x.trim()])).values()];

// Swap the hook text inside a production plan (reel overlays / carousel headlines).
export function swapHook(plan, format, oldHook, newHook) {
  const p = structuredClone(plan);
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  let hit = false;
  if (format === 'reel') {
    const txt = (t) => norm([t?.feeling, t?.connector, t?.title || t?.content, t?.highlight].filter(Boolean).join(' '));
    const first = p.segments?.[0];
    if (first) {
      const label = first.text?.label || '';
      const words = String(newHook).trim().split(/\s+/);
      const keep = first.text?.highlight && norm(newHook).includes(norm(first.text.highlight)) ? first.text.highlight : '';
      // a hook Lisa picked goes in as a clean Manrope line; the highlight stays if the word is still there
      first.text = { style: 'hook', label, number: '', feeling: '', connector: '', title: newHook, highlight: keep || (words.length > 2 ? '' : ''), body: '', content: newHook };
      hit = true;
    }
    for (const sg of (p.segments || []).slice(1)) if (sg.text && txt(sg.text) === norm(oldHook)) { sg.text = { ...sg.text, title: newHook, content: newHook }; }
  } else {
    for (const s of p.slides || []) if (norm(s.headline) === norm(oldHook)) { s.headline = newHook; hit = true; }
    if (!hit && p.slides?.length) p.slides[0].headline = newHook;
  }
  const lines = String(p.caption || '').split('\n');
  if (norm(lines[0]).includes(norm(oldHook)) || norm(oldHook).includes(norm(lines[0]))) lines[0] = newHook;
  else lines.unshift(newHook, '');
  p.caption = lines.join('\n');
  p.hook = newHook;
  return p;
}

/** Lisa: the hook names everything – post title, cover title and first caption line follow it. */
export function alignToHook(plan, format) {
  const hook = String(plan.hook || '').trim();
  if (!hook) return plan;
  const norm = (x) => String(x || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
  plan.title = hook;
  if (format === 'reel' && plan.cover) {
    const hl = plan.segments?.[0]?.text?.highlight || plan.cover.highlight || '';
    plan.cover = { ...plan.cover, title: hook, highlight: hl && norm(hook).includes(norm(hl)) ? hl : '', subtitle: '' };
  }
  if (format !== 'reel' && plan.slides?.length) plan.slides[0].headline = hook;
  const lines = String(plan.caption || '').split('\n');
  if (norm(lines[0]) !== norm(hook)) {
    if (lines[0] && lines[0].length <= 90 && !lines[0].startsWith('#')) lines[0] = hook; else lines.unshift(hook, '');
    plan.caption = lines.join('\n');
  }
  return plan;
}

/** Re-render a post with the hook Lisa picked – no AI involved. */
export async function applyHook(postId) {
  const post = db.get('posts', postId);
  // also used to re-render a post whose photos got blurred/stickered later (rerender flag)
  const newHook = post?.hookPending?.trim() || (post?.rerender ? post.hook : null);
  if (!newHook) return null;
  if (newHook === post.hook && !post.rerender) { db.patch('posts', postId, { hookPending: null, step: null }); return post; }
  const refs = new Map();
  for (const [ref, id] of Object.entries(post.plan.refMap || {})) { const m = db.get('media', id); if (m && !m.restricted) refs.set(ref, m); }
  if (!refs.size) throw new Error('Medienzuordnung fehlt – bitte über „Überarbeiten“ neu erstellen lassen');
  const plan = alignToHook(newHook === post.hook ? structuredClone(post.plan) : swapHook(post.plan, post.format, post.hook, newHook), post.format);
  // a caption already rewritten for this hook stays as it is
  if (post.captionHook === newHook) plan.caption = post.caption;
  const dir = await tmpDir('lcs-hook-');
  try {
    const out = await renderPlan(post.format, plan, refs, dir);
    const version = (post.version || 0) + 1;
    const prefix = `posts/${post.id}/v${version}`;
    const assets = {};
    if (post.format === 'reel') {
      assets.videoKey = await storage.put(`${prefix}/reel.mp4`, out.video, 'video/mp4');
      assets.coverKey = await storage.put(`${prefix}/cover.jpg`, out.cover, 'image/jpeg');
      assets.duration = out.duration;
    } else {
      assets.slideKeys = [];
      for (const [i, f] of out.slides.entries()) assets.slideKeys.push(await storage.put(`${prefix}/slide${String(i + 1).padStart(2, '0')}.jpg`, f, 'image/jpeg'));
      assets.coverKey = assets.slideKeys[0];
    }
    const updated = db.patch('posts', post.id, {
      status: 'ready', step: null, version, title: newHook, hook: newHook, hookPending: null, rerender: false, hookOptions: hookList(post.hookOptions || [], newHook),
      // a new hook gets a caption written for it (next caption step), unless it already has one
      ...(newHook !== post.hook && post.captionHook !== newHook ? { recaptionPending: true } : {}),
      caption: plan.caption, plan, assets, producedAt: now(), error: null,
      history: [...(post.history || []), { version: post.version, assets: post.assets, caption: post.caption, at: post.producedAt }],
    });
    const hookChanged = newHook !== post.hook;
    logActivity('ready', hookChanged ? `Neuer Hook eingebaut: ${post.title} – „${newHook}“` : `Neu gerendert (Personen geschützt): ${post.title}`, { postId: post.id });
    await notify({ title: hookChanged ? 'Hook eingebaut' : 'Beitrag aktualisiert', body: hookChanged ? `${post.title}: „${newHook}“` : `${post.title}: Gesichter sind jetzt geschützt.`, url: `./#/post/${post.id}` });
    return updated;
  } catch (e) {
    db.patch('posts', post.id, { hookPending: null, rerender: false, step: null, error: `Hook konnte nicht eingebaut werden: ${e.message.slice(0, 200)}` });
    throw e;
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

const CAPTION_SCHEMA = S.obj({ caption: S.str('vollständige Caption ohne Hashtags; erste Zeile = Hook') });

/** Lisa asked for a caption that fits the (new) hook. */
export async function rewriteCaption(postId) {
  const post = db.get('posts', postId);
  if (!post?.recaptionPending) return null;
  const hook = post.hookPending || post.hook;
  const idea = db.get('ideas', post.ideaId) || {};
  const media = (post.mediaIds || []).map((id) => db.get('media', id)).filter(Boolean);
  const res = await aiJson({
    purpose: 'caption', key: `caption-${post.id}-v${post.version}-${Buffer.from(hook).toString('base64url').slice(0, 24)}`,
    system: DIRECTOR(), schema: CAPTION_SCHEMA, effort: 'low',
    content: `# Auftrag: Caption passend zum neuen Hook
Lisa hat für diesen ${post.format === 'reel' ? 'Reel' : 'Carousel'} einen neuen Hook gewählt. Schreibe die Caption so neu, dass sie zu diesem Hook passt und ihn fortführt. Die erste Zeile ist genau der Hook.

Hook: „${hook}“
Titel: ${post.title}
Konzept: ${post.concept || ''}
Idee: ${idea.idea || ''} · Zielgruppe: ${idea.audience || ''} · Mehrwert: ${idea.value || ''}
Material: ${media.map((m) => `${m.kind}: ${m.analysis?.description || ''}${m.lisaNote ? ` (Lisa sagt dazu: „${m.lisaNote.replace(/\s+/g, ' ').slice(0, 400)}“)` : ''}`).join(' | ')}

Bisherige Caption (Fakten gern übernehmen, Hashtags weglassen, nichts erfinden):
${post.caption}`,
  });
  const caption = String(res.caption || '').trim();
  if (!caption) throw new Error('Leere Caption');
  db.patch('posts', post.id, { caption, hashtags: caption.match(/#[\p{L}\p{N}_]+/gu) || [], recaptionPending: false, captionHook: hook, step: post.hookPending ? post.step : null });
  logActivity('ready', `Neue Caption passend zum Hook: ${post.title}`, { postId: post.id });
  if (!post.hookPending) await notify({ title: 'Neue Caption', body: `${post.title}: passend zu „${hook}“`, url: `./#/post/${post.id}` });
  return caption;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));

async function localFile(m, dir, cache) {
  if (cache.has(m.id)) return cache.get(m.id);
  let f;
  // videos with a child use the version with the tracked emoji sticker (maskedKey), if there is one
  if (m.kind === 'video') { const key = m.maskedKey || m.originalKey; f = await storage.toFile(key, path.join(dir, 'src', `${m.id}${path.extname(key)}`)); }
  else {
    // re-encode as baseline JPEG: ffmpeg's decoder rejects some mozjpeg files
    f = path.join(dir, 'src', `${m.id}.jpg`);
    await fsp.mkdir(path.dirname(f), { recursive: true });
    // photos with a child use the version with the emoji stickers
    await sharp(await storage.get(m.maskedKey || m.displayKey)).jpeg({ quality: 95, mozjpeg: false }).toFile(f);
  }
  cache.set(m.id, f);
  return f;
}

/** After removing repeated recordings, keep the reel at least `min` seconds long. */
export function stretchToMinimum(segments, min) {
  const total = () => segments.reduce((a, s) => a + s.duration, 0);
  for (let round = 0; round < 6 && total() < min; round++) {
    const need = min - total();
    const room = segments.map((s) => (s.kind === 'video' ? Math.max(0, (s.maxDuration ?? s.duration) - s.duration) : Math.max(0, 4 - s.duration)));
    const sum = room.reduce((a, b) => a + b, 0);
    if (sum < 0.05) break;
    segments.forEach((s, i) => { s.duration = +(s.duration + room[i] * Math.min(1, need / sum)).toFixed(2); });
  }
}

async function renderPlan(format, plan, refs, dir) {
  const cache = new Map();
  if (format === 'reel') {
    const segments = [];
    const used = new Set();
    for (const s of plan.segments) {
      const m = refs.get(s.mediaRef);
      if (!m) continue;
      // Lisa: never show the same recording twice in one reel
      if (used.has(m.id)) {
        const prev = segments[segments.length - 1];
        if (prev && !prev.text && s.text?.content && s.text.style !== 'none') prev.text = s.text;
        continue;
      }
      used.add(m.id);
      const duration = clamp(s.duration, 0.6, 4.5);
      const speed = m.kind === 'video' ? clamp(Number(s.speed) || 1, 0.75, 1.25) : 1;
      const start = m.kind === 'video' ? clamp(s.start, 0, Math.max(0, m.duration - duration * speed - 0.05)) : 0;
      segments.push({
        kind: m.kind, file: await localFile(m, dir, cache), mediaId: m.id, speed, sound: !!s.sound,
        start, duration: m.kind === 'video' ? Math.min(duration, (m.duration - start) / speed) : duration, maxDuration: m.kind === 'video' ? Math.max(0, (m.duration - start - 0.05) / speed) : 4,
        motion: s.motion, focusX: s.focusX, focusY: s.focusY, zoom: s.zoom, transition: s.transition,
        text: s.text && s.text.style !== 'none' && [s.text.label, s.text.number, s.text.feeling, s.text.connector, s.text.title, s.text.highlight, s.text.body, s.text.content].some((x) => String(x || '').trim()) ? s.text : null,
      });
    }
    if (!segments.length) throw new Error('Regieplan ohne gültige Segmente');
    stretchToMinimum(segments, 7);
    const cm = refs.get(plan.cover.mediaRef) || refs.get(plan.segments[0].mediaRef);
    // a knockout on snow uses Lisa's own snow photo (assets/surfaces/schnee.jpg in the data repo)
    const ko = segments.find((sg) => sg.text?.style === 'knockout');
    let surface = null;
    if (ko?.text?.surface === 'schnee') surface = await storage.get('assets/surfaces/schnee.jpg').catch(() => null);
    const out = await renderReel({
      kicker: plan.kicker, segments, surface,
      cover: { kind: cm.kind, file: await localFile(cm, dir, cache), frameTime: plan.cover.frameTime, title: plan.cover.title, number: plan.cover.number, label: plan.cover.label, highlight: plan.cover.highlight, focusX: plan.cover.focusX, focusY: plan.cover.focusY, zoom: plan.cover.zoom },
    }, dir);
    return { ...out, mediaIds: [...new Set(segments.map((s) => s.mediaId))] };
  }
  const slides = [];
  const usedPhotos = new Set();
  for (const s of plan.slides) {
    const ms = (s.mediaRefs || []).map((r) => refs.get(r)).filter((m) => m && !usedPhotos.has(m.id));
    ms.forEach((m) => usedPhotos.add(m.id));
    if (s.layout !== 'text' && !ms.length) continue;
    const files = [];
    for (const m of ms) {
      if (m.kind === 'video') {
        const f = path.join(dir, `vf_${m.id}.jpg`);
        await storage.toFile(m.displayKey, f);
        files.push(f);
      } else files.push(await localFile(m, dir, cache));
    }
    slides.push({ ...s, files, mediaIds: ms.map((m) => m.id) });
  }
  if (!slides.length) throw new Error('Regieplan ohne gültige Slides');
  const out = await renderCarousel({ slides }, dir);
  return { slides: out, mediaIds: [...new Set(slides.flatMap((s) => s.mediaIds))] };
}

/** Produce (or revise) a post for an idea. */
export async function produce(ideaId, { postId } = {}) {
  const idea = db.get('ideas', ideaId);
  if (!idea) throw new Error('Idee nicht gefunden');
  let post = postId ? db.get('posts', postId) : null;
  if (!post) {
    post = db.put('posts', { id: newId('p_'), ideaId, title: idea.title, format: idea.format, status: 'in_making', step: 'Material auswählen', version: 0, feedback: [] });
    db.patch('ideas', ideaId, { status: 'producing', postId: post.id });
  } else if (post.status !== 'in_making') {
    db.patch('posts', post.id, { status: post.revisionRequest ? 'revising' : 'in_making', step: 'Überarbeitung' });
  }
  await db.flush();

  const dir = await tmpDir('lcs-prod-');
  try {
    const media = candidateMedia(idea, post);
    // reels need 3 media, or 2 when at least one is a video (enough movement)
    const enough = idea.format === 'reel' ? media.length >= 3 || (media.length >= 2 && media.some((m) => m.kind === 'video')) : media.length >= 2;
    if (!enough) throw new Error('Zu wenig freigegebenes Material für dieses Format');
    db.patch('posts', post.id, { step: 'Regie & Schnittplan' });
    const { plan, refs } = await directorCall(idea, media, post);
    plan.refMap = Object.fromEntries([...refs].map(([r, m]) => [r, m.id]));
    const loose = (x) => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (idea.approvedHook && !post.revisionRequest) {
      if (loose(plan.hook) === loose(idea.approvedHook)) plan.hook = idea.approvedHook;
      else Object.assign(plan, swapHook(plan, idea.format, plan.hook, idea.approvedHook));
    }
    if (idea.format === 'reel') varyOpening(plan, recentOpenings(post.id));
    alignToHook(plan, idea.format);

    db.patch('posts', post.id, { step: idea.format === 'reel' ? 'Rendering Reel' : 'Rendering Slides' });
    await db.flush();
    const out = await renderPlan(idea.format, plan, refs, dir);

    const version = (post.version || 0) + 1;
    const prefix = `posts/${post.id}/v${version}`;
    const assets = {};
    if (idea.format === 'reel') {
      assets.videoKey = await storage.put(`${prefix}/reel.mp4`, out.video, 'video/mp4');
      assets.coverKey = await storage.put(`${prefix}/cover.jpg`, out.cover, 'image/jpeg');
      assets.duration = out.duration;
    } else {
      assets.slideKeys = [];
      for (const [i, f] of out.slides.entries()) assets.slideKeys.push(await storage.put(`${prefix}/slide${String(i + 1).padStart(2, '0')}.jpg`, f, 'image/jpeg'));
      assets.coverKey = assets.slideKeys[0];
    }
    const hashtags = (plan.caption.match(/#[\p{L}\p{N}_]+/gu) || []);
    const updated = db.patch('posts', post.id, {
      status: 'ready', step: null, version, title: plan.title, hook: plan.hook, hookOptions: hookList(plan.hook, plan.hookOptions), hookPending: null, recaptionPending: false, concept: plan.concept,
      caption: plan.caption, hashtags, music: plan.music, publish: plan.publish, editorNotes: plan.editorNotes,
      plan, assets, mediaIds: out.mediaIds, revisionRequest: null, producedAt: now(), error: null, pendingTask: null,
      history: [...(post.history || []), ...(post.assets ? [{ version: post.version, assets: post.assets, caption: post.caption, at: post.producedAt }] : [])],
    });
    db.patch('ideas', ideaId, { status: 'ready' });
    logActivity('ready', `Fertig zur Freigabe: ${plan.title} (${idea.format === 'reel' ? 'Reel' : 'Carousel'}${version > 1 ? `, Version ${version}` : ''})`, { postId: post.id });
    await notify({ title: version > 1 ? 'Überarbeitung fertig' : 'Neuer Beitrag fertig', body: `${plan.title} wartet auf deine Freigabe.`, url: `./#/post/${post.id}` });
    return updated;
  } catch (e) {
    if (e.code === 'PENDING') {
      db.patch('posts', post.id, { status: post.revisionRequest ? 'revising' : 'in_making', step: 'Regie & Schnittplan (Claude)', pendingTask: e.id });
      throw e;
    }
    console.error('[produce]', e);
    if (post.version > 0) {
      // A failed revision keeps the previous version reviewable.
      db.patch('posts', post.id, { status: 'ready', step: null, error: `Überarbeitung fehlgeschlagen: ${e.message.slice(0, 300)}` });
      db.patch('ideas', ideaId, { status: 'ready' });
    } else {
      db.del('posts', post.id);
      db.patch('ideas', ideaId, { status: 'planned', postId: null, lastError: e.message.slice(0, 300), productionErrors: (idea.productionErrors || 0) + (e.code === 'BUDGET' ? 0 : 1) });
    }
    logActivity('error', `Produktion fehlgeschlagen: ${idea.title} – ${e.message.slice(0, 140)}`, { postId: post.id });
    throw e;
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

export function nextToProduce() {
  const waiting = db.count('posts', (p) => ['ready', 'in_making'].includes(p.status));
  const started = db.find('posts', (p) => p.status === 'in_making')[0];
  if (started) return { ideaId: started.ideaId, postId: started.id };
  const revision = db.find('posts', (p) => p.status === 'revising')[0];
  if (revision) return { ideaId: revision.ideaId, postId: revision.id };
  if (waiting >= Number(db.setting('production').maxReady || 4)) return null;
  // only pitches Lisa approved are produced
  const idea = db.find('ideas', (i) => i.status === 'planned' && lisaApproved(i) && (i.productionErrors || 0) < 2)
    .sort((a, b) => (a.plannedDate || '9') < (b.plannedDate || '9') ? -1 : 1)[0];
  return idea ? { ideaId: idea.id } : null;
}
