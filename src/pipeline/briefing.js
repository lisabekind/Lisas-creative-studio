// "Today": a personal daily briefing written by the studio.
import { aiJson, S, usageThisMonth } from '../ai/claude.js';
import { brandBrief } from '../brand.js';
import { config } from '../config.js';
import { db, now } from '../db.js';
import { upcomingEvents } from './seasons.js';

export async function writeBriefing() {
  const today = new Date().toLocaleDateString('sv', { timeZone: config.timezone });
  const ready = db.find('posts', (p) => p.status === 'ready');
  const planned = db.find('ideas', (i) => i.status === 'planned' && i.plannedDate >= today).sort((a, b) => (a.plannedDate < b.plannedDate ? -1 : 1)).slice(0, 5);
  const approvedUnposted = db.find('posts', (p) => p.status === 'approved' && !p.scheduledAt);
  const recent = db.all('activity').sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 15);
  const events = upcomingEvents(new Date(), 21);
  const newMedia = db.count('media', (m) => m.uploadedAt > new Date(Date.now() - 86400000).toISOString());

  const res = await aiJson({
    purpose: 'briefing',
    system: `Du schreibst als Little Creative Studio (Lisas Social-Media-Team) das tägliche Briefing für Lisa. Ton: warm, knapp, konkret, wie eine gute Kollegin. Keine Floskeln, keine Übertreibung. Du duzt Lisa.\n\n${brandBrief()}`,
    content: `Heute: ${today}
Neue Medien seit gestern: ${newMedia}
Warten auf Freigabe: ${ready.map((p) => `${p.title} (${p.format})`).join('; ') || 'nichts'}
Freigegeben, aber noch nicht eingeplant: ${approvedUnposted.map((p) => p.title).join('; ') || 'nichts'}
Als Nächstes geplant: ${planned.map((i) => `${i.plannedDate} ${i.title}`).join('; ') || 'nichts'}
Anstehende Anlässe: ${events.map((e) => `${e.date} ${e.name}`).join('; ')}
Aktivität des Teams: ${recent.map((a) => a.text).join(' | ')}
KI-Budget: ${usageThisMonth().costEur.toFixed(2)} € von ${usageThisMonth().limitEur} €

Schreibe das Briefing.`,
    schema: S.obj({
      headline: S.str('eine kurze, persönliche Überschrift (max. 8 Wörter)'),
      note: S.str('2–4 Sätze: was das Team gemacht hat und was heute zählt'),
      focus: S.arr(S.str(), '1–3 konkrete Empfehlungen für heute'),
      shootIdea: S.str('optional: ein Motiv, das Lisa heute nebenbei filmen/fotografieren könnte, weil es eine Lücke im Material schließt – sonst leer'),
    }),
    effort: 'low',
  });
  db.saveSetting('briefing', { ...res, date: today, writtenAt: now() });
  return res.headline;
}
