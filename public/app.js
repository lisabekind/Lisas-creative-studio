// Lisas Creative Studio – PWA client (no build step, hosted on GitHub Pages).
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');

// ---------- icons (1.6px line, editorial) ----------
const I = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  radar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l5-5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
  studio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 9l5 3-5 3z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 6l6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M15 6l-6 6 6 6"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="20" height="20"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="22" height="22"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>',
  stop: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
  uploads: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><path d="M17 14v6M14 17h6"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>',
};

// ---------- data (private GitHub repository, see store.js) ----------
import { api, load, invalidate, uploadMedia, uploadContext, alreadyUploaded, markUploaded, pendingCount, MAX_UPLOAD } from './store.js';
import * as gh from './gh.js';

function toast(msg, ms = 2800) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

function sheet(html, onMount) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet"><div class="grab"></div>${html}</div>`;
  bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
  document.body.appendChild(bg);
  onMount?.(bg.firstElementChild, () => bg.remove());
  return () => bg.remove();
}

// ---------- formatting ----------
const TZ = 'Europe/Berlin';
const fmtDate = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(d).toLocaleDateString('de-DE', { timeZone: TZ, ...o });
const fmtShort = (d) => fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = (d) => new Date(d).toLocaleTimeString('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const isoDay = (d = new Date()) => new Date(d).toLocaleDateString('sv', { timeZone: TZ });
const rel = (d) => {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 90) return 'eben';
  if (s < 3600) return `${Math.round(s / 60)} Min.`;
  if (s < 86400) return `${Math.round(s / 3600)} Std.`;
  return fmtDate(d, { day: 'numeric', month: 'short' });
};
const FORMAT = { reel: 'Reel', carousel: 'Carousel', story: 'Story' };
const EMOJI = {"delfin": "🐬", "wal": "🐳", "fisch": "🐠", "kugelfisch": "🐡", "krabbe": "🦀", "oktopus": "🐙", "schildkroete": "🐢", "robbe": "🦭", "pinguin": "🐧", "ente": "🦆", "frosch": "🐸", "welle": "🌊", "sonne": "🌞", "mond": "🌝", "stern": "🌟", "regenbogen": "🌈", "schneeflocke": "❄️", "schneemann": "⛄", "tannenbaum": "🎄", "geschenk": "🎁", "weihnachtsmann": "🎅", "lebkuchen": "🍪", "kuerbis": "🎃", "herbstblatt": "🍁", "pilz": "🍄", "blume": "🌸", "sonnenblume": "🌻", "tulpe": "🌷", "biene": "🐝", "schmetterling": "🦋", "marienkaefer": "🐞", "kueken": "🐥", "hase": "🐰", "baer": "🐻", "teddy": "🧸", "panda": "🐼", "koala": "🐨", "loewe": "🦁", "tiger": "🐯", "fuchs": "🦊", "hund": "🐶", "katze": "🐱", "schwein": "🐷", "affe": "🐵", "einhorn": "🦄", "igel": "🦔", "eichhoernchen": "🐿️", "schaf": "🐑", "kuh": "🐮", "pferd": "🐴", "dino": "🦕", "trex": "🦖", "ballon": "🎈", "fussball": "⚽", "drachen": "🪁", "rakete": "🚀", "zug": "🚂", "auto": "🚗", "boot": "⛵", "burg": "🏰", "karussell": "🎠", "riesenrad": "🎡", "donut": "🍩", "cupcake": "🧁", "eis": "🍦", "lolli": "🍭", "schokolade": "🍫", "brezel": "🥨", "pizza": "🍕", "erdbeere": "🍓", "orange": "🍊", "apfel": "🍎", "melone": "🍉", "popcorn": "🍿", "pfannkuchen": "🥞"};
const STATUS = { suggested: 'Wartet auf dich', accepted: 'Freigegeben – wird eingeplant', story: 'Story-Material', archived: 'Archiv', planned: 'Eingeplant', producing: 'In Produktion', ready: 'Bereit', approved: 'Freigegeben', discarded: 'Verworfen', in_making: 'In Arbeit', revising: 'Wird überarbeitet', published: 'Veröffentlicht', error: 'Fehler' };
const meter = (n, max = 10) => `<span class="meter" aria-label="${n} von ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? `on${n >= 8 ? ' hi' : ''}` : ''}"></i>`).join('')}</span>`;
const mosaic = (thumbs) => (thumbs?.length ? `<div class="mosaic${thumbs.length < 3 ? ' one' : ''}">${thumbs.slice(0, thumbs.length < 3 ? 1 : 3).map((t) => `<img loading="lazy" src="${h(t)}" alt="">`).join('')}</div>` : '');

// ---------- shell ----------
const TABS = [
  ['#/', 'Heute', I.today], ['#/radar', 'Radar', I.radar], ['#/studio', 'Studio', I.studio], ['#/uploads', 'Uploads', I.uploads], ['#/more', 'Mehr', I.more],
];
let badge = { studio: false };
function shell(content, { title, back } = {}) {
  const route = location.hash || '#/';
  const tab = TABS.find(([href]) => (href === '#/' ? route === '#/' || route === '' : route.startsWith(href))) || TABS[4];
  app.innerHTML = `
    <div class="app">
      <header class="topbar">
        ${back ? `<a class="iconbtn" href="${back}" aria-label="Zurück">${I.back}</a>` : '<a class="brandmark" href="#/">Lisas <em>Creative</em> Studio</a>'}
        ${title ? `<span class="kicker muted">${h(title)}</span>` : ''}
        <button class="iconbtn" id="uploadBtn" aria-label="Medien hinzufügen">${I.plus}</button>
      </header>
      <main id="view">${content}</main>
    </div>
    <nav class="tabs">${TABS.map(([href, label, icon]) => `<a href="${href}" class="${tab[0] === href ? 'on' : ''}">${icon}${label}${href === '#/studio' && badge.studio ? '<span class="dot"></span>' : ''}</a>`).join('')}</nav>
    <input type="file" id="fileInput" accept="image/*,video/*" multiple hidden>`;
  $('#uploadBtn').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = (e) => uploadFiles([...e.target.files]);
  window.scrollTo(0, 0);
}
const loading = () => shell('<div class="empty"><span class="spinner"></span></div>');

// ---------- upload ----------
// Dictation into a textarea (Web Speech API where available; otherwise the keyboard's mic works too).
function attachDictation(btn, textarea, info) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { btn.onclick = () => { textarea.focus(); info.textContent = 'Tipp: Nutze das Mikrofon unten auf deiner Tastatur zum Diktieren.'; }; return () => {}; }
  let recog = null;
  btn.onclick = () => {
    if (recog) { recog.stop(); return; }
    recog = new SR(); recog.lang = 'de-DE'; recog.continuous = true; recog.interimResults = false;
    const base = textarea.value.trim();
    let said = '';
    recog.onresult = (e) => { for (let k = e.resultIndex; k < e.results.length; k++) if (e.results[k].isFinal) said += e.results[k][0].transcript + ' '; textarea.value = (base ? `${base} ` : '') + said.trim(); };
    recog.onend = () => { recog = null; btn.classList.remove('on'); btn.innerHTML = I.mic; info.textContent = textarea.value ? 'Übernommen. Du kannst den Text noch anpassen.' : ''; };
    recog.onerror = () => { info.textContent = 'Diktieren klappt hier nicht – nutze das Mikrofon deiner Tastatur.'; };
    try { recog.start(); btn.classList.add('on'); btn.innerHTML = I.stop; info.textContent = 'Ich höre zu … Tippe erneut zum Beenden.'; } catch { recog = null; }
  };
  // lets the caller end a running dictation (e.g. before uploading)
  return () => { try { recog?.abort(); } catch { /* ignore */ } recog = null; btn.classList.remove('on'); btn.innerHTML = I.mic; };
}

async function uploadFiles(files) {
  if (!files.length) return;
  const dupes = files.filter(alreadyUploaded);
  const fresh = files.filter((f) => !alreadyUploaded(f));
  const thumbs = files.slice(0, 12).map((f) => f.type.startsWith('image/')
    ? `<img src="${URL.createObjectURL(f)}" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:10px;flex:none">`
    : `<div style="width:64px;height:64px;border-radius:10px;flex:none;display:grid;place-items:center;background:var(--peach,#E9B796);font-size:12px">Video</div>`).join('');
  sheet(`
    <div id="upCompose">
      <div class="kicker">Ins Studio</div>
      <h2 style="margin:6px 0 12px">${files.length} ${files.length === 1 ? 'Datei' : 'Dateien'}</h2>
      <div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:6px">${thumbs}</div>
      ${dupes.length ? `<p class="small" style="color:var(--raspberry)">${dupes.length === files.length ? 'Diese Auswahl hast du schon hochgeladen.' : `${dupes.length} davon hast du schon hochgeladen – sie werden übersprungen.`}</p>` : ''}
      <label class="field" style="margin-top:12px"><span>Was sollte dein Team wissen? <i>(optional)</i></span>
        <textarea id="upNote" placeholder="z. B. Wo war das? Was war besonders? Wie heißt der Ort oder das Projekt? Was hast du erlebt?" style="min-height:110px"></textarea></label>
      <div class="row" style="margin-top:8px"><button class="rec" id="upMic" type="button" aria-label="Diktieren">${I.mic}</button><span class="small grow" id="upMicInfo">Tippen und erzählen – wird als Text übernommen.</span></div>
      <p class="small" style="margin-top:10px">Deine Notiz nutzt das Team für Captions und Einordnung – nur so, wie du es sagst.</p>
      <div class="actions two" style="margin-top:12px">
        ${dupes.length === files.length ? '<button class="btn primary" id="upForce">Trotzdem hochladen</button>' : `<button class="btn primary" id="upGo">Hochladen</button>`}
        <button class="btn ghost" id="upCancel">Abbrechen</button></div>
    </div>
    <div id="upRun" hidden>
      <div class="kicker">Wird hochgeladen</div>
      <h2 style="margin:6px 0 14px" id="upTitle">0 von ${fresh.length || files.length}</h2>
      <div class="progress"><i style="width:0"></i></div>
      <p class="small" id="upInfo" style="margin-top:10px">Bitte die App offen lassen, bis der Haken erscheint.</p>
    </div>
    <div id="upDone" hidden style="text-align:center;padding:10px 0 4px">
      <div style="width:72px;height:72px;border-radius:50%;background:var(--raspberry);color:#fff;display:grid;place-items:center;margin:0 auto 14px;font-size:38px;line-height:1">✓</div>
      <h2 style="margin:0 0 8px" id="doneTitle"></h2>
      <p id="doneText" style="margin:0 auto;max-width:32ch"></p>
      <div id="doneErr" class="small" style="color:var(--raspberry);margin-top:10px;text-align:left"></div>
      <button class="btn primary block" id="upOk" style="margin-top:18px">Fertig</button>
      <a class="btn ghost block" href="#/uploads" id="upList" style="margin-top:8px">Meine Uploads ansehen</a>
    </div>`, (el, close) => {
    const stopDictation = attachDictation($('#upMic', el), $('#upNote', el), $('#upMicInfo', el));
    $('#upCancel', el).onclick = close;
    $('#upOk', el).onclick = () => { close(); route(); };
    $('#upList', el).onclick = () => close();
    const start = async (list) => {
      stopDictation();
      const note = $('#upNote', el).value.trim();
      $('#upCompose', el).hidden = true; $('#upRun', el).hidden = false;
      const bar = $('.progress i', el);
      const names = [], failed = [];
      for (const [i, f] of list.entries()) {
        $('#upTitle', el).textContent = `${i + 1} von ${list.length}`;
        $('#upInfo', el).textContent = `${f.name || 'Datei'} (${(f.size / 1048576).toFixed(1)} MB) … Bitte die App offen lassen.`;
        try {
          if (f.size > MAX_UPLOAD) throw new Error('zu groß – bitte in 1080p exportieren oder kürzen');
          const label = `${f.name || 'Datei'} (${(f.size / 1048576).toFixed(1)} MB)`;
          $('#upInfo', el).textContent = `${label} wird vorbereitet … Bitte die App offen lassen.`;
          names.push(await uploadMedia(f, (p) => {
            $('#upInfo', el).textContent = `${label} – ${Math.round(p * 100)} % … Bitte die App offen lassen.`;
            bar.style.width = `${((i + p) / list.length) * 100}%`;
          }));
          markUploaded(f);
        } catch (e) { failed.push(`${f.name}: ${e.message}`); }
        bar.style.width = `${((i + 1) / list.length) * 100}%`;
      }
      let noteSaved = false;
      if (note && names.length) { try { await uploadContext(names, note); noteSaved = true; } catch (e) { failed.push(`Notiz: ${e.message}`); } }
      let when = 'beim nächsten Studio-Lauf';
      try { const r = (await api('/api/inbox')).run; if (r.schedule) when = `beim nächsten Studio-Lauf (${r.schedule.replace(/^täglich/, 'täglich')})`; } catch { /* offline */ }
      $('#upRun', el).hidden = true; $('#upDone', el).hidden = false;
      $('#doneTitle', el).textContent = names.length ? `${names.length} ${names.length === 1 ? 'Datei ist' : 'Dateien sind'} angekommen` : 'Nichts hochgeladen';
      $('#doneText', el).textContent = names.length ? `Sicher im Studio gespeichert${noteSaved ? ', zusammen mit deiner Notiz' : ''}. Dein Team sichtet alles ${when}.` : 'Bitte versuch es gleich noch einmal.';
      if (!names.length) $('#upDone > div', el).style.background = 'var(--ink, #2B2024)';
      $('#doneErr', el).innerHTML = failed.map((x) => `• ${h(x)}`).join('<br>');
    };
    $('#upGo', el)?.addEventListener('click', () => start(fresh));
    $('#upForce', el)?.addEventListener('click', () => start(files));
  });
}

const runInfo = (r) => {
  if (!r) return '';
  const parts = [];
  parts.push(r.lastRunAt ? `Letzter Studio-Lauf: ${rel(r.lastRunAt)}${rel(r.lastRunAt) === 'eben' ? '' : ' her'}` : 'Das Studio war noch nicht im Einsatz');
  if (r.schedule) parts.push(`Läuft ${r.schedule}`);
  if (r.openTasks) parts.push(`${r.openTasks} Aufgaben angefangen`);
  if (r.pendingEvents) parts.push(`${r.pendingEvents} deiner Änderungen werden beim nächsten Lauf übernommen`);
  return parts.join(' · ');
};

// ---------- views ----------
async function viewToday() {
  loading();
  const [d, inbox] = await Promise.all([api('/api/today'), api('/api/inbox').catch(() => ({ count: 0 }))]);
  badge.studio = d.ready.length > 0;
  const b = d.briefing && d.briefing.date === isoDay() ? d.briefing : d.briefing;
  const hour = Number(new Date().toLocaleString('de-DE', { timeZone: TZ, hour: '2-digit', hour12: false }));
  const greet = hour < 11 ? 'Guten Morgen' : hour < 17 ? 'Hallo' : 'Guten Abend';
  const empty = d.stats.media === 0;
  shell(`
    <section class="page-head">
      <div class="kicker">${h(fmtDate(new Date()))}</div>
      <h1 style="margin-top:8px">${b?.headline ? h(b.headline) : `${greet}, <em>Lisa</em>.`}</h1>
      ${b?.note ? `<p class="lead">${h(b.note)}</p>` : empty ? '<p class="lead">Dein Studio ist bereit. Sobald Fotos und Videos ankommen, beginnt das Team zu arbeiten: sichten, gruppieren, Ideen entwickeln, produzieren.</p>' : ''}
      ${b?.focus?.length ? `<ul style="margin:14px 0 0;padding-left:18px">${b.focus.map((f) => `<li>${h(f)}</li>`).join('')}</ul>` : ''}
      ${b?.shootIdea ? `<p class="small" style="margin-top:12px"><b style="color:var(--raspberry)">Motiv-Tipp:</b> ${h(b.shootIdea)}</p>` : ''}
    </section>

    ${inbox.count ? `<section class="sec card row" onclick="location.hash='#/uploads'" style="cursor:pointer"><div style="width:40px;height:40px;border-radius:50%;background:var(--raspberry);color:#fff;display:grid;place-items:center;flex:none;font-size:20px">✓</div><div class="grow"><b>${inbox.count} ${inbox.count === 1 ? 'Datei' : 'Dateien'} angekommen</b><div class="small">Dein Team sichtet ${inbox.count === 1 ? 'sie' : 'sie'} beim nächsten Studio-Lauf${inbox.run?.schedule ? ` (${h(inbox.run.schedule)})` : ''}.</div></div></section>` : ''}

    ${empty && !inbox.count ? `<section class="sec card"><h3>Erste Schritte</h3><ol class="steps"><li>Richte den iPhone-Kurzbefehl ein (Mehr → Einstellungen → Medienimport). Dann kommen Fotos aus deinem Album „Studio“ automatisch an.</li><li>Oder tippe oben rechts auf <b>+</b> und wähle Fotos und Videos aus.</li><li>Aktiviere Benachrichtigungen, damit du hörst, wenn etwas fertig ist.</li></ol><button class="btn primary block" onclick="document.getElementById('fileInput').click()">Medien hinzufügen</button></section>` : ''}

    ${d.ready.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Deine Entscheidung</span><span class="small">${d.ready.length} bereit</span></div>
      <div class="stack">${d.ready.map((p) => `<a class="card decision" href="#/post/${p.id}">
        <div class="cover${p.format === 'carousel' ? ' c45' : ''}">${p.cover ? `<img src="${h(p.cover)}" alt="">` : ''}</div>
        <div class="body"><span class="kicker muted">${FORMAT[p.format]}${p.version > 1 ? ` · Version ${p.version}` : ''}</span><h3>${h(p.title)}</h3><p class="hook" style="font-size:16px;margin:0">${h(p.hook)}</p>
        ${p.publish?.date ? `<span class="small">Empfohlen: ${h(fmtShort(p.publish.date))}, ${h(p.publish.time)}</span>` : ''}
        <span class="linkbtn" style="margin-top:auto">Ansehen & entscheiden →</span></div></a>`).join('')}</div></section>` : ''}

    ${d.approvedUnscheduled.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Freigegeben, noch nicht gepostet</span></div>${d.approvedUnscheduled.map((p) => `<a class="card row" href="#/post/${p.id}" style="text-decoration:none"><div class="grow"><b>${h(p.title)}</b><div class="small">${FORMAT[p.format]} · ${p.publish?.date ? `empfohlen ${h(fmtShort(p.publish.date))} ${h(p.publish.time)}` : ''}</div></div>${I.chev}</a>`).join('')}</section>` : ''}

    ${d.inMaking.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Gerade in Arbeit</span></div>${d.inMaking.map((p) => `<div class="card row"><span class="spinner" style="color:var(--apricot)"></span><div class="grow"><b>${h(p.title)}</b><div class="small">${h(p.step || STATUS[p.status])}</div></div></div>`).join('')}</section>` : ''}

    ${d.next.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Als Nächstes im Plan</span><a href="#/calendar">Kalender</a></div>
      <div class="scroller">${d.next.map((i) => `<a href="#/radar/${i.id}" class="story-card" style="width:220px">${mosaic(i.thumbs)}<div style="margin-top:8px" class="kicker muted">${h(fmtShort(i.plannedDate))} · ${FORMAT[i.format]}</div><b style="font-family:var(--serif);font-weight:500;font-size:17px">${h(i.title)}</b></a>`).join('')}</div></section>` : ''}

    ${d.newIdeas.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Vorschläge – wartet auf dich</span><a href="#/radar">Alle Ideen</a></div>${d.newIdeas.map((i) => `<a class="card row" href="#/radar/${i.id}" style="text-decoration:none"><div class="grow"><span class="kicker muted">${FORMAT[i.format]} · Reichweite ${i.reachPotential}/10</span><div style="font-family:var(--serif);font-size:18px">${h(i.title)}</div></div>${I.chev}</a>`).join('')}</section>` : ''}

    <section class="sec"><div class="sec-head"><span class="kicker">Studio-Journal</span><button class="linkbtn" id="refresh">Aktualisieren</button></div>
      ${d.activity.length ? `<ul class="journal">${d.activity.map((a) => `<li><time>${h(rel(a.at))}</time><span>${h(a.text)}</span></li>`).join('')}</ul>` : '<p class="small">Noch keine Aktivität.</p>'}
      <p class="small" style="margin-top:14px">${h(runInfo(d.run))}${d.stats.pending ? ` · ${d.stats.pending} Medien in der Warteschlange` : ''}</p>
    </section>

    <section class="sec small">
      ${d.stats.restricted ? `<p style="margin-top:12px">${d.stats.restricted} Aufnahmen wurden zum Schutz der Privatsphäre zurückgehalten (z. B. erkennbares Kind). <a href="#/library?filter=restricted">Ansehen</a></p>` : ''}
    </section>`);
  $('#refresh').onclick = () => { invalidate(); route(); };
}

// ----- Radar -----
async function viewRadar(id) {
  loading();
  if (id) return viewIdea(id);
  const ideas = await api('/api/ideas?status=suggested,accepted,planned,producing,ready,story');
  const sugg = ideas.filter((i) => i.status === 'suggested');
  const planned = ideas.filter((i) => ['accepted', 'planned'].includes(i.status));
  const stories = ideas.filter((i) => i.status === 'story');
  const done = ideas.filter((i) => ['producing', 'ready'].includes(i.status));
  shell(`
    <section class="page-head"><div class="kicker">Content Radar</div><h1 style="margin-top:8px">Was in deinem <em>Material</em> steckt.</h1>
    <p class="lead">Das Team durchsucht neue und ältere Aufnahmen und schlägt dir vor, was daraus werden kann. Produziert wird erst, wenn du einen Vorschlag freigibst und den Hook wählst.</p></section>
    ${!ideas.length ? '<div class="empty"><h3>Noch keine Ideen</h3><p>Sobald Medien analysiert sind, erscheinen hier Vorschläge.</p></div>' : ''}
    ${sugg.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Wartet auf deine Entscheidung</span><span class="small">${sugg.length}</span></div><div class="stack">${sugg.map(ideaCardHtml).join('')}</div></section>` : ''}
    ${stories.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Für deine Story freigegeben</span></div><div class="stack">${stories.map(ideaCardHtml).join('')}</div></section>` : ''}
    ${planned.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Eingeplant</span><a href="#/calendar">Kalender</a></div><div class="stack">${planned.map(ideaCardHtml).join('')}</div></section>` : ''}
    ${done.length ? `<section class="sec"><div class="sec-head"><span class="kicker">In Produktion & fertig</span><a href="#/studio">Studio</a></div>${done.map((i) => `<a class="card row" href="${i.postId && i.status === 'ready' ? `#/post/${i.postId}` : '#/studio/making'}" style="text-decoration:none"><div class="grow"><span class="kicker muted">${FORMAT[i.format]} · ${STATUS[i.status]}</span><div style="font-family:var(--serif);font-size:18px">${h(i.title)}</div></div>${I.chev}</a>`).join('')}</section>` : ''}
    ${!sugg.length && !planned.length && ideas.length ? '<p class="small sec">Alle aktuellen Ideen sind in Produktion. Neue Vorschläge entstehen, sobald neues Material ankommt – oder spätestens morgen aus älteren Aufnahmen.</p>' : ''}`);
}
const ideaCardHtml = (i) => `<a class="card" href="#/radar/${i.id}" style="display:block;text-decoration:none">
  ${mosaic(i.thumbs)}
  <div class="row between" style="margin-top:12px"><span class="kicker muted">${i.status === 'suggested' ? 'Vorschlag: ' : ''}${FORMAT[i.format]}${i.pillar ? ` · ${h(i.pillar)}` : ''}</span>${i.status === 'planned' ? `<span class="chip apri">${h(fmtShort(i.plannedDate))}</span>` : i.status === 'accepted' ? '<span class="chip apri">wird eingeplant</span>' : ''}</div>
  <h2 style="margin-top:6px;font-size:23px">${h(i.title)}</h2>
  ${i.status === 'suggested' && i.found ? `<p style="margin:8px 0 0">${h(i.found)}</p>` : ''}
  <p class="hook" style="margin:8px 0 0">„${h(i.hook)}“${i.status === 'suggested' && (i.hookOptions || []).length > 1 ? ` <span class="small">+ ${(i.hookOptions.length - 1)} weitere Hooks</span>` : ''}</p>
  <div class="row between" style="margin-top:12px"><span class="small">Reichweitenpotenzial</span>${meter(i.reachPotential)}</div></a>`;

async function viewIdea(id) {
  const ideas = await api('/api/ideas?status=suggested,accepted,planned,producing,ready,approved,story,archived');
  const i = ideas.find((x) => x.id === id);
  if (!i) { shell('<div class="empty"><h3>Idee nicht gefunden</h3></div>', { back: '#/radar' }); return; }
  shell(`
    <section class="page-head">${mosaic(i.thumbs)}
      <div class="row between" style="margin-top:16px"><span class="kicker">${FORMAT[i.format]}${i.pillar ? ` · ${h(i.pillar)}` : ''}</span><span class="chip">${STATUS[i.status]}</span></div>
      <h1 style="margin-top:8px;font-size:34px">${h(i.title)}</h1>
      ${i.found ? `<p class="lead" style="margin-top:12px">${h(i.found)}</p>` : ''}
      ${i.status === 'suggested' ? '' : `<p class="hook" style="margin-top:12px">„${h(i.hook)}“</p>`}
      <p${i.found ? '' : ' class="lead"'}>${h(i.idea)}</p>
      ${i.storyLine ? `<p class="small" style="margin-top:6px"><b>${h(i.storyLine)}</b></p>` : ''}
    </section>
    ${i.status === 'suggested' ? pitchSection(i) : ''}
    ${i.status === 'story' ? '<section class="sec card"><b>Für deine Story freigegeben.</b><p class="small" style="margin:6px 0 0">Das Material trägt keinen eigenen Beitrag, ist aber schön für eine Story. Du findest die Aufnahmen in der Story unten – einfach in Instagram als Story posten.</p></section>' : ''}
    <dl class="facts">
      <div><dt>Strategische Begründung</dt><dd>${h(i.rationale)}</dd></div>
      <div><dt>Zielgruppe</dt><dd>${h(i.audience)}</dd></div>
      <div><dt>Mehrwert</dt><dd>${h(i.value)}</dd></div>
      ${i.filter ? `<div><dt>Content-Filter</dt><dd><b>${['mehrwert', 'perspektive', 'visuell', 'payoff', 'stimme'].reduce((a, k) => a + (i.filter[k] || 0), 0)}/10</b> · ${{ reel: 'wird Reel', carousel: 'wird Carousel', story: 'eher als Story', archiv: 'bleibt im Archiv' }[i.decision] || ''}<div class="small" style="margin-top:4px">Mehrwert ${i.filter.mehrwert} · Perspektive ${i.filter.perspektive} · Visuell ${i.filter.visuell} · Payoff ${i.filter.payoff} · Stimme ${i.filter.stimme}</div>${i.storyLine ? `<div class="small" style="margin-top:4px">${h(i.storyLine)}</div>` : ''}${i.why ? `<div class="small">${h(i.why)}</div>` : ''}</dd></div>` : ''}
      <div><dt>Reichweitenpotenzial</dt><dd><div class="row">${meter(i.reachPotential)}<b>${i.reachPotential}/10</b></div><div class="small" style="margin-top:4px">${h(i.reachReason)}</div></dd></div>
      <div><dt>Empfohlener Zeitpunkt</dt><dd>${h(fmtDate(i.plannedDate || i.recommendedDate))}, ${h(i.plannedTime || i.recommendedTime)}<div class="small">${h(i.timingReason)}</div></dd></div>
      ${i.seasonalHook ? `<div><dt>Anlass</dt><dd>${h(i.seasonalHook)}</dd></div>` : ''}
      <div><dt>Material</dt><dd>${i.stories.map((s) => h(s.title)).join(', ')}</dd></div>
    </dl>
    ${i.status === 'suggested' ? `<div class="stack sec">
      <button class="btn primary block" id="approve">Ja, so umsetzen</button>
      <div class="actions two"><button class="btn soft" id="plan">Mit Termin freigeben</button><button class="btn ghost" id="discard">Passt nicht</button></div>
      <p class="small">Nach deinem Ja plant das Team den Beitrag ein und produziert ihn beim nächsten Studio-Lauf. Vorher wird nichts erstellt.</p></div>`
    : i.status === 'planned' ? '<div class="stack sec"><button class="btn soft block" id="move">Termin ändern</button></div>' : ''}`, { back: '#/radar' });
  const pick = (title, cb) => sheet(`<h2>${title}</h2><div class="row" style="margin-top:14px"><input type="date" id="d" value="${i.plannedDate || i.recommendedDate}"><input type="time" id="t" value="${i.plannedTime || i.recommendedTime || '18:30'}" style="max-width:130px"></div><button class="btn primary block" id="ok" style="margin-top:14px">Übernehmen</button>`, (el, close) => {
    $('#ok', el).onclick = async () => { await cb($('#d', el).value, $('#t', el).value); close(); };
  });
  // pitch: hook + format choice
  let hookChoice = i.hook, formatChoice = i.format, custom = false;
  document.querySelectorAll('.pitchhook').forEach((b) => b.addEventListener('click', () => {
    hookChoice = b.dataset.hook; custom = false;
    document.querySelectorAll('.pitchhook').forEach((x) => { const on = x === b; x.style.borderColor = on ? 'var(--raspberry)' : 'transparent'; x.querySelector('.dotsel').style.background = on ? 'var(--raspberry)' : 'transparent'; x.querySelector('.dotsel').textContent = on ? '✓' : ''; });
  }));
  document.querySelectorAll('.pitchfmt').forEach((b) => b.addEventListener('click', () => {
    formatChoice = b.dataset.fmt;
    document.querySelectorAll('.pitchfmt').forEach((x) => x.classList.toggle('rasp', x === b));
  }));
  $('#ownPitchHook')?.addEventListener('click', () => sheet('<h2>Eigener Hook</h2><textarea id="hk" maxlength="140" placeholder="z. B. Wenn Weihnachten ein Ort wäre …"></textarea><button class="btn primary block" id="ok" style="margin-top:12px">Übernehmen</button>', (el, close) => {
    $('#ok', el).onclick = () => { const v = $('#hk', el).value.trim(); if (!v) return; hookChoice = v; custom = true; $('#ownPitchShow').textContent = `Dein Hook: „${v}“`; document.querySelectorAll('.pitchhook').forEach((x) => { x.style.borderColor = 'transparent'; x.querySelector('.dotsel').style.background = 'transparent'; x.querySelector('.dotsel').textContent = ''; }); close(); };
  }));
  const approve = async (extra = {}) => {
    await api(`/api/ideas/${i.id}/approve`, { body: { hook: hookChoice, format: formatChoice, custom, note: $('#pitchNote')?.value.trim() || '', ...extra } });
    toast(formatChoice === 'story' ? 'Als Story-Material freigegeben' : 'Freigegeben – das Team plant und produziert den Beitrag.');
    viewIdea(i.id);
  };
  $('#approve')?.addEventListener('click', () => approve());
  $('#plan')?.addEventListener('click', () => pick('Wann soll der Beitrag erscheinen?', async (date, time) => approve({ date, time })));
  $('#move')?.addEventListener('click', () => pick('Neuer Termin', async (date, time) => { await api(`/api/ideas/${i.id}/move`, { body: { date, time } }); toast('Termin geändert'); viewIdea(i.id); }));
  $('#discard')?.addEventListener('click', () => sheet('<h2>Idee verwerfen</h2><p class="small">Optional: Warum passt sie nicht? Das Team lernt daraus.</p><textarea id="r" placeholder="z. B. zu werblich, Thema schon gezeigt …"></textarea><button class="btn dark block" id="ok" style="margin-top:12px">Verwerfen</button>', (el, close) => {
    $('#ok', el).onclick = async () => { await api(`/api/ideas/${i.id}/discard`, { body: { reason: $('#r', el).value } }); close(); toast('Verworfen'); location.hash = '#/radar'; };
  }));
}

// ----- Studio (In the making / Ready / Approved) -----
async function viewStudio(tab = 'ready') {
  loading();
  const posts = await api('/api/posts?status=in_making,revising,ready,approved,published');
  const groups = {
    making: posts.filter((p) => ['in_making', 'revising'].includes(p.status)),
    ready: posts.filter((p) => p.status === 'ready'),
    approved: posts.filter((p) => ['approved', 'published'].includes(p.status)),
  };
  badge.studio = groups.ready.length > 0;
  const labels = { making: 'In the making', ready: 'Ready to post', approved: 'Approved' };
  const list = groups[tab] || [];
  shell(`
    <section class="page-head"><div class="kicker">Studio</div><h1 style="margin-top:8px">${tab === 'making' ? 'Gerade in <em>Produktion</em>.' : tab === 'ready' ? 'Fertig für <em>dich</em>.' : 'Freigegeben & <em>archiviert</em>.'}</h1></section>
    <div class="seg">${Object.keys(labels).map((k) => `<a href="#/studio/${k}" class="${k === tab ? 'on' : ''}">${labels[k]}${groups[k].length ? `<span class="count">${groups[k].length}</span>` : ''}</a>`).join('')}</div>
    ${!list.length ? `<div class="empty"><h3>${tab === 'making' ? 'Gerade läuft keine Produktion' : tab === 'ready' ? 'Nichts wartet auf dich' : 'Noch nichts freigegeben'}</h3><p>${tab === 'ready' ? 'Neue Beiträge erscheinen hier automatisch – du bekommst eine Benachrichtigung.' : ''}</p></div>` : ''}
    <div class="stack">${list.map((p) => tab === 'making'
      ? `<div class="card row"><span class="spinner" style="color:var(--apricot)"></span><div class="grow"><span class="kicker muted">${FORMAT[p.format]}</span><h3>${h(p.title)}</h3><div class="small">${h(p.step || STATUS[p.status])}${p.revisionRequest ? ` · „${h(p.revisionRequest)}“` : ''}</div></div></div>`
      : `<a class="card decision" href="#/post/${p.id}"><div class="cover${p.format === 'carousel' ? ' c45' : ''}">${p.cover ? `<img loading="lazy" src="${h(p.cover)}" alt="">` : ''}</div>
        <div class="body"><span class="kicker muted">${FORMAT[p.format]} · ${STATUS[p.status]}</span><h3>${h(p.title)}</h3><p class="hook" style="font-size:15px;margin:0">${h(p.hook)}</p>
        <span class="small" style="margin-top:auto">${p.status === 'published' ? `Veröffentlicht ${h(fmtShort(p.publishedAt))}` : p.publish?.date ? `Empfohlen: ${h(fmtShort(p.publish.date))}, ${h(p.publish.time)}` : ''}</span></div></a>`).join('')}</div>`);
}

async function viewPost(id) {
  loading();
  const p = await api(`/api/posts/${id}`);
  const media = p.format === 'reel'
    ? `<div class="player"><video src="${h(p.video)}" poster="${h(p.cover)}" controls playsinline preload="metadata"></video></div>`
    : `<div class="slides">${p.slides.map((s) => `<img src="${h(s)}" alt="" loading="lazy">`).join('')}</div>`;
  const ready = p.status === 'ready';
  const approved = p.status === 'approved';
  shell(`
    <section class="page-head" style="padding-top:6px">
      <div class="row between"><span class="kicker">${FORMAT[p.format]}${p.version > 1 ? ` · Version ${p.version}` : ''}${p.assets?.duration ? ` · ${Math.round(p.assets.duration)} s` : ''}</span><span class="chip ${approved ? 'ok' : p.status === 'published' ? 'rasp' : ''}">${STATUS[p.status]}</span></div>
      <h1 style="margin:8px 0 16px;font-size:32px">${h(p.title)}</h1>
      ${media}
      ${p.error ? `<p class="small" style="color:var(--raspberry)">${h(p.error)}</p>` : ''}
    </section>

    ${ready && (p.hookPending || p.recaptionPending || p.rerender) ? `<p class="sec card small" style="margin-top:18px">${p.hookPending ? 'Neuer Hook gewählt' : p.recaptionPending ? 'Neue Caption angefragt' : 'Wird mit geschützten Gesichtern neu erstellt'} – die neue Version kommt mit dem nächsten Studio-Lauf. Danach kannst du freigeben.</p>` : ""}
    ${ready && !p.hookPending && !p.recaptionPending && !p.rerender ? `<div class="actions sec" style="margin-top:18px"><button class="btn primary" id="approve">Freigeben</button><button class="btn soft" id="revise">Überarbeiten</button><button class="btn ghost" id="discard">Verwerfen</button></div>` : ''}
    ${approved ? `<section class="sec card stack" style="margin-top:18px"><span class="kicker">Veröffentlichen</span>
      <p class="small" style="margin:0">So geht’s: Caption kopieren, ${p.format === 'reel' ? 'Video' : 'Slides'} über „Sichern“ in deine Fotos legen und in Instagram posten. Dort kannst du auch die empfohlene Musik wählen.</p>
      <div class="actions two"><button class="btn primary" id="share">${p.format === 'reel' ? 'Video sichern' : `${p.slides.length} Slides sichern`}</button><button class="btn soft" id="copy">Caption kopieren</button></div>
      ${p.format === 'reel' && p.cover ? '<button class="chip" id="shareCover">Cover sichern</button>' : ''}
      <button class="btn ghost block" id="posted">Ich habe es selbst gepostet</button></section>` : ''}
    ${p.status === 'published' && p.permalink ? `<a class="btn soft block sec" href="${h(p.permalink)}" target="_blank" rel="noopener">Auf Instagram ansehen</a>` : ''}

    ${hookSection(p)}
    <section class="sec"><div class="sec-head"><span class="kicker">Caption</span>${ready && !p.recaptionPending ? '<button class="linkbtn" id="editCap">Bearbeiten</button>' : ''}</div><div class="caption-box" id="cap">${h(p.caption)}</div>
      ${['ready', 'approved'].includes(p.status) ? (p.recaptionPending ? '<p class="small" style="margin-top:8px">✍️ Neue Caption passend zum Hook kommt mit dem nächsten Studio-Lauf.</p>' : `<button class="btn soft block" id="recap" style="margin-top:10px">↻ Caption passend zum Hook neu schreiben</button>`) : ''}</section>
    <section class="sec"><div class="sec-head"><span class="kicker">Musik</span></div>
      <p style="margin:0"><b>${h(p.music?.mood)}</b> · ${h(p.music?.genre)} · ${h(p.music?.bpm)} BPM</p>
      <p class="small">${h(p.music?.reason)}</p>
      <div class="chips">${(p.music?.searchTerms || []).map((t) => `<span class="chip peach">🔍 ${h(t)}</span>`).join('')}</div>
      ${p.music?.examples?.length ? `<p class="small" style="margin-top:8px">Richtung: ${p.music.examples.map(h).join(' · ')}</p>` : ''}
    </section>
    <section class="sec"><div class="sec-head"><span class="kicker">Veröffentlichungsempfehlung</span></div>
      <p style="margin:0"><b>${p.publish?.date ? h(fmtDate(p.publish.date)) : ''}, ${h(p.publish?.time)}</b></p><p class="small">${h(p.publish?.reason)}</p></section>
    <dl class="facts sec">
      <div><dt>Idee & Strategie</dt><dd>${h(p.concept)}</dd></div>
      ${p.idea?.rationale ? `<div><dt>Warum dieser Beitrag</dt><dd>${h(p.idea.rationale)}</dd></div>` : ''}
      ${p.idea?.audience ? `<div><dt>Zielgruppe</dt><dd>${h(p.idea.audience)}</dd></div>` : ''}
      <div><dt>Schnitt & Gestaltung</dt><dd>${h(p.editorNotes)}</dd></div>
    </dl>
    ${p.media?.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Verwendetes Material</span></div><div class="grid3">${p.media.map((m) => `<div class="tile"><img loading="lazy" src="${h(m.thumb)}" alt="">${m.kind === 'video' ? '<span class="badge">Video</span>' : ''}</div>`).join('')}</div></section>` : ''}
    ${p.feedback?.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Verlauf</span></div><ul class="journal">${p.feedback.map((f) => `<li><time>${h(rel(f.at))}</time><span>${h({ approve: 'Freigegeben', revise: 'Überarbeitung', discard: 'Verworfen' }[f.action] || f.action)}${f.comment ? `: „${h(f.comment)}“` : ''}</span></li>`).join('')}</ul></section>` : ''}
  `, { back: '#/studio' });

  const pickHook = async (hook, custom) => {
    try { await api(`/api/posts/${p.id}/hook`, { method: 'PUT', body: { hook, custom } }); toast(hook === p.hook ? 'Bleibt so' : 'Gewählt – wird beim nächsten Studio-Lauf ins Video eingebaut'); viewPost(p.id); } catch (e) { toast(e.message); }
  };
  $('#recap')?.addEventListener('click', async (e) => { e.currentTarget.disabled = true; try { await api(`/api/posts/${p.id}/recaption`, { body: {} }); toast('Kommt mit dem nächsten Studio-Lauf'); viewPost(p.id); } catch (err) { toast(err.message); e.currentTarget.disabled = false; } });
  document.querySelectorAll('[data-hook]').forEach((b) => b.addEventListener('click', () => pickHook(b.dataset.hook, false)));
  $('#ownHook')?.addEventListener('click', () => sheet(`<h2>Eigener Hook</h2><p class="small">Kurz und in 1–2 Sekunden lesbar, z. B. „Wer Schokolade liebt, ist hier richtig“.</p>
    <textarea id="c" maxlength="140" style="min-height:90px" placeholder="Dein Hook …"></textarea>
    <div class="row" style="margin-top:8px"><button class="rec" id="hMic" type="button" aria-label="Diktieren">${I.mic}</button><span class="small grow" id="hInfo"></span></div>
    <button class="btn primary block" id="ok" style="margin-top:12px">Diesen Hook verwenden</button>`, (el, close) => {
    attachDictation($('#hMic', el), $('#c', el), $('#hInfo', el));
    $('#ok', el).onclick = async () => { const v = $('#c', el).value.trim(); if (!v) return toast('Bitte einen Hook eingeben'); close(); await pickHook(v, true); };
  }));

  let caption = p.caption;
  $('#editCap')?.addEventListener('click', () => sheet(`<h2>Caption bearbeiten</h2><textarea id="c" style="min-height:300px;margin-top:12px">${h(caption)}</textarea><button class="btn primary block" id="ok" style="margin-top:12px">Übernehmen</button>`, (el, close) => {
    $('#ok', el).onclick = () => { caption = $('#c', el).value; $('#cap').textContent = caption; close(); toast('Wird mit der Freigabe gespeichert'); };
  }));
  $('#approve')?.addEventListener('click', async (e) => { e.currentTarget.disabled = true; try { await api(`/api/posts/${p.id}/approve`, { body: { caption } }); toast('Freigegeben ✓'); viewPost(p.id); } catch (err) { toast(err.message); e.currentTarget.disabled = false; } });
  $('#revise')?.addEventListener('click', () => sheet('<h2>Was soll anders werden?</h2><p class="small">Ganz normal formulieren – z. B. „Hook ruhiger“, „mehr Details vom Druck“, „Caption kürzer“. Das Team überarbeitet und merkt sich, was dir wichtig ist.</p><textarea id="c" placeholder="Dein Feedback …"></textarea><button class="btn primary block" id="ok" style="margin-top:12px">Überarbeiten lassen</button>', (el, close) => {
    $('#ok', el).onclick = async () => { try { await api(`/api/posts/${p.id}/revise`, { body: { comment: $('#c', el).value } }); close(); toast('Geht zurück in die Produktion'); location.hash = '#/studio/making'; } catch (e) { toast(e.message); } };
  }));
  $('#discard')?.addEventListener('click', () => sheet('<h2>Beitrag verwerfen</h2><p class="small">Optional: Warum? Das hilft dem Team.</p><textarea id="c"></textarea><button class="btn dark block" id="ok" style="margin-top:12px">Verwerfen</button>', (el, close) => {
    $('#ok', el).onclick = async () => { await api(`/api/posts/${p.id}/discard`, { body: { reason: $('#c', el).value } }); close(); toast('Verworfen'); location.hash = '#/studio'; };
  }));
  $('#copy')?.addEventListener('click', async () => { await navigator.clipboard.writeText(p.caption); toast('Caption kopiert'); });
  $('#posted')?.addEventListener('click', async () => { await api(`/api/posts/${p.id}/posted`, { body: {} }); toast('Als veröffentlicht markiert'); viewPost(p.id); });
  $('#share')?.addEventListener('click', (e) => shareFiles(e.currentTarget, p.format === 'reel' ? [p.video] : p.slides, p.title));
  $('#shareCover')?.addEventListener('click', (e) => shareFiles(e.currentTarget, [p.cover], `${p.title} Cover`));
}

function pitchSection(i) {
  const opts = [...new Set([i.hook, ...(i.hookOptions || [])].filter(Boolean))];
  return `<section class="sec"><div class="sec-head"><span class="kicker">Welcher Hook?</span></div>
    <div class="stack" style="gap:8px">${opts.map((o, n) => `<button class="card pitchhook" data-hook="${h(o)}" style="text-align:left;display:flex;gap:12px;align-items:center;width:100%;border:2px solid ${n === 0 ? 'var(--raspberry)' : 'transparent'};cursor:pointer">
      <span class="dotsel" style="width:22px;height:22px;border-radius:50%;flex:none;border:2px solid var(--raspberry);display:grid;place-items:center;color:#fff;background:${n === 0 ? 'var(--raspberry)' : 'transparent'};font-size:13px">${n === 0 ? '✓' : ''}</span>
      <span class="hook grow" style="font-size:18px">${h(o)}</span></button>`).join('')}</div>
    <button class="btn soft block" id="ownPitchHook" style="margin-top:10px">＋ Eigenen Hook schreiben</button><p class="small" id="ownPitchShow" style="margin-top:6px"></p>
    <div class="sec-head" style="margin-top:16px"><span class="kicker">Als was?</span></div>
    <div class="chips">${['reel', 'carousel', 'story'].map((f) => `<button class="chip pitchfmt ${f === i.format ? 'rasp' : ''}" data-fmt="${f}">${FORMAT[f]}</button>`).join('')}</div>
    <div class="sec-head" style="margin-top:16px"><span class="kicker">Anmerkung fürs Team (optional)</span></div>
    <textarea id="pitchNote" placeholder="z. B. mit dem Foto, wo ich so glücklich schaue, enden"></textarea>
  </section>`;
}

function hookSection(p) {
  const editable = ['ready', 'approved'].includes(p.status);
  const opts = [...new Set([p.hook, ...(p.hookOptions || []), ...(p.hookPending ? [p.hookPending] : [])].filter(Boolean))];
  if (!editable) return `<section class="sec"><div class="sec-head"><span class="kicker">Hook</span></div><p class="hook" style="margin:0">${h(p.hook)}</p></section>`;
  const chosen = p.hookPending || p.hook;
  return `<section class="sec"><div class="sec-head"><span class="kicker">Hook${opts.length > 1 ? ' · wähle deinen Favoriten' : ''}</span></div>
    <div class="stack" style="gap:8px">${opts.map((o) => {
      const on = o === chosen;
      const tag = o === p.hook ? (p.hookPending ? 'im Video – wird ersetzt' : 'im Video') : (o === p.hookPending ? 'wird eingebaut' : '');
      return `<button class="card hookopt" data-hook="${h(o)}" style="text-align:left;display:flex;gap:12px;align-items:center;width:100%;border:2px solid ${on ? 'var(--raspberry)' : 'transparent'};cursor:pointer">
        <span style="width:22px;height:22px;border-radius:50%;flex:none;border:2px solid var(--raspberry);display:grid;place-items:center;color:#fff;background:${on ? 'var(--raspberry)' : 'transparent'};font-size:13px">${on ? '✓' : ''}</span>
        <span class="grow"><span class="hook" style="font-size:18px;display:block">${h(o)}</span>${tag ? `<span class="small">${tag}</span>` : ''}</span></button>`;
    }).join('')}</div>
    <button class="btn soft block" id="ownHook" style="margin-top:10px">＋ Eigenen Hook schreiben</button>
    ${p.hookPending ? '<p class="small" style="margin-top:8px">Der neue Hook wird beim nächsten Studio-Lauf ins Video und in die erste Caption-Zeile eingebaut – ohne Zusatzkosten. Danach gibst du die neue Version frei.</p>' : '<p class="small" style="margin-top:8px">Tippe auf einen Vorschlag, um ihn ins Video zu übernehmen.</p>'}
  </section>`;
}

// Save rendered files to the iPhone (share sheet → "Video sichern" / "Bilder sichern").
async function shareFiles(btn, urls, title) {
  const label = btn.textContent;
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> lädt …';
  try {
    const files = [];
    for (const [i, u] of urls.entries()) {
      const blob = await (await fetch(u)).blob();
      const ext = blob.type.includes('mp4') ? 'mp4' : 'jpg';
      files.push(new File([blob], `${title.replace(/[^\wäöüÄÖÜß -]+/g, '').trim() || 'beitrag'}${urls.length > 1 ? `-${i + 1}` : ''}.${ext}`, { type: blob.type || (ext === 'mp4' ? 'video/mp4' : 'image/jpeg') }));
    }
    if (navigator.canShare?.({ files })) await navigator.share({ files });
    else for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
  } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
  btn.disabled = false; btn.textContent = label;
}

// ----- Calendar -----
async function viewCalendar() {
  loading();
  const c = await api('/api/calendar');
  const byDay = {};
  const add = (date, item) => { (byDay[date] ||= []).push(item); };
  c.events.forEach((e) => add(e.date, { type: 'event', ...e }));
  c.ideas.forEach((i) => add(i.plannedDate, { type: 'idea', ...i }));
  c.published.forEach((p) => add(p.publishedAt.slice(0, 10), { type: 'published', ...p }));
  const days = [];
  const start = new Date(c.from);
  for (let k = 0; k < 42; k++) days.push(isoDay(new Date(start.getTime() + k * 86400000)));
  const today = isoDay();
  let lastWeek = null;
  const week = (d) => { const x = new Date(d); const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return isoDay(x); };
  const planned = c.ideas.length;
  shell(`
    <section class="page-head"><div class="kicker">Redaktionsplan</div><h1 style="margin-top:8px">Die nächsten <em>sechs Wochen</em>.</h1>
    <p class="lead">${planned ? `${planned} Beiträge eingeplant. ` : ''}Das Studio pflegt den Plan selbst: saisonale Anlässe, Abwechslung der Themen und ein ruhiger Rhythmus.</p></section>
    <div class="agenda">${days.filter((d) => byDay[d] || d === today).map((d) => {
      const wk = week(d);
      const head = wk !== lastWeek ? `<div class="week">Woche ab ${h(fmtDate(wk, { day: 'numeric', month: 'long' }))}</div>` : '';
      lastWeek = wk;
      return `${head}<div class="day${d === today ? ' today' : ''}"><div class="date"><b>${new Date(d).getDate()}</b><span>${h(fmtDate(d, { weekday: 'short' }))}</span></div><div>
        ${(byDay[d] || []).map((x) => x.type === 'event' ? `<div class="event">◆ ${h(x.name)}</div>`
          : x.type === 'idea' ? `<a class="entry" href="${x.postId && ['ready', 'approved'].includes(x.status) ? `#/post/${x.postId}` : `#/radar/${x.id}`}">${x.thumbs?.[0] ? `<img src="${h(x.thumbs[0])}" alt="">` : '<img alt="">'}<div class="grow"><div style="font-family:var(--serif);font-size:16px;line-height:1.25">${h(x.title)}</div><div class="small">${FORMAT[x.format]} · ${h(x.plannedTime || '')} · <span style="color:${x.status === 'approved' ? 'var(--ok)' : x.status === 'ready' ? 'var(--raspberry)' : 'inherit'}">${STATUS[x.status]}</span></div></div></a>`
            : `<a class="entry" href="#/post/${x.id}">${x.cover ? `<img src="${h(x.cover)}" alt="">` : ''}<div class="grow"><div style="font-family:var(--serif);font-size:16px">${h(x.title)}</div><div class="small">Veröffentlicht</div></div></a>`).join('') || '<span class="small">Heute</span>'}
      </div></div>`;
    }).join('')}</div>`);
}

// ----- More -----
function viewMore() {
  const items = [
    ['#/calendar', 'Kalender', 'Redaktionsplan der nächsten sechs Wochen'],
    ['#/stories', 'Stories', 'Zusammengehörige Aufnahmen – selbst zuordnen'],
    ['#/library', 'Content Library', 'Alle Medien, automatisch verschlagwortet und gruppiert'],
    ['#/insights', 'Insights', 'Performance, Learnings und Wachstum'],
    ['#/ideas', 'Little Ideas', 'Spontane Gedanken und Sprachnotizen'],
    ['#/assistant', 'Creative Assistant', 'Frag dein Team – Antwort beim nächsten Studio-Lauf'],
    ['#/settings', 'Einstellungen', 'Marke, Import, Instagram, Benachrichtigungen, Verbindung'],
  ];
  shell(`<section class="page-head"><div class="kicker">Studio</div><h1 style="margin-top:8px">Alles an <em>einem</em> Ort.</h1></section>
    <div class="menu sec">${items.map(([href, t, d]) => `<a href="${href}"><div><h3>${t}</h3><p>${d}</p></div>${I.chev}</a>`).join('')}</div>`);
}

// ----- Uploads -----
const STATE_COLOR = { used: 'var(--raspberry)', free: 'var(--ink-3, #8a7a80)', locked: '#2B2024', work: 'var(--apricot)', error: '#b00020', excluded: '#8a7a80' };
async function viewUploads(params) {
  loading();
  const d = await api('/api/uploads');
  const mode = params.get('v') === 'datum' ? 'datum' : 'thema';
  const head = `
    <section class="page-head"><div class="kicker">Meine Uploads</div><h1 style="margin-top:8px">${d.summary.total} <em>hochgeladen</em>.</h1>
      <p class="small" style="margin:6px 0 0">${d.summary.used} verwendet · ${d.summary.free} noch frei · ${d.summary.locked} gesperrt${d.summary.work ? ` · ${d.summary.work} in Arbeit` : ''}</p></section>
    <div class="seg"><a href="#/uploads" class="${mode === 'thema' ? 'on' : ''}">Nach Thema</a><a href="#/uploads?v=datum" class="${mode === 'datum' ? 'on' : ''}">Nach Datum</a></div>
    ${d.waiting.length ? `<section class="sec card"><b>✓ ${d.waiting.length} ${d.waiting.length === 1 ? 'Datei' : 'Dateien'} angekommen</b><div class="small">Werden beim nächsten Studio-Lauf gesichtet${d.run?.schedule ? ` (${h(d.run.schedule)})` : ''}: ${d.waiting.slice(0, 6).map(h).join(', ')}${d.waiting.length > 6 ? ' …' : ''}</div></section>` : ''}`;
  if (mode === 'datum') return uploadsByDate(d, params, head);

  const groups = new Map(d.stories.map((st) => [st.id, { ...st, items: [] }]));
  const loose = [];
  const work = [];
  for (const i of d.items) {
    if (i.state === 'work' || i.state === 'error') work.push(i);
    else if (i.story && groups.has(i.story.id)) groups.get(i.story.id).items.push(i);
    else loose.push(i);
  }
  const tile = (i) => `<button class="btile st-${i.state}" data-id="${i.id}" aria-label="${h(i.description || 'Aufnahme')}">${i.thumb ? `<img src="${h(i.thumb)}" alt="" loading="lazy" draggable="false">` : ''}${i.kind === 'video' ? `<span class="bvid">${i.duration ? `${Math.round(i.duration)} s` : '▶'}</span>` : ''}${i.state === 'used' ? '<span class="bmark used">✓</span>' : i.state === 'locked' ? '<span class="bmark">🔒</span>' : ''}${i.lisaNote ? '<span class="bnote">📝</span>' : ''}</button>`;
  const postChip = (p) => `<a class="chip ${p.postId ? 'rasp' : ''}" style="text-decoration:none" href="${p.postId ? `#/post/${p.postId}` : `#/radar/${p.ideaId}`}">${FORMAT[p.format] || ''} · ${h(p.title)} · ${h(STATUS[p.status] || p.status)}</a>`;
  const group = (g) => `<section class="bgroup" data-drop="${g.id}">
      <div class="row between" style="gap:10px;align-items:flex-start"><div class="grow" style="min-width:0"><b class="btitle">${h(g.title)}</b>
        <div class="small">${g.items.length} ${g.items.length === 1 ? 'Aufnahme' : 'Aufnahmen'}${g.start ? ` · ${h(fmtShort(g.start))}` : ''}${g.place ? ` · ${h(g.place)}` : ''}</div></div>
        <button class="btn soft sm bnote-btn" data-sid="${g.id}">${g.lisaNote ? '📝 Notiz' : '＋ Notiz'}</button></div>
      ${g.lisaNote ? `<p class="bquote">„${h(g.lisaNote)}“</p>` : ''}
      ${g.posts.length ? `<div class="chips" style="margin-top:8px">${g.posts.map(postChip).join('')}</div>` : ''}
      ${g.posts.filter((p) => p.postId && p.fresh && ['ready', 'approved'].includes(p.status)).map((p) => `<button class="btn primary sm block brecut" data-post="${p.postId}" data-title="${h(p.title)}" style="margin-top:10px">${p.fresh} neue ${p.fresh === 1 ? 'Aufnahme' : 'Aufnahmen'} einbauen – neu schneiden</button>`).join('')}
      <div class="bgrid">${g.items.map(tile).join('')}</div>
    </section>`;
  const list = [...groups.values()].filter((g) => g.items.length);
  shell(`${head}
    <p class="small bhint">Ein Bild <b>gedrückt halten</b> und auf eine andere Story ziehen, um es dorthin zu schieben. <b>Antippen</b> für Details und deine Notiz.</p>
    <div id="board">
      ${work.length ? `<section class="bgroup nodrop"><b class="btitle">Wird gesichtet</b><div class="small">Wird beim nächsten Studio-Lauf einer Story zugeordnet – du kannst es auch jetzt schon verschieben.</div><div class="bgrid">${work.map(tile).join('')}</div></section>` : ''}
      ${list.map(group).join('')}
      ${loose.length ? `<section class="bgroup nodrop"><b class="btitle">Noch ohne Story</b><div class="bgrid">${loose.map(tile).join('')}</div></section>` : ''}
      <section class="bgroup bnew" data-drop="new"><b class="btitle">＋ Neue Story</b><div class="small">Hierher ziehen, um eine neue Story anzulegen.</div></section>
    </div>
    ${!d.items.length ? '<div class="empty"><h3>Noch nichts hier</h3><p>Tippe oben rechts auf +, um Fotos und Videos hochzuladen.</p></div>' : ''}`);

  const board = $('#board');
  const titleOf = (sid) => groups.get(sid)?.title || 'Story';
  const moveTo = async (mediaId, sid, title) => {
    try {
      await api(`/api/media/${mediaId}/story`, { method: 'PUT', body: { storyId: sid, title } });
      const g = groups.get(sid);
      const p = g?.posts.find((x) => x.postId && ['ready', 'approved'].includes(x.status));
      if (p) {
        sheet(`<h2>In „${h(g.title)}“ verschoben</h2><p class="small" style="margin-top:6px">Soll ${FORMAT[p.format] === 'Reel' ? 'das Reel' : 'der Beitrag'} „${h(p.title)}“ mit dieser Aufnahme neu geschnitten werden? Die jetzige Version bleibt im Verlauf.</p>
          <button class="btn primary block" id="yes" style="margin-top:14px">Ja, neu schneiden</button><button class="btn ghost block" id="no" style="margin-top:8px">Nur zuordnen</button>`, (el, close) => {
          $('#yes', el).onclick = async () => { await recut(p.postId); close(); viewUploads(params); };
          $('#no', el).onclick = () => { close(); toast('Zugeordnet'); viewUploads(params); };
        });
      } else { toast(`In „${sid === 'new' ? title : titleOf(sid)}“ verschoben`); viewUploads(params); }
    } catch (e) { toast(e.message); }
  };
  const recut = async (postId) => {
    try {
      await api(`/api/posts/${postId}/revise`, { method: 'POST', body: { comment: 'Neu zugeordnete Aufnahmen aus der Story einbauen. Jede Aufnahme nur einmal verwenden.' } });
      toast('Wird beim nächsten Studio-Lauf neu geschnitten');
    } catch (e) { toast(e.message); }
  };
  enableBoardDrag(board, (mediaId, sid) => {
    if (sid === 'new') {
      sheet(`<h2>Neue Story</h2><input id="nt" placeholder="z. B. Schoko-Hotel" style="margin-top:12px"><button class="btn primary block" id="ok" style="margin-top:12px">Anlegen & verschieben</button>`, (el, close) => {
        $('#nt', el).focus();
        $('#ok', el).onclick = () => { const t = $('#nt', el).value.trim(); if (!t) return toast('Bitte einen Namen eingeben'); close(); moveTo(mediaId, 'new', t); };
      });
    } else moveTo(mediaId, sid);
  }, (mediaId) => mediaSheet(mediaId));
  $$('.brecut').forEach((b) => { b.onclick = async () => { await recut(b.dataset.post); viewUploads(params); }; });
  $$('.bnote-btn').forEach((b) => { b.onclick = () => storyNote(b.dataset.sid, groups.get(b.dataset.sid), () => viewUploads(params)); });
}

function storyNote(sid, g, done) {
  sheet(`<h2>Notiz zu „${h(g.title)}“</h2><p class="small" style="margin-top:6px">Was war besonders, was soll in Reel und Caption vorkommen? Das Team nutzt es beim nächsten Studio-Lauf.</p>
    <textarea id="sn" style="min-height:120px;margin-top:10px" placeholder="z. B. Unser Lieblingshotel – die Schoko-Tapete war das Highlight.">${h(g.lisaNote)}</textarea>
    <div class="row" style="margin-top:6px"><button class="rec" id="snMic" type="button" aria-label="Diktieren">${I.mic}</button><span class="small grow" id="snInfo"></span><button class="btn primary sm" id="snOk">Speichern</button></div>`, (el, close) => {
    attachDictation($('#snMic', el), $('#sn', el), $('#snInfo', el));
    $('#snOk', el).onclick = async () => { try { await api(`/api/stories/${sid}/note`, { method: 'PUT', body: { text: $('#sn', el).value } }); close(); toast('Notiz gespeichert'); done?.(); } catch (e) { toast(e.message); } };
  });
}

/** Long-press (touch) or press-and-move (mouse) a .btile and drop it on a [data-drop] group. */
function enableBoardDrag(root, onDrop, onTap) {
  let timer = null; let drag = null; let sx = 0; let sy = 0; let lastY = 0; let raf = 0; let suppressClick = false;
  const cancel = () => { clearTimeout(timer); timer = null; };
  const targetAt = (x, y) => { drag.ghost.style.visibility = 'hidden'; const el = document.elementFromPoint(x, y); drag.ghost.style.visibility = ''; return el?.closest('[data-drop]') || null; };
  const scrollLoop = () => { if (!drag) return; if (lastY < 90) window.scrollBy(0, -10); else if (lastY > window.innerHeight - 120) window.scrollBy(0, 10); raf = requestAnimationFrame(scrollLoop); };
  const begin = (tile, x, y) => {
    navigator.vibrate?.(12);
    const r = tile.getBoundingClientRect();
    const g = tile.cloneNode(true); g.className = 'btile drag-ghost';
    Object.assign(g.style, { width: `${r.width}px`, height: `${r.height}px`, left: `${x - r.width / 2}px`, top: `${y - r.height / 2}px` });
    document.body.appendChild(g);
    tile.classList.add('dragging'); root.classList.add('is-dragging');
    drag = { tile, ghost: g, over: null, w: r.width, h: r.height, from: tile.closest('[data-drop]')?.dataset.drop };
    lastY = y; raf = requestAnimationFrame(scrollLoop);
  };
  const move = (x, y) => {
    lastY = y;
    drag.ghost.style.left = `${x - drag.w / 2}px`; drag.ghost.style.top = `${y - drag.h / 2}px`;
    const t = targetAt(x, y);
    if (t !== drag.over) { drag.over?.classList.remove('drop-over'); if (t && t.dataset.drop !== drag.from) t.classList.add('drop-over'); drag.over = t; }
  };
  const end = (drop) => {
    cancelAnimationFrame(raf);
    const { tile, ghost, over, from } = drag; drag = null;
    ghost.remove(); tile.classList.remove('dragging'); root.classList.remove('is-dragging'); over?.classList.remove('drop-over');
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 400);
    if (drop && over && over.dataset.drop !== from) onDrop(tile.dataset.id, over.dataset.drop);
  };
  root.addEventListener('touchstart', (e) => {
    const tile = e.target.closest('.btile'); if (!tile || e.touches.length > 1) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    cancel(); timer = setTimeout(() => { timer = null; begin(tile, sx, sy); }, 380);
  }, { passive: true });
  root.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (drag) { e.preventDefault(); move(t.clientX, t.clientY); } else if (timer && Math.hypot(t.clientX - sx, t.clientY - sy) > 8) cancel();
  }, { passive: false });
  root.addEventListener('touchend', (e) => { cancel(); if (drag) { e.preventDefault(); end(true); } });
  root.addEventListener('touchcancel', () => { cancel(); if (drag) end(false); });
  root.addEventListener('contextmenu', (e) => { if (e.target.closest('.btile')) e.preventDefault(); });
  // mouse (desktop): press and move
  root.addEventListener('mousedown', (e) => {
    const tile = e.target.closest('.btile'); if (!tile || e.button !== 0) return;
    e.preventDefault(); sx = e.clientX; sy = e.clientY;
    const mm = (ev) => { if (!drag && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) begin(tile, ev.clientX, ev.clientY); if (drag) move(ev.clientX, ev.clientY); };
    const mu = () => { document.removeEventListener('mousemove', mm); document.removeEventListener('mouseup', mu); if (drag) end(true); };
    document.addEventListener('mousemove', mm); document.addEventListener('mouseup', mu);
  });
  root.addEventListener('click', (e) => { const tile = e.target.closest('.btile'); if (!tile) return; if (suppressClick || drag) return; onTap(tile.dataset.id); });
}

function uploadsByDate(d, params, head) {
  const filter = params.get('f') || 'all';
  const F = { all: 'Alle', used: `Verwendet (${d.summary.used})`, free: `Ungenutzt (${d.summary.free})`, locked: `Gesperrt (${d.summary.locked})`, work: `In Arbeit (${d.summary.work})` };
  const list = d.items.filter((i) => filter === 'all' || i.state === filter);
  const byDay = {};
  for (const i of list) (byDay[(i.uploadedAt || '').slice(0, 10)] ||= []).push(i);
  shell(`${head}
    <div class="chips" style="margin:0 0 14px">${Object.entries(F).map(([k, v]) => `<a class="chip ${k === filter ? 'rasp' : ''}" href="#/uploads?v=datum&f=${k}" style="text-decoration:none">${v}</a>`).join('')}</div>
    ${Object.entries(byDay).map(([day, items]) => `<section class="sec"><div class="sec-head"><span class="kicker">${day ? h(fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' })) : 'Früher'}</span><span class="small">${items.length}</span></div>
      <div class="stack" style="gap:8px">${items.map((i) => `<button class="card row up-item" data-id="${i.id}" style="width:100%;text-align:left;gap:12px;padding:10px;cursor:pointer;border:0">
        <div style="width:64px;height:64px;border-radius:10px;overflow:hidden;flex:none;background:var(--linen-2);position:relative">${i.thumb ? `<img src="${h(i.thumb)}" alt="" style="width:100%;height:100%;object-fit:cover">` : ''}${i.kind === 'video' ? '<span class="badge" style="font-size:10px">Video</span>' : ''}</div>
        <div class="grow" style="min-width:0"><div style="font-weight:600;color:${STATE_COLOR[i.state]}">${h(i.stateLabel)}</div>
          <div class="small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${i.usedIn.length ? i.usedIn.map((p) => `„${h(p.title)}“`).join(', ') : i.story ? `Story: ${h(i.story.title)}` : h(i.description || '')}</div>
          ${i.usedIn.length && i.story ? `<div class="small" style="opacity:.75">Story: ${h(i.story.title)}</div>` : ''}${i.lisaNote ? '<div class="small">📝 mit deiner Notiz</div>' : ''}</div>${I.chev}</button>`).join('')}</div></section>`).join('') || '<div class="empty"><h3>Nichts in diesem Filter</h3></div>'}`);
  $$('.up-item').forEach((b) => { b.onclick = () => mediaSheet(b.dataset.id); });
}

// ----- Stories -----
async function viewStories() {
  loading();
  const list = await api('/api/stories');
  shell(`<section class="page-head"><div class="kicker">Stories</div><h1 style="margin-top:8px">${list.length} <em>Stories</em>.</h1><p class="small">Das Team gruppiert deine Aufnahmen automatisch. Passt etwas nicht, öffne das Foto oder Video und tippe bei „Story“ auf <b>Ändern</b>.</p></section>
    <div class="stack sec" style="gap:10px">${list.map((s) => `<a class="card row" href="#/story/${s.id}" style="text-decoration:none;color:inherit;gap:12px">${mosaic(s.thumbs)}<div class="grow"><b style="font-family:var(--serif);font-weight:500;font-size:19px">${h(s.title)}</b><div class="small">${s.count} ${s.count === 1 ? 'Aufnahme' : 'Aufnahmen'}${s.start ? ` · ${h(fmtShort(s.start))}` : ''}${s.place ? ` · ${h(s.place)}` : ''}</div></div>${I.chev}</a>`).join('')}</div>`, { back: '#/more' });
}

async function viewStory(id) {
  loading();
  const s = await api(`/api/stories/${id}`);
  shell(`<section class="page-head"><div class="kicker">Story</div><h1 style="margin-top:8px">${h(s.title || 'Neue Story')}</h1><p class="small">${s.media.length} Aufnahmen${s.place ? ` · ${h(s.place)}` : ''} · <button class="linkbtn" id="ren">Umbenennen</button></p></section>
    ${s.ideas.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Daraus entsteht</span></div><div class="chips">${s.ideas.map((i) => `<a class="chip ${i.postId ? 'rasp' : ''}" style="text-decoration:none" href="${i.postId ? `#/post/${i.postId}` : '#/radar'}">${h(i.title)}</a>`).join('')}</div></section>` : ''}
    <section class="sec"><div class="grid3">${s.media.map((m) => `<button class="tile${m.restricted || m.excluded ? ' dim' : ''}" data-id="${m.id}">${m.thumb ? `<img loading="lazy" src="${h(m.thumb)}" alt="">` : ''}${m.kind === 'video' ? `<span class="badge">${m.duration ? `${Math.round(m.duration)} s` : 'Video'}</span>` : ''}${m.restricted ? '<span class="lock">gesperrt</span>' : m.usedIn ? '<span class="lock" style="background:rgba(173,31,85,.8)">verwendet</span>' : ''}</button>`).join('')}</div>
    <p class="small" style="margin-top:10px">Etwas gehört nicht hierher? Antippen → „Story ändern“.</p></section>`, { back: '#/stories' });
  $$('.tile[data-id]').forEach((t) => { t.onclick = () => mediaSheet(t.dataset.id); });
  $('#ren').onclick = () => sheet(`<h2>Story umbenennen</h2><input id="t" value="${h(s.title || '')}" style="margin-top:12px"><button class="btn primary block" id="ok" style="margin-top:12px">Speichern</button>`, (el, close) => {
    $('#ok', el).onclick = async () => { await api(`/api/stories/${id}`, { method: 'PATCH', body: { title: $('#t', el).value } }); close(); toast('Gespeichert'); viewStory(id); };
  });
}

async function storyPicker(mediaId, currentId, done) {
  const list = await api('/api/stories');
  sheet(`<h2>Zu welcher Story gehört das?</h2>
    <div class="stack" style="gap:8px;margin-top:12px;max-height:50vh;overflow:auto">${list.map((s) => `<button class="card row" data-sid="${s.id}" style="width:100%;text-align:left;gap:10px;border:2px solid ${s.id === currentId ? 'var(--raspberry)' : 'transparent'};cursor:pointer">${mosaic(s.thumbs)}<div class="grow"><b>${h(s.title)}</b><div class="small">${s.count} Aufnahmen${s.start ? ` · ${h(fmtShort(s.start))}` : ''}</div></div>${s.id === currentId ? '✓' : ''}</button>`).join('')}</div>
    <label class="field" style="margin-top:14px"><span>Oder neue Story</span><input id="nt" placeholder="z. B. Schoko-Hotel"></label>
    <button class="btn soft block" id="new" style="margin-top:8px">Neue Story anlegen</button>`, (el, close) => {
    const move = async (storyId, title) => { try { await api(`/api/media/${mediaId}/story`, { method: 'PUT', body: { storyId, title } }); close(); toast('Zugeordnet – das Team berücksichtigt es ab dem nächsten Studio-Lauf'); done?.(); } catch (e) { toast(e.message); } };
    el.querySelectorAll('[data-sid]').forEach((b) => b.addEventListener('click', () => move(b.dataset.sid)));
    $('#new', el).onclick = () => move('new', $('#nt', el).value);
  });
}

// ----- Library -----
async function viewLibrary(params) {
  loading();
  const filter = params.get('filter') || 'all';
  const q = params.get('q') || '';
  const d = await api(`/api/library?filter=${encodeURIComponent(filter)}&q=${encodeURIComponent(q)}`);
  const filters = { all: 'Alle', unused: 'Ungenutzt', video: 'Videos', pending: 'In Arbeit', restricted: 'Gesperrt' };
  shell(`
    <section class="page-head"><div class="kicker">Content Library</div><h1 style="margin-top:8px">${d.total} <em>Aufnahmen</em>.</h1></section>
    <form id="sf" style="margin:12px 0"><input type="search" id="q" placeholder="Suchen: Weihnachtsmarkt, Lampe, Salzburg …" value="${h(q)}"></form>
    <div class="chips" style="margin-bottom:16px">${Object.entries(filters).map(([k, v]) => `<a class="chip ${k === filter ? 'rasp' : ''}" href="#/library?filter=${k}" style="text-decoration:none">${v}</a>`).join('')}</div>
    ${d.stories?.length && filter === 'all' && !q ? `<section><div class="sec-head"><span class="kicker">Stories</span><span class="small">${d.stories.length}</span></div>
      <div class="scroller">${d.stories.map((s) => `<a class="story-card" href="#/story/${s.id}">${mosaic(s.thumbs)}<div class="kicker muted" style="margin-top:8px">${h(fmtShort(s.date))} · ${s.count}${s.unused ? ` · ${s.unused} ungenutzt` : ''}</div><b style="font-family:var(--serif);font-weight:500">${h(s.title)}</b></a>`).join('')}</div></section>` : ''}
    <section class="sec">${d.items.length ? `<div class="grid3">${d.items.map((m) => `<button class="tile${m.restricted || m.excluded ? ' dim' : ''}" data-id="${m.id}">${m.thumb ? `<img loading="lazy" src="${h(m.thumb)}" alt="">` : ''}${m.kind === 'video' ? `<span class="badge">${m.duration ? `${Math.round(m.duration)} s` : 'Video'}</span>` : m.status !== 'analyzed' ? `<span class="badge">${m.status === 'error' ? 'Fehler' : 'wird analysiert'}</span>` : ''}${m.restricted ? '<span class="lock">gesperrt</span>' : m.used ? '<span class="lock" style="background:rgba(173,31,85,.8)">verwendet</span>' : ''}</button>`).join('')}</div>` : '<div class="empty"><h3>Nichts gefunden</h3></div>'}</section>`);
  $('#sf').onsubmit = (e) => { e.preventDefault(); location.hash = `#/library?filter=${filter}&q=${encodeURIComponent($('#q').value)}`; };
  $$('.tile[data-id]').forEach((t) => { t.onclick = () => mediaSheet(t.dataset.id); });
}

async function mediaSheet(id) {
  const m = await api(`/api/media/${id}`);
  const a = m.analysis || {};
  sheet(`
    ${m.kind === 'video' && m.original ? `<video src="${h(m.original)}" poster="${h(m.display)}" controls playsinline style="border-radius:14px;max-height:50vh;margin:0 auto"></video>` : `<img src="${h(m.display || m.thumb)}" style="border-radius:14px;max-height:50vh;margin:0 auto" alt="">`}
    <div class="row between" style="margin-top:14px"><span class="kicker">${m.kind === 'video' ? 'Video' : 'Foto'} · ${m.takenAt ? h(fmtDate(m.takenAt, { day: 'numeric', month: 'long', year: 'numeric' })) : ''}</span>${m.story ? `<span class="chip">${h(m.story.title || '')}</span>` : ''}</div>
    <p style="margin:10px 0">${h(m.description || (m.status === 'error' ? `Fehler: ${m.error}` : 'Wird noch analysiert …'))}</p>
    <div class="chips">${(m.tags || []).map((t) => `<span class="chip">${h(t)}</span>`).join('')}</div>
    ${a.quality ? `<dl class="facts"><div><dt>Qualität</dt><dd>${meter(a.quality)}</dd></div><div><dt>Content-Potenzial</dt><dd>${meter(a.contentPotential)}</dd></div>${a.videoMoments?.length ? `<div><dt>Starke Momente</dt><dd>${a.videoMoments.map((v) => `${v.t}s – ${h(v.description)}`).join('<br>')}</dd></div>` : ''}</dl>` : ''}
    <label class="field" style="margin-top:14px"><span>Deine Notiz fürs Team</span><textarea id="mNote" placeholder="Wo war das, was war besonders?" style="min-height:80px">${h(m.lisaNote)}</textarea></label>
    <div class="row" style="margin-top:6px"><button class="rec" id="mMic" type="button" aria-label="Diktieren">${I.mic}</button><span class="small grow" id="mMicInfo"></span><button class="btn soft sm" id="mSave">Notiz speichern</button></div>
    <div class="card row" style="margin-top:14px"><div class="grow"><span class="kicker muted">Story</span><div><b>${h(m.story?.title || (m.status === 'analyzed' ? 'Noch keiner Story zugeordnet' : 'Wird nach der Sichtung zugeordnet'))}</b>${m.storyLocked ? ' <span class="small">· von dir zugeordnet</span>' : ''}</div></div><button class="btn soft sm" id="mStory">Ändern</button></div>
    ${m.blurCount ? `<div class="card row" style="margin-top:10px"><div class="grow"><b>${m.blurCount} ${m.blurCount === 1 ? 'Person' : 'Personen'} weichgezeichnet</b><div class="small">${m.noBlur ? 'Weichzeichnen ist für dieses Foto aus.' : 'Fremde Gesichter werden unscharf gemacht.'}</div></div><button class="btn soft sm" id="mBlur">${m.noBlur ? 'Wieder an' : 'Ausschalten'}</button></div>` : ''}
    ${m.faceCount ? `<section class="card" style="margin-top:14px"><b>Levi geschützt</b>
      <p class="small" style="margin:6px 0 10px">${{ ok: `${m.faceCount === 1 ? 'Das Gesicht ist' : 'Die Gesichter sind'} mit ${EMOJI[m.maskEmoji] || '⭐'} abgedeckt und geprüft. Nur diese Version wird verwendet.`, pending: `Wird beim nächsten Studio-Lauf mit ${EMOJI[m.maskEmoji] || '⭐'} abgedeckt und danach geprüft.`, check: 'Abgedeckt – die Kontrolle läuft beim nächsten Studio-Lauf.', failed: 'Das Abdecken hat nicht sicher geklappt – das Foto bleibt gesperrt.' }[m.maskState] || ''}</p>
      ${m.masked && m.maskState === 'ok' ? `<img src="${h(m.masked)}" alt="" style="border-radius:12px;max-height:40vh;margin:0 auto 10px">` : ''}
      <button class="btn soft block" id="emo">Emoji oder Größe ändern</button></section>` : ''}
    ${m.restrictedReason ? `<p class="card small" style="margin-top:14px"><b>Datenschutz:</b> zurückgehalten – ${h(m.restrictedReason)}.${m.released ? ' Von dir freigegeben.' : ''}</p>` : ''}
    <div class="stack" style="margin-top:14px">
      ${m.restrictedReason && !m.restrictedReason.startsWith('Kind erkennbar') ? `<button class="btn soft block" id="rel">${m.released ? 'Wieder sperren' : 'Für Produktionen freigeben'}</button>` : ''}
      <button class="btn ghost block" id="exc">${m.excluded ? 'Wieder verwenden' : 'Nie verwenden'}</button>
      ${m.status === 'error' ? '<button class="btn soft block" id="retry">Erneut versuchen</button>' : ''}
    </div>`, (el, close) => {
    $('#rel', el)?.addEventListener('click', async () => { try { await api(`/api/media/${id}`, { method: 'PATCH', body: { released: !m.released } }); close(); route(); } catch (e) { toast(e.message); } });
    attachDictation($('#mMic', el), $('#mNote', el), $('#mMicInfo', el));
    $('#mStory', el).onclick = () => storyPicker(id, m.story?.id, () => { close(); route(); });
    $('#mBlur', el)?.addEventListener('click', async () => { try { await api(`/api/media/${id}/blur`, { method: 'PUT', body: { off: !m.noBlur } }); close(); toast(m.noBlur ? 'Wird wieder weichgezeichnet' : 'Wird beim nächsten Studio-Lauf ohne Weichzeichnen erstellt'); } catch (e) { toast(e.message); } });
    $('#emo', el)?.addEventListener('click', () => sheet(`<h2>Emoji für Levi</h2><p class="small">Wird beim nächsten Studio-Lauf neu aufgeklebt und geprüft.</p>
      <div class="kicker muted" style="margin-top:12px">Größe</div><div class="seg" style="margin:6px 0 4px">${[['klein', 'Kleiner'], ['normal', 'Normal'], ['gross', 'Größer']].map(([k, v]) => `<button data-size="${k}" class="${k === m.maskSize ? 'on' : ''}">${v}</button>`).join('')}</div>
      <p class="small" style="margin:0 0 6px">Kleiner = nur das Gesicht ist bedeckt, Hände und Getränk bleiben sichtbar. Die Kontrolle prüft danach, ob wirklich nichts vom Gesicht zu sehen ist.</p>
      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-top:10px">${Object.entries(EMOJI).map(([k, v]) => `<button data-emo="${k}" style="font-size:30px;padding:8px 0;border:0;border-radius:12px;background:${k === m.maskEmoji ? 'var(--peach,#E9B796)' : 'transparent'}">${v}</button>`).join('')}</div>`, (el2, close2) => {
      el2.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', async () => { try { await api(`/api/media/${id}/emoji`, { method: 'PUT', body: { emoji: m.maskEmoji, size: b.dataset.size } }); close2(); close(); toast(`Emoji wird beim nächsten Studio-Lauf ${b.textContent.toLowerCase()} aufgeklebt`); } catch (e) { toast(e.message); } }));
      el2.querySelectorAll('[data-emo]').forEach((b) => b.addEventListener('click', async () => { try { await api(`/api/media/${id}/emoji`, { method: 'PUT', body: { emoji: b.dataset.emo } }); close2(); close(); toast(`${b.textContent} kommt beim nächsten Studio-Lauf drauf`); } catch (e) { toast(e.message); } }));
    }));
    $('#mSave', el).onclick = async () => { try { await api(`/api/media/${id}/note`, { method: 'PUT', body: { text: $('#mNote', el).value } }); toast('Gespeichert – das Team nutzt es ab dem nächsten Studio-Lauf'); } catch (e) { toast(e.message); } };
    $('#exc', el).onclick = async () => { await api(`/api/media/${id}`, { method: 'PATCH', body: { excluded: !m.excluded } }); close(); route(); };
    $('#retry', el)?.addEventListener('click', async () => { await api(`/api/media/${id}`, { method: 'PATCH', body: { retry: true } }); close(); toast('Wird erneut verarbeitet'); });
  });
}

// ----- Insights -----
function sparkline(series) {
  if (series.length < 2) return '<p class="small">Der Follower-Verlauf erscheint nach einigen Tagen mit verbundenem Instagram.</p>';
  const vals = series.map((p) => p.count);
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * 300},${70 - ((v - min) / span) * 60}`).join(' ');
  return `<svg class="spark" viewBox="0 0 300 80" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="#AD1F55" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="row between small"><span>${h(fmtShort(series[0].date))}: ${min}</span><span>heute: ${vals.at(-1)}</span></div>`;
}
async function viewInsights() {
  loading();
  const d = await api('/api/insights');
  const ms = d.metrics.filter((m) => m.reach != null);
  const avg = (k) => (ms.length ? Math.round(ms.reduce((s, m) => s + (m[k] || 0), 0) / ms.length) : '–');
  const followers = d.followers.at(-1)?.count ?? d.instagram.followers ?? '–';
  const growth = d.followers.length > 7 ? d.followers.at(-1).count - d.followers.at(-8).count : null;
  shell(`
    <section class="page-head"><div class="kicker">Insights</div><h1 style="margin-top:8px">Was <em>wirkt</em> – und was das Team daraus macht.</h1></section>
    ${!d.instagram.connected ? '<div class="card"><b>Instagram ist noch nicht verbunden.</b><p class="small" style="margin:6px 0 10px">Dann fließen Reichweite, Saves und Shares automatisch in die Strategie ein.</p><a class="btn soft sm" href="#/settings">So geht’s</a></div>' : ''}
    <div class="stat sec"><div><b>${followers}</b><span>Follower${growth != null ? ` (${growth >= 0 ? '+' : ''}${growth} / 7 T.)` : ''}</span></div><div><b>${avg('reach')}</b><span>Ø Reichweite</span></div><div><b>${avg('saved')}</b><span>Ø Saves</span></div></div>
    <section class="sec"><div class="sec-head"><span class="kicker">Wachstum</span>${d.instagram.lastSyncAt ? `<span class="small">Stand ${h(rel(d.instagram.lastSyncAt))}</span>` : ''}</div>${sparkline(d.followers)}</section>
    <section class="sec"><div class="sec-head"><span class="kicker">Learnings</span><button class="linkbtn" id="addL">+ Eigene Regel</button></div>
      <p class="small" style="margin-top:0">Daraus leitet das Team künftige Entscheidungen ab. Entferne, was nicht stimmt.</p>
      ${d.learnings.length ? `<ul class="journal">${d.learnings.map((l) => `<li style="grid-template-columns:72px 1fr 24px"><time>${{ lisa: 'Von dir', performance: 'Daten', feedback: 'Feedback' }[l.source] || l.source}</time><span>${h(l.text)}</span><button class="linkbtn" data-del="${l.id}" aria-label="Entfernen">×</button></li>`).join('')}</ul>` : '<p class="small">Noch keine Learnings. Sie entstehen aus deinen Freigaben, Überarbeitungen und der Performance.</p>'}
    </section>
    <section class="sec"><div class="sec-head"><span class="kicker">Deine Entscheidungen</span></div><div class="stat"><div><b>${d.feedback.approved}</b><span>freigegeben</span></div><div><b>${d.feedback.revised}</b><span>überarbeitet</span></div><div><b>${d.feedback.discarded}</b><span>verworfen</span></div></div></section>
    ${ms.length ? `<section class="sec"><div class="sec-head"><span class="kicker">Letzte Beiträge</span></div><ul class="journal">${ms.slice(0, 15).map((m) => `<li style="grid-template-columns:64px 1fr"><time>${h(fmtDate(m.timestamp, { day: 'numeric', month: 'short' }))}</time><span><b>${h(m.post?.title || (m.caption || '').slice(0, 50))}</b><br><span class="small">Reichweite ${m.reach ?? '–'} · Views ${m.views ?? '–'} · Saves ${m.saved ?? '–'} · Shares ${m.shares ?? '–'} · Likes ${m.likes ?? '–'}</span></span></li>`).join('')}</ul></section>` : ''}
    <section class="sec small"><div class="sec-head"><span class="kicker">Studio-Arbeit</span></div>
      <div class="row between"><span>Kosten</span><span>0 € – läuft über dein Claude-Pro-Abo</span></div>
      <div class="row between" style="margin-top:6px"><span>KI-Arbeitsschritte diesen Monat</span><span>${d.usage.calls || 0}</span></div>
      <p style="margin-top:8px">${h(runInfo(d.run))}</p>
    </section>`);
  $$('[data-del]').forEach((b) => { b.onclick = async () => { await api(`/api/learnings/${b.dataset.del}`, { method: 'DELETE' }); viewInsights(); }; });
  $('#addL').onclick = () => sheet('<h2>Eigene Regel</h2><p class="small">z. B. „Keine Reels länger als 15 Sekunden“ oder „Weniger Emojis“.</p><textarea id="t"></textarea><button class="btn primary block" id="ok" style="margin-top:12px">Speichern</button>', (el, close) => {
    $('#ok', el).onclick = async () => { await api('/api/learnings', { body: { text: $('#t', el).value } }); close(); viewInsights(); };
  });
}

// ----- Little Ideas -----
async function viewIdeas() {
  loading();
  const notes = await api('/api/notes');
  shell(`
    <section class="page-head"><div class="kicker">Little Ideas</div><h1 style="margin-top:8px">Gedanken, bevor sie <em>weg</em> sind.</h1></section>
    <div class="card"><textarea id="txt" placeholder="Idee, Projekt, Beobachtung …" style="border:0;background:transparent;padding:0;min-height:80px"></textarea>
      <div class="row between" style="margin-top:8px"><button class="rec" id="rec" aria-label="Sprachnotiz">${I.mic}</button><span class="small grow" id="recInfo"></span><button class="btn primary sm" id="save">Speichern</button></div></div>
    <section class="sec">${notes.length ? notes.map((n) => `<div class="note"><div class="row between"><span class="small">${h(rel(n.createdAt))}${n.source === 'assistant' ? ' · vom Assistant' : ''}</span><button class="linkbtn" data-del="${n.id}">Löschen</button></div>${n.text ? `<p style="margin-top:4px">${h(n.text)}</p>` : ''}${n.audio ? `<audio controls preload="none" src="${h(n.audio)}"></audio>` : ''}</div>`).join('') : '<div class="empty"><p>Noch keine Notizen. Der Creative Assistant kennt alles, was du hier festhältst.</p></div>'}</section>`);
  let recorder = null, chunks = [], blob = null, recog = null;
  $('#rec').onclick = async () => {
    if (recorder?.state === 'recording') { recorder.stop(); recog?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm';
      recorder = new MediaRecorder(stream, { mimeType: type });
      chunks = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => { blob = new Blob(chunks, { type }); stream.getTracks().forEach((t) => t.stop()); $('#rec').classList.remove('on'); $('#rec').innerHTML = I.mic; $('#recInfo').textContent = 'Sprachnotiz aufgenommen'; };
      recorder.start();
      $('#rec').classList.add('on'); $('#rec').innerHTML = I.stop; $('#recInfo').textContent = 'Aufnahme läuft …';
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        recog = new SR(); recog.lang = 'de-DE'; recog.continuous = true; recog.interimResults = false;
        const base = $('#txt').value;
        let said = '';
        recog.onresult = (e) => { for (let k = e.resultIndex; k < e.results.length; k++) if (e.results[k].isFinal) said += e.results[k][0].transcript + ' '; $('#txt').value = (base ? base + '\n' : '') + said.trim(); };
        try { recog.start(); } catch { /* not available in this context */ }
      }
    } catch (e) { toast('Mikrofon nicht verfügbar'); }
  };
  $('#save').onclick = async () => {
    const text = $('#txt').value.trim();
    if (!text && !blob) return;
    const fd = new FormData();
    fd.append('text', text);
    if (blob) fd.append('audio', blob, blob.type.includes('mp4') ? 'note.m4a' : 'note.webm');
    await api('/api/notes', { body: fd });
    toast('Gespeichert');
    viewIdeas();
  };
  $$('[data-del]').forEach((b) => { b.onclick = async () => { await api(`/api/notes/${b.dataset.del}`, { method: 'DELETE' }); viewIdeas(); }; });
}

// ----- Assistant -----
async function viewAssistant() {
  loading();
  const msgs = await api('/api/assistant');
  const ACT = { create_idea: 'Idee angelegt', add_little_idea: 'Notiz gespeichert', remember_preference: 'Regel gemerkt', request_revision: 'Überarbeitung angestoßen' };
  const bubble = (m) => `<div class="msg ${m.role}">${h(m.text)}${m.actions?.length ? `<span class="tools">✦ ${h([...new Set(m.actions.map((a) => ACT[a] || a))].join(', '))}</span>` : ''}</div>`;
  const waiting = msgs.length && msgs.at(-1).role === 'user';
  shell(`
    <section class="page-head"><div class="row between"><span class="kicker">Creative Assistant</span>${msgs.length ? '<button class="linkbtn" id="clear">Neu beginnen</button>' : ''}</div>
    ${msgs.length ? '' : '<h1 style="margin-top:8px">Frag dein <em>Team</em>.</h1><p class="lead">Ich kenne dein Material, deine Ideen, den Plan, die Zahlen und deine Marke. Ich antworte beim nächsten Studio-Lauf, nicht sofort.</p><div class="chips" style="margin-top:14px"><button class="chip sug">Was könnten wir aus Salzburg machen?</button><button class="chip sug">Welche Fotos haben wir noch nie genutzt?</button><button class="chip sug">Wie liefen die letzten Reels?</button><button class="chip sug">Merke dir: keine Emojis in Hooks</button></div>'}</section>
    <div class="chat" id="chat">${msgs.map(bubble).join('')}${waiting ? '<div class="msg assistant waiting">Dein Team antwortet beim nächsten Studio-Lauf.</div>' : ''}</div>
    <div class="composer"><form id="f"><textarea id="t" rows="1" placeholder="Nachricht …"></textarea><button class="btn primary" aria-label="Senden">${I.send}</button></form></div>`, {});
  const send = async (text) => {
    if (!text.trim()) return;
    const chat = $('#chat');
    chat.insertAdjacentHTML('beforeend', bubble({ role: 'user', text }) + '<div class="msg assistant" id="typing"><span class="spinner" style="width:14px;height:14px"></span></div>');
    window.scrollTo(0, document.body.scrollHeight);
    $('#t').value = '';
    try {
      await api('/api/assistant', { body: { text } });
      $('#typing').outerHTML = '<div class="msg assistant waiting">Notiert. Dein Team antwortet beim nächsten Studio-Lauf – du bekommst eine Benachrichtigung.</div>';
    } catch (e) { $('#typing').outerHTML = bubble({ role: 'assistant', text: e.message }); }
    window.scrollTo(0, document.body.scrollHeight);
  };
  $('#f').onsubmit = (e) => { e.preventDefault(); send($('#t').value); };
  $('#t').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); send($('#t').value); } });
  $$('.sug').forEach((b) => { b.onclick = () => send(b.textContent); });
  $('#clear')?.addEventListener('click', async () => { await api('/api/assistant', { method: 'DELETE' }); viewAssistant(); });
  window.scrollTo(0, document.body.scrollHeight);
}

// ----- Settings -----
async function viewSettings() {
  loading();
  const s = await api('/api/settings');
  const b = s.brand;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const repo = `${s.repo.owner}/${s.repo.repo}`;
  shell(`
    <section class="page-head"><div class="kicker">Einstellungen</div><h1 style="margin-top:8px">Dein <em>Studio</em>.</h1></section>

    <section class="sec"><div class="sec-head"><span class="kicker">Medienimport vom iPhone</span></div>
      <p style="margin-top:0">Lege in Fotos ein Album <b>„Studio“</b> an. Alles, was du dort hineinlegst, holt sich das Studio automatisch. Nur dieses Album, sonst nichts.</p>
      <ol class="steps small">
        <li>Kurzbefehle-App → Automation → <b>Neue Automation</b> → <b>Tageszeit</b> (z. B. täglich 21:00, „Sofort ausführen“).</li>
        <li><b>Fotos suchen</b>: Album ist „Studio“, Hinzugefügt ist <i>in den letzten 2 Tagen</i>.</li>
        <li><b>Wiederholen mit jedem</b> → <b>Base64-Codierung</b> (Zeilenumbrüche: keine) → <b>Inhalte von URL abrufen</b>.</li>
        <li>URL <code>https://api.github.com/repos/${h(repo)}/contents/inbox/</code> + Datum + Dateiname, Methode <b>PUT</b>, Header <code>Authorization</code> = <code>Bearer &lt;Schlüssel&gt;</code>, Hauptteil <b>JSON</b>: <code>message</code> = „Upload“, <code>content</code> = Base64-Text.</li>
      </ol>
      <p class="small">Fertige Vorlage und alle Details: <code>docs/iphone-kurzbefehl.md</code>. Doppelte Dateien erkennt das Studio selbst. Videos bis ca. 95 MB, am besten in 1080p.</p>
      <button class="btn soft block" id="tok">Upload-Adresse & Schlüssel kopieren</button>
    </section>

    <section class="sec"><div class="sec-head"><span class="kicker">Benachrichtigungen</span></div>
      ${!standalone ? '<p class="small" style="margin-top:0">Auf dem iPhone funktionieren Benachrichtigungen, wenn die App über Teilen → <b>Zum Home-Bildschirm</b> installiert ist. Öffne sie dann von dort.</p>' : ''}
      <div class="row"><button class="btn soft grow" id="push">${typeof Notification !== 'undefined' && Notification.permission === 'granted' && s.push.devices ? 'Aktiv – Gerät erneut verbinden' : 'Benachrichtigungen aktivieren'}</button></div>
      <p class="small">${s.push.devices} Gerät(e) verbunden.${!s.push.publicKey ? ' Verfügbar nach dem ersten Studio-Lauf.' : ''}</p>
    </section>

    <section class="sec"><div class="sec-head"><span class="kicker">Instagram</span></div>
      ${s.instagram.connected ? `<p style="margin-top:0">Insights von <b>@${h(s.instagram.username)}</b> · ${s.instagram.followers ?? '–'} Follower${s.instagram.lastSyncAt ? ` · Stand ${h(rel(s.instagram.lastSyncAt))}` : ''}.</p>` : '<p class="small" style="margin-top:0">Optional: Damit Reichweite, Saves und Shares ins Lernen einfließen, braucht das Studio einen Lese-Schlüssel deines Creator-Kontos. Er wird nicht in der App gespeichert, sondern in der geschützten Cloud-Umgebung des Studios. Anleitung: <code>docs/instagram.md</code>.</p>'}
      ${s.instagram.lastError ? `<p class="small" style="color:var(--raspberry)">${h(s.instagram.lastError)}</p>` : ''}
      <p class="small">Das Studio veröffentlicht nie selbst. Du gibst frei und postest.</p>
    </section>

    <section class="sec"><div class="sec-head"><span class="kicker">Marke & Stimme</span></div>
      <div class="stack">
        <label class="field"><span>Stimme</span><textarea id="voice">${h(b.voice)}</textarea></label>
        <label class="field"><span>Content-Säulen (eine pro Zeile)</span><textarea id="pillars">${h((b.pillars || []).join('\n'))}</textarea></label>
        <label class="field"><span>Zielgruppe</span><textarea id="audience" style="min-height:80px">${h(b.audience)}</textarea></label>
        <label class="field"><span>Fokus-Themen (eine pro Zeile)</span><textarea id="focus" style="min-height:90px">${h((b.focusThemes || []).join('\n'))}</textarea></label>
        <label class="field"><span>Harte Regeln</span><textarea id="rules">${h(b.rules)}</textarea></label>
        <label class="field"><span>Weitere Hinweise fürs Team</span><textarea id="extra" placeholder="z. B. Hintergründe, die das Team wissen sollte">${h(b.extraNotes)}</textarea></label>
        <button class="btn primary block" id="saveBrand">Marke speichern</button>
      </div>
    </section>

    <section class="sec"><div class="sec-head"><span class="kicker">Kosten & Produktion</span></div>
      <div class="stack">
        <p style="margin:0"><b>0 € Zusatzkosten.</b> Die KI-Arbeit erledigt Claude in geplanten Studio-Läufen über dein Claude-Pro-Abo. Sie zählt zu deinem normalen Pro-Nutzungskontingent.</p>
        <label class="field"><span>Max. Beiträge, die gleichzeitig auf dich warten</span><input type="number" id="maxReady" min="1" max="10" value="${s.production.maxReady}"></label>
        <button class="btn soft block" id="saveCost">Speichern</button>
        <p class="small">${h(runInfo(s.run))}. Frequenz: ${s.production.postsPerWeek} Beiträge pro Woche.</p>
      </div>
    </section>

    <section class="sec"><div class="sec-head"><span class="kicker">Verbindung</span></div>
      <p class="small" style="margin-top:0">Daten-Repository <code>${h(repo)}</code> (privat). Der Schlüssel liegt nur auf diesem Gerät.</p>
      <button class="btn ghost block" id="logout">Dieses Gerät trennen</button></section>`);

  $('#tok').onclick = () => {
    const c = gh.conn();
    const url = `https://api.github.com/repos/${c.owner}/${c.repo}/contents/inbox/`;
    sheet(`<h2>Für den Kurzbefehl</h2><p class="small">URL-Anfang (danach Datum + Dateiname anhängen)</p><code class="token">${h(url)}</code><p class="small">Header „Authorization“</p><code class="token">Bearer ${h(c.token.slice(0, 8))}…</code><div class="actions two" style="margin-top:14px"><button class="btn soft" id="cu">URL kopieren</button><button class="btn soft" id="ct">Header kopieren</button></div><p class="small">Der Schlüssel öffnet nur dein Daten-Repository. Teile ihn mit niemandem.</p>`, (el) => {
      $('#cu', el).onclick = () => navigator.clipboard.writeText(url).then(() => toast('Kopiert'));
      $('#ct', el).onclick = () => navigator.clipboard.writeText(`Bearer ${c.token}`).then(() => toast('Kopiert'));
    });
  };
  $('#push').onclick = () => enablePush(s.push.publicKey);
  $('#saveBrand').onclick = async () => {
    await api('/api/settings/brand', { method: 'PUT', body: { voice: $('#voice').value, pillars: $('#pillars').value.split('\n').map((x) => x.trim()).filter(Boolean), audience: $('#audience').value, focusThemes: $('#focus').value.split('\n').map((x) => x.trim()).filter(Boolean), rules: $('#rules').value, extraNotes: $('#extra').value } });
    toast('Gespeichert – gilt ab dem nächsten Studio-Lauf');
  };
  $('#saveCost').onclick = async () => { await api('/api/settings/production', { method: 'PUT', body: { maxReady: $('#maxReady').value } }); toast('Gespeichert'); };
  $('#logout').onclick = async () => { if (confirm('Dieses Gerät vom Studio trennen?')) { await gh.clearConn(); renderConnect(); } };
}

async function enablePush(publicKey) {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Bitte die App über „Zum Home-Bildschirm“ installieren und von dort öffnen.');
    if (!publicKey) throw new Error('Benachrichtigungen sind nach dem ersten Studio-Lauf verfügbar.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Benachrichtigungen wurden nicht erlaubt.');
    const reg = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((publicKey.length + 3) % 4)), (c) => c.charCodeAt(0));
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    await api('/api/push/subscribe', { body: sub.toJSON() });
    toast('Verbunden. Ab dem nächsten Studio-Lauf bekommst du Bescheid, wenn etwas fertig ist.', 4500);
  } catch (e) { toast(e.message, 5000); }
}

// ---------- connect (first start on a device) ----------
function renderConnect() {
  const saved = gh.conn() || {};
  app.innerHTML = `<div class="login">
    <div class="kicker">lisa.be.kind</div>
    <h1 style="margin:10px 0 6px">Lisas <em>Creative</em> Studio</h1>
    <p class="lead" style="margin-bottom:22px">The creative home of lisa.be.kind</p>
    <form id="lf" class="stack">
      <label class="field"><span>Daten-Repository</span><input id="repo" placeholder="lisabekind/Lisas-Creative-studio-data" value="${h(saved.owner ? `${saved.owner}/${saved.repo}` : '')}" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
      <label class="field"><span>Zugangsschlüssel (GitHub)</span><input type="password" id="tk" placeholder="github_pat_…" autocomplete="off" required></label>
      <button class="btn primary block">Studio öffnen</button>
      <p class="small">Der Schlüssel bleibt auf diesem iPhone und öffnet nur dein privates Daten-Repository. Einrichtung: README, Abschnitt „Einmalige Einrichtung“.</p>
    </form></div>`;
  $('#lf').onsubmit = async (e) => {
    e.preventDefault();
    const [owner, repo] = $('#repo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').split('/');
    const c = { owner, repo, token: $('#tk').value.trim() };
    const btn = $('#lf button');
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
    try {
      if (!owner || !repo) throw new Error('Bitte im Format „name/repository“ angeben.');
      await gh.verify(c);
      await gh.saveConn(c);
      await swReady();
      route();
    } catch (err) { toast(err.message, 5000); btn.disabled = false; btn.textContent = 'Studio öffnen'; }
  };
}

// ---------- router ----------
async function route() {
  if (!gh.conn()?.token) return renderConnect();
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  try {
    switch (parts[0]) {
      case undefined: return await viewToday();
      case 'radar': return await viewRadar(parts[1]);
      case 'studio': return await viewStudio(parts[1] || 'ready');
      case 'post': return await viewPost(parts[1]);
      case 'calendar': return await viewCalendar();
      case 'more': return viewMore();
      case 'library': return await viewLibrary(params);
      case 'uploads': return await viewUploads(params);
      case 'stories': return await viewStories();
      case 'story': return await viewStory(parts[1]);
      case 'insights': return await viewInsights();
      case 'ideas': return await viewIdeas();
      case 'assistant': return await viewAssistant();
      case 'settings': return await viewSettings();
      default: return await viewToday();
    }
  } catch (e) {
    if (e.code === 'NOCONN') { toast(e.message, 5000); return renderConnect(); }
    shell(`<div class="empty"><h3>Das hat nicht geklappt</h3><p>${h(e.message)}</p><button class="btn soft" onclick="location.reload()">Neu laden</button></div>`);
  }
}

// Media files are served by the service worker from the private repository,
// so the app waits until it controls the page.
async function swReady() {
  if (!('serviceWorker' in navigator)) return;
  await navigator.serviceWorker.ready;
  if (navigator.serviceWorker.controller) return;
  await new Promise((r) => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 3000); });
}

window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && gh.conn()) { invalidate(); route(); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
(async () => {
  if (gh.conn()?.token) { await gh.idbSet('conn', gh.conn()); await swReady(); }
  route();
})();
