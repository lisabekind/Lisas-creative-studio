// Central configuration. The studio runs inside a scheduled Claude Code task
// (included in Claude Pro). All data lives in a private GitHub repository that
// is checked out at DATA_DIR. No paid services are used.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');

const env = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : process.env[k]);

export const config = {
  timezone: env('TZ_STUDIO', 'Europe/Berlin'),
  dataDir: path.resolve(env('DATA_DIR', path.join(ROOT, 'data'))),

  // "agent" = Claude Code works the task queue; "stub" only for automated tests
  aiProvider: env('AI_PROVIDER', 'agent'),

  // Per-run limits keep each scheduled run short and gentle on the Pro usage limits.
  runLimits: {
    analyzePerRun: Number(env('ANALYZE_PER_RUN', 36)),
    producePerRun: Number(env('PRODUCE_PER_RUN', 2)),
  },
  analyzeBatch: Number(env('ANALYZE_BATCH', 6)),
  postsPerWeek: Number(env('POSTS_PER_WEEK', 3)),

  // Optional: Instagram insights (read-only). Token from the Meta app dashboard.
  instagramToken: env('INSTAGRAM_TOKEN', ''),
  vapidSubject: env('VAPID_SUBJECT', 'mailto:studio@example.invalid'),
};
