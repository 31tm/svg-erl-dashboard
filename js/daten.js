// Laden von data.json (mit Offline-Rückfall) und Aufbau des Datenmodells.
// Übernommene Spielberichte (Aufstellung, Karten, Wechsel) werden hier mit den Spielen verknüpft.
import { alle, lies } from './speicher.js';
import { tickerAusRoh } from './ticker.js';

const CACHE_KEY = 'svgerl.datencache.v1';
export const ALT_NACH_STUNDEN = 36;

export async function ladeDaten() {
  let fehler = null;
  try {
    const res = await fetch(`data/data.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const daten = await res.json();
    if (!daten?.meta) throw new Error('Datei unvollständig');
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ gespeichert: Date.now(), daten })); } catch { /* voll */ }
    return { daten, quelle: 'netz', fehler: null };
  } catch (e) {
    fehler = e.message;
  }
  const c = cacheLesen();
  if (c) return { daten: c.daten, quelle: 'cache', fehler, gespeichert: c.gespeichert };
  return { daten: null, quelle: null, fehler };
}
export function cacheLesen() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)); } catch { return null; }
}
export function cacheSchreiben(daten) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ gespeichert: Date.now(), daten })); } catch { /* voll */ }
}

// ---------- Namen ----------
const PRAEFIX = /^(SVG|SV|FC|SC|SK|SPG|USV|ASV|TSV|WSG|SG|FSG|ESV|ATSV|SPVGG)\s+/i;
export function kurzname(name, overrides = {}) {
  if (!name) return '?';
  if (overrides[name]) return overrides[name];
  let n = name.replace(PRAEFIX, '').trim();
  n = n.split(/\s+-\s+/)[0].split('/')[0].trim();
  const teile = n.split(/\s+/);
  return teile[teile.length - 1] || name;
}
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

// ---------- Minuten ----------
export function parseMinute(m) {
  const t = String(m ?? '').trim();
  const r = t.match(/^(\d+)\s*(?:\+\s*(\d+))?/);
  if (!r) return null;
  return { min: t, basis: +r[1], nachspiel: +(r[2] || 0) };
}
export const minutenWert = (e) => (e.basis ?? 999) + (e.nachspiel || 0) / 100;
export function abschnitt(basis) {
  if (basis === null || basis === undefined) return -1;
  if (basis <= 15) return 0; if (basis <= 30) return 1; if (basis <= 45) return 2;
  if (basis <= 60) return 3; if (basis <= 75) return 4; return 5;
}
export const ABSCHNITTE = ['0–15', '16–30', '31–45', '46–60', '61–75', '76–90+'];

// ---------- Spielbericht parsen (tolerant gegenüber Feldnamen) ----------
function lauf(obj, fn, pfad = '', tiefe = 0) {
  if (tiefe > 12 || obj === null || typeof obj !== 'object') return;
  if (Array.isArray(obj)) { obj.forEach((v, i) => { fn(String(i), v, pfad); lauf(v, fn, `${pfad}[${i}]`, tiefe + 1); }); return; }
  for (const [k, v] of Object.entries(obj)) { fn(k, v, pfad); lauf(v, fn, `${pfad}.${k}`, tiefe + 1); }
}
function feld(o, namen) {
  if (!o || typeof o !== 'object') return undefined;
  for (const n of namen) {
    if (o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n];
    const k = Object.keys(o).find((x) => x.toLowerCase() === n.toLowerCase());
    if (k && o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k];
  }
  return undefined;
}
function spielerName(o) {
  if (!o) return '';
  if (typeof o === 'string') return o.trim();
  const direkt = feld(o, ['spielerName', 'name', 'vollerName', 'anzeigeName', 'spieler']);
  if (typeof direkt === 'string') return direkt.trim();
  if (direkt && typeof direkt === 'object') return spielerName(direkt);
  const vn = feld(o, ['vorname', 'vorName']), nn = feld(o, ['nachname', 'nachName', 'familienname']);
  return [vn, nn].filter(Boolean).join(' ').trim();
}
export function ereignisTyp(t) {
  const s = String(typeof t === 'object' && t ? (t.name || t.bezeichnung || t.typ || JSON.stringify(t)) : t || '').toLowerCase();
  if (/verschossen|gehalten|vergeben|pfosten|latte/.test(s)) return null;
  if (/eigentor/.test(s)) return 'ET';
  if (/elfmeter|strafsto|penalty/.test(s) && /tor|goal|treffer/.test(s)) return 'ELF';
  if (/^tor\b|^tor$|^goal|treffer|^tor\s*\(/.test(s)) return 'TOR';
  if (/gelb\s*[-/]?\s*rot|gelbrot|ampel|zweite gelbe/.test(s)) return 'GR';
  if (/rot/.test(s)) return 'ROT';
  if (/gelb|verwarnung/.test(s)) return 'GELB';
  if (/wechsel|einwechsl|auswechsl|spielertausch/.test(s)) return 'WECHSEL';
  return null;
}

/** Rohdaten (Bookmarklet / eingefügt) -> normalisierter Spielbericht oder Fehler. */
export function parseBericht(roh) {
  const quelle = roh?.quelle || roh?.url || '';
  const daten = roh?.preloads || roh?.daten || roh;
  const id = (String(quelle).match(/:s=(\d+)/) || [])[1] || (feld(daten, ['spielId', 'id']) ?? null);
  const aufst = { heim: { start: [], ersatz: [] }, gast: { start: [], ersatz: [] } };
  let ereignisListe = null, ereignisScore = 0;
  const misc = {};
  lauf(daten, (k, v) => {
    const kl = k.toLowerCase();
    if (Array.isArray(v)) {
      const m = kl.match(/aufstellung\w*?(heim|gast)\w*?(start|ersatz|reserve|bank|einwechsel)/) || kl.match(/(heim|gast)\w*aufstellung\w*?(start|ersatz|reserve|bank)/);
      if (m && v.length && aufst[m[1]][/start/.test(m[2]) ? 'start' : 'ersatz'].length === 0) {
        aufst[m[1]][/start/.test(m[2]) ? 'start' : 'ersatz'] = v.map((p) => ({
          name: spielerName(p),
          nr: String(feld(p, ['rueckenNummer', 'rueckennummer', 'trikotNummer', 'trikotnummer', 'nummer', 'nr']) ?? '').replace(/^0+/, '') || null,
          pos: String(feld(p, ['position', 'positionKurz', 'pos', 'positionBezeichnung']) ?? ''),
          kapitaen: !!feld(p, ['kapitaen', 'captain', 'istKapitaen']),
        })).filter((p) => p.name);
      }
      // Ereignislisten: Objekte mit "minute" und einem Typ-Feld
      const objs = v.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
      if (objs.length >= 2) {
        const passend = objs.filter((x) => feld(x, ['minute', 'min', 'spielminute']) !== undefined && feld(x, ['type', 'typ', 'art', 'ereignisTyp', 'eventType']) !== undefined);
        const score = passend.length + (passend.some((x) => feld(x, ['spieler1Name', 'spieler1'])) ? 100 : 0);
        if (passend.length >= objs.length * 0.5 && score > ereignisScore) { ereignisListe = passend; ereignisScore = score; }
      }
    } else if (v !== null && typeof v !== 'object') {
      if (/zuschauer/.test(kl) && misc.zuschauer === undefined && /^\d+$/.test(String(v).replace(/[.\s]/g, ''))) misc.zuschauer = +String(v).replace(/[.\s]/g, '');
      if (/^(schiedsrichter|schiedsrichtername|sr)$/.test(kl) && !misc.schiedsrichter && typeof v === 'string') misc.schiedsrichter = v;
      if (/halbzeit/.test(kl) && !misc.halbzeit && /\d+\s*:\s*\d+/.test(String(v))) misc.halbzeit = String(v).match(/(\d+)\s*:\s*(\d+)/).slice(1, 3).map(Number);
      if (/^heim(name|mannschaft|mannschaftsname|bezeichnung)?$/.test(kl) && typeof v === 'string' && !misc.heimName && v.length > 2) misc.heimName = v;
      if (/^gast(name|mannschaft|mannschaftsname|bezeichnung)?$/.test(kl) && typeof v === 'string' && !misc.gastName && v.length > 2) misc.gastName = v;
      if (/^(datum|spieldatum|anstoss|beginn)$/.test(kl) && !misc.datum && typeof v === 'number' && v > 1e12) misc.datum = v;
      if (/^(bewerbbezeichnung|bewerb|bewerbname)$/.test(kl) && !misc.bewerb && typeof v === 'string') misc.bewerb = v;
      if (/^(heimurl|heimvereinurl)$/.test(kl) && typeof v === 'string' && !misc.heimUrl) misc.heimUrl = v;
      if (/^(gasturl|gastvereinurl)$/.test(kl) && typeof v === 'string' && !misc.gastUrl) misc.gastUrl = v;
    } else if (v && typeof v === 'object' && !Array.isArray(v) && /schiedsrichter/.test(kl) && !misc.schiedsrichter) {
      const n = spielerName(v); if (n) misc.schiedsrichter = n;
    }
  });
  if (!misc.heimName && roh?.titel) {
    const t = String(roh.titel).split('|')[0];
    const teile = t.split(/\s+[-–]\s+/);
    if (teile.length >= 2) { misc.heimName = teile[0].trim(); misc.gastName = teile[1].trim(); }
  }
  // Spielernamen -> Team
  const namensTeam = new Map();
  for (const seite of ['heim', 'gast']) for (const p of [...aufst[seite].start, ...aufst[seite].ersatz]) namensTeam.set(norm(p.name), seite);
  const teamVon = (name) => {
    if (!name) return null;
    const n = norm(name);
    if (namensTeam.has(n)) return namensTeam.get(n);
    const nach = n.slice(-6);
    const treffer = [...namensTeam.entries()].filter(([k]) => k.endsWith(nach));
    return treffer.length === 1 ? treffer[0][1] : null;
  };
  const ereignisse = [];
  for (const e of ereignisListe || []) {
    const minRoh = feld(e, ['minute', 'min', 'spielminute']);
    if (/^\s*i\.?\s*e/i.test(String(minRoh))) continue; // Elfmeterschießen nie als Tor
    const typ = ereignisTyp(feld(e, ['type', 'typ', 'art', 'ereignisTyp', 'eventType']));
    if (!typ) continue;
    const mi = parseMinute(minRoh);
    const s1 = spielerName(feld(e, ['spieler1Name', 'spieler1', 'spielerName', 'spieler']));
    const s2 = spielerName(feld(e, ['spieler2Name', 'spieler2']));
    let team = null;
    const ti = feld(e, ['heim', 'istHeim', 'mannschaft', 'team', 'seite', 'heimGast']);
    if (ti === true || /heim/i.test(String(ti))) team = 'heim';
    else if (ti === false || /gast/i.test(String(ti))) team = 'gast';
    if (!team) team = teamVon(s1) || (typ === 'WECHSEL' ? teamVon(s2) : null);
    ereignisse.push({ min: mi?.min ?? String(minRoh ?? ''), basis: mi?.basis ?? null, nachspiel: mi?.nachspiel ?? 0, typ, s1, s2, team });
  }
  ereignisse.sort((a, b) => minutenWert(a) - minutenWert(b));
  const tore = [0, 0];
  for (const e of ereignisse) {
    if (!['TOR', 'ELF', 'ET'].includes(e.typ) || !e.team) continue;
    const fuer = e.typ === 'ET' ? (e.team === 'heim' ? 'gast' : 'heim') : e.team;
    tore[fuer === 'heim' ? 0 : 1]++;
  }
  const anzahl = { start: aufst.heim.start.length + aufst.gast.start.length, ersatz: aufst.heim.ersatz.length + aufst.gast.ersatz.length, ereignisse: ereignisse.length };
  // Liveticker (freiwillig): steht er in den Seitendaten oder im sichtbaren Text, kommt er mit
  let tk = { ticker: [], quelle: null };
  try { tk = tickerAusRoh(roh); } catch { /* ohne Ticker weiter */ }
  if (!anzahl.start && !ereignisse.length && !tk.ticker.length) throw new Error('Keine Aufstellung und keine Ereignisse gefunden.');
  return {
    id: id ? String(id) : null, quelle, importiert: new Date().toISOString(), ...misc,
    aufstellung: aufst, ereignisse, toreLautBericht: tore, anzahl,
    ohneTeam: ereignisse.filter((e) => !e.team).length,
    ticker: tk.ticker, tickerQuelle: tk.quelle, tickerGeprueft: true,
  };
}

// ---------- Modell ----------
export function baueModell(daten, einst) {
  const meta = daten.meta || {};
  const ich = meta.teamKey || meta.verein;
  const overrides = meta.kurznamen || {};
  const teams = {};
  const tabelle = daten.tabellen?.gesamt || [];
  for (const z of tabelle) {
    const t = daten.teams?.[z.team] || {};
    teams[z.team] = { key: z.team, name: z.name, kurz: kurzname(z.name, overrides), logo: z.logo || t.logo, homepage: z.homepage, slug: t.slug, kader: t.kader || [], kartenHistorie: t.kartenHistorie || {}, kaderStand: t.kaderStand, spielplanDirekt: t.spielplanDirekt };
  }
  const nameZuKey = new Map();
  for (const t of Object.values(teams)) nameZuKey.set(norm(t.name), t.key);
  const keyVonName = (name, url) => {
    const slug = url && (String(url).match(/vereine\.oefb\.at\/([^/?#]+)/) || [])[1];
    if (slug && teams[slug]) return slug;
    const n = norm(name);
    if (nameZuKey.has(n)) return nameZuKey.get(n);
    for (const [k, v] of nameZuKey) if (n && (k.includes(n) || n.includes(k))) return v;
    return slug || name;
  };
  const teamInfo = (key, name, logo) => teams[key] || { key, name, kurz: kurzname(name, overrides), logo, kader: [], kartenHistorie: {}, fremd: true };

  // Spielberichte aus dem Speicher
  const berichte = {};
  for (const { key, v } of alle('bericht|')) berichte[key.slice(8)] = v;

  const spiele = (daten.spiele || []).map((s) => ({ ...s, ereignisse: (s.ereignisse || []).map((e) => ({ ...e })) }));
  const vorhanden = new Set(spiele.map((s) => s.id));
  // Spiele, die nur über einen übernommenen Bericht bekannt sind (z. B. zwischen zwei Teams ohne lesbaren Spielplan)
  for (const [id, b] of Object.entries(berichte)) {
    if (vorhanden.has(id) || !b.heimName || !b.gastName) continue;
    const heim = keyVonName(b.heimName, b.heimUrl), gast = keyVonName(b.gastName, b.gastUrl);
    spiele.push({ id, datum: b.datum || null, art: 'Liga', bewerb: b.bewerb || meta.liga, heim, gast, heimName: b.heimName, gastName: b.gastName, beendet: true, tore: b.toreLautBericht, halbzeit: b.halbzeit || null, ereignisse: [], url: b.quelle, ausBericht: true, eigenesSpiel: ich === heim || ich === gast });
  }
  for (const s of spiele) {
    s.heimInfo = teamInfo(s.heim, s.heimName, s.heimLogo);
    s.gastInfo = teamInfo(s.gast, s.gastName, s.gastLogo);
    const b = berichte[s.id];
    if (b) {
      s.details = b;
      // Tore aus dem Bericht übernehmen, wenn sie zum Endstand passen (liefert Elfmeter + Eigentore exakt)
      const t = b.toreLautBericht;
      if (s.tore && t && t[0] === s.tore[0] && t[1] === s.tore[1] && !b.ohneTeam) {
        s.ereignisse = b.ereignisse.filter((e) => ['TOR', 'ELF', 'ET'].includes(e.typ)).map((e) => ({
          min: e.min, basis: e.basis, nachspiel: e.nachspiel, spieler: e.s1, gelistet: e.team,
          team: e.typ === 'ET' ? (e.team === 'heim' ? 'gast' : 'heim') : e.team,
          eigentor: e.typ === 'ET', elfmeter: e.typ === 'ELF', unsicher: false,
        }));
        s.toreAusBericht = true;
      }
      if (!s.halbzeit && b.halbzeit) s.halbzeit = b.halbzeit;
    }
    s.ereignisse.sort((a, b2) => minutenWert(a) - minutenWert(b2));
  }
  spiele.sort((a, b) => (a.datum || 0) - (b.datum || 0));

  const ausreisserAb = einst?.ausreisserAb ?? 8;
  for (const s of spiele) {
    s.ausreisser = !!(s.beendet && s.tore && Math.abs(s.tore[0] - s.tore[1]) >= ausreisserAb);
    s.saisonteil = s.datum ? (new Date(s.datum).getMonth() >= 6 ? 'herbst' : 'fruehjahr') : 'herbst';
  }
  return { meta, ich, teams, tabellen: daten.tabellen || {}, spiele, frueher: daten.frueher || {}, berichte, keyVonName, einst: einst || {} };
}

export function einstellungen() {
  return {
    abstiegsplaetze: lies('einst|abstiegsplaetze', 2),
    gelbErste: lies('einst|gelbErste', 5),
    gelbDanach: lies('einst|gelbDanach', 4),
    ausreisserAb: lies('einst|ausreisserAb', 8),
  };
}
