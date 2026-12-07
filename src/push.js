// Web Push notifications to the installed PWA on the iPhone (iOS 16.4+).
import * as webpush from 'web-push';
import { config } from './config.js';
import { db, newId } from './db.js';

let ready = false;
function init() {
  if (ready) return true;
  if (!config.vapidPublic || !config.vapidPrivate) return false;
  webpush.setVapidDetails(config.vapidSubject, config.vapidPublic, config.vapidPrivate);
  ready = true;
  return true;
}

export function subscribe(sub, ua = '') {
  const existing = db.find('pushSubs', (s) => s.endpoint === sub.endpoint)[0];
  if (existing) return existing;
  return db.put('pushSubs', { id: newId('ps_'), endpoint: sub.endpoint, keys: sub.keys, ua: ua.slice(0, 200) });
}

export async function notify({ title, body, url = '/' }) {
  if (!init()) return 0;
  const prefs = db.setting('notifications', { enabled: true });
  if (prefs.enabled === false) return 0;
  let sent = 0;
  for (const s of db.all('pushSubs')) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify({ title, body, url }), { TTL: 24 * 3600 });
      sent++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) db.del('pushSubs', s.id);
      else console.warn('[push]', e.statusCode, e.body);
    }
  }
  return sent;
}
