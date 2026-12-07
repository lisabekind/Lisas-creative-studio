// Instagram API with Instagram Login (professional account: Creator/Business).
// Publishing happens ONLY for posts Lisa has explicitly approved and scheduled.
import { db, now, newId, logActivity } from './db.js';
import { encrypt, decrypt, publicAssetUrl } from './secrets.js';

const VERSION = process.env.IG_API_VERSION || 'v23.0';
const BASE = `https://graph.instagram.com/${VERSION}`;

function account() {
  const s = db.get('settings', 'instagram');
  if (!s?.tokenEnc) return null;
  return { ...s, token: decrypt(s.tokenEnc) };
}

async function ig(method, pathname, params = {}, token) {
  const url = new URL(pathname.startsWith('http') ? pathname : `${BASE}${pathname}`);
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, access_token: token })) {
    if (v === undefined || v === null) continue;
    if (method === 'GET') url.searchParams.set(k, String(v)); else body.set(k, String(v));
  }
  const res = await fetch(url, method === 'GET' ? {} : { method, body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const msg = json.error?.message || `HTTP ${res.status}`;
    throw Object.assign(new Error(`Instagram: ${msg}`), { status: res.status, ig: json.error });
  }
  return json;
}

export function instagramStatus() {
  const s = db.get('settings', 'instagram');
  return s?.tokenEnc ? { connected: true, username: s.username, userId: s.userId, followers: s.followers, tokenRefreshedAt: s.tokenRefreshedAt, lastSyncAt: s.lastSyncAt } : { connected: false };
}

/** Store a long-lived token (generated in the Meta app dashboard) after validating it. */
export async function connectInstagram(token) {
  const me = await ig('GET', '/me', { fields: 'user_id,username,followers_count,media_count' }, token);
  db.saveSetting('instagram', {
    tokenEnc: encrypt(token), userId: me.user_id || me.id, username: me.username,
    followers: me.followers_count, tokenRefreshedAt: now(), connectedAt: now(),
  });
  logActivity('instagram', `Instagram verbunden: @${me.username}`, {});
  return instagramStatus();
}

export function disconnectInstagram() {
  db.del('settings', 'instagram');
}

/** Long-lived tokens last 60 days; refresh weekly. */
export async function refreshTokenIfDue() {
  const a = account();
  if (!a) return false;
  if (Date.now() - new Date(a.tokenRefreshedAt).getTime() < 7 * 86400000) return false;
  const r = await ig('GET', 'https://graph.instagram.com/refresh_access_token', { grant_type: 'ig_refresh_token' }, a.token);
  db.saveSetting('instagram', { ...db.get('settings', 'instagram'), tokenEnc: encrypt(r.access_token), tokenRefreshedAt: now() });
  return true;
}

async function waitForContainer(id, token, timeoutMs = 5 * 60 * 1000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await ig('GET', `/${id}`, { fields: 'status_code,status' }, token);
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`Instagram-Verarbeitung: ${s.status || s.status_code}`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error('Instagram-Verarbeitung dauert zu lange – wird beim nächsten Lauf erneut versucht');
}

export async function publishPost(post) {
  const a = account();
  if (!a) throw new Error('Instagram ist nicht verbunden');
  if (post.status !== 'approved' || !post.approvedAt) throw new Error('Nur freigegebene Beiträge können veröffentlicht werden');
  const caption = post.caption;
  let creationId;
  if (post.format === 'reel') {
    const c = await ig('POST', `/${a.userId}/media`, {
      media_type: 'REELS', video_url: publicAssetUrl(post.assets.videoKey), cover_url: publicAssetUrl(post.assets.coverKey),
      caption, share_to_feed: true,
    }, a.token);
    await waitForContainer(c.id, a.token);
    creationId = c.id;
  } else {
    const children = [];
    for (const key of post.assets.slideKeys) {
      const c = await ig('POST', `/${a.userId}/media`, { image_url: publicAssetUrl(key), is_carousel_item: true }, a.token);
      children.push(c.id);
    }
    for (const id of children) await waitForContainer(id, a.token);
    const c = await ig('POST', `/${a.userId}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption }, a.token);
    await waitForContainer(c.id, a.token);
    creationId = c.id;
  }
  const res = await ig('POST', `/${a.userId}/media_publish`, { creation_id: creationId }, a.token);
  const info = await ig('GET', `/${res.id}`, { fields: 'permalink,timestamp' }, a.token).catch(() => ({}));
  return { igMediaId: res.id, permalink: info.permalink, publishedAt: info.timestamp || now() };
}

/** Pull recent media + insights; link them to studio posts; store as metrics. */
export async function syncInsights() {
  const a = account();
  if (!a) return 0;
  const me = await ig('GET', '/me', { fields: 'followers_count,media_count,username' }, a.token);
  const list = await ig('GET', `/${a.userId}/media`, { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count', limit: 30 }, a.token);
  let n = 0;
  for (const m of list.data || []) {
    const isReel = m.media_product_type === 'REELS';
    const metrics = isReel ? 'reach,views,likes,comments,saved,shares,total_interactions' : 'reach,views,likes,comments,saved,shares,total_interactions';
    let ins = {};
    try {
      const r = await ig('GET', `/${m.id}/insights`, { metric: metrics }, a.token);
      for (const d of r.data || []) ins[d.name] = d.values?.[0]?.value ?? d.total_value?.value ?? null;
    } catch (e) {
      ins = { error: e.message };
    }
    const post = db.find('posts', (p) => p.igMediaId === m.id)[0];
    const id = `ig_${m.id}`;
    const ageDays = (Date.now() - new Date(m.timestamp).getTime()) / 86400000;
    const prev = db.get('metrics', id);
    db.put('metrics', {
      ...(prev || {}), id, igMediaId: m.id, postId: post?.id || null, caption: m.caption?.slice(0, 300), mediaType: m.media_product_type || m.media_type,
      timestamp: m.timestamp, permalink: m.permalink, reach: ins.reach, views: ins.views, likes: ins.likes ?? m.like_count,
      comments: ins.comments ?? m.comments_count, saved: ins.saved, shares: ins.shares, interactions: ins.total_interactions,
      // after 7 days numbers are stable enough to learn from
      final: ageDays >= 7, learned: prev?.learned && prev?.final === true ? true : false, syncedAt: now(),
    });
    if (post && !post.metricsId) db.patch('posts', post.id, { metricsId: id });
    n++;
  }
  const followers = db.get('settings', 'followers') || { id: 'followers', series: [] };
  const today = now().slice(0, 10);
  followers.series = [...followers.series.filter((p) => p.date !== today), { date: today, count: me.followers_count }].slice(-365);
  db.put('settings', followers);
  db.saveSetting('instagram', { ...db.get('settings', 'instagram'), followers: me.followers_count, lastSyncAt: now() });
  return n;
}

/** Publish approved posts whose explicitly scheduled time has come. */
export async function publishDue() {
  const due = db.find('posts', (p) => p.status === 'approved' && p.scheduledAt && new Date(p.scheduledAt) <= new Date() && !p.igMediaId && (p.publishAttempts || 0) < 3);
  let n = 0;
  for (const p of due) {
    try {
      const r = await publishPost(p);
      db.patch('posts', p.id, { ...r, status: 'published' });
      for (const id of p.mediaIds || []) {
        const m = db.get('media', id);
        if (m) db.patch('media', id, { usedInPosts: [...new Set([...(m.usedInPosts || []), p.id])] });
      }
      logActivity('published', `Veröffentlicht: ${p.title}`, { postId: p.id });
      n++;
    } catch (e) {
      db.patch('posts', p.id, { publishAttempts: (p.publishAttempts || 0) + 1, publishError: e.message.slice(0, 300) });
      logActivity('error', `Veröffentlichung fehlgeschlagen: ${p.title} – ${e.message.slice(0, 140)}`, { postId: p.id });
    }
  }
  return n;
}

export { newId };
