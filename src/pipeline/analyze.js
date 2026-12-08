// Multimodal analysis of imported media (batched to keep costs low).
import { aiJson, imageBlock, S } from '../ai/claude.js';
import { brandBrief } from '../brand.js';
import { config } from '../config.js';
import { db, now } from '../db.js';
import { storage } from '../storage.js';
import { EMOJI_NAMES } from '../media/mask.js';

const SYSTEM = () => `Du bist die Bildredaktion von „Lisas Creative Studio“ – des Social-Media-Teams der Creatorin Lisa (Instagram: lisa.be.kind).
Du analysierst Fotos und Videos aus Lisas Medienarchiv, damit das Team später entscheiden kann, was daraus für Instagram entstehen kann.

Arbeitsweise:
- Lisas Notizen sind verlässliche Informationen von ihr selbst (Ort, Namen, Anlass, was sie erlebt hat): nutze sie für Ort, Thema und Beschreibung. Datenschutz-Einschätzungen triffst du trotzdem nur nach dem Bild.
- Beschreibe nur, was sichtbar ist. Erfinde keine Geschichten, Gefühle oder Erlebnisse.
- Bei Videos bekommst du einen Kontaktbogen mit 6 Einzelbildern; die Zeitstempel stehen oben links in jedem Bild. Nenne starke Momente mit Zeitstempel.
- Bewerte Qualität (Schärfe, Licht, Komposition) und Content-Potenzial ehrlich auf einer Skala von 1–10.
- Gib für das Hochformat-Cropping (9:16 und 4:5) den visuellen Schwerpunkt als relative Koordinaten (0–1) an.

Datenschutz (sehr wichtig):
- Lisa hat einen Sohn, Levi. Markiere jedes Bild, auf dem ein Kind zu sehen ist (childVisible) und ob das Gesicht eines Kindes erkennbar ist (childIdentifiable). Im Zweifel: erkennbar = true.
- Fotos mit Levi (oder anderen Kindern) dürfen nur verwendet werden, wenn jedes Kindergesicht mit einem Emoji-Sticker abgedeckt wird. Gib dafür bei Fotos für JEDES Kindergesicht – auch teilweise, seitlich, unscharf, im Hintergrund, in Spiegelungen oder auf Bildern im Bild – einen Rahmen in childFaces an: x, y = linke obere Ecke, w, h = Breite und Höhe, relativ (0–1) zum Bild. Rahmen großzügig: ganzes Gesicht mit Stirn, Kinn und Ohren.
- Wähle pro Gesicht ein süßes, thematisch passendes Emoji aus der Liste: z. B. Pool/Schwimmbad → delfin, Meer/Strand → krabbe oder fisch, Schnee/Winter → schneemann, Advent/Weihnachten → tannenbaum oder lebkuchen, Wald → igel, Geburtstag → ballon, Essen → das passende Essen, Spielplatz → drachen, Zoo → das passende Tier.
- Bei Videos bleibt childFaces leer (Videos mit erkennbarem Kind bleiben gesperrt).
- Andere Personen werden weichgezeichnet: Gib bei Fotos in otherFaces einen Rahmen für jedes erkennbare Gesicht einer erwachsenen Person an, die NICHT Lisa ist (fremde Besucher, Passanten, Personal, Personen auf Polaroids/Fotos an der Wand). Lisa selbst (die Creatorin: Selfies, Spiegel-Selfies, die Frau mit Levi, oft im Mittelpunkt) nicht. Bei Videos bleibt otherFaces leer.
- Markiere private Inhalte (isPrivate): Dokumente, Bildschirme mit persönlichen Daten, Adressen, Kennzeichen im Fokus, Nacktheit, Krankheit, erkennbare fremde Personen im Mittelpunkt, Screenshots von Chats.

${brandBrief()}`;

const ITEM = S.obj({
  index: S.int('Index des Mediums im Stapel, beginnend bei 0'),
  description: S.str('2–3 sachliche Sätze auf Deutsch'),
  tags: S.arr(S.str(), '6–14 kurze deutsche Schlagwörter, kleingeschrieben'),
  scene: S.str('z. B. Weihnachtsmarkt, Werkstatt, Hotelzimmer, Altstadt'),
  setting: S.enum(['innen', 'außen', 'unklar']),
  placeGuess: S.str('vermuteter Ort, falls aus Bild/Koordinaten ableitbar, sonst leer'),
  mood: S.str('visuelle Stimmung in 2–4 Wörtern'),
  dominantColors: S.arr(S.str(), 'bis zu 4 Farben als Hex'),
  subjects: S.arr(S.str(), 'Hauptmotive'),
  themeGuess: S.str('zu welchem Thema/Projekt gehört das vermutlich (kurz)'),
  season: S.enum(['frühling', 'sommer', 'herbst', 'winter', 'advent', 'weihnachten', 'unklar']),
  quality: S.int('1–10 technische/ästhetische Qualität'),
  contentPotential: S.int('1–10 Eignung für Instagram'),
  isScreenshot: S.bool(),
  textInImage: S.str('sichtbarer Text, kurz, sonst leer'),
  focus: S.obj({ x: S.num(), y: S.num() }, 'visueller Schwerpunkt relativ 0–1'),
  people: S.obj({
    count: S.int(),
    childVisible: S.bool(),
    childIdentifiable: S.bool(),
    adultFaceVisible: S.bool(),
    otherFaces: S.arr(S.obj({ x: S.num(), y: S.num(), w: S.num(), h: S.num() }), 'erkennbare Gesichter anderer Erwachsener (nicht Lisa) auf Fotos, sonst leer'),
    childFaces: S.arr(S.obj({ x: S.num('links, 0–1'), y: S.num('oben, 0–1'), w: S.num('Breite, 0–1'), h: S.num('Höhe, 0–1'), emoji: S.enum(EMOJI_NAMES) }), 'jedes Kindergesicht auf Fotos, sonst leer'),
  }),
  privacy: S.obj({ isPrivate: S.bool(), reason: S.str('leer, wenn nicht privat') }),
  videoMoments: S.arr(S.obj({ t: S.num('Sekunde'), description: S.str(), strength: S.int('1–10') }), 'nur bei Videos, sonst leer'),
});

const SCHEMA = S.obj({ items: S.arr(ITEM) });

export async function analyzeBatch(batch) {
  const content = [];
  for (const [i, m] of batch.entries()) {
    const img = await storage.get(m.analysisKey);
    const meta = [
      `Medium ${i}: ${m.kind === 'video' ? `Video, ${m.duration?.toFixed(1)} s, Kontaktbogen` : 'Foto'}`,
      m.takenAt ? `aufgenommen ${m.takenAt.slice(0, 16).replace('T', ' ')}` : '',
      m.gps ? `GPS ${m.gps.lat.toFixed(4)}, ${m.gps.lon.toFixed(4)}` : '',
      m.lisaNote ? `Lisas Notiz dazu (verlässlich, von Lisa selbst): „${m.lisaNote.replace(/\s+/g, ' ').slice(0, 600)}“` : '',
    ].filter(Boolean).join(' · ');
    content.push({ type: 'text', text: meta });
    content.push(imageBlock(img));
  }
  content.push({ type: 'text', text: `Analysiere alle ${batch.length} Medien. Gib für jedes genau einen Eintrag mit passendem index zurück.` });

  const res = await aiJson({
    purpose: 'analyse', key: `analyse-${batch.map((m) => m.id).join('-')}`, system: SYSTEM(), content, schema: SCHEMA,
  });

  for (const item of res.items || []) {
    const m = batch[item.index];
    if (!m) continue;
    const { index, ...analysis } = item;
    const blocked = analysis.people.childIdentifiable || analysis.privacy.isPrivate || analysis.isScreenshot;
    const faces = (analysis.people.childFaces || []).filter((f) => f.w > 0 && f.h > 0);
    // Children's faces on photos get covered with an emoji sticker (checked again afterwards);
    // until that check passes, the photo stays locked.
    const maskable = analysis.people.childIdentifiable && m.kind === 'photo' && faces.length && !analysis.privacy.isPrivate && !analysis.isScreenshot;
    const blur = m.kind === 'photo' ? (analysis.people.otherFaces || []).filter((f) => f.w > 0 && f.h > 0) : [];
    db.patch('media', m.id, {
      status: 'analyzed', analyzedAt: now(), analysis,
      // Hard privacy gate: never used in productions unless Lisa explicitly releases it.
      restricted: blocked,
      restrictedReason: maskable ? 'Kind erkennbar – Gesicht wird mit Emoji abgedeckt'
        : analysis.people.childIdentifiable ? (m.kind === 'video' ? 'Kind erkennbar (Video)' : 'Kind erkennbar')
          : analysis.privacy.isPrivate ? (analysis.privacy.reason || 'privat')
            : analysis.isScreenshot ? 'Screenshot' : null,
      mask: maskable || blur.length ? { state: 'pending', faces: maskable ? faces : [], blur, attempt: 1 } : null,
      maskedKey: null, masked: false,
    });
  }
  // Anything the model skipped goes back to the queue once, then errors out.
  for (const m of batch) {
    const cur = db.get('media', m.id);
    if (cur.status !== 'analyzed') {
      const tries = (cur.analyzeTries || 0) + 1;
      db.patch('media', m.id, { analyzeTries: tries, status: tries >= 2 ? 'error' : 'ingested', error: tries >= 2 ? 'Analyse ohne Ergebnis' : null });
    }
  }
  return res.items?.length || 0;
}
