// Creative Assistant – asynchronous: Lisa writes in the app, the next studio
// run (Claude Code) answers and can carry out a few studio actions.
import { aiJson, S } from './ai/claude.js';
import { brandBrief, BRAND } from './brand.js';
import { config } from './config.js';
import { db, newId, now, logActivity } from './db.js';
import { learningsBrief, averages, recordFeedback } from './pipeline/learn.js';
import { notify } from './push.js';

const ACTION = S.obj({
  type: S.enum(['create_idea', 'add_little_idea', 'remember_preference', 'request_revision']),
  text: S.str('Notiz / Regel / Änderungswunsch / Idee (je nach Typ)'),
  postId: S.str('nur request_revision, sonst leer'),
  storyIds: S.arr(S.str(), 'nur create_idea: vorhandene Story-IDs'),
  title: S.str('nur create_idea'), hook: S.str('nur create_idea'),
  format: S.enum(['reel', 'carousel', '']), recommendedDate: S.str('nur create_idea: YYYY-MM-DD oder leer'),
});
const SCHEMA = S.obj({ reply: S.str('Antwort an Lisa, deutsch, du-Form'), actions: S.arr(ACTION, 'nur, wenn Lisa es wünscht oder es eindeutig hilft; sonst leer') });

export function chatHistory() { return db.get('chat', 'main')?.messages || []; }
export function clearChat() { db.put('chat', { id: 'main', messages: [] }); }

export function addUserMessage(text, id = newId('c_'), at = now()) {
  const msgs = chatHistory();
  if (msgs.some((m) => m.id === id)) return;
  db.put('chat', { id: 'main', messages: [...msgs, { id, role: 'user', text: String(text).slice(0, 4000), at }].slice(-80) });
}

function overview() {
  return {
    stories: db.find('stories', (s) => s.title).sort((a, b) => (a.start < b.start ? 1 : -1)).slice(0, 40)
      .map((s) => ({ id: s.id, title: s.title, date: s.start.slice(0, 10), place: s.place, media: s.mediaIds.length })),
    ideas: db.find('ideas', (i) => i.status !== 'discarded').slice(-30).map((i) => ({ id: i.id, status: i.status, title: i.title, format: i.format, date: i.plannedDate || i.recommendedDate })),
    posts: db.find('posts', (p) => p.status !== 'discarded').slice(-20).map((p) => ({ id: p.id, status: p.status, title: p.title, hook: p.hook })),
    insights: averages(),
  };
}

function apply(a) {
  if (a.type === 'add_little_idea' && a.text) db.put('notes', { id: newId('n_'), text: a.text, source: 'assistant' });
  if (a.type === 'remember_preference' && a.text) {
    db.put('learnings', { id: newId('l_'), text: a.text, source: 'lisa', weight: 5, active: true });
    logActivity('learning', `Neue Vorgabe von Lisa: ${a.text}`, {});
  }
  if (a.type === 'create_idea') {
    const storyIds = (a.storyIds || []).filter((id) => db.get('stories', id));
    if (storyIds.length) db.put('ideas', { id: newId('i_'), storyIds, title: a.title || a.text.slice(0, 60), idea: a.text, hook: a.hook, format: a.format || 'reel', recommendedDate: a.recommendedDate || null, status: 'suggested', source: 'assistant', rationale: 'Im Gespräch mit Lisa entstanden', reachPotential: 6 });
  }
  if (a.type === 'request_revision') {
    const p = db.get('posts', a.postId);
    if (p && ['ready', 'approved'].includes(p.status) && a.text) {
      db.patch('posts', p.id, { status: 'revising', revisionRequest: a.text, feedback: [...(p.feedback || []), { action: 'revise', comment: a.text, at: now() }] });
      recordFeedback({ postId: p.id, action: 'revise', comment: a.text });
    }
  }
}

/** Answer every user message that has no reply yet. */
export async function answerChats() {
  let answered = 0;
  for (;;) {
    const msgs = chatHistory();
    const idx = msgs.findIndex((m, i) => m.role === 'user' && !msgs.slice(i + 1).some((r) => r.role === 'assistant' && r.replyTo === m.id));
    if (idx < 0) break;
    const msg = msgs[idx];
    const out = await aiJson({
      purpose: 'assistant', key: `chat-${msg.id}`, schema: SCHEMA,
      system: `Du bist der Creative Assistant im Little Creative Studio – Lisas eigenes Social-Media-Team (Instagram: ${BRAND.handle}). Antworte auf Deutsch, duze Lisa, sei konkret, kreativ und ehrlich. Erfinde keine Erlebnisse oder Zahlen. Veröffentlicht wird nie ohne Lisas ausdrückliche Freigabe in der App. Für Recherche darfst du die Studio-Daten lesen: ${config.dataDir}/db/*.json (media, stories, ideas, posts, metrics, learnings, notes). Wenn Lisa eine dauerhafte Vorliebe äußert, lege eine Aktion remember_preference an.\n\n${brandBrief()}`,
      content: `# Stand ${now().slice(0, 10)}\n${JSON.stringify(overview())}\n\n# Learnings\n${learningsBrief()}\n\n# Gesprächsverlauf\n${msgs.slice(Math.max(0, idx - 16), idx).map((m) => `${m.role === 'user' ? 'Lisa' : 'Assistant'}: ${m.text}`).join('\n')}\n\n# Neue Nachricht von Lisa\n${msg.text}`,
    });
    for (const a of out.actions || []) { try { apply(a); } catch (e) { console.warn('[assistant]', e.message); } }
    const cur = chatHistory();
    cur.push({ id: newId('c_'), role: 'assistant', replyTo: msg.id, text: out.reply || '…', actions: (out.actions || []).map((a) => a.type), at: now() });
    db.put('chat', { id: 'main', messages: cur.slice(-80) });
    answered++;
  }
  if (answered) await notify({ title: 'Dein Team hat geantwortet', body: chatHistory().at(-1).text.slice(0, 120), url: './#/assistant' });
  return answered;
}
