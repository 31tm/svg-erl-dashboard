// Steuerung: Daten laden, Navigation, Datenstand, Aktualisieren, Spielbericht-Empfang.
import { h, icon, toast, dialog, datum, datumZeit, esc } from './ui.js';
import { ladeDaten, baueModell, einstellungen, parseBericht, ALT_NACH_STUNDEN, cacheSchreiben } from './daten.js';
import { schreib, lies, alle, aufAenderung, synchronisieren, syncAktiv, syncTaktStarten, geraet, syncStatus, importieren, exportieren } from './speicher.js';
import { workflowStarten, letzterLauf, dateiLesen } from './github.js';
import { istLokal, lokalSchonBekannt, lokalStatus, lokalAbrufStarten, sicherungLaden, sicherungSchreiben } from './lokal.js';
import { berichtListe, naechsterFehlender, spielText, oefbUrl } from './berichte.js';

const SEITEN = [
  { id: 'uebersicht', text: 'Übersicht', kurz: 'Start', icon: 'uebersicht', modul: './seite-uebersicht.js' },
  { id: 'team', text: 'Eigene Mannschaft', kurz: 'Team', icon: 'team', modul: './seite-team.js' },
  { id: 'kader', text: 'Kader & Spieler', kurz: 'Kader', icon: 'kader', modul: './seite-kader.js' },
  { id: 'gegner', text: 'Gegneranalyse', kurz: 'Gegner', icon: 'gegner', modul: './seite-gegner.js' },
  { id: 'liga', text: 'Liga-Vergleich', kurz: 'Liga', icon: 'liga', modul: './seite-liga.js' },
  { id: 'erfassen', text: 'Spiel erfassen', kurz: 'Erfassen', icon: 'erfassen', modul: './seite-erfassen.js' },
  { id: 'berichte', text: 'Spielberichte', kurz: 'Berichte', icon: 'bericht', modul: './seite-berichte.js', nurSeite: true },
  { id: 'einstellungen', text: 'Einstellungen', kurz: 'Mehr', icon: 'einstellungen', modul: './seite-einstellungen.js', nurSeite: true },
  { id: 'steckbrief', text: 'Gegner-Steckbrief', modul: './steckbrief.js', versteckt: true },
  { id: 'spielplan', text: 'Spielplanung', modul: './spielplanung.js', versteckt: true },
  { id: 'import', text: 'Spielbericht empfangen', modul: './seite-einstellungen.js', versteckt: true },
  { id: 'beitreten', text: 'Trainer-Team beitreten', modul: './seite-einstellungen.js', versteckt: true },
];
const OHNE_DATEN_OK = ['einstellungen', 'import', 'beitreten'];

const zustand = {
  roh: null, quelle: null, fehler: null, M: null,
  filter: (() => { try { return { zeitraum: 'saison', ausreisser: true, wettbewerb: 'liga', ...JSON.parse(sessionStorage.getItem('svgerl.filter') || '{}') }; } catch { return { zeitraum: 'saison', ausreisser: true, wettbewerb: 'liga' }; } })(),
};

export const ctx = {
  get M() { return zustand.M; },
  get filter() { return zustand.filter; },
  setFilter(f) { zustand.filter = { ...zustand.filter, ...f }; sessionStorage.setItem('svgerl.filter', JSON.stringify(zustand.filter)); render(); },
  navigiere(pfad) { location.hash = `#/${pfad}`; },
  neuBerechnen() { if (zustand.roh) { zustand.M = baueModell(zustand.roh, einstellungen()); render(); } },
  render: () => render(),
  aktualisieren: () => aktualisieren(),
  berichtOeffnen,
  datenQuelle: () => ({ quelle: zustand.quelle, fehler: zustand.fehler }),
  einladung: null, // Code aus einem Einladungslink (#/beitreten/…), wird sofort aus der Adresszeile entfernt
};

// Eingaben der Kollegen kommen im Hintergrund an. Neu zeichnen, aber nie mitten im Tippen oder in einem offenen Dialog.
let fernAusstehend = false;
function beschaeftigt() {
  if (document.getElementById('dialog')?.open) return true;
  const a = document.activeElement;
  return !!(a && a.closest?.('#inhalt') && a.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select, [contenteditable]'));
}
function fernNeuZeichnen() {
  if (beschaeftigt()) { fernAusstehend = true; return; }
  fernAusstehend = false;
  ctx.neuBerechnen();
}
const nachholen = () => setTimeout(() => { if (fernAusstehend) fernNeuZeichnen(); }, 250);
document.addEventListener('focusout', nachholen);
document.getElementById('dialog')?.addEventListener('close', nachholen);

// ---------------------------------------------------------------- Navigation
function baueNavigation() {
  const nav = document.getElementById('nav');
  const tab = document.getElementById('tabbar');
  nav.innerHTML = ''; tab.innerHTML = '';
  for (const s of SEITEN.filter((x) => !x.versteckt)) {
    if (s.id === 'einstellungen') nav.appendChild(h('div', { class: 'navtrenner' }));
    nav.appendChild(h('a', { class: 'navlink', href: `#/${s.id}`, dataset: { seite: s.id } }, icon(s.icon), s.text));
    if (!s.nurSeite) tab.appendChild(h('a', { href: `#/${s.id}`, dataset: { seite: s.id } }, icon(s.icon), s.kurz));
  }
  // Zahnrad in der Kopfzeile (Handy)
  const kopf = document.querySelector('.kopf-innen');
  if (!kopf.querySelector('.zahnrad')) {
    kopf.appendChild(h('a', { class: 'knopf knopf-klein zahnrad', href: '#/einstellungen', title: 'Einstellungen', 'aria-label': 'Einstellungen' }, icon('einstellungen')));
  }
}
function markiereNavigation(id) {
  document.querySelectorAll('[data-seite]').forEach((a) => {
    if (a.dataset.seite === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

// ---------------------------------------------------------------- Datenstand in der Kopfzeile
/** Eigener Kader kam beim Abruf leer (ÖFB-Server, zeitweise) und seitdem wurde gespielt → Zahlen fehlen. */
function kaderVeraltet(roh) {
  const meta = roh?.meta || {};
  const ich = meta.teamKey;
  if (!ich || !(meta.kaderAlt || []).includes(ich)) return null;
  const stand = Date.parse(roh.teams?.[ich]?.kaderStand || '') || 0;
  const neuer = (roh.spiele || []).filter((s) => s.beendet && s.art === 'Liga' && (s.heim === ich || s.gast === ich) && s.datum > stand).length;
  return neuer ? { stand, neuer } : null;
}
function zeigeStand() {
  const el = document.getElementById('stand');
  const band = document.getElementById('hinweisband');
  const meta = zustand.roh?.meta || {};
  const stand = meta.stand ? Date.parse(meta.stand) : null;
  const alt = stand ? (Date.now() - stand) / 3600e3 > ALT_NACH_STUNDEN : true;
  let klasse = '', meldung = '';
  if (zustand.quelle === 'cache') {
    klasse = 'fehler';
    meldung = `Keine Verbindung zum Server – du siehst die zuletzt gespeicherten Daten (Stand ${datumZeit(meta.stand)}). Sie sind möglicherweise nicht aktuell.`;
  } else if (meta.letzterFehler) {
    klasse = 'fehler';
    const grund = String(meta.letzterFehler).replace(/\s*\[[^\]]*\]\s*$/, '').replace(/\.$/, '');
    meldung = `Der letzte automatische Abruf (${datumZeit(meta.letzterVersuch)}) ist fehlgeschlagen: ${grund}. Angezeigt werden die Daten vom ${datumZeit(meta.stand)}.`;
  } else if (alt) {
    klasse = 'alt';
    meldung = `Die Daten sind älter als ${Math.round(ALT_NACH_STUNDEN / 24 * 10) / 10} Tage (Stand ${datumZeit(meta.stand)}). ${lokalSchonBekannt() ? 'Oben „Jetzt aktualisieren“ drücken – das schwarze Fenster „Dashboard starten“ holt die Daten dann vom ÖFB.' : 'Läuft der automatische Abruf auf GitHub? Siehe Anleitung.'}`;
  } else if (kaderVeraltet(zustand.roh)) {
    const kv = kaderVeraltet(zustand.roh);
    klasse = 'alt';
    meldung = `Einsätze, Tore und Karten der Spieler sind vom ${datum(kv.stand)} – ${kv.neuer === 1 ? 'das letzte Spiel fehlt' : `die letzten ${kv.neuer} Spiele fehlen`} darin noch. Die ÖFB-Seite hat den Kader beim Abruf leer geschickt (kommt zeitweise vor). Später oben „Jetzt aktualisieren“ drücken. Gelbsperren bitte bis dahin selbst im Auge behalten.`;
  }
  let syncMeldung = '';
  if (syncAktiv() && syncStatus.zustand === 'fehler') {
    if (!klasse) klasse = 'alt';
    syncMeldung = navigator.onLine
      ? `Trainer-Team: ${syncStatus.text} Deine Eingaben sind auf diesem Gerät gespeichert und werden nachgereicht, sobald der Abgleich wieder klappt. Hält das an: Einstellungen → Trainer-Team.`
      : 'Keine Internetverbindung – deine Eingaben bleiben auf diesem Gerät und werden später mit dem Trainer-Team abgeglichen.';
  }
  el.innerHTML = `<span class="punkt ${klasse}"></span>Stand: <b>${esc(datumZeit(meta.stand))}</b>${syncAktiv() ? `<br><small>${esc(syncStatus.zustand === 'fehler' ? 'Abgleich fehlgeschlagen' : syncStatus.zustand === 'synchron' ? 'Team abgeglichen' : syncStatus.zustand === 'laeuft' ? 'gleiche ab …' : '')}</small>` : ''}`;
  const zeilen = [meldung, syncMeldung].filter(Boolean);
  if (zeilen.length) {
    band.replaceChildren(...zeilen.map((t) => h('div', null, t)));
    band.title = 'Antippen: ganzen Hinweis zeigen';
    band.onclick = () => band.classList.toggle('offen');
    band.hidden = false;
  } else band.hidden = true;
}

// ---------------------------------------------------------------- Render
let renderNr = 0;
async function render() {
  const nr = ++renderNr;
  const main = document.getElementById('inhalt');
  const [id, ...rest] = (location.hash.replace(/^#\/?/, '') || 'uebersicht').split('/');
  const seite = SEITEN.find((s) => s.id === id) || SEITEN[0];
  markiereNavigation(seite.id === 'steckbrief' ? 'gegner' : seite.id === 'spielplan' ? 'kader' : seite.id === 'import' || seite.id === 'beitreten' ? 'einstellungen' : seite.id);
  zeigeStand();
  if (!zustand.M && !OHNE_DATEN_OK.includes(seite.id)) {
    main.innerHTML = '';
    main.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Noch keine Daten'),
      h('p', null, zustand.fehler ? `Die Datei data/data.json konnte nicht geladen werden (${zustand.fehler}).` : 'Lade …'),
      h('p', { class: 'klein' }, 'Wenn das Dashboard gerade erst eingerichtet wurde: In GitHub unter „Actions“ den Abruf „Daten aktualisieren“ einmal starten (siehe Anleitung).'),
      h('a', { class: 'knopf', href: '#/einstellungen' }, 'Zu den Einstellungen')));
    return;
  }
  try {
    const modul = await import(seite.modul);
    if (nr !== renderNr) return;
    const scrollY = window.scrollY;
    const gleicheSeite = main.dataset.seite === location.hash;
    const inhalt = await modul.default(ctx, rest.map(decodeURIComponent), seite.id);
    if (nr !== renderNr) return;
    // Anker: die Karte, in der zuletzt getippt wurde, soll nach dem Neuzeichnen an derselben Stelle stehen –
    // auch wenn darüber Karten dazukommen oder wachsen (z. B. erstes „Da“ im Training).
    const anker = gleicheSeite ? ankerMerken(main) : null;
    main.innerHTML = '';
    const band = berichteBand(seite.id);
    if (band) main.appendChild(band);
    main.appendChild(inhalt);
    main.dataset.seite = location.hash;
    document.title = `${seite.text || 'Dashboard'} · SVG Erl`;
    if (gleicheSeite) { window.scrollTo(0, scrollY); ankerHalten(anker); } else window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    main.innerHTML = '';
    main.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Hoppla – diese Seite hat einen Fehler'), h('p', { class: 'klein' }, String(e.message || e)), h('a', { class: 'knopf', href: '#/uebersicht' }, 'Zur Übersicht')));
  }
}

// ---------------------------------------------------------------- Banner „Spielberichte fehlen“ (oben auf jeder Seite)
const OHNE_BERICHTE_BAND = ['berichte', 'import', 'beitreten', 'steckbrief', 'spielplan'];
// ---------------------------------------------------------------- Scroll-Anker beim Neuzeichnen
let zuletztBeruehrt = null;
document.addEventListener('pointerdown', (e) => { zuletztBeruehrt = e.target; }, true);
document.addEventListener('keydown', (e) => { zuletztBeruehrt = e.target; }, true);
const karteKennung = (k) => (k.id ? { id: k.id } : { titel: k.querySelector(':scope > header h2')?.textContent || null });
/** Karte, in der zuletzt getippt wurde (falls sichtbar), mit ihrem Abstand zum oberen Bildschirmrand. */
function ankerMerken(main) {
  const el = zuletztBeruehrt;
  const k = el && main.contains(el) ? el.closest('.karte') : null;
  if (!k) return null;
  const r = k.getBoundingClientRect();
  if (r.bottom < 0 || r.top > window.innerHeight) return null;
  const kennung = karteKennung(k);
  return kennung.id || kennung.titel ? { ...kennung, top: r.top } : null;
}
function ankerHalten(a) {
  if (!a) return;
  const k = [...document.querySelectorAll('#inhalt .karte')].find((x) => (a.id ? x.id === a.id : karteKennung(x).titel === a.titel));
  if (!k) return;
  const verschub = k.getBoundingClientRect().top - a.top;
  if (Math.abs(verschub) > 1) window.scrollBy(0, verschub);
}

const BAND_LS = 'svgerl.berichteBand.v1'; // nur dieses Gerät: welche fehlenden Berichte mit „Später“ weggeklickt wurden
const LESEZEICHEN_LS = 'svgerl.lesezeichen.v1'; // nur dieses Gerät: hier kam schon ein Bericht per Lesezeichen an
const alsApp = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { return false; } };
const lesezeichenBekannt = () => localStorage.getItem(LESEZEICHEN_LS) === '1' || (!syncAktiv() && alle('bericht|').length > 0);
/** Alle fehlenden Berichte (eigene Spiele + ganze Liga), in Sammel-Reihenfolge: eigene zuerst, dann nächster Gegner, dann der Rest. */
export function fehlendeBerichte(M) {
  return berichtListe(M).filter((x) => !x.da);
}
function berichteBand(seiteId) {
  const M = zustand.M;
  if (!M || OHNE_BERICHTE_BAND.includes(seiteId)) return null;
  const fehlt = fehlendeBerichte(M);
  if (!fehlt.length) return null;
  // „Später“ gilt für genau diese Berichte – kommt ein neuer fehlender dazu, erscheint das Banner wieder
  let spaeter = [];
  try { spaeter = JSON.parse(localStorage.getItem(BAND_LS) || '[]'); } catch { spaeter = []; }
  if (fehlt.every((x) => spaeter.includes(String(x.s.id)))) return null;
  const n = fehlt.length;
  const spiele = fehlt.slice(0, 3).map((x) => `${spielText(M, x.s)} (${datum(x.s.datum, { jahr: false })})`).join(' · ') + (n > 3 ? ` · + ${n - 3} weitere` : '');
  const band = h('section', { class: 'berichte-band keindruck', role: 'region', 'aria-label': 'Fehlende Spielberichte' },
    h('div', { class: 'bb-text' },
      h('b', null, `${n} ${n === 1 ? 'Spielbericht fehlt' : 'Spielberichte fehlen'} – bitte hinzufügen`),
      h('div', { class: 'bb-spiele' }, spiele),
      h('div', { class: 'bb-hilfe' }, 'Knopf antippen → auf der ÖFB-Seite das Lesezeichen „SVG Erl Dashboard“ antippen → fertig.', n > 1 ? ' Danach „Weiter zum nächsten Bericht“.' : '', syncAktiv() ? ' Einer im Trainer-Team reicht – danach haben ihn alle.' : ''),
      alsApp() ? h('div', { class: 'bb-hilfe' }, h('b', null, 'Am Handy: '), 'In der App vom Home-Bildschirm gibt es keine Lesezeichen. Das Dashboard dafür im Browser öffnen (Safari bzw. Chrome).') : null,
      !lesezeichenBekannt() ? h('div', { class: 'bb-hilfe' }, 'Auf diesem Gerät noch kein Lesezeichen? ', h('a', { href: '#/einstellungen', onclick: () => setTimeout(() => document.getElementById('lesezeichen')?.scrollIntoView({ block: 'start' }), 500) }, 'Einmalig einrichten (2 Min.)')) : null),
    h('div', { class: 'bb-knoepfe' },
      h('button', { type: 'button', class: 'knopf primaer', onclick: () => berichtOeffnen(fehlt[0].s.url) }, icon('bericht'), n === 1 ? 'Jetzt hinzufügen' : `Jetzt hinzufügen (${n})`),
      h('button', { type: 'button', class: 'knopf text', title: 'Ausblenden, bis ein weiterer Bericht fehlt', onclick: () => { localStorage.setItem(BAND_LS, JSON.stringify(fehlt.map((x) => String(x.s.id)))); band.remove(); } }, 'Später')));
  return band;
}

// ---------------------------------------------------------------- Laden & Aktualisieren
async function laden() {
  const r = await ladeDaten();
  zustand.roh = r.daten; zustand.quelle = r.quelle; zustand.fehler = r.fehler;
  if (r.daten) {
    zustand.M = baueModell(r.daten, einstellungen());
    const name = r.daten.meta?.anzeigeName; if (name) document.getElementById('marke-name').textContent = name;
  }
}

let aktualisiertLaeuft = false;
async function aktualisieren() {
  if (aktualisiertLaeuft) return;
  aktualisiertLaeuft = true;
  const btn = document.getElementById('btn-aktualisieren');
  const label = btn.querySelector('span');
  const alterText = label.textContent;
  btn.classList.add('dreht'); btn.disabled = true;
  try {
    const g = geraet();
    const abruf = { owner: g.owner, repo: g.repo, token: g.abrufToken, branch: g.branch };
    if (g.abrufToken && g.owner && g.repo) {
      // Nur mit eigenem Abruf-Schlüssel (Betreuer des Dashboards): Abruf auf GitHub sofort starten
      label.textContent = 'Abruf läuft …';
      const start = await workflowStarten(abruf);
      toast('Abruf auf GitHub gestartet – dauert ca. 1–3 Minuten.', 4000);
      let lauf = null;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        try { lauf = await letzterLauf(abruf); } catch { lauf = null; }
        if (lauf && lauf.start >= start - 60e3 && lauf.status === 'completed') break;
        label.textContent = `Abruf läuft … ${Math.round((i + 1) * 5 / 6) / 10} Min`;
      }
      if (lauf?.ergebnis && lauf.ergebnis !== 'success') toast('Der Abruf meldet einen Fehler – Details in GitHub unter „Actions“.', 5000);
      // frische Datei direkt aus dem Repository (GitHub Pages braucht sonst noch 1–2 Minuten)
      const datei = await dateiLesen(abruf, 'data/data.json');
      if (datei) {
        const neu = JSON.parse(datei.text);
        if (!neu?.meta || !neu?.teams) throw new Error('data.json im Repository ist unvollständig.');
        zustand.roh = neu; zustand.quelle = 'netz'; zustand.fehler = null;
        cacheSchreiben(zustand.roh);
        zustand.M = baueModell(zustand.roh, einstellungen());
      }
      if (syncAktiv()) await synchronisieren();
    } else if (await istLokal()) {
      label.textContent = 'Abruf läuft …';
      const r = await lokalAbrufStarten();
      if (r.grund) toast(r.grund, 5000);
      else {
        toast('Die Daten werden vom ÖFB geholt – dauert etwa 3–5 Minuten.', 4500);
        const t0 = Date.now();
        let st = null;
        for (let i = 0; i < 160; i++) {
          await new Promise((res) => setTimeout(res, 3000));
          st = await lokalStatus();
          if (!st || !st.laeuft) break;
          label.textContent = `Abruf läuft … ${Math.round((Date.now() - t0) / 1000)} s`;
        }
        if (st && st.code) toast('Der Abruf meldet einen Fehler – Details im schwarzen Fenster „Dashboard starten“.', 6000);
      }
      await laden();
      if (syncAktiv()) await synchronisieren();
      toast(`Neu geladen · Stand ${datumZeit(zustand.roh?.meta?.stand)}`, 4500);
    } else {
      await laden();
      if (syncAktiv()) await synchronisieren();
      const stand = zustand.roh?.meta?.stand;
      toast(zustand.quelle === 'netz' ? `Neu geladen · Stand ${datumZeit(stand)}${syncAktiv() ? ' · Eingaben des Teams abgeglichen' : ''}. Neue ÖFB-Daten holt GitHub automatisch jede Stunde.` : 'Keine Verbindung – zeige gespeicherte Daten.', 6000);
    }
    render();
  } catch (e) {
    toast(`Aktualisieren fehlgeschlagen: ${e.message}`, 6000);
  } finally {
    btn.classList.remove('dreht'); btn.disabled = false; label.textContent = alterText;
    aktualisiertLaeuft = false;
  }
}

// ---------------------------------------------------------------- Spielberichte (Bookmarklet / Einfügen)
let berichtFenster = null;
function berichtOeffnen(url) {
  const voll = url.startsWith('http') ? url : `https://vereine.oefb.at${url}`;
  berichtFenster = window.open(voll, 'oefb-spielbericht');
  if (!berichtFenster) location.href = voll;
}
const sendungen = new Map(); // je Lesezeichen-Klick: { antwort } – das Lesezeichen sendet alle 0,5 s, bis es eine Antwort hat
const WARTE = { typ: 'svg-erl-warte', text: 'Bitte im Dashboard-Tab bestätigen …' };
/** Rohdaten des zuletzt empfangenen Berichts (nur in diesem Tab) – zum Herunterladen, falls etwas nicht erkannt wurde. */
let letzteRoh = null;
export const letzteRohdaten = () => letzteRoh;
export function rohdatenHerunterladen(roh = letzteRoh?.roh) {
  if (!roh) return;
  const blob = new Blob([JSON.stringify(roh, null, 1)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: 'spielbericht-rohdaten.json' });
  document.body.appendChild(a); a.click(); a.remove();
}
const tickerInfo = (b) => (b.ticker?.length ? `Liveticker: ${b.ticker.length} Einträge` : 'kein Liveticker gefunden');
export async function berichtUebernehmen(roh, antwortAn, antwortOrigin = 'https://vereine.oefb.at') {
  const sende = (m) => { try { antwortAn?.postMessage(m, antwortOrigin); } catch { /* Fenster zu */ } };
  const schluessel = `${roh?.quelle}|${roh?.zeit}`;
  const bisher = sendungen.get(schluessel);
  if (bisher) { sende(bisher.antwort || WARTE); return; }
  const sendung = {};
  sendungen.set(schluessel, sendung);
  const antworte = (m) => { sendung.antwort = m; sende(m); };
  letzteRoh = { roh, zeit: Date.now() };
  let b;
  try { b = parseBericht(roh); } catch (e) {
    antworte({ typ: 'svg-erl-fehler', text: 'Bericht nicht erkannt – bitte im Dashboard-Tab nachsehen.' });
    const roheDaten = () => rohdatenHerunterladen(roh);
    const w = await dialog({ titel: 'Spielbericht nicht erkannt', inhalt: h('div', null, h('p', null, e.message), h('p', { class: 'klein' }, 'Bitte das Lesezeichen auf einer Spielbericht-Seite von vereine.oefb.at antippen (Adresse enthält „Spielbericht“). Klappt es dort auch nicht, hat der ÖFB vermutlich das Seitenformat geändert: „Rohdaten herunterladen“ und die Datei in den Dashboard-Ordner legen, dann kann das Dashboard angepasst werden.')),
      knoepfe: [{ text: 'Rohdaten herunterladen', wert: 'roh' }, { text: 'Schließen', wert: null, primaer: true }] });
    if (w === 'roh') roheDaten();
    return;
  }
  if (!b.id) {
    antworte({ typ: 'svg-erl-fehler', text: 'Spiel nicht zuordenbar – bitte den Bericht direkt aus dem ÖFB-Spielplan öffnen.' });
    await dialog({ titel: 'Spiel nicht zuordenbar', inhalt: h('p', null, 'Im Bericht fehlt die Spiel-Nummer. Bitte die Seite direkt aus dem ÖFB-Spielplan öffnen.') });
    return;
  }
  const z = (typ) => b.ereignisse.filter((e) => typ.includes(e.typ)).length;
  const alt = lies(`bericht|${b.id}`);
  const vorhanden = !!alt;
  // Seite nur mit Liveticker (ohne Aufstellung/Ereignisse): an den vorhandenen Bericht anhängen
  if (!b.anzahl.start && !b.ereignisse.length) {
    if (!alt) {
      antworte({ typ: 'svg-erl-fehler', text: 'Erst den Spielbericht (Seite mit Aufstellung) übernehmen, dann den Liveticker.' });
      await dialog({ titel: 'Erst den Spielbericht übernehmen', inhalt: h('p', null, `Auf dieser Seite steht nur der Liveticker (${b.ticker.length} Einträge). Bitte zuerst den Spielbericht dieses Spiels mit Aufstellung übernehmen und danach hier noch einmal das Lesezeichen antippen.`) });
      return;
    }
    schreib(`bericht|${b.id}`, { ...alt, ticker: b.ticker, tickerQuelle: b.tickerQuelle, tickerGeprueft: true });
    ctx.neuBerechnen();
    antworte({ typ: 'svg-erl-ok', info: `${alt.heimName || 'Heim'} – ${alt.gastName || 'Gast'} · ${tickerInfo(b)}`, naechste: null });
    toast(`Liveticker übernommen ✓ (${b.ticker.length} Einträge)`);
    return;
  }
  // Ticker diesmal nicht gefunden, aber früher schon (z. B. von einer eigenen Ticker-Seite): behalten
  if (!b.ticker.length && alt?.ticker?.length) { b.ticker = alt.ticker; b.tickerQuelle = alt.tickerQuelle; }
  const bekannt = zustand.M?.spiele.find((x) => x.id === b.id);
  const vollstaendig = b.anzahl.start >= 18 && (b.ohneTeam || 0) <= 2;
  // Bekanntes Spiel mit vollständiger Aufstellung: ohne Rückfrage übernehmen (spart den Wechsel in diesen Tab).
  if (!bekannt || !vollstaendig) {
    sende(WARTE);
    const ok = await dialog({
      titel: vorhanden ? 'Spielbericht aktualisieren?' : 'Spielbericht übernehmen?',
      inhalt: h('div', null,
        h('p', null, h('b', null, `${b.heimName || 'Heim'} – ${b.gastName || 'Gast'}`), b.toreLautBericht ? ` (${b.toreLautBericht[0]}:${b.toreLautBericht[1]})` : ''),
        h('p', { class: 'infobox warn' }, !bekannt ? 'Dieses Spiel steht nicht im Spielplan des Dashboards (z. B. ein Spiel zweier Vereine, deren Spielplan nicht direkt lesbar ist). Es wird trotzdem ausgewertet.' : `Die Aufstellung ist unvollständig: nur ${b.anzahl.start} Startspieler erkannt${b.ohneTeam ? `, ${b.ohneTeam} Ereignisse ohne Team` : ''}. Bitte prüfen, ob die ÖFB-Seite ganz geladen war.`),
        h('ul', { class: 'liste-einfach' },
          h('li', null, `Aufstellung: ${b.anzahl.start} Startelf, ${b.anzahl.ersatz} Ersatz`),
          h('li', null, `Tore: ${z(['TOR', 'ELF', 'ET'])} (davon Elfmeter ${z(['ELF'])}, Eigentore ${z(['ET'])})`),
          h('li', null, `Karten: ${z(['GELB'])} Gelb, ${z(['GR'])} Gelb-Rot, ${z(['ROT'])} Rot`),
          h('li', null, `Wechsel: ${z(['WECHSEL'])}`),
          h('li', null, tickerInfo(b)))),
      knoepfe: [{ text: 'Abbrechen', wert: false }, { text: 'Übernehmen', wert: true, primaer: true }],
    });
    if (!ok) { antworte({ typ: 'svg-erl-fehler', text: 'Nicht übernommen.' }); return; }
  }
  schreib(`bericht|${b.id}`, b);
  ctx.neuBerechnen();
  const liste = berichtListe(zustand.M);
  const naechste = naechsterFehlender(zustand.M, b.id);
  const tore = b.toreLautBericht ? ` ${b.toreLautBericht[0]}:${b.toreLautBericht[1]}` : '';
  antworte({
    typ: 'svg-erl-ok',
    info: `${b.heimName || 'Heim'} – ${b.gastName || 'Gast'}${tore} · ${b.anzahl.start} + ${b.anzahl.ersatz} Spieler, ${z(['TOR', 'ELF', 'ET'])} Tore, ${z(['WECHSEL'])} Wechsel · ${tickerInfo(b)}`,
    fortschritt: liste.length ? `${liste.filter((x) => x.da).length} von ${liste.length} Berichten` : '',
    naechste: naechste ? { url: oefbUrl(naechste.s.url), text: `${spielText(zustand.M, naechste.s)} (${datum(naechste.s.datum, { jahr: false })})` } : null,
  });
  toast(vorhanden ? 'Spielbericht aktualisiert ✓' : 'Spielbericht übernommen ✓');
  if (location.hash.startsWith('#/import')) {
    const s = zustand.M?.spiele.find((x) => x.id === b.id);
    if (s && (s.heim === zustand.M.ich || s.gast === zustand.M.ich)) ctx.navigiere(`erfassen/${encodeURIComponent(b.id)}`);
    else if (s) ctx.navigiere(`gegner/${encodeURIComponent(s.heim === zustand.M.ich ? s.gast : s.heim)}/spieler`);
    else ctx.navigiere('erfassen');
  }
}
window.addEventListener('message', (e) => {
  if (!e.data || e.data.typ !== 'svg-erl-spielbericht' || !e.data.daten) return;
  let host = '';
  try { host = new URL(e.origin).hostname; } catch { return; }
  if (!/(^|\.)oefb\.at$/.test(host)) return; // nur Nachrichten von ÖFB-Seiten annehmen
  try { localStorage.setItem(LESEZEICHEN_LS, '1'); } catch { /* egal */ }
  berichtUebernehmen(e.data.daten, e.source, e.origin);
});

// ---------------------------------------------------------------- Start
/** Einladungslink (#/beitreten/CODE): Code merken und sofort aus Adresszeile und Verlauf entfernen. */
function einladungAusAdresse() {
  const m = location.hash.match(/^#\/beitreten\/(.+)$/);
  if (!m) return;
  ctx.einladung = decodeURIComponent(m[1]);
  history.replaceState(null, '', `${location.pathname}${location.search}#/beitreten`);
}

async function start() {
  // Nicht in fremden Seiten (iframe) laufen – schützt vor untergeschobenen Klicks
  if (window.top !== window.self) { document.body.textContent = 'Das Dashboard kann nur direkt geöffnet werden.'; return; }
  einladungAusAdresse();
  window.addEventListener('hashchange', einladungAusAdresse);
  if (!window.name) window.name = 'svgerl'; // damit das Lesezeichen dieses Fenster wiederfindet
  baueNavigation();
  document.getElementById('btn-aktualisieren').addEventListener('click', aktualisieren);
  window.addEventListener('hashchange', render);
  aufAenderung((key) => {
    if (key === '__sync') { zeigeStand(); return; }
    if (key === '__fern') { fernNeuZeichnen(); return; }
    if (key === '__import' || key.startsWith('einst|')) ctx.neuBerechnen();
  });
  const lokal = await istLokal();
  let sicherungGelesen = true;
  if (lokal) {
    // Sicherung von der Festplatte zuerst einlesen (neuerer Eintrag gewinnt) – so geht nichts verloren,
    // auch wenn die Browserdaten gelöscht wurden.
    const text = await sicherungLaden();
    if (text === undefined) sicherungGelesen = false;
    else if (text) { try { importieren(text); } catch (e) { sicherungGelesen = false; console.warn('Sicherung nicht lesbar', e); } }
  }
  await laden();
  render();
  if (syncAktiv()) synchronisieren();
  syncTaktStarten();
  // Nur sichern, wenn die alte Sicherung gelesen werden konnte – sonst würde sie überschrieben.
  if (lokal && sicherungGelesen) lokaleSicherungAn();
  else if (lokal) toast('Die Sicherung auf der Festplatte ließ sich nicht lesen. Es wird nichts überschrieben – bitte das schwarze Fenster schließen und „Dashboard starten“ neu öffnen. Hilft das nicht: Im Ordner „sicherung“ liegen Tageskopien.', 9000);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  versionPruefen(false);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) versionPruefen(true); });
  window.addEventListener('focus', () => versionPruefen(true));
  // alle 30 Minuten still prüfen, ob es neue Daten gibt (wenn das Fenster offen bleibt)
  setInterval(async () => {
    if (document.hidden) return;
    versionPruefen(false);
    const vorher = zustand.roh?.meta?.stand;
    await laden();
    if (zustand.roh?.meta?.stand !== vorher) { render(); toast('Neue Daten geladen'); }
  }, 30 * 60e3);
}
// ---------------------------------------------------------------- Neue Version des Dashboards
// version.json wird bei jedem Veröffentlichen neu geschrieben („Neue Version veröffentlichen.cmd“).
// Wer die App lange im Hintergrund offen hat, bekommt die neue Version beim Zurückholen:
// automatisch, wenn gerade nichts eingetippt wird, sonst mit einem Hinweis zum Neuladen.
const NEU_GELADEN_SS = 'svgerl.neueVersion';
let geladeneVersion = null;
let versionZuletzt = 0;
const tipptGerade = () => {
  const a = document.activeElement;
  return !!(a && (a.matches?.('input, textarea, select, [contenteditable="true"]') || a.closest?.('dialog[open]'))) || !!document.querySelector('dialog[open]');
};
async function versionPruefen(zurueckgeholt) {
  if (!navigator.onLine || Date.now() - versionZuletzt < 60e3) return;
  versionZuletzt = Date.now();
  let v = null;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok) v = await r.json();
  } catch { return; }
  if (!v || typeof v.version !== 'string') return;
  if (!geladeneVersion) {
    geladeneVersion = v.version;
    const neu = sessionStorage.getItem(NEU_GELADEN_SS);
    if (neu) { sessionStorage.removeItem(NEU_GELADEN_SS); toast(neu, 6000); }
    return;
  }
  if (v.version === geladeneVersion) return;
  const text = 'Neue Version des Dashboards geladen' + (v.neu ? `: ${String(v.neu).slice(0, 140)}` : '.');
  if (zurueckgeholt && !tipptGerade()) { neuLaden(text); return; }
  updateHinweis(text);
}
function neuLaden(text) {
  try { sessionStorage.setItem(NEU_GELADEN_SS, text); } catch {}
  location.reload();
}
function updateHinweis(text) {
  if (document.getElementById('update-hinweis')) return;
  const el = h('div', { id: 'update-hinweis', class: 'update-hinweis keindruck', role: 'status' },
    h('span', null, h('b', null, 'Neue Version verfügbar. '), 'Deine Eingaben bleiben erhalten.'),
    h('button', { type: 'button', class: 'knopf primaer', onclick: () => neuLaden(text) }, 'Jetzt neu laden'),
    h('button', { type: 'button', class: 'knopf text', onclick: () => el.remove() }, 'Später'));
  document.body.appendChild(el);
}

let sicherungsTimer = null;
function lokaleSicherungAn() {
  const jetzt = () => { clearTimeout(sicherungsTimer); sicherungsTimer = null; sicherungSchreiben(exportieren()); };
  const bald = () => { clearTimeout(sicherungsTimer); sicherungsTimer = setTimeout(jetzt, 800); };
  aufAenderung((key) => { if (key !== '__sync') bald(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && sicherungsTimer) jetzt(); });
  bald();
}
start();
