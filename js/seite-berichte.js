// Spielberichte sammeln: Fortschritt, nächster fehlender Bericht und alle Spiele mit Status.
// Die Berichte selbst holt der Trainer im eigenen Browser per Lesezeichen (ÖFB-Bot-Schutz wird nicht umgangen).
import { h, karte, datum, segment, sortierTabelle, leer, icon } from './ui.js';
import { kennzahl } from './seite-team.js';
import { berichtListe, spielText, oefbUrl, tickerOffen } from './berichte.js';
import { lesezeichenLink } from './seite-einstellungen.js';
import { letzteRohdaten, rohdatenHerunterladen } from './app.js';

const GRUPPEN = { erl: 'Erl', naechster: 'Nächster Gegner', gegner: 'Weitere Gegner', rest: 'Übrige Liga' };

function balken(da, gesamt) {
  const anteil = gesamt ? da / gesamt : 0;
  return h('div', { class: 'fortschritt', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(gesamt), 'aria-valuenow': String(da), 'aria-label': `${da} von ${gesamt} Spielberichten` },
    h('i', { style: { width: `${Math.round(anteil * 100)}%` } }));
}

export default function seite(ctx) {
  const M = ctx.M, ich = M.ich;
  const liste = berichtListe(M);
  const wrap = h('div');
  wrap.appendChild(h('div', { class: 'seitenkopf' }, h('h1', null, 'Spielberichte'),
    h('p', { class: 'untertitel' }, 'Aufstellungen, Wechsel und Spielminuten aus den ÖFB-Spielberichten – per Lesezeichen gesammelt')));
  if (!liste.length) { wrap.appendChild(leer('Noch keine beendeten Spiele', 'Sobald Ergebnisse beim ÖFB stehen, erscheinen die Spiele hier.')); return wrap; }

  const raster = h('div', { class: 'raster' });
  wrap.appendChild(raster);
  const zaehle = (f) => { const l = liste.filter(f); return { da: l.filter((x) => x.da).length, n: l.length }; };
  const gesamt = zaehle(() => true);
  const erl = zaehle((x) => x.gruppe === 'erl');
  const ng = liste.find((x) => x.gruppe === 'naechster')?.gegner;
  const naechsterG = ng ? zaehle((x) => x.gruppe !== 'erl' && (x.s.heim === ng || x.s.gast === ng)) : null;
  const fehlt = liste.find((x) => !x.da);
  const keine = gesamt.da === 0;
  const tOffen = tickerOffen(liste);
  const erlListe = liste.filter((x) => x.gruppe === 'erl' && x.da);
  const erlTicker = erlListe.filter((x) => x.ticker > 0).length;
  const erlGeprueft = erlListe.filter((x) => x.geprueft).length;

  // ---------- Fortschritt + Weiter ----------
  const kz = h('div', { class: 'kennzahlen' },
    kennzahl('Eigene Spiele', `${erl.da}/${erl.n}`, erl.da === erl.n ? 'alle da ✓' : `${erl.n - erl.da} fehlen`),
    naechsterG ? kennzahl(`Nächster Gegner: ${M.teams[ng]?.kurz || ng}`, `${naechsterG.da}/${naechsterG.n}`, naechsterG.da === naechsterG.n ? 'alle da ✓' : `${naechsterG.n - naechsterG.da} fehlen`) : null,
    kennzahl('Ganze Liga', `${gesamt.da}/${gesamt.n}`, gesamt.da === gesamt.n ? 'alle da ✓' : `noch ${gesamt.n - gesamt.da} · ca. ${Math.max(1, Math.round((gesamt.n - gesamt.da) * 15 / 60))} Min.`),
    erlListe.length ? kennzahl('Liveticker (eigene Spiele)', `${erlTicker}/${erlListe.length}`, erlGeprueft < erlListe.length ? `${erlListe.length - erlGeprueft} noch nicht geprüft` : erlTicker ? 'mit Ticker-Text' : 'kein Ticker gefunden') : null);
  raster.appendChild(karte({ titel: 'Fortschritt', unter: 'Reihenfolge: zuerst Erl, dann der nächste Gegner, dann die weiteren Gegner nach Spielplan', klasse: 's12' },
    kz, balken(gesamt.da, gesamt.n),
    fehlt
      ? h('div', { class: 'weiter-box' },
        h('div', null, h('span', { class: 'klein gedaempft' }, 'Als Nächstes'), h('b', null, `${spielText(M, fehlt.s)}`), h('span', { class: 'klein gedaempft' }, `${datum(fehlt.s.datum)} · ${GRUPPEN[fehlt.gruppe]}`)),
        h('button', { type: 'button', class: 'knopf primaer', onclick: () => ctx.berichtOeffnen(oefbUrl(fehlt.s.url)) }, icon('bericht'), keine ? 'Ersten Bericht öffnen' : 'Nächsten Bericht öffnen'))
      : tOffen.length
        ? h('div', { class: 'weiter-box' },
          h('div', null, h('span', { class: 'klein gedaempft' }, `Liveticker nachholen · noch ${tOffen.length} ${tOffen.length === 1 ? 'Spiel' : 'Spiele'}`), h('b', null, `${spielText(M, tOffen[0].s)}`),
            h('span', { class: 'klein gedaempft' }, 'Diese Berichte wurden vor dem Liveticker-Update übernommen. Einmal neu laden (Lesezeichen) – dann kommt der Ticker-Text mit, falls der Verein einen geschrieben hat.')),
          h('button', { type: 'button', class: 'knopf primaer', onclick: () => ctx.berichtOeffnen(oefbUrl(tOffen[0].s.url)) }, icon('bericht'), 'Bericht neu laden'))
        : h('p', { class: 'infobox' }, '✓ Alle Spielberichte sind im Dashboard. Nach dem nächsten Spieltag kommen neue dazu.')));

  // ---------- Anleitung ----------
  raster.appendChild(karte({ titel: 'So geht’s', unter: 'Einmal einrichten, dann pro Spiel zwei Klicks', klasse: 's12' },
    h('details', { class: 'erklaerung', open: keine },
      h('summary', null, keine ? 'Anleitung (zuerst lesen)' : 'Anleitung anzeigen'),
      h('ol', { class: 'schritte' },
        h('li', null, h('b', null, 'Lesezeichenleiste einblenden: '), 'Strg + Umschalt + B.'),
        h('li', null, h('b', null, 'Diesen roten Knopf mit der Maus in die Leiste ziehen: '), h('span', { class: 'lesezeichen-wrap' }, lesezeichenLink()), h('br'), h('span', { class: 'klein gedaempft' }, 'Nur einmal nötig. Nicht anklicken – ziehen.')),
        h('li', null, h('b', null, '„Nächsten Bericht öffnen“ '), 'klicken. Die ÖFB-Seite öffnet sich in einem neuen Tab. Beim ersten Mal prüft der ÖFB kurz den Browser – einfach warten, bis Aufstellung und Spielverlauf zu sehen sind.'),
        h('li', null, h('b', null, 'In der Lesezeichenleiste „→ SVG Erl Dashboard“ anklicken. '), 'Oben auf der ÖFB-Seite erscheint „✓ Übernommen“ mit einer kurzen Zusammenfassung.'),
        h('li', null, h('b', null, '„Weiter zum nächsten Bericht“ '), 'anklicken (oder Enter drücken) – und wieder das Lesezeichen. So geht es Spiel für Spiel, ohne zurück in diesen Tab zu wechseln.')),
      h('p', { class: 'klein gedaempft' }, 'Passt bei einem Bericht etwas nicht (Aufstellung unvollständig, Spiel unbekannt), fragt das Dashboard in diesem Tab nach. Die ÖFB-Seite zeigt dann „Bitte im Dashboard-Tab bestätigen“.'))));

  // ---------- Alle Spiele ----------
  const ansicht = sessionStorage.getItem('svgerl.berichteAnsicht') || 'fehlend';
  const zeilen = liste.map((x, i) => ({ ...x, reihenfolge: i }))
    .filter((x) => ansicht === 'alle' || !x.da);
  const tabelle = zeilen.length ? sortierTabelle([
    { key: 'reihenfolge', titel: '#', r: true, wert: (z) => z.reihenfolge + 1 },
    { key: 'datum', titel: 'Datum', wert: (z) => z.s.datum || 0, zelle: (z) => datum(z.s.datum, { jahr: false }) },
    { key: 'spiel', titel: 'Spiel', wert: (z) => spielText(M, z.s), zelle: (z) => h('span', { class: z.s.heim === ich || z.s.gast === ich ? 'name' : null }, spielText(M, z.s)) },
    { key: 'erg', titel: 'Erg.', c: true, sortierbar: false, zelle: (z) => (z.s.tore ? `${z.s.tore[0]}:${z.s.tore[1]}` : '–') },
    { key: 'gruppe', titel: 'Gruppe', wert: (z) => GRUPPEN[z.gruppe], zelle: (z) => h('span', { class: `pille ${z.gruppe === 'erl' ? 'rot' : z.gruppe === 'naechster' ? 'blau' : ''}` }, z.gruppe === 'erl' && z.s.art !== 'Liga' ? 'Erl · Cup' : GRUPPEN[z.gruppe]) },
    { key: 'status', titel: '', sortierbar: false, zelle: (z) => h('span', { class: 'bericht-status' },
      z.da ? h('span', { class: 'pille gruen' }, '✓ da') : null,
      z.da && z.ticker ? h('span', { class: 'pille blau', title: 'Liveticker-Einträge' }, `Ticker ${z.ticker}`) : z.da && z.geprueft ? h('span', { class: 'pille', title: 'Beim Übernehmen wurde kein Liveticker gefunden' }, 'ohne Ticker') : null,
      h('button', { type: 'button', class: z.da ? 'knopf text' : 'knopf', onclick: () => ctx.berichtOeffnen(oefbUrl(z.s.url)) }, z.da ? 'neu laden' : 'Öffnen')) },
  ], zeilen, { start: 'reihenfolge', absteigend: false }) : leer('Nichts mehr offen', 'Alle Spielberichte sind übernommen.');
  raster.appendChild(karte({
    titel: ansicht === 'alle' ? `Alle Spiele (${liste.length})` : `Fehlende Berichte (${liste.length - gesamt.da})`,
    unter: 'In Sammel-Reihenfolge · Spalten antippen zum Sortieren',
    klasse: 's12',
    aktionen: segment([{ wert: 'fehlend', text: 'Fehlende' }, { wert: 'alle', text: 'Alle' }], ansicht, (w) => { sessionStorage.setItem('svgerl.berichteAnsicht', w); ctx.render(); }, 'Ansicht'),
  }, tabelle,
  h('p', { class: 'klein gedaempft', style: { marginTop: '10px' } }, 'Spiele zweier Vereine, deren Spielplan der ÖFB nicht direkt lesbar anbietet, fehlen in dieser Liste. Ihre Berichte kannst du trotzdem übernehmen, wenn du sie auf der ÖFB-Seite öffnest.')));

  // ---------- Liveticker: Hilfe bei der Fehlersuche ----------
  const lr = letzteRohdaten();
  raster.appendChild(karte({ titel: 'Liveticker', unter: 'Was der Verein während des Spiels in den ÖFB-Ticker schreibt', klasse: 's12' },
    h('p', { class: 'klein' }, 'Das Lesezeichen nimmt den Ticker-Text mit, wenn er auf der ÖFB-Seite zu sehen ist. Daraus zählt das Dashboard Chancen, Ecken und wie die Tore entstanden sind (Eigene Mannschaft → „Liveticker“). Steht der Ticker auf einer eigenen ÖFB-Seite, dort einfach auch das Lesezeichen antippen – er wird an den Bericht angehängt.'),
    lr ? h('p', { class: 'klein' }, `Zuletzt empfangen: ${datum(lr.zeit)} · Steht im Ticker etwas, das hier nicht ankommt? `, h('button', { type: 'button', class: 'knopf text', onclick: () => rohdatenHerunterladen() }, 'Rohdaten des letzten Berichts speichern'), ' und die Datei in den Dashboard-Ordner legen – dann kann das Einlesen angepasst werden.') : null));
  return wrap;
}
