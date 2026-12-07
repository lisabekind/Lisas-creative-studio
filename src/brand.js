// Brand guidelines of lisa.be.kind. Used by every AI prompt and by the renderer.
// Lisa can extend the free-text parts in Settings; the values below are the base.
import { db } from './db.js';

export const BRAND = {
  handle: 'lisa.be.kind',
  studio: 'Little Creative Studio',
  colors: {
    linen: '#F1E8DD',     // Basis
    raspberry: '#AD1F55', // Signatur
    apricot: '#EC8A52',   // Akzent
    peach: '#E9B796',     // Ergänzung
    ink: '#2B2024',       // dunkler Text (warmes Fast-Schwarz, abgeleitet)
  },
  fonts: { headline: 'Fraunces', functional: 'Manrope' },
};

export const DEFAULT_BRAND_PROFILE = {
  id: 'brand',
  voice: [
    'Warm, persönlich, ruhig und ehrlich – wie eine kreative Freundin, nicht wie eine Marke.',
    'Deutsch als Hauptsprache, kurze klare Sätze, keine Floskeln, keine übertriebenen Emojis (höchstens 1–2 pro Caption).',
    'Editorial statt Marketing: zeigen statt behaupten.',
  ].join('\n'),
  pillars: [
    'DIY & 3D-Druck – Projekte, Prozesse, Ergebnisse',
    'Kleine Auszeiten & Orte – Reisen, Märkte, besondere Unterkünfte',
    'Saisonale Momente – Advent, Weihnachten, Jahreszeiten',
    'Kreativer Alltag – Ideen, Werkstatt, Einblicke',
  ],
  audience: 'Kreative, gestaltungsaffine Menschen (25–45), die Inspiration für DIY, schöne Orte und bewusst gestaltete Momente suchen – inklusive Nicht-Follower über Reels-Discovery.',
  rules: [
    'Keine erfundenen Erlebnisse, Gefühle oder persönlichen Aussagen. Nur, was das Material belegt oder Lisa selbst gesagt hat.',
    'Keine erzwungenen Community-Fragen ("Was meint ihr?" o. ä.).',
    'Keine erkennbaren Aufnahmen von Lisas Kind. Rückenansichten/Hände nur, wenn das Gesicht nicht erkennbar ist.',
    'Keine generischen KI-Bilder, keine Stock-Ästhetik, keine austauschbaren Templates.',
    'Hashtags sparsam (3–6), spezifisch statt generisch.',
  ].join('\n'),
  focusThemes: ['Schoko-Hotel', 'Weihnachtsmarkt Westerstede', 'Weihnachten in Salzburg', 'DIY- und 3D-Druck-Projekte'],
  extraNotes: '',
};

export function brandProfile() {
  return { ...DEFAULT_BRAND_PROFILE, ...db.get('settings', 'brand') };
}

export function brandBrief() {
  const b = brandProfile();
  return `# Marke: ${BRAND.handle} (${BRAND.studio})
## Stimme
${b.voice}
## Content-Säulen
${b.pillars.map((p) => `- ${p}`).join('\n')}
## Zielgruppe
${b.audience}
## Harte Regeln
${b.rules}
## Visuelle Identität
Headlines: Fraunces (Serif, editorial). Funktionale Typo: Manrope.
Farben: Leinen ${BRAND.colors.linen} (Basis), Himbeere ${BRAND.colors.raspberry} (Signatur), Apricot ${BRAND.colors.apricot} (Akzent), Pfirsich ${BRAND.colors.peach} (Ergänzung).
Wirkung: hochwertig, editorial, warm, kreativ, persönlich – nicht verspielt, nicht kitschig, nicht überladen.
## Aktuelle Fokus-Themen
${b.focusThemes.map((t) => `- ${t}`).join('\n')}
${b.extraNotes ? `## Zusätzliche Hinweise von Lisa\n${b.extraNotes}` : ''}`.trim();
}
