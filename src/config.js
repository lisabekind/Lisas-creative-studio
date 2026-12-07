// Central configuration. Everything comes from environment variables so the
// same container runs locally (filesystem) and on Google Cloud Run (GCS).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');

const env = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : process.env[k]);

export const config = {
  port: Number(env('PORT', 8080)),
  publicUrl: env('PUBLIC_URL', 'http://localhost:8080'),
  timezone: env('TZ_STUDIO', 'Europe/Berlin'),

  // Storage: "local" (./data) or "gcs" (bucket)
  storage: env('STORAGE', 'local'),
  dataDir: path.resolve(env('DATA_DIR', path.join(ROOT, 'data'))),
  bucket: env('GCS_BUCKET', ''),

  // Auth
  appPassword: env('APP_PASSWORD', ''),
  sessionSecret: env('SESSION_SECRET', ''),
  uploadToken: env('UPLOAD_TOKEN', ''),
  cronSecret: env('CRON_SECRET', ''),
  // 32-byte hex key used to encrypt third-party tokens (Instagram) at rest
  secretsKey: env('SECRETS_KEY', ''),

  // AI
  aiProvider: env('AI_PROVIDER', 'anthropic'), // "stub" only for automated tests
  modelStrategy: env('MODEL_STRATEGY', 'claude-opus-5-5'), // radar, planning, production, assistant
  modelAnalysis: env('MODEL_ANALYSIS', 'claude-opus-5-5'), // bulk visual tagging
  monthlyBudgetEur: Number(env('MONTHLY_BUDGET_EUR', 20)),
  usdPerEur: Number(env('USD_PER_EUR', 1.08)),

  // Web push (VAPID)
  vapidPublic: env('VAPID_PUBLIC_KEY', ''),
  vapidPrivate: env('VAPID_PRIVATE_KEY', ''),
  vapidSubject: env('VAPID_SUBJECT', 'mailto:studio@example.invalid'),

  // Pipeline tuning
  tickBudgetMs: Number(env('TICK_BUDGET_MS', 8 * 60 * 1000)),
  analyzeBatch: Number(env('ANALYZE_BATCH', 6)),
  maxReadyBacklog: Number(env('MAX_READY_BACKLOG', 4)), // produce until this many await review
  postsPerWeek: Number(env('POSTS_PER_WEEK', 3)),
};

export function assertProductionConfig() {
  const missing = [];
  if (!config.appPassword) missing.push('APP_PASSWORD');
  if (!config.sessionSecret) missing.push('SESSION_SECRET');
  if (!config.uploadToken) missing.push('UPLOAD_TOKEN');
  if (!config.cronSecret) missing.push('CRON_SECRET');
  if (config.storage === 'gcs' && !config.bucket) missing.push('GCS_BUCKET');
  if (missing.length) {
    console.warn(`[config] Missing settings: ${missing.join(', ')} – the app will refuse protected requests until they are set.`);
  }
}
