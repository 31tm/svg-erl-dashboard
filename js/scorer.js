// Scorer-Tabelle (Tore + Vorlagen) und schnelles Nachtragen der Vorlagen für die ganze Saison.
// Vorlagen speichert das Dashboard pro Tor unter `tor|…` (dieselben Einträge wie unter „Spiel erfassen“),
// mit Trainer-Team werden sie automatisch geteilt.
import { h, karte, bedeutung, fuerTraining, esc, datum, wochentag, leer, sortierTabelle, schalter, toast } from './ui.js';
import { teamSpiele, torSchluessel, spielerTabelle, einsaetze } from './analyse.js';
import { lies, schreib } from './speicher.js';
import { norm } from './daten.js';
import { kennzahl } from './seite-team.js';
import { filterText } from './filter.js';

export const OHNE = '__ohne';

/** Vorlage eines Tores: {status: 'vorlage'|'ohne'|'offen', name?, auto?} */
export function vorlageVon(spielId, e, tore) {
  const v = lies(torSchluessel(spielId, e, tore), null) || {};
  if (v.vorlage) return { status: 'vorlage', name: v.vorlage };
  if (v.keineVorlage) return { status: 'ohne' };
  if (e.elfmeter) return { status: 'ohne', auto: true };
  return { status: 'offen' };
}

/** Vorlage eines Tores speichern. wert: Spielername, OHNE oder '' (= offen). */
export function vorlageSpeichern(spielId, e, tore, wert, fuer = true) {
  const sk = torSchluessel(spielId, e, tore);
  const alt = lies(sk, null) || {};
  schreib(sk, { ...alt, vorlage: wert && wert !== OHNE ? wert : null, keineVorlage: wert === OHNE ? true : null, spieler: e.spieler, min: e.min, fuer });
}

const nachname = (n) => String(n || '').trim().split(/\s+/).slice(-1)[0];

export function scorerDaten(M, key, filter) {
  const f = { ...filter, ausreisser: true };
  const ts = teamSpiele(M, key, f);
  const st = spielerTabelle(M, key, f);
  const stMap = new Map(st.zeilen.map((z) => [norm(z.name), z]));
  const kader = M.teams[key]?.kader || [];
  const zeilen = new Map();
  const z = (name) => {
    const k = norm(name);
    if (!zeilen.has(k)) {
      const p = kader.find((x) => norm(x.name) === k);
      const s = stMap.get(k);
      zeilen.set(k, { name: p?.name || name, nr: p?.nr || null, pos: p?.pos || '', tore: 0, vorlagen: 0, elfmeter: 0, einsaetzeKader: p?.einsaetze ?? null, berichtSpiele: s?.berichtSpiele || 0, minuten: s?.minuten || 0, nichtImKader: !p });
    }
    return zeilen.get(k);
  };
  const tore = [];
  const duos = new Map();
  let eigentore = 0, ohneName = 0;
  for (const t of ts) {
    const evs = t.spiel.ereignisse || [];
    for (const e of evs) {
      if (e.team !== t.seite) continue;
      if (e.eigentor) { eigentore++; continue; }
      if (!e.spieler) { ohneName++; continue; }
      const r = z(e.spieler);
      r.tore++; if (e.elfmeter) r.elfmeter++;
      const vl = vorlageVon(t.id, e, evs);
      if (vl.status === 'vorlage') {
        z(vl.name).vorlagen++;
        const dk = `${norm(vl.name)}>${norm(e.spieler)}`;
        const d = duos.get(dk) || { von: z(vl.name).name, zu: r.name, n: 0 };
        d.n++; duos.set(dk, d);
      }
      tore.push({ t, e, evs, vl });
    }
  }
  const liste = [...zeilen.values()].filter((r) => r.tore || r.vorlagen).map((r) => ({ ...r, punkte: r.tore + r.vorlagen }));
  liste.sort((a, b) => b.punkte - a.punkte || b.tore - a.tore || a.name.localeCompare(b.name, 'de'));
  let rang = 0, vorher = null;
  liste.forEach((r, i) => { const s = `${r.punkte}|${r.tore}`; if (s !== vorher) rang = i + 1; r.rang = rang; vorher = s; });
  const offen = tore.filter((x) => x.vl.status === 'offen').length;
  const mitVorlage = tore.filter((x) => x.vl.status === 'vorlage').length;
  return { ts, liste, tore, offen, mitVorlage, eigentore, ohneName, duos: [...duos.values()].sort((a, b) => b.n - a.n), berichte: st.berichte, spiele: ts.length };
}

/** Auswahlliste „Vorlage von …“ für ein Tor. */
function vorlageAuswahl(M, ich, t, e, vl, onWahl) {
  const kader = (M.teams[ich]?.kader || []);
  // Mit Spielbericht: wer beim Tor auf dem Platz stand (Startelf/Einwechslung bis Auswechslung), sonst alle Eingesetzten.
  const m = e.basis ?? null;
  const dabei = [...einsaetze(t.details, t.seite).values()].filter((p) => p.von !== null && p.von !== undefined);
  const aufPlatz = m === null ? dabei : dabei.filter((p) => p.von <= m && (p.bis ?? 90) >= m);
  const imSpiel = aufPlatz.map((p) => p.name).sort((x, y) => nachname(x).localeCompare(nachname(y), 'de'));
  const imSpielN = new Set(imSpiel.map(norm));
  const andere = kader.filter((p) => !imSpielN.has(norm(p.name)) && norm(p.name) !== norm(e.spieler))
    .sort((a, b) => (b.einsaetze || 0) - (a.einsaetze || 0) || nachname(a.name).localeCompare(nachname(b.name), 'de'));
  const opt = (n) => h('option', { value: n, selected: vl.status === 'vorlage' && norm(vl.name) === norm(n) }, n);
  const bekannt = vl.status === 'vorlage' && ![...imSpiel, ...kader.map((p) => p.name)].some((n) => norm(n) === norm(vl.name));
  const sel = h('select', { 'aria-label': `Vorlage zum Tor von ${e.spieler} (${e.min || '?'}. Minute)`, class: `vl-wahl ${vl.status}`, onchange: () => onWahl(sel.value) },
    h('option', { value: '', selected: vl.status === 'offen' }, '– noch offen –'),
    h('option', { value: OHNE, selected: vl.status === 'ohne' }, e.elfmeter ? 'Ohne Vorlage (Elfmeter)' : 'Ohne Vorlage (Einzelaktion, direkter Standard …)'),
    imSpiel.length ? h('optgroup', { label: m === null ? 'In diesem Spiel eingesetzt' : `Beim Tor auf dem Platz (${e.min}.)` }, imSpiel.filter((n) => norm(n) !== norm(e.spieler)).map(opt)) : null,
    andere.length ? h('optgroup', { label: imSpiel.length ? 'Weitere Spieler im Kader' : 'Kader (meiste Einsätze zuerst)' }, andere.map((p) => opt(p.name))) : null,
    bekannt ? h('optgroup', { label: 'Bisher eingetragen' }, opt(vl.name)) : null);
  return sel;
}

// Tore, die in dieser Sitzung bearbeitet wurden, bleiben in „nur offene“ sichtbar (sonst springt die Liste weg).
const geradeBearbeitet = new Set();

export function scorerReiter(ctx, neuZeichnen) {
  const M = ctx.M, ich = M.ich, f = ctx.filter;
  const d = scorerDaten(M, ich, f);
  const karten = [];
  const saison = f.zeitraum === 'saison';
  const ftext = filterText({ ...f, ausreisser: true });

  if (!d.tore.length && !d.eigentore) {
    karten.push(karte({ titel: 'Scorer-Tabelle', unter: ftext, klasse: 's12' }, leer('Noch keine eigenen Tore', 'In diesem Zeitraum hat die Mannschaft noch kein Tor erzielt.')));
    return karten;
  }

  // ---------- Auf einen Blick ----------
  const top = d.liste[0];
  const spitze = d.liste.filter((r) => r.rang === 1);
  const topV = [...d.liste].sort((a, b) => b.vorlagen - a.vorlagen || b.punkte - a.punkte)[0];
  const quote = d.tore.length ? (d.tore.length - d.offen) / d.tore.length : 1;
  karten.push(h('div', { class: 'kennzahlen s12' },
    kennzahl('Tore', d.tore.length + d.eigentore, `${d.liste.filter((r) => r.tore).length} verschiedene Torschützen${d.eigentore ? ` · ${d.eigentore} Eigentor${d.eigentore === 1 ? '' : 'e'} des Gegners` : ''}`),
    kennzahl('Vorlagen eingetragen', `${d.tore.length - d.offen}`, `von ${d.tore.length} Toren${d.offen ? ` · ${d.offen} noch offen` : ' · vollständig ✓'}`, { klasse: d.offen ? 'sc-offen' : '' }),
    top ? kennzahl(spitze.length > 1 ? 'Beste Scorer' : 'Bester Scorer', spitze.length > 3 ? `${spitze.length} Spieler` : spitze.map((r) => (spitze.length > 1 ? nachname(r.name) : r.name)).join(', '), `je ${top.punkte} Punkte (${top.tore} Tore, ${top.vorlagen} Vorlagen)`.replace(/^je /, spitze.length > 1 ? 'je ' : ''), { klasse: 'name' }) : null,
    topV && topV.vorlagen ? kennzahl('Meiste Vorlagen', topV.name, `${topV.vorlagen} Vorlage${topV.vorlagen === 1 ? '' : 'n'}`, { klasse: 'name' }) : kennzahl('Meiste Vorlagen', '–', 'noch keine Vorlage eingetragen')));

  // ---------- Scorer-Tabelle ----------
  const alleBerichte = d.berichte > 0 && d.berichte === d.spiele;
  const maxP = Math.max(1, ...d.liste.map((r) => r.punkte));
  const spalten = [
    { key: 'rang', titel: 'Pl.', r: true, sortierbar: false, wert: (r) => r.rang, zelle: (r) => `${r.rang}.` },
    { key: 'name', titel: 'Spieler', wert: (r) => r.name, zelle: (r) => h('span', { class: 'sc-name' }, r.nr ? h('span', { class: 'gedaempft sc-nr' }, `#${r.nr} `) : null, r.name, r.nichtImKader ? h('span', { class: 'pille', title: 'Nicht (mehr) im ÖFB-Kader' }, 'nicht im Kader') : null) },
    { key: 'punkte', titel: 'Scorer', r: true, wert: (r) => r.punkte + r.tore / 1000, zelle: (r) => h('b', null, r.punkte), titelLang: 'Scorerpunkte = Tore + Vorlagen' },
    { key: 'tore', titel: 'Tore', r: true, wert: (r) => r.tore, zelle: (r) => (r.elfmeter ? h('span', { title: `davon ${r.elfmeter} Elfmeter` }, r.tore, h('small', { class: 'gedaempft' }, ` (${r.elfmeter} E)`)) : String(r.tore)) },
    { key: 'vorlagen', titel: 'Vorl.', r: true, wert: (r) => r.vorlagen, titelLang: 'Torvorlagen (selbst eingetragen)' },
    { key: 'balken', titel: '', sortierbar: false, zelle: (r) => h('span', { class: 'sc-balken', 'aria-hidden': 'true', style: { width: `${(r.punkte / maxP) * 100}%` } },
      r.tore ? h('i', { class: 'sc-t', style: { flexGrow: r.tore } }) : null, r.vorlagen ? h('i', { class: 'sc-v', style: { flexGrow: r.vorlagen } }) : null) },
    { key: 'einsaetze', titel: 'Spiele', r: true, wert: (r) => (saison && f.wettbewerb === 'liga' ? r.einsaetzeKader : r.berichtSpiele || null), titelLang: saison && f.wettbewerb === 'liga' ? 'Einsätze laut ÖFB-Kader' : 'Einsätze laut übernommenen Spielberichten' },
    alleBerichte ? { key: 'minProPunkt', titel: 'Min./Pkt.', r: true, wert: (r) => (r.punkte && r.minuten ? Math.round(r.minuten / r.punkte) : null), zelle: (r) => (r.punkte && r.minuten ? String(Math.round(r.minuten / r.punkte)) : '–'), titelLang: 'Spielminuten je Scorerpunkt (kleiner = öfter beteiligt)' } : null,
  ].filter(Boolean);
  const tabelle = sortierTabelle(spalten, d.liste, { start: 'punkte', zeilenKlasse: (r) => (r.nichtImKader ? 'gedaempft' : '') });
  const legende = h('div', { class: 'sc-legende', 'aria-hidden': 'true' }, h('span', null, h('i', { class: 'sc-t' }), 'Tore'), h('span', null, h('i', { class: 'sc-v' }), 'Vorlagen'));
  const viele = top && top.punkte >= 3 && d.liste.filter((r) => r.punkte >= Math.max(2, top.punkte / 2)).length;
  const vorlStark = d.liste.filter((r) => r.vorlagen >= 2 && r.vorlagen >= r.tore);
  karten.push(karte({ titel: 'Scorer-Tabelle', unter: `${ftext} · Scorerpunkte = Tore + Vorlagen`, klasse: 's8', aktionen: d.offen ? [h('button', { type: 'button', class: 'knopf klein', onclick: () => document.getElementById('vorlagen-eintragen')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, `${d.offen} Vorlage${d.offen === 1 ? '' : 'n'} eintragen`)] : null },
    legende, h('div', { class: 'sc-tabelle' }, tabelle),
    d.offen ? h('p', { class: 'infobox warn', style: { marginTop: '12px' } }, h('b', null, `Bei ${d.offen} von ${d.tore.length} Toren fehlt noch die Vorlage.`), ' Bis dahin zählen die Vorlagen nur teilweise – unten nachtragen.') : null,
    d.ohneName ? h('p', { class: 'klein gedaempft' }, `${d.ohneName} Tor${d.ohneName === 1 ? '' : 'e'} ohne Torschützen im Spielplan – nicht in der Tabelle.`) : null,
    bedeutung(`${top ? `<strong>${esc(spitze.map((r) => r.name).join(', '))}</strong> ${spitze.length > 1 ? 'sind je' : 'ist'} an ${top.punkte} von ${d.tore.length + d.eigentore} Toren direkt beteiligt (${Math.round((top.punkte / Math.max(1, d.tore.length + d.eigentore)) * 100)} %). ` : ''}${vorlStark.length ? `Mehr Vorlagen als Tore: ${esc(vorlStark.map((r) => `${r.name} (${r.vorlagen})`).join(', '))} – die Vorbereiter. ` : ''}${alleBerichte ? '„Min./Pkt.“: wie viele Spielminuten im Schnitt bis zum nächsten Scorerpunkt – fairer Vergleich auch für Einwechselspieler.' : 'Für „Minuten je Scorerpunkt“ werden die Spielberichte aller Spiele gebraucht.'}`),
    fuerTraining(esc(!top ? 'Vorlagen eintragen – dann zeigt die Tabelle, wer die Tore vorbereitet.'
      : viele && viele >= 4 ? 'Die Torbeteiligung ist breit verteilt – gut, das macht euch schwer auszurechnen.'
        : `Vieles läuft über ${top.name}${d.liste[1] ? ` und ${d.liste[1].name}` : ''}. Im Training Abschlüsse und Torvorbereitung auch für andere Positionen üben – und für einen Ausfall einen Plan haben.`))));

  // ---------- Beste Verbindungen ----------
  const duos = d.duos.filter((x) => x.n >= 1).slice(0, 6);
  karten.push(karte({ titel: 'Beste Verbindungen', unter: 'Wer legt wem auf?', klasse: 's4' },
    duos.length ? h('ol', { class: 'sc-duos' }, duos.map((x) => h('li', null, h('span', null, h('b', null, nachname(x.von)), ' → ', h('b', null, nachname(x.zu))), h('span', { class: 'pille blau' }, `${x.n} Tor${x.n === 1 ? '' : 'e'}`))))
      : h('p', { class: 'klein' }, 'Noch keine Vorlage eingetragen. Sobald Vorlagen drin sind, steht hier, welche Paare am besten zusammenspielen.'),
    duos.length ? bedeutung(`Vorlagengeber → Torschütze${duos[0].n >= 2 ? `. Am häufigsten: <strong>${esc(duos[0].von)}</strong> auf <strong>${esc(duos[0].zu)}</strong>.` : '.'}`) : null,
    duos.length && duos[0].n >= 2 ? fuerTraining(esc(`${nachname(duos[0].von)} und ${nachname(duos[0].zu)} möglichst zusammen aufstellen und ihre Laufwege im Training weiter einschleifen.`)) : null));

  // ---------- Vorlagen eintragen ----------
  const nurOffen = sessionStorage.getItem('svgerl.vorlagenNurOffen') !== '0' && d.offen > 0;
  const liste = h('div', { class: 'vl-liste' });
  const nachSpiel = new Map();
  for (const x of d.tore) { if (!nachSpiel.has(x.t.id)) nachSpiel.set(x.t.id, []); nachSpiel.get(x.t.id).push(x); }
  const spiele = [...nachSpiel.values()].sort((a, b) => b[0].t.datum - a[0].t.datum);
  let gezeigt = 0;
  for (const gruppe of spiele) {
    const t = gruppe[0].t;
    const sichtbar = gruppe.filter((x) => !nurOffen || x.vl.status === 'offen' || geradeBearbeitet.has(torSchluessel(t.id, x.e, x.evs))).sort((a, b) => minWert(a.e) - minWert(b.e));
    if (!sichtbar.length) continue;
    gezeigt += sichtbar.length;
    const offenHier = gruppe.filter((x) => x.vl.status === 'offen').length;
    const block = h('div', { class: 'vl-spiel' },
      h('div', { class: 'vl-kopf' },
        h('span', null, h('b', null, `${t.heim ? 'gegen' : 'bei'} ${t.gegnerName}`), ` ${t.tf}:${t.tg}`),
        h('span', { class: 'klein gedaempft' }, `${wochentag(t.datum, true)}, ${datum(t.datum)}${t.art !== 'Liga' ? ` · ${t.art}` : ''}`),
        offenHier ? h('span', { class: 'pille gelb' }, `${offenHier} offen`) : h('span', { class: 'pille gruen' }, '✓ fertig'),
        h('a', { class: 'knopf text klein', href: `#/erfassen/${encodeURIComponent(t.id)}`, title: 'Spiel genauer erfassen (Torentstehung, Standards, Eindrücke)' }, 'Spiel öffnen')));
    for (const x of sichtbar) {
      const sk = torSchluessel(t.id, x.e, x.evs);
      const zeile = h('div', { class: `vl-zeile ${x.vl.status}` });
      const status = h('span', { class: 'vl-status', 'aria-hidden': 'true' }, x.vl.status === 'offen' ? '○' : '✓');
      const sel = vorlageAuswahl(M, ich, t, x.e, x.vl, (wert) => {
        vorlageSpeichern(t.id, x.e, x.evs, wert);
        geradeBearbeitet.add(sk);
        toast(wert ? 'Vorlage gespeichert' : 'Vorlage entfernt');
        neuZeichnen();
      });
      zeile.append(status,
        h('span', { class: 'vl-tor' }, h('span', { class: 'min' }, `${x.e.min || '?'}'`), ' ', h('b', null, x.e.spieler), x.e.elfmeter ? h('span', { class: 'pille' }, 'Elfmeter') : null,
          spielstand(t, x.e, x.evs) ? h('span', { class: 'klein gedaempft' }, ` zum ${spielstand(t, x.e, x.evs)}`) : null),
        sel);
      block.appendChild(zeile);
    }
    liste.appendChild(block);
  }
  if (!gezeigt) liste.appendChild(h('p', { class: 'klein' }, 'Alle Vorlagen sind eingetragen. 👍'));
  karten.push(karte({ titel: 'Vorlagen eintragen', id: 'vorlagen-eintragen', unter: d.offen ? `${d.offen} von ${d.tore.length} Toren noch ohne Eintrag · neueste Spiele oben` : `Alle ${d.tore.length} Tore eingetragen · zum Ändern einfach neu auswählen`, klasse: 's12',
    aktionen: d.offen ? [schalter('Nur offene', nurOffen, (an) => { sessionStorage.setItem('svgerl.vorlagenNurOffen', an ? '1' : '0'); geradeBearbeitet.clear(); neuZeichnen(); })] : null },
    h('p', { class: 'klein', style: { marginTop: 0 } }, 'Pro Tor auswählen, wer die Vorlage gegeben hat. Keine Vorlage (Solo, direkter Freistoß, Abstauber nach Torwartfehler): „Ohne Vorlage“. Elfmeter zählen automatisch als „ohne Vorlage“. ',
      quote < 1 ? 'Tipp: gleich nach dem Spiel eintragen, solange es jeder noch weiß.' : ''),
    liste,
    h('p', { class: 'klein gedaempft' }, 'Gespeichert wird sofort. Mit Trainer-Team sehen alle anderen die Vorlagen nach dem nächsten Abgleich.')));
  return karten;
}

const minWert = (e) => (e.basis ?? 999) * 100 + (e.nachspiel || 0);

/** Spielstand nach diesem Tor aus Sicht des eigenen Teams, z. B. „2:1“ (Tore stehen im Spielplan nicht immer der Zeit nach). */
function spielstand(t, e, evs) {
  if (e.basis == null || evs.some((x) => x.basis == null)) return null;
  const vorher = evs.filter((x) => x === e || minWert(x) < minWert(e) || (minWert(x) === minWert(e) && evs.indexOf(x) < evs.indexOf(e)));
  const wir = vorher.filter((x) => x.team === t.seite).length;
  return `${wir}:${vorher.length - wir}`;
}
