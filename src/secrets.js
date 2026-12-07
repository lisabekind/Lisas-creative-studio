// Encryption for third-party tokens at rest + signed, expiring public links.
import crypto from 'node:crypto';
import { config } from './config.js';

function key() {
  if (!config.secretsKey || config.secretsKey.length < 64) throw new Error('SECRETS_KEY (64 hex chars) fehlt');
  return Buffer.from(config.secretsKey.slice(0, 64), 'hex');
}

export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.');
}

export function decrypt(payload) {
  const [iv, tag, enc] = String(payload).split('.').map((s) => Buffer.from(s, 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

const hmac = (s) => crypto.createHmac('sha256', config.sessionSecret || 'dev').update(s).digest('base64url');

/** Time-limited public URL for a stored asset (needed by Instagram to fetch media). */
export function publicAssetUrl(key, ttlSec = 6 * 3600) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  return `${config.publicUrl}/pub/${hmac(`${key}:${exp}`)}/${exp}/${key}`;
}

export function verifyPublic(sig, exp, key) {
  if (Number(exp) < Date.now() / 1000) return false;
  const expected = hmac(`${key}:${exp}`);
  return expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}

export { hmac };
