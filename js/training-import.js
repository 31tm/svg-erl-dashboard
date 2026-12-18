// Trainingsbeteiligung aus Excel übernehmen: Datei (.xlsx / .csv) oder kopierte Zellen.
// Erkennt selbst, wie die Liste aufgebaut ist (Spieler untereinander oder nebeneinander, oder eine Zeile
// pro Teilnahme), ordnet die Namen dem Kader zu und zeigt vor dem Übernehmen eine Vorschau.
import { h, karte, esc, datum, wochentag, toast, icon } from './ui.js';
import { norm } from './daten.js';
import { lies, schreib, alle } from './speicher.js';
import { leseDatei, leseEingefuegt, csvHerunterladen } from './excel.js';

/** Fehlgründe und ihre Kürzel in Listen */
export const GRUENDE = { entschuldigt: 'E', verletzt: 'V', krank: 'K', urlaub: 'U' };
const ARTEN = [
  { k: 'da', t: 'da (war im Training)' }, { k: 'weg', t: 'nicht da' }, { k: 'entschuldigt', t: 'entschuldigt' },
  { k: 'verletzt', t: 'verletzt' }, { k: 'krank', t: 'krank' }, { k: 'urlaub', t: 'Urlaub' },
];
const LAYOUT_TEXT = {
  zeilen: 'Spieler untereinander, Trainingstage nebeneinander',
  spalten: 'Trainingstage untereinander, Spieler nebeneinander',
  liste: 'eine Zeile pro Teilnahme (Datum und Name)',
};
const ZURUECK = 'svgerl.trainingImportZurueck';
const KOPFWORT = /^(name|namen|spieler|spielerin|nachname|vorname|nr|nummer|summe|gesamt|anzahl|anwesend|anwesende|anwesenheit|total|datum|tag|tage|training|trainings|teilnehmer|teilnahme|quote|prozent|monat|woche|kw|position|pos|trainer|bemerkung|bemerkungen|notiz|schnitt|durchschnitt|mo|di|mi|do|fr|sa|so)$/;

const heute = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna' }).format(new Date());
const tagMs = (tag) => Date.parse(`${tag}T12:00:00`);
const tagKurz = (tag) => datum(tagMs(tag), { jahr: false });
const leer = (w) => w === null || w === undefined || (typeof w === 'string' && w.trim() === '');
const woerter = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const umschrift = (s) => s.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');

// ---------------------------------------------------------------- Namen zuordnen
function lev(a, b) {
  if (a === b) return 0;
  const v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let vorher = v[0]; v[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = v[j];
      v[j] = Math.min(v[j] + 1, v[j - 1] + 1, vorher + (a[i - 1] === b[j - 1] ? 0 : 1));
      vorher = tmp;
    }
  }
  return v[b.length];
}
/** „C. Schwaiger“, „Schwaiger Chris“: jedes Wort passt zu einem Wort des Spielers (ganz oder als Anfang). */
function passtKurz(t, et) {
  if (t.length > et.length) return false;
  const frei = [...et];
  let voll = 0;
  for (const w of t) {
    let i = frei.indexOf(w);
    if (i >= 0) { if (w.length >= 3) voll++; frei.splice(i, 1); continue; }
    i = frei.findIndex((x) => x.startsWith(w));
    if (i < 0) return false;
    frei.splice(i, 1);
  }
  return voll >= 1;
}

/** Spieler, denen etwas zugeordnet werden kann: ÖFB-Kader + früher angelegte Spieler (z. B. aus Excel). */
export function spielerVerzeichnis(kader) {
  const liste = kader.map((p) => ({ key: norm(p.name), name: p.name }));
  const da = new Set(liste.map((s) => s.key));
  for (const x of alle('spielername|')) {
    const key = x.key.split('|')[1];
    if (!da.has(key) && typeof x.v === 'string') { liste.push({ key, name: x.v, extra: true }); da.add(key); }
  }
  return liste;
}

/** Name aus Excel → { key, art } (eindeutig) · { kandidaten } (mehrdeutig) · null (unbekannt) */
export function namenFinder(liste) {
  const E = liste.map((s) => {
    const t = woerter(s.name);
    return { ...s, t, sortiert: [...t].sort().join(' '), u: umschrift(t.join('')), uRev: umschrift([...t].reverse().join('')) };
  });
  const eins = (tr, art) => (tr.length === 1 ? { key: tr[0].key, art } : tr.length > 1 ? { kandidaten: tr.map((e) => e.key) } : null);
  const cache = new Map();
  function suche(roh) {
    const t = woerter(roh);
    if (!t.length || t.every((w) => /^\d+$/.test(w))) return null;
    const n = t.join('');
    let r = eins(E.filter((e) => e.key === n), 'genau'); if (r) return r;
    const sortiert = [...t].sort().join(' ');
    r = eins(E.filter((e) => e.sortiert === sortiert), 'genau'); if (r) return r;
    const u = umschrift(n);
    r = eins(E.filter((e) => e.u === u || e.uRev === u), 'genau'); if (r) return r;
    r = eins(E.filter((e) => passtKurz(t, e.t)), 'kurz'); if (r) return r;
    if (t.length === 1) {
      r = eins(E.filter((e) => e.t[0] === t[0]), 'vorname'); if (r) return r;
    }
    // Spitzname beim Vornamen („Resch Beni“ → Benedikt Resch): Nachname gleich, Vorname beginnt gleich
    if (t.length === 2) {
      const praefix = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
      r = eins(E.filter((e) => e.t.length >= 2 && t.some((w, i) => {
        const rest = t[1 - i];
        const j = e.t.indexOf(w);
        return w.length >= 3 && j >= 0 && e.t.some((x, k) => k !== j && praefix(rest, x) >= Math.min(3, rest.length));
      })), 'aehnlich'); if (r) return r;
    }
    const grenze = u.length >= 10 ? 2 : u.length >= 6 ? 1 : 0;
    if (grenze) {
      let best = [], bestD = grenze + 1;
      for (const e of E) {
        const d = Math.min(lev(u, e.u), lev(u, e.uRev));
        if (d < bestD) { best = [e]; bestD = d; } else if (d === bestD) best.push(e);
      }
      if (bestD <= grenze) return eins(best, 'aehnlich');
    }
    return null;
  }
  return (roh) => { if (!cache.has(roh)) cache.set(roh, suche(roh)); return cache.get(roh); };
}

// ---------------------------------------------------------------- Datum und Einträge lesen
const MONAT = { jan: 1, feb: 2, mar: 3, mrz: 3, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dez: 12, dec: 12 };
function monatVon(text) {
  const w = woerter(text)[0] || '';
  if (!/^[a-z]{3,}$/.test(w)) return null;
  return MONAT[w.slice(0, 3)] || null;
}
function iso(j, m, t) {
  if (!(j >= 2000 && j <= 2100 && m >= 1 && m <= 12 && t >= 1 && t <= 31)) return null;
  const d = new Date(Date.UTC(j, m - 1, t));
  if (d.getUTCMonth() !== m - 1) return null;
  return `${j}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
}
/** Zelle → 'JJJJ-MM-TT' oder null. Ohne Jahr gilt die Saison: Juli–Dezember = erstes Jahr, Jänner–Juni = zweites. */
export function datumAus(zelle, jahr) {
  if (leer(zelle)) return null;
  if (typeof zelle === 'number') {
    if (zelle < 36526 || zelle > 73051) return null; // Excel-Datumszahl zwischen 2000 und 2099
    const d = new Date(Math.round((Math.floor(zelle) - 25569) * 864e5));
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(zelle).trim();
  if (s.length > 32) return null;
  const jahrFuer = (m, y) => (y ? (y < 100 ? 2000 + y : y) : (m >= 7 ? jahr : jahr + 1));
  let m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /(?:^|[^\d])(\d{1,2})\s*[./]\s*(\d{1,2})\s*(?:[./]\s*(\d{4}|\d{2}))?(?![\d,])/.exec(s);
  if (m) return iso(jahrFuer(+m[2], m[3] ? +m[3] : null), +m[2], +m[1]);
  m = /(?:^|[^\d])(\d{1,2})\.?\s*([A-Za-zÄäÖöÜü]{3,})\.?\s*(\d{4}|\d{2})?/.exec(s);
  if (m) { const mo = monatVon(m[2]); if (mo) return iso(jahrFuer(mo, m[3] ? +m[3] : null), mo, +m[1]); }
  return null;
}
/** Was bedeutet ein Eintrag? da · weg · entschuldigt · verletzt · krank · urlaub · null (unbekannt) */
export function standardArt(w) {
  if (leer(w)) return 'weg';
  if (typeof w === 'number') return w > 0 ? 'da' : 'weg';
  const s = String(w).trim().toLowerCase();
  if (/^(x+|✓|✔|✅|√|☑|☒|●|•|\+|ja|j|da|a|anw\.?|anwesend|ok|y|yes|wahr|true)$/.test(s)) return 'da';
  if (/^(0|-+|–|—|\/|nein|n|nicht da|fehlt|f|abw\.?|abwesend|no|falsch|false|o)$/.test(s)) return 'weg';
  if (/^(e|ent\.?|entsch\.?|entschuldigt)$/.test(s)) return 'entschuldigt';
  if (/^(v|verl\.?|verletzt)$/.test(s)) return 'verletzt';
  if (/^(k|kr\.?|krank)$/.test(s)) return 'krank';
  if (/^(u|url\.?|urlaub)$/.test(s)) return 'urlaub';
  if (/^\d+([.,]\d+)?$/.test(s)) return parseFloat(s.replace(',', '.')) > 0 ? 'da' : 'weg';
  return null;
}

// ---------------------------------------------------------------- Aufbau der Liste erkennen
function istName(c) {
  if (typeof c !== 'string' || !/[a-zäöüß]/i.test(c)) return false;
  const w = woerter(c);
  return w.length > 0 && w.length <= 5 && !w.some((x) => KOPFWORT.test(x)) && !datumAus(c, 2026) && standardArt(c) === null;
}
/** Beste Spalte (oder zwei nebeneinander, z. B. Nachname | Vorname) mit den meisten erkannten Namen */
function namensSpalten(z, zeilenIdx, spaltenIdx, finde) {
  const probe = (cols) => {
    let treffer = 0, text = 0;
    for (const r of zeilenIdx) {
      const n = cols.map((c) => z[r]?.[c]).filter(istName).join(' ');
      if (!n) continue;
      text++;
      if (finde(n)?.key) treffer++;
    }
    return { cols, treffer, text };
  };
  const kand = [];
  for (const c of spaltenIdx) {
    kand.push(probe([c]));
    if (spaltenIdx.includes(c + 1)) kand.push(probe([c, c + 1]));
  }
  kand.sort((a, b) => b.treffer - a.treffer || b.text - a.text || a.cols.length - b.cols.length);
  return kand[0]?.text ? kand[0] : null;
}
/** Kopfzeile aus Monat (z. B. „November“, auch verbundene Zellen) und darunter Tageszahlen */
function monatsKoepfe(z, jahr) {
  const out = [];
  for (let r = 0; r + 1 < z.length; r++) {
    const a = z[r] || [], b = z[r + 1] || [];
    let monat = null, j = null, n = 0;
    const d = [];
    for (let c = 0; c < Math.max(a.length, b.length); c++) {
      if (typeof a[c] === 'string' && monatVon(a[c])) { monat = monatVon(a[c]); const y = /(\d{4})/.exec(a[c]); j = y ? +y[1] : null; }
      const zahl = typeof b[c] === 'number' ? b[c] : /^\d{1,2}\.?$/.test(String(b[c] ?? '').trim()) ? parseInt(b[c], 10) : null;
      if (monat && Number.isInteger(zahl) && zahl >= 1 && zahl <= 31) {
        d[c] = iso(j || (monat >= 7 ? jahr : jahr + 1), monat, zahl);
        if (d[c]) n++;
      }
    }
    if (n >= 2) { out.push({ r: r + 1, d }); r++; }
  }
  return out;
}
/** Spieler in Zeilen, Trainingstage als Spalten (auch mehrere Blöcke untereinander, z. B. je Monat) */
function layoutZeilen(z, jahr, finde) {
  const datumsZeile = (r) => (z[r] || []).map((c) => datumAus(c, jahr));
  let koepfe = [];
  for (let r = 0; r < z.length; r++) { const d = datumsZeile(r); if (d.filter(Boolean).length >= 2) koepfe.push({ r, d }); }
  if (!koepfe.length) koepfe = monatsKoepfe(z, jahr);
  if (!koepfe.length) {
    // nur ein Trainingstag: eine Datumszelle, darunter keine weiteren Daten
    for (let r = 0; r < z.length && !koepfe.length; r++) {
      const d = datumsZeile(r);
      const c = d.findIndex(Boolean);
      if (c > 0 && d.filter(Boolean).length === 1 && !z.slice(r + 1).some((zz) => datumAus(zz?.[c], jahr))) koepfe.push({ r, d });
    }
  }
  if (!koepfe.length) return null;
  const obs = [];
  let score = 0;
  koepfe.forEach((k, i) => {
    const bis = i + 1 < koepfe.length ? koepfe[i + 1].r : z.length;
    const datumsSpalten = k.d.map((tag, c) => (tag ? c : -1)).filter((c) => c >= 0);
    const links = [...Array(datumsSpalten[0]).keys()];
    const zeilenIdx = [];
    for (let r = k.r + 1; r < bis; r++) zeilenIdx.push(r);
    const ns = links.length ? namensSpalten(z, zeilenIdx, links, finde) : null;
    if (!ns) return;
    for (const r of zeilenIdx) {
      const name = ns.cols.map((c) => z[r]?.[c]).filter(istName).join(' ').trim();
      if (!name) continue;
      const bekannt = !!finde(name)?.key;
      for (const c of datumsSpalten) { obs.push({ tag: k.d[c], roh: name, wert: z[r]?.[c] ?? null }); if (bekannt) score++; }
    }
  });
  return obs.length ? { obs, score } : null;
}
/** Eine Zeile pro Teilnahme: Datum | Name | (da/nicht da) – das Datum darf nur in der ersten Zeile eines Tages stehen */
function layoutListe(z, jahr, finde) {
  const breite = Math.max(0, ...z.map((r) => r?.length || 0));
  if (breite < 2) return null;
  const zaehler = Array(breite).fill(0);
  z.forEach((r) => r?.forEach((c, i) => { if (datumAus(c, jahr)) zaehler[i]++; }));
  const dc = zaehler.indexOf(Math.max(...zaehler));
  if (zaehler[dc] < 2) return null;
  const ns = namensSpalten(z, z.map((_, i) => i), [...Array(breite).keys()].filter((c) => c !== dc), finde);
  if (!ns) return null;
  let sc = null, bestS = 0;
  for (let c = 0; c < breite; c++) {
    if (c === dc || ns.cols.includes(c)) continue;
    let gut = 0, voll = 0;
    for (const r of z) { const w = r?.[c]; if (leer(w)) continue; voll++; if (standardArt(w)) gut++; }
    if (voll >= 2 && gut / voll >= 0.8 && gut > bestS) { sc = c; bestS = gut; }
  }
  const obs = [];
  let score = 0, tag = null;
  for (const r of z) {
    const d = datumAus(r?.[dc], jahr);
    if (d) tag = d;
    const name = ns.cols.map((c) => r?.[c]).filter(istName).join(' ').trim();
    if (!tag || !name) continue;
    obs.push({ tag, roh: name, wert: sc !== null ? (r?.[sc] ?? null) : 'x' });
    if (finde(name)?.key) score++;
  }
  return obs.length ? { obs, score } : null;
}
const transponiere = (z) => {
  const breite = Math.max(0, ...z.map((r) => r?.length || 0));
  return Array.from({ length: breite }, (_, c) => z.map((r) => r?.[c] ?? null));
};
export function erkenneBlatt(zeilen, jahr, finde) {
  const kand = [
    { art: 'zeilen', e: layoutZeilen(zeilen, jahr, finde), vorrang: 3 },
    { art: 'liste', e: layoutListe(zeilen, jahr, finde), vorrang: 2 },
    { art: 'spalten', e: layoutZeilen(transponiere(zeilen), jahr, finde), vorrang: 1 },
  ].filter((k) => k.e);
  kand.sort((a, b) => b.e.score - a.e.score || b.e.obs.length - a.e.obs.length || b.vorrang - a.vorrang);
  return kand[0] ? { art: kand[0].art, obs: kand[0].e.obs } : null;
}

/** Alle (gewählten) Blätter auswerten: Beobachtungen, verschiedene Einträge, Namen mit Vorschlag */
export function analysiere(daten, { blatt = 'alle', jahr, finde }) {
  const genutzt = [];
  let obs = [];
  for (const b of daten.blaetter) {
    if (blatt !== 'alle' && b.name !== blatt) continue;
    const e = erkenneBlatt(b.zeilen, jahr, finde);
    if (!e) continue;
    genutzt.push({ name: b.name, art: e.art, tage: new Set(e.obs.map((o) => o.tag)).size });
    obs = obs.concat(e.obs);
  }
  const werte = new Map();
  const namen = new Map();
  for (const o of obs) {
    if (!namen.has(o.roh)) namen.set(o.roh, { roh: o.roh, eintraege: 0, vorschlag: finde(o.roh) });
    if (leer(o.wert)) continue;
    const k = String(o.wert).trim();
    if (!werte.has(k)) werte.set(k, { text: k, anzahl: 0, art: standardArt(o.wert) });
    werte.get(k).anzahl++;
    namen.get(o.roh).eintraege++;
  }
  return { obs, genutzt, werte: [...werte.values()].sort((a, b) => b.anzahl - a.anzahl), namen: [...namen.values()] };
}

/** Mit Zuordnung (Name → Spieler) und Bedeutung der Einträge die Trainingstage bilden */
export function berechneTage(analyse, zuordnung, wertArt) {
  const tage = new Map();
  for (const o of analyse.obs) {
    const ziel = zuordnung.get(o.roh);
    if (!ziel) continue;
    const key = ziel === 'neu' ? norm(o.roh) : ziel;
    if (!key) continue;
    if (!tage.has(o.tag)) tage.set(o.tag, { tag: o.tag, da: new Set(), abw: {}, gelistet: new Set() });
    const t = tage.get(o.tag);
    t.gelistet.add(key);
    const art = leer(o.wert) ? 'weg' : (wertArt.get(String(o.wert).trim()) || 'da');
    if (art === 'da') { t.da.add(key); delete t.abw[key]; } else if (GRUENDE[art] && !t.da.has(key)) t.abw[key] = art;
  }
  const h0 = heute();
  const liste = [...tage.values()].sort((a, b) => a.tag.localeCompare(b.tag));
  return {
    gueltig: liste.filter((t) => t.da.size && t.tag <= h0),
    ohneAnwesende: liste.filter((t) => !t.da.size),
    zukunft: liste.filter((t) => t.da.size && t.tag > h0),
  };
}

function uebernehmen(tage, modus, neueSpieler) {
  const vorher = {};
  let ergaenzt = 0;
  for (const t of tage) {
    const key = `training|${t.tag}`;
    const alt = lies(key, null);
    vorher[key] = alt;
    let da = [...t.da];
    let abw = { ...t.abw };
    if (alt?.da?.length && modus === 'ergaenzen') {
      ergaenzt++;
      da = [...new Set([...alt.da, ...da])];
      abw = { ...(alt.abw || {}), ...abw };
    } else if (alt?.da?.length) ergaenzt++;
    for (const k of da) delete abw[k];
    const wert = { da, gesamt: Math.max(t.gelistet.size, alt?.gesamt || 0), quelle: 'excel' };
    if (Object.keys(abw).length) wert.abw = abw;
    schreib(key, wert);
  }
  for (const [key, name] of neueSpieler) {
    const k = `spielername|${key}`;
    if (!lies(k, null)) { vorher[k] = null; schreib(k, name); }
  }
  sessionStorage.setItem(ZURUECK, JSON.stringify({ zeit: Date.now(), anzahl: tage.length, vorher }));
  return { ergaenzt };
}
function rueckgaengig() {
  const u = JSON.parse(sessionStorage.getItem(ZURUECK) || 'null');
  if (!u) return 0;
  for (const [k, v] of Object.entries(u.vorher)) schreib(k, v);
  sessionStorage.removeItem(ZURUECK);
  return u.anzahl;
}

// ---------------------------------------------------------------- Vorlage
function ueblicheTrainingstage() {
  const wt = new Map();
  const tage = alle('training|').filter((x) => x.v?.da?.length).map((x) => x.key.split('|')[1]);
  for (const t of tage) { const d = new Date(`${t}T12:00:00`).getDay(); wt.set(d, (wt.get(d) || 0) + 1); }
  const haeufig = [...wt.entries()].filter(([, n]) => n >= Math.max(2, tage.length * 0.2)).map(([d]) => d);
  return haeufig.length ? haeufig : [2, 4]; // sonst Dienstag und Donnerstag
}
export function vorlageHerunterladen(spieler) {
  const wt = ueblicheTrainingstage();
  const tage = [];
  const d = new Date(`${heute()}T12:00:00`);
  for (let i = 1; i <= 35 && tage.length < 12; i++) {
    const x = new Date(d.getTime() + i * 864e5);
    if (wt.includes(x.getDay())) tage.push(x);
  }
  const fmt = new Intl.DateTimeFormat('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const zeilen = [['Spieler', ...tage.map((x) => fmt.format(x))]];
  for (const s of [...spieler].sort((a, b) => a.name.localeCompare(b.name, 'de'))) zeilen.push([s.name, ...tage.map(() => '')]);
  csvHerunterladen('SVG-Erl-Trainingsliste-Vorlage.csv', zeilen);
}

// ---------------------------------------------------------------- Oberfläche
let Z = null; // Zustand des Imports (bleibt beim Neuzeichnen der Seite erhalten)

export function importKarte(ctx, kader, neuZeichnen) {
  const jahr = parseInt(String(ctx.M.meta.saison || '').slice(0, 4), 10) || new Date().getFullYear();
  const verzeichnis = spielerVerzeichnis(kader);
  const finde = namenFinder(verzeichnis);
  const nameVon = (key) => verzeichnis.find((s) => s.key === key)?.name || key;
  let el = null;
  const zeichne = () => {
    const alt = el.isConnected ? el : document.getElementById('excel-import');
    const neu = baue();
    alt?.replaceWith(neu);
    el = neu;
  };

  async function starte(quelle, dateiname) {
    Z = { schritt: 'laden', dateiname };
    zeichne();
    try {
      const daten = typeof quelle === 'string' ? leseEingefuegt(quelle) : await leseDatei(quelle);
      Z = { schritt: 'vorschau', dateiname, daten, blatt: 'alle', modus: 'ergaenzen' };
      neuAuswerten();
    } catch (e) {
      Z = { schritt: 'start', fehler: e.message || String(e) };
    }
    zeichne();
  }
  function neuAuswerten() {
    Z.analyse = analysiere(Z.daten, { blatt: Z.blatt, jahr, finde });
    Z.wertArt = new Map(Z.analyse.werte.map((w) => [w.text, w.art || 'da']));
    Z.zuordnung = new Map(Z.analyse.namen.map((n) => {
      if (n.vorschlag?.key) return [n.roh, n.vorschlag.key];
      const w = woerter(n.roh);
      return [n.roh, !n.vorschlag?.kandidaten && w.length >= 2 && n.eintraege > 0 ? 'neu' : ''];
    }));
  }

  function baue() {
    const zurueck = JSON.parse(sessionStorage.getItem(ZURUECK) || 'null');
    const k = karte({ titel: 'Aus Excel übernehmen', unter: 'Trainingsbeteiligung aus einer Excel-Liste übertragen – mit Vorschau vor dem Speichern', klasse: Z?.schritt === 'vorschau' ? 's12' : 's6', id: 'excel-import' });
    const inhalt = [];
    if (!Z || Z.schritt === 'start') {
      const datei = h('input', { type: 'file', accept: '.xlsx,.xlsm,.csv,.txt,.tsv', hidden: true, onchange: (e) => { const f = e.target.files?.[0]; if (f) starte(f, f.name); } });
      const feld = h('textarea', { rows: 4, class: 'einfuege-feld', placeholder: 'Oder hier einfügen: in Excel die Liste markieren (mit Namen und der Zeile mit den Trainingstagen), Strg + C, hier hineinklicken, Strg + V', 'aria-label': 'Aus Excel kopierte Zellen einfügen' });
      feld.addEventListener('paste', () => setTimeout(() => { if (feld.value.trim()) starte(feld.value, 'Eingefügte Zellen'); }, 0));
      inhalt.push(
        Z?.fehler ? h('p', { class: 'infobox warn' }, h('b', null, 'Das hat nicht geklappt: '), Z.fehler) : null,
        h('div', { class: 'import-zone' },
          h('button', { type: 'button', class: 'knopf primaer', onclick: () => datei.click() }, icon('bericht'), 'Excel-Datei auswählen'), datei,
          h('span', { class: 'klein gedaempft' }, '.xlsx oder .csv · oder Datei hierher ziehen')),
        feld,
        h('div', { class: 'knopfreihe' },
          h('button', { type: 'button', class: 'knopf', onclick: () => { if (feld.value.trim()) starte(feld.value, 'Eingefügte Zellen'); else feld.focus(); } }, 'Eingefügte Zellen prüfen'),
          h('button', { type: 'button', class: 'knopf text', onclick: () => vorlageHerunterladen(verzeichnis), title: 'Liste mit allen Spielern und den nächsten Trainingstagen – öffnet sich in Excel' }, 'Vorlage für Excel herunterladen')),
        h('details', { class: 'erklaerung' }, h('summary', null, 'Wie muss die Excel-Liste aussehen?'),
          h('ul', { class: 'schritte' },
            h('li', null, h('b', null, 'Am häufigsten: '), 'Spieler untereinander, oben eine Zeile mit den Trainingstagen (z. B. 04.11.2026 oder 4.11.). In die Kästchen ein x für „da“.'),
            h('li', null, h('b', null, 'Auch möglich: '), 'Trainingstage untereinander und Spieler nebeneinander – oder je Teilnahme eine Zeile mit Datum und Name. Mehrere Blätter (z. B. eines pro Monat) werden zusammen gelesen.'),
            h('li', null, h('b', null, 'Kürzel: '), 'x, ✓, 1 oder „ja“ = da · E = entschuldigt · V = verletzt · K = krank · U = Urlaub · leer, 0 oder – = nicht da. Andere Zeichen kannst du in der Vorschau selbst einordnen.'),
            h('li', null, h('b', null, 'Namen: '), '„Vorname Nachname“, „Nachname Vorname“, „Nachname, Vorname“ oder „C. Schwaiger“ werden erkannt. Was nicht eindeutig ist, wählst du in der Vorschau aus.'))),
        zurueck ? h('p', { class: 'klein' }, `Letzter Import: ${zurueck.anzahl} Trainings. `, h('button', { type: 'button', class: 'knopf text', onclick: () => { const n = rueckgaengig(); toast(`${n} Trainings auf den Stand vor dem Import zurückgesetzt`); neuZeichnen(); } }, 'Rückgängig machen')) : null);
      // Datei per Ziehen und Ablegen
      k.addEventListener('dragover', (e) => { e.preventDefault(); k.classList.add('ziehen'); });
      k.addEventListener('dragleave', () => k.classList.remove('ziehen'));
      k.addEventListener('drop', (e) => { e.preventDefault(); k.classList.remove('ziehen'); const f = e.dataTransfer?.files?.[0]; if (f) starte(f, f.name); });
    } else if (Z.schritt === 'laden') {
      inhalt.push(h('p', { class: 'klein' }, `Lese ${Z.dateiname} …`));
    } else if (Z.schritt === 'vorschau') {
      inhalt.push(...vorschau());
    } else if (Z.schritt === 'fertig') {
      inhalt.push(
        h('p', { class: 'infobox' }, h('b', null, `✓ ${Z.ergebnis.anzahl} Trainings übernommen. `),
          Z.ergebnis.ergaenzt ? `${Z.ergebnis.ergaenzt} davon waren schon erfasst und wurden ${Z.ergebnis.modus === 'ersetzen' ? 'ersetzt' : 'ergänzt'}. ` : '',
          Z.ergebnis.neu.length ? `Neu angelegt: ${Z.ergebnis.neu.join(', ')}.` : ''),
        h('div', { class: 'knopfreihe' },
          h('button', { type: 'button', class: 'knopf', onclick: () => { const n = rueckgaengig(); Z = null; toast(`${n} Trainings auf den Stand vor dem Import zurückgesetzt`); neuZeichnen(); } }, 'Rückgängig machen'),
          h('button', { type: 'button', class: 'knopf text', onclick: () => { Z = null; zeichne(); } }, 'Weitere Liste übernehmen')));
    }
    inhalt.filter(Boolean).forEach((x) => k.appendChild(x));
    return k;
  }

  function vorschau() {
    const a = Z.analyse;
    const teile = [];
    const blaetter = Z.daten.blaetter;
    const kopf = h('div', { class: 'import-kopf' },
      h('span', null, h('b', null, Z.dateiname)),
      blaetter.length > 1 ? h('select', { 'aria-label': 'Tabellenblatt', onchange: (e) => { Z.blatt = e.target.value; neuAuswerten(); zeichne(); } },
        h('option', { value: 'alle', selected: Z.blatt === 'alle' }, `Alle Blätter (${blaetter.length})`),
        blaetter.map((b) => h('option', { value: b.name, selected: Z.blatt === b.name }, `Blatt „${b.name}“`))) : null);
    teile.push(kopf);
    if (!a.obs.length) {
      teile.push(h('p', { class: 'infobox warn' }, h('b', null, 'Keine Trainingsliste erkannt. '),
        'Es braucht eine Zeile (oder Spalte) mit Trainingstagen als Datum und daneben die Namen. Tipp: die Liste in Excel samt Datumszeile markieren und kopieren. Wie die Liste aussehen soll, steht nach „Zurück“ unter „Wie muss die Excel-Liste aussehen?“.'),
      h('button', { type: 'button', class: 'knopf', onclick: () => { Z = null; zeichne(); } }, 'Zurück'));
      return teile;
    }
    teile.push(h('p', { class: 'klein gedaempft' }, a.genutzt.map((g) => `${blaetter.length > 1 ? `„${g.name}“: ` : 'Erkannt: '}${LAYOUT_TEXT[g.art]} · ${g.tage} Tage`).join(' · ')));

    // 1) Einträge
    const unbekannt = a.werte.filter((w) => !w.art);
    teile.push(h('h3', { class: 'import-schritt' }, '1. Was bedeuten die Einträge?'),
      h('div', { class: 'import-werte' }, a.werte.slice(0, 24).map((w) => h('label', { class: `import-wert ${w.art ? '' : 'pruefen'}` },
        h('code', null, w.text.length > 14 ? `${w.text.slice(0, 14)}…` : w.text), h('span', { class: 'klein gedaempft' }, `${w.anzahl}×`),
        h('select', { onchange: (e) => { Z.wertArt.set(w.text, e.target.value); zeichne(); } },
          ARTEN.map((x) => h('option', { value: x.k, selected: Z.wertArt.get(w.text) === x.k }, x.t)))))),
      h('p', { class: 'klein gedaempft' }, `Leere Kästchen zählen als „nicht da“.${unbekannt.length ? ' Gelb markiert: unbekannte Zeichen – bitte prüfen.' : ''}`));

    // 2) Namen
    const optionen = [...verzeichnis].sort((x, y) => x.name.localeCompare(y.name, 'de'));
    const namenSelect = (n) => h('select', { 'aria-label': `Spieler für ${n.roh}`, onchange: (e) => { Z.zuordnung.set(n.roh, e.target.value); zeichne(); } },
      h('option', { value: '', selected: !Z.zuordnung.get(n.roh) }, '– nicht übernehmen –'),
      h('option', { value: 'neu', selected: Z.zuordnung.get(n.roh) === 'neu' }, `Neuer Spieler: ${n.roh}`),
      n.vorschlag?.kandidaten ? h('optgroup', { label: 'Passt zum Namen' }, n.vorschlag.kandidaten.map((key) => h('option', { value: key }, nameVon(key)))) : null,
      h('optgroup', { label: 'Kader' }, optionen.map((s) => h('option', { value: s.key, selected: Z.zuordnung.get(n.roh) === s.key }, s.name))));
    const sicher = a.namen.filter((n) => n.vorschlag?.key && ['genau'].includes(n.vorschlag.art));
    const offen = a.namen.filter((n) => !sicher.includes(n));
    const zeile = (n) => h('div', { class: `import-name ${!Z.zuordnung.get(n.roh) ? 'leer' : Z.zuordnung.get(n.roh) === 'neu' || !n.vorschlag?.key || n.vorschlag.art === 'aehnlich' ? 'pruefen' : ''}` },
      h('span', { class: 'roh' }, n.roh, n.vorschlag?.art && n.vorschlag.art !== 'genau' ? h('small', null, { kurz: ' (Kurzform)', vorname: ' (nur Vorname)', aehnlich: ' (ähnlich geschrieben)' }[n.vorschlag.art] || '') : null, n.vorschlag?.kandidaten ? h('small', null, ' (mehrdeutig)') : null),
      h('span', { class: 'pfeil', 'aria-hidden': 'true' }, '→'), namenSelect(n));
    teile.push(h('h3', { class: 'import-schritt' }, '2. Wer ist wer?'),
      offen.length ? h('div', { class: 'import-namen' }, offen.map(zeile)) : h('p', { class: 'klein' }, 'Alle Namen wurden eindeutig erkannt.'),
      sicher.length ? h('details', { class: 'erklaerung' }, h('summary', null, `${sicher.length} Namen eindeutig erkannt – anzeigen`), h('div', { class: 'import-namen' }, sicher.map(zeile))) : null);

    // 3) Trainingstage
    const t = berechneTage(a, Z.zuordnung, Z.wertArt);
    const schonDa = t.gueltig.filter((x) => lies(`training|${x.tag}`, null)?.da?.length);
    const saisonVon = `${jahr}-07-01`, saisonBis = `${jahr + 1}-06-30`;
    const ausserhalb = t.gueltig.filter((x) => x.tag < saisonVon || x.tag > saisonBis);
    const neueSpieler = [...new Set([...Z.zuordnung.entries()].filter(([, v]) => v === 'neu').map(([roh]) => roh))];
    teile.push(h('h3', { class: 'import-schritt' }, '3. Trainingstage'),
      t.gueltig.length
        ? h('p', null, h('b', null, `${t.gueltig.length} Trainings`), ` vom ${tagKurz(t.gueltig[0].tag)} bis ${datum(tagMs(t.gueltig[t.gueltig.length - 1].tag))}, im Schnitt ${(t.gueltig.reduce((s, x) => s + x.da.size, 0) / t.gueltig.length).toFixed(1).replace('.', ',')} Spieler.`)
        : h('p', { class: 'infobox warn' }, 'Mit dieser Zuordnung bleibt kein Training mit Anwesenden übrig.'),
      t.gueltig.length ? h('div', { class: 'import-tage' }, t.gueltig.map((x) => h('span', { class: `import-tag ${schonDa.includes(x) ? 'schon' : ''}`, title: `${wochentag(tagMs(x.tag))}, ${datum(tagMs(x.tag))}: ${x.da.size} da${schonDa.includes(x) ? ' · schon erfasst' : ''}` }, tagKurz(x.tag), h('b', null, x.da.size)))) : null,
      t.ohneAnwesende.length ? h('p', { class: 'klein gedaempft' }, `${t.ohneAnwesende.length} Tage ohne Anwesende werden ausgelassen (Training ausgefallen oder noch nicht eingetragen).`) : null,
      t.zukunft.length ? h('p', { class: 'klein gedaempft' }, `${t.zukunft.length} Tage liegen in der Zukunft und werden ausgelassen.`) : null,
      ausserhalb.length ? h('p', { class: 'klein gedaempft' }, `${ausserhalb.length} Tage liegen außerhalb der Saison ${jahr}/${String(jahr + 1).slice(2)} – sie werden gespeichert, erscheinen aber nicht in dieser Saison-Auswertung.`) : null,
      neueSpieler.length ? h('p', { class: 'klein' }, `Neu angelegt werden (nicht im ÖFB-Kader): ${neueSpieler.join(', ')}.`) : null,
      schonDa.length ? h('fieldset', { class: 'import-modus' },
        h('legend', null, `${schonDa.length} dieser Tage sind schon im Dashboard erfasst:`),
        h('label', null, h('input', { type: 'radio', name: 'import-modus', checked: Z.modus === 'ergaenzen', onchange: () => { Z.modus = 'ergaenzen'; } }), ' Ergänzen – wer im Dashboard schon als „da“ steht, bleibt da'),
        h('label', null, h('input', { type: 'radio', name: 'import-modus', checked: Z.modus === 'ersetzen', onchange: () => { Z.modus = 'ersetzen'; } }), ' Ersetzen – an diesen Tagen gilt nur die Excel-Liste')) : null);

    teile.push(h('div', { class: 'knopfreihe', style: { marginTop: '14px' } },
      h('button', { type: 'button', class: 'knopf primaer', disabled: !t.gueltig.length, onclick: () => {
        const neu = new Map(neueSpieler.map((roh) => [norm(roh), roh]));
        const { ergaenzt } = uebernehmen(t.gueltig, Z.modus, neu);
        Z = { schritt: 'fertig', ergebnis: { anzahl: t.gueltig.length, ergaenzt, modus: Z.modus, neu: neueSpieler } };
        toast(`${t.gueltig.length} Trainings übernommen`);
        neuZeichnen();
      } }, `Übernehmen: ${t.gueltig.length} Trainings`),
      h('button', { type: 'button', class: 'knopf text', onclick: () => { Z = null; zeichne(); } }, 'Abbrechen')));
    return teile;
  }

  el = baue();
  return el;
}
