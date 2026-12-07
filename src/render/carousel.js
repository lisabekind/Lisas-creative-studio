// Carousel rendering (1080×1350, 4:5) – editorial layouts in brand typography.
import path from 'node:path';
import sharp from 'sharp';
import { BRAND } from '../brand.js';
import { svgDoc, textBlock, fit, wrap, renderSvg, WIDTH, COLORS as C } from './typography.js';

const W = 1080, H = 1350, M = 80;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

async function photo(file, w, h, fx = 0.5, fy = 0.5) {
  const img = sharp(file).rotate();
  const meta = await img.metadata();
  const swap = meta.orientation >= 5;
  const iw = swap ? meta.height : meta.width, ih = swap ? meta.width : meta.height;
  const scale = Math.max(w / iw, h / ih);
  const sw = Math.round(iw * scale), sh = Math.round(ih * scale);
  const left = Math.round((sw - w) * clamp(fx, 0, 1));
  const top = Math.round((sh - h) * clamp(fy, 0, 1));
  return sharp(file).rotate().resize(sw, sh).extract({ left, top, width: w, height: h }).modulate({ saturation: 1.03 }).toBuffer();
}

const pageMark = (i, n, fill) => (n > 1 ? textBlock({ lines: [`${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`], x: W - M, y: 92, size: 24, family: 'Manrope', weight: 800, fill, anchor: 'end', letterSpacing: 3 }) : '');

async function slideImage(slide, i, n, files) {
  const f = slide.files || [];
  const comps = [];
  let body = '';
  let bg = C.linen;

  switch (slide.layout) {
    case 'cover': {
      comps.push({ input: await photo(f[0], W, H, slide.focusX, slide.focusY), left: 0, top: 0 });
      const { size, lines } = fit(slide.headline, { maxWidth: W - 2 * M, maxLines: 4, start: 110, min: 64 });
      const blockH = lines.length * size * 1.04;
      const y0 = H - 150 - blockH + size;
      body += `<rect y="${H - 820}" width="${W}" height="820" fill="url(#gBottom)"/>`;
      if (slide.kicker) body += textBlock({ lines: [slide.kicker.toUpperCase()], x: M, y: y0 - size - 4, size: 28, family: 'Manrope', weight: 800, fill: C.peach, letterSpacing: 6 });
      body += textBlock({ lines, x: M, y: y0, size, lineHeight: 1.04, fill: C.linen, shadow: true });
      body += textBlock({ lines: ['@' + BRAND.handle], x: M, y: H - 70, size: 24, family: 'Manrope', weight: 600, fill: C.peach, letterSpacing: 2 });
      if (n > 1) body += textBlock({ lines: ['→'], x: W - M, y: H - 66, size: 44, family: 'Manrope', weight: 600, fill: C.linen, anchor: 'end' });
      break;
    }
    case 'photo': {
      comps.push({ input: await photo(f[0], W, H, slide.focusX, slide.focusY), left: 0, top: 0 });
      if (slide.kicker || slide.headline) {
        const label = (slide.kicker || slide.headline).toUpperCase();
        const lines = wrap(label, 28, W - 2 * M - 60, WIDTH.manropeCaps, 2);
        const bw = Math.min(W - 2 * M, Math.max(...lines.map((l) => l.length)) * 28 * 0.74 + 60);
        const bh = lines.length * 36 + 36;
        body += `<rect x="${M}" y="${H - M - bh}" width="${bw}" height="${bh}" rx="20" fill="${C.linen}" opacity="0.95"/>`;
        body += textBlock({ lines, x: M + 30, y: H - M - bh + 18 + 27, size: 28, family: 'Manrope', weight: 800, fill: C.raspberry, lineHeight: 1.3, letterSpacing: 4 });
      }
      body += `<rect x="${W - M - 120}" y="56" width="140" height="52" rx="26" fill="${C.ink}" opacity="0.35"/>`;
      body += pageMark(i, n, C.linen);
      break;
    }
    case 'split': {
      const g = 12, ph = 960, pw = (W - g) / 2;
      comps.push({ input: await photo(f[0], pw, ph, slide.focusX, slide.focusY), left: 0, top: 0 });
      comps.push({ input: await photo(f[1] || f[0], pw, ph, 0.5, 0.5), left: pw + g, top: 0 });
      body += captionBand(slide, ph, i, n);
      break;
    }
    case 'grid': {
      const g = 12, cw = (W - g) / 2, ch = (960 - g) / 2;
      for (let k = 0; k < 4; k++) {
        comps.push({ input: await photo(f[k % f.length], Math.round(cw), Math.round(ch)), left: Math.round((k % 2) * (cw + g)), top: Math.round(Math.floor(k / 2) * (ch + g)) });
      }
      body += captionBand(slide, 960, i, n);
      break;
    }
    case 'photo-caption': {
      const ph = 980;
      comps.push({ input: await photo(f[0], W, ph, slide.focusX, slide.focusY), left: 0, top: 0 });
      body += captionBand(slide, ph, i, n);
      break;
    }
    case 'text':
    default: {
      bg = slide.tone === 'raspberry' ? C.raspberry : C.linen;
      const ink = slide.tone === 'raspberry' ? C.linen : C.ink;
      const accent = slide.tone === 'raspberry' ? C.peach : C.raspberry;
      let y = 300;
      if (slide.kicker) { body += textBlock({ lines: [slide.kicker.toUpperCase()], x: M, y, size: 28, family: 'Manrope', weight: 800, fill: accent, letterSpacing: 6 }); y += 90; }
      const { size, lines } = fit(slide.headline, { maxWidth: W - 2 * M, maxLines: 5, start: 88, min: 52 });
      body += textBlock({ lines, x: M, y: y + size * 0.4, size, lineHeight: 1.08, fill: ink });
      y += lines.length * size * 1.08 + 50;
      body += `<rect x="${M}" y="${y}" width="120" height="6" rx="3" fill="${C.apricot}"/>`;
      y += 90;
      if (slide.body) body += textBlock({ lines: wrap(slide.body, 36, W - 2 * M, WIDTH.manrope, 9), x: M, y, size: 36, family: 'Manrope', weight: 400, fill: ink, lineHeight: 1.45 });
      body += pageMark(i, n, accent);
      body += textBlock({ lines: ['@' + BRAND.handle], x: M, y: H - 70, size: 24, family: 'Manrope', weight: 600, fill: accent, letterSpacing: 2 });
    }
  }

  const base = sharp({ create: { width: W, height: H, channels: 3, background: bg } });
  const overlay = await renderSvg(svgDoc(W, H, body));
  const out = path.join(files.dir, `slide${String(i + 1).padStart(2, '0')}.jpg`);
  await base.composite([...comps, { input: overlay, left: 0, top: 0 }]).jpeg({ quality: 90, mozjpeg: true }).toFile(out);
  return out;
}

function captionBand(slide, top, i, n) {
  let body = '';
  let y = top + 92;
  if (slide.kicker) { body += textBlock({ lines: [slide.kicker.toUpperCase()], x: M, y, size: 24, family: 'Manrope', weight: 800, fill: C.raspberry, letterSpacing: 5 }); y += 58; }
  if (slide.headline) {
    const { size, lines } = fit(slide.headline, { maxWidth: W - 2 * M - 120, maxLines: 2, start: 52, min: 38 });
    body += textBlock({ lines, x: M, y, size, lineHeight: 1.1, fill: C.ink });
    y += lines.length * size * 1.1 + 6;
  }
  if (slide.body) body += textBlock({ lines: wrap(slide.body, 30, W - 2 * M - 120, WIDTH.manrope, 2), x: M, y: y + 18, size: 30, family: 'Manrope', weight: 400, fill: C.ink, lineHeight: 1.4 });
  if (n > 1) body += textBlock({ lines: [`${String(i + 1).padStart(2, '0')}/${String(n).padStart(2, '0')}`], x: W - M, y: top + 92, size: 24, family: 'Manrope', weight: 800, fill: C.raspberry, anchor: 'end', letterSpacing: 3 });
  return body;
}

/** @returns {Promise<string[]>} slide file paths */
export async function renderCarousel(plan, dir) {
  const out = [];
  for (const [i, s] of plan.slides.entries()) out.push(await slideImage(s, i, plan.slides.length, { dir }));
  return out;
}
