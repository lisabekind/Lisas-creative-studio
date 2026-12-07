// Blob storage for media and rendered assets.
// "local" keeps files under DATA_DIR/blobs, "gcs" uses a Cloud Storage bucket.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { config } from './config.js';

let gcsBucket = null;
async function bucket() {
  if (!gcsBucket) {
    const { Storage } = await import('@google-cloud/storage');
    gcsBucket = new Storage().bucket(config.bucket);
  }
  return gcsBucket;
}

const localPath = (key) => {
  const p = path.join(config.dataDir, 'blobs', key);
  if (!p.startsWith(path.join(config.dataDir, 'blobs'))) throw new Error('invalid key');
  return p;
};

export const storage = {
  async put(key, data, contentType = 'application/octet-stream') {
    if (config.storage === 'gcs') {
      const file = (await bucket()).file(key);
      if (typeof data === 'string') await (await bucket()).upload(data, { destination: key, contentType, resumable: false });
      else await file.save(data, { contentType, resumable: false });
      return key;
    }
    const p = localPath(key);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    if (typeof data === 'string') await fsp.copyFile(data, p);
    else await fsp.writeFile(p, data);
    return key;
  },

  async get(key) {
    if (config.storage === 'gcs') {
      const [buf] = await (await bucket()).file(key).download();
      return buf;
    }
    return fsp.readFile(localPath(key));
  },

  async toFile(key, dest) {
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    if (config.storage === 'gcs') {
      await (await bucket()).file(key).download({ destination: dest });
      return dest;
    }
    await fsp.copyFile(localPath(key), dest);
    return dest;
  },

  async stat(key) {
    if (config.storage === 'gcs') {
      const [meta] = await (await bucket()).file(key).getMetadata();
      return { size: Number(meta.size), contentType: meta.contentType };
    }
    const s = await fsp.stat(localPath(key));
    return { size: s.size, contentType: null };
  },

  async stream(key, range) {
    if (config.storage === 'gcs') return (await bucket()).file(key).createReadStream(range || {});
    return fs.createReadStream(localPath(key), range || {});
  },

  async del(key) {
    try {
      if (config.storage === 'gcs') await (await bucket()).file(key).delete();
      else await fsp.unlink(localPath(key));
    } catch { /* already gone */ }
  },

  async writeStreamFrom(key, readable, contentType) {
    if (config.storage === 'gcs') {
      const ws = (await bucket()).file(key).createWriteStream({ contentType, resumable: false });
      await pipeline(readable, ws);
      return key;
    }
    const p = localPath(key);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    await pipeline(readable, fs.createWriteStream(p));
    return key;
  },

  // Small JSON documents (database collections) with optimistic concurrency on GCS.
  async readJson(key) {
    try {
      if (config.storage === 'gcs') {
        const file = (await bucket()).file(key);
        const [buf] = await file.download();
        const [meta] = await file.getMetadata();
        return { data: JSON.parse(buf.toString('utf8')), generation: meta.generation };
      }
      return { data: JSON.parse(await fsp.readFile(localPath(key), 'utf8')), generation: null };
    } catch (e) {
      if (e.code === 404 || e.code === 'ENOENT') return { data: null, generation: 0 };
      throw e;
    }
  },

  async writeJson(key, data, generation) {
    const body = JSON.stringify(data);
    if (config.storage === 'gcs') {
      const file = (await bucket()).file(key);
      const opts = { contentType: 'application/json', resumable: false };
      if (generation !== undefined && generation !== null) opts.preconditionOpts = { ifGenerationMatch: generation };
      await file.save(body, opts);
      const [meta] = await file.getMetadata();
      return meta.generation;
    }
    const p = localPath(key);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    await fsp.writeFile(p + '.tmp', body);
    await fsp.rename(p + '.tmp', p);
    return null;
  },
};
