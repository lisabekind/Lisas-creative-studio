// Continuous learning: feedback + performance → compact, editable learnings
// that are injected into every strategic and creative prompt.
import { aiJson, S } from '../ai/claude.js';
import { brandBrief } from '../brand.js';
import { db, newId, now, logActivity } from '../db.js';

export function learningsBrief() {
  const items = db.find('learnings', (l) => l.active !== false)
    .sort((a, b) => (b.weight || 1) - (a.weight || 1)).slice(0, 30);
  if (!items.length) return 'Noch keine Learnings – arbeite nach den Markenrichtlinien.';
  return items.map((l) => `- [${l.source === 'performance' ? 'Performance' : l.source === 'lisa' ? 'Lisa' : 'Feedback'}] ${l.text}`).join('\n');
}

export function recordFeedback({ postId, action, comment, reason }) {
  return db.put('feedback', { id: newId('fb_'), postId, action, comment: comment || '', reason: reason || '', at: now(), processed: false });
}

const SCHEMA = S.obj({
  learnings: S.arr(S.obj({
    text: S.str('eine konkrete, umsetzbare Regel auf Deutsch'),
    source: S.enum(['feedback', 'performance']),
    weight: S.int('1–5 Wichtigkeit'),
    replacesId: S.str('ID eines bestehenden Learnings, das ersetzt wird, sonst leer'),
  })),
  retireIds: S.arr(S.str(), 'IDs veralteter oder widerlegter Learnings'),
});

/** Distil unprocessed feedback and fresh performance data into learnings. */
export async function updateLearnings() {
  const fb = db.find('feedback', (f) => !f.processed);
  const metrics = db.find('metrics', (m) => !m.learned && m.final);
  if (!fb.length && !metrics.length) return 0;

  const fbText = fb.map((f) => {
    const p = db.get('posts', f.postId) || (f.ideaId && db.get('ideas', f.ideaId));
    return `- ${f.action.toUpperCase()} „${p?.title || '?'}“ (${p?.format}) ${f.comment ? `Kommentar: „${f.comment}“` : ''} ${f.reason ? `Grund: ${f.reason}` : ''}\n  Hook war: „${p?.hook || ''}“`;
  }).join('\n');
  const perfText = metrics.map((m) => {
    const p = db.get('posts', m.postId);
    return `- „${p?.title || m.caption?.slice(0, 40)}“ (${m.mediaType}, ${m.timestamp?.slice(0, 10)}): Reichweite ${m.reach ?? '–'}, Views ${m.views ?? '–'}, Likes ${m.likes ?? '–'}, Saves ${m.saved ?? '–'}, Shares ${m.shares ?? '–'}, Kommentare ${m.comments ?? '–'}; Hook: „${p?.hook || ''}“`;
  }).join('\n');
  const avg = averages();
  const existing = db.find('learnings', (l) => l.active !== false).map((l) => `${l.id}: ${l.text}`).join('\n') || '(keine)';

  const res = await aiJson({
    purpose: 'learnings',
    key: `learnings-${new Date().toISOString().slice(0, 10)}-${fb.length}-${metrics.length}`,
    system: `Du bist Strategin in Lisas Creative Studio und pflegst die Learnings des Teams. Learnings sind kurze, konkrete Regeln, die künftige Content-Entscheidungen verbessern. Verallgemeinere vorsichtig: ein einzelnes Feedback kann eine Vorliebe sein, ein Muster über mehrere Beiträge ist belastbarer. Widersprüche lösen zugunsten von Lisas ausdrücklichem Feedback.\n\n${brandBrief()}`,
    content: `Bestehende Learnings:\n${existing}\n\nNeues Feedback von Lisa:\n${fbText || '(keins)'}\n\nNeue Performance-Daten:\n${perfText || '(keine)'}\n\nDurchschnitt der letzten Beiträge: ${JSON.stringify(avg)}\n\nLeite neue Learnings ab, ersetze überholte und nenne zu entfernende.`,
    schema: SCHEMA,
    effort: 'medium',
  });

  for (const l of res.learnings || []) {
    if (l.replacesId && db.get('learnings', l.replacesId)) db.patch('learnings', l.replacesId, { active: false, replacedAt: now() });
    db.put('learnings', { id: newId('l_'), text: l.text, source: l.source, weight: l.weight, active: true });
  }
  for (const id of res.retireIds || []) if (db.get('learnings', id)) db.patch('learnings', id, { active: false, retiredAt: now() });
  for (const f of fb) db.patch('feedback', f.id, { processed: true });
  for (const m of metrics) db.patch('metrics', m.id, { learned: true });
  if (res.learnings?.length) logActivity('learning', `${res.learnings.length} neue Learnings aus Feedback & Performance`, {});
  return res.learnings?.length || 0;
}

export function averages() {
  const ms = db.find('metrics', (m) => m.reach != null).slice(-30);
  if (!ms.length) return {};
  const avg = (k) => Math.round(ms.reduce((s, m) => s + (m[k] || 0), 0) / ms.length);
  return { posts: ms.length, reach: avg('reach'), views: avg('views'), likes: avg('likes'), saved: avg('saved'), shares: avg('shares') };
}
