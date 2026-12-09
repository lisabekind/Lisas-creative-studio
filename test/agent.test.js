// The zero-cost AI path: the pipeline leaves tasks, "Claude" answers them
// via the CLI, the next tick continues. Uses the CLI exactly like the routine.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { stub } from './ai-stub.js';

const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lcs-agent-'));
const work = await fs.mkdtemp(path.join(os.tmpdir(), 'lcs-answers-'));
after(async () => { await fs.rm(dataDir, { recursive: true, force: true }); await fs.rm(work, { recursive: true, force: true }); });
const cli = (...args) => execFileSync('node', ['src/cli.js', ...args, '--data', dataDir], { encoding: 'utf8', env: { ...process.env, AI_PROVIDER: 'agent' } });

async function answerAll() {
  const dir = path.join(dataDir, 'work/requests');
  const ids = await fs.readdir(dir).catch(() => []);
  for (const id of ids) {
    if (await fs.access(path.join(dataDir, 'work/responses', `${id}.json`)).then(() => true, () => false)) continue;
    const meta = JSON.parse(await fs.readFile(path.join(dir, id, 'meta.json'), 'utf8'));
    const schema = JSON.parse(await fs.readFile(path.join(dir, id, 'schema.json'), 'utf8'));
    const task = await fs.readFile(path.join(dir, id, 'task.md'), 'utf8');
    assert.match(task, /## Rolle \(System\)/);
    const content = [{ type: 'text', text: task }];
    for (let i = 0; i < meta.images; i++) content.push({ type: 'image' });
    const file = path.join(work, `${id}.json`);
    await fs.writeFile(file, JSON.stringify(await stub({ purpose: meta.purpose, content, schema })));
    cli('answer', id, file);
  }
  return ids.length;
}

test('tasks → answers → pipeline continues', { timeout: 300000 }, async () => {
  await fs.mkdir(path.join(dataDir, 'inbox'), { recursive: true });
  for (let i = 0; i < 4; i++) {
    const buf = await sharp({ create: { width: 1200, height: 900, channels: 3, background: ['#AD1F55', '#EC8A52', '#E9B796', '#2B2024'][i] } }).jpeg().toBuffer();
    await fs.writeFile(path.join(dataDir, 'inbox', `2025120610000${i}-p${i}.jpg`), buf);
  }
  let out = cli('tick', '--new-run');
  assert.match(out, /offene KI-Aufträge/);
  assert.match(out, /analyse/);

  // a wrong answer is rejected by the schema check
  const id = (await fs.readdir(path.join(dataDir, 'work/requests')))[0];
  await fs.writeFile(path.join(work, 'bad.json'), '{"items": "nope"}');
  assert.throws(() => cli('answer', id, path.join(work, 'bad.json')));

  let rounds = 0;
  while (rounds++ < 8) {
    const n = await answerAll();
    out = cli('tick');
    if (!n && /Keine offenen KI-Aufträge/.test(out)) break;
  }
  // pitches wait for Lisa – nothing produced yet
  let posts = JSON.parse(await fs.readFile(path.join(dataDir, 'db/posts.json'), 'utf8'));
  assert.equal(posts.length, 0, 'no production without approval');
  const ideas = JSON.parse(await fs.readFile(path.join(dataDir, 'db/ideas.json'), 'utf8')).filter((i) => i.status === 'suggested');
  assert.ok(ideas.length > 0, 'pitches waiting for Lisa');
  await fs.mkdir(path.join(dataDir, 'events'), { recursive: true });
  for (const [n, i] of ideas.entries()) await fs.writeFile(path.join(dataDir, 'events', `2026010${n}T000000Z-a.json`), JSON.stringify({ type: 'idea.approve', at: new Date().toISOString(), id: i.id, hook: i.hook }));
  rounds = 0;
  out = cli('tick');
  while (rounds++ < 8) {
    const n = await answerAll();
    out = cli('tick');
    if (!n && /Keine offenen KI-Aufträge/.test(out)) break;
  }
  posts = JSON.parse(await fs.readFile(path.join(dataDir, 'db/posts.json'), 'utf8'));
  assert.ok(posts.some((p) => p.status === 'ready'), `produced after ${rounds} rounds:\n${out}`);
  const media = JSON.parse(await fs.readFile(path.join(dataDir, 'db/media.json'), 'utf8'));
  assert.ok(media.every((m) => m.status === 'analyzed'));
});
