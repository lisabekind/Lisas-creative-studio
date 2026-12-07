// Creative Assistant: chat with tool access to all studio data and actions.
import { aiChat } from './ai/claude.js';
import { brandBrief, BRAND } from './brand.js';
import { db, newId, now, logActivity } from './db.js';
import { learningsBrief, averages } from './pipeline/learn.js';
import { recordFeedback } from './pipeline/learn.js';

const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
const str = (description) => ({ type: 'string', description });

const TOOLS = [
  { name: 'search_media', description: 'Durchsucht die Content Library (Beschreibungen, Schlagwörter, Orte, Stories). Gibt passende Medien mit ID, Datum, Beschreibung und Status zurück.', strict: true,
    input_schema: obj({ query: str('Suchbegriffe, deutsch'), limit: { type: 'integer', description: 'max. Treffer (1–30)' } }) },
  { name: 'list_stories', description: 'Listet erkannte Stories (zusammengehörige Aufnahmen) mit Titel, Datum, Ort und Anzahl Medien.', strict: true, input_schema: obj({}) },
  { name: 'list_ideas', description: 'Listet Ideen aus dem Content Radar und Redaktionsplan.', strict: true,
    input_schema: obj({ status: { type: 'string', enum: ['all', 'suggested', 'planned', 'producing', 'ready', 'approved', 'discarded'] } }) },
  { name: 'list_posts', description: 'Listet produzierte Beiträge (in Arbeit, fertig, freigegeben, veröffentlicht).', strict: true,
    input_schema: obj({ status: { type: 'string', enum: ['all', 'in_making', 'ready', 'revising', 'approved', 'published', 'discarded'] } }) },
  { name: 'get_post', description: 'Details zu einem Beitrag: Hook, Caption, Schnittplan, Musik, Termin, Feedback.', strict: true, input_schema: obj({ id: str('Beitrags-ID') }) },
  { name: 'get_insights', description: 'Performance-Daten der letzten Instagram-Beiträge, Durchschnittswerte, Follower-Verlauf und aktuelle Learnings.', strict: true, input_schema: obj({}) },
  { name: 'create_idea', description: 'Legt eine neue Content-Idee im Radar an (Status "vorgeschlagen"). Nur mit vorhandenen Story-IDs.', strict: true,
    input_schema: obj({ storyIds: { type: 'array', items: { type: 'string' } }, title: str('Titel'), idea: str('Idee'), hook: str('Hook'), format: { type: 'string', enum: ['reel', 'carousel'] }, recommendedDate: str('YYYY-MM-DD') }) },
  { name: 'add_little_idea', description: 'Speichert einen spontanen Gedanken in "Little Ideas".', strict: true, input_schema: obj({ text: str('Notiz') }) },
  { name: 'remember_preference', description: 'Speichert eine dauerhafte Vorliebe oder Regel, die Lisa ausdrücklich äußert, als Learning für alle künftigen Entscheidungen.', strict: true,
    input_schema: obj({ text: str('die Regel, konkret formuliert') }) },
  { name: 'request_revision', description: 'Schickt einen fertigen Beitrag mit Lisas Änderungswunsch zurück in die Produktion.', strict: true,
    input_schema: obj({ postId: str('Beitrags-ID'), comment: str('Änderungswunsch') }) },
];

function snippet(m) {
  return { id: m.id, kind: m.kind, takenAt: m.takenAt?.slice(0, 10), description: m.analysis?.description, tags: m.analysis?.tags, story: db.get('stories', m.storyId || '')?.title || null, restricted: m.restricted ? m.restrictedReason : null, used: m.usedInPosts?.length || 0 };
}

const handlers = {
  search_media({ query, limit }) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const scored = db.find('media', (m) => m.analysis).map((m) => {
      const story = db.get('stories', m.storyId || '');
      const hay = [m.analysis.description, ...(m.analysis.tags || []), m.analysis.scene, m.analysis.placeGuess, m.analysis.themeGuess, story?.title, story?.place].join(' ').toLowerCase();
      return { m, score: terms.reduce((s, t) => s + (hay.includes(t) ? 1 : 0), 0) };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, Math.min(30, limit || 10));
    return scored.map((x) => snippet(x.m));
  },
  list_stories() {
    return db.find('stories', (s) => s.title).sort((a, b) => (a.start < b.start ? 1 : -1)).slice(0, 60)
      .map((s) => ({ id: s.id, title: s.title, date: s.start.slice(0, 10), place: s.place, media: s.mediaIds.length, summary: s.summary }));
  },
  list_ideas({ status }) {
    return db.find('ideas', (i) => status === 'all' || i.status === status).slice(-40)
      .map((i) => ({ id: i.id, status: i.status, title: i.title, format: i.format, hook: i.hook, date: i.plannedDate || i.recommendedDate, reach: i.reachPotential }));
  },
  list_posts({ status }) {
    return db.find('posts', (p) => status === 'all' || p.status === status).slice(-30)
      .map((p) => ({ id: p.id, status: p.status, title: p.title, format: p.format, hook: p.hook, version: p.version, publishedAt: p.publishedAt }));
  },
  get_post({ id }) {
    const p = db.get('posts', id);
    if (!p) return { error: 'nicht gefunden' };
    const { history, assets, ...rest } = p;
    return rest;
  },
  get_insights() {
    return {
      averages: averages(),
      recent: db.all('metrics').sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)).slice(0, 15)
        .map((m) => ({ date: m.timestamp?.slice(0, 10), type: m.mediaType, reach: m.reach, views: m.views, likes: m.likes, saved: m.saved, shares: m.shares, caption: m.caption?.slice(0, 80) })),
      followers: (db.get('settings', 'followers')?.series || []).slice(-30),
      learnings: learningsBrief(),
    };
  },
  create_idea(input) {
    const valid = input.storyIds.filter((id) => db.get('stories', id));
    if (!valid.length) return { error: 'keine gültige Story-ID' };
    const i = db.put('ideas', { id: newId('i_'), ...input, storyIds: valid, status: 'suggested', source: 'assistant', rationale: 'Im Gespräch mit Lisa entstanden', reachPotential: 6 });
    return { ok: true, id: i.id };
  },
  add_little_idea({ text }) {
    const n = db.put('notes', { id: newId('n_'), text, source: 'assistant' });
    return { ok: true, id: n.id };
  },
  remember_preference({ text }) {
    db.put('learnings', { id: newId('l_'), text, source: 'lisa', weight: 5, active: true });
    logActivity('learning', `Neue Vorgabe von Lisa: ${text}`, {});
    return { ok: true };
  },
  request_revision({ postId, comment }) {
    const p = db.get('posts', postId);
    if (!p || !['ready', 'approved'].includes(p.status)) return { error: 'Beitrag nicht überarbeitbar' };
    db.patch('posts', postId, { status: 'revising', revisionRequest: comment, feedback: [...(p.feedback || []), { action: 'revise', comment, at: now() }] });
    recordFeedback({ postId, action: 'revise', comment });
    return { ok: true, note: 'Wird beim nächsten Produktionslauf überarbeitet.' };
  },
};

export function chatHistory() {
  return db.get('chat', 'main')?.messages || [];
}

export function clearChat() {
  db.put('chat', { id: 'main', messages: [] });
}

export async function chat(userText) {
  const history = chatHistory();
  const counts = {
    media: db.count('media'), analysed: db.count('media', (m) => m.status === 'analyzed'), stories: db.count('stories', (s) => s.title),
    ideas: db.count('ideas', (i) => ['suggested', 'planned'].includes(i.status)), ready: db.count('posts', (p) => p.status === 'ready'),
  };
  const system = [
    { type: 'text', text: `Du bist der Creative Assistant im Little Creative Studio – Lisas eigenes Social-Media-Team (Instagram: ${BRAND.handle}). Du hast über Werkzeuge Zugriff auf alle Studio-Daten: Medienarchiv, Stories, Ideen, Redaktionsplan, Beiträge, Insights, Learnings. Du antwortest auf Deutsch, duzt Lisa, bist konkret, kreativ und ehrlich. Nutze die Werkzeuge, statt zu raten. Erfinde keine Erlebnisse oder Zahlen. Veröffentlichungen passieren nie ohne Lisas ausdrückliche Freigabe in der App. Wenn Lisa eine dauerhafte Vorliebe äußert, speichere sie mit remember_preference.\n\n${brandBrief()}` },
    { type: 'text', text: `# Aktueller Stand\nHeute: ${now().slice(0, 10)} · ${JSON.stringify(counts)}\n# Learnings\n${learningsBrief()}` },
  ];
  const messages = [...history.slice(-24).map((m) => ({ role: m.role, content: m.text })), { role: 'user', content: userText }];

  let final = '';
  const toolLog = [];
  for (let i = 0; i < 8; i++) {
    const res = await aiChat({ system, messages, tools: TOOLS });
    if (res.stop_reason === 'refusal') { final = 'Dazu kann ich leider nichts beitragen.'; break; }
    messages.push({ role: 'assistant', content: res.content });
    const uses = res.content.filter((b) => b.type === 'tool_use');
    final = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim() || final;
    if (res.stop_reason !== 'tool_use' || !uses.length) break;
    const results = uses.map((u) => {
      let out;
      try {
        const h = handlers[u.name];
        out = h ? h(typeof u.input === 'string' ? JSON.parse(u.input) : u.input) : { error: 'unbekanntes Werkzeug' };
      } catch (e) { out = { error: e.message }; }
      toolLog.push(u.name);
      return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out).slice(0, 30000), ...(out?.error ? { is_error: true } : {}) };
    });
    messages.push({ role: 'user', content: results });
  }
  const updated = [...history, { role: 'user', text: userText, at: now() }, { role: 'assistant', text: final || '…', tools: toolLog, at: now() }].slice(-80);
  db.put('chat', { id: 'main', messages: updated });
  return { text: final, tools: toolLog };
}
