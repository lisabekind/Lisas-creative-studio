// Covers children's faces with a round emoji sticker (opaque disc + emoji),
// so nothing of the face can show through the emoji's transparent parts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'emoji');
export const EMOJI = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'emoji.json'), 'utf8'));
export const EMOJI_NAMES = Object.keys(EMOJI);

const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

async function sticker(d, emoji) {
  const file = path.join(DIR, `${EMOJI[emoji] ? emoji : 'stern'}.png`);
  const rim = Math.max(3, Math.round(d * 0.045));
  const disc = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}">
    <circle cx="${d / 2}" cy="${d / 2}" r="${d / 2 - 1}" fill="#FFFFFF"/>
    <circle cx="${d / 2}" cy="${d / 2}" r="${d / 2 - rim}" fill="#FBEFE6"/></svg>`);
  const e = Math.round(d * 0.78);
  const icon = await sharp(file).resize(e, e, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' }).png().toBuffer();
  return sharp(disc).composite([{ input: icon, gravity: 'center' }]).png().toBuffer();
}

// Soft elliptical blur over a face box (other people).
async function blurPatch(img, W, H, f) {
  const fw = clamp01(f.w) * W, fh = clamp01(f.h) * H;
  const cx = (clamp01(f.x) + clamp01(f.w) / 2) * W, cy = (clamp01(f.y) + clamp01(f.h) / 2) * H;
  const w = Math.round(Math.max(fw * 1.5, 24)), h = Math.round(Math.max(fh * 1.5, 24));
  const left = Math.max(0, Math.round(cx - w / 2)), top = Math.max(0, Math.round(cy - h / 2));
  const ew = Math.min(w, W - left), eh = Math.min(h, H - top);
  if (ew < 8 || eh < 8) return null;
  const sigma = Math.max(6, Math.min(ew, eh) / 7);
  const region = await img.clone().extract({ left, top, width: ew, height: eh }).blur(sigma).toBuffer();
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${ew}" height="${eh}"><defs><radialGradient id="g"><stop offset="78%" stop-color="#fff"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><ellipse cx="${ew / 2}" cy="${eh / 2}" rx="${ew / 2}" ry="${eh / 2}" fill="url(#g)"/></svg>`);
  const input = await sharp(region).ensureAlpha().composite([{ input: await sharp(mask).png().toBuffer(), blend: 'dest-in' }]).png().toBuffer();
  return { input, left, top };
}

/**
 * faces: [{ x, y, w, h, emoji }] relative 0–1 (top-left + size of the face box).
 * pad: how much larger than the face box the sticker is (1.6 = 60 % larger).
 */
export async function maskFaces(input, faces, { pad = 1.6, blur = [] } = {}) {
  const img = sharp(await sharp(input).rotate().toBuffer());
  const { width: W, height: H } = await img.metadata();
  const layers = [];
  // blur other people first, stickers go on top
  for (const b of blur) { const l = await blurPatch(img, W, H, b); if (l) layers.push(l); }
  for (const f of faces) {
    const fw = clamp01(f.w) * W, fh = clamp01(f.h) * H;
    const cx = (clamp01(f.x) + clamp01(f.w) / 2) * W;
    const cy = (clamp01(f.y) + clamp01(f.h) / 2) * H;
    const d = Math.round(Math.max(Math.max(fw, fh) * pad, Math.min(W, H) * 0.12));
    let left = Math.round(cx - d / 2), top = Math.round(cy - d / 2);
    let s = await sticker(d, f.emoji);
    // sharp needs overlays inside the canvas: crop the sticker where it overhangs the edge
    const cl = Math.max(0, -left), ct = Math.max(0, -top);
    const cw = Math.min(d - cl, W - Math.max(0, left)), ch = Math.min(d - ct, H - Math.max(0, top));
    if (cw <= 0 || ch <= 0) continue;
    if (cl || ct || cw < d || ch < d) s = await sharp(s).extract({ left: cl, top: ct, width: cw, height: ch }).toBuffer();
    layers.push({ input: s, left: Math.max(0, left), top: Math.max(0, top) });
  }
  return img.composite(layers).jpeg({ quality: 90 }).toBuffer();
}
