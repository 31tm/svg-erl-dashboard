// Liveticker aus den ÖFB-Spielberichten: einlesen (beim Lesezeichen-Import) und grob auswerten.
// Der Ticker wird von Vereinsleuten geschrieben – Umfang und Stil schwanken stark. Deshalb wird tolerant gelesen,
// nur nach klaren Stichwörtern gezählt und überall gezeigt, auf wie vielen Spielen eine Zahl beruht.
// Bewusst ohne Import aus daten.js/analyse.js (daten.js nutzt dieses Modul beim Einlesen).

const kleinNorm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const woerter = (s) => String(s || '').split(/\s+/).filter(Boolean).length;
const median = (a) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
/** Ganzer Satz und nicht bloß eine Wechsel-/Kartenzeile wie „23' Fabio Messner für Marcel Fankhauser“. */
const satz = (t) => woerter(t) >= 5 && !(woerter(t) <= 7 && (/\sfür\s/i.test(t) || MERKMALE.wechsel.test(t) || MERKMALE.karte.test(t)));

export function ohneHtml(s) {
  return String(s ?? '')
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ').trim();
}

function minuteLesen(m) {
  const t = String(m ?? '').trim();
  const r = t.match(/^(\d{1,3})\s*(?:\+\s*(\d{1,2}))?/);
  if (!r || +r[1] > 130) return null;
  return { min: r[2] ? `${+r[1]}+${+r[2]}` : String(+r[1]), basis: +r[1], nachspiel: +(r[2] || 0) };
}

// ---------------------------------------------------------------- Einlesen
const TEXT_FELDER = ['text', 'tickerText', 'tickertext', 'kommentar', 'beschreibung', 'nachricht', 'inhalt', 'bemerkung', 'meldung', 'content', 'body', 'message', 'langtext', 'kurztext', 'titel', 'title', 'headline', 'info'];
const MIN_FELDER = ['minute', 'min', 'spielminute', 'tickerMinute', 'zeit', 'time', 'spielzeit'];
const TEAM_FELDER = ['heim', 'istHeim', 'mannschaft', 'team', 'seite', 'heimGast'];

function feld(o, namen) {
  for (const n of namen) {
    if (o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n];
    const k = Object.keys(o).find((x) => x.toLowerCase() === n.toLowerCase());
    if (k && o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k];
  }
  return undefined;
}
function textVon(o) {
  let best = '';
  for (const n of TEXT_FELDER) {
    const v = feld(o, [n]);
    if (typeof v === 'string') { const s = ohneHtml(v); if (s.length > best.length) best = s; }
  }
  if (!best) for (const v of Object.values(o)) if (typeof v === 'string') { const s = ohneHtml(v); if (woerter(s) >= 4 && s.length > best.length) best = s; }
  return best;
}
function teamFeld(o) {
  const ti = feld(o, TEAM_FELDER);
  if (ti === true || /^heim/i.test(String(ti))) return 'heim';
  if (ti === false || /^gast/i.test(String(ti))) return 'gast';
  return null;
}
function lauf(obj, fn, tiefe = 0) {
  if (tiefe > 12 || obj === null || typeof obj !== 'object') return;
  if (Array.isArray(obj)) { fn(null, obj); obj.forEach((v) => lauf(v, fn, tiefe + 1)); return; }
  for (const [k, v] of Object.entries(obj)) { if (Array.isArray(v)) fn(k, v); lauf(v, fn, tiefe + 1); }
}

/** Ticker in den Seitendaten (appPreloads): eine Liste von Einträgen mit Minute und längerem Text. */
function ausDaten(daten) {
  let best = null, bestScore = 0;
  const gesehen = new Set();
  lauf(daten, (k, v) => {
    if (gesehen.has(v) || v.length < 3) return;
    gesehen.add(v);
    const objs = v.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
    if (objs.length < 3) return;
    const eintraege = objs.map((o) => ({ text: textVon(o), minRoh: feld(o, MIN_FELDER), team: teamFeld(o) }));
    const gut = eintraege.filter((e) => e.text.length >= 12 && woerter(e.text) >= 3);
    if (gut.length < 3 || gut.length < objs.length * 0.4) return;
    const tickerName = /ticker|kommentar|live/i.test(k || '');
    const mitMinute = gut.filter((e) => minuteLesen(e.minRoh)).length;
    if (!tickerName && (mitMinute < gut.length * 0.5 || median(gut.map((e) => woerter(e.text))) < 6 || gut.filter((e) => satz(e.text)).length < 3)) return;
    const score = gut.length + gut.filter((e) => woerter(e.text) >= 5).length * 2 + (tickerName ? 50 : 0);
    if (score > bestScore) { bestScore = score; best = gut; }
  });
  return best;
}

const MIN_ZEILE = /^(\d{1,3})(?:\s*\+\s*(\d{1,2}))?\s*(?:['’´′`]+|\.?\s*min(?:ute)?\.?)(?:\s*[-–:]?\s+(.*))?$/i;
const ENDE_ZEILE = /^(aufstellung(en)?|statistik(en)?|tabelle|spielinfo(rmationen)?|impressum|datenschutz|kontakt|news|neuigkeiten|weitere spiele|bildergalerie|fotos|video|kommentare)$/i;
function zeilenLesen(zeilen, start, max) {
  const out = [];
  let akt = null;
  for (let i = start; i < Math.min(zeilen.length, start + max); i++) {
    const z = zeilen[i];
    if (out.length + (akt ? 1 : 0) >= 3 && ENDE_ZEILE.test(z)) break;
    const m = z.match(MIN_ZEILE);
    if (m && +m[1] <= 130) {
      if (akt) out.push(akt);
      akt = { minRoh: m[2] ? `${m[1]}+${m[2]}` : m[1], teile: m[3] ? [m[3]] : [] };
      continue;
    }
    if (akt && akt.teile.length < 4 && z.length <= 400) akt.teile.push(z);
  }
  if (akt) out.push(akt);
  return out.map((e) => ({ minRoh: e.minRoh, text: e.teile.join(' – '), team: null })).filter((e) => woerter(e.text) >= 3);
}
/** Ticker im sichtbaren Seitentext: nach einer Überschrift „Liveticker“/„Ticker“ Zeilen mit Minute (87' …). */
function ausText(text) {
  const zeilen = String(text || '').split(/\r?\n/).map((z) => z.trim()).filter(Boolean);
  if (!zeilen.length) return [];
  const starts = [];
  zeilen.forEach((z, i) => { if (/^(live\s*-?\s*ticker|ticker|live)$/i.test(z)) starts.push(i + 1); });
  let best = [];
  for (const s of starts) { const e = zeilenLesen(zeilen, s, 1500); if (e.filter((x) => satz(x.text)).length >= 3 && e.length > best.length) best = e; }
  if (best.length < 3) {
    // ohne Überschrift nur, wenn es eindeutig nach einem Ticker aussieht (viele ganze Sätze mit Minute)
    const e = zeilenLesen(zeilen, 0, zeilen.length);
    if (e.filter((x) => satz(x.text)).length >= 6 && median(e.map((x) => woerter(x.text))) >= 6) best = e;
  }
  return best;
}

/**
 * Ticker aus den Rohdaten des Lesezeichens (preloads + sichtbarer Text).
 * Ergebnis: { ticker: [{ min, basis, nachspiel, text, team? }], quelle: 'daten'|'text'|null }
 */
export function tickerAusRoh(roh) {
  const daten = roh?.preloads || roh?.daten || roh;
  let liste = null, quelle = null;
  try { liste = ausDaten(daten); if (liste) quelle = 'daten'; } catch { liste = null; }
  if (!liste || liste.length < 3) {
    const t = ausText(roh?.text);
    if (t.length >= 3) { liste = t; quelle = 'text'; }
  }
  if (!liste) return { ticker: [], quelle: null };
  const gesehen = new Set();
  const ticker = [];
  liste.forEach((e, i) => {
    const mi = minuteLesen(e.minRoh);
    const text = ohneHtml(e.text).slice(0, 260);
    const k = `${mi?.min ?? ''}|${text}`;
    if (!text || gesehen.has(k)) return;
    gesehen.add(k);
    const x = { min: mi?.min ?? '', basis: mi?.basis ?? null, nachspiel: mi?.nachspiel ?? 0, text, i };
    if (e.team) x.team = e.team;
    ticker.push(x);
  });
  // Viele Ticker stehen „neueste zuerst“ – nach Spielminute sortieren, bei gleicher Minute die Reihenfolge der Quelle umdrehen
  const neuesteZuerst = ticker.length >= 3 && (ticker[0].basis ?? 0) > (ticker[ticker.length - 1].basis ?? 0);
  ticker.sort((a, b) => ((a.basis ?? -1) + a.nachspiel / 100) - ((b.basis ?? -1) + b.nachspiel / 100) || (neuesteZuerst ? b.i - a.i : a.i - b.i));
  return { ticker: ticker.slice(0, 150).map(({ i, ...rest }) => rest), quelle };
}

// ---------------------------------------------------------------- Stichwörter
const W = (muster) => new RegExp(muster, 'i');
export const MERKMALE = {
  tor: W('(^|[^a-zäöüß])(tor|tooo+r|treffer|trifft|netzt|eingenetzt|versenkt|erzielt|einschieben|schiebt [^.]*ein|ausgleich|führungstreffer|anschlusstreffer|doppelpack)([^a-zäöüß]|$)|\\b\\d{1,2}\\s*:\\s*\\d{1,2}\\b'),
  grosschance: W('(großchance|grosschance|riesenchance|hundertprozentig|100-?prozentig|alleine? vor|frei vor (dem )?(tor|keeper|torhüter|torwart)|pfosten|latte|aluminium|auf der linie|glanzparade|muss (das|den) (tor|ball)|unglaublich vergeben|hätte .{0,30}müssen)'),
  chance: W('(chance|möglichkeit|gefährlich|gefahr|knapp (vorbei|drüber|daneben|über|neben)|verzieht|(rechts|links|weit|deutlich|haarscharf|am tor|am kasten|am gehäuse) vorbei|vorbei(geschossen|geschoben|geköpft|gesetzt)|drüber|daneben|übers tor|neben das tor|pariert|(^|[^a-zäöüß])hält([^a-zäöüß]|$)|abgewehrt|rettet|geklärt|klärt|parade|abschluss|schuss|schießt|kopfball|köpft|scheitert|vergibt|verfehlt|versucht es|probiert es|zieht ab|knallt|hämmert|pfosten|latte)'),
  ecke: W('((^|[^a-zäöüß])(ecke|ecken|eckball|eckbälle|eckstoß|corner)([^a-zäöüß]|$))'),
  freistoss: W('(freistoß|freistoss|freistöße|freistösse)'),
  elfmeter: W('(elfmeter|strafstoß|strafstoss|penalty|(^|[^a-zäöüß])elfer([^a-zäöüß]|$)|vom punkt)'),
  einwurf: W('einwurf'),
  abseits: W('abseits'),
  parade: W('(pariert|(^|[^a-zäöüß])hält([^a-zäöüß]|$)|glanzparade|parade|rettet|fischt|entschärft|keeper|torwart|torhüter|goalie|tormann)'),
  kopfball: W('(kopfball|köpft|köpfel|per kopf|mit dem kopf)'),
  distanz: W('(distanz|weitschuss|fernschuss|zweiten reihe|aus \\d+ metern|aus gut \\d+|aus großer entfernung|sonntagsschuss|von weit)'),
  konter: W('(konter|gegenstoß|gegenstoss|umschalt|tempogegenstoß)'),
  flanke: W('(flanke|flankt|hereingabe|hereingegeben|querpass|stanglpass|stanglpaß)'),
  kombination: W('(kombination|doppelpass|steilpass|steilen pass|zuspiel|durchgesteckt|spielzug|pass von|vorlage|auflage)'),
  fehler: W('(fehler|patzer|fehlpass|ballverlust|missverständnis|geschenk|leichtfertig|verliert den ball|fehlgriff)'),
  nachschuss: W('(nachschuss|abpraller|nachsetzen|staubt|abstauber)'),
  eigentor: W('eigentor'),
  karte: W('(gelbe karte|gelb-rot|gelbrot|rote karte|verwarnung|(^|[^a-zäöüß])(gelb|rot)([^a-zäöüß]|$)|ausschluss|platzverweis)'),
  wechsel: W('(wechsel|kommt für|kommt rein|ausgewechselt|eingewechselt|ersetzt)'),
};
// „vor dem Tor“, „aufs Tor“, „am Tor vorbei“ … meinen das Tor als Ort, nicht einen Treffer
const TOR_ALS_ORT = /(^|[^a-zäöüß])(vor|aufs|ans|am|neben|über|übers|ins|in|aus|leere[ns]?|kurze[ns]?|lange[ns]?)\s+(das\s+|dem\s+|den\s+|leere[ns]?\s+)?tor([^a-zäöüß]|$)/gi;
export function merkmale(text) {
  const out = new Set();
  const ohneOrt = String(text).replace(TOR_ALS_ORT, ' ');
  for (const [k, re] of Object.entries(MERKMALE)) if (re.test(k === 'tor' ? ohneOrt : text)) out.add(k);
  return out;
}

// ---------------------------------------------------------------- Wer ist gemeint?
const STOP = new Set(['sv', 'svg', 'fc', 'sc', 'sk', 'spg', 'usv', 'asv', 'tsv', 'wsg', 'sg', 'fsg', 'esv', 'atsv', 'spvgg', 'union', 'sportverein', 'sportclub', 'verein', 'fussball', 'fußball', 'fussballclub', 'tirol', 'amateure', 'juniors', 'ii', '1b']);
const HEIM_WORT = W('(hausherren|gastgeber|heimischen|heimelf|heimteam|heimmannschaft)');
const GAST_WORT = W('(gäste|gästen|gastmannschaft|auswärtsteam|gastelf)');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wortRe = (w) => new RegExp(`(^|[^a-zäöüß0-9])${esc(w)}([^a-zäöüß0-9]|$)`, 'i');

function teamWoerter(name, kurz) {
  const w = new Set();
  if (kurz && kurz.length >= 3 && kurz !== '?') w.add(kurz.toLowerCase());
  for (const t of String(name || '').split(/[\s\-/,.]+/)) { const l = t.toLowerCase(); if (l.length >= 4 && !STOP.has(l)) w.add(l); }
  return [...w];
}

function kontext(details, info) {
  const heimW = teamWoerter(details.heimName, info?.heimKurz), gastW = teamWoerter(details.gastName, info?.gastKurz);
  const beide = new Set(heimW.filter((w) => gastW.includes(w)));
  const teams = [...heimW.filter((w) => !beide.has(w)).map((w) => ({ re: wortRe(w), seite: 'heim' })), ...gastW.filter((w) => !beide.has(w)).map((w) => ({ re: wortRe(w), seite: 'gast' }))];
  const spieler = [];
  const nachnamen = new Map();
  for (const seite of ['heim', 'gast']) {
    const a = details.aufstellung?.[seite] || { start: [], ersatz: [] };
    for (const p of [...(a.start || []), ...(a.ersatz || [])]) {
      const name = String(p.name || '').trim();
      if (!name) continue;
      const nn = name.split(/\s+/).slice(-1)[0];
      const eintrag = { name, seite, torwart: /tor/i.test(p.pos || '') };
      spieler.push({ ...eintrag, re: wortRe(name) });
      if (nn.length >= 3) { const k = nn.toLowerCase(); nachnamen.set(k, nachnamen.has(k) ? null : { ...eintrag, re: wortRe(nn) }); }
    }
  }
  for (const v of nachnamen.values()) if (v) spieler.push(v);
  return { teams, spieler };
}

function erwaehnt(text, K) {
  const treffer = [];
  for (const t of K.teams) { const m = text.match(t.re); if (m) treffer.push({ pos: m.index, seite: t.seite, art: 'team' }); }
  let m = text.match(HEIM_WORT); if (m) treffer.push({ pos: m.index, seite: 'heim', art: 'team' });
  m = text.match(GAST_WORT); if (m) treffer.push({ pos: m.index, seite: 'gast', art: 'team' });
  const spieler = new Map();
  for (const p of K.spieler) { const x = text.match(p.re); if (x && !spieler.has(p.name)) spieler.set(p.name, { pos: x.index, seite: p.seite, art: 'spieler', name: p.name, torwart: p.torwart }); }
  return [...treffer, ...spieler.values()].sort((a, b) => a.pos - b.pos);
}

const andere = (s) => (s === 'heim' ? 'gast' : s === 'gast' ? 'heim' : null);
/** Welche Mannschaft „hat“ diesen Eintrag (Chance, Ecke …)? */
function seiteVon(e, text, mk, K) {
  if (e.team === 'heim' || e.team === 'gast') return e.team;
  const fuer = text.match(/(^|[^a-zäöüß])(für|fuer)\s+(den\s+|die\s+|das\s+)?([a-zäöüß-]+)/i);
  if (fuer) { const w = fuer[4].toLowerCase(); const t = K.teams.find((x) => x.re.test(w)); if (t) return t.seite; if (HEIM_WORT.test(w)) return 'heim'; if (GAST_WORT.test(w)) return 'gast'; }
  const liste = erwaehnt(text, K);
  if (!liste.length) return null;
  const erst = liste[0];
  if (erst.art === 'spieler' && erst.torwart && (mk.has('chance') || mk.has('parade'))) {
    const feld = liste.find((x) => !x.torwart && x.seite !== erst.seite);
    return feld ? feld.seite : andere(erst.seite);
  }
  return erst.seite;
}

// ---------------------------------------------------------------- Lesen und mit den Toren verknüpfen
const memo = new WeakMap();
const zeitVon = (e) => (e.basis ?? 0) + (e.nachspiel || 0) / 10;

/**
 * Ticker eines Spiels mit Merkmalen, Mannschaft und den Toren verknüpft.
 * tore: die Tore des Spiels ({ basis, nachspiel, team, spieler, elfmeter, eigentor }) · info: { heimKurz, gastKurz }
 */
export function tickerLesen(details, tore = [], info = null) {
  if (!details?.ticker?.length) return null;
  if (memo.has(details)) return memo.get(details);
  const K = kontext(details, info);
  const eintraege = details.ticker.map((e) => {
    const text = String(e.text || '');
    const mk = merkmale(text);
    const seite = seiteVon(e, text, mk, K);
    const genannt = erwaehnt(text, K).filter((x) => x.art === 'spieler' && !x.torwart && x.seite === seite).map((x) => x.name);
    return { ...e, mk, seite, spieler: [...new Set(genannt)], torIndex: null };
  });
  // Tore verknüpfen: Eintrag in der Torminute (±1) mit Tor-Wort, sonst der nächste passende Eintrag
  const torInfo = tore.map((g, gi) => {
    if (g.basis === null || g.basis === undefined) return { g, eintrag: null, vorher: [] };
    const nah = eintraege.filter((e) => e.basis !== null && Math.abs(e.basis - g.basis) <= 1 && e.torIndex === null && !e.mk.has('wechsel'));
    const mitTor = nah.filter((e) => e.mk.has('tor') || e.mk.has('eigentor') || (g.elfmeter && e.mk.has('elfmeter')));
    const wahl = (mitTor.length ? mitTor : nah.filter((e) => !e.mk.has('karte')))
      .sort((a, b) => Math.abs(zeitVon(a) - zeitVon(g)) - Math.abs(zeitVon(b) - zeitVon(g)))[0] || null;
    if (wahl && (mitTor.length || woerter(wahl.text) >= 4)) wahl.torIndex = gi;
    const eintrag = wahl && wahl.torIndex === gi ? wahl : null;
    // Standard kurz davor (bis 2 Minuten) von derselben Mannschaft
    const vorher = eintraege.filter((e) => e !== eintrag && e.basis !== null && g.basis - e.basis >= 0 && g.basis - e.basis <= 2 && (e.mk.has('ecke') || e.mk.has('freistoss') || e.mk.has('einwurf')) && (!e.seite || e.seite === g.team));
    return { g, eintrag, vorher };
  });
  const ergebnis = { eintraege, tore: torInfo.map((x) => ({ ...x, ...herkunft(x) })) };
  memo.set(details, ergebnis);
  return ergebnis;
}

/** Vorschlag für die Torentstehung (Schlüssel wie in ENTSTEHUNG) und Art des Abschlusses. */
function herkunft({ g, eintrag, vorher }) {
  const mk = eintrag ? eintrag.mk : new Set();
  let k = null;
  if (g.elfmeter || mk.has('elfmeter')) k = 'elfmeter';
  else if (g.eigentor || mk.has('eigentor')) k = null;
  else if (mk.has('ecke')) k = 'ecke';
  else if (mk.has('freistoss')) k = 'freistoss';
  else if (mk.has('einwurf')) k = 'einwurf';
  else if (mk.has('konter')) k = 'konter';
  else if (mk.has('fehler')) k = 'fehler';
  else if (vorher.length) { const v = vorher[vorher.length - 1].mk; k = v.has('ecke') ? 'ecke' : v.has('freistoss') ? 'freistoss' : 'einwurf'; }
  else if (mk.has('kombination') || mk.has('flanke')) k = 'aufbau';
  const art = mk.has('kopfball') ? 'kopfball' : mk.has('distanz') ? 'distanz' : mk.has('nachschuss') ? 'nachschuss' : null;
  return { vorschlag: k, art, text: eintrag?.text || (vorher.length ? vorher[vorher.length - 1].text : null) };
}

/** Vorschlag aus dem Ticker für ein Tor eines Spiels (t aus teamSpiele/sicht, e aus t.spiel.ereignisse). */
export function tickerTor(t, e) {
  const L = tickerLesen(t.details, t.spiel?.ereignisse || [], { heimKurz: t.spiel?.heimInfo?.kurz, gastKurz: t.spiel?.gastInfo?.kurz });
  if (!L) return null;
  const i = (t.spiel?.ereignisse || []).indexOf(e);
  return i >= 0 ? L.tore[i] || null : null;
}

// ---------------------------------------------------------------- Auswertung über mehrere Spiele (aus Sicht eines Teams)
const ABS = (b) => (b === null || b === undefined ? -1 : b <= 15 ? 0 : b <= 30 ? 1 : b <= 45 ? 2 : b <= 60 ? 3 : b <= 75 ? 4 : 5);
export const ART_TEXT = { kopfball: 'Kopfball', distanz: 'Distanzschuss', nachschuss: 'Nachschuss / Abpraller' };

export function tickerAuswertung(ts) {
  const leer6 = () => [0, 0, 0, 0, 0, 0];
  const r = {
    spiele: 0, eintraege: 0, ohneSeite: 0,
    chancenF: 0, chancenG: 0, grossF: 0, grossG: 0, eckenF: 0, eckenG: 0, freistF: 0, freistG: 0, abseitsF: 0, abseitsG: 0,
    toreF: 0, toreG: 0, abschnittF: leer6(), abschnittG: leer6(),
    spielerF: new Map(), spielerG: new Map(), herkunftF: {}, herkunftG: {}, artF: {}, artG: {}, toreMitText: 0, toreGesamt: 0,
    proSpiel: [], grossBeispiele: [],
  };
  for (const t of ts) {
    const L = tickerLesen(t.details, t.spiel?.ereignisse || [], { heimKurz: t.spiel?.heimInfo?.kurz, gastKurz: t.spiel?.gastInfo?.kurz });
    if (!L) continue;
    r.spiele++;
    const s = { t, eintraege: L.eintraege.length, chancenF: 0, chancenG: 0, grossF: 0, grossG: 0, eckenF: 0, eckenG: 0 };
    r.eintraege += L.eintraege.length;
    for (const e of L.eintraege) {
      if (e.torIndex !== null) continue;
      const istChance = (e.mk.has('chance') || e.mk.has('grosschance')) && !(e.mk.has('abseits') && !e.mk.has('grosschance'));
      const istEcke = e.mk.has('ecke'), istFs = e.mk.has('freistoss');
      if (!istChance && !istEcke && !istFs && !e.mk.has('abseits')) continue;
      if (!e.seite) { r.ohneSeite++; continue; }
      const wir = e.seite === t.seite;
      if (istChance) {
        if (wir) { r.chancenF++; s.chancenF++; } else { r.chancenG++; s.chancenG++; }
        const a = ABS(e.basis); if (a >= 0) (wir ? r.abschnittF : r.abschnittG)[a]++;
        if (e.mk.has('grosschance')) {
          if (wir) { r.grossF++; s.grossF++; } else { r.grossG++; s.grossG++; }
          r.grossBeispiele.push({ t, e, wir });
        }
        const map = wir ? r.spielerF : r.spielerG;
        for (const n of e.spieler) map.set(n, (map.get(n) || 0) + 1);
      }
      if (istEcke) { if (wir) { r.eckenF++; s.eckenF++; } else { r.eckenG++; s.eckenG++; } }
      if (istFs) { if (wir) r.freistF++; else r.freistG++; }
      if (e.mk.has('abseits')) { if (wir) r.abseitsF++; else r.abseitsG++; }
    }
    for (const x of L.tore) {
      const wir = x.g.team === t.seite;
      r.toreGesamt++;
      if (wir) r.toreF++; else r.toreG++;
      if (x.text) r.toreMitText++;
      const map = wir ? r.spielerF : r.spielerG;
      if (!x.g.eigentor && x.g.spieler) map.set(x.g.spieler, (map.get(x.g.spieler) || 0) + 1);
      if (x.vorschlag) { const h = wir ? r.herkunftF : r.herkunftG; h[x.vorschlag] = (h[x.vorschlag] || 0) + 1; }
      if (x.art) { const h = wir ? r.artF : r.artG; h[x.art] = (h[x.art] || 0) + 1; }
    }
    r.proSpiel.push(s);
  }
  return r;
}
