// Animated reel typography (Motion-Bausteine aus dem Design-Workbook), rendered
// frame by frame as transparent PNGs (SVG → sharp) and laid over the clip:
//
//  knockout – Stanz-Intro: the feeling word is cut out of a Papier (or snow)
//             surface, the video shows through the letters; label + connector sit
//             on the surface; at the end the camera zooms through one letter.
//  reveal   – Auflösung: connector in italics, then the highlight word on the
//             form, typed letter by letter.
//  counter  – Zähler: label, a number counting up to its final value (Apricot,
//             Funkel-Paar), then heart + „Lisa“.
//
// Everything stays in Lisa's CD: Fraunces/Manrope, CD colours only, no
// gradients/shadows/glitter, text top left on the 112 px line inside the safe zone.
import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { BRAND } from '../brand.js';
import { esc, svgDoc } from './typography.js';
import { W, H, L, TOP, MAX_W, measure, FONT, t, sparkle, highlightForm, heart, fitSize } from './reeltext.js';

const C = BRAND.colors;
const FPS = 30;
export const MOTION_STYLES = ['knockout', 'reveal', 'counter'];

const clamp01 = (p) => Math.max(0, Math.min(1, p));
const ease = (p) => { p = clamp01(p); return p * p * (3 - 2 * p); };
const back = (p) => { p = clamp01(p); const c = 1.7; return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2; };
const op = (svg, a) => (a >= 0.999 ? svg : a <= 0.001 ? '' : `<g opacity="${a.toFixed(3)}">${svg}</g>`);
const shift = (svg, dy) => (Math.abs(dy) < 0.05 ? svg : `<g transform="translate(0 ${dy.toFixed(1)})">${svg}</g>`);

/** Animated Funkel-Paar (pops in with a slight overshoot). */
function funkel(x, baseline, size, p) {
  const s = back(p);
  return op(sparkle(x + size * 0.2, baseline - size * 0.78, size * 0.225 * s, C.apricot), ease(p * 2))
    + op(sparkle(x + size * 0.47, baseline - size * 0.62, size * 0.1 * s, C.apricot), ease(p * 2 - 0.3));
}

function labelSvg(text, x, baseline, size, fill, chars = Infinity) {
  const s = String(text || '').toUpperCase();
  return t(s.slice(0, Math.max(0, Math.floor(chars))), x, baseline, size, FONT.label, fill, (0.14 * size).toFixed(1));
}

async function writeFrames(dir, name, seconds, frameSvg) {
  const out = path.join(dir, name);
  await fsp.mkdir(out, { recursive: true });
  const n = Math.max(1, Math.round(seconds * FPS));
  for (let f = 0; f < n; f++) {
    const svg = await frameSvg(f / FPS);
    await sharp(Buffer.from(svgDoc(W, H, svg))).png({ compressionLevel: 1 }).toFile(path.join(out, `${String(f).padStart(4, '0')}.png`));
  }
  return { pattern: path.join(out, '%04d.png'), frames: n };
}

// ---------- knockout ----------
async function knockout(T, D, dir, name, surface) {
  const label = T.label || '';
  // the feeling word may carry a hyphen to break into two lines ("Weih-nachten")
  const word = String(T.feeling || T.title || '').trim();
  const parts = word.includes('-') && !/\s/.test(word) ? [word.slice(0, word.indexOf('-') + 1), word.slice(word.indexOf('-') + 1)] : [word];
  const widest = parts.reduce((a, b) => (b.length > a.length ? b : a), '');
  let size = 120;
  while (size < 300 && (await measure(widest, FONT.feeling.pango, size + 4, -0.02 * (size + 4))) + (size + 4) * 0.5 < MAX_W) size += 4;
  const lh = Math.round(size * 0.95);
  const LS = 44, CS = 96;
  const yL = TOP + LS * 0.74;
  const y1 = TOP + LS + 40 + size * 0.8; // baseline line 1
  const yN = y1 + (parts.length - 1) * lh; // baseline of the last line
  const yC = yN + size * 0.2 + 140 * (CS / 96); // connector baseline, with clear air below the big word
  const lastW = await measure(parts.at(-1), FONT.feeling.pango, size, -0.02 * size);
  const firstW = await measure(parts[0], FONT.feeling.pango, size, -0.02 * size);
  // zoom target: inside the first line, a stem around 70 % of its width (e.g. the h of "Weih-")
  const zx = L + firstW * (parts.length > 1 ? 0.72 : 0.5), zy = y1 - size * 0.3;
  const letters = parts.map((ln, i) => t(ln, L, y1 + i * lh, size, FONT.feeling, '#000', (-0.02 * size).toFixed(1))).join('');
  const surf = surface ? `<image href="data:image/jpeg;base64,${surface.toString('base64')}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>` : `<rect width="${W}" height="${H}" fill="${C.paper}"/>`;
  const defs = `<defs><mask id="ko" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000"><rect x="-100000" y="-100000" width="200000" height="200000" fill="#fff"/>${letters.replace(/fill="#000"/g, 'fill="#000"')}</mask></defs>`;
  const Z0 = Math.max(1.2, D - 1.4), Z1 = Math.max(Z0 + 0.4, D - 0.75);
  return writeFrames(dir, name, D, async (tt) => {
    let s = 1 + 0.03 * Math.min(1, tt / Z0), a = 1;
    if (tt >= Z0) { const p = ease((tt - Z0) / (Z1 - Z0)); s = 1.03 * (1 + p * p * 38); a = 1 - ease((tt - Z0 - 0.35) / 0.3); }
    if (tt >= Z1) return '';
    const tf = `translate(${zx.toFixed(1)} ${zy.toFixed(1)}) scale(${s.toFixed(4)}) translate(${(-zx).toFixed(1)} ${(-zy).toFixed(1)})`;
    let svg = op(`${defs}<g transform="${tf}"><g mask="url(#ko)">${surf}</g></g>`, a);
    const la = tt < Z0 ? 1 : Math.max(0, 1 - (tt - Z0) * 5);
    svg += op(labelSvg(label, L, yL, LS, C.inkSoft || '#665158'), ease(tt / 0.25) * la);
    svg += op(funkel(L + lastW + size * 0.04, yN, size * 0.75, (tt - 0.45) / 0.4), la);
    const ca = ease((tt - 0.75) / 0.3) * la;
    if (T.connector) svg += op(shift(t(T.connector, L, yC, CS, FONT.connector, C.raspberry), 14 * (1 - ca)), ca);
    return svg;
  });
}

// ---------- reveal ----------
async function reveal(T, D, dir, name, accent) {
  const CS = 64, HS = 104;
  const yC = TOP + CS * 0.8;
  const pad = HS * 0.3;
  const word = String(T.highlight || T.title || '').trim();
  const wordW = (await measure(word, FONT.highlight.pango, HS)) + 2 * pad;
  const yH = yC + 36 + HS * 0.86;
  const fill = accent === 'apricot' ? C.apricot : C.raspberry, ink = accent === 'apricot' ? C.ink : C.paper;
  const chars = [...word];
  return writeFrames(dir, name, D, async (tt) => {
    const ca = ease(tt / 0.35);
    let svg = T.connector ? op(shift(t(T.connector, L, yC, CS, FONT.connector, C.peach), 16 * (1 - ca)), ca) : '';
    const fp = ease((tt - 0.4) / 0.4);
    if (fp > 0) {
      svg += `<defs><clipPath id="wipe"><rect x="${L - 10}" y="${yH - HS * 1.2}" width="${(wordW + 20) * fp}" height="${HS * 1.8}"/></clipPath></defs>`;
      svg += `<g clip-path="url(#wipe)">${highlightForm(L, yH - HS * 0.86, wordW, HS * 1.18, fill)}</g>`;
    }
    const n = Math.floor(clamp01((tt - 0.78) / Math.max(0.3, chars.length * 0.055)) * chars.length + (tt > 0.78 ? 1 : 0));
    if (n > 0) svg += t(chars.slice(0, n).join(''), L + pad, yH, HS, FONT.highlight, ink);
    return svg;
  });
}

// ---------- counter ----------
async function counter(T, D, dir, name) {
  const LS = 40, NS = 190;
  const final = String(T.number || '10/10.').trim();
  const m = final.match(/^(\D*)(\d+)(.*)$/);
  const target = m ? Number(m[2]) : 0;
  const yL = TOP + LS * 0.74, yN = yL + 30 + NS * 0.78;
  const label = String(T.label || '').toUpperCase();
  const finalW = await measure(final, FONT.feeling.pango, NS, -0.02 * NS);
  const t0 = 0.55, t1 = Math.min(D - 1.0, 1.55);
  return writeFrames(dir, name, D, async (tt) => {
    let svg = labelSvg(label, L, yL, LS, C.paper, (tt / 0.5) * label.length);
    if (tt < t0 - 0.05 || !m) return m ? svg : svg + t(final, L, yN, NS, FONT.feeling, C.apricot);
    const p = clamp01((tt - t0) / (t1 - t0));
    const v = Math.max(1, Math.round(1 + (target - 1) * ease(p)));
    const done = p >= 1;
    const text = done ? final : `${m[1]}${v}${m[3].replace(/\.$/, '')}`;
    if (done) {
      const pop = back((tt - t1) / 0.3);
      const sc = 0.92 + 0.08 * pop;
      svg += `<g transform="translate(${L} ${yN}) scale(${sc.toFixed(3)}) translate(${-L} ${-yN})">${t(text, L, yN, NS, FONT.feeling, C.apricot, (-0.02 * NS).toFixed(1))}</g>`;
      svg += funkel(L + finalW + NS * 0.02, yN, NS * 0.75, (tt - t1 - 0.05) / 0.4);
      const ha = ease((tt - t1 - 0.35) / 0.35);
      svg += op(shift(heart(L, yN + 52, 38, C.peach) + t('Lisa', L + 54, yN + 52 + 36, 48, FONT.connector, C.paper), 10 * (1 - ha)), ha);
    } else svg += t(text, L, yN, NS, { ...FONT.feeling, weight: 500 }, C.paper, (-0.02 * NS).toFixed(1));
    return svg;
  });
}

/**
 * Render the frames for one animated text. Returns { pattern, frames } for
 * ffmpeg (`-framerate 30 -i pattern`) or null when the style isn't animated.
 */
export async function motionFrames(text, { duration, dir, name, accent = 'raspberry', surface = null }) {
  if (!text || !MOTION_STYLES.includes(text.style)) return null;
  if (text.style === 'knockout') return knockout(text, duration, dir, name, surface);
  if (text.style === 'reveal') return reveal(text, duration, dir, name, accent);
  return counter(text, duration, dir, name);
}

export { esc };
