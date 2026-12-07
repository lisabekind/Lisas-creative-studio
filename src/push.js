// Web Push to the installed PWA on the iPhone (iOS 16.4+). VAPID keys are
// generated once and kept in the private data repo (settings "push").
import * as webpush from 'web-push';
import { config } from './config.js';
import { db, newId } from './db.js';

export function vapidKeys() {
  let s = db.get('settings', 'push');
  if (!s?.publicKey) s = db.saveSetting('push', webpush.generateVAPIDKeys());
  return s;
}

export function subscribe(sub, ua = '') {
  if (!sub?.endpoint || !sub?.keys) return null;
  const existing = db.find('pushSubs', (s) => s.endpoint === sub.endpoint)[0];
  if (existing) return existing;
  return db.put('pushSubs', { id: newId('ps_'), endpoint: sub.endpoint, keys: sub.keys, ua: String(ua).slice(0, 200) });
}

export async function notify({ title, body, url = './' }) {
  const prefs = db.setting('notifications', { enabled: true });
  if (prefs.enabled === false || !db.count('pushSubs')) return 0;
  const { publicKey, privateKey } = vapidKeys();
  webpush.setVapidDetails(config.vapidSubject, publicKey, privateKey);
  let sent = 0;
  for (const s of db.all('pushSubs')) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify({ title, body, url }), { TTL: 24 * 3600, timeout: 10000 });
      sent++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) db.del('pushSubs', s.id);
      else console.warn('[push]', e.statusCode || e.code, e.body || e.message);
    }
  }
  return sent;
}
