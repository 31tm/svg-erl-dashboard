// Liga-Vergleich, Reiter „Tabellenverlauf“: Platz nach jedem Spieltag, die Tabelle zu jedem Spieltag
// und Erls Weg durch die Saison. Die Tabellen werden aus den Ligaergebnissen nachgerechnet.
import { h, karte, bedeutung, esc, datum, sortierTabelle, leer } from './ui.js';
import { tabellenVerlauf, verlaufVon, naechstesSpiel } from './analyse.js';
import { platzChart } from './charts.js';
import { kennzahl, ergChip } from './seite-team.js';

const P = (n) => (Math.abs(n) === 1 ? 'Punkt' : 'Punkte');

/** „11.–12.09.“ bzw. „30.09.–02.10.“ bzw. „12.09.“ */
function zeitraum(von, bis) {
  const a = datum(von, { jahr: false }), b = datum(bis, { jahr: false });
  if (a === b) return a;
  return a.slice(3) === b.slice(3) ? `${a.slice(0, 3)}–${b}` : `${a}–${b}`;
}
function pfeil(v, { leerText = '–' } = {}) {
  if (v > 0) return h('span', { class: 'plus', title: `${v} ${v === 1 ? 'Platz' : 'Plätze'} besser` }, `▲${v}`);
  if (v < 0) return h('span', { class: 'minus', title: `${-v} ${v === -1 ? 'Platz' : 'Plätze'} schlechter` }, `▼${-v}`);
  return h('span', { class: 'gedaempft' }, leerText);
}
const pfeilText = (v) => (v > 0 ? ` ▲${v}` : v < 0 ? ` ▼${-v}` : '');

export function verlaufKarten(ctx) {
  const M = ctx.M, ich = M.ich;
  const V = tabellenVerlauf(M);
  if (!V || !V.tage.length) {
    return [karte({ titel: 'Tabellenverlauf', klasse: 's12' }, leer('Noch keine Spieltage', 'Sobald die ersten Ligaspiele gespielt sind, erscheint hier der Verlauf.'))];
  }
  const N = V.tage.length;
  const anzahl = V.teams.length;
  const abstieg = Math.max(0, Math.min(anzahl - 1, M.einst.abstiegsplaetze ?? 2));
  const ersterAbstieg = anzahl - abstieg + 1;
  const name = (k) => V.namen[k] || k;
  const ichName = M.meta.anzeigeName || name(ich);

  // Vergleichsteam: gewählt, sonst der nächste Gegner, sonst das Team direkt vor uns
  const ns = naechstesSpiel(M, ich);
  const nsGegner = ns ? (ns.heim === ich ? ns.gast : ns.heim) : null;
  const letzteTab = V.tage[N - 1].tabelle;
  let vergleich = sessionStorage.getItem('svgerl.verlaufVergleich');
  if (vergleich === null) {
    const i = letzteTab.findIndex((z) => z.team === ich);
    vergleich = V.teams.includes(nsGegner) ? nsGegner : (letzteTab[i - 1] || letzteTab[i + 1])?.team || '';
  }
  if (vergleich && (!V.teams.includes(vergleich) || vergleich === ich)) vergleich = '';

  // Gewählter Spieltag für die Tabelle (gilt nur, solange keine neuen Spieltage dazukommen)
  const gemerkt = (sessionStorage.getItem('svgerl.verlaufTag') || '').split('/').map(Number);
  let gewaehlt = gemerkt[1] === N && gemerkt[0] >= 1 && gemerkt[0] <= N ? gemerkt[0] : N;

  const wir = verlaufVon(V, ich);
  const sie = vergleich ? verlaufVon(V, vergleich) : null;
  // Punkte-Vorsprung (+) auf den ersten Abstiegsplatz, im Abstieg Rückstand (−) auf den rettenden Platz
  const abstandZone = (t, key) => {
    if (!abstieg) return null;
    const i = t.tabelle.findIndex((z) => z.team === key);
    const z = t.tabelle[i];
    return i < ersterAbstieg - 1 ? z.pkt - t.tabelle[ersterAbstieg - 1].pkt : z.pkt - t.tabelle[ersterAbstieg - 2].pkt;
  };
  const abstandText = (a) => (a > 0 ? `${a} ${P(a)} Vorsprung` : a < 0 ? `${-a} ${P(a)} Rückstand` : 'punktgleich');

  // ---------- Karte 1: Platz nach jedem Spieltag ----------
  const spielKurz = (v, nr) => v[nr - 1].spiele.map((s) => `${s.heim ? 'gegen' : 'bei'} ${esc(s.gegnerKurz)} ${s.tf}:${s.tg}`).join(', ') || 'spielfrei';
  const tip = (nr) => {
    const t = V.tage[nr - 1];
    const zeile = (v, key) => { const p = v[nr - 1]; return `<b>${esc(name(key))}: Platz ${p.rang}</b> · ${p.pkt} Pkt.${pfeilText(p.veraenderung)}<br><span class="gedaempft">${spielKurz(v, nr)}</span>`; };
    return `<b>Spieltag ${nr}</b> · ${zeitraum(t.von, t.bis)}<br>${zeile(wir, ich)}${sie ? `<br>${zeile(sie, vergleich)}` : ''}<br><span class="gedaempft">Antippen zeigt die Tabelle dieses Spieltags</span>`;
  };
  const reihen = [{ name: ichName, farbe: 'var(--erl)', hervor: true, punkte: wir.map((p) => ({ nr: p.nr, rang: p.rang, frei: !p.spiele.length })) }];
  if (sie) reihen.push({ name: name(vergleich), farbe: 'var(--info)', punkte: sie.map((p) => ({ nr: p.nr, rang: p.rang, frei: !p.spiele.length })) });
  const andere = V.teams.filter((k) => k !== ich && k !== vergleich).map((k) => ({ name: name(k), punkte: verlaufVon(V, k).map((p) => ({ nr: p.nr, rang: p.rang })) }));
  let tabKarte = null;
  const zeigeTag = (nr) => {
    if (nr < 1 || nr > N) return;
    gewaehlt = nr;
    sessionStorage.setItem('svgerl.verlaufTag', `${nr}/${N}`);
    const neu = tabelleKarte(nr);
    tabKarte.replaceWith(neu);
    tabKarte = neu;
    chart.markiere(nr);
  };
  const chart = platzChart({
    reihen, andere, anzahl, abstieg, tip, aktiv: gewaehlt, onWahl: zeigeTag,
    tage: V.tage.map((t) => ({ nr: t.nr, text: zeitraum(t.von, t.bis) })),
  });

  const jetzt = wir[N - 1];
  const best = wir.reduce((a, p) => (p.rang < a.rang ? p : a));
  const schlecht = wir.reduce((a, p) => (p.rang >= a.rang ? p : a));
  const imAbstieg = abstieg ? wir.filter((p) => p.rang >= ersterAbstieg).length : 0;
  const kz = h('div', { class: 'kennzahlen' },
    kennzahl('Jetzt', `${jetzt.rang}.`, N > 1 ? (jetzt.veraenderung ? h('span', { class: jetzt.veraenderung > 0 ? 'plus' : 'minus' }, `${jetzt.veraenderung > 0 ? '▲' : '▼'} ${Math.abs(jetzt.veraenderung)} seit Spieltag ${N - 1}`) : `unverändert seit Spieltag ${N - 1}`) : null, { klein: `von ${anzahl}` }),
    kennzahl('Bester Platz', `${best.rang}.`, `nach Spieltag ${best.nr}`),
    kennzahl('Schlechtester Platz', `${schlecht.rang}.`, `nach Spieltag ${schlecht.nr}`),
    abstieg ? kennzahl('Auf Abstiegsplatz', `${imAbstieg}×`, `von ${N} Spieltagen`) : null);

  // Klartext: letzte Spieltage, Tabellenhälfte, Abstand zur Zone, nächstes Spiel
  const k = Math.min(5, N - 1);
  const saetze = [];
  if (k >= 1) {
    const vor = wir[N - 1 - k];
    const pkt = jetzt.pkt - vor.pkt;
    const weg = jetzt.rang < vor.rang ? `kletterte von Platz ${vor.rang} auf Platz ${jetzt.rang}` : jetzt.rang > vor.rang ? `rutschte von Platz ${vor.rang} auf Platz ${jetzt.rang}` : `blieb auf Platz ${jetzt.rang}`;
    saetze.push(`In den letzten ${k} Spieltagen holte ${esc(ichName)} <strong>${pkt} ${P(pkt)}</strong> und ${weg}.`);
  }
  const haelfte = Math.ceil(anzahl / 2);
  if (jetzt.rang > haelfte) {
    let i = N - 1;
    while (i > 0 && wir[i - 1].rang > haelfte) i--;
    if (i === 0) saetze.push(`${esc(ichName)} stand bisher nach jedem Spieltag in der unteren Tabellenhälfte.`);
    else if (i < N - 1) saetze.push(`Seit Spieltag ${wir[i].nr} steht ${esc(ichName)} durchgehend in der unteren Tabellenhälfte.`);
  } else if (jetzt.rang <= 3) {
    saetze.push(`${esc(ichName)} steht in der Spitzengruppe.`);
  }
  if (abstieg && k >= 1) {
    const aJ = abstandZone(V.tage[N - 1], ich), aV = abstandZone(V.tage[N - 1 - k], ich);
    saetze.push(`Abstand zu den Abstiegsplätzen: jetzt <strong>${abstandText(aJ)}</strong>, vor ${k} Spieltagen ${abstandText(aV)}.`);
  }
  let duell = null;
  if (nsGegner && V.teams.includes(nsGegner)) {
    const zG = letzteTab.find((z) => z.team === nsGegner), zW = letzteTab.find((z) => z.team === ich);
    const d = zG.pkt - zW.pkt;
    if (Math.abs(zG.rang - zW.rang) <= 4) {
      const G = esc(name(nsGegner));
      const jetztText = d > 0 ? `${d} ${P(d)} vor uns` : d < 0 ? `${-d} ${P(d)} hinter uns` : 'punktgleich mit uns';
      const danach = (x) => (x > 0 ? `${x} ${P(x)} Rückstand` : x < 0 ? `${-x} ${P(x)} Vorsprung` : 'Punktgleichheit');
      duell = bedeutung(`<strong>Nächstes Spiel ist ein direktes Duell:</strong> ${G} steht auf Platz ${zG.rang}, ${jetztText}. Mit einem Sieg hätten wir danach ${danach(d - 3)}, bei einer Niederlage ${danach(d + 3)}.`);
    }
  }
  const auswahl = h('select', {
    'aria-label': 'Vergleich mit',
    onchange: (e) => { sessionStorage.setItem('svgerl.verlaufVergleich', e.target.value); ctx.render(); },
  },
  h('option', { value: '', selected: !vergleich }, 'Kein Vergleich'),
  letzteTab.filter((z) => z.team !== ich).map((z) => h('option', { value: z.team, selected: z.team === vergleich }, `Vergleich: ${name(z.team)}${z.team === nsGegner ? ' (nächster Gegner)' : ''}`)));

  const hinweis = [
    'Spieltag = Spiele an aufeinanderfolgenden Tagen (meist Freitag und Samstag). Einzelne Nachtragsspiele zählen zum nächsten Spieltag.',
    'Die Tabellen sind aus den Ergebnissen nachgerechnet; bei Punktgleichheit entscheidet hier die Tordifferenz, dann die Zahl der Tore.',
  ];
  if (V.fehlendeSpiele > 0) {
    hinweis.push(`${V.fehlendeSpiele === 1 ? 'Ein Spiel' : `${V.fehlendeSpiele} Spiele`} zwischen ${V.abweichung.map((a) => esc(a.name)).join(', ')} bietet der ÖFB nicht lesbar an. Für diese Teams kann der Verlauf um einen Platz abweichen. Die offizielle Tabelle steht im Reiter „Tabelle“.`);
  }
  const karte1 = karte({ titel: 'Tabellenplatz nach jedem Spieltag', unter: 'Platz 1 oben · einen Spieltag antippen zeigt darunter die Tabelle von damals', klasse: 's12', aktionen: [auswahl] },
    kz, chart, bedeutung(saetze.join(' ')), duell,
    h('p', { class: 'klein gedaempft', style: { marginTop: '10px' } }, hinweis.join(' ')));

  // ---------- Karte 2: Tabelle nach Spieltag X ----------
  function tabelleKarte(nr) {
    const t = V.tage[nr - 1];
    const auswahlTag = h('select', { 'aria-label': 'Spieltag wählen', onchange: (e) => zeigeTag(Number(e.target.value)) },
      V.tage.map((x) => h('option', { value: x.nr, selected: x.nr === nr }, `Spieltag ${x.nr} · ${zeitraum(x.von, x.bis)}`)));
    const steuerung = h('div', { class: 'spieltag-wahl' },
      h('button', { type: 'button', class: 'knopf knopf-klein', disabled: nr <= 1, 'aria-label': 'Spieltag davor', title: 'Spieltag davor', onclick: () => zeigeTag(nr - 1) }, '‹'),
      auswahlTag,
      h('button', { type: 'button', class: 'knopf knopf-klein', disabled: nr >= N, 'aria-label': 'Spieltag danach', title: 'Spieltag danach', onclick: () => zeigeTag(nr + 1) }, '›'));
    const zeilen = t.tabelle.map((z, i) => h('tr', {
      class: [z.team === ich ? 'erl' : '', z.team === vergleich ? 'vergleich' : '', abstieg && i >= ersterAbstieg - 1 ? 'abstieg' : '', abstieg && i === ersterAbstieg - 2 ? 'zone-linie' : ''].filter(Boolean).join(' ') || null,
    },
    h('td', { class: 'r' }, z.rang),
    h('td', { class: 'c' }, nr > 1 ? pfeil(z.veraenderung) : ''),
    h('td', null, h('a', { href: z.team === ich ? '#/team' : `#/gegner/${encodeURIComponent(z.team)}`, style: { color: 'inherit', textDecoration: 'none' } }, name(z.team))),
    h('td', { class: 'r' }, z.sp), h('td', { class: 'r' }, z.s), h('td', { class: 'r' }, z.u), h('td', { class: 'r' }, z.n),
    h('td', { class: 'r' }, `${z.tore}:${z.gegentore}`), h('td', { class: 'r' }, z.diff > 0 ? `+${z.diff}` : z.diff), h('td', { class: 'r' }, h('b', null, z.pkt))));
    const tabelle = h('div', { class: 'tabelle-wrap' }, h('table', null,
      h('thead', null, h('tr', null, h('th', { class: 'r' }, '#'), h('th', { class: 'c', title: 'Plätze gewonnen oder verloren seit dem Spieltag davor' }, '±'), h('th', null, 'Team'),
        h('th', { class: 'r' }, 'Sp'), h('th', { class: 'r' }, 'S'), h('th', { class: 'r' }, 'U'), h('th', { class: 'r' }, 'N'), h('th', { class: 'r' }, 'Tore'), h('th', { class: 'r' }, '+/−'), h('th', { class: 'r' }, 'Pkt'))),
      h('tbody', null, zeilen)));
    const frei = V.teams.filter((key) => !t.spiele.some((s) => s.heim === key || s.gast === key));
    const spiele = h('div', { class: 'spieltag-spiele' },
      h('h3', null, `Spiele an Spieltag ${nr}`),
      h('ul', null, t.spiele.map((s) => h('li', { class: s.heim === ich || s.gast === ich ? 'erl' : null },
        h('span', { class: 'paarung' }, `${name(s.heim)} – ${name(s.gast)}`),
        h('b', { class: 'ergebnis' }, `${s.tore[0]}:${s.tore[1]}`),
        h('span', { class: 'klein gedaempft' }, datum(s.datum, { jahr: false }))))),
      frei.length ? h('p', { class: 'klein gedaempft' }, `Spielfrei: ${frei.map(name).join(', ')}`) : null);
    return karte({ titel: `Tabelle nach Spieltag ${nr}`, unter: `${zeitraum(t.von, t.bis)} · ${t.spiele.length} Spiele · ▲▼ = Plätze seit dem Spieltag davor`, klasse: 's12', aktionen: [steuerung] },
      h('div', { class: 'spieltag-raster' }, tabelle, spiele));
  }
  tabKarte = tabelleKarte(gewaehlt);

  // ---------- Karte 3: Erl Spieltag für Spieltag ----------
  const erlZeilen = wir.map((p) => ({ ...p, abstand: abstandZone(V.tage[p.nr - 1], ich) }));
  const karte3 = karte({ titel: `${ichName} Spieltag für Spieltag`, unter: 'Ergebnis, Punkte und Platz nach jedem Spieltag · Spalten antippen zum Sortieren', klasse: 's12' },
    sortierTabelle([
      { key: 'nr', titel: 'Spieltag', r: true },
      { key: 'datum', titel: 'Datum', wert: (z) => z.spiele[0]?.datum || z.von, zelle: (z) => datum(z.spiele[0]?.datum || z.von, { jahr: false }) },
      { key: 'spiel', titel: 'Spiel', sortierbar: false, zelle: (z) => (z.spiele.length ? z.spiele.map((s) => `${s.heim ? 'gegen' : 'bei'} ${s.gegnerKurz}`).join(' · ') : h('span', { class: 'gedaempft' }, 'spielfrei')) },
      { key: 'erg', titel: 'Erg.', c: true, sortierbar: false, zelle: (z) => (z.spiele.length ? h('span', { class: 'form', style: { gap: '4px' } }, z.spiele.map((s) => ergChip(s))) : '–') },
      { key: 'pkt', titel: 'Punkte', r: true, titelLang: 'Punkte insgesamt nach diesem Spieltag' },
      { key: 'rang', titel: 'Platz', r: true, zelle: (z) => h('b', null, `${z.rang}.`) },
      { key: 'veraenderung', titel: '±', c: true, titelLang: 'Plätze seit dem Spieltag davor', zelle: (z) => (z.nr > 1 ? pfeil(z.veraenderung) : '') },
      abstieg ? { key: 'abstand', titel: 'Abstand Abstieg', r: true, titelLang: 'Punkte Vorsprung auf den ersten Abstiegsplatz (minus = Rückstand auf den rettenden Platz)', zelle: (z) => h('span', { class: z.abstand < 0 ? 'minus' : null }, z.abstand > 0 ? `+${z.abstand}` : z.abstand < 0 ? `−${-z.abstand}` : '0') } : null,
    ].filter(Boolean), erlZeilen, { start: 'nr', absteigend: false, zeilenKlasse: (z) => (abstieg && z.rang >= ersterAbstieg ? 'abstieg' : null) }));

  return [karte1, tabKarte, karte3];
}
