// The autonomous studio loop. Cloud Scheduler calls /api/cron/tick every 15 min;
// each tick does a bounded amount of work, so nothing depends on Lisa's devices.
import { config } from '../config.js';
import { db, now, logActivity } from '../db.js';
import { ingestMedia } from '../media/ingest.js';
import { analyzeBatch } from './analyze.js';
import { clusterMedia, nameStories } from './stories.js';
import { shouldRunRadar, runRadar, planCalendar } from './radar.js';
import { produce, nextToProduce } from './produce.js';
import { updateLearnings } from './learn.js';
import { writeBriefing } from './briefing.js';
import { syncInsights, refreshTokenIfDue, publishDue } from '../instagram.js';

let running = null;

const daily = (key) => {
  const s = db.setting('daily');
  const today = new Date().toLocaleDateString('sv', { timeZone: config.timezone });
  if (s[key] === today) return false;
  db.saveSetting('daily', { ...s, [key]: today });
  return true;
};

export function tick(opts = {}) {
  if (running) return running; // never run two loops at once
  running = runTick(opts).finally(() => { running = null; });
  return running;
}

export const isRunning = () => !!running;

async function runTick({ budgetMs = config.tickBudgetMs, only } = {}) {
  const t0 = Date.now();
  const left = () => budgetMs - (Date.now() - t0);
  const report = { startedAt: now(), steps: {} };
  let aiBlocked = false;

  const step = async (name, fn) => {
    if (only && !only.includes(name)) return;
    if (left() <= 0) { report.steps[name] = 'skipped: time'; return; }
    try {
      report.steps[name] = await fn();
    } catch (e) {
      report.steps[name] = `error: ${e.message}`;
      if (e.code === 'BUDGET') {
        aiBlocked = true;
        if (daily('budgetWarn')) logActivity('budget', e.message, {});
      } else console.error(`[tick:${name}]`, e);
    }
    await db.flush();
  };
  const ai = (name, fn) => step(name, async () => (aiBlocked ? 'skipped: budget' : fn()));

  await step('ingest', async () => {
    let n = 0;
    for (const m of db.find('media', (x) => x.status === 'new')) {
      if (left() < 60000) break;
      await ingestMedia(m);
      n++;
      if (n % 5 === 0) await db.flush();
    }
    return n;
  });

  await ai('analyze', async () => {
    let n = 0;
    while (left() > 90000) {
      const batch = db.find('media', (m) => m.status === 'ingested').slice(0, config.analyzeBatch);
      if (!batch.length) break;
      n += await analyzeBatch(batch);
      await db.flush();
    }
    if (n) logActivity('analyze', `${n} Medien analysiert und verschlagwortet`, {});
    return n;
  });

  await step('cluster', async () => clusterMedia());
  await ai('stories', async () => {
    let n = 0;
    while (db.count('stories', (s) => s.needsNaming) && left() > 60000) n += await nameStories();
    return n;
  });

  await ai('radar', async () => (shouldRunRadar() ? runRadar() : 'not needed'));
  await step('calendar', async () => planCalendar());

  await ai('produce', async () => {
    const done = [];
    // A render takes 1–4 minutes; only start one if there is time left.
    while (left() > 4 * 60000) {
      const next = nextToProduce();
      if (!next) break;
      const p = await produce(next.ideaId, { postId: next.postId });
      done.push(p.title);
    }
    return done.length ? done : 'nothing due';
  });

  await step('publish', async () => publishDue());

  if (daily('instagram')) {
    await step('instagram', async () => { await refreshTokenIfDue(); return syncInsights(); });
  }
  if (daily('learn')) await ai('learn', async () => updateLearnings());
  if (daily('briefing')) await ai('briefing', async () => writeBriefing());

  report.finishedAt = now();
  report.ms = Date.now() - t0;
  db.saveSetting('lastTick', report);
  await db.flush();
  return report;
}
