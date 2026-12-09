// Deterministic AI stub for automated tests (never used in production).
export function stub({ purpose, content, schema }) {
  const text = Array.isArray(content) ? content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') : content;
  if (purpose === 'analyse') {
    const n = (text.match(/^Medium \d+/gm) || []).length;
    const masked = (i) => i === 2 && text.includes('Medium 2: Foto');
    return {
      items: Array.from({ length: n }, (_, i) => ({
        index: i, description: `Testmotiv ${i}: Weihnachtsmarkt mit Lichtern.`, tags: ['weihnachtsmarkt', 'lichter', 'test'],
        scene: 'Weihnachtsmarkt', setting: 'außen', placeGuess: 'Westerstede', mood: 'warm', dominantColors: ['#AD1F55'],
        subjects: ['Stand'], themeGuess: 'Weihnachtsmarkt Westerstede', season: 'advent', quality: 7, contentPotential: 8,
        isScreenshot: false, textInImage: '', focus: { x: 0.5, y: 0.5 },
        // medium 1: child, nothing to cover → stays locked; medium 2 (photo): child face gets a dolphin
        people: { count: 0, childVisible: i === 1 || masked(i), childIdentifiable: i === 1 || masked(i), adultFaceVisible: false, childFaces: masked(i) ? [{ x: 0.3, y: 0.2, w: 0.2, h: 0.25, emoji: 'delfin' }] : [], otherFaces: i === 3 && text.includes('Medium 3: Foto') ? [{ x: 0.6, y: 0.1, w: 0.15, h: 0.2 }] : [] },
        privacy: { isPrivate: false, reason: '' }, videoMoments: text.includes(`Medium ${i}: Video`) ? [{ t: 1, description: 'Lichter', strength: 7 }] : [],
      })),
    };
  }
  if (purpose === 'caption') return { caption: `${(text.match(/Hook: „(.*)“/) || [])[1]}\n\nNeue Caption passend zum Hook.\n\n#test` };
  if (purpose === 'datenschutz-check') return { childFaceVisible: false, reason: '' };
  if (purpose === 'stories') {
    const ids = [...text.matchAll(/Story (s_[a-f0-9]+)/g)].map((m) => m[1]);
    return { stories: ids.map((id) => ({ id, title: 'Weihnachtsmarkt Westerstede', summary: 'Abendstimmung am Markt.', place: 'Westerstede', pillar: 'Saisonale Momente', focusTheme: 'Weihnachtsmarkt Westerstede', tags: ['advent'] })) };
  }
  if (purpose === 'radar') {
    const sid = text.match(/Story (s_[a-f0-9]+)/)[1];
    const d = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const idea = (format, title) => ({ storyIds: [sid], title, found: 'In deinen Westerstede-Aufnahmen steckt ein schöner Abendrundgang.', idea: 'Abendlicher Rundgang.', hook: 'Der kleinste Weihnachtsmarkt mit dem größten Licht', hookOptions: ['Der kleinste Weihnachtsmarkt mit dem größten Licht', 'Neugier-Hook zwei'], format, rationale: 'Saisonal relevant', audience: 'Ausflügler', value: 'Ortstipp', reachPotential: 8, reachReason: 'Advent', pillar: 'Saisonale Momente', recommendedDate: d, recommendedTime: '18:30', timingReason: 'Feierabend', seasonalHook: '2. Advent', storyLine: 'Wer zuschaut, bekommt einen Ortstipp, weil der Markt besonders leuchtet.', why: 'offen', filter: { mehrwert: 2, perspektive: 1, visuell: 2, payoff: 2, stimme: 1 }, decision: format });
    return { ideas: [idea('reel', 'Lichterrundgang'), idea('carousel', 'Marktguide')] };
  }
  if (purpose === 'produktion-reel') {
    return {
      title: 'Lichterrundgang', hook: 'Der kleinste Markt mit dem größten Licht', hookOptions: ['Der kleinste Markt mit dem größten Licht', 'Wer Lichter liebt, ist hier richtig', 'Westerstede leuchtet anders'], kicker: 'Westerstede', concept: 'Einstieg → Details → Total',
      segments: [
        { mediaRef: 'M1', start: 0, duration: 1.5, motion: 'push-in', focusX: 0.5, focusY: 0.4, zoom: 1.3, text: { style: 'hook', label: 'Westerstede', number: '', feeling: '', connector: '', title: 'Der kleinste Markt mit dem größten Licht', highlight: 'Licht', body: '', surface: 'papier' }, transition: 'fade', speed: 1, sound: false, purpose: 'Hook' },
        { mediaRef: 'M2', start: 0.5, duration: 1.2, motion: 'static', focusX: 0.5, focusY: 0.5, zoom: 1.2, text: { style: 'label', label: 'Westerstede', number: '', feeling: '', connector: '', title: '', highlight: '', body: '', surface: 'papier' }, transition: 'fade', speed: 0.85, sound: true, purpose: 'Ort' },
        { mediaRef: 'M3', start: 0, duration: 1.6, motion: 'pan-left', focusX: 0.5, focusY: 0.5, zoom: 1.2, text: { style: 'none', label: '', number: '', feeling: '', connector: '', title: '', highlight: '', body: '', surface: 'papier' }, transition: 'fade', speed: 1, sound: false, purpose: 'Ausklang' },
      ],
      cover: { mediaRef: 'M1', frameTime: 0, number: '', label: 'Westerstede', title: 'Lichterrundgang', highlight: 'Lichterrundgang', focusX: 0.5, focusY: 0.5, zoom: 1.2 },
      caption: 'Der kleinste Markt.\n\n#westerstede #weihnachtsmarkt', music: { mood: 'ruhig', bpm: '90', genre: 'Indie Folk', searchTerms: ['cozy christmas'], examples: [], reason: 'warm' },
      publish: { date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), time: '18:30', reason: 'Feierabend' }, editorNotes: 'Kurze Schnitte.',
    };
  }
  if (purpose === 'produktion-carousel') {
    return {
      title: 'Marktguide', hook: 'Fünf Gründe für Westerstede', hookOptions: ['Fünf Gründe für Westerstede', 'Dein Adventsausflug', 'Klein, aber hell'], concept: 'Guide',
      slides: [
        { layout: 'cover', mediaRefs: ['M1'], kicker: 'Ortstipp', headline: 'Fünf Gründe für Westerstede', body: '', tone: 'linen', focusX: 0.5, focusY: 0.5, zoom: 1.2, purpose: 'Hook' },
        { layout: 'photo-caption', mediaRefs: ['M2'], kicker: 'Lichter', headline: 'Abends am schönsten', body: 'Ab 17 Uhr.', tone: 'linen', focusX: 0.5, focusY: 0.5, zoom: 1.2, purpose: 'Info' },
        { layout: 'text', mediaRefs: [], kicker: 'Gut zu wissen', headline: 'Klein, aber fein', body: 'Ideal für einen Abend.', tone: 'raspberry', focusX: 0.5, focusY: 0.5, zoom: 1.2, purpose: 'Mehrwert' },
      ],
      caption: 'Marktguide #westerstede', music: { mood: 'ruhig', bpm: '80', genre: 'Piano', searchTerms: ['winter piano'], examples: [], reason: '' },
      publish: { date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10), time: '19:00', reason: '' }, editorNotes: '',
    };
  }
  if (purpose === 'learnings') return { learnings: [{ text: 'Hooks ruhiger formulieren', source: 'feedback', weight: 3, replacesId: '' }], retireIds: [] };
  if (purpose === 'briefing') return { headline: 'Zwei Beiträge warten', note: 'Test.', focus: ['Freigeben'], shootIdea: '' };
  if (purpose === 'assistant') return { reply: 'Hallo Lisa!', actions: [{ type: 'add_little_idea', text: 'Lichterkette als Hook testen', postId: '', storyIds: [], title: '', hook: '', format: '', recommendedDate: '' }] };
  throw new Error(`stub: unknown purpose ${purpose} ${JSON.stringify(schema).slice(0, 50)}`);
}

