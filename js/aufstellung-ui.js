// Startelf-Auswertung (eigenes Team und Gegner): Wer spielt immer, was ändert sich, wer hat die meisten Minuten?
import { h, karte, bedeutung, fuerTraining, zahl, esc, datum, tooltipAn, leer, icon } from './ui.js';
import { aufstellungsVerlauf } from './analyse.js';
import { norm } from './daten.js';
import { rangliste } from './charts.js';
import { kennzahl } from './seite-team.js';

const nachname = (n) => String(n || '').trim().split(/\s+/).slice(-1)[0];
/** Nachnamen – bei gleichem Nachnamen (z. B. zwei Kröll) der volle Name. */
const kurzNamen = (namen) => namen.map((n) => (namen.filter((x) => nachname(x) === nachname(n)).length > 1 ? n : nachname(n)));
const liste = (namen, max = 6) => (namen.length > max ? `${namen.slice(0, max).join(', ')} und ${namen.length - max} weitere` : namen.join(', '));

/** Raster Spieler × Spiele: wer stand in der Startelf, wer kam rein, wer saß draußen. */
export function einsatzMatrix(av, { max = 10 } = {}) {
  const spalten = av.mit.slice(-max);
  const versatz = av.mit.length - spalten.length;
  const imFenster = new Map();
  spalten.forEach((x, j) => {
    for (const p of x.a.spieler) {
      const k = norm(p.name);
      const z = imFenster.get(k) || { start: 0, zellen: new Array(spalten.length).fill(null) };
      z.zellen[j] = p; if (p.start) z.start++;
      imFenster.set(k, z);
    }
  });
  const zeilen = av.spieler.filter((s) => imFenster.has(s.key)).map((s) => ({ s, ...imFenster.get(s.key) }))
    .sort((a, b) => b.start - a.start || b.s.minuten - a.s.minuten || b.s.kader - a.s.kader);

  const zelle = (p) => {
    if (!p) return h('td', { class: 'mx-zelle' }, h('span', { class: 'mx leer', 'aria-label': 'nicht im Kader' }));
    let cls = 'b', txt = '', titel = 'Im Kader, nicht eingesetzt';
    if (p.start) {
      cls = 's'; titel = 'Startelf';
      if (p.aus !== null && p.aus !== undefined) { txt = `${p.aus}'`; titel += `, ausgewechselt ${p.aus}. Minute`; }
      else if (p.minuten !== null) titel += ', durchgespielt';
    } else if (p.ein !== null && p.ein !== undefined) {
      cls = 'e'; txt = `${p.ein}'`; titel = `Eingewechselt ${p.ein}. Minute`;
    } else if (p.minuten === null) titel = 'Im Kader (Startelf-Eingabe ohne Spielbericht)';
    const karte = p.karten?.find((k) => k.typ !== 'GELB') || p.karten?.[0];
    const el = h('td', { class: 'mx-zelle' }, h('span', { class: `mx ${cls}`, 'aria-label': titel }, txt), karte ? h('i', { class: `mx-karte ${karte.typ === 'GELB' ? 'gelb' : 'rot'}`, 'aria-hidden': 'true' }) : null);
    tooltipAn(el, `${esc(titel)}${p.minuten ? `<br>${p.minuten} Minuten` : ''}${p.karten?.length ? `<br>${p.karten.map((k) => (k.typ === 'GELB' ? 'Gelb' : k.typ === 'GR' ? 'Gelb-Rot' : 'Rot')).join(', ')}` : ''}`);
    return el;
  };
  const kopf = h('tr', null, h('th', { class: 'mx-name' }, 'Spieler'),
    spalten.map((x) => {
      const t = x.t;
      const th = h('th', { class: 'mx-spiel' }, h('span', null, datum(t.datum, { jahr: false }).replace(/\.$/, '')), h('span', null, `${t.heim ? 'H' : 'A'} ${t.gegnerKurz}`), h('span', { class: `erg-chip ${t.erg}` }, `${t.tf}:${t.tg}`));
      tooltipAn(th, `${t.heim ? 'Heim' : 'Auswärts'} gegen ${esc(t.gegnerName)}<br>${datum(t.datum)} · ${t.tf}:${t.tg}<br>Quelle: ${x.a.quelle === 'bericht' ? 'Spielbericht' : 'eigene Eingabe'}`);
      return th;
    }),
    h('th', { class: 'r', title: 'Startelf-Einsätze in diesen Spielen' }, 'Start'),
    av.mitMinuten ? h('th', { class: 'r', title: 'Minuten aus Spielberichten (ganze Auswahl)' }, 'Min.') : null);
  const koerper = zeilen.map((z) => h('tr', null,
    h('th', { class: 'mx-name', scope: 'row' }, z.s.nr ? h('small', { class: 'gedaempft' }, `${z.s.nr} `) : null, z.s.name),
    z.zellen.map(zelle),
    h('td', { class: 'r' }, h('b', null, z.start)),
    av.mitMinuten ? h('td', { class: 'r' }, z.s.minSpiele ? zahl(z.s.minuten) : '–') : null));
  const fuss = h('tr', { class: 'mx-fuss' }, h('th', { class: 'mx-name', scope: 'row' }, 'Neu in der Startelf'),
    spalten.map((x, j) => {
      const a = av.aenderungen[versatz + j];
      if (!a) return h('td', { class: 'mx-zelle' }, h('span', { class: 'gedaempft' }, '·'));
      const td = h('td', { class: 'mx-zelle' }, h('b', null, a.rein.length));
      tooltipAn(td, a.rein.length ? `<b>Neu:</b> ${esc(a.rein.map(av.name).join(', '))}<br><b>Raus:</b> ${esc(a.raus.map(av.name).join(', '))}` : 'Gleiche Startelf wie im Spiel davor');
      return td;
    }), h('td'), av.mitMinuten ? h('td') : null);
  return h('div', null,
    h('div', { class: 'legende' },
      h('span', null, h('i', { class: 'mx s' }), 'Startelf'),
      h('span', null, h('i', { class: 'mx e' }), 'eingewechselt (Minute)'),
      h('span', null, h('i', { class: 'mx b' }), 'auf der Bank'),
      h('span', null, h('i', { class: 'mx-karte gelb', style: { position: 'static' } }), 'Karte')),
    h('div', { class: 'tabelle-wrap mx-wrap' }, h('table', { class: 'matrix' }, h('thead', null, kopf), h('tbody', null, koerper, fuss))));
}

/** ÖFB-Einsätze: immer verfügbar, auch ohne Spielberichte. */
export function oefbEinsaetzeKarte(M, key, { klasse = 's4', eigen = false } = {}) {
  const kader = [...(M.teams[key]?.kader || [])].filter((p) => p.einsaetze > 0).sort((a, b) => b.einsaetze - a.einsaetze || b.tore - a.tore);
  const sp = (M.tabellen.gesamt || []).find((z) => z.team === key)?.sp;
  if (!kader.length) return karte({ titel: 'Einsätze laut ÖFB', klasse }, h('p', { class: 'klein' }, 'Kein ÖFB-Kader lesbar.'));
  const fix = sp ? kader.filter((p) => p.einsaetze >= sp - 1) : [];
  return karte({ titel: 'Einsätze laut ÖFB', unter: `Ganze Saison${sp ? ` · ${sp} Ligaspiele` : ''} · zählt auch Kurzeinsätze`, klasse },
    rangliste(kader.slice(0, 14).map((p, i) => ({ name: `${p.name}${p.nr ? ` #${p.nr}` : ''}`, wert: p.einsaetze, rang: i + 1, tip: `<b>${esc(p.name)}</b><br>${p.einsaetze} Einsätze · ${p.tore} Tore${p.gelb ? ` · ${p.gelb} Gelb` : ''}` })), { max: sp || undefined }),
    bedeutung(fix.length ? `<strong>${fix.length} Spieler</strong> waren (fast) in jedem Spiel dabei: ${esc(liste(kurzNamen(fix.map((p) => p.name)), 8))}.${eigen ? '' : ' Das ist der Kern der Mannschaft.'}` : 'Kein Spieler war in (fast) jedem Spiel dabei – das Team wechselt viel.'));
}

/** Alle Karten zur Startelf-Auswertung eines Teams. */
export function startelfKarten(ctx, key, ts, { eigen = false, kurz = '' } = {}) {
  const M = ctx.M;
  const av = aufstellungsVerlauf(M, key, ts);
  const karten = [];
  if (!av.mit.length) {
    karten.push(karte({ titel: 'Startelf und Spielminuten', klasse: 's8' },
      leer(eigen ? 'Noch keine Aufstellungen erfasst' : 'Noch keine Spielberichte dieses Gegners',
        eigen ? 'Zwei Wege, beide freiwillig: Nach dem Spiel unter „Spiel erfassen“ bei „Wer war dabei?“ antippen, wer gespielt hat (10 Sekunden, mit Knopf „Aus Aufstellung übernehmen“). Oder den ÖFB-Spielbericht per Lesezeichen übernehmen – dann kommen auch Wechsel und Minuten dazu.'
          : 'Startelf, Wechsel und Minuten stehen nur im ÖFB-Spielbericht. Unten bei den letzten Spielen „Bericht öffnen“ und auf der ÖFB-Seite das Lesezeichen antippen – schon 3 Berichte zeigen, wie der Gegner aufstellt.',
        eigen ? h('a', { class: 'knopf', href: '#/erfassen' }, icon('erfassen'), 'Spiel erfassen') : null)));
    return { av, karten };
  }

  // ---------- Stabilität ----------
  const letzte = av.aenderungen[av.aenderungen.length - 1];
  const letztesSpiel = av.mit[av.mit.length - 1].t;
  const s = av.schnitt;
  let text = `${av.mit.length} ${av.mit.length === 1 ? 'Spiel' : 'Spiele'} mit bekannter Startelf${av.ausBericht && av.ausEingabe ? ` (${av.ausBericht} aus Spielberichten, ${av.ausEingabe} selbst erfasst)` : av.ausBericht ? ' aus Spielberichten' : ' (selbst erfasst)'}. `;
  if (av.vergleiche) text += `${av.gleich ? `<strong>${av.gleich}×</strong> genau dieselbe Startelf wie im Spiel davor, ` : 'Nie zweimal hintereinander dieselbe Startelf, '}im Schnitt <strong>${zahl(s, 1)} neue Spieler</strong> pro Spiel. `;
  if (av.immer.length) text += `Immer in der Startelf: ${esc(liste(av.immer.map((p) => p.name)))}. `;
  if (letzte) text += letzte.rein.length ? `Zuletzt (${esc(letztesSpiel.gegnerKurz)}) neu dabei: <strong>${esc(letzte.rein.map(av.name).join(', '))}</strong>; raus: ${esc(letzte.raus.map(av.name).join(', '))}.` : `Zuletzt (${esc(letztesSpiel.gegnerKurz)}) unverändert.`;
  let tun;
  if (s === null) tun = eigen ? 'Nach ein paar weiteren Spielen zeigt sich hier, wie eingespielt die Startelf ist.' : 'Ein Bericht mehr, und das Dashboard sieht, ob der Gegner rotiert.';
  else if (eigen) tun = s >= 3 ? 'Viel Rotation – das kostet Eingespieltheit. Eine feste Achse bestimmen (Tor, Innenverteidigung, zentrales Mittelfeld, Sturmspitze) und nur drumherum wechseln.'
    : s <= 1 ? 'Sehr stabile Startelf – gut für Abläufe. Die Spieler dahinter mit Einsatzzeit und klarer Rolle bei Laune halten.' : 'Gesunde Mischung aus festem Kern und Wechseln.';
  else tun = s <= 1.2 ? `${kurz} spielt fast immer mit derselben Elf – die wahrscheinliche Startelf unten trifft mit hoher Sicherheit zu. Gegen die Schlüsselspieler gezielt planen.`
    : s >= 3 ? `${kurz} rotiert stark – auf Spielprinzipien vorbereiten, nicht auf einzelne Spieler.` : `${kurz} hat einen festen Kern mit 1–2 Wechseln pro Spiel.`;
  karten.push(karte({ titel: eigen ? 'Wie eingespielt ist die Startelf?' : 'Wie stellt der Gegner auf?', klasse: 's4' },
    h('div', { class: 'kennzahlen' },
      kennzahl('Neue pro Spiel', s === null ? '–' : zahl(s, 1), 'Ø Wechsel in der Startelf'),
      kennzahl('Immer dabei', av.mit.length >= 3 ? av.immer.length : '–', `von ${av.mit.length} Spielen in der Startelf`)),
    bedeutung(text),
    fuerTraining(esc(tun))));

  // ---------- Wahrscheinliche Startelf (Gegner) ----------
  if (!eigen && av.wahrscheinlich.length) {
    karten.push(karte({ titel: 'Wahrscheinliche Startelf', unter: 'Die Spieler mit den meisten Startelf-Einsätzen der letzten 5 bekannten Spiele', klasse: 's4' },
      h('ol', { class: 'liste-einfach elf' }, av.wahrscheinlich.map((p) => h('li', null, h('b', null, `${p.nr ? `#${p.nr} ` : ''}${p.name}`), h('small', { class: 'gedaempft' }, ` ${p.start5}× in den letzten ${Math.min(5, av.mit.length)}${p.minSpiele ? ` · ${zahl(p.minuten)} Min.` : ''}`)))),
      av.mit.length < 3 ? h('p', { class: 'infobox warn' }, `Erst ${av.mit.length} Bericht(e) – noch unsicher.`) : null));
  }

  // ---------- Minuten / Startelf-Einsätze ----------
  const nachMin = av.mitMinuten;
  const top = [...av.spieler].sort((a, b) => (nachMin ? b.minuten - a.minuten : 0) || b.start - a.start || b.kader - a.kader).slice(0, 12);
  const maxMin = av.mit.filter((x) => x.a.quelle === 'bericht').length * 90;
  karten.push(karte({ titel: nachMin ? 'Meiste Spielminuten' : 'Meiste Startelf-Einsätze', unter: nachMin ? `Aus ${av.ausBericht} Spielbericht(en) · höchstens ${maxMin} Minuten möglich` : `Aus ${av.mit.length} erfassten Spielen (Minuten gibt es nur mit Spielbericht)`, klasse: 's4' },
    rangliste(top.map((p, i) => ({ name: p.name, wert: nachMin ? p.minuten : p.start, rang: i + 1, tip: `<b>${esc(p.name)}</b><br>${p.start}× Startelf · ${p.ein}× eingewechselt · ${p.bank}× nur Bank${p.minSpiele ? `<br>${p.minuten} Minuten (Ø ${zahl(p.minuten / Math.max(1, p.start + p.ein), 0)} pro Einsatz)` : ''}` })),
    { text: (z) => (nachMin ? `${zahl(z.wert)}'` : `${z.wert}×`), max: nachMin ? maxMin : av.mit.length }),
    bedeutung(nachMin && top[0] ? `Am meisten gespielt: <strong>${esc(top[0].name)}</strong> mit ${zahl(top[0].minuten)} von ${maxMin} möglichen Minuten.` : top[0] ? `Am häufigsten in der Startelf: <strong>${esc(top[0].name)}</strong> (${top[0].start} von ${av.mit.length}).` : '')));

  // ---------- Matrix ----------
  karten.push(karte({ titel: 'Startelf Spiel für Spiel', unter: `Letzte ${Math.min(10, av.mit.length)} Spiele mit bekannter Aufstellung · älteste links`, klasse: 's12' },
    einsatzMatrix(av, { max: 10 }),
    bedeutung('Jede Zeile ein Spieler, jede Spalte ein Spiel. Dunkles Kästchen = Startelf (Zahl = Minute der Auswechslung), helles Kästchen = eingewechselt, Strich = nur auf der Bank. Die letzte Zeile zählt die Neuen in der Startelf gegenüber dem Spiel davor – antippen zeigt die Namen.')));
  return { av, karten };
}
