// Seite 2: Eigene Mannschaft – wann, wie und wo holt (oder verliert) das Team seine Punkte?
// Reiter: Auf einen Blick · Ergebnisse · Tore · Spielverlauf · Spieler & Wechsel · Liveticker.
import { h, karte, bedeutung, fuerTraining, zahl, prozent, esc, datum, tooltipAn, leer, icon, reiterLeiste, waehleReiter, anfuegen, ergebnisPunkt, sortierTabelle, hilfe } from './ui.js';
import {
  teamSpiele, bilanz, abschnitte, verlauf, fuehrungRueckstand, knappeSpiele, zuNull, wechselAnalyse,
  entstehungAuswertung, ligaAbschnitte, spielZusatz, topTorschuetzenTeam, datenbasis, ENTSTEHUNG, ABS_TXT, ABS_TRAINING,
} from './analyse.js';
import { ligaVergleich, staerkenSchwaechen, gegnerStaerke, reaktionen, serien, spielerEinfluss, kennzahlText } from './auswertung.js';
import { rangStreifen, staerkenBlock, serienBlock } from './auswertung-ui.js';
import { tickerAuswertung, tickerLesen, ART_TEXT } from './ticker.js';
import { abschnittChart, zeitleisteSvg, vergleichsBalken, segmentBalken, minutenHistogramm, spielTip, rangliste } from './charts.js';
import { filterleiste, filterText } from './filter.js';

const summe = (a) => a.reduce((x, y) => x + y, 0);
const argmax = (a) => a.indexOf(Math.max(...a));
const ppg = (pkt, sp) => (sp ? pkt / sp : 0);
const mal = (n) => `${n}×`;

export function kennzahl(label, wert, zusatz, { klasse = '', klein } = {}) {
  return h('div', { class: `kennzahl ${klasse}` }, h('div', { class: 'label' }, label),
    h('div', { class: 'wert' }, wert, klein ? h('small', null, klein) : null), zusatz ? h('div', { class: 'zusatz' }, zusatz) : null);
}
export function ergChip(t, text) {
  const c = h('span', { class: `erg-chip ${t.erg}` }, text ?? `${t.tf}:${t.tg}`);
  tooltipAn(c, () => spielTip(t));
  return c;
}
export function torListe(t) {
  return t.tore.map((e) => `${e.fuer ? '⚽' : '○'} ${esc(e.min || '?')}' ${esc(e.spieler || '')}${e.elfmeter ? ' (Elfmeter)' : ''}${e.eigentor ? ' (Eigentor)' : ''}`).join('<br>');
}
/** Höchstens `max` Chips, der Rest als „+ N weitere“. */
const kurzListe = (liste, chip, max = 8) => [...[...liste].reverse().slice(0, max).map((x) => [chip(x), ' ']), liste.length > max ? h('span', { class: 'gedaempft' }, `+ ${liste.length - max} weitere`) : null];
const chipListe = (liste, text) => liste.map((t) => [ergChip(t, text ? text(t) : `${t.heim ? 'H' : 'A'} ${t.gegnerKurz} ${t.tf}:${t.tg}`), ' ']);

const REITER = [
  { id: 'blick', text: 'Auf einen Blick' },
  { id: 'ergebnisse', text: 'Ergebnisse' },
  { id: 'tore', text: 'Tore' },
  { id: 'verlauf', text: 'Spielverlauf' },
  { id: 'spieler', text: 'Spieler & Wechsel' },
  { id: 'ticker', text: 'Liveticker' },
];

export default function seite(ctx, [param]) {
  const M = ctx.M, ich = M.ich, f = ctx.filter;
  const reiter = waehleReiter('team', REITER, param);
  const name = M.meta.anzeigeName || M.teams[ich]?.kurz || 'Wir';
  const hatCup = M.spiele.some((s) => (s.heim === ich || s.gast === ich) && s.art !== 'Liga' && s.beendet);
  const ts = teamSpiele(M, ich, f);
  const wrap = h('div');
  wrap.appendChild(h('div', { class: 'seitenkopf' }, h('h1', null, 'Eigene Mannschaft'),
    h('p', { class: 'untertitel' }, `${name} · ${ts.length} ${ts.length === 1 ? 'Spiel' : 'Spiele'} · ${filterText(f)}`)));
  wrap.appendChild(reiterLeiste('team', REITER, reiter));
  wrap.appendChild(filterleiste(ctx, { hatCup }));
  if (!ts.length) { wrap.appendChild(leer('Keine Spiele für diese Auswahl', 'Wähle oben einen anderen Zeitraum oder Wettbewerb.')); return wrap; }

  const raster = h('div', { class: 'raster', style: { marginTop: '16px' } });
  const A = { ctx, M, ich, f, ts, name, raster };
  if (reiter === 'blick') blick(A, wrap);
  else if (reiter === 'ergebnisse') ergebnisse(A, wrap);
  else if (reiter === 'tore') tore(A);
  else if (reiter === 'verlauf') spielverlauf(A);
  else if (reiter === 'spieler') spieler(A);
  else liveticker(A);
  wrap.appendChild(raster);
  return wrap;
}

// ================================================================ Auf einen Blick
function blick({ M, ich, f, ts, raster }, wrap) {
  const b = bilanz(ts);
  const lv = ligaVergleich(M, ich, f);
  const x = (k) => lv.find((y) => y.k === k);
  const platz = (k) => { const y = x(k); return y?.rang ? `Platz ${y.rang} von ${y.anzahl} in der Liga` : ''; };
  const l5 = ts.slice(-5);
  wrap.appendChild(h('div', { class: 'kennzahlen', style: { margin: '16px 0 0' } },
    kennzahl('Bilanz', `${b.s}-${b.u}-${b.n}`, 'Siege – Remis – Niederlagen'),
    kennzahl('Punkte pro Spiel', zahl(b.ppg, 2), platz('ppg')),
    kennzahl('Tore pro Spiel', zahl(b.tfpg, 1), platz('tfpg')),
    kennzahl('Gegentore pro Spiel', zahl(b.tgpg, 1), platz('tgpg')),
    kennzahl(`Form (letzte ${l5.length})`, `${summe(l5.map((t) => t.pkt))}`, h('span', { class: 'form' }, l5.map((t) => ergebnisPunkt(t, true))), { klein: 'Pkt.' })));

  // ---------- Stärken und Baustellen ----------
  const sb = staerkenSchwaechen(lv, { eigen: true, max: 4 });
  const gut = [...sb.gut], schlecht = [...sb.schlecht];
  const re = reaktionen(ts);
  if (re.tore >= 4 && re.gegentorBald.length >= 3 && re.gegentorBald.length / re.tore >= 0.25) {
    schlecht.push({ text: `Nach eigenen Toren kommt oft sofort die Antwort: ${re.gegentorBald.length}× ein Gegentor innerhalb von 10 Minuten (bei ${re.tore} eigenen Toren).`, tun: 'Nach dem eigenen Tor 5 Minuten kompakt und konzentriert bleiben – klare Ansage, Ballbesitz statt Hurra-Fußball.' });
  }
  const kn = knappeSpiele(ts);
  if (b.n >= 3 && kn.niederlagen1 >= 3) schlecht.push({ text: `${kn.niederlagen1} von ${b.n} Niederlagen mit nur einem Tor Unterschied.`, tun: 'Ihr seid oft nah dran: Standards (für und gegen) und die letzten Minuten entscheiden – genau dort Trainingszeit investieren.' });
  const gs = gegnerStaerke(M, ich, f);
  if (gs) {
    const unten = gs.gruppen[2], oben = gs.gruppen[0];
    const imKeller = (gs.rang.get(ich) ?? 0) >= unten.von;
    if (unten.b.sp >= 3 && unten.b.ppg < 1.2 && imKeller) {
      schlecht.push({ text: `Gegen die Teams im Tabellenkeller nur ${unten.b.pkt} Punkte aus ${unten.b.sp} Spielen – das sind die direkten Konkurrenten.`, tun: 'Gegen direkte Konkurrenten entscheidet sich der Klassenerhalt: beste Elf, klarer Plan, Standards vorbereiten.' });
    } else if (unten.b.sp >= 3 && unten.b.ppg < 1.2) {
      schlecht.push({ text: `Gegen das Tabellenende nur ${unten.b.pkt} Punkte aus ${unten.b.sp} Spielen.`, tun: 'Pflichtpunkte holen: gegen tief stehende Teams das Angriffsspiel gegen eine kompakte Abwehr üben.' });
    }
    if (oben.b.sp >= 3 && oben.b.ppg >= 1.2) gut.push({ text: `Gegen die Spitze stark: ${oben.b.pkt} Punkte aus ${oben.b.sp} Spielen.`, tun: 'Gegen starke Gegner funktioniert der Plan – Mut mitnehmen.' });
  }
  // Nichts im oberen Drittel und nicht in der oberen Hälfte: ehrlich sagen und die relativ besten Punkte zeigen
  let hinweisGut = sb.gutEhestens ? 'Nichts im oberen Drittel der Liga – am besten sind noch diese Werte:' : null;
  if (!gut.length) {
    const kandidaten = lv.filter((y) => y.rang !== null && y.k !== 'ppg').sort((p, q) => p.rang / p.anzahl - q.rang / q.anzahl);
    const bester = kandidaten[0];
    const form = x('form5'), saison = x('ppg');
    if (form?.wert !== null && saison?.wert !== null && form && saison && form.wert >= saison.wert + 0.25) gut.push({ text: `Aufwärtstrend: ${zahl(form.wert, 2)} Punkte pro Spiel in den letzten 5 Spielen, im Saisonschnitt ${zahl(saison.wert, 2)}.`, tun: 'Es geht bergauf – Startelf und Abläufe möglichst beibehalten.' });
    if (bester) gut.push({ text: `Bester Liga-Wert: ${bester.t} – ${kennzahlText(bester, bester.wert)} (Platz ${bester.rang} von ${bester.anzahl}).`, tun: null });
    if (kn.sp >= 3 && kn.sp / ts.length >= 0.4) gut.push({ text: `${kn.sp} von ${ts.length} Spielen waren knapp (höchstens ein Tor Unterschied) – der Abstand zu den Gegnern ist oft klein.`, tun: 'Kleinigkeiten entscheiden: Standards und Konzentration in der Schlussphase.' });
    if (gut.length) hinweisGut = 'Noch nichts im oberen Drittel der Liga. Lichtblicke:';
  }
  raster.appendChild(karte({ titel: 'Stärken und Baustellen', unter: `Verglichen mit allen ${lv[0]?.anzahl || ''} Teams der Liga · ${filterText(f).replace(' · nur Liga', '')}`, klasse: 's8' },
    staerkenBlock({
      gut: gut.slice(0, 5), schlecht: schlecht.slice(0, 5),
      titelGut: 'Das läuft gut', titelSchlecht: 'Hier gehen Punkte verloren',
      leerGut: 'Noch nichts, was im oberen Drittel der Liga liegt.', leerSchlecht: 'Nichts im unteren Drittel der Liga – stark!',
      hinweisGut,
    }),
    bedeutung('Jeder Punkt beruht auf dem Liga-Vergleich unten: <strong>gut</strong> = oberes Drittel der Liga, <strong>Baustelle</strong> = unteres Drittel. Der Pfeil → ist ein Vorschlag fürs Training.')));

  // ---------- Serien ----------
  const alleLiga = teamSpiele(M, ich, { wettbewerb: 'liga' });
  const se = serien(alleLiga);
  raster.appendChild(karte({ titel: 'Serien', unter: 'Aktuell, alle Ligaspiele', klasse: 's4' },
    serienBlock(se),
    h('div', { class: 'form', style: { gap: '6px', marginTop: '10px', flexWrap: 'wrap' } }, alleLiga.slice(-10).map((t) => ergebnisPunkt(t, true))),
    h('p', { class: 'klein gedaempft', style: { margin: '4px 0 0' } }, 'Letzte 10 Ligaspiele, älteste links'),
    fuerTraining(esc(se.ohneSieg >= 3 ? 'Erfolgserlebnisse schaffen: Spielformen mit vielen Toren im Training, kleine Ziele fürs nächste Spiel (z. B. zu Null bis zur Pause).'
      : se.siege >= 2 || se.ungeschlagen >= 3 ? 'Es läuft – möglichst wenig an der Startelf ändern, Rhythmus halten.' : 'Keine lange Serie – jedes Spiel einzeln angehen.'))));

  // ---------- Liga-Vergleich ----------
  const unvollst = (M.tabellen.gesamt || []).filter((z) => !datenbasis(M, z.team).vollstaendig).length;
  raster.appendChild(karte({ titel: 'Wo stehen wir in der Liga?', unter: 'Platz unter allen Teams für jede Kennzahl · Platz 1 = bester Wert · antippen für Liga-Schnitt und Bestwert', klasse: 's12' },
    rangStreifen(M, lv, { name: M.teams[ich]?.kurz || 'Wir' }),
    h('div', { class: 'legende', style: { marginTop: '10px' } },
      h('span', null, h('i', { style: { background: 'var(--sieg)', borderRadius: '50%' } }), 'oberes Drittel'),
      h('span', null, h('i', { style: { background: 'var(--remis)', borderRadius: '50%' } }), 'Mittelfeld'),
      h('span', null, h('i', { style: { background: 'var(--niederlage)', borderRadius: '50%' } }), 'unteres Drittel')),
    bedeutung(`Bei „Gegentore“ ist Platz 1 das Team mit den <strong>wenigsten</strong>. „1. Halbzeit“ heißt: Wie viele Punkte hätte jedes Team, wenn jedes Spiel zur Pause zu Ende wäre (Halbzeit-Tabelle).${unvollst ? ` Bei ${unvollst} Vereinen kennt das Dashboard nicht alle Spiele – ihre Werte beruhen auf weniger Spielen.` : ''}`)));
}

// ================================================================ Ergebnisse
function ergebnisse({ M, ich, f, ts, raster }, wrap) {
  const b = bilanz(ts), zn = zuNull(ts);
  wrap.appendChild(h('div', { class: 'kennzahlen', style: { margin: '16px 0 0' } },
    kennzahl('Bilanz', `${b.s}-${b.u}-${b.n}`, 'Siege – Remis – Niederlagen'),
    kennzahl('Punkte pro Spiel', zahl(b.ppg, 2), `${b.pkt} Punkte aus ${b.sp} Spielen`),
    kennzahl('Tore pro Spiel', zahl(b.tfpg, 1), `${b.tf} Tore gesamt`),
    kennzahl('Gegentore pro Spiel', zahl(b.tgpg, 1), `${b.tg} Gegentore gesamt`),
    kennzahl('Zu Null', zn.zuNull.length, `Spiele ohne Gegentor · ${zn.ohneTor.length}× selbst ohne Tor`)));

  // ---------- Gegen wen holt ihr Punkte? ----------
  const gs = gegnerStaerke(M, ich, f);
  if (gs) {
    const mit = gs.gruppen.filter((g) => g.b.sp);
    const beste = [...mit].sort((x, y) => y.b.ppg - x.b.ppg)[0], schlechteste = [...mit].sort((x, y) => x.b.ppg - y.b.ppg)[0];
    const max = Math.max(1, ...mit.map((g) => g.b.ppg));
    const ichRang = (M.tabellen.gesamt || []).find((z) => z.team === ich)?.rang;
    const eigeneGruppe = gs.gruppen.find((g) => ichRang >= g.von && ichRang <= g.bis);
    let tun = 'Kein auffälliger Unterschied je nach Gegner.';
    if (eigeneGruppe && eigeneGruppe.b.sp >= 3 && eigeneGruppe.b.ppg < b.ppg - 0.2) tun = `Gegen Teams in eurer Tabellenregion (Platz ${eigeneGruppe.von}–${eigeneGruppe.bis}) holt ihr weniger als sonst. Diese Spiele zählen doppelt – sie gezielt vorbereiten (Gegneranalyse, Standards).`;
    else if (gs.gruppen[2].b.sp >= 3 && gs.gruppen[2].b.ppg < 1) tun = 'Gegen das Tabellenende fehlen Punkte: Angriffsspiel gegen eine tief stehende, kompakte Abwehr trainieren (Flügel, Hinterlaufen, Abschluss aus der zweiten Reihe).';
    else if (gs.gruppen[0].b.sp >= 3 && gs.gruppen[0].b.ppg < 0.5) tun = 'Gegen die Spitze gibt es wenig zu holen – realistische Ziele setzen (kompakt, Konter, Standards) und die Kraft für die Spiele gegen direkte Konkurrenten bündeln.';
    raster.appendChild(karte({ titel: 'Gegen wen holt ihr Punkte?', unter: 'Nach aktuellem Tabellenplatz des Gegners', klasse: 's6' },
      h('div', { class: 'gs-liste' }, gs.gruppen.map((g) => h('div', { class: 'gs-zeile' },
        h('div', { class: 'gs-kopf' }, h('b', null, g.t), h('span', { class: 'klein gedaempft' }, ` · Platz ${g.von}–${g.bis}`)),
        h('div', { class: 'gs-werte' },
          h('span', { class: 'gs-balken' }, h('b', { style: { width: `${g.b.sp ? Math.max(3, (g.b.ppg / max) * 100) : 0}%` } })),
          h('span', { class: 'gs-zahl' }, g.b.sp ? `${zahl(g.b.ppg, 2)} P./Sp.` : '–'),
          h('span', { class: 'klein gedaempft gs-bilanz' }, g.b.sp ? `${g.b.sp} Sp. · ${g.b.s}-${g.b.u}-${g.b.n} · ${g.b.tf}:${g.b.tg}` : 'noch kein Spiel')),
        g.spiele.length ? h('div', { class: 'gs-chips' }, chipListe(g.spiele)) : null))),
      beste && schlechteste && beste !== schlechteste ? bedeutung(`Am meisten holt ihr <strong>${beste.t.replace(/^Gegen/, 'gegen')}</strong> (${zahl(beste.b.ppg, 2)} Punkte pro Spiel), am wenigsten ${schlechteste.t.replace(/^Gegen/, 'gegen')} (${zahl(schlechteste.b.ppg, 2)}).`) : null,
      fuerTraining(esc(tun))));
  }

  // ---------- Heim / Auswärts ----------
  const hb = bilanz(ts.filter((t) => t.heim)), ab = bilanz(ts.filter((t) => !t.heim));
  let haText = '', haTun = '';
  if (hb.sp && ab.sp) {
    const d = hb.ppg - ab.ppg;
    if (d >= 0.5) { haText = `Daheim holt ihr <strong>${zahl(hb.ppg, 2)}</strong> Punkte pro Spiel, auswärts nur <strong>${zahl(ab.ppg, 2)}</strong>.`; haTun = 'Auswärts-Matchplan schärfen: kompakter stehen, Umschalten nach Ballgewinn und Standards als Torquelle gezielt üben.'; }
    else if (d <= -0.5) { haText = `Auswärts holt ihr mit <strong>${zahl(ab.ppg, 2)}</strong> Punkten pro Spiel mehr als daheim (<strong>${zahl(hb.ppg, 2)}</strong>).`; haTun = 'Daheim fehlt die Durchschlagskraft gegen tief stehende Gegner: Angriffsspiel gegen eine kompakte Abwehr trainieren (Flügel, Hinterlaufen, Abschluss aus der zweiten Reihe).'; }
    else { haText = `Kaum Unterschied: daheim ${zahl(hb.ppg, 2)}, auswärts ${zahl(ab.ppg, 2)} Punkte pro Spiel.`; haTun = 'Kein eigener Plan je Spielort nötig – die Grundordnung trägt daheim wie auswärts.'; }
    if (ab.tgpg - hb.tgpg >= 0.8) haText += ` Auswärts kassiert ihr deutlich mehr (${zahl(ab.tgpg, 1)} statt ${zahl(hb.tgpg, 1)} pro Spiel).`;
  } else haText = 'Für den Vergleich braucht es Heim- und Auswärtsspiele in der Auswahl.';
  raster.appendChild(karte({ titel: 'Daheim und auswärts', klasse: 's6' },
    vergleichsBalken([
      { label: 'Punkte pro Spiel', a: hb.ppg, b: ab.ppg },
      { label: 'Tore pro Spiel', a: hb.tfpg, b: ab.tfpg, fmt: (v) => zahl(v, 1) },
      { label: 'Gegentore pro Spiel', a: hb.tgpg, b: ab.tgpg, fmt: (v) => zahl(v, 1) },
    ], ['Daheim', 'Auswärts'], ['var(--info)', 'var(--andere)']),
    h('div', { class: 'tabelle-wrap' }, h('table', { style: { marginTop: '12px' } }, h('tbody', null,
      [['Daheim', hb], ['Auswärts', ab]].map(([n, x]) => h('tr', null, h('td', null, n), h('td', { class: 'r' }, `${x.sp} Sp.`), h('td', { class: 'r' }, `${x.s}-${x.u}-${x.n}`), h('td', { class: 'r' }, `${x.tf}:${x.tg}`), h('td', { class: 'r' }, h('b', null, `${x.pkt} P.`))))))),
    bedeutung(haText), haTun ? fuerTraining(esc(haTun)) : null));

  // ---------- Knappe Spiele ----------
  const kn = knappeSpiele(ts);
  raster.appendChild(karte({ titel: 'Knappe Spiele', unter: 'Höchstens ein Tor Unterschied', klasse: 's6' },
    h('div', { class: 'kennzahlen' },
      kennzahl('Spiele', kn.sp, `${kn.s} S · ${kn.u} U · ${kn.n} N`),
      kennzahl('Punkte pro Spiel', zahl(kn.ppg, 2), `${kn.pkt} von ${kn.sp * 3} möglichen`)),
    kn.spiele.length ? h('p', { class: 'klein', style: { marginTop: '10px' } }, chipListe(kn.spiele)) : null,
    bedeutung(`${kn.siege1}× mit einem Tor gewonnen, <strong>${kn.niederlagen1}× mit einem Tor verloren</strong>. ${kn.sp ? `${prozent(kn.sp / ts.length)} eurer Spiele sind knapp.` : ''}`),
    fuerTraining(esc(kn.niederlagen1 >= 3 ? 'Ihr seid oft nah dran: Standards (für und gegen) und die letzten Minuten entscheiden – genau dort Trainingszeit investieren.' : kn.siege1 >= 3 ? 'Knappe Spiele gehen oft an euch – Mentalität und Schlussphase passen.' : 'Kein auffälliges Muster bei knappen Spielen.'))));

  // ---------- Zu Null / ohne Tor ----------
  raster.appendChild(karte({ titel: 'Zu Null und ohne Tor', klasse: 's6' },
    h('div', { class: 'kennzahlen' },
      kennzahl('Ohne Gegentor', zn.zuNull.length, prozent(zn.zuNull.length / ts.length)),
      kennzahl('Ohne eigenes Tor', zn.ohneTor.length, prozent(zn.ohneTor.length / ts.length))),
    zn.zuNull.length ? h('p', { class: 'klein', style: { marginTop: '10px' } }, 'Zu Null: ', chipListe(zn.zuNull)) : null,
    zn.ohneTor.length ? h('p', { class: 'klein' }, 'Ohne Tor: ', chipListe(zn.ohneTor)) : null,
    fuerTraining(esc(zn.ohneTor.length / ts.length >= 0.3 ? 'Zu oft ohne eigenes Tor: Torabschluss, Laufwege im letzten Drittel und Standards als sichere Torquelle trainieren.'
      : zn.zuNull.length / ts.length >= 0.3 ? 'Die Defensive steht – Abwehrkette und Torhüter beibehalten.' : 'Die Abwehr bekommt fast jedes Spiel ein Gegentor: Restverteidigung und Zweikampfverhalten im Training betonen.'))));

  // ---------- Alle Spiele ----------
  const rang = new Map((M.tabellen.gesamt || []).map((z) => [z.team, z.rang]));
  raster.appendChild(karte({ titel: 'Alle Spiele', unter: 'Neuestes oben · Zahl hinter dem Gegner = sein Tabellenplatz heute · antippen öffnet das Spiel zum Erfassen', klasse: 's12' },
    h('div', { class: 'tabelle-wrap' }, h('table', { class: 'spielliste' },
      h('thead', null, h('tr', null, h('th', null, 'Datum'), h('th', null, ''), h('th', null, 'Gegner'), h('th', { class: 'r' }, 'Pause'), h('th', { class: 'r' }, 'Ende'), h('th', null, 'Unsere Torschützen'))),
      h('tbody', null, [...ts].reverse().map((t) => {
        const eigene = t.tore.filter((e) => e.fuer).map((e) => `${e.spieler ? e.spieler.split(/\s+/).slice(-1)[0] : '?'} ${e.min || ''}'${e.elfmeter ? ' (E)' : ''}${e.eigentor ? ' (ET)' : ''}`);
        const tr = h('tr', { class: 'klickbar', tabindex: '0', onclick: () => { location.hash = `#/erfassen/${encodeURIComponent(t.id)}`; }, onkeydown: (e) => { if (e.key === 'Enter') location.hash = `#/erfassen/${encodeURIComponent(t.id)}`; } },
          h('td', null, datum(t.datum, { jahr: false })), h('td', null, t.heim ? 'H' : 'A'),
          h('td', { class: 'knapp' }, t.gegnerName, rang.get(t.gegner) ? h('small', { class: 'gedaempft' }, ` (${rang.get(t.gegner)}.)`) : null, t.art !== 'Liga' ? h('small', { class: 'gedaempft' }, ` · ${t.art}`) : null),
          h('td', { class: 'r gedaempft' }, t.htf !== null ? `${t.htf}:${t.htg}` : '–'),
          h('td', { class: 'r' }, h('span', { class: `erg-chip ${t.erg}` }, `${t.tf}:${t.tg}`)),
          h('td', { class: 'klein' }, eigene.join(', ') || '–'));
        tooltipAn(tr, () => `${spielTip(t)}<br>${torListe(t) || 'keine Tore'}`);
        return tr;
      }))))));
}

// ================================================================ Tore
function tore({ M, ich, f, ts, raster }) {
  const a = abschnitte(ts);
  const la = ligaAbschnitte(M, f);
  const vgl = la.proSpielTeam.map((x) => x * ts.length);
  const sF = summe(a.fuer), sG = summe(a.gegen);
  const iG = argmax(a.gegen), iF = argmax(a.fuer);
  const ende = sG ? (a.gegen[2] + a.gegen[5]) / sG : 0;
  const ueber = a.gegen.map((g, i) => g - vgl[i]);
  const iUeber = argmax(ueber);
  let absText = '';
  if (sG) absText += `Die meisten Gegentore fallen <strong>${ABS_TXT[iG]}</strong> (${a.gegen[iG]} von ${sG}). `;
  if (sF) absText += `Selbst trefft ihr am häufigsten ${ABS_TXT[iF]} (${a.fuer[iF]} von ${sF}). `;
  if (ueber[iUeber] >= 1.5) absText += `Im Vergleich zum Liga-Schnitt (grauer Strich) kassiert ihr ${ABS_TXT[iUeber]} rund ${zahl(ueber[iUeber], 0)} Tore mehr.`;
  const absTun = ende >= 0.5 && sG >= 6
    ? `${prozent(ende)} der Gegentore fallen am Ende einer Halbzeit – Konzentration und Kraft dort trainieren (Spielformen unter Belastung kurz vor Schluss), Wechsel früher einplanen.`
    : sG >= 4 ? ABS_TRAINING[iG] : 'Noch zu wenige Gegentore für ein klares Muster.';
  const ohneMin = a.ohneMinuteFuer + a.ohneMinuteGegen;
  raster.appendChild(karte({ titel: 'Wann fallen die Tore?', unter: 'Tore und Gegentore je 15-Minuten-Abschnitt', klasse: 's8' },
    abschnittChart({ fuer: a.fuer, gegen: a.gegen, vergleichFuer: vgl, vergleichGegen: vgl, vergleichText: `Liga-Schnitt (${ts.length} Spiele)` }),
    bedeutung(absText || 'Noch keine Tore in dieser Auswahl.'),
    ohneMin ? h('p', { class: 'klein' }, `${ohneMin} Tor(e) ohne Minutenangabe im Spielplan sind nicht enthalten.`) : null,
    fuerTraining(esc(absTun))));

  // ---------- 1. und 2. Halbzeit ----------
  const lv = ligaVergleich(M, ich, f);
  const hz1 = lv.find((x) => x.k === 'hz1Ppg'), hz2 = lv.find((x) => x.k === 'hz2Ppg');
  const w = hz1?.werte;
  if (w?.hzSpiele) {
    const [f1, g1] = w.hz1Tore, [f2, g2] = w.hz2Tore;
    let text = `Erste Halbzeit <strong>${f1}:${g1}</strong> Tore, zweite Halbzeit <strong>${f2}:${g2}</strong>.`;
    if (hz1?.rang && hz2?.rang) text += ` Wäre jedes Spiel zur Pause aus, wärt ihr auf Platz ${hz1.rang}; zählte nur die 2. Halbzeit, auf Platz ${hz2.rang}.`;
    const schlechter = (g2 - f2) - (g1 - f1);
    const tun = schlechter >= 4 ? 'Nach der Pause kippt es: Kabinenansprache mit klaren Aufgaben für Minute 46–60, Kraft und Wechsel für die zweite Hälfte planen.'
      : schlechter <= -4 ? 'Ihr kommt stark aus der Kabine – den Start ins Spiel genauso angehen (Aufwärmen, erste 15 Minuten klar besprechen).'
        : 'Beide Hälften ähnlich – kein eigener Schwerpunkt nötig.';
    raster.appendChild(karte({ titel: '1. und 2. Halbzeit', unter: `${w.hzSpiele} Spiele mit bekanntem Pausenstand`, klasse: 's4' },
      h('div', { class: 'kennzahlen' },
        kennzahl('1. Halbzeit', `${f1}:${g1}`, hz1?.rang ? `Halbzeit-Tabelle: Platz ${hz1.rang}` : ''),
        kennzahl('2. Halbzeit', `${f2}:${g2}`, hz2?.rang ? `nur 2. Hälfte: Platz ${hz2.rang}` : '')),
      bedeutung(text), fuerTraining(esc(tun))));
  }

  // ---------- Was passiert nach einem Tor? ----------
  const re = reaktionen(ts);
  if (re.tore + re.gegentore) {
    const q = (n, von) => (von ? ` (${prozent(n / von)})` : '');
    let tun = 'Kein auffälliges Muster nach Toren.';
    if (re.tore >= 4 && re.gegentorBald.length / re.tore >= 0.25) tun = 'Nach dem eigenen Tor ist die Mannschaft anfällig: die nächsten 5 Minuten kompakt bleiben, Ballbesitz statt Hurra – im Training das Umschalten „nach dem Torjubel“ üben.';
    else if (re.gegentore >= 5 && re.nochEinsBald.length / re.gegentore >= 0.25) tun = 'Nach einem Gegentor fällt oft gleich das nächste: Ruhe reinbringen (Kapitän, einfache Pässe, Spiel verlangsamen) – das Gegentor abhaken.';
    else if (re.gegentore >= 5 && re.antwortBald.length / re.gegentore >= 0.2) tun = 'Ihr antwortet oft schnell auf ein Gegentor – Moral und Reaktion stimmen.';
    raster.appendChild(karte({ titel: 'Was passiert nach einem Tor?', unter: 'Innerhalb von 10 Minuten, in derselben Halbzeit', klasse: 's6' },
      h('div', { class: 'kennzahlen' },
        kennzahl('Gegentor gleich nach eigenem Tor', mal(re.gegentorBald.length), `bei ${re.tore} eigenen Toren${q(re.gegentorBald.length, re.tore)}`),
        kennzahl('Schnelle Antwort nach Gegentor', mal(re.antwortBald.length), `bei ${re.gegentore} Gegentoren${q(re.antwortBald.length, re.gegentore)}`),
        kennzahl('Doppelschlag gegen uns', mal(re.nochEinsBald.length), 'zwei Gegentore binnen 10 Minuten')),
      re.gegentorBald.length ? h('p', { class: 'klein', style: { marginTop: '10px' } }, 'Gegentor kurz nach eigenem Tor: ', kurzListe(re.gegentorBald, (x) => ergChip(x.t, `${x.t.gegnerKurz} ${x.tor.min}'→${x.gegentor.min}'`))) : null,
      re.nochEinsBald.length ? h('p', { class: 'klein' }, 'Doppelschlag: ', kurzListe(re.nochEinsBald, (x) => ergChip(x.t, `${x.t.gegnerKurz} ${x.gegentor.min}'+${x.zweites.min}'`))) : null,
      fuerTraining(esc(tun))));
  }

  // ---------- Torentstehung & Standards ----------
  const ent = entstehungAuswertung(ts);
  const zus = ts.map((t) => spielZusatz(t.id)).filter(Boolean);
  const sumZ = (k) => zus.reduce((s, z) => s + (+z[k] || 0), 0);
  const eckenF = sumZ('eckenFuer'), eckenG = sumZ('eckenGegen'), fsF = sumZ('freistoesseFuer'), fsG = sumZ('freistoesseGegen');
  const mitStd = zus.filter((z) => (+z.eckenFuer || 0) + (+z.eckenGegen || 0) + (+z.freistoesseFuer || 0) + (+z.freistoesseGegen || 0) > 0).length;
  const entKarte = karte({ titel: 'Wie entstehen die Tore?', unter: 'Elfmeter automatisch, sonst aus „Spiel erfassen“ oder dem Liveticker', klasse: 's6', aktionen: [h('a', { class: 'knopf klein', href: '#/erfassen' }, icon('erfassen'), 'Erfassen')] });
  if (!ent.erfasstFuer && !ent.erfasstGegen) {
    anfuegen(entKarte, leer('Noch keine Torentstehung erfasst', 'Nach jedem Spiel unter „Spiel erfassen“ je Tor antippen, wie es entstanden ist (Ecke, Konter …). Dauert keine Minute – nach ein paar Spielen siehst du hier, ob Standards euer Problem oder eure Stärke sind. Steht im Liveticker „nach einer Ecke“ o. Ä., übernimmt das Dashboard das selbst.'));
  } else {
    const max = Math.max(1, ...ENTSTEHUNG.map((x) => Math.max(ent.fuer[x.k], ent.gegen[x.k])));
    const mb = (v, farbe) => h('div', { class: 'mb' }, h('i', { style: { width: `${(v / max) * 100}%`, background: farbe } }), h('span', null, v));
    const ausTicker = ent.tickerFuer + ent.tickerGegen;
    anfuegen(entKarte,
      h('div', { class: 'tabelle-wrap' }, h('table', null,
        h('thead', null, h('tr', null, h('th', null, 'Entstehung'), h('th', null, 'Tore'), h('th', null, 'Gegentore'))),
        h('tbody', null, ENTSTEHUNG.filter((x) => ent.fuer[x.k] || ent.gegen[x.k]).map((x) => h('tr', null,
          h('td', null, x.t, x.standard ? h('small', { class: 'gedaempft' }, ' · Standard') : null),
          h('td', { style: { width: '36%' } }, mb(ent.fuer[x.k], 'var(--tore)')),
          h('td', { style: { width: '36%' } }, mb(ent.gegen[x.k], 'var(--gegentore)'))))))),
      bedeutung(`Nach Standards: <strong>${ent.standardFuer} von ${ent.erfasstFuer}</strong> bekannten Toren und <strong>${ent.standardGegen} von ${ent.erfasstGegen}</strong> bekannten Gegentoren.${ent.offenFuer + ent.offenGegen ? ` Noch ohne Angabe: ${ent.offenFuer + ent.offenGegen} Tore.` : ''}${ausTicker ? ` ${ausTicker} davon laut Liveticker (unter „Spiel erfassen“ änderbar).` : ''}`),
      mitStd ? h('p', { class: 'klein' }, `Mitgezählt in ${mitStd} ${mitStd === 1 ? 'Spiel' : 'Spielen'}: Ecken ${eckenF}:${eckenG}, Freistöße in Tornähe ${fsF}:${fsG}.${eckenF && ent.fuer.ecke ? ` Jede ${zahl(eckenF / ent.fuer.ecke, 0)}. eigene Ecke führt zu einem Tor.` : ''}`) : null,
      fuerTraining(esc(ent.erfasstGegen >= 4 && ent.standardGegen / ent.erfasstGegen >= 0.35 ? 'Viele Gegentore nach Standards: Zuordnung bei Ecken und Freistößen, zweite Bälle und Abstoß-Verhalten trainieren.'
        : ent.erfasstFuer >= 4 && ent.standardFuer / ent.erfasstFuer >= 0.35 ? 'Standards sind eure Waffe – Varianten pflegen und einen festen Schützen bestimmen.'
          : ent.gegen.konter >= 3 ? 'Mehrere Gegentore nach Kontern: Restverteidigung bei eigenem Ballbesitz absichern (zwei Spieler hinter dem Ball).'
            : ent.gegen.fehler >= 3 ? 'Mehrere Gegentore nach eigenen Fehlern: Spielaufbau unter Druck üben, im Zweifel lang statt riskant.' : 'Noch kein klares Muster – weiter erfassen.')));
  }
  raster.appendChild(entKarte);
}

// ================================================================ Spielverlauf
function spielverlauf({ ts, raster }) {
  const fr = fuehrungRueckstand(ts);
  // ---------- Halbzeit -> Endstand ----------
  const zeileHz = (lbl, z) => {
    const r = fr.hz[z]; const sp = r.S + r.U + r.N;
    return h('tr', null, h('td', null, lbl), h('td', { class: 'r' }, sp),
      ...['S', 'U', 'N'].map((k) => h('td', { class: 'c' }, r[k] ? h('span', { class: `erg-chip ${k}` }, r[k]) : h('span', { class: 'gedaempft' }, '0'))),
      h('td', { class: 'r' }, sp ? zahl(ppg(r.S * 3 + r.U, sp), 1) : '–'));
  };
  const hzF = fr.hz.F, hzR = fr.hz.R;
  const fSp = hzF.S + hzF.U + hzF.N, rSp = hzR.S + hzR.U + hzR.N;
  let hzText = '';
  if (fSp) hzText += `Von ${fSp} ${fSp === 1 ? 'Spiel' : 'Spielen'} mit Pausenführung habt ihr <strong>${hzF.S} gewonnen</strong>${hzF.U + hzF.N ? `, ${hzF.U + hzF.N}× noch Punkte abgegeben` : ''}. `;
  if (rSp) hzText += `Nach Pausenrückstand ${hzR.S + hzR.U ? `${hzR.S + hzR.U}× noch gepunktet` : 'nie mehr gepunktet'} (${rSp} Spiele).`;
  const hzTun = hzF.U + hzF.N >= 2 ? 'Pausenführungen gehen verloren: in der Kabine klare Aufgaben für die ersten 15 Minuten der 2. Hälfte, Fitness für die Schlussphase.'
    : rSp >= 3 && hzR.S + hzR.U === 0 ? 'Nach Rückstand zur Pause kommt nichts mehr: Plan B mit offensiveren Wechseln oder Systemumstellung vorbereiten und im Training üben.'
      : hzR.S + hzR.U >= 2 ? 'Die Mannschaft kommt zurück – Moral ist da. Wechsel zur Pause sind ein bewährtes Mittel.' : 'Kein auffälliges Muster zwischen Halbzeit und Endstand.';
  raster.appendChild(karte({ titel: 'Halbzeit → Endstand', unter: 'Was wird aus dem Pausenstand?', klasse: 's6' },
    h('div', { class: 'tabelle-wrap' }, h('table', null,
      h('thead', null, h('tr', null, h('th', null, 'Zur Pause'), h('th', { class: 'r' }, 'Sp.'), h('th', { class: 'c' }, 'Sieg'), h('th', { class: 'c' }, 'Remis'), h('th', { class: 'c' }, 'Niederl.'), h('th', { class: 'r', title: 'Punkte pro Spiel' }, 'P./Sp.'))),
      h('tbody', null, zeileHz('Führung', 'F'), zeileHz('Gleichstand', 'U'), zeileHz('Rückstand', 'R')))),
    fr.hz.unbekannt ? h('p', { class: 'klein' }, `${fr.hz.unbekannt} Spiel(e) ohne Halbzeitstand nicht enthalten.`) : null,
    bedeutung(hzText || 'Noch keine Halbzeitstände vorhanden.'),
    fuerTraining(esc(hzTun))));

  // ---------- Nach Führung / Rückstand ----------
  const z1 = fr.zuerst, z2 = fr.zuerstKassiert;
  const verspielt = fr.gefuehrt.spiele.filter((t) => t.erg !== 'S');
  const aufgeholt = fr.zurueck.spiele.filter((t) => t.erg !== 'N');
  let frText = '';
  if (z1.sp) frText += `Wenn ihr <strong>zuerst trefft</strong>, holt ihr ${zahl(ppg(z1.pkt, z1.sp), 2)} Punkte pro Spiel. `;
  if (z2.sp) frText += `Nach dem <strong>ersten Gegentor</strong> sind es ${zahl(ppg(z2.pkt, z2.sp), 2)}.`;
  const frTun = z1.verloren >= 4 ? `${z1.verloren} Punkte nach eigener Führung liegen gelassen: Spielform „1:0 – noch 15 Minuten“, Ballbesitz und Absicherung nach dem eigenen Tor üben.`
    : z2.sp >= 3 && ppg(z2.pkt, z2.sp) < 0.6 ? 'Das erste Gegentor ist meist entscheidend: konzentrierter Start und stabile Defensive haben Vorrang vor frühem Risiko.'
      : 'Das Team reagiert solide auf Führung und Rückstand – weiter so.';
  raster.appendChild(karte({ titel: 'Nach Führung und Rückstand', unter: 'Punkte, je nachdem wer das erste Tor macht', klasse: 's6' },
    h('div', { class: 'kennzahlen' },
      kennzahl('Zuerst getroffen', mal(z1.sp), `${z1.s} S · ${z1.u} U · ${z1.n} N`),
      kennzahl('Zuerst kassiert', mal(z2.sp), `${z2.s} S · ${z2.u} U · ${z2.n} N`),
      kennzahl('Führung verspielt', fr.gefuehrt.verspielt, `von ${fr.gefuehrt.sp} Spielen mit Führung`),
      kennzahl('Rückstand aufgeholt', fr.zurueck.aufgeholt, `von ${fr.zurueck.sp} · davon ${fr.zurueck.gedreht}× gedreht`)),
    verspielt.length ? h('p', { class: 'klein', style: { marginTop: '10px' } }, 'Führung nicht gehalten: ', chipListe(verspielt, (t) => `${t.gegnerKurz} ${t.tf}:${t.tg}`)) : null,
    aufgeholt.length ? h('p', { class: 'klein' }, 'Rückstand aufgeholt: ', chipListe(aufgeholt, (t) => `${t.gegnerKurz} ${t.tf}:${t.tg}`)) : null,
    bedeutung(frText || 'Noch keine Tore in dieser Auswahl.'),
    fuerTraining(esc(frTun))));

  // ---------- Spielverlauf je Spiel ----------
  const verl = ts.map((t) => ({ t, v: verlauf(t) }));
  const min = { F: 0, U: 0, R: 0 };
  verl.forEach(({ v }) => { min.F += v.min.F; min.U += v.min.U; min.R += v.min.R; });
  const gesamtMin = min.F + min.U + min.R || 1;
  const leisten = h('div', { class: 'zeitleisten' }, [...verl].reverse().map(({ t, v }) => {
    const zeile = h('a', { class: 'zeitleiste', href: `#/erfassen/${encodeURIComponent(t.id)}`, style: { color: 'inherit', textDecoration: 'none' }, 'aria-label': `${t.heim ? 'Heim' : 'Auswärts'} gegen ${t.gegnerName}, ${t.tf}:${t.tg}` },
      h('div', { class: 'gegner' }, `${t.heim ? 'H' : 'A'} · ${t.gegnerKurz}`, h('small', { class: 'gedaempft' }, `${datum(t.datum, { jahr: false })}${t.htf !== null ? ` · Pause ${t.htf}:${t.htg}` : ''}`)),
      zeitleisteSvg(v, 300, 26),
      h('span', { class: `erg-chip ${t.erg}`, style: { justifySelf: 'end' } }, `${t.tf}:${t.tg}`));
    tooltipAn(zeile, () => `${spielTip(t)}<br>${torListe(t) || 'keine Tore'}`);
    return zeile;
  }));
  const fText = `Über ${ts.length} Spiele lagt ihr <strong>${prozent(min.F / gesamtMin)}</strong> der Spielzeit in Führung und <strong>${prozent(min.R / gesamtMin)}</strong> im Rückstand.`;
  const fTun = min.R > min.F * 1.5
    ? 'Ihr lauft oft einem Rückstand hinterher – das kostet Kraft und Mut. Defensive Grundordnung und einen konzentrierten Start in den Mittelpunkt stellen.'
    : min.F > min.R * 1.5 ? 'Ihr seid oft vorne – jetzt geht es darum, Führungen sicher nach Hause zu bringen (Ballbesitz, Absicherung, kluge Wechsel).'
      : 'Viele Spiele stehen lange auf Messers Schneide – Kleinigkeiten wie Standards und die Schlussphase entscheiden.';
  raster.appendChild(karte({ titel: 'Spielverlauf', unter: 'Wie lange ihr geführt, gleichgestanden oder zurückgelegen seid – jedes Spiel einzeln', klasse: 's12' },
    segmentBalken([
      { text: 'in Führung', wert: min.F, farbe: 'var(--sieg)' },
      { text: 'Gleichstand', wert: min.U, farbe: 'var(--remis)' },
      { text: 'im Rückstand', wert: min.R, farbe: 'var(--niederlage)' },
    ], { gesamtText: 'Spielminuten' }),
    bedeutung(fText),
    h('p', { class: 'klein', style: { margin: '12px 0 6px' } }, 'Je Spiel (neuestes oben): Strich nach oben = eigenes Tor, nach unten = Gegentor, senkrechte Linie = Halbzeit. Antippen für Details, Klick öffnet das Spiel zum Erfassen.'),
    leisten,
    fuerTraining(esc(fTun))));
}

// ================================================================ Spieler & Wechsel
function spieler({ M, ich, ts, raster }) {
  // ---------- Mit wem läuft es? ----------
  const se = spielerEinfluss(ts);
  const k = karte({ titel: 'Mit wem läuft es besser?', unter: `Punkte pro Spiel mit und ohne den Spieler in der Startelf · aus ${se.spiele} Spielberichten`, klasse: 's8' });
  if (se.spiele < 4) {
    anfuegen(k, leer('Zu wenige Spielberichte', 'Dafür braucht es mindestens 4 Spiele mit Aufstellung aus dem ÖFB-Spielbericht (Seite „Spielberichte“).', h('a', { class: 'knopf', href: '#/berichte' }, icon('bericht'), 'Spielberichte sammeln')));
  } else {
    const zeilen = se.zeilen.filter((z) => z.start >= 2).sort((a, b) => b.start - a.start);
    const sicher = zeilen.filter((z) => z.start >= 4 && z.ohne >= 3 && z.diff !== null);
    const plus = [...sicher].sort((a, b) => b.diff - a.diff).filter((z) => z.diff >= 0.4).slice(0, 3);
    const minus = [...sicher].sort((a, b) => a.diff - b.diff).filter((z) => z.diff <= -0.4).slice(0, 2);
    const vz = (v, st = 2) => (v === null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${zahl(Math.abs(v), st)}`);
    anfuegen(k,
      sortierTabelle([
        { key: 'name', titel: 'Spieler', wert: (z) => z.name, zelle: (z) => h('span', { class: 'name' }, z.name) },
        { key: 'start', titel: 'Startelf', r: true },
        { key: 'ppgMit', titel: 'P./Sp. mit', titelLang: 'Punkte pro Spiel, wenn er in der Startelf stand', r: true, zelle: (z) => (z.ppgMit === null ? '–' : zahl(z.ppgMit, 2)) },
        { key: 'ppgOhne', titel: 'ohne', titelLang: 'Punkte pro Spiel ohne ihn in der Startelf', r: true, zelle: (z) => (z.ppgOhne === null ? '–' : `${zahl(z.ppgOhne, 2)}${z.ohne < 3 ? '*' : ''}`) },
        { key: 'diff', titel: 'Unterschied', r: true, zelle: (z) => h('b', { class: z.diff >= 0.4 ? 'plus' : z.diff <= -0.4 ? 'minus' : 'gedaempft' }, vz(z.diff)) },
        { key: 'saldo', titel: 'Tore +/−', titelLang: 'Tore und Gegentore, während er auf dem Platz stand', r: true, zelle: (z) => `${z.plus}:${z.minus}` },
        { key: 'minuten', titel: 'Min.', r: true, zelle: (z) => zahl(z.minuten) },
      ], zeilen, { start: 'start' }),
      h('p', { class: 'klein gedaempft' }, `* weniger als 3 Spiele ohne ihn – kaum aussagekräftig. Schnitt aller ${se.spiele} Spiele: ${zahl(se.ppg, 2)} Punkte.`),
      bedeutung(plus.length || minus.length
        ? `${plus.length ? `Mit <strong>${plus.map((z) => esc(z.name)).join(', ')}</strong> in der Startelf holt ihr deutlich mehr Punkte. ` : ''}${minus.length ? `Mit ${minus.map((z) => esc(z.name)).join(', ')} von Beginn an lief es bisher schlechter. ` : ''}Achtung: kleine Zahlen – ein Hinweis, kein Beweis. Gegner, Verletzungen und Zufall spielen mit.`
        : 'Kein Spieler sticht deutlich heraus – die Punkte hängen nicht an einzelnen Namen. Kleine Zahlen: ein Hinweis, kein Beweis.'),
      fuerTraining(esc(plus.length ? `Bei der Aufstellung zuerst an ${plus.map((z) => z.name.split(/\s+/).slice(-1)[0]).join(' und ')} denken – und für Ausfälle einen Plan haben, wer diese Rolle übernimmt.` : 'Aufstellung nach Form und Gegner – keine Abhängigkeit von Einzelnen.')));
  }
  raster.appendChild(k);

  // ---------- Torschützen ----------
  const top = topTorschuetzenTeam(M, ich);
  const toreTeam = (M.tabellen.gesamt || []).find((z) => z.team === ich)?.tore || summe(top.map((p) => p.tore)) || 1;
  const inForm = new Map();
  for (const t of ts.slice(-5)) for (const e of t.tore) if (e.fuer && !e.eigentor && e.spieler) inForm.set(e.spieler, (inForm.get(e.spieler) || 0) + 1);
  raster.appendChild(karte({ titel: 'Wer trifft?', unter: 'Laut ÖFB-Kader (ganze Saison)', klasse: 's4' },
    top.length ? rangliste(top.slice(0, 8).map((p) => ({ name: p.name, wert: p.tore, tip: `<b>${esc(p.name)}</b><br>${p.tore} Tore in ${p.einsaetze} Einsätzen<br>${Math.round((p.tore / toreTeam) * 100)} % der Teamtore` }))) : h('p', { class: 'klein' }, 'Noch keine Torschützen im Kader eingetragen.'),
    inForm.size ? h('p', { class: 'klein', style: { marginTop: '10px' } }, h('b', null, 'Zuletzt getroffen (letzte 5 Spiele): '), [...inForm.entries()].sort((x, y) => y[1] - x[1]).map(([n, c]) => `${n} (${c})`).join(', ')) : null,
    top[0] ? bedeutung(top[0].tore / toreTeam >= 0.35 ? `<strong>${esc(top[0].name)}</strong> erzielt ${Math.round((top[0].tore / toreTeam) * 100)} % eurer Tore – fällt er aus, fehlt viel.` : `Die Tore verteilen sich auf ${top.length} Spieler.`) : null,
    top[0] && top[0].tore / toreTeam >= 0.35 ? fuerTraining(esc('Torgefahr auf mehr Schultern verteilen: Abschlüsse für Mittelfeldspieler, Standards mit mehreren Zielspielern.')) : null,
    h('p', { class: 'klein', style: { marginBottom: 0 } }, h('a', { href: '#/kader/scorer' }, 'Scorer-Tabelle mit Vorlagen →'))));

  // ---------- Wechsel & Jokertore ----------
  const wa = wechselAnalyse(ts);
  const wechselKarte = karte({ titel: 'Wechsel und Jokertore', unter: 'Aus übernommenen Spielberichten', klasse: 's6' });
  if (!wa.spiele) {
    anfuegen(wechselKarte, leer('Noch keine Spielberichte übernommen', 'Wechsel, Einsatzminuten und Jokertore stehen nur im ÖFB-Spielbericht. Den übernimmst du mit einem Klick im eigenen Browser.',
      h('a', { class: 'knopf', href: '#/berichte' }, icon('bericht'), 'Berichte übernehmen')));
  } else {
    const vorher = wa.vorF - wa.vorG, nachher = wa.nachF - wa.nachG;
    anfuegen(wechselKarte,
      h('div', { class: 'kennzahlen' },
        kennzahl('Wechsel', wa.anzahl, `Ø ${zahl(wa.anzahl / wa.spiele, 1)} pro Spiel`),
        kennzahl('Ø Minute', zahl(wa.schnitt, 0), `erster Wechsel Ø ${zahl(wa.ersterSchnitt, 0)}.`),
        kennzahl('Jokertore', wa.joker.length, 'Tore von Eingewechselten')),
      minutenHistogramm(wa.minuten, { text: 'Wechsel' }),
      bedeutung(`Vor dem ersten Wechsel: <strong>${wa.vorF}:${wa.vorG}</strong> Tore, danach <strong>${wa.nachF}:${wa.nachG}</strong>.${wa.joker.length ? ` Joker: ${wa.joker.map((j) => `${esc(j.spieler)} (${esc(j.min)}' gegen ${esc(j.gegner)})`).join(', ')}.` : ''}`),
      wa.spiele < ts.length ? h('p', { class: 'klein' }, `Grundlage: ${wa.spiele} von ${ts.length} Spielen mit Bericht.`) : null,
      fuerTraining(esc(nachher < vorher - 2 ? 'Nach den Wechseln läuft es schlechter – Einwechselspieler im Training gezielt auf ihre Rolle vorbereiten oder Wechselzeitpunkte überdenken.'
        : wa.joker.length >= 2 ? 'Die Bank bringt Tore – Joker bewusst für die Schlussphase einplanen.' : wa.ersterSchnitt && wa.ersterSchnitt >= 65 ? 'Erste Wechsel kommen spät – bei müden Beinen ab der 60. Minute früher frische Kräfte bringen.' : 'Wechsel bringen bisher keinen klaren Effekt.')));
  }
  raster.appendChild(wechselKarte);

  // ---------- Karten ----------
  const mitB = ts.filter((t) => t.details);
  if (mitB.length) {
    const fach = [0, 0, 0, 0, 0, 0];
    let n = 0;
    for (const t of mitB) for (const e of t.details.ereignisse) if (['GELB', 'GR', 'ROT'].includes(e.typ) && e.team === t.seite && e.basis !== null) { fach[Math.min(5, Math.max(0, Math.floor((Math.max(1, Math.min(e.basis, 90)) - 1) / 15)))]++; n++; }
    const spaet = fach[4] + fach[5];
    raster.appendChild(karte({ titel: 'Wann gibt es Karten?', unter: `Eigene Karten aus ${mitB.length} Spielberichten`, klasse: 's6' },
      minutenHistogramm([].concat(...fach.map((v, i) => new Array(v).fill(i * 15 + 1))), { text: 'Karten', farbe: 'var(--warnung)' }),
      bedeutung(n ? `${n} Karten, davon <strong>${spaet}</strong> ab Minute 61${n ? ` (${prozent(spaet / n)})` : ''}.` : 'Keine Karten in diesen Spielen.'),
      n >= 6 && spaet / n >= 0.55 ? fuerTraining(esc('Karten kommen vor allem hinten raus – Zeichen von Müdigkeit: frische Spieler früher bringen, Zweikampfverhalten unter Ermüdung üben.')) : null));
  }
}

// ================================================================ Liveticker
function liveticker({ M, ich, ts, raster }) {
  const mitB = ts.filter((t) => t.details);
  const ta = tickerAuswertung(ts);
  if (!ta.spiele) {
    const geprueft = mitB.filter((t) => t.details.tickerGeprueft).length;
    raster.appendChild(karte({ titel: 'Liveticker', unter: 'Was der Verein während des Spiels in den ÖFB-Ticker schreibt', klasse: 's12' },
      leer(geprueft ? 'In den Berichten stand kein Ticker-Text' : 'Noch kein Liveticker übernommen',
        geprueft
          ? `${geprueft} ${geprueft === 1 ? 'Bericht wurde' : 'Berichte wurden'} schon mit Ticker-Suche übernommen, aber ohne Ticker-Text – vermutlich hat dort niemand getickert.`
          : 'Deine Spielberichte wurden vor diesem Update übernommen und enthalten den Ticker-Text noch nicht. Einmal pro Spiel den Bericht neu öffnen und das Lesezeichen antippen – dann kommt der Ticker mit (falls der Verein einen geschrieben hat).',
        h('a', { class: 'knopf primaer', href: '#/berichte' }, icon('bericht'), 'Zu den Spielberichten')),
      h('details', { class: 'erklaerung' }, h('summary', null, 'Was wird aus dem Ticker ausgewertet?'),
        h('ul', { class: 'liste-einfach' },
          h('li', null, 'Torchancen für und gegen euch (Stichwörter wie „Chance“, „knapp vorbei“, „Pfosten“, „pariert“) und wann sie kommen'),
          h('li', null, 'Großchancen, Ecken, Freistöße und Abseits'),
          h('li', null, 'Wie die Tore entstanden sind (Ecke, Freistoß, Konter, Kopfball …) – das füllt auch „Wie entstehen die Tore?“ von selbst'),
          h('li', null, 'Wer an den meisten Chancen beteiligt ist')),
        h('p', { class: 'klein gedaempft' }, 'Der Ticker wird von Vereinsleuten geschrieben – nicht jede Chance steht drin, und manche Sätze sind mehrdeutig. Die Zahlen sind deshalb ein grober Anhaltspunkt.'))));
    return;
  }
  const pro = (n) => zahl(n / ta.spiele, 1);
  const verwF = ta.chancenF + ta.toreF ? ta.toreF / (ta.chancenF + ta.toreF) : null;
  const verwG = ta.chancenG + ta.toreG ? ta.toreG / (ta.chancenG + ta.toreG) : null;
  raster.appendChild(h('div', { class: 'kennzahlen s12' },
    kennzahl('Spiele mit Ticker', `${ta.spiele}`, `von ${mitB.length} Spielberichten · ${ta.eintraege} Einträge`),
    kennzahl('Chancen pro Spiel', `${pro(ta.chancenF)} : ${pro(ta.chancenG)}`, 'für uns : für den Gegner (ohne Tore)'),
    kennzahl('Großchancen', `${ta.grossF} : ${ta.grossG}`, 'Pfosten, Latte, allein vor dem Tor …'),
    kennzahl('Chancenverwertung', verwF === null ? '–' : prozent(verwF), verwG === null ? '' : `Gegner: ${prozent(verwG)} · Tore ÷ (Tore + Chancen)`),
    kennzahl('Ecken pro Spiel', `${pro(ta.eckenF)} : ${pro(ta.eckenG)}`, ta.eckenF + ta.eckenG ? 'sofern im Ticker erwähnt' : 'im Ticker nicht erwähnt')));

  // ---------- Wann gibt es Chancen? ----------
  const sumF = summe(ta.abschnittF), sumG = summe(ta.abschnittG);
  const iF = argmax(ta.abschnittF), iG = argmax(ta.abschnittG);
  raster.appendChild(karte({ titel: 'Wann gibt es Chancen?', unter: `Chancen laut Ticker je 15 Minuten · ${ta.spiele} Spiele`, klasse: 's8' },
    abschnittChart({ fuer: ta.abschnittF, gegen: ta.abschnittG, fuerText: 'Chancen für uns', gegenText: 'Chancen des Gegners' }),
    bedeutung(`${sumF ? `Eure meisten Chancen habt ihr <strong>${ABS_TXT[iF]}</strong> (${ta.abschnittF[iF]} von ${sumF}). ` : ''}${sumG ? `Der Gegner kommt am häufigsten ${ABS_TXT[iG]} zu Chancen (${ta.abschnittG[iG]} von ${sumG}).` : ''}${ta.ohneSeite ? ` ${ta.ohneSeite} Einträge waren keiner Mannschaft sicher zuzuordnen.` : ''}`),
    fuerTraining(esc(ta.chancenG > ta.chancenF * 1.5 && ta.chancenG >= 6 ? 'Der Gegner kommt deutlich öfter zu Chancen: Kompaktheit und Absicherung zuerst – weniger Räume zwischen den Ketten.'
      : ta.chancenF >= 6 && verwF !== null && verwG !== null && verwF < verwG * 0.7 ? 'Ihr erspielt euch Chancen, nutzt sie aber schlechter als die Gegner: Torabschluss unter Druck trainieren (wenig Kontakte, Ruhe vor dem Tor).'
        : sumG && iG >= 4 ? 'Gegen Ende kommen die Gegner zu Chancen – Kraft und Konzentration für die Schlussphase.' : 'Chancen halten sich die Waage – Kleinigkeiten entscheiden.'))));

  // ---------- Torentstehung laut Ticker ----------
  const ENT = Object.fromEntries(ENTSTEHUNG.map((x) => [x.k, x.t]));
  const herkunftZeilen = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${ENT[k] || ART_TEXT[k] || k} ${n}`).join(' · ');
  raster.appendChild(karte({ titel: 'Wie sind die Tore entstanden?', unter: `Laut Ticker · ${ta.toreMitText} von ${ta.toreGesamt} Toren mit Beschreibung`, klasse: 's4' },
    h('p', { class: 'klein' }, h('b', null, 'Eigene Tore: '), herkunftZeilen(ta.herkunftF) || 'keine Angabe'),
    Object.keys(ta.artF).length ? h('p', { class: 'klein' }, h('b', null, 'Abschluss: '), herkunftZeilen(ta.artF)) : null,
    h('p', { class: 'klein' }, h('b', null, 'Gegentore: '), herkunftZeilen(ta.herkunftG) || 'keine Angabe'),
    Object.keys(ta.artG).length ? h('p', { class: 'klein' }, h('b', null, 'Abschluss: '), herkunftZeilen(ta.artG)) : null,
    bedeutung('Diese Angaben füllen auch „Tore → Wie entstehen die Tore?“, solange du unter „Spiel erfassen“ nichts anderes antippst.')));

  // ---------- Wer ist gefährlich? ----------
  const topF = [...ta.spielerF.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (topF.length) {
    raster.appendChild(karte({ titel: 'An den meisten Chancen beteiligt', unter: 'Eigene Spieler, im Ticker bei Chancen oder Toren genannt', klasse: 's6' },
      rangliste(topF.map(([n, c]) => ({ name: n, wert: c }))),
      bedeutung('Wer oft genannt wird, ist in Abschlusssituationen – gut für die Aufstellung und für Standards (Zielspieler).')));
  }

  // ---------- Spiel für Spiel ----------
  raster.appendChild(karte({ titel: 'Spiel für Spiel', unter: 'Chancen und Ecken laut Ticker (für uns : für den Gegner)', klasse: topF.length ? 's6' : 's12' },
    h('div', { class: 'tabelle-wrap' }, h('table', null,
      h('thead', null, h('tr', null, h('th', null, 'Spiel'), h('th', { class: 'r' }, 'Ergebnis'), h('th', { class: 'r' }, 'Chancen'), h('th', { class: 'r' }, 'Großch.'), h('th', { class: 'r' }, 'Ecken'))),
      h('tbody', null, [...ta.proSpiel].reverse().map((s) => h('tr', null,
        h('td', null, `${datum(s.t.datum, { jahr: false })} ${s.t.heim ? 'H' : 'A'} ${s.t.gegnerKurz}`),
        h('td', { class: 'r' }, ergChip(s.t)),
        h('td', { class: 'r' }, `${s.chancenF}:${s.chancenG}`),
        h('td', { class: 'r' }, `${s.grossF}:${s.grossG}`),
        h('td', { class: 'r' }, `${s.eckenF}:${s.eckenG}`))))))));

  // ---------- Ticker zum Nachlesen ----------
  const letzte = [...ts].reverse().find((t) => t.details?.ticker?.length);
  if (letzte) {
    const L = tickerLesen(letzte.details, letzte.spiel.ereignisse, { heimKurz: letzte.spiel.heimInfo?.kurz, gastKurz: letzte.spiel.gastInfo?.kurz });
    const marke = (e) => {
      if (e.torIndex !== null) return h('span', { class: 'pille gruen' }, 'Tor');
      if (e.mk.has('grosschance')) return h('span', { class: 'pille gelb' }, 'Großchance');
      if (e.mk.has('chance')) return h('span', { class: 'pille' }, 'Chance');
      if (e.mk.has('ecke')) return h('span', { class: 'pille' }, 'Ecke');
      return null;
    };
    raster.appendChild(karte({ titel: 'Ticker zum Nachlesen', unter: `${letzte.heim ? 'H' : 'A'} ${letzte.gegnerName} ${letzte.tf}:${letzte.tg} · ${datum(letzte.datum)}`, klasse: 's12', aktionen: [hilfe('Markiert ist, was das Dashboard erkannt hat. Die Zuordnung zur Mannschaft (wir/Gegner) läuft über Vereins- und Spielernamen im Text.')] },
      h('details', { class: 'erklaerung' }, h('summary', null, `Alle ${L.eintraege.length} Einträge anzeigen`),
        h('ul', { class: 'ticker-liste' }, L.eintraege.map((e) => h('li', { class: e.seite === letzte.seite ? 'wir' : e.seite ? 'sie' : '' },
          h('span', { class: 'min' }, e.min ? `${e.min}'` : ''), h('span', { class: 'txt' }, e.text), marke(e)))))));
  }
}
