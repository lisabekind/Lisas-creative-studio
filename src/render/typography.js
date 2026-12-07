// Brand typography rendered as SVG (librsvg via sharp, fonts via fontconfig).
import sharp from 'sharp';
import { BRAND } from '../brand.js';

const C = BRAND.colors;
export const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Average glyph width factors (em) – good enough for line breaking.
const WIDTH = { fraunces: 0.53, frauncesItalic: 0.5, manrope: 0.56, manropeCaps: 0.72 };

export function wrap(text, fontSize, maxWidth, factor = WIDTH.fraunces, maxLines = 5) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const maxChars = Math.max(6, Math.floor(maxWidth / (fontSize * factor)));
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/[.,;:]?$/, '…');
    return kept;
  }
  return lines;
}

// Fit a headline into a box by shrinking the font size.
export function fit(text, { maxWidth, maxLines, start, min, factor = WIDTH.fraunces }) {
  for (let size = start; size >= min; size -= 4) {
    const words = String(text || '').split(/\s+/);
    const lines = wrap(text, size, maxWidth, factor, 99);
    const longest = Math.max(...words.map((w) => w.length));
    if (lines.length <= maxLines && longest * size * factor <= maxWidth) return { size, lines };
  }
  return { size: min, lines: wrap(text, min, maxWidth, factor, maxLines) };
}

export function textBlock({ lines, x, y, size, lineHeight = 1.08, family = 'Fraunces', weight = 600, style = 'normal', fill = C.linen, anchor = 'start', letterSpacing = 0, shadow = false }) {
  const tspans = lines.map((l, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : size * lineHeight}">${esc(l)}</tspan>`).join('');
  return `<text x="${x}" y="${y}" font-family="${family}" font-weight="${weight}" font-style="${style}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${letterSpacing}"${shadow ? ' filter="url(#sh)"' : ''}>${tspans}</text>`;
}

export const defs = `<defs>
  <filter id="sh" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="6" flood-color="#000" flood-opacity="0.35"/></filter>
  <linearGradient id="gTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.ink}" stop-opacity="0.62"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/></linearGradient>
  <linearGradient id="gBottom" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${C.ink}" stop-opacity="0.78"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/></linearGradient>
  <radialGradient id="gCenter" cx="0.5" cy="0.5" r="0.6"><stop offset="0" stop-color="${C.ink}" stop-opacity="0.45"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0.1"/></radialGradient>
</defs>`;

export const svgDoc = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${body}</svg>`;

export const renderSvg = (svg) => sharp(Buffer.from(svg)).png().toBuffer();

/**
 * Reel text overlay (1080×1920, transparent). Respects Instagram UI safe zones:
 * top 230px, bottom 440px, right 150px.
 */
export function reelOverlaySvg({ content, style = 'hook', position, kicker }) {
  const W = 1080, H = 1920, L = 84, maxW = W - L - 170;
  if (!content || style === 'none') return null;
  let body = '';
  if (style === 'hook') {
    const { size, lines } = fit(content, { maxWidth: maxW, maxLines: 4, start: 104, min: 64 });
    const pos = position || 'top';
    const blockH = lines.length * size * 1.06;
    const y0 = pos === 'bottom' ? H - 470 - blockH + size : pos === 'center' ? (H - blockH) / 2 + size * 0.8 : 330;
    body += pos === 'bottom' ? `<rect y="${H - 1000}" width="${W}" height="1000" fill="url(#gBottom)"/>` : pos === 'center' ? `<rect width="${W}" height="${H}" fill="url(#gCenter)"/>` : `<rect width="${W}" height="900" fill="url(#gTop)"/>`;
    if (kicker) body += textBlock({ lines: [kicker.toUpperCase()], x: L, y: y0 - size * 0.95, size: 28, family: 'Manrope', weight: 800, fill: C.peach, letterSpacing: 5 });
    body += textBlock({ lines, x: L, y: y0, size, lineHeight: 1.06, weight: 600, fill: C.linen, shadow: true });
    body += `<rect x="${L}" y="${y0 + blockH - size * 0.55}" width="96" height="7" rx="3.5" fill="${C.raspberry}"/>`;
  } else if (style === 'statement') {
    const { size, lines } = fit(content, { maxWidth: maxW, maxLines: 5, start: 80, min: 52, factor: WIDTH.frauncesItalic });
    const blockH = lines.length * size * 1.14;
    const y0 = position === 'top' ? 360 : position === 'bottom' ? H - 480 - blockH + size : (H - blockH) / 2 + size * 0.8;
    body += `<rect width="${W}" height="${H}" fill="url(#gCenter)"/>`;
    body += textBlock({ lines, x: L, y: y0, size, lineHeight: 1.14, weight: 400, style: 'italic', fill: C.linen, shadow: true });
  } else if (style === 'label') {
    const text = content.toUpperCase();
    const size = 30;
    const lines = wrap(text, size, maxW - 60, WIDTH.manropeCaps, 2);
    const w = Math.min(maxW, Math.max(...lines.map((l) => l.length)) * size * 0.74 + 64);
    const h = lines.length * size * 1.3 + 40;
    const y = position === 'top' ? 260 : H - 470 - h;
    body += `<rect x="${L}" y="${y}" width="${w}" height="${h}" rx="${h / 2 > 40 ? 22 : h / 2}" fill="${C.linen}" opacity="0.94"/>`;
    body += textBlock({ lines, x: L + 32, y: y + 20 + size * 0.95, size, lineHeight: 1.3, family: 'Manrope', weight: 800, fill: C.raspberry, letterSpacing: 4 });
  }
  return svgDoc(W, H, body);
}

/** Reel cover text (sits inside the 3:4 grid-safe centre area). */
export function coverSvg({ title, subtitle, kicker }) {
  const W = 1080, H = 1920, L = 96, maxW = W - 2 * L;
  const { size, lines } = fit(title, { maxWidth: maxW, maxLines: 4, start: 120, min: 72 });
  const blockH = lines.length * size * 1.04;
  const y0 = 1240 - blockH + size;
  let body = `<rect y="${H - 1250}" width="${W}" height="1250" fill="url(#gBottom)"/>`;
  if (kicker) body += textBlock({ lines: [kicker.toUpperCase()], x: L, y: y0 - size - 6, size: 30, family: 'Manrope', weight: 800, fill: C.peach, letterSpacing: 6 });
  body += textBlock({ lines, x: L, y: y0, size, lineHeight: 1.04, weight: 600, fill: C.linen, shadow: true });
  if (subtitle) body += textBlock({ lines: wrap(subtitle, 40, maxW, WIDTH.manrope, 2), x: L, y: y0 + blockH + 30, size: 40, family: 'Manrope', weight: 600, fill: C.linen, lineHeight: 1.3 });
  body += textBlock({ lines: ['@' + BRAND.handle], x: L, y: 1530, size: 28, family: 'Manrope', weight: 600, fill: C.peach, letterSpacing: 2 });
  return svgDoc(W, H, body);
}

export { C as COLORS, WIDTH };
