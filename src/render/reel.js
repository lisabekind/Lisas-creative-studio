// Server-side Reel rendering (1080×1920, 30 fps, H.264) with ffmpeg.
// Each segment is rendered separately (motion + animated typography),
// then joined with real transitions (xfade).
import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ffmpeg, probe } from '../media/ffmpeg.js';
import { renderSvg } from './typography.js';
import { reelTextSvg, coverTextSvg, DARKEN } from './reeltext.js';
import { motionFrames, MOTION_STYLES } from './motion.js';

const W = 1080, H = 1920, FPS = 30;
const X264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', String(FPS)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const clampSpeed = (v) => clamp(Number(v) || 1, 0.75, 1.25);

/** Cover-crop to w×h around a focus point, optionally closer (zoom > 1). */
export async function focusCrop(file, w, h, fx = 0.5, fy = 0.5, zoom = 1) {
  const img = sharp(file).rotate();
  const meta = await img.metadata();
  const swap = meta.orientation >= 5;
  const iw = swap ? meta.height : meta.width, ih = swap ? meta.width : meta.height;
  const scale = Math.max(w / iw, h / ih) * clamp(Number(zoom) || 1, 1, 1.8);
  const sw = Math.round(iw * scale), sh = Math.round(ih * scale);
  const left = Math.round(clamp(fx * sw - w / 2, 0, sw - w));
  const top = Math.round(clamp(fy * sh - h / 2, 0, sh - h));
  return sharp(file).rotate().resize(sw, sh).extract({ left, top, width: w, height: h }).toBuffer();
}

function zoompanExpr(motion, frames) {
  const z0 = 1.0, z1 = 1.12;
  const p = `(on/${Math.max(1, frames - 1)})`;
  // Smoothstep easing for a calmer, more cinematic feel
  const e = `(${p}*${p}*(3-2*${p}))`;
  switch (motion) {
    case 'pull-out': return { z: `${z1}-(${z1 - z0})*${e}`, x: 'iw/2-(iw/zoom/2)', y: 'ih/2-(ih/zoom/2)' };
    case 'pan-left': return { z: '1.12', x: `(iw-iw/zoom)*(1-${e})`, y: 'ih/2-(ih/zoom/2)' };
    case 'pan-right': return { z: '1.12', x: `(iw-iw/zoom)*${e}`, y: 'ih/2-(ih/zoom/2)' };
    case 'pan-up': return { z: '1.12', x: 'iw/2-(iw/zoom/2)', y: `(ih-ih/zoom)*(1-${e})` };
    case 'static': return { z: '1.03', x: 'iw/2-(iw/zoom/2)', y: 'ih/2-(ih/zoom/2)' };
    case 'push-in':
    default: return { z: `${z0}+(${z1 - z0})*${e}`, x: 'iw/2-(iw/zoom/2)', y: 'ih/2-(ih/zoom/2)' };
  }
}

async function renderSegment(seg, i, dir) {
  const out = path.join(dir, `seg${i}.mp4`);
  const D = seg.duration;
  const frames = Math.round(D * FPS);
  const fx = clamp(seg.focusX ?? 0.5, 0, 1).toFixed(3);
  const fy = clamp(seg.focusY ?? 0.45, 0, 1).toFixed(3);
  // zoom > 1 = closer crop around the focus point (photos have 2160 px masters, videos ~1080p)
  const zoom = clamp(Number(seg.zoom) || 1, 1, seg.kind === 'photo' ? 1.8 : 1.5);
  const cx = (ow) => `'max(0,min(iw-${ow},iw*${fx}-${ow}/2))'`, cy = (oh) => `'max(0,min(ih-${oh},ih*${fy}-${oh}/2))'`;
  const inputs = [];
  let base;
  if (seg.kind === 'photo') {
    inputs.push('-i', seg.file);
    const z = zoompanExpr(seg.motion, frames);
    // Cover-crop at 2× resolution (smooth sub-pixel motion), then zoompan down to 1080×1920.
    base = `[0:v]scale=${Math.round(W * 2 * zoom)}:${Math.round(H * 2 * zoom)}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2}:${cx(W * 2)}:${cy(H * 2)},setsar=1,`
      + `zoompan=z='${z.z}':x='${z.x}':y='${z.y}':d=${frames}:s=${W}x${H}:fps=${FPS},format=yuv420p[base]`;
  } else {
    const sp = clampSpeed(seg.speed);
    inputs.push('-ss', String(seg.start || 0), '-t', String((D * sp + 0.08).toFixed(3)), '-i', seg.file);
    const speed = sp !== 1 ? `,setpts=PTS/${sp}` : '';
    base = `[0:v]scale=${Math.round(W * zoom)}:${Math.round(H * zoom)}:force_original_aspect_ratio=increase,crop=${W}:${H}:${cx(W)}:${cy(H)},setsar=1${speed},fps=${FPS},trim=duration=${D},setpts=PTS-STARTPTS,format=yuv420p[base]`;
  }
  // calm, warm grade; darken only as much as the text needs (none under a knockout surface)
  const dark = seg.text?.style === 'knockout' ? 0 : seg.overlayPng || seg.overlaySeq ? DARKEN : 0.04;
  let filter = base.replace(/\[base\]$/, `,eq=contrast=1.05:saturation=1.08,colorbalance=rm=0.03:bm=-0.03,vignette=PI/5,drawbox=x=0:y=0:w=iw:h=ih:color=0x2B1B22@${dark}:t=fill[base]`);
  let last = '[base]';
  if (seg.overlaySeq) {
    inputs.push('-framerate', String(FPS), '-i', seg.overlaySeq.pattern);
    filter += `;[1:v]format=rgba[ov];${last}[ov]overlay=0:0:eof_action=pass:format=auto,format=yuv420p[v]`;
    last = '[v]';
  } else if (seg.overlayPng) {
    inputs.push('-loop', '1', '-t', String(D), '-i', seg.overlayPng);
    const tin = 0.12, din = 0.45;
    const fadeOut = seg.textOut !== false && D > 1.2 ? `,fade=out:st=${(D - 0.3).toFixed(2)}:d=0.25:alpha=1` : '';
    filter += `;[1:v]format=rgba,fade=in:st=${tin}:d=${din}:alpha=1${fadeOut}[ov];`
      + `${last}[ov]overlay=x=0:y='36*pow(max(0,1-(t-${tin})/${din}),2)':shortest=1:format=auto,format=yuv420p[v]`;
    last = '[v]';
  }
  // Subtle, consistent grade across all clips + uniform darkening (Workbook: 20–30 %, text sits freely on the video)
  filter += `;${last}null[out]`;
  await ffmpeg([...inputs, '-filter_complex', filter, '-map', '[out]', '-frames:v', String(frames), ...X264, '-an', out]);
  return out;
}

// Lisa: calm and premium – soft dissolves instead of wipes/slides (older plans map onto fade)
const XFADE = { cut: ['fade', 0.04], fade: ['fade', 0.5], fadewhite: ['fadewhite', 0.25], dissolve: ['fade', 0.5], slide: ['fade', 0.5], wipe: ['fade', 0.5], zoom: ['fade', 0.5] };

async function joinSegments(files, segments, out) {
  // timeline: where each segment starts in the joined video
  const starts = [0];
  let offset = 0;
  const trans = [];
  for (let i = 1; i < files.length; i++) {
    const [name, dur] = XFADE[segments[i].transition] || XFADE.fade;
    offset += (segments[i - 1].actualDuration || segments[i - 1].duration) - dur;
    starts.push(offset);
    trans.push([name, dur, offset]);
  }
  const total = offset + (segments.at(-1).actualDuration || segments.at(-1).duration);
  const inputs = files.flatMap((f) => ['-i', f]);
  let chain = '';
  let vout = '[0:v]';
  if (files.length > 1) {
    let prev = '[0:v]';
    trans.forEach(([name, dur, off], k) => {
      const i = k + 1;
      const label = i === files.length - 1 ? '[vout]' : `[x${i}]`;
      chain += `${prev}[${i}:v]xfade=transition=${name}:duration=${dur}:offset=${off.toFixed(3)}${label};`;
      prev = label;
    });
    vout = '[vout]';
  }
  // sound only where it carries the story (Lisa adds music in Instagram); everything else silent
  const sounds = segments.map((sg, i) => ({ sg, i })).filter(({ sg }) => sg.sound && sg.kind === 'video' && sg.hasAudio);
  let n = files.length;
  inputs.push('-f', 'lavfi', '-t', total.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo');
  const silence = n++;
  const mix = [`[${silence}:a]`];
  for (const { sg, i } of sounds) {
    const sp = clampSpeed(sg.speed), d = sg.actualDuration || sg.duration;
    inputs.push('-ss', String(sg.start || 0), '-t', String((d * sp + 0.1).toFixed(3)), '-i', sg.file);
    const delay = Math.round(starts[i] * 1000);
    chain += `[${n}:a]asetpts=PTS-STARTPTS,${sp !== 1 ? `atempo=${sp},` : ''}aresample=48000,aformat=channel_layouts=stereo,atrim=0:${d.toFixed(3)},afade=in:d=0.25,afade=out:st=${Math.max(0, d - 0.4).toFixed(3)}:d=0.4,volume=${Number(sg.volume) || 1.6},adelay=${delay}|${delay}[s${i}];`;
    mix.push(`[s${i}]`);
    n++;
  }
  chain += `${mix.join('')}amix=inputs=${mix.length}:normalize=0:duration=first,alimiter=limit=0.9[aout]`;
  const maps = files.length > 1 ? ['-map', vout] : ['-map', '0:v'];
  await ffmpeg([...inputs, '-filter_complex', chain, ...maps, '-map', '[aout]', ...X264, '-c:a', 'aac', '-b:a', '160k', '-t', total.toFixed(3), '-movflags', '+faststart', out]);
}

/**
 * @param {object} plan  normalised reel plan: { segments:[{file, kind, start, duration, motion, focusX, focusY, text, transition}], cover:{file, frameTime, kind, title, subtitle, kicker} }
 * @param {string} dir   working directory
 * @returns {{ video: string, cover: string, duration: number }}
 */
export async function renderReel(plan, dir) {
  const files = [];
  for (const [i, seg] of plan.segments.entries()) {
    const accent = i % 2 === 0 ? 'raspberry' : 'apricot'; // highlight colours alternate
    if (seg.text && MOTION_STYLES.includes(seg.text.style)) {
      seg.overlaySeq = await motionFrames(seg.text, { duration: seg.duration, dir, name: `mo${i}`, accent, surface: plan.surface || null });
    }
    if (seg.kind === 'video') seg.hasAudio = !!(await probe(seg.file)).hasAudio;
    const svg = seg.text && !seg.overlaySeq ? await reelTextSvg({ ...seg.text, label: seg.text.label || (i === 0 && seg.text.style === 'hook' ? plan.kicker || '' : '') }, { accent }) : null;
    if (svg) {
      seg.overlayPng = path.join(dir, `ov${i}.png`);
      await fsp.writeFile(seg.overlayPng, await renderSvg(svg));
    }
    const file = await renderSegment(seg, i, dir);
    seg.actualDuration = (await probe(file)).duration;
    files.push(file);
  }
  const video = path.join(dir, 'reel.mp4');
  await joinSegments(files, plan.segments, video);
  const info = await probe(video);

  // Cover
  const c = plan.cover;
  let coverBase = c.file;
  if (c.kind === 'video') {
    coverBase = path.join(dir, 'coverframe.jpg');
    await ffmpeg(['-ss', String(c.frameTime || 0), '-i', c.file, '-frames:v', '1', '-q:v', '2', coverBase]);
  }
  const fx = clamp(c.focusX ?? 0.5, 0, 1), fy = clamp(c.focusY ?? 0.45, 0, 1);
  const bg = await sharp(await focusCrop(coverBase, W, H, fx, fy, c.zoom)).modulate({ saturation: 1.04 }).toBuffer();
  const cover = path.join(dir, 'cover.jpg');
  const shade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#2B1B22" opacity="${DARKEN}"/></svg>`);
  const coverText = await coverTextSvg({ number: c.number || '', label: c.label || plan.kicker || '', title: c.title, highlight: c.highlight || '' });
  await sharp(bg).composite([{ input: shade }, ...(coverText ? [{ input: await renderSvg(coverText) }] : [])])
    .jpeg({ quality: 90, mozjpeg: true }).toFile(cover);
  return { video, cover, duration: info.duration };
}
