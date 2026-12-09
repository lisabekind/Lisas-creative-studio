// Reel typography after Lisa's Design-Workbook (chapter 05 "Text pur – direkt im Bild"):
// no boxes, no bands, no stickers – text sits freely on the slightly darkened video,
// always top left on the 112 px line, inside the safe zone (top 250, bottom 340, right 160).
//
// Building blocks: Label (Manrope ExtraBold caps, +0.16 em) · Zahl (Fraunces Light, Apricot) ·
// Gefühls-Wort (Fraunces Semibold) with Funkel-Paar · Bindeglied (Fraunces Italic, Pfirsich) ·
// Highlight-Wort (Fraunces Italic 600 on a soft, −2° tilted form, Himbeere or Apricot) ·
// Titel (Manrope Bold) · Text (Manrope Medium) · Signatur (Herz + „Lisa“).
import sharp from 'sharp';
import { BRAND } from '../brand.js';
import { esc, svgDoc } from './typography.js';

const C = BRAND.colors;
export const W = 1080, H = 1920, L = 112, TOP = 290, MAX_W = W - L - 160;

const widthCache = new Map();
/** Real text width in px (Pango via sharp), plus letter spacing. */
export async function measure(text, font, size, letterSpacing = 0) {
  const s = String(text || '');
  if (!s.trim()) return 0;
  const key = `${font}|${size}|${s}`;
  if (!widthCache.has(key)) {
    try {
      const { info } = await sharp({ text: { text: esc(s), font: `${font} ${size}px`, dpi: 72, rgba: true } }).png().toBuffer({ resolveWithObject: true });
      widthCache.set(key, info.width);
    } catch {
      widthCache.set(key, s.length * size * 0.56);
    }
  }
  return widthCache.get(key) + letterSpacing * Math.max(0, s.length - 1);
}

export const FONT = {
  label: { pango: 'Manrope ExtraBold', family: 'Manrope', weight: 800, style: 'normal' },
  title: { pango: 'Manrope Bold', family: 'Manrope', weight: 700, style: 'normal' },
  text: { pango: 'Manrope Medium', family: 'Manrope', weight: 500, style: 'normal' },
  feeling: { pango: 'Fraunces SemiBold', family: 'Fraunces', weight: 600, style: 'normal' },
  number: { pango: 'Fraunces Light', family: 'Fraunces', weight: 300, style: 'normal' },
  connector: { pango: 'Fraunces Italic', family: 'Fraunces', weight: 500, style: 'italic' },
  highlight: { pango: 'Fraunces SemiBold Italic', family: 'Fraunces', weight: 600, style: 'italic' },
};

export const t = (str, x, y, size, f, fill, ls = 0) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${f.family}" font-weight="${f.weight}" font-style="${f.style}" font-size="${size}" fill="${fill}"${ls ? ` letter-spacing="${ls}"` : ''}>${esc(str)}</text>`;

/** Four-pointed sparkle (from the highlight covers). */
export function sparkle(cx, cy, r, fill) {
  const k = r * 0.16;
  return `<path d="M${cx},${cy - r} Q${cx + k},${cy - k} ${cx + r},${cy} Q${cx + k},${cy + k} ${cx},${cy + r} Q${cx - k},${cy + k} ${cx - r},${cy} Q${cx - k},${cy - k} ${cx},${cy - r}Z" fill="${fill}"/>`;
}
/** Funkel-Paar: big 0.45 em + small 0.2 em, top right of the word, Apricot. */
export const funkelPair = (x, baseline, size) => sparkle(x + size * 0.2, baseline - size * 0.78, size * 0.225, C.apricot) + sparkle(x + size * 0.47, baseline - size * 0.62, size * 0.1, C.apricot);

/** Highlight form: soft, slightly irregular rounded shape, tilted −2°, never a perfect pill. */
export function highlightForm(x, y, w, h, fill) {
  const r1 = h * 0.22, r2 = h * 0.34, r3 = h * 0.18, r4 = h * 0.3;
  const cx = x + w / 2, cy = y + h / 2;
  return `<path transform="rotate(-2 ${cx.toFixed(1)} ${cy.toFixed(1)})" fill="${fill}" d="M${x + r1},${y + h * 0.03} L${x + w - r2},${y} Q${x + w},${y} ${x + w},${y + r2} L${x + w - w * 0.004},${y + h - r3} Q${x + w},${y + h} ${x + w - r3},${y + h} L${x + r4},${y + h * 0.98} Q${x},${y + h} ${x},${y + h - r4} L${x + w * 0.003},${y + r1} Q${x},${y} ${x + r1},${y + h * 0.03}Z"/>`;
}

/**
 * Lay out a line of Manrope-Bold words in which one word (highlight) sits on the form.
 * Returns { svg, height }.
 */
async function titleWithHighlight({ title, highlight, x, baseline, size, accent, maxW = MAX_W, textFill = C.paper }) {
  const words = String(title || '').trim().split(/\s+/).filter(Boolean);
  const hl = String(highlight || '').trim();
  const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const hlIdx = hl ? words.findIndex((w) => norm(w) === norm(hl.split(/\s+/)[0])) : -1;
  const hlCount = hl ? hl.split(/\s+/).length : 0;
  const tokens = [];
  for (let i = 0; i < words.length; i++) {
    if (i === hlIdx) { tokens.push({ text: words.slice(i, i + hlCount).join(' '), hl: true }); i += hlCount - 1; } else tokens.push({ text: words[i], hl: false });
  }
  if (hl && hlIdx < 0) tokens.push({ text: hl, hl: true });
  const space = size * 0.27;
  const pad = size * 0.3;
  for (const tk of tokens) tk.w = tk.hl ? (await measure(tk.text, FONT.highlight.pango, size)) + 2 * pad : await measure(tk.text, FONT.title.pango, size, -0.025 * size);
  const lines = [[]];
  let cur = 0;
  for (const tk of tokens) {
    if (lines.at(-1).length && cur + space + tk.w > maxW) { lines.push([]); cur = 0; }
    cur += (lines.at(-1).length ? space : 0) + tk.w;
    lines.at(-1).push(tk);
  }
  const lh = size * 1.22;
  let svg = '';
  lines.forEach((line, li) => {
    let cx = x;
    const by = baseline + li * lh;
    for (const tk of line) {
      if (tk.hl) {
        const fill = accent === 'apricot' ? C.apricot : C.raspberry;
        const ink = accent === 'apricot' ? C.ink : C.paper;
        svg += highlightForm(cx, by - size * 0.86, tk.w, size * 1.18, fill);
        svg += t(tk.text, cx + pad, by, size, FONT.highlight, ink);
      } else svg += t(tk.text, cx, by, size, FONT.title, textFill, (-0.025 * size).toFixed(1));
      cx += tk.w + space;
    }
  });
  return { svg, height: lines.length * lh, lines: lines.length };
}

async function wrapText(text, font, size, maxW) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && (await measure(next, font, size)) > maxW) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

export async function fitSize(text, font, start, min, maxW, maxLines) {
  for (let s = start; s >= min; s -= 4) {
    const lines = await wrapText(text, font, s, maxW);
    const widest = Math.max(0, ...(await Promise.all(lines.map((l) => measure(l, font, s)))));
    if (lines.length <= maxLines && widest <= maxW) return { size: s, lines };
  }
  return { size: min, lines: await wrapText(text, font, min, maxW) };
}

export const heart = (x, y, s, fill) => `<path transform="translate(${x} ${y}) scale(${s / 24})" fill="${fill}" d="M12 21s-7.5-4.6-10-9.3C.4 8.4 2.2 4.5 6 4.5c2.2 0 3.6 1.3 4.4 2.6h3.2C14.4 5.8 15.8 4.5 18 4.5c3.8 0 5.6 3.9 4 7.2C19.5 16.4 12 21 12 21z"/>`;

/**
 * Overlay for one reel segment. `text` follows the REEL text schema:
 * { style: hook|step|label|end|none, label, number, feeling, connector, title, highlight, body }
 * Older plans with { content } are mapped onto `title`.
 */
export async function reelTextSvg(text, { accent = 'raspberry', top = TOP } = {}) {
  if (!text || text.style === 'none') return null;
  const T = { label: '', number: '', feeling: '', connector: '', title: '', highlight: '', body: '', ...text };
  if (!T.title && !T.feeling && T.content) {
    if (T.style === 'label') T.label = T.label || T.content; else T.title = T.content;
  }
  if (!T.label && !T.number && !T.feeling && !T.connector && !T.title && !T.highlight && !T.body) return null;
  let y = top; // y = top of the next element
  let body = '';
  const gap = (px) => { y += px; };

  if (T.number) {
    const s = T.style === 'hook' ? 120 : 104;
    body += t(T.number, L - s * 0.04, y + s * 0.74, s, FONT.number, C.apricot, (-0.025 * s).toFixed(1));
    y += s * 0.78; gap(16);
  }
  if (T.label) {
    const s = 40;
    body += t(T.label.toUpperCase(), L, y + s * 0.74, s, FONT.label, T.style === 'hook' ? C.paper : C.peach, (0.14 * s).toFixed(1));
    y += s * 0.74; gap(T.feeling ? 30 : 16);
  }
  if (T.feeling) {
    const { size, lines } = await fitSize(T.feeling, FONT.feeling.pango, 148, 84, MAX_W - 90, 2);
    lines.forEach((ln, i) => { body += t(ln, L - size * 0.03, y + size * 0.8 + i * size * 1.0, size, FONT.feeling, C.paper, (-0.025 * size).toFixed(1)); });
    const firstW = await measure(lines[0], FONT.feeling.pango, size, -0.025 * size);
    body += funkelPair(L + firstW + size * 0.08, y + size * 0.8, size);
    y += size * 0.8 + (lines.length - 1) * size; gap(size * 0.32);
    if (T.connector) {
      const s = Math.round(Math.max(56, size * 0.42));
      body += t(T.connector, L, y + s * 0.8, s, FONT.connector, C.peach);
      y += s * 0.8; gap(s * 0.55);
    }
    if (T.highlight || T.title) {
      const s = Math.round(Math.max(60, size * 0.52));
      const r = await titleWithHighlight({ title: T.highlight ? '' : T.title, highlight: T.highlight || '', x: L, baseline: y + s * 0.86, size: s, accent });
      body += r.svg; y += r.height;
    }
  } else {
    if (T.connector) {
      const s = 58;
      body += t(T.connector, L, y + s * 0.8, s, FONT.connector, C.peach);
      y += s * 0.8; gap(14);
    }
    if (T.title || T.highlight) {
      const s = T.style === 'hook' ? 84 : T.style === 'end' ? 72 : 66;
      const r = await titleWithHighlight({ title: T.title || T.highlight, highlight: T.style === 'end' ? '' : T.highlight, x: L, baseline: y + s * 0.86, size: s, accent });
      body += r.svg; y += r.height;
    }
  }
  if (T.body && T.style !== 'hook') {
    const s = 46; // Lisa: every line must be easy to read on the phone
    gap(18);
    const lines = await wrapText(T.body, FONT.text.pango, s, MAX_W - 80);
    lines.slice(0, 3).forEach((ln, i) => { body += t(ln, L, y + s * 0.8 + i * s * 1.25, s, FONT.text, C.paper); });
    y += s * 0.8 + (Math.min(3, lines.length) - 1) * s * 1.25;
  }
  if (T.style === 'end') {
    gap(30);
    const s = 42;
    body += heart(L, y + 2, 34, C.peach) + t('Lisa', L + 50, y + s * 0.78, s, FONT.connector, C.paper);
  }
  return svgDoc(W, H, body);
}

/**
 * Reel cover: text pure on the still – number, series label, title with highlight –
 * placed top left inside the centred 4:5 area (so it sits in the profile grid).
 */
export async function coverTextSvg({ number, label, title, highlight, accent = 'raspberry' }) {
  const top4x5 = (H - 1350) / 2; // 285
  return reelTextSvg({ style: 'hook', number, label, title, highlight }, { accent, top: top4x5 + 80 });
}

/** Uniform darkening (Workbook: 20–30 %, only as much as legibility needs). */
export const DARKEN = 0.22;
