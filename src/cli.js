#!/usr/bin/env node
// Command line for the scheduled Claude Code task (see ROUTINE.md).
//
//   node src/cli.js setup                 fonts + system tools (ffmpeg, heif-convert)
//   node src/cli.js tick [--new-run]      apply app events, import inbox, run the studio loop
//   node src/cli.js tasks                 list open AI tasks for Claude
//   node src/cli.js answer <id> <file>    submit Claude's JSON answer for a task
//   node src/cli.js status                short overview
//   node src/cli.js vapid                 print the public push key for the app
//
// Global option: --data <dir> (default: $DATA_DIR, else the sibling folder
// ending in creative-studio-data, else ./data)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const bool = (name) => { const i = argv.indexOf(name); if (i < 0) return false; argv.splice(i, 1); return true; };
const dataArg = flag('--data');
if (dataArg) process.env.DATA_DIR = path.resolve(dataArg);
else if (!process.env.DATA_DIR) {
  // Scheduled run: the data repository is checked out next to the app (any letter case).
  const appDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const sib = fs.readdirSync(path.dirname(appDir)).find((d) => /creative-studio-data$/i.test(d) && fs.statSync(path.join(path.dirname(appDir), d)).isDirectory());
  if (sib) process.env.DATA_DIR = path.join(path.dirname(appDir), sib);
}
const newRun = bool('--new-run');
const [cmd, ...rest] = argv;

const { ROOT, config } = await import('./config.js');
const has = (bin) => { try { execFileSync('which', [bin], { stdio: 'ignore' }); return true; } catch { return false; } };

function installFonts() {
  const dest = path.join(os.homedir(), '.fonts');
  fs.mkdirSync(dest, { recursive: true });
  let copied = 0;
  for (const f of fs.readdirSync(path.join(ROOT, 'assets/fonts')).filter((x) => x.endsWith('.ttf'))) {
    if (!fs.existsSync(path.join(dest, f))) { fs.copyFileSync(path.join(ROOT, 'assets/fonts', f), path.join(dest, f)); copied++; }
  }
  if (copied && has('fc-cache')) execFileSync('fc-cache', ['-f', dest], { stdio: 'ignore' });
}

function setup() {
  installFonts();
  const missing = [['ffmpeg', 'ffmpeg'], ['ffprobe', 'ffmpeg'], ['heif-convert', 'libheif-examples']].filter(([b]) => !has(b)).map(([, p]) => p);
  if (missing.length) {
    const pkgs = [...new Set(missing)];
    console.log(`Installiere: ${pkgs.join(', ')}`);
    try {
      const sudo = process.getuid?.() === 0 ? [] : ['sudo'];
      const run = (args) => execFileSync(sudo[0] || args[0], sudo.length ? args : args.slice(1), { stdio: 'inherit', env: { ...process.env, DEBIAN_FRONTEND: 'noninteractive' } });
      run(['apt-get', 'update', '-qq']);
      run(['apt-get', 'install', '-y', '-qq', ...pkgs]);
    } catch (e) {
      console.warn(`Konnte ${pkgs.join(', ')} nicht installieren (${e.message}). Fotos funktionieren trotzdem; Videos/HEIC brauchen ffmpeg bzw. heif-convert.`);
    }
  }
  console.log(`ffmpeg: ${has('ffmpeg') ? 'ok' : 'fehlt'} · heif-convert: ${has('heif-convert') ? 'ok' : 'fehlt'} · Daten: ${config.dataDir}`);
}

async function init() {
  if (!fs.existsSync(config.dataDir)) throw new Error(`Datenordner fehlt: ${config.dataDir}`);
  installFonts();
  const { db } = await import('./db.js');
  await db.init();
  return db;
}

async function printTasks() {
  const { pendingTasks } = await import('./ai/claude.js');
  const tasks = await pendingTasks();
  if (!tasks.length) { console.log('Keine offenen KI-Aufträge.'); return tasks; }
  console.log(`${tasks.length} offene KI-Aufträge:`);
  for (const t of tasks) console.log(`- ${t.id}  [${t.purpose}${t.images ? `, ${t.images} Bilder` : ''}]  ${path.relative(process.cwd(), t.task)}`);
  return tasks;
}

switch (cmd) {
  case 'setup': setup(); break;

  case 'tick': {
    const db = await init();
    const { applyEvents, importInbox } = await import('./events.js');
    const { tick } = await import('./pipeline/index.js');
    const { pruneUntouched } = await import('./ai/claude.js');
    const ev = await applyEvents();
    const inbox = await importInbox();
    await db.flush();
    const report = await tick({ newRun });
    report.events = ev;
    report.inbox = inbox;
    await pruneUntouched();
    db.saveSetting('lastTick', report);
    await db.flush();
    console.log(JSON.stringify({ events: ev, inbox, steps: report.steps }, null, 2));
    await printTasks();
    break;
  }

  case 'tasks': await printTasks(); break;

  case 'answer': {
    const [id, file] = rest;
    if (!id || !file) { console.error('Aufruf: answer <id> <datei.json>'); process.exit(2); }
    await init();
    const { submitAnswer } = await import('./ai/claude.js');
    let json;
    try { json = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error(`Kein gültiges JSON: ${e.message}`); process.exit(1); }
    const r = await submitAnswer(id, json);
    if (!r.ok) { console.error(`Antwort passt nicht zum Schema:\n- ${r.errors.join('\n- ')}`); process.exit(1); }
    console.log(`Antwort für ${id} gespeichert.`);
    break;
  }

  case 'status': {
    const db = await init();
    const by = (c, k) => db.all(c).reduce((a, d) => ({ ...a, [d[k]]: (a[d[k]] || 0) + 1 }), {});
    console.log(JSON.stringify({ media: by('media', 'status'), ideas: by('ideas', 'status'), posts: by('posts', 'status'), lastTick: db.get('settings', 'lastTick')?.finishedAt }, null, 2));
    await printTasks();
    break;
  }

  case 'vapid': {
    const db = await init();
    const { vapidKeys } = await import('./push.js');
    console.log(vapidKeys().publicKey);
    await db.flush();
    break;
  }

  default:
    console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 11).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
}
