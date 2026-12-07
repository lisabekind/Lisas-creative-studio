// German seasonal calendar used for planning (next N days).
function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}
const d = (y, m, day) => new Date(Date.UTC(y, m - 1, day));
const addDays = (date, n) => new Date(date.getTime() + n * 86400000);
const iso = (date) => date.toISOString().slice(0, 10);

function eventsOfYear(y) {
  const xmas = d(y, 12, 25);
  const firstAdvent = addDays(xmas, -((xmas.getUTCDay() || 7) + 21));
  const e = easter(y);
  const mothersDay = (() => { const may1 = d(y, 5, 1); return addDays(may1, ((7 - may1.getUTCDay()) % 7) + 7); })();
  return [
    [d(y, 1, 1), 'Neujahr – Jahresrückblick/Vorsätze'],
    [d(y, 2, 14), 'Valentinstag – DIY-Geschenke'],
    [addDays(e, -2), 'Karfreitag'], [e, 'Ostern – Deko & DIY'],
    [d(y, 3, 20), 'Frühlingsanfang'],
    [mothersDay, 'Muttertag'],
    [d(y, 6, 21), 'Sommeranfang'],
    [d(y, 9, 22), 'Herbstanfang – gemütliche Projekte'],
    [d(y, 10, 31), 'Halloween'],
    [d(y, 11, 11), 'Sankt Martin'],
    [firstAdvent, '1. Advent'], [addDays(firstAdvent, 7), '2. Advent'],
    [addDays(firstAdvent, 14), '3. Advent'], [addDays(firstAdvent, 21), '4. Advent'],
    [d(y, 12, 1), 'Adventskalender-Start'], [d(y, 12, 6), 'Nikolaus'],
    [d(y, 12, 24), 'Heiligabend'], [xmas, '1. Weihnachtstag'], [d(y, 12, 31), 'Silvester – Jahresrückblick'],
  ];
}

export function upcomingEvents(from = new Date(), days = 75) {
  const end = addDays(from, days);
  const out = [];
  for (const y of [from.getUTCFullYear(), from.getUTCFullYear() + 1]) {
    for (const [date, name] of eventsOfYear(y)) if (date >= addDays(from, -1) && date <= end) out.push({ date: iso(date), name });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

export { iso, addDays };
