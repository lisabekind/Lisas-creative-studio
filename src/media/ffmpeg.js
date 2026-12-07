import { spawn } from 'node:child_process';

export function run(cmd, args, { timeoutMs = 20 * 60 * 1000 } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const t = setTimeout(() => { p.kill('SIGKILL'); reject(new Error(`${cmd} timeout`)); }, timeoutMs);
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; if (err.length > 200000) err = err.slice(-100000); });
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    p.on('close', (code) => {
      clearTimeout(t);
      if (code === 0) resolve({ out, err });
      else reject(new Error(`${cmd} exited ${code}: ${err.slice(-1500)}`));
    });
  });
}

export const ffmpeg = (args, opts) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], opts);

export async function probe(file) {
  const { out } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  const j = JSON.parse(out);
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  const a = (j.streams || []).find((s) => s.codec_type === 'audio');
  const tags = { ...(j.format?.tags || {}) };
  let rotation = 0;
  for (const sd of v?.side_data_list || []) if (sd.rotation !== undefined) rotation = Number(sd.rotation);
  if (v?.tags?.rotate) rotation = Number(v.tags.rotate);
  let width = v?.width || 0;
  let height = v?.height || 0;
  if (Math.abs(rotation) % 180 === 90) [width, height] = [height, width];
  return {
    duration: Number(j.format?.duration || v?.duration || 0),
    width, height, rotation,
    fps: v?.avg_frame_rate ? eval_fraction(v.avg_frame_rate) : 30,
    hasAudio: !!a,
    tags,
  };
}

function eval_fraction(s) {
  const [a, b] = String(s).split('/').map(Number);
  return b ? a / b : a || 30;
}

// Apple stores "+53.1234+008.1234+012.000/" style ISO6709 strings.
export function parseIso6709(s) {
  if (!s) return null;
  const m = String(s).match(/([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/);
  return m ? { lat: Number(m[1]), lon: Number(m[2]) } : null;
}
