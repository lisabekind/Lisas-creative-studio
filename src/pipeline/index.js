// The autonomous studio loop, run by the scheduled Claude Code task.
// Every AI step either uses an existing answer or leaves a task for Claude
// (PendingAiError); all other steps keep going.
import { config } from '../config.js';
import { db, now, logActivity } from '../db.js';
import { ingestMedia } from '../media/ingest.js';
import { analyzeBatch } from './analyze.js';
import { clusterMedia, nameStories } from './stories.js';
import { shouldRunRadar, runRadar, planCalendar } from './radar.js';
import { produce, nextToProduce, applyHook, rewriteCaption } from './produce.js';
import { coverChildFaces, reanalyzeOldChildPhotos } from './faces.js';
import { updateLearnings } from './learn.js';
import { writeBriefing } from './briefing.js';
import { answerChats } from '../assistant.js';
import { syncInsights } from '../instagram.js';
import { pendingTasks } from '../ai/claude.js';
import { upcomingEvents } from './seasons.js';
import { brandProfile } from '../brand.js';
import { vapidKeys } from '../push.js';

const today = () => new Date().toLocaleDateString('sv', { timeZone: config.timezone });
const doneToday = (key) => db.setting('daily')[key] === today();
const markDone = (key) => db.saveSetting('daily', { ...db.setting('daily'), [key]: today() });

export async function tick({ only, newRun = false } = {}) {
  const report = { startedAt: now(), steps: {}, pending: 0 };
  const limits = { ...config.runLimits, ...db.setting('production').runLimits };
  // A scheduled run = first tick (newRun) + follow-up ticks after Claude answered tasks.
  const runState = db.setting('runState', { analyzed: 0, produced: 0 });
  if (newRun) Object.assign(runState, { startedAt: now(), analyzed: 0, produced: 0 });

  const step = async (name, fn) => {
    if (only && !only.includes(name)) return;
    try {
      report.steps[name] = await fn();
    } catch (e) {
      if (e.code === 'PENDING') report.steps[name] = 'wartet auf Claude';
      else { report.steps[name] = `Fehler: ${e.message}`; console.error(`[tick:${name}]`, e); }
    }
    await db.flush();
  };

  await step('ingest', async () => {
    let n = 0;
    for (const m of db.find('media', (x) => x.status === 'new')) { await ingestMedia(m); n++; }
    return n;
  });

  await step('reanalyze', async () => reanalyzeOldChildPhotos());

  await step('analyze', async () => {
    let done = 0, waiting = 0;
    const queue = db.find('media', (m) => m.status === 'ingested');
    const budget = Math.max(0, limits.analyzePerRun - runState.analyzed);
    for (let i = 0; i < Math.min(queue.length, budget); i += config.analyzeBatch) {
      const batch = queue.slice(i, Math.min(i + config.analyzeBatch, budget));
      try { done += await analyzeBatch(batch); } catch (e) { if (e.code === 'PENDING') waiting++; else throw e; }
    }
    runState.analyzed += done;
    if (done) logActivity('analyze', `${done} Medien analysiert und verschlagwortet`, {});
    return waiting ? `${done} fertig, ${waiting} Stapel warten auf Claude` : done;
  });

  await step('faces', async () => coverChildFaces());
  await step('cluster', async () => clusterMedia());
  await step('stories', async () => nameStories());
  await step('radar', async () => (shouldRunRadar() ? runRadar() : 'nicht nötig'));
  await step('calendar', async () => planCalendar());

  await step('hooks', async () => {
    const done = [];
    for (const p of db.find('posts', (x) => (x.hookPending || x.rerender) && ['ready', 'approved'].includes(x.status))) { await applyHook(p.id); done.push(p.title); }
    return done.length ? done : 'nichts fällig';
  });

  await step('captions', async () => {
    let done = 0, waiting = 0;
    for (const p of db.find('posts', (x) => x.recaptionPending && ['ready', 'approved'].includes(x.status))) {
      try { await rewriteCaption(p.id); done++; } catch (e) { if (e.code === 'PENDING') waiting++; else throw e; }
    }
    return waiting ? `${done} fertig, ${waiting} warten auf Claude` : done;
  });

  await step('produce', async () => {
    const done = [];
    while (runState.produced < limits.producePerRun) {
      const next = nextToProduce();
      if (!next) break;
      const p = await produce(next.ideaId, { postId: next.postId });
      runState.produced++;
      done.push(p.title);
    }
    return done.length ? done : 'nichts fällig';
  });

  await step('assistant', async () => answerChats());

  if (!doneToday('instagram')) await step('instagram', async () => { const n = await syncInsights(); markDone('instagram'); return n; });
  if (!doneToday('learn')) await step('learn', async () => { const n = await updateLearnings(); markDone('learn'); return n; });
  if (!doneToday('briefing')) await step('briefing', async () => { const r = await writeBriefing(); markDone('briefing'); return r; });

  // documents the app reads directly (it has no server to compute them)
  db.saveSetting('calendarEvents', { events: upcomingEvents(new Date(), 75), postsPerWeek: config.postsPerWeek });
  if (!db.get('settings', 'brand')) db.saveSetting('brand', brandProfile());
  vapidKeys();
  db.saveSetting('runState', runState);
  report.pending = (await pendingTasks()).length;
  report.finishedAt = now();
  db.saveSetting('lastTick', report);
  await db.flush();
  return report;
}
