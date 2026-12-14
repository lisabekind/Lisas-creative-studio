// Brand guidelines of lisa.be.kind. Used by every AI prompt and by the renderer.
// Lisa can extend the free-text parts in Settings; the values below are the base.
import { db } from './db.js';

export const BRAND = {
  handle: 'lisa.be.kind',
  studio: 'Lisas Creative Studio',
  colors: {
    linen: '#F1E8DD',     // Basis
    raspberry: '#AD1F55', // Signatur
    apricot: '#EC8A52',   // Akzent
    peach: '#E9B796',     // Pfirsich – weicher Zwischenton
    raspberryDeep: '#7A1640', // Himbeere tief
    sand: '#E8DACB',      // zweiter Grundton
    paper: '#FBF7F2',     // Text auf dunklem Video und auf Himbeere
    ink: '#2B1B22',       // Tinte – Haupttext statt Schwarz
    inkSoft: '#665158',   // Tinte leise
  },
  fonts: { headline: 'Fraunces', functional: 'Manrope' },
};


// Lisa's Design-Workbook (Stand 8. Dezember 2026) – "Dieses Workbook enthält nur, was gilt."
export const WORKBOOK = `# Design-Workbook lisa.be.kind (verbindlich – was hier nicht steht, wird nicht verwendet)
Leitsatz: „Creating things – mit Gefühl.“ Jeder Post trägt ein Gefühl (Vorfreude · Stolz · Geborgenheit · Staunen · Mut · Erinnerung · Leichtigkeit). Erst das Gefühl, dann der Grund, zuzuschauen.
- Das Gefühl kommt zuerst – im Hook, auf dem Cover, in der ersten Caption-Zeile. Nicht „So baue ich eine Lampe“, sondern „Ein bisschen Kindheit, ein bisschen Weihnachten.“
- Jedes Projekt hat ein Warum (für wen, Anlass, Erinnerung). Das Warum zählt mehr als die Anleitung.
- Prüffrage: Fühlt man danach etwas – oder weiß man nur etwas? Wenn nur wissen: nachschärfen oder weglassen.

## Redaktionelle Haltung
- Ein kreativer Happy Space: Lisa erzählt Freunden von ihren kleinen Herzensprojekten – nicht als Verkäuferin, nicht als Expertin auf einer Bühne. Die Freude am Machen ist der Mittelpunkt.
- Vor Hook, Schnitt oder Caption genau EINEN primären Mehrwert benennen: Unterhaltung, Gefühl (Nostalgie, Vorfreude, Wärme, Wiedererkennen), Inspiration (konkrete neue Idee) oder praktischer Nutzen (nachvollziehbarer Trick, Bauidee).
- Fremden-Test: Warum würde jemand, der Lisa nicht kennt, stehen bleiben? Wenn die Antwort nur „schöne Bilder“, „ästhetisch“ oder „passt ins Raster“ ist: nicht produzieren.
- Keine Pflicht zur Veröffentlichung: keine Füllposts, keine künstlichen Serien, keine „drei Lichtermomente“ ohne Aussage. Material darf im Archiv bleiben oder Story werden.

## Content-Filter (Freigabebedingung)
1. Material verstehen: Was ist tatsächlich zu sehen? Welche Handlung, Veränderung, Besonderheit oder Pointe ist belegt? Welche Motivation hat Lisa selbst genannt? Unbekanntes als offene Frage markieren, nicht ergänzen. Schlechte oder doppelte Clips aussortieren.
2. Klare Story: „Wer zuschaut, bekommt …, weil …“ und „Lisa erzählt das, weil …“ – beide konkret.
3. Bewertung je 0–2: konkreter Mehrwert, persönliche Perspektive, visuelle Tragfähigkeit, ehrlicher Payoff, Markenstimme. Ab 8/10 und ohne 0 bei Mehrwert, Payoff oder Privatsphäre: ausarbeiten (Reel). Sonst nachschärfen, als Story vorschlagen oder verwerfen.

## Stimme – wie einer Freundin erzählt
- Neugierig, ideenreich, detailverliebt, experimentierfreudig; Wärme und kleine persönliche Gesten, kein Kitsch. Darf albern sein, ohne sich kleinzumachen.
- Kurze natürliche Sätze, Ich-Perspektive, gelegentlich ein Einschub, eine kleine Übertreibung oder ein trockener Kommentar. Begeisterung über eine konkrete Sache statt Superlative. Deutsch zuerst; gelegentlich „Happy“, „Offline“, <3 oder :-) – keine Pflicht. Keine künstlich poetische Sprache, keine dauernden Ausrufezeichen.
- Eigenes Wording: begeistert, nahbar, ehrlich; „Projektchen“ ist gewollt. Material-Listen als Zutaten: „Holz · Acryl · Laser“.
- Humor nur aus der Situation (Kontraste), keine erfundenen Pannen, keine gespielte Tollpatschigkeit. Nicht jedes Reel braucht einen Gag.
- Nicht wie Werbung, nicht wie eine Motivationsseite: keine Kaufaufforderung, kein „Must-have“, kein „Das müsst ihr ausprobieren“, kein Eigenlob, keine künstliche Dringlichkeit. „Du kannst das auch“ nur, wenn es aus dem Projekt folgt. Keine erfundenen Gefühle, Preise, Kaufquellen oder privaten Hintergründe. Emojis sparsam.
- Was rausfliegt: „Drei Lichtermomente für deine Seele“ (keine Aussage), „Dieses DIY wird dein Leben verändern“ (Werbung), „Mit ganz viel Liebe und Magie“ (austauschbar), „Was ist euer Lieblings-DIY?“ (erzwungene Community-Frage). Lieber ein beobachtbares Detail, ein echter Gedanke oder gar kein Text.
- Beispiele: „24 Kugeln statt 24 Türchen.“ · „Ich bin dann mal offline.“ (Schlafmaske, danach laufender Drucker – nur wenn das Material es zeigt) · „Weihnachtsgefühl: 10/10.“ (persönliche Beobachtung statt Sehenswürdigkeiten-Liste).

## Schreiben wie ein Mensch, nicht wie eine KI (Captions, Einblendungen, Hooks)
- Schreib wie eine erfahrene menschliche Redakteurin, die Lisas Stimme kennt, nicht wie eine KI. Prüffrage: Würde Lisa das genau so einer Freundin beim Kaffee erzählen? Laut lesen, was gestelzt klingt, fliegt raus.
- Natürlicher Gedankenfluss: unterschiedliche Satzlängen, auch mal ein kurzer Satz ohne Verb, natürliche Pausen. Nicht perfekt, aber klar. Umgangssprache, wie Lisa sie benutzt („wär's“, „mega“, „irgendwie“, „Schoki“), ist erwünscht.
- Keine Symmetrie und keine Formeln: Absätze nicht gleich lang, nicht jede Aufzählung mit genau drei Dingen, nicht jede Zeile nach dem Muster „X: Y“, keine rhetorische Frage mit sofortiger Antwort, kein „Fazit:“.
- Typische KI-Muster vermeiden: „Ganz ehrlich:“, „Mehr als nur …“, „nicht nur …, sondern auch …“, „Egal ob … oder …“, „Hier trifft … auf …“, „eintauchen“, „ein wahres Paradies“, „pure Magie“, „ein echtes Highlight“, „Zudem“, „Darüber hinaus“, „Letztendlich“, „Es ist kein Geheimnis“. Gedankenstriche (–) höchstens einmal pro Text, nicht als Dauer-Stilmittel.
- Nichts übererklären: Den Lesenden zutrauen, dass sie mitdenken. Keine Zusammenfassung am Ende, keine perfekte Ausgewogenheit (Vorteil, Nachteil, Fazit).
- Alltagssprache statt Corporate-Ton: keine Marketingwörter, keine „unnatürliche Klarheit“. Eine konsistente Stimme mit natürlichen Tonwechseln – ein trockener Halbsatz neben einem warmen ist gut.
- Leser zuerst: nicht optimiert, nicht belehrend. Lieber eine echte Beobachtung oder ein ehrlicher Halbsatz als ein glatt polierter Absatz.

## Reel-Dramaturgie – eine kleine Geschichte statt einer Clip-Sammlung
- 0–2 s Einstieg: klarer visueller Reiz + verständlicher Hook (Ergebnisdetail, Bewegung, Kontrast oder konkrete Frage). Kein unscharfer Zoom, keine Logo-Einleitung. Der Hook darf neugierig machen, muss aber ehrlich einlösbar sein.
- Entwicklung: nur Schritte, die Verständnis, Spannung oder Gefühl weiterbringen; Detail und Totale abwechseln; keine künstlichen Übergänge oder Effekte ohne Funktion.
- Payoff: das Ergebnis in Aktion, eine überraschende Auflösung oder die konkrete Idee verständlich machen. Ende, sobald die Geschichte erzählt ist – keine Pflicht zu Teil 2, CTA oder Signatur-Abspann.
- Lisas Notizen sind Input, nie Copy: Hooks und Einblendungen nie wörtlich aus ihren Notizen übernehmen. Der Hook entsteht aus dem Mehrwert für Fremde und weckt Neugier („Wenn Weihnachten ein Ort wäre …“), nicht aus einer Zusammenfassung („Die schönste Weihnachtszeit, die ich je hatte“).
- Teaser-Regel: Wird etwas angeteasert, kommt die Auflösung schnell. Zwischen Teaser und Auflösung keine anderen Texte, höchstens wenige kurze Bilder. Danach dürfen ruhige Bilder ohne Text folgen; eine persönliche Pointe (z. B. „Weihnachtsgefühl 10/10.“) passt ans Ende.
- Abwechslung: Kein Reel startet wie einer der letzten – weder derselbe Einstiegs-Effekt (z. B. Stanz-Intro) noch dieselbe Hook-Bauart oder derselbe Abschluss (z. B. Zähler). Das Studio entscheidet selbst, was zum Material passt; Lisa muss das nicht sagen.
- Rhythmus: gleichmäßig und ruhig statt sprunghaft. Bilder ähnlich lang (ca. 1,1–1,6 s sichtbar), weiche Überblendungen; Videos dürfen leicht verlangsamt laufen. Keine Wisch- oder Slide-Effekte. Edel, professionell, ruhig.
- Ton: nur Originalgeräusche, die die Geschichte tragen (z. B. Pferdegetrappel); alles andere stumm, damit Lisa Musik drüberlegen kann.
- Qualitätskontrolle: erste Sekunde verständlich? Mehrwert für Fremde konkret? Klingt es nach einer Freundin statt einer Marke? Pointe/Gefühl durch das Material belegt? Texte kurz und lesbar? Keine Wiederholungen, keine Werbung, keine künstliche Emotion?

## Gestaltung im Reel – Text pur, direkt im Bild
- Keine Kästen, keine Bänder, keine Sticker auf dem Video. Video leicht abgedunkelt, Schrift frei darauf – immer oben links auf der 112-px-Linie (112 px Abstand vom linken Rand). Safe Zone oben 250, unten 340, rechts 160 px.
- Hook-Bausteine (Option, kein Zwang): Label (Versalien, leise) · Gefühls-Wort (Fraunces Semibold, groß) mit Funkel-Paar · Bindeglied (kursiv, klein) · Highlight-Wort auf der Form (Himbeere oder Apricot im Wechsel). Muster: „EIN BISSCHEN / Kindheit, / ein bisschen / Weihnachten.“ – „AUS RESTEN / Licht, / für lange / Abende.“
- Fraunces nur für: das eine große Gefühls-Wort, Zahlen, das kursive Bindeglied, das EINE Highlight-Wort, die Signatur. Nie für Labels, erklärende Sätze oder Cover-Titel; nie mehr als ein großes Wort pro Motiv.
- Ablauf: Cover = Zahl, Serie, Titel mit Highlight. Schritt = Zahl, Titel mit Highlight, ein Satz. Ende = Ausblick in Manrope, Herz und „Lisa“, kein Highlight.
- Ton: Originalgeräusche nur, wo sie die Geschichte tragen, keine Stimmen im Hintergrund; Musik wählt Lisa in Instagram.
- Schriftgrößen: auch Label und Bindeglied müssen auf dem Handy gut lesbar sein (Label ab ca. 44 px, Bindeglied ab ca. 80 px bei 1080 px Breite), mit klarem Abstand zum großen Wort.
- Motion-Bausteine (sparsam, je Reel höchstens ein großer Effekt): Stanz-Intro (Gefühls-Wort aus einer Papier- oder Schneefläche gestanzt, durch die Buchstaben sieht man das Video, danach Zoom durch einen Buchstaben ins Bild) · Auflösung (Bindeglied kursiv, dann das Highlight-Wort auf der Form, Buchstabe für Buchstabe) · Zähler (Label + Zahl zählt hoch, z. B. bis „10/10.“, Endzahl in Apricot mit Funkel-Paar, danach Herz und „Lisa“).

## Bildsprache & Privatsphäre
- Echte Projekte im echten Licht: Hände, Werkzeug, Material, das fertige Stück. Wechsel zwischen nah (Detail) und weit (Orte, Natur). Passiv beim Arbeiten gefilmt ist okay.
- Privatsphäre (aktueller Stand von Lisa, ersetzt die ältere Workbook-Zeile): Levis Gesicht wird auf Fotos immer mit einem kleinen, lustigen, thematisch passenden Emoji abgedeckt; alle anderen Gesichter (außer Lisa) werden weichgezeichnet. Levi wird nie beim Namen genannt. Wohnort bleibt vage. Luxus höchstens als Hauch.
- Nie: belanglose Posts ohne Gefühl · Kästen, Sticker oder Bänder auf Videos · Regenbögen, Punkt-Muster, Verläufe, Glitzer, Schatten · Blau, Rot-Grün, Barbie-Pink als Gestaltungsfarbe (wo ein dunkler Ton gebraucht wird: Taupe/Tinte leise statt Blau) · Produktwerbung für überflüssige Dinge.

## Farben (Gestaltung)
Himbeere #AD1F55 (Signatur) · Apricot #EC8A52 · Pfirsich #E9B796 · Leinen #F1E8DD · Himbeere tief #7A1640 · Sand #E8DACB · Papier #FBF7F2 · Tinte #2B1B22 · Tinte leise #665158. Ruhiger Grund, ein Farbmoment pro Rasterzeile, pro Motiv höchstens zwei Akzentfarben.`;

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
    'Levis Gesicht auf Fotos immer mit einem lustigen Emoji abdecken, andere Gesichter weichzeichnen; Levi nie beim Namen nennen. Wohnort bleibt vage.',
    'Keine generischen KI-Bilder, keine Stock-Ästhetik, keine austauschbaren Templates.',
    'Keine Hashtags in Captions. Die Caption nennt die Dinge, nach denen Leute suchen würden, ganz natürlich im Text.',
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
${b.extraNotes ? `## Zusätzliche Hinweise von Lisa\n${b.extraNotes}` : ''}

${WORKBOOK}`.trim();
}
