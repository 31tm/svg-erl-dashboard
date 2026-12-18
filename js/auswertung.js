// Weitere Auswertungen für „Eigene Mannschaft“ und „Gegneranalyse“. Reine Funktionen, für jedes Team gleich:
// Liga-Platz je Kennzahl, Stärken/Baustellen in Klartext, Punkte nach Gegnerstärke, was nach einem Tor passiert,
// Serien, Spieler-Einfluss (aus Spielberichten) und gemeinsame Gegner.
import { teamSpiele, bilanz, abschnitte, fuehrungRueckstand, einsaetze } from './analyse.js';
import { norm } from './daten.js';

const schnitt = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const z1 = (x, s = 1) => (x === null || x === undefined ? '–' : x.toFixed(s).replace('.', ','));
const pz = (x) => `${Math.round((x || 0) * 100)} %`;

// ---------------------------------------------------------------- Kennzahlen eines Teams
export function teamWerte(ts) {
  const b = bilanz(ts);
  const heim = bilanz(ts.filter((t) => t.heim)), ausw = bilanz(ts.filter((t) => !t.heim));
  const mitHz = ts.filter((t) => t.htf !== null && t.htf !== undefined);
  const pkt = (f, g) => (f > g ? 3 : f === g ? 1 : 0);
  const a = abschnitte(ts);
  const fr = fuehrungRueckstand(ts);
  const l5 = ts.slice(-5);
  const sp = b.sp || null;
  return {
    sp: b.sp,
    ppg: sp ? b.ppg : null,
    tfpg: sp ? b.tfpg : null,
    tgpg: sp ? b.tgpg : null,
    heimPpg: heim.sp ? heim.ppg : null,
    auswPpg: ausw.sp ? ausw.ppg : null,
    hz1Ppg: mitHz.length ? schnitt(mitHz.map((t) => pkt(t.htf, t.htg))) : null,
    hz2Ppg: mitHz.length ? schnitt(mitHz.map((t) => pkt(t.tf - t.htf, t.tg - t.htg))) : null,
    hz1Tore: mitHz.length ? [mitHz.reduce((s, t) => s + t.htf, 0), mitHz.reduce((s, t) => s + t.htg, 0)] : null,
    hz2Tore: mitHz.length ? [mitHz.reduce((s, t) => s + t.tf - t.htf, 0), mitHz.reduce((s, t) => s + t.tg - t.htg, 0)] : null,
    hzSpiele: mitHz.length,
    schlussGegen: sp ? a.gegen[5] / sp : null,
    schlussFuer: sp ? a.fuer[5] / sp : null,
    zuNull: sp ? ts.filter((t) => t.tg === 0).length / sp : null,
    ohneTor: sp ? ts.filter((t) => t.tf === 0).length / sp : null,
    nachRueckstand: fr.zurueck.sp ? fr.zurueck.pkt / fr.zurueck.sp : null,
    rueckstandSp: fr.zurueck.sp,
    fuehrungGehalten: fr.gefuehrt.sp ? fr.gefuehrt.s / fr.gefuehrt.sp : null,
    fuehrungSp: fr.gefuehrt.sp,
    form5: l5.length >= 3 ? l5.reduce((s, t) => s + t.pkt, 0) / l5.length : null,
  };
}

/** Kennzahlen für den Liga-Vergleich. hoch: großer Wert = gut. */
export const KENNZAHLEN = [
  { k: 'ppg', t: 'Punkte pro Spiel', hoch: true, st: 2 },
  { k: 'form5', t: 'Form: Punkte pro Spiel in den letzten 5', kurz: 'Form (letzte 5)', hoch: true, st: 2 },
  { k: 'tfpg', t: 'Tore pro Spiel', hoch: true, st: 1 },
  { k: 'tgpg', t: 'Gegentore pro Spiel', hoch: false, st: 1 },
  { k: 'heimPpg', t: 'Punkte pro Heimspiel', hoch: true, st: 2 },
  { k: 'auswPpg', t: 'Punkte pro Auswärtsspiel', hoch: true, st: 2 },
  { k: 'hz1Ppg', t: '1. Halbzeit: Punkte pro Spiel, wenn nur die 1. Hälfte zählt', kurz: '1. Halbzeit', hoch: true, st: 2 },
  { k: 'hz2Ppg', t: '2. Halbzeit: Punkte pro Spiel, wenn nur die 2. Hälfte zählt', kurz: '2. Halbzeit', hoch: true, st: 2 },
  { k: 'schlussGegen', t: 'Gegentore ab Minute 76 pro Spiel', kurz: 'Gegentore Schlussphase', hoch: false, st: 2 },
  { k: 'zuNull', t: 'Spiele ohne Gegentor', hoch: true, pct: true },
  { k: 'nachRueckstand', t: 'Punkte pro Spiel nach einem Rückstand', kurz: 'Punkte nach Rückstand', hoch: true, st: 2 },
  { k: 'fuehrungGehalten', t: 'Spiele mit Führung, die auch gewonnen wurden', kurz: 'Führung gehalten', hoch: true, pct: true },
];
export const kennzahlText = (d, v) => (v === null || v === undefined ? '–' : d.pct ? pz(v) : z1(v, d.st ?? 1));

/** Liga-Vergleich: für jede Kennzahl Wert, Platz unter allen Teams (1 = bester Wert) und Liga-Schnitt. */
export function ligaVergleich(M, key, filter = {}) {
  const f = { zeitraum: filter.zeitraum || 'saison', ausreisser: filter.ausreisser !== false, wettbewerb: 'liga' };
  const teams = (M.tabellen.gesamt || []).map((z) => z.team);
  if (!teams.includes(key)) teams.push(key);
  const werte = new Map(teams.map((k) => [k, teamWerte(teamSpiele(M, k, f))]));
  const eigene = werte.get(key);
  return KENNZAHLEN.map((d) => {
    const liste = teams.map((k) => ({ k, v: werte.get(k)[d.k] })).filter((x) => x.v !== null && x.v !== undefined && werte.get(x.k).sp >= 3);
    liste.sort((a, b) => (d.hoch ? b.v - a.v : a.v - b.v));
    liste.forEach((x, i) => { x.rang = i > 0 && Math.abs(liste[i - 1].v - x.v) < 1e-9 ? liste[i - 1].rang : i + 1; });
    const ich = liste.find((x) => x.k === key);
    const n = liste.length;
    const rang = ich?.rang ?? null;
    const drittel = rang === null || n < 6 ? null : rang <= Math.ceil(n / 3) ? 'gut' : rang > n - Math.ceil(n / 3) ? 'schlecht' : 'mittel';
    return { ...d, wert: eigene[d.k], rang, anzahl: n, drittel, schnitt: schnitt(liste.map((x) => x.v)), bester: liste[0] || null, liste, werte: eigene };
  });
}

// ---------------------------------------------------------------- Stärken und Baustellen in Klartext
const PLATZ = (x) => `Platz ${x.rang} von ${x.anzahl}`;
const EIGEN = {
  tfpg: {
    gut: (x) => [`Torgefährlich: ${kennzahlText(x, x.wert)} Tore pro Spiel (${PLATZ(x)}).`, 'Offensive Abläufe beibehalten, Standards weiter pflegen.'],
    schlecht: (x) => [`Zu wenig eigene Tore: ${kennzahlText(x, x.wert)} pro Spiel (${PLATZ(x)}).`, 'Torabschluss, Laufwege im letzten Drittel und Standards als sichere Torquelle trainieren.'],
  },
  tgpg: {
    gut: (x) => [`Stabile Abwehr: nur ${kennzahlText(x, x.wert)} Gegentore pro Spiel (${PLATZ(x)}).`, 'Abwehrkette und Torhüter möglichst beibehalten.'],
    schlecht: (x) => [`Zu viele Gegentore: ${kennzahlText(x, x.wert)} pro Spiel (${PLATZ(x)}).`, 'Restverteidigung, Zweikampfverhalten und Abstände in der Kette trainieren.'],
  },
  heimPpg: {
    gut: (x) => [`Heimstark: ${kennzahlText(x, x.wert)} Punkte pro Heimspiel (${PLATZ(x)}).`, 'Daheim weiter mutig anlaufen – das trägt.'],
    schlecht: (x) => [`Daheim zu wenig Punkte: ${kennzahlText(x, x.wert)} pro Heimspiel (${PLATZ(x)}).`, 'Heimspiele: früher draufgehen, den Heimvorteil mit Pressing nutzen.'],
  },
  auswPpg: {
    gut: (x) => [`Auswärtsstark: ${kennzahlText(x, x.wert)} Punkte pro Auswärtsspiel (${PLATZ(x)}).`, 'Den Auswärts-Plan beibehalten.'],
    schlecht: (x) => [`Auswärts kaum Punkte: ${kennzahlText(x, x.wert)} pro Spiel (${PLATZ(x)}).`, 'Auswärts-Matchplan: kompakter stehen, Umschalten nach Ballgewinn und Standards als Torquelle üben.'],
  },
  hz1Ppg: {
    gut: (x) => [`Starke erste Halbzeiten: In der Halbzeit-Tabelle wärt ihr auf ${PLATZ(x)}.`, 'Der Start passt – die Spannung über die Pause tragen.'],
    schlecht: (x) => [`Schwache erste Halbzeiten: In der Halbzeit-Tabelle wärt ihr nur auf ${PLATZ(x)}.`, 'Start ins Spiel schärfen: intensiveres Aufwärmen, klare Aufgaben für die ersten 20 Minuten.'],
  },
  hz2Ppg: {
    gut: (x) => [`Stark nach der Pause: Zählt nur die 2. Halbzeit, wärt ihr auf ${PLATZ(x)}.`, 'Kraft und Wechsel passen – so weitermachen.'],
    schlecht: (x) => [`Nach der Pause geht es bergab: Zählt nur die 2. Halbzeit, wärt ihr auf ${PLATZ(x)}.`, 'Kraft für die 2. Hälfte: Ausdauer im Training, Wechsel früher und gezielter einplanen.'],
  },
  schlussGegen: {
    gut: (x) => [`Hinten raus stabil: nur ${kennzahlText(x, x.wert)} Gegentore pro Spiel ab Minute 76 (${PLATZ(x)}).`, 'Fitness passt – die Schlussphase ist eure Zeit.'],
    schlecht: (x) => [`Viele späte Gegentore: ${kennzahlText(x, x.wert)} pro Spiel ab Minute 76 (${PLATZ(x)}).`, 'Konzentration und Fitness für die letzten 15 Minuten: Spielformen unter Ermüdung, frische Spieler ab der 60. Minute.'],
  },
  zuNull: {
    gut: (x) => [`Oft zu Null: ${kennzahlText(x, x.wert)} der Spiele ohne Gegentor (${PLATZ(x)}).`, 'Die Defensive trägt – Grundordnung beibehalten.'],
    schlecht: (x) => [`Fast nie zu Null: nur ${kennzahlText(x, x.wert)} der Spiele ohne Gegentor (${PLATZ(x)}).`, 'Zu-Null als Ziel setzen: Abstände und Absicherung bei eigenem Ballbesitz trainieren.'],
  },
  nachRueckstand: {
    gut: (x) => [`Die Moral stimmt: Nach Rückstand holt ihr noch ${kennzahlText(x, x.wert)} Punkte pro Spiel (${PLATZ(x)}).`, 'Die Mannschaft glaubt an sich – Wechsel zur Pause sind ein bewährtes Mittel.'],
    schlecht: (x) => [`Nach einem Rückstand kommt wenig: ${kennzahlText(x, x.wert)} Punkte pro Spiel (${PLATZ(x)}).`, 'Plan B einüben: offensivere Wechsel oder eine Systemumstellung für den Rückstand.'],
  },
  fuehrungGehalten: {
    gut: (x) => [`Führungen werden gehalten: ${kennzahlText(x, x.wert)} der Spiele mit Führung gewonnen (${PLATZ(x)}).`, 'Führung verwalten klappt – so weitermachen.'],
    schlecht: (x) => [`Führungen gehen verloren: nur ${kennzahlText(x, x.wert)} der Spiele mit Führung gewonnen (${PLATZ(x)}).`, 'Führung verwalten üben: Spielform „1:0 – noch 15 Minuten“, Ballbesitz und Absicherung nach dem eigenen Tor.'],
  },
  form5: {
    gut: (x) => [`Gute Form: ${kennzahlText(x, x.wert)} Punkte pro Spiel in den letzten 5 (${PLATZ(x)}).`, 'Selbstvertrauen nutzen, die Stammformation beibehalten.'],
    schlecht: (x) => [`Formtief: ${kennzahlText(x, x.wert)} Punkte pro Spiel in den letzten 5 (${PLATZ(x)}).`, 'Einfache Abläufe stärken, Erfolgserlebnisse im Training schaffen.'],
  },
};
const GEGNER = {
  tfpg: {
    gut: (x, n) => [`Torgefährlich: ${kennzahlText(x, x.wert)} Tore pro Spiel (${PLATZ(x)}).`, 'Kompakt stehen, Räume vor dem Strafraum schließen, Konter absichern.'],
    schlecht: (x, n) => [`Harmlos vorne: nur ${kennzahlText(x, x.wert)} Tore pro Spiel (${PLATZ(x)}).`, 'Mutig höher verteidigen – Ballgewinne in der gegnerischen Hälfte suchen.'],
  },
  tgpg: {
    gut: (x) => [`Sichere Abwehr: nur ${kennzahlText(x, x.wert)} Gegentore pro Spiel (${PLATZ(x)}).`, 'Geduld im Aufbau, Standards als Torquelle nutzen.'],
    schlecht: (x) => [`Anfällige Abwehr: ${kennzahlText(x, x.wert)} Gegentore pro Spiel (${PLATZ(x)}).`, 'Viele Abschlüsse suchen, mit Tempo in die Tiefe spielen.'],
  },
  heimPpg: {
    gut: (x) => [`Daheim stark: ${kennzahlText(x, x.wert)} Punkte pro Heimspiel (${PLATZ(x)}).`, 'Die ersten 20 Minuten überstehen, dann über Konter kommen.'],
    schlecht: (x) => [`Daheim schwach: ${kennzahlText(x, x.wert)} Punkte pro Heimspiel (${PLATZ(x)}).`, 'Echte Chance auf Punkte – mutig auftreten.'],
  },
  auswPpg: {
    gut: (x) => [`Auswärts stark: ${kennzahlText(x, x.wert)} Punkte pro Auswärtsspiel (${PLATZ(x)}).`, 'Geduldig bleiben, kompakt stehen, Konter absichern.'],
    schlecht: (x) => [`Auswärts schwach: ${kennzahlText(x, x.wert)} Punkte pro Auswärtsspiel (${PLATZ(x)}).`, 'Heimvorteil nutzen: von Beginn an Druck machen.'],
  },
  hz1Ppg: {
    gut: (x) => [`Stark in der 1. Halbzeit (Halbzeit-Tabelle ${PLATZ(x)}).`, 'Konzentriert starten – die erste Hälfte nicht verschlafen.'],
    schlecht: (x) => [`Schwach in der 1. Halbzeit (Halbzeit-Tabelle ${PLATZ(x)}).`, 'Früh draufgehen – der Gegner braucht Zeit, um ins Spiel zu finden.'],
  },
  hz2Ppg: {
    gut: (x) => [`Stark nach der Pause (nur 2. Halbzeit gezählt: ${PLATZ(x)}).`, 'Kräfte einteilen, Wechsel für die 2. Hälfte bereithalten.'],
    schlecht: (x) => [`Lässt nach der Pause nach (nur 2. Halbzeit gezählt: ${PLATZ(x)}).`, 'Hinten raus Druck machen: offensive Wechsel für die zweite Hälfte bereithalten.'],
  },
  schlussGegen: {
    gut: (x) => [`Kassiert selten spät: ${kennzahlText(x, x.wert)} Gegentore pro Spiel ab Minute 76 (${PLATZ(x)}).`, 'Nicht auf eine späte Wende verlassen – früh treffen.'],
    schlecht: (x) => [`Kassiert viele späte Tore: ${kennzahlText(x, x.wert)} pro Spiel ab Minute 76 (${PLATZ(x)}).`, 'Tempo bis zum Schluss hochhalten, Joker für die Schlussphase bereithalten.'],
  },
  zuNull: {
    gut: (x) => [`Spielt oft zu Null: ${kennzahlText(x, x.wert)} der Spiele ohne Gegentor (${PLATZ(x)}).`, 'Geduld – ein Tor kann reichen.'],
  },
  nachRueckstand: {
    gut: (x) => [`Gibt nicht auf: nach Rückstand noch ${kennzahlText(x, x.wert)} Punkte pro Spiel (${PLATZ(x)}).`, 'Eine Führung gegen dieses Team ist nicht sicher – konsequent bleiben.'],
    schlecht: (x) => [`Bricht nach Rückstand ein: ${kennzahlText(x, x.wert)} Punkte pro Spiel (${PLATZ(x)}).`, 'Früh in Führung gehen – das erste Tor ist gegen dieses Team besonders wichtig.'],
  },
  fuehrungGehalten: {
    gut: (x) => [`Bringt Führungen sicher heim: ${kennzahlText(x, x.wert)} gewonnen (${PLATZ(x)}).`, 'Ein Rückstand wiegt schwer – konzentriert starten.'],
    schlecht: (x) => [`Verspielt oft Führungen: nur ${kennzahlText(x, x.wert)} gewonnen (${PLATZ(x)}).`, 'Auch nach einem Rückstand dranbleiben.'],
  },
  form5: {
    gut: (x) => [`In Form: ${kennzahlText(x, x.wert)} Punkte pro Spiel in den letzten 5 (${PLATZ(x)}).`, 'Selbstbewusster Gegner – die ersten Zweikämpfe gewinnen.'],
    schlecht: (x) => [`Formtief: ${kennzahlText(x, x.wert)} Punkte pro Spiel in den letzten 5 (${PLATZ(x)}).`, 'Früh Druck machen – der Gegner ist verunsichert.'],
  },
};

/**
 * Stärken (oberes Drittel der Liga) und Schwächen (unteres Drittel) als Sätze mit Vorschlag.
 * eigen: Texte aus unserer Sicht · nurOrt: 'heim'|'auswaerts' – beim Gegner nur den Spielort des Duells zeigen.
 */
export function staerkenSchwaechen(vergleich, { eigen = true, nurOrt = null, max = 4 } = {}) {
  const texte = eigen ? EIGEN : GEGNER;
  const passt = (x) => texte[x.k] && x.rang !== null && x.anzahl >= 6
    && !(nurOrt === 'heim' && x.k === 'auswPpg') && !(nurOrt === 'auswaerts' && x.k === 'heimPpg')
    && !(x.k === 'nachRueckstand' && (x.werte.rueckstandSp || 0) < 3) && !(x.k === 'fuehrungGehalten' && (x.werte.fuehrungSp || 0) < 3);
  const bau = (x, art) => { const f = texte[x.k][art]; if (!f) return null; const [text, tun] = f(x); return { k: x.k, rang: x.rang, anzahl: x.anzahl, text, tun }; };
  const gut = vergleich.filter((x) => passt(x) && x.drittel === 'gut').sort((a, b) => a.rang - b.rang).map((x) => bau(x, 'gut')).filter(Boolean);
  const schlecht = vergleich.filter((x) => passt(x) && x.drittel === 'schlecht').sort((a, b) => b.rang / b.anzahl - a.rang / a.anzahl).map((x) => bau(x, 'schlecht')).filter(Boolean);
  // Nichts im oberen Drittel: die relativ besten Werte (obere Hälfte) zeigen, damit die Spalte nicht leer bleibt
  let gutEhestens = false;
  if (!gut.length) {
    const kand = vergleich.filter((x) => passt(x) && x.rang <= Math.ceil(x.anzahl / 2)).sort((a, b) => a.rang - b.rang).slice(0, 2).map((x) => bau(x, 'gut')).filter(Boolean);
    if (kand.length) { gut.push(...kand); gutEhestens = true; }
  }
  return { gut: gut.slice(0, max), schlecht: schlecht.slice(0, max), gutEhestens };
}

// ---------------------------------------------------------------- Punkte nach Gegnerstärke
export function gegnerStaerke(M, key, filter = {}) {
  const tab = M.tabellen.gesamt || [];
  const n = tab.length;
  if (n < 6) return null;
  const drittel = Math.ceil(n / 3);
  const rang = new Map(tab.map((z) => [z.team, z.rang]));
  const ts = teamSpiele(M, key, { ...filter, wettbewerb: 'liga' });
  const gruppen = [
    { k: 'oben', t: 'Gegen die Spitze', von: 1, bis: drittel },
    { k: 'mitte', t: 'Gegen das Mittelfeld', von: drittel + 1, bis: n - drittel },
    { k: 'unten', t: 'Gegen das Tabellenende', von: n - drittel + 1, bis: n },
  ].map((g) => {
    const spiele = ts.filter((t) => { const r = rang.get(t.gegner); return r >= g.von && r <= g.bis; });
    return { ...g, spiele, b: bilanz(spiele) };
  });
  return { gruppen, rang };
}

// ---------------------------------------------------------------- Was passiert nach einem Tor?
/** Reaktion binnen `fenster` Minuten in derselben Halbzeit: Gegentor nach eigenem Tor, Antwort nach Gegentor, Doppelschlag. */
export function reaktionen(ts, fenster = 10) {
  const r = { tore: 0, gegentorBald: [], gegentore: 0, antwortBald: [], nochEinsBald: [], spiele: ts.length };
  const zeit = (e) => e.basis + (e.nachspiel || 0);
  const halbzeit = (e) => (e.basis <= 45 ? 1 : 2);
  for (const t of ts) {
    const tore = t.tore.filter((e) => e.basis !== null && e.basis !== undefined);
    const zweite = new Set(); // Doppelschläge nicht überlappend zählen (3 Gegentore in 10 Minuten = 1 Doppelschlag)
    tore.forEach((e, i) => {
      const danach = tore.slice(i + 1).filter((x) => halbzeit(x) === halbzeit(e) && zeit(x) - zeit(e) <= fenster && zeit(x) >= zeit(e));
      if (e.fuer) {
        r.tore++;
        const g = danach.find((x) => !x.fuer);
        if (g) r.gegentorBald.push({ t, tor: e, gegentor: g });
      } else {
        r.gegentore++;
        const a = danach.find((x) => x.fuer);
        const n2 = danach.find((x) => !x.fuer);
        if (a && (!n2 || zeit(a) <= zeit(n2))) r.antwortBald.push({ t, gegentor: e, antwort: a });
        if (n2 && (!a || zeit(n2) < zeit(a)) && !zweite.has(e)) { r.nochEinsBald.push({ t, gegentor: e, zweites: n2 }); zweite.add(n2); }
      }
    });
  }
  return r;
}

// ---------------------------------------------------------------- Serien
export function serien(ts) {
  const rev = [...ts].reverse();
  const lauf = (pred) => { let n = 0; for (const t of rev) { if (pred(t)) n++; else break; } return n; };
  const laengste = (pred) => { let best = 0, akt = 0; for (const t of ts) { if (pred(t)) { akt++; best = Math.max(best, akt); } else akt = 0; } return best; };
  return {
    siege: lauf((t) => t.erg === 'S'), ungeschlagen: lauf((t) => t.erg !== 'N'),
    ohneSieg: lauf((t) => t.erg !== 'S'), niederlagen: lauf((t) => t.erg === 'N'),
    mitTor: lauf((t) => t.tf > 0), ohneTor: lauf((t) => t.tf === 0),
    mitGegentor: lauf((t) => t.tg > 0), zuNull: lauf((t) => t.tg === 0),
    laengsteUngeschlagen: laengste((t) => t.erg !== 'N'), laengsteOhneSieg: laengste((t) => t.erg !== 'S'),
    laengsteSiege: laengste((t) => t.erg === 'S'),
  };
}

// ---------------------------------------------------------------- Spieler-Einfluss (aus Spielberichten)
/**
 * Für jeden Spieler: Punkte pro Spiel mit ihm in der Startelf und ohne ihn, dazu Tore und Gegentore,
 * während er auf dem Platz stand. Nur Spiele mit vollständiger Startelf aus dem Spielbericht.
 */
export function spielerEinfluss(ts) {
  const mit = ts.filter((t) => (t.details?.aufstellung?.[t.seite]?.start?.length || 0) >= 9);
  const sp = new Map();
  const zeit = (e) => Math.min(e.basis, 90);
  for (const t of mit) {
    const e = einsaetze(t.details, t.seite);
    const tore = t.tore.filter((g) => g.basis !== null && g.basis !== undefined);
    for (const p of e.values()) {
      const k = norm(p.name);
      const r = sp.get(k) || { key: k, name: p.name, nr: p.nr || null, start: 0, pktMit: 0, einsaetze: 0, minuten: 0, plus: 0, minus: 0, startIds: new Set() };
      if (p.nr) r.nr = p.nr;
      if (p.start) { r.start++; r.pktMit += t.pkt; r.startIds.add(t.id); }
      const gespielt = p.start || (p.ein !== null && p.ein !== undefined);
      if (gespielt) {
        r.einsaetze++;
        const von = p.start ? 0 : (p.von ?? p.ein ?? 90), bis = p.bis ?? 90;
        r.minuten += Math.max(0, bis - von);
        for (const g of tore) {
          const m = zeit(g);
          const drin = p.start ? m <= bis : m > von && m <= bis;
          if (drin) { if (g.fuer) r.plus++; else r.minus++; }
        }
      }
      sp.set(k, r);
    }
  }
  const gesamtPkt = mit.reduce((s, t) => s + t.pkt, 0);
  const zeilen = [...sp.values()].map((r) => {
    const ohne = mit.length - r.start;
    const pktOhne = gesamtPkt - r.pktMit;
    return {
      ...r, ohne,
      ppgMit: r.start ? r.pktMit / r.start : null,
      ppgOhne: ohne ? pktOhne / ohne : null,
      diff: r.start && ohne ? r.pktMit / r.start - pktOhne / ohne : null,
      saldo: r.plus - r.minus,
      saldo90: r.minuten >= 90 ? ((r.plus - r.minus) / r.minuten) * 90 : null,
    };
  });
  return { spiele: mit.length, ppg: mit.length ? gesamtPkt / mit.length : null, zeilen };
}

// ---------------------------------------------------------------- Gemeinsame Gegner
/** Ergebnisse von Team a und Team b gegen dieselben Gegner (ohne die Duelle a gegen b). */
export function gemeinsameGegner(M, a, b) {
  const tsA = teamSpiele(M, a, { wettbewerb: 'liga' }), tsB = teamSpiele(M, b, { wettbewerb: 'liga' });
  const gruppe = (ts, ohne) => { const m = new Map(); for (const t of ts) { if (t.gegner === ohne) continue; if (!m.has(t.gegner)) m.set(t.gegner, []); m.get(t.gegner).push(t); } return m; };
  const gA = gruppe(tsA, b), gB = gruppe(tsB, a);
  const rang = new Map((M.tabellen.gesamt || []).map((z) => [z.team, z.rang]));
  const zeilen = [...gA.keys()].filter((k) => gB.has(k)).map((k) => ({
    gegner: k, kurz: M.teams[k]?.kurz || k, rang: rang.get(k) ?? 99,
    a: gA.get(k), b: gB.get(k), bA: bilanz(gA.get(k)), bB: bilanz(gB.get(k)),
  })).sort((x, y) => x.rang - y.rang);
  const alleA = zeilen.flatMap((z) => z.a), alleB = zeilen.flatMap((z) => z.b);
  return { zeilen, bA: bilanz(alleA), bB: bilanz(alleB) };
}
