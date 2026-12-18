// Alle Berechnungen. Reine Funktionen: Modell rein, Zahlen raus. Für jedes Team gleich.
import { abschnitt, minutenWert, norm } from './daten.js';
import { lies, alle } from './speicher.js';
import { tickerTor } from './ticker.js';

// ---------------------------------------------------------------- Spiele aus Sicht eines Teams
export function teamSpiele(M, key, filter = {}) {
  const { zeitraum = 'saison', ausreisser = true, wettbewerb = 'liga' } = filter;
  let liste = M.spiele.filter((s) => s.beendet && s.tore && (s.heim === key || s.gast === key));
  liste = liste.filter((s) => {
    if (wettbewerb === 'liga') return s.art === 'Liga';
    if (wettbewerb === 'pflicht') return s.art === 'Liga' || s.art === 'Cup';
    return true;
  });
  if (!ausreisser) liste = liste.filter((s) => !s.ausreisser);
  if (zeitraum === 'herbst' || zeitraum === 'fruehjahr') liste = liste.filter((s) => s.saisonteil === zeitraum);
  let out = liste.map((s) => sicht(s, key));
  if (zeitraum === 'letzte5') out = out.slice(-5);
  return out;
}

export function sicht(s, key) {
  const heim = s.heim === key;
  const seite = heim ? 'heim' : 'gast';
  const [th, tg] = s.tore;
  const tf = heim ? th : tg, ta = heim ? tg : th;
  const hz = s.halbzeit ? (heim ? s.halbzeit : [s.halbzeit[1], s.halbzeit[0]]) : null;
  const gInfo = heim ? s.gastInfo : s.heimInfo;
  const erg = tf > ta ? 'S' : tf === ta ? 'U' : 'N';
  return {
    id: s.id, spiel: s, datum: s.datum, heim, seite, art: s.art,
    gegner: heim ? s.gast : s.heim, gegnerName: gInfo?.name || (heim ? s.gastName : s.heimName), gegnerKurz: gInfo?.kurz || '?', gegnerLogo: gInfo?.logo,
    tf, tg: ta, htf: hz ? hz[0] : null, htg: hz ? hz[1] : null,
    erg, pkt: erg === 'S' ? 3 : erg === 'U' ? 1 : 0,
    tore: s.ereignisse.map((e) => ({ ...e, fuer: e.team === seite, ab: abschnitt(e.basis) })),
    ausreisser: s.ausreisser, details: s.details || null, elfmeterschiessen: s.elfmeterschiessen,
  };
}

// ---------------------------------------------------------------- Grundzahlen
export function bilanz(ts) {
  const b = { sp: ts.length, s: 0, u: 0, n: 0, tf: 0, tg: 0, pkt: 0 };
  for (const t of ts) { b[t.erg.toLowerCase()]++; b.tf += t.tf; b.tg += t.tg; b.pkt += t.pkt; }
  b.ppg = b.sp ? b.pkt / b.sp : 0; b.tfpg = b.sp ? b.tf / b.sp : 0; b.tgpg = b.sp ? b.tg / b.sp : 0;
  return b;
}

export function abschnitte(ts) {
  const fuer = [0, 0, 0, 0, 0, 0], gegen = [0, 0, 0, 0, 0, 0];
  let ohneF = 0, ohneG = 0;
  for (const t of ts) for (const e of t.tore) {
    if (e.ab < 0) { if (e.fuer) ohneF++; else ohneG++; continue; }
    (e.fuer ? fuer : gegen)[e.ab]++;
  }
  return { fuer, gegen, ohneMinuteFuer: ohneF, ohneMinuteGegen: ohneG, spiele: ts.length };
}

/** Spielstand-Verlauf eines Spiels: Abschnitte mit Führung (F), Remis (U), Rückstand (R). */
export function verlauf(t) {
  const segs = [];
  let f = 0, g = 0, von = 0;
  const tore = t.tore.filter((e) => e.basis !== null).sort((a, b) => minutenWert(a) - minutenWert(b));
  const stand = () => (f > g ? 'F' : f < g ? 'R' : 'U');
  for (const e of tore) {
    const m = Math.min(e.basis, 90);
    if (m > von) segs.push({ von, bis: m, z: stand(), f, g });
    if (e.fuer) f++; else g++;
    von = Math.max(von, m);
  }
  if (von < 90) segs.push({ von, bis: 90, z: stand(), f, g });
  const min = { F: 0, U: 0, R: 0 };
  for (const s of segs) min[s.z] += s.bis - s.von;
  return { segs, min, tore };
}

export function fuehrungRueckstand(ts) {
  const r = {
    zuerst: { sp: 0, s: 0, u: 0, n: 0, pkt: 0, verloren: 0, spiele: [] },
    zuerstKassiert: { sp: 0, s: 0, u: 0, n: 0, pkt: 0, spiele: [] },
    gefuehrt: { sp: 0, s: 0, u: 0, n: 0, pkt: 0, verspielt: 0, spiele: [] },
    zurueck: { sp: 0, s: 0, u: 0, n: 0, pkt: 0, aufgeholt: 0, gedreht: 0, spiele: [] },
    hz: { F: { S: 0, U: 0, N: 0 }, U: { S: 0, U: 0, N: 0 }, R: { S: 0, U: 0, N: 0 }, unbekannt: 0 },
  };
  for (const t of ts) {
    const v = verlauf(t);
    const erstes = v.tore[0];
    if (erstes) {
      const ziel = erstes.fuer ? r.zuerst : r.zuerstKassiert;
      ziel.sp++; ziel[t.erg.toLowerCase()]++; ziel.pkt += t.pkt; ziel.spiele.push(t);
      if (erstes.fuer && t.erg !== 'S') r.zuerst.verloren += 3 - t.pkt;
    }
    if (v.segs.some((s) => s.z === 'F')) { const z = r.gefuehrt; z.sp++; z[t.erg.toLowerCase()]++; z.pkt += t.pkt; z.spiele.push(t); if (t.erg !== 'S') z.verspielt++; }
    if (v.segs.some((s) => s.z === 'R')) { const z = r.zurueck; z.sp++; z[t.erg.toLowerCase()]++; z.pkt += t.pkt; z.spiele.push(t); if (t.erg !== 'N') z.aufgeholt++; if (t.erg === 'S') z.gedreht++; }
    if (t.htf === null) r.hz.unbekannt++;
    else r.hz[t.htf > t.htg ? 'F' : t.htf < t.htg ? 'R' : 'U'][t.erg]++;
  }
  return r;
}

export function knappeSpiele(ts) {
  const knapp = ts.filter((t) => Math.abs(t.tf - t.tg) <= 1);
  return { ...bilanz(knapp), niederlagen1: ts.filter((t) => t.tg - t.tf === 1).length, siege1: ts.filter((t) => t.tf - t.tg === 1).length, spiele: knapp };
}
export function zuNull(ts) {
  return { zuNull: ts.filter((t) => t.tg === 0), ohneTor: ts.filter((t) => t.tf === 0) };
}
export function punkteVerlauf(ts) {
  let summe = 0;
  return ts.map((t, i) => ({ nr: i + 1, pkt: (summe += t.pkt), t }));
}

// ---------------------------------------------------------------- Tabelle
export function tabellenInfo(M, key, art = 'gesamt') {
  const tab = M.tabellen[art] || [];
  const z = tab.find((x) => x.team === key);
  if (!z) return null;
  const anzahl = tab.length;
  const ab = M.einst.abstiegsplaetze ?? 2;
  const ersterAbstieg = anzahl - ab + 1;
  const oben = tab.find((x) => x.rang === z.rang - 1);
  const zone = tab.find((x) => x.rang === ersterAbstieg);
  const letzterSicher = tab.find((x) => x.rang === ersterAbstieg - 1);
  return {
    ...z, anzahl, abstiegsplaetze: ab, ersterAbstieg,
    imAbstieg: z.rang >= ersterAbstieg,
    abstandOben: oben ? oben.pkt - z.pkt : null, obenTeam: oben,
    abstandSpitze: tab[0] ? tab[0].pkt - z.pkt : 0, spitze: tab[0],
    abstandZone: z.rang < ersterAbstieg && zone ? z.pkt - zone.pkt : null, zoneTeam: zone,
    abstandRettung: z.rang >= ersterAbstieg && letzterSicher ? letzterSicher.pkt - z.pkt : null, rettungTeam: letzterSicher,
  };
}

// ---------------------------------------------------------------- Tabellenverlauf
/**
 * Tabelle nach jedem Spieltag, aus den Ligaergebnissen nachgerechnet.
 * Der ÖFB liefert keine Spieltag-Nummer. Deshalb bilden Spiele an aufeinanderfolgenden Tagen
 * (meist Fr + Sa) einen Spieltag. Kleine Gruppen (unter 3 Spiele, z. B. ein Nachtragsspiel unter der Woche)
 * zählen zum nächsten Spieltag. Gleichstand: Punkte, dann Tordifferenz, dann mehr Tore.
 */
export function tabellenVerlauf(M) {
  const offiziell = M.tabellen.gesamt || [];
  const keys = offiziell.map((z) => z.team);
  if (!keys.length) return null;
  const spiele = M.spiele
    .filter((s) => s.art === 'Liga' && s.beendet && s.tore && !s.abgesagt && s.datum && keys.includes(s.heim) && keys.includes(s.gast))
    .sort((a, b) => a.datum - b.datum);
  if (!spiele.length) return null;
  const tagNr = (ms) => { const d = new Date(ms); return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5); };

  // 1) Spieltage bilden
  const gruppen = [];
  for (const s of spiele) {
    const t = tagNr(s.datum);
    const g = gruppen[gruppen.length - 1];
    if (g && t - g.bisTag <= 1) { g.spiele.push(s); g.bisTag = t; } else gruppen.push({ spiele: [s], bisTag: t });
  }
  const runden = [];
  gruppen.forEach((g, i) => {
    if (g.spiele.length < 3 && i < gruppen.length - 1) { gruppen[i + 1].spiele.unshift(...g.spiele); return; }
    runden.push(g);
  });

  // 2) Tabelle nach jedem Spieltag
  const namen = Object.fromEntries(offiziell.map((z) => [z.team, M.teams[z.team]?.kurz || z.name]));
  const stand = Object.fromEntries(keys.map((k) => [k, { team: k, sp: 0, s: 0, u: 0, n: 0, tore: 0, gegentore: 0, pkt: 0 }]));
  let vorher = null;
  const tage = runden.map((g, i) => {
    for (const s of g.spiele) {
      const [a, b] = s.tore;
      const H = stand[s.heim], G = stand[s.gast];
      H.sp++; G.sp++; H.tore += a; H.gegentore += b; G.tore += b; G.gegentore += a;
      if (a > b) { H.s++; G.n++; H.pkt += 3; } else if (a < b) { G.s++; H.n++; G.pkt += 3; } else { H.u++; G.u++; H.pkt++; G.pkt++; }
    }
    const tabelle = Object.values(stand).map((z) => ({ ...z, diff: z.tore - z.gegentore }))
      .sort((x, y) => y.pkt - x.pkt || y.diff - x.diff || y.tore - x.tore || namen[x.team].localeCompare(namen[y.team], 'de'));
    tabelle.forEach((z, j) => {
      const v = tabelle[j - 1];
      z.rang = v && v.pkt === z.pkt && v.diff === z.diff && v.tore === z.tore ? v.rang : j + 1;
    });
    const rangVorher = vorher ? Object.fromEntries(vorher.map((z) => [z.team, z.rang])) : null;
    for (const z of tabelle) z.veraenderung = rangVorher ? rangVorher[z.team] - z.rang : 0;
    vorher = tabelle;
    return { nr: i + 1, von: g.spiele[0].datum, bis: g.spiele[g.spiele.length - 1].datum, spiele: g.spiele, tabelle };
  });

  // 3) Abgleich mit der offiziellen Tabelle: fehlen Spiele in den Daten?
  const letzte = tage[tage.length - 1].tabelle;
  const abweichung = offiziell
    .map((o) => ({ o, z: letzte.find((x) => x.team === o.team) }))
    .filter(({ o, z }) => !z || z.sp !== o.sp || z.pkt !== o.pkt || z.diff !== o.diff)
    .map(({ o, z }) => ({ team: o.team, name: namen[o.team], fehlen: Math.max(0, (o.sp || 0) - (z?.sp || 0)) }));
  const fehlendeSpiele = Math.round(abweichung.reduce((a, x) => a + x.fehlen, 0) / 2);
  return { tage, namen, teams: keys, abweichung, fehlendeSpiele };
}

/** Ein Team durch alle Spieltage: Platz, Punkte, Veränderung und die eigenen Spiele (leer = spielfrei). */
export function verlaufVon(V, key) {
  return V.tage.map((t) => {
    const z = t.tabelle.find((x) => x.team === key);
    return {
      nr: t.nr, von: t.von, bis: t.bis, rang: z.rang, pkt: z.pkt, sp: z.sp, diff: z.diff, veraenderung: z.veraenderung,
      spiele: t.spiele.filter((s) => s.heim === key || s.gast === key).map((s) => sicht(s, key)),
    };
  });
}

export function naechstesSpiel(M, key) {
  const jetzt = Date.now();
  return M.spiele.filter((s) => !s.beendet && !s.abgesagt && (s.heim === key || s.gast === key) && s.datum && s.datum + 3 * 3600e3 > jetzt)
    .sort((a, b) => a.datum - b.datum)[0] || null;
}
export function spieleGegen(M, a, b) {
  return M.spiele.filter((s) => (s.heim === a && s.gast === b) || (s.heim === b && s.gast === a));
}
export function frueherGegen(M, a, b) {
  if (a !== M.ich) return [];
  const gName = M.teams[b]?.name;
  const out = [];
  for (const [saison, liste] of Object.entries(M.frueher || {})) {
    for (const s of liste) {
      const passt = s.heim === b || s.gast === b || norm(s.heimName) === norm(gName) || norm(s.gastName) === norm(gName);
      if (passt && s.tore) out.push({ saison, ...s });
    }
  }
  return out.sort((x, y) => (y.datum || 0) - (x.datum || 0));
}

// ---------------------------------------------------------------- Datenbasis
export function datenbasis(M, key) {
  const z = (M.tabellen.gesamt || []).find((x) => x.team === key);
  const bekannt = M.spiele.filter((s) => s.beendet && s.art === 'Liga' && (s.heim === key || s.gast === key)).length;
  const mitBericht = M.spiele.filter((s) => s.beendet && s.details && (s.heim === key || s.gast === key)).length;
  return { bekannt, laut: z?.sp ?? bekannt, vollstaendig: !z || bekannt >= z.sp, mitBericht };
}

// ---------------------------------------------------------------- Spielberichte: Minuten, Wechsel, Karten
function minuteVon(e) {
  if (e.basis === null || e.basis === undefined) return null;
  return Math.min(e.basis, 90);
}
export function einsaetze(details, seite) {
  const map = new Map();
  if (!details) return map;
  const a = details.aufstellung?.[seite] || { start: [], ersatz: [] };
  for (const p of a.start) map.set(norm(p.name), { name: p.name, nr: p.nr, pos: p.pos, start: true, von: 0, bis: 90, ein: null, aus: null, karten: [] });
  for (const p of a.ersatz) map.set(norm(p.name), { name: p.name, nr: p.nr, pos: p.pos, start: false, von: null, bis: null, ein: null, aus: null, karten: [] });
  for (const e of details.ereignisse) {
    if (e.team !== seite) continue;
    const m = minuteVon(e);
    if (e.typ === 'WECHSEL') {
      const rein = map.get(norm(e.s1)) || (e.s1 ? map.set(norm(e.s1), { name: e.s1, start: false, karten: [] }).get(norm(e.s1)) : null);
      const raus = map.get(norm(e.s2));
      if (rein) { rein.von = m ?? 60; rein.bis = 90; rein.ein = m; }
      if (raus) { raus.bis = m ?? 60; raus.aus = m; }
    } else if (['GELB', 'GR', 'ROT'].includes(e.typ)) {
      const p = map.get(norm(e.s1));
      if (p) { p.karten.push({ typ: e.typ, min: e.min }); if (e.typ !== 'GELB' && p.von !== null) p.bis = m ?? p.bis; }
    }
  }
  for (const p of map.values()) p.minuten = p.von === null || p.von === undefined ? 0 : Math.max(0, (p.bis ?? 90) - p.von);
  return map;
}

export function wechselAnalyse(ts) {
  const mitDetails = ts.filter((t) => t.details);
  let anzahl = 0, summe = 0, ersteSumme = 0, ersteN = 0;
  const minuten = [];
  let nachF = 0, nachG = 0, vorF = 0, vorG = 0;
  const joker = [];
  for (const t of mitDetails) {
    const w = t.details.ereignisse.filter((e) => e.typ === 'WECHSEL' && e.team === t.seite && e.basis !== null);
    w.forEach((e) => { anzahl++; summe += Math.min(e.basis, 90); minuten.push(Math.min(e.basis, 90)); });
    if (w.length) {
      const erste = Math.min(...w.map((e) => Math.min(e.basis, 90)));
      ersteSumme += erste; ersteN++;
      for (const g of t.tore) {
        if (g.basis === null) continue;
        const nach = Math.min(g.basis, 90) >= erste;
        if (g.fuer) { if (nach) nachF++; else vorF++; } else if (nach) nachG++; else vorG++;
      }
    }
    const eingewechselt = new Map(w.map((e) => [norm(e.s1), Math.min(e.basis, 90)]));
    for (const g of t.tore) {
      if (!g.fuer || g.eigentor) continue;
      const ein = eingewechselt.get(norm(g.spieler));
      if (ein !== undefined && (g.basis ?? 0) >= ein) joker.push({ spieler: g.spieler, min: g.min, gegner: t.gegnerKurz, datum: t.datum, eingewechselt: ein });
    }
  }
  return { spiele: mitDetails.length, anzahl, schnitt: anzahl ? summe / anzahl : null, ersterSchnitt: ersteN ? ersteSumme / ersteN : null, minuten, nachF, nachG, vorF, vorG, joker };
}

/** Häufigste Startelf und typische Wechsel aus übernommenen Berichten (letzte n). */
export function startelfAnalyse(ts, n = 5) {
  const mit = ts.filter((t) => t.details && t.details.aufstellung?.[t.seite]?.start?.length).slice(-n);
  const zaehler = new Map();
  const wechsel = [];
  for (const t of mit) {
    for (const p of t.details.aufstellung[t.seite].start) {
      const k = norm(p.name);
      const z = zaehler.get(k) || { name: p.name, nr: p.nr, pos: {}, anzahl: 0 };
      z.anzahl++; if (p.pos) z.pos[p.pos] = (z.pos[p.pos] || 0) + 1; if (p.nr) z.nr = p.nr;
      zaehler.set(k, z);
    }
    for (const e of t.details.ereignisse) if (e.typ === 'WECHSEL' && e.team === t.seite && e.basis !== null) wechsel.push({ min: Math.min(e.basis, 90), rein: e.s1, raus: e.s2, gegner: t.gegnerKurz });
  }
  const spieler = [...zaehler.values()].map((z) => ({ ...z, hauptPos: Object.entries(z.pos).sort((a, b) => b[1] - a[1])[0]?.[0] || '' }))
    .sort((a, b) => b.anzahl - a.anzahl);
  return { spiele: mit.length, startelf: spieler.slice(0, 11), weitere: spieler.slice(11), wechsel };
}

// ---------------------------------------------------------------- Aufstellung je Spiel
/** Wer stand in der Startelf, wer kam rein, wer saß draußen? Quelle: Spielbericht oder
 *  (nur eigenes Team) die eigene Eingabe „Wer war dabei?“ unter `dabei|<spielId>`. */
export function spielAufstellung(t, eigen) {
  const a = t.details?.aufstellung?.[t.seite];
  if (a?.start?.length) {
    const e = einsaetze(t.details, t.seite);
    return { quelle: 'bericht', spieler: [...e.values()].map((p) => ({ name: p.name, nr: p.nr || null, start: !!p.start, ein: p.start ? null : (p.ein ?? null), aus: p.aus ?? null, minuten: p.minuten ?? 0, karten: p.karten || [] })) };
  }
  if (eigen) {
    const d = lies(`dabei|${t.id}`, null);
    if (d && ((d.start || []).length || (d.bank || []).length)) {
      return { quelle: 'eingabe', spieler: [
        ...(d.start || []).map((n) => ({ name: n, nr: null, start: true, ein: null, aus: null, minuten: null, karten: [] })),
        ...(d.bank || []).map((n) => ({ name: n, nr: null, start: false, ein: null, aus: null, minuten: null, karten: [] })),
      ] };
    }
  }
  return null;
}

/** Startelf-Verlauf eines Teams: Stammspieler, Änderungen von Spiel zu Spiel, Minuten. */
export function aufstellungsVerlauf(M, key, ts) {
  const eigen = key === M.ich;
  const kaderNr = new Map((M.teams[key]?.kader || []).map((p) => [norm(p.name), p.nr]));
  const mit = ts.map((t) => ({ t, a: spielAufstellung(t, eigen) })).filter((x) => x.a);
  const sp = new Map();
  mit.forEach((x, i) => {
    for (const p of x.a.spieler) {
      const k = norm(p.name);
      const r = sp.get(k) || { key: k, name: p.name, nr: p.nr || kaderNr.get(k) || null, start: 0, ein: 0, bank: 0, kader: 0, minuten: 0, minSpiele: 0, letzteStart: -1, start5: 0 };
      r.kader++;
      if (p.start) { r.start++; r.letzteStart = i; if (i >= mit.length - 5) r.start5++; } else if (p.ein !== null) r.ein++; else r.bank++;
      if (p.minuten !== null && p.minuten !== undefined) { r.minuten += p.minuten; r.minSpiele++; }
      if (p.nr) r.nr = p.nr;
      sp.set(k, r);
    }
  });
  const startSets = mit.map((x) => new Set(x.a.spieler.filter((p) => p.start).map((p) => norm(p.name))));
  const aenderungen = startSets.map((s, i) => {
    if (i === 0 || s.size < 9 || startSets[i - 1].size < 9) return null;
    const vor = startSets[i - 1];
    return { rein: [...s].filter((n) => !vor.has(n)), raus: [...vor].filter((n) => !s.has(n)) };
  });
  const vgl = aenderungen.filter(Boolean);
  const elfZaehler = new Map();
  for (const s of startSets) if (s.size >= 11) { const k = [...s].sort().join('|'); elfZaehler.set(k, (elfZaehler.get(k) || 0) + 1); }
  const spieler = [...sp.values()].sort((a, b) => b.start - a.start || b.minuten - a.minuten || b.kader - a.kader);
  const name = (k) => sp.get(k)?.name || k;
  return {
    mit, spieler, aenderungen, name,
    vergleiche: vgl.length,
    gleich: vgl.filter((x) => !x.rein.length && !x.raus.length).length,
    schnitt: vgl.length ? vgl.reduce((s, x) => s + x.rein.length, 0) / vgl.length : null,
    haeufigsteElf: elfZaehler.size ? Math.max(...elfZaehler.values()) : 0,
    mitMinuten: mit.some((x) => x.a.quelle === 'bericht'),
    ausBericht: mit.filter((x) => x.a.quelle === 'bericht').length,
    ausEingabe: mit.filter((x) => x.a.quelle === 'eingabe').length,
    immer: mit.length >= 3 ? spieler.filter((p) => p.start === mit.length) : [],
    // wahrscheinliche Startelf: Startelf-Einsätze der letzten 5 Spiele zählen am meisten
    wahrscheinlich: [...spieler].sort((a, b) => b.start5 - a.start5 || b.start - a.start || b.letzteStart - a.letzteStart).filter((p) => p.start > 0).slice(0, 11),
  };
}

// ---------------------------------------------------------------- Anwesenheit (Training + Spiele)
/** Anzeigename eines Spielers, der nicht im ÖFB-Kader steht (z. B. aus dem Excel-Import). */
export const extraName = (key) => lies(`spielername|${key}`, null);

/** Alle erfassten Trainings der Saison (1.7.–30.6.), älteste zuerst. abw: Fehlgrund je Spieler (aus Excel). */
export function trainingsEinheiten(M) {
  const jahr = parseInt(String(M.meta.saison || '').slice(0, 4), 10);
  return alle('training|').filter((x) => x.v?.da?.length)
    .map((x) => ({ tag: x.key.split('|')[1], da: new Set(x.v.da), abw: x.v.abw || {}, quelle: x.v.quelle || null }))
    .filter((e) => !jahr || (e.tag >= `${jahr}-07-01` && e.tag <= `${jahr + 1}-06-30`))
    .sort((a, b) => a.tag.localeCompare(b.tag));
}
/** Zeitraum-Filter fürs Training: saison · herbst (Jul–Dez) · fruehjahr (Jan–Jun) · letzte10 */
export function trainingsZeitraum(einheiten, zeitraum) {
  if (zeitraum === 'herbst') return einheiten.filter((e) => +e.tag.slice(5, 7) >= 7);
  if (zeitraum === 'fruehjahr') return einheiten.filter((e) => +e.tag.slice(5, 7) < 7);
  if (zeitraum === 'letzte10') return einheiten.slice(-10);
  return einheiten;
}

export function anwesenheit(M, { training = 'saison' } = {}) {
  const ich = M.ich;
  const kader = M.teams[ich]?.kader || [];
  const saison = trainingsEinheiten(M);
  const alleEinheiten = saison.length;
  let einheiten = trainingsZeitraum(saison, training);
  const ts = teamSpiele(M, ich, { wettbewerb: 'pflicht' });
  const spiele = ts.map((t) => ({ t, a: spielAufstellung(t, true) })).filter((x) => x.a);
  const zeilen = new Map();
  const zeile = (k, name, p) => {
    if (!zeilen.has(k)) zeilen.set(k, { key: k, name, nr: p?.nr || null, p: p || null, training: 0, spiele: 0, start: 0, einsaetzeOefb: p ? p.einsaetze || 0 : null, verlauf: [] });
    return zeilen.get(k);
  };
  for (const p of kader) zeile(norm(p.name), p.name, p);
  for (const e of einheiten) {
    for (const k of e.da) { const z = zeile(k, extraName(k) || k, null); z.training++; }
    for (const [k, grund] of Object.entries(e.abw)) { const z = zeile(k, extraName(k) || k, null); z.abw = z.abw || {}; z.abw[grund] = (z.abw[grund] || 0) + 1; }
  }
  for (const x of spiele) for (const p of x.a.spieler) { const z = zeile(norm(p.name), p.name, null); z.spiele++; if (p.start) z.start++; if (z.name === z.key) z.name = p.name; }
  const letzte = einheiten.slice(-8);
  for (const z of zeilen.values()) {
    z.quote = einheiten.length ? z.training / einheiten.length : null;
    z.spielQuote = spiele.length ? z.spiele / spiele.length : null;
    z.verlauf = letzte.map((e) => ({ tag: e.tag, da: e.da.has(z.key) }));
    z.abw = z.abw || {};
    // Serie: wie viele Trainings zuletzt ohne Unterbrechung da; letzte Teilnahme
    let serie = 0;
    for (let i = einheiten.length - 1; i >= 0 && einheiten[i].da.has(z.key); i--) serie++;
    z.serie = serie;
    z.zuletzt = [...einheiten].reverse().find((e) => e.da.has(z.key))?.tag || null;
  }
  const summeDa = einheiten.reduce((s, e) => s + e.da.size, 0);
  return { einheiten, alleEinheiten, saison, spiele, zeilen: [...zeilen.values()], schnitt: einheiten.length ? summeDa / einheiten.length : null };
}

// ---------------------------------------------------------------- Spieler-Tabelle
export function spielerTabelle(M, key, filter) {
  const team = M.teams[key];
  const ts = teamSpiele(M, key, filter);
  const zeilen = new Map();
  for (const p of team?.kader || []) {
    zeilen.set(norm(p.name), { name: p.name, nr: p.nr, pos: p.pos, einsaetzeKader: p.einsaetze, toreKader: p.tore, gelb: p.gelb, gelbrot: p.gelbrot, rot: p.rot, startelf: 0, ein: 0, aus: 0, minuten: 0, toreSpiele: 0, joker: 0, elfmeter: 0, berichtSpiele: 0, vorlagen: 0, kartenSpiele: { GELB: 0, GR: 0, ROT: 0 } });
  }
  const z = (name) => {
    const k = norm(name);
    if (!zeilen.has(k)) zeilen.set(k, { name, nr: null, pos: '', einsaetzeKader: null, toreKader: null, gelb: null, gelbrot: null, rot: null, startelf: 0, ein: 0, aus: 0, minuten: 0, toreSpiele: 0, joker: 0, elfmeter: 0, berichtSpiele: 0, vorlagen: 0, kartenSpiele: { GELB: 0, GR: 0, ROT: 0 }, nichtImKader: true });
    return zeilen.get(k);
  };
  let berichte = 0;
  for (const t of ts) {
    for (const g of t.tore) if (g.fuer && !g.eigentor && g.spieler) { const r = z(g.spieler); r.toreSpiele++; if (g.elfmeter) r.elfmeter++; }
    if (t.details) {
      berichte++;
      const e = einsaetze(t.details, t.seite);
      for (const p of e.values()) {
        if (!p.start && p.ein === null) continue;
        const r = z(p.name);
        r.berichtSpiele++; r.minuten += p.minuten;
        if (p.start) r.startelf++; if (p.ein !== null && !p.start) r.ein++; if (p.aus !== null) r.aus++;
        for (const k of p.karten) r.kartenSpiele[k.typ]++;
      }
    }
  }
  for (const j of wechselAnalyse(ts).joker) z(j.spieler).joker++;
  // Vorlagen aus der manuellen Torentstehung
  const tsIds = new Set(ts.map((t) => t.id));
  for (const { key: k, v } of alle('tor|')) {
    const mid = k.split('|')[1];
    if (tsIds.has(mid) && v?.vorlage) z(v.vorlage).vorlagen++;
  }
  return { zeilen: [...zeilen.values()], berichte, spiele: ts.length };
}

// ---------------------------------------------------------------- Gelbsperren (ÖFB-RPO § 17-20)
export function sperrStatus(M, key) {
  const team = M.teams[key];
  if (!team) return [];
  const erste = M.einst.gelbErste ?? 5, danach = M.einst.gelbDanach ?? 4;
  const schwellen = []; for (let s = erste; s < 60; s += danach) schwellen.push(s);
  const ts = teamSpiele(M, key, { wettbewerb: 'liga' });
  const letztes = ts[ts.length - 1];
  const naechstes = naechstesSpiel(M, key);
  const out = [];
  for (const p of team.kader || []) {
    const g = p.gelb || 0;
    const naechsteSchwelle = schwellen.find((s) => s > g) ?? null;
    const fehlen = naechsteSchwelle ? naechsteSchwelle - g : null;
    let status = null, grund = '';
    // Was passierte im letzten Ligaspiel? (Bericht oder Kader-Verlauf)
    let letzteKarte = null;
    if (letztes?.details) {
      const e = einsaetze(letztes.details, letztes.seite).get(norm(p.name));
      if (e?.karten.length) letzteKarte = e.karten[e.karten.length - 1].typ;
    } else {
      const hist = team.kartenHistorie?.[p.name] || [];
      const h = hist[hist.length - 1];
      const vorher = hist[hist.length - 2];
      if (h && vorher && letztes && h.nachSpiel === letztes.id) {
        if (h.rot > vorher.rot) letzteKarte = 'ROT'; else if (h.gelbrot > vorher.gelbrot) letzteKarte = 'GR'; else if (h.gelb > vorher.gelb) letzteKarte = 'GELB';
      }
    }
    if (letzteKarte === 'ROT') { status = 'gesperrt'; grund = 'Rote Karte im letzten Spiel – mindestens 1 Spiel, Strafsenat entscheidet'; }
    else if (letzteKarte === 'GR') { status = 'gesperrt'; grund = 'Gelb-Rot im letzten Spiel – 1 Spiel automatisch gesperrt'; }
    else if (letzteKarte === 'GELB' && schwellen.includes(g)) { status = 'gesperrt'; grund = `${g}. Gelbe im letzten Spiel – Gelbsperre für 1 Spiel`; }
    else if (schwellen.includes(g) && !letzteKarte) { status = 'evtl'; grund = `Hat ${g} Gelbe – Sperre vermutlich schon abgesessen, bitte prüfen`; }
    else if (fehlen === 1) { status = 'warnung1'; grund = 'Nächste Gelbe = 1 Spiel Sperre'; }
    else if (fehlen === 2) { status = 'warnung2'; grund = 'Noch 2 Gelbe bis zur Sperre'; }
    if (status) out.push({ name: p.name, nr: p.nr, gelb: g, gelbrot: p.gelbrot, rot: p.rot, naechsteSchwelle, fehlen, status, grund, naechstesSpiel: naechstes });
  }
  const ordnung = { gesperrt: 0, warnung1: 1, evtl: 2, warnung2: 3 };
  return out.sort((a, b) => ordnung[a.status] - ordnung[b.status] || b.gelb - a.gelb);
}

// ---------------------------------------------------------------- Torentstehung (manuell)
export const ENTSTEHUNG = [
  { k: 'ecke', t: 'Ecke', standard: true },
  { k: 'freistoss', t: 'Freistoß', standard: true },
  { k: 'elfmeter', t: 'Elfmeter', standard: true },
  { k: 'einwurf', t: 'Einwurf', standard: true },
  { k: 'konter', t: 'Konter', standard: false },
  { k: 'aufbau', t: 'Spielaufbau', standard: false },
  { k: 'fehler', t: 'Fehler', standard: false },
  { k: 'sonstiges', t: 'Sonstiges', standard: false },
];
export function torSchluessel(spielId, e, alleTore) {
  const gleiche = alleTore.filter((x) => x.team === e.team && x.basis === e.basis && x.nachspiel === e.nachspiel);
  const n = gleiche.indexOf(e);
  return `tor|${spielId}|${e.team}|${e.basis ?? 'x'}+${e.nachspiel || 0}|${n < 0 ? 0 : n}`;
}
export function entstehungAuswertung(ts) {
  const leer = () => Object.fromEntries(ENTSTEHUNG.map((x) => [x.k, 0]));
  const r = { fuer: leer(), gegen: leer(), offenFuer: 0, offenGegen: 0, erfasstFuer: 0, erfasstGegen: 0, tickerFuer: 0, tickerGegen: 0 };
  for (const t of ts) {
    for (const e of t.spiel.ereignisse) {
      const fuer = e.team === t.seite;
      const v = lies(torSchluessel(t.id, e, t.spiel.ereignisse));
      let k = v?.entstehung || (e.elfmeter ? 'elfmeter' : null);
      // Nichts selbst erfasst: Vorschlag aus dem Liveticker (z. B. „nach einer Ecke“)
      if (!k && t.details?.ticker?.length) { const tt = tickerTor(t, e); if (tt?.vorschlag) { k = tt.vorschlag; if (fuer) r.tickerFuer++; else r.tickerGegen++; } }
      if (k && r.fuer[k] === undefined) k = 'sonstiges';
      if (!k) { if (fuer) r.offenFuer++; else r.offenGegen++; continue; }
      (fuer ? r.fuer : r.gegen)[k]++;
      if (fuer) r.erfasstFuer++; else r.erfasstGegen++;
    }
  }
  const std = (o) => ENTSTEHUNG.filter((x) => x.standard).reduce((s, x) => s + o[x.k], 0);
  r.standardFuer = std(r.fuer); r.standardGegen = std(r.gegen);
  return r;
}
export function spielZusatz(spielId) { return lies(`spiel|${spielId}`, null); }

// ---------------------------------------------------------------- Liga
export function ligaAbschnitte(M, filter = {}) {
  const liste = M.spiele.filter((s) => s.beendet && s.art === 'Liga' && s.tore && (filter.ausreisser !== false || !s.ausreisser)
    && (!filter.zeitraum || filter.zeitraum === 'saison' || filter.zeitraum === 'letzte5' || s.saisonteil === filter.zeitraum));
  const tore = [0, 0, 0, 0, 0, 0];
  let summe = 0, ohne = 0;
  for (const s of liste) for (const e of s.ereignisse) { const a = abschnitt(e.basis); if (a < 0) ohne++; else { tore[a]++; summe++; } }
  return { tore, spiele: liste.length, summe, ohne, proSpielTeam: tore.map((x) => (liste.length ? x / (liste.length * 2) : 0)) };
}
export function torschuetzenLiga(M) {
  const out = [];
  for (const t of Object.values(M.teams)) for (const p of t.kader || []) if (p.tore > 0) out.push({ ...p, team: t.key, teamKurz: t.kurz, teamName: t.name });
  return out.sort((a, b) => b.tore - a.tore || a.einsaetze - b.einsaetze);
}
export function kartenLiga(M) {
  return Object.values(M.teams).map((t) => {
    const s = { team: t.key, kurz: t.kurz, name: t.name, gelb: 0, gelbrot: 0, rot: 0, spieler: (t.kader || []).length };
    for (const p of t.kader || []) { s.gelb += p.gelb; s.gelbrot += p.gelbrot; s.rot += p.rot; }
    return s;
  });
}
export function topTorschuetzenTeam(M, key) {
  return (M.teams[key]?.kader || []).filter((p) => p.tore > 0).sort((a, b) => b.tore - a.tore);
}
export function gegenAehnliche(M, key, refKey, spanne = 3) {
  const tab = M.tabellen.gesamt || [];
  const ref = tab.find((z) => z.team === refKey);
  if (!ref) return { teams: [], spiele: [] };
  const aehnlich = tab.filter((z) => z.team !== key && Math.abs(z.rang - ref.rang) <= spanne).map((z) => z.team);
  const ts = teamSpiele(M, key, { wettbewerb: 'liga' }).filter((t) => aehnlich.includes(t.gegner));
  return { teams: aehnlich, spiele: ts, bilanz: bilanz(ts), ref };
}

// ---------------------------------------------------------------- Klartext-Hinweise
export const ABS_TXT = ['in den ersten 15 Minuten', 'zwischen Minute 16 und 30', 'kurz vor der Pause (Minute 31–45)', 'direkt nach der Pause (Minute 46–60)', 'zwischen Minute 61 und 75', 'in der Schlussphase ab Minute 76'];
export const ABS_TRAINING = [
  'Start ins Spiel schärfen: intensiveres Aufwärmen, klare Aufgaben für die ersten 15 Minuten.',
  'Ordnung nach der Anfangsphase halten – Abstände und Zweikampfführung im Training betonen.',
  'Konzentration vor der Pause hochhalten: kompakt stehen, keine Risiko-Pässe vor der Halbzeit.',
  'Wiederanpfiff vorbereiten: in der Kabine die ersten 15 Minuten klar besprechen.',
  'Kraft für die zweite Hälfte: Ausdauer im Training, Wechsel rechtzeitig planen.',
  'Schlussphase: Fitness und Konzentration trainieren, frische Spieler ab ca. 60.–65. Minute bringen.',
];
export function hinweise(M, key, filter) {
  const ts = teamSpiele(M, key, filter);
  const ohneAusr = teamSpiele(M, key, { ...filter, ausreisser: false });
  const kandidaten = [];
  if (ts.length < 3) return kandidaten;
  const a = abschnitte(ts), b = bilanz(ts);
  const aO = abschnitte(ohneAusr);
  const sumG = a.gegen.reduce((x, y) => x + y, 0);
  if (sumG >= 6) {
    const max = Math.max(...a.gegen); const i = a.gegen.indexOf(max);
    const anteil = max / sumG;
    let text = `Ihr kassiert ${Math.round(anteil * 100)} % der Gegentore ${ABS_TXT[i]} (${max} von ${sumG}).`;
    const sumGO = aO.gegen.reduce((x, y) => x + y, 0);
    if (ohneAusr.length < ts.length && sumGO) {
      const iO = aO.gegen.indexOf(Math.max(...aO.gegen));
      text += ` Ohne Ausreißer: ${Math.round((aO.gegen[iO] / sumGO) * 100)} % ${ABS_TXT[iO]}.`;
    }
    const ende = (aO.gegen[2] + aO.gegen[5]) / Math.max(1, sumGO);
    if (ende >= 0.5) text += ` Die Schwächephase liegt jeweils am Ende einer Halbzeit (${Math.round(ende * 100)} %).`;
    kandidaten.push({ s: anteil * 3 + (ende >= 0.5 ? 1 : 0), symbol: '⏱', text, tun: ende >= 0.5 ? 'Konzentration und Kraft am Ende jeder Halbzeit: Spielformen mit Belastung kurz vor Schluss, Wechsel früher einplanen.' : ABS_TRAINING[i] });
  }
  const fr = fuehrungRueckstand(ts);
  if (fr.zuerst.sp && fr.zuerst.verloren >= 4) {
    const nicht = fr.zuerst.u + fr.zuerst.n;
    const gegner = fr.zuerst.spiele.filter((t) => t.erg !== 'S').map((t) => t.gegnerKurz);
    const zaehl = {}; gegner.forEach((g) => { zaehl[g] = (zaehl[g] || 0) + 1; });
    const liste = Object.entries(zaehl).map(([g, n]) => (n > 1 ? `${n}× ${g}` : g)).join(', ');
    kandidaten.push({ s: 2 + fr.zuerst.verloren / 6, symbol: '⚽', text: `${nicht}× zuerst getroffen und nicht gewonnen (${liste}) – ${fr.zuerst.verloren} Punkte verschenkt.`, tun: 'Führung verwalten üben: Spielform „1:0 – noch 15 Minuten“, Ballbesitz und Absicherung nach dem eigenen Tor.' });
  }
  const kn = knappeSpiele(ts);
  if (b.n >= 3 && kn.niederlagen1 >= 3) {
    kandidaten.push({ s: 1.5 + kn.niederlagen1 / b.n, symbol: '±', text: `${kn.niederlagen1} von ${b.n} Niederlagen mit nur einem Tor Unterschied.`, tun: 'Ihr seid oft nah dran: Standards (für und gegen) und die letzten Minuten entscheiden – genau dort Trainingszeit investieren.' });
  }
  const heim = bilanz(ts.filter((t) => t.heim)), ausw = bilanz(ts.filter((t) => !t.heim));
  if (heim.sp >= 2 && ausw.sp >= 2 && Math.abs(heim.ppg - ausw.ppg) >= 0.6) {
    const schwach = heim.ppg < ausw.ppg ? { n: 'Daheim', b: heim } : { n: 'Auswärts', b: ausw };
    kandidaten.push({ s: 1.4 + Math.abs(heim.ppg - ausw.ppg), symbol: '🏟', text: `${schwach.n} nur ${schwach.b.pkt} Punkte aus ${schwach.b.sp} Spielen (${schwach.b.tf}:${schwach.b.tg} Tore).`, tun: schwach.n === 'Auswärts' ? 'Auswärts-Matchplan: kompakt verteidigen, Konter und Standards als Torquelle gezielt einstudieren.' : 'Heimspiele: mutiger anlaufen, Heimvorteil mit frühem Pressing nutzen.' });
  }
  const zn = zuNull(ts);
  if (zn.ohneTor.length / ts.length >= 0.3) {
    kandidaten.push({ s: 1.2 + zn.ohneTor.length / ts.length, symbol: '🥅', text: `In ${zn.ohneTor.length} von ${ts.length} Spielen kein eigenes Tor.`, tun: 'Torabschluss und Laufwege im letzten Drittel trainieren; Standards als sichere Torquelle ausbauen.' });
  }
  const sp = sperrStatus(M, key).filter((x) => x.status === 'warnung1' || x.status === 'gesperrt');
  if (sp.length) {
    kandidaten.push({ s: 1.6, symbol: '🟨', text: sp.map((x) => `${x.name}: ${x.status === 'gesperrt' ? 'gesperrt' : 'nächste Gelbe = Sperre'}`).join(' · '), tun: 'Ersatz für diese Positionen im Training einbinden.' });
  }
  const ent = entstehungAuswertung(ts);
  if (ent.erfasstGegen >= 5 && ent.standardGegen / ent.erfasstGegen >= 0.35) {
    kandidaten.push({ s: 2, symbol: '🚩', text: `${Math.round((ent.standardGegen / ent.erfasstGegen) * 100)} % der erfassten Gegentore fielen nach Standards.`, tun: 'Standardverteidigung trainieren: Zuordnung bei Ecken/Freistößen, zweite Bälle.' });
  }
  if (ts.length >= 8) {
    const l5 = ts.slice(-5); const p5 = l5.reduce((s, t) => s + t.pkt, 0) / l5.length;
    if (p5 - b.ppg >= 0.5) kandidaten.push({ s: 1.1, symbol: '📈', text: `Formkurve zeigt nach oben: ${zahl1(p5)} Punkte pro Spiel in den letzten 5 (Saison: ${zahl1(b.ppg)}).`, tun: 'Stammformation beibehalten, Selbstvertrauen nutzen.' });
    if (b.ppg - p5 >= 0.5) kandidaten.push({ s: 1.1, symbol: '📉', text: `Formkurve zeigt nach unten: ${zahl1(p5)} Punkte pro Spiel in den letzten 5 (Saison: ${zahl1(b.ppg)}).`, tun: 'Einfache Abläufe stärken, Erfolgserlebnisse im Training schaffen.' });
  }
  return kandidaten.sort((x, y) => y.s - x.s);
}
const zahl1 = (x) => x.toFixed(1).replace('.', ',');

export function gegnerHinweise(M, key, wirHeim) {
  const ts = teamSpiele(M, key, { wettbewerb: 'liga' });
  const out = [];
  if (ts.length < 3) return out;
  const a = abschnitte(ts);
  const sumG = a.gegen.reduce((x, y) => x + y, 0), sumF = a.fuer.reduce((x, y) => x + y, 0);
  if (sumG >= 5) {
    const i = a.gegen.indexOf(Math.max(...a.gegen));
    out.push({ symbol: '⏱', text: `Kassiert die meisten Gegentore ${ABS_TXT[i]} (${a.gegen[i]} von ${sumG}).`, tun: i >= 4 ? 'Hinten raus Druck machen: offensive Wechsel für die Schlussphase bereithalten.' : i <= 1 ? 'Früh draufgehen – der Gegner braucht Zeit, um ins Spiel zu finden.' : 'In dieser Phase gezielt das Tempo erhöhen.' });
  }
  if (sumF >= 5) {
    const i = a.fuer.indexOf(Math.max(...a.fuer));
    out.push({ symbol: '⚠', text: `Trifft am häufigsten ${ABS_TXT[i]} (${a.fuer[i]} von ${sumF} Toren).`, tun: 'In dieser Phase besonders konzentriert und kompakt verteidigen.' });
  }
  const fr = fuehrungRueckstand(ts);
  if (fr.zurueck.sp >= 2) {
    const quote = fr.zurueck.pkt / (fr.zurueck.sp * 3);
    out.push({ symbol: quote >= 0.35 ? '↩' : '↘', text: quote >= 0.35 ? `Gibt nicht auf: nach Rückstand noch ${fr.zurueck.pkt} ${fr.zurueck.pkt === 1 ? 'Punkt' : 'Punkte'} aus ${fr.zurueck.sp} Spielen (${fr.zurueck.gedreht}× gedreht).` : `Bricht nach Rückstand oft ein: nur ${fr.zurueck.pkt} ${fr.zurueck.pkt === 1 ? 'Punkt' : 'Punkte'} aus ${fr.zurueck.sp} Spielen.`, tun: quote >= 0.35 ? 'Auch nach einer Führung weiter konsequent bleiben – nicht zu früh zurückziehen.' : 'Früh in Führung gehen: Das erste Tor ist gegen dieses Team besonders wichtig.' });
  }
  const top = topTorschuetzenTeam(M, key);
  const tore = (M.tabellen.gesamt || []).find((z) => z.team === key)?.tore || 0;
  if (top[0] && tore && top[0].tore / tore >= 0.25) {
    out.push({ symbol: '🎯', text: `${top[0].name} erzielte ${top[0].tore} von ${tore} Toren (${Math.round((top[0].tore / tore) * 100)} %).`, tun: 'Enge Bewachung, Zuspiele auf ihn früh unterbinden.' });
  }
  const ortB = bilanz(ts.filter((t) => t.heim === !wirHeim));
  if (ortB.sp >= 2) out.push({ symbol: wirHeim ? '🚌' : '🏟', text: `${wirHeim ? 'Auswärts' : 'Daheim'}: ${ortB.s} S / ${ortB.u} U / ${ortB.n} N, ${ortB.tf}:${ortB.tg} Tore (${zahl1(ortB.ppg)} Punkte pro Spiel).`, tun: wirHeim ? (ortB.ppg < 1.0 ? 'Auswärts schwach – mutig anlaufen und das Spiel machen.' : ortB.ppg >= 1.7 ? 'Auswärts stark – Geduld, kompakt bleiben, auf Konter lauern.' : 'Auswärts durchschnittlich – Heimvorteil nutzen, von Beginn an Druck machen.') : (ortB.ppg >= 1.8 ? 'Daheim stark – erste 20 Minuten überstehen, dann Konter.' : ortB.ppg <= 1.1 ? 'Daheim verwundbar – echte Chance auf Punkte, mutig auftreten.' : 'Daheim durchschnittlich – ein normales Auswärtsspiel: kompakt starten, auf die eigenen Stärken setzen.') });
  const sp = sperrStatus(M, key).filter((x) => x.status === 'gesperrt' || x.status === 'warnung1');
  if (sp.length) out.push({ symbol: '🟥', text: sp.map((x) => `${x.name} ${x.status === 'gesperrt' ? '(gesperrt)' : '(1 Gelbe vor Sperre)'}`).join(', '), tun: 'Bei der Gegner-Aufstellung berücksichtigen.' });
  return out;
}
