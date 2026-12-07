// KI-Aufgaben ohne API-Kosten: Statt die (separat abgerechnete) Claude API
// aufzurufen, legt die Pipeline jede KI-Aufgabe als Auftrag ab
// (work/requests/<id>/task.md + Bilder + schema.json). Die geplante
// Claude-Code-Aufgabe (im Claude-Pro-Abo enthalten) bearbeitet diese
// Aufträge selbst, schreibt die Antwort und startet die Pipeline erneut.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { db, now } from '../db.js';
import { validate } from './validate.js';

export class PendingAiError extends Error {
  constructor(id) { super(`KI-Auftrag ${id} wartet auf Bearbeitung`); this.code = 'PENDING'; this.id = id; }
}

let stub = null; // test hook only
export const touched = new Set();
export function setAiStub(fn) { stub = fn; }

const workDir = () => path.join(config.dataDir, 'work');
export const requestsDir = () => path.join(workDir(), 'requests');
export const responsesDir = () => path.join(workDir(), 'responses');
import crypto from 'node:crypto';
const safeId = (key) => {
  const clean = key.replace(/[^a-zA-Z0-9_.-]+/g, '_');
  if (clean.length <= 80) return clean;
  return `${clean.slice(0, 40)}_${crypto.createHash('sha1').update(key).digest('hex').slice(0, 12)}`;
};
const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);

function record(purpose) {
  const id = monthKey();
  const u = db.get('usage', id) || { id, calls: 0, byPurpose: {} };
  u.calls += 1;
  u.byPurpose[purpose] = (u.byPurpose[purpose] || 0) + 1;
  u.lastCallAt = now();
  db.put('usage', u);
}

export function usageThisMonth() {
  return db.get('usage', monthKey()) || { id: monthKey(), calls: 0, byPurpose: {} };
}

export function imageBlock(buffer, mediaType = 'image/jpeg') {
  return { type: 'image', source: { type: 'base64', media_type: mediaType, data: buffer.toString('base64') } };
}

async function writeRequest(id, { purpose, system, content, schema }) {
  const dir = path.join(requestsDir(), id);
  if (fs.existsSync(path.join(dir, 'task.md'))) return;
  await fsp.mkdir(dir, { recursive: true });
  const parts = [];
  let n = 0;
  for (const block of typeof content === 'string' ? [{ type: 'text', text: content }] : content) {
    if (block.type === 'text') parts.push(block.text);
    else if (block.type === 'image') {
      n++;
      const file = `img-${String(n).padStart(2, '0')}.jpg`;
      await fsp.writeFile(path.join(dir, file), Buffer.from(block.source.data, 'base64'));
      parts.push(`[Bild ${n}: ${path.join('work/requests', id, file)}]`);
    }
  }
  const md = `# KI-Auftrag: ${purpose}

ID: ${id}

So bearbeitest du ihn: Lies die Rolle und den Auftrag. Sieh dir jedes genannte Bild mit dem Read-Werkzeug an.
Schreibe danach genau ein JSON-Objekt, das dem Schema in schema.json entspricht, in eine Datei und reiche es ein mit:
\`node <app>/src/cli.js answer ${id} <datei.json>\`

## Rolle (System)
${system}

## Auftrag
${parts.join('\n\n')}
`;
  await fsp.writeFile(path.join(dir, 'task.md'), md);
  await fsp.writeFile(path.join(dir, 'schema.json'), JSON.stringify(schema, null, 2));
  await fsp.writeFile(path.join(dir, 'meta.json'), JSON.stringify({ id, purpose, createdAt: now(), images: n }));
}

/**
 * Liefert die Antwort zu einem KI-Auftrag oder legt den Auftrag an und wirft PendingAiError.
 * @param {object} o
 * @param {string} o.key  stabiler, eindeutiger Schlüssel (z. B. "analyse:m_1,m_2")
 */
export async function aiJson({ purpose, key, system, content, schema }) {
  if (stub || config.aiProvider === 'stub') {
    if (!stub) throw new Error('AI_PROVIDER=stub ohne registrierten Stub');
    record(purpose);
    return stub({ purpose, system, content, schema });
  }
  if (!key) throw new Error(`aiJson(${purpose}) ohne key`);
  const id = safeId(key);
  touched.add(id);
  const resp = path.join(responsesDir(), `${id}.json`);
  if (fs.existsSync(resp)) {
    const data = JSON.parse(await fsp.readFile(resp, 'utf8'));
    await fsp.rm(resp, { force: true });
    await fsp.rm(path.join(requestsDir(), id), { recursive: true, force: true });
    record(purpose);
    return data;
  }
  await writeRequest(id, { purpose, system, content, schema });
  throw new PendingAiError(id);
}

/** Antwort einreichen (vom Routine-Agenten über die CLI genutzt). */
export async function submitAnswer(id, json) {
  const dir = path.join(requestsDir(), id);
  const schema = JSON.parse(await fsp.readFile(path.join(dir, 'schema.json'), 'utf8'));
  const errors = validate(json, schema);
  if (errors.length) return { ok: false, errors };
  await fsp.mkdir(responsesDir(), { recursive: true });
  await fsp.writeFile(path.join(responsesDir(), `${id}.json`), JSON.stringify(json));
  return { ok: true };
}

/** Remove requests that no step asked for in this run (stale keys).
 *  Answered requests are kept for 3 days in case their step was skipped. */
export async function pruneUntouched() {
  try {
    for (const id of await fsp.readdir(requestsDir())) {
      if (touched.has(id)) continue;
      const resp = path.join(responsesDir(), `${id}.json`);
      if (fs.existsSync(resp) && Date.now() - fs.statSync(resp).mtimeMs < 3 * 86400000) continue;
      await fsp.rm(path.join(requestsDir(), id), { recursive: true, force: true });
      await fsp.rm(path.join(responsesDir(), `${id}.json`), { force: true });
    }
  } catch { /* none */ }
}

export async function pendingTasks() {
  try {
    const ids = await fsp.readdir(requestsDir());
    const out = [];
    for (const id of ids.sort()) {
      if (fs.existsSync(path.join(responsesDir(), `${id}.json`))) continue;
      try {
        const meta = JSON.parse(await fsp.readFile(path.join(requestsDir(), id, 'meta.json'), 'utf8'));
        out.push({ ...meta, task: path.join(requestsDir(), id, 'task.md') });
      } catch { /* incomplete */ }
    }
    return out;
  } catch { return []; }
}

// Helper to build strict JSON schemas compactly.
export const S = {
  str: (description) => ({ type: 'string', ...(description ? { description } : {}) }),
  num: (description) => ({ type: 'number', ...(description ? { description } : {}) }),
  int: (description) => ({ type: 'integer', ...(description ? { description } : {}) }),
  bool: (description) => ({ type: 'boolean', ...(description ? { description } : {}) }),
  enum: (values, description) => ({ type: 'string', enum: values, ...(description ? { description } : {}) }),
  arr: (items, description) => ({ type: 'array', items, ...(description ? { description } : {}) }),
  obj: (properties, description) => ({
    type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
    ...(description ? { description } : {}),
  }),
};
