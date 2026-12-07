// Blob storage = files in the data repository (DATA_DIR). Keys are relative
// paths such as media/<id>/thumb.jpg or posts/<id>/v2/reel.mp4.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

export const blobPath = (key) => {
  const root = path.resolve(config.dataDir);
  const p = path.resolve(root, key);
  if (!p.startsWith(root + path.sep)) throw new Error('invalid key');
  return p;
};

export const storage = {
  async put(key, data) {
    const p = blobPath(key);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    if (typeof data === 'string') await fsp.copyFile(data, p);
    else await fsp.writeFile(p, data);
    return key;
  },
  get: (key) => fsp.readFile(blobPath(key)),
  async toFile(key, dest) {
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.copyFile(blobPath(key), dest);
    return dest;
  },
  async stat(key) { return { size: (await fsp.stat(blobPath(key))).size }; },
  async del(key) { await fsp.rm(blobPath(key), { force: true, recursive: true }); },
  async readJson(key) {
    try { return { data: JSON.parse(await fsp.readFile(blobPath(key), 'utf8')) }; }
    catch (e) { if (e.code === 'ENOENT') return { data: null }; throw e; }
  },
  async writeJson(key, data) {
    const p = blobPath(key);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    // one document per line: small, readable git diffs
    const body = `[\n${data.map((d) => JSON.stringify(d)).join(',\n')}\n]\n`;
    await fsp.writeFile(p + '.tmp', body);
    await fsp.rename(p + '.tmp', p);
  },
};
