// Instagram insights (read-only, optional). Nothing is ever published
// automatically: Lisa posts herself after approving in the app.
// Token: long-lived Instagram user token, provided as INSTAGRAM_TOKEN in the
// scheduled task's cloud environment (never stored in a repository).
import { config } from './config.js';
import { db, now } from './db.js';

const VERSION = process.env.IG_API_VERSION || 'v23.0';
const BASE = `https://graph.instagram.com/${VERSION}`;

async function ig(pathname, params = {}) {
  const url = new URL(`${BASE}${pathname}`);
  for (const [k, v] of Object.entries({ ...params, access_token: config.instagramToken })) url.searchParams.set(k, String(v));
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`Instagram: ${json.error?.message || `HTTP ${res.status}`}`);
  return json;
}

export function instagramStatus() {
  const s = db.get('settings', 'instagram');
  return { connected: !!config.instagramToken || !!s?.username, username: s?.username || null, followers: s?.followers ?? null, lastSyncAt: s?.lastSyncAt || null, lastError: s?.lastError || null };
}

/** Pull recent media + insights, link them to studio posts, store as metrics. */
export async function syncInsights() {
  if (!config.instagramToken) return 'kein Instagram-Token';
  try {
    const me = await ig('/me', { fields: 'user_id,username,followers_count,media_count' });
    const list = await ig(`/${me.user_id || me.id}/media`, { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count', limit: 30 });
    let n = 0;
    for (const m of list.data || []) {
      let ins = {};
      try {
        const r = await ig(`/${m.id}/insights`, { metric: 'reach,views,likes,comments,saved,shares,total_interactions' });
        for (const d of r.data || []) ins[d.name] = d.values?.[0]?.value ?? d.total_value?.value ?? null;
      } catch (e) { ins = { error: e.message }; }
      // link to a studio post Lisa marked as posted (by permalink, or by caption start)
      const post = db.find('posts', (p) => p.igMediaId === m.id || (p.permalink && p.permalink === m.permalink)
        || (p.status === 'published' && !p.igMediaId && p.caption && m.caption && m.caption.slice(0, 60) === p.caption.slice(0, 60)))[0];
      const id = `ig_${m.id}`;
      const prev = db.get('metrics', id);
      db.put('metrics', {
        ...(prev || {}), id, igMediaId: m.id, postId: post?.id || null, caption: m.caption?.slice(0, 300), mediaType: m.media_product_type || m.media_type,
        timestamp: m.timestamp, permalink: m.permalink, reach: ins.reach, views: ins.views, likes: ins.likes ?? m.like_count,
        comments: ins.comments ?? m.comments_count, saved: ins.saved, shares: ins.shares, interactions: ins.total_interactions,
        final: (Date.now() - new Date(m.timestamp).getTime()) / 86400000 >= 7, learned: !!prev?.learned, syncedAt: now(),
      });
      if (post && !post.igMediaId) db.patch('posts', post.id, { igMediaId: m.id, metricsId: id, permalink: post.permalink || m.permalink });
      n++;
    }
    const followers = db.get('settings', 'followers') || { id: 'followers', series: [] };
    const day = now().slice(0, 10);
    followers.series = [...followers.series.filter((p) => p.date !== day), { date: day, count: me.followers_count }].slice(-365);
    db.put('settings', followers);
    db.saveSetting('instagram', { username: me.username, followers: me.followers_count, lastSyncAt: now(), lastError: null });
    return n;
  } catch (e) {
    db.saveSetting('instagram', { ...db.setting('instagram'), lastError: e.message.slice(0, 300) });
    throw e;
  }
}
