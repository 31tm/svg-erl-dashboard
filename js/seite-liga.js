// Seite 5: Liga-Vergleich – Reiter: Tabelle · Tabellenverlauf · Stärken im Vergleich · Torschützen & Fairplay.
import { h, karte, bedeutung, fuerTraining, zahl, esc, segment, ergebnisPunkt, tooltipAn, reiterLeiste, waehleReiter } from './ui.js';
import { teamSpiele, abschnitte, ligaAbschnitte, torschuetzenLiga, kartenLiga, ABS_TXT } from './analyse.js';
import { streuChart, rangliste, abschnittChart } from './charts.js';
import { verlaufKarten } from './tabellenverlauf.js';

const TABELLEN = [
  { wert: 'gesamt', text: 'Gesamt' }, { wert: 'heim', text: 'Heim' }, { wert: 'auswaerts', text: 'Auswärts' },
  { wert: 'herbst', text: 'Herbst' }, { wert: 'fruehjahr', text: 'Frühjahr' },
];

const REITER = [
  { id: 'tabelle', text: 'Tabelle' },
  { id: 'verlauf', text: 'Tabellenverlauf' },
  { id: 'vergleich', text: 'Stärken im Vergleich' },
  { id: 'spieler', text: 'Torschützen & Fairplay' },
];

export default function seite(ctx, [param]) {
  const M = ctx.M, ich = M.ich;
  const reiter = waehleReiter('liga', REITER, param);
  const name = M.meta.anzeigeName || M.teams[ich]?.kurz;
  const wrap = h('div');
  wrap.appendChild(h('div', { class: 'seitenkopf' }, h('h1', null, 'Liga-Vergleich'), h('p', { class: 'untertitel' }, M.meta.liga || '')));
  wrap.appendChild(reiterLeiste('liga', REITER, reiter));
  const raster = h('div', { class: 'raster' });
  wrap.appendChild(raster);
  const zeig = (r, el) => { if (r === reiter) raster.appendChild(el); };
  const gesamt = M.tabellen.gesamt || [];
  const abstieg = (M.einst.abstiegsplaetze ?? 2);
  const erster = gesamt.length - abstieg + 1;

  // ---------- Tabelle ----------
  const art = sessionStorage.getItem('svgerl.tabArt') || 'gesamt';
  const tab = (M.tabellen[art] || []).length ? M.tabellen[art] : gesamt;
  const formVon = (key) => teamSpiele(M, key, { wettbewerb: 'liga' }).slice(-5);
  const berechnet = M.meta?.tabelleBerechnet;
  const tabUnter = (art === 'gesamt' ? `Rote Linie: Abstiegsplätze (letzte ${abstieg}, nicht offiziell bestätigt)` : `${TABELLEN.find((t) => t.wert === art)?.text}-Tabelle${berechnet ? '' : ' laut ÖFB'}`)
    + (berechnet ? ' · Selbst aus den Ergebnissen berechnet, weil die ÖFB-Seite die Tabelle zuletzt leer geschickt hat – Reihung wie beim ÖFB.' : '');
  zeig('tabelle', karte({ titel: 'Tabelle', unter: tabUnter, klasse: 's12',
    aktionen: [segment(TABELLEN.filter((t) => (M.tabellen[t.wert] || []).length), art, (w) => { sessionStorage.setItem('svgerl.tabArt', w); ctx.render(); }, 'Tabellenart')] },
    h('div', { class: 'tabelle-wrap' }, h('table', null,
      h('thead', null, h('tr', null, h('th', { class: 'r' }, '#'), h('th', null, 'Team'), h('th', { class: 'r' }, 'Sp'), h('th', { class: 'r' }, 'S'), h('th', { class: 'r' }, 'U'), h('th', { class: 'r' }, 'N'), h('th', { class: 'r' }, 'Tore'), h('th', { class: 'r' }, '+/−'), h('th', { class: 'r' }, 'Pkt'), art === 'gesamt' ? h('th', null, 'Form') : null)),
      h('tbody', null, tab.map((z) => h('tr', { class: `${z.team === ich ? 'erl' : ''} ${art === 'gesamt' && z.rang >= erster ? 'abstieg' : ''} ${art === 'gesamt' && z.rang === erster - 1 ? 'zone-linie' : ''}` },
        h('td', { class: 'r' }, z.rang),
        h('td', null, h('a', { href: z.team === ich ? '#/team' : `#/gegner/${encodeURIComponent(z.team)}`, style: { color: 'inherit', textDecoration: 'none' } }, M.teams[z.team]?.kurz || z.name)),
        h('td', { class: 'r' }, z.sp), h('td', { class: 'r' }, z.s), h('td', { class: 'r' }, z.u), h('td', { class: 'r' }, z.n),
        h('td', { class: 'r' }, `${z.tore}:${z.gegentore}`), h('td', { class: 'r' }, z.diff > 0 ? `+${z.diff}` : z.diff), h('td', { class: 'r' }, h('b', null, z.pkt)),
        art === 'gesamt' ? h('td', null, h('span', { class: 'form', style: { gap: '3px' } }, formVon(z.team).map((t) => ergebnisPunkt(t, true)))) : null))))),
    bedeutung('Teamnamen antippen öffnet das Gegnerprofil. Heim- und Auswärtstabelle zeigen, wer daheim eine Macht ist und wer auswärts schwächelt.')));

  // ---------- Tabellenverlauf ----------
  if (reiter === 'verlauf') for (const el of verlaufKarten(ctx)) raster.appendChild(el);

  // ---------- Offensive / Defensive ----------
  const proSpiel = gesamt.map((z) => ({ team: z.team, name: M.teams[z.team]?.kurz || z.name, hervor: z.team === ich, tf: z.tore / Math.max(1, z.sp), tg: z.gegentore / Math.max(1, z.sp), z }));
  const off = [...proSpiel].sort((a, b) => b.tf - a.tf), def = [...proSpiel].sort((a, b) => a.tg - b.tg);
  const rOff = off.findIndex((x) => x.team === ich) + 1, rDef = def.findIndex((x) => x.team === ich) + 1;
  zeig('vergleich', karte({ titel: 'Offensive', unter: 'Tore pro Spiel', klasse: 's6' },
    rangliste(off.map((x, i) => ({ ...x, rang: i + 1, wert: x.tf, tip: `<b>${esc(x.name)}</b><br>${x.z.tore} Tore in ${x.z.sp} Spielen` })), { text: (x) => zahl(x.tf, 2) }),
    bedeutung(`${esc(name)}: <strong>Platz ${rOff}</strong> von ${gesamt.length} bei den erzielten Toren.`)));
  zeig('vergleich', karte({ titel: 'Defensive', unter: 'Gegentore pro Spiel (wenig = gut)', klasse: 's6' },
    rangliste(def.map((x, i) => ({ ...x, rang: i + 1, wert: x.tg, tip: `<b>${esc(x.name)}</b><br>${x.z.gegentore} Gegentore in ${x.z.sp} Spielen` })), { text: (x) => zahl(x.tg, 2) }),
    bedeutung(`${esc(name)}: <strong>Platz ${rDef}</strong> von ${gesamt.length} bei den Gegentoren.`),
    fuerTraining(esc(rDef > rOff + 3 ? 'Die Defensive ist im Liga-Vergleich die größere Baustelle – Trainingsschwerpunkt auf Verteidigen gegen den Ball legen.' : rOff > rDef + 3 ? 'Die Offensive ist im Liga-Vergleich die größere Baustelle – Torabschluss und Chancenerarbeitung trainieren.' : 'Offensive und Defensive liegen im Liga-Vergleich etwa gleich auf.'))));

  // ---------- Streudiagramm ----------
  zeig('vergleich', karte({ titel: 'Tore und Gegentore aller Teams', unter: 'Pro Spiel · oben rechts = stark, unten links = schwach', klasse: 's8' },
    streuChart({ punkte: proSpiel.map((x) => ({ x: Math.round(x.tf * 100) / 100, y: Math.round(x.tg * 100) / 100, name: x.name, hervor: x.hervor, tip: `<b>${esc(x.name)}</b> (Platz ${x.z.rang})<br>${zahl(x.tf, 2)} Tore pro Spiel<br>${zahl(x.tg, 2)} Gegentore pro Spiel` })), xText: 'Tore pro Spiel', yText: 'Gegentore pro Spiel' }),
    bedeutung(`Jeder Punkt ist ein Team, ${esc(name)} ist rot. Die grauen Linien markieren den Liga-Schnitt. Je weiter oben, desto weniger Gegentore; je weiter rechts, desto mehr Tore.`)));

  // ---------- Tor-Zeitpunkte Liga vs. wir ----------
  const la = ligaAbschnitte(M, {});
  const ts = teamSpiele(M, ich, { wettbewerb: 'liga' });
  const a = abschnitte(ts);
  const n = Math.max(1, ts.length);
  const unsF = a.fuer.map((x) => x / n), unsG = a.gegen.map((x) => x / n);
  const maxLiga = la.tore.indexOf(Math.max(...la.tore));
  const diffG = unsG.map((g, i) => g - la.proSpielTeam[i]);
  const iD = diffG.indexOf(Math.max(...diffG));
  zeig('vergleich', karte({ titel: 'Wann fallen die Tore – Liga und wir', unter: 'Pro Spiel, je 15 Minuten', klasse: 's4' },
    abschnittChart({ fuer: unsF, gegen: unsG, vergleichFuer: la.proSpielTeam, vergleichGegen: la.proSpielTeam, vergleichText: 'Liga-Schnitt pro Team', proSpiel: true }),
    bedeutung(`In der Liga fallen die meisten Tore ${ABS_TXT[maxLiga]} (${la.tore[maxLiga]} von ${la.summe}). ${diffG[iD] > 0.1 ? `${esc(name)} kassiert ${ABS_TXT[iD]} deutlich mehr als der Schnitt.` : ''}`)));

  // ---------- Torschützen Liga ----------
  const ts15 = torschuetzenLiga(M).slice(0, 15);
  const unsere = torschuetzenLiga(M).filter((p) => p.team === ich);
  zeig('spieler', karte({ titel: 'Torschützenliste', unter: 'Laut ÖFB-Kadern (ganze Saison)', klasse: 's6' },
    rangliste(ts15.map((p, i) => ({ name: `${p.name} · ${p.teamKurz}`, wert: p.tore, hervor: p.team === ich, rang: i + 1, tip: `<b>${esc(p.name)}</b> (${esc(p.teamName)})<br>${p.tore} Tore in ${p.einsaetze} Einsätzen` }))),
    unsere.length ? bedeutung(`Bester Schütze von ${esc(name)}: <strong>${esc(unsere[0].name)}</strong> mit ${unsere[0].tore} Toren.`) : null));

  // ---------- Karten / Fairplay ----------
  const karten = kartenLiga(M).filter((k) => k.spieler > 0).map((k) => ({ ...k, punkte: k.gelb + 3 * k.gelbrot + 5 * k.rot })).sort((x, y) => x.punkte - y.punkte);
  const rK = karten.findIndex((k) => k.team === ich) + 1;
  const wir = karten.find((k) => k.team === ich);
  zeig('spieler', karte({ titel: 'Fairplay', unter: 'Karten je Team (Gelb 1, Gelb-Rot 3, Rot 5 Punkte) – wenig = fair', klasse: 's6' },
    rangliste(karten.map((k, i) => ({ name: k.kurz, wert: k.punkte, hervor: k.team === ich, rang: i + 1, tip: `<b>${esc(k.name)}</b><br>${k.gelb}× Gelb · ${k.gelbrot}× Gelb-Rot · ${k.rot}× Rot` }))),
    wir ? bedeutung(`${esc(name)}: Platz ${rK} von ${karten.length} – ${wir.gelb}× Gelb, ${wir.gelbrot}× Gelb-Rot, ${wir.rot}× Rot.`) : null,
    wir && rK > karten.length * 0.66 ? fuerTraining('Viele Karten kosten Spieler durch Sperren: Zweikampfverhalten (Timing statt Foul) und Disziplin gegenüber dem Schiedsrichter ansprechen.') : null));

  return wrap;
}
