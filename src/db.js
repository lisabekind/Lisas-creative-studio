// Tiny document store. Collections live in memory and are persisted as JSON
// files (local disk or Cloud Storage). Designed for a single Cloud Run
// instance (max-instances=1): no database server, no idle cost.
import crypto from 'node:crypto';
import { storage } from './storage.js';

export const COLLECTIONS = [
  'media', 'stories', 'ideas', 'posts', 'notes', 'learnings',
  'feedback', 'activity', 'chat', 'settings', 'usage', 'pushSubs', 'metrics',
];

const state = new Map(); // name -> { docs: Map, generation, dirty }
let loaded = false;
let flushing = Promise.resolve();

export const newId = (prefix = '') => prefix + crypto.randomBytes(8).toString('hex');
export const now = () => new Date().toISOString();

async function load() {
  if (loaded) return;
  await Promise.all(COLLECTIONS.map(async (name) => {
    const { data, generation } = await storage.readJson(`db/${name}.json`);
    const docs = new Map();
    for (const d of data || []) docs.set(d.id, d);
    state.set(name, { docs, generation, dirty: false });
  }));
  loaded = true;
}

function coll(name) {
  if (!loaded) throw new Error('db not initialised – call db.init()');
  const c = state.get(name);
  if (!c) throw new Error(`unknown collection ${name}`);
  return c;
}

const clone = (o) => (o === undefined ? undefined : structuredClone(o));

export const db = {
  init: load,

  get(name, id) { return clone(coll(name).docs.get(id)); },

  all(name) { return [...coll(name).docs.values()].map(clone); },

  find(name, pred) { return [...coll(name).docs.values()].filter(pred).map(clone); },

  count(name, pred = () => true) {
    let n = 0;
    for (const d of coll(name).docs.values()) if (pred(d)) n++;
    return n;
  },

  put(name, doc) {
    if (!doc.id) doc.id = newId();
    if (!doc.createdAt) doc.createdAt = now();
    doc.updatedAt = now();
    const c = coll(name);
    c.docs.set(doc.id, clone(doc));
    c.dirty = true;
    return clone(doc);
  },

  patch(name, id, changes) {
    const c = coll(name);
    const cur = c.docs.get(id);
    if (!cur) return null;
    const next = { ...cur, ...clone(changes), updatedAt: now() };
    c.docs.set(id, next);
    c.dirty = true;
    return clone(next);
  },

  del(name, id) {
    const c = coll(name);
    const ok = c.docs.delete(id);
    if (ok) c.dirty = true;
    return ok;
  },

  // Settings live as single documents keyed by id in the "settings" collection.
  setting(id, fallback = {}) { return this.get('settings', id) || { id, ...fallback }; },
  saveSetting(id, value) { return this.put('settings', { ...value, id }); },

  async flush() {
    // Serialise flushes so generations stay consistent.
    flushing = flushing.then(async () => {
      for (const [name, c] of state) {
        if (!c.dirty) continue;
        c.dirty = false;
        const docs = [...c.docs.values()];
        try {
          c.generation = await storage.writeJson(`db/${name}.json`, docs, c.generation);
        } catch (e) {
          if (e.code === 412) {
            // Another instance wrote meanwhile (e.g. during a deploy). Merge: theirs + ours, ours wins.
            console.warn(`[db] concurrent write on ${name}, merging`);
            const { data, generation } = await storage.readJson(`db/${name}.json`);
            for (const d of data || []) if (!c.docs.has(d.id)) c.docs.set(d.id, d);
            c.generation = await storage.writeJson(`db/${name}.json`, [...c.docs.values()], generation);
          } else {
            c.dirty = true;
            throw e;
          }
        }
      }
    }).catch((e) => console.error('[db] flush failed', e));
    return flushing;
  },
};

// Activity log shown in "In the making" and Today.
export function logActivity(kind, text, ref = {}) {
  db.put('activity', { id: newId('act_'), kind, text, ref, at: now() });
  const all = db.all('activity').sort((a, b) => (a.at < b.at ? 1 : -1));
  for (const old of all.slice(400)) db.del('activity', old.id);
}
