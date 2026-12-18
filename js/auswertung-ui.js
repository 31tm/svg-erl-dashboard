// Anzeige-Bausteine für die Auswertungen: Liga-Platz je Kennzahl, Stärken/Baustellen, Duell-Vergleich, Serien.
import { h, esc, tooltipAn, zahl } from './ui.js';
import { kennzahlText } from './auswertung.js';

/**
 * Platz in der Liga je Kennzahl als Streifen: links Platz 1 (bester Wert), rechts der letzte Platz.
 * Der Punkt zeigt das Team, grün/grau/rot = oberes/mittleres/unteres Drittel (dazu steht immer der Platz als Text).
 */
export function rangStreifen(M, vergleich, { name = 'Wir', nur = null } = {}) {
  const zeilen = vergleich.filter((x) => x.rang !== null && (!nur || nur.includes(x.k)));
  const teamName = (k) => M.teams[k]?.kurz || k;
  if (!zeilen.length) return h('p', { class: 'klein gedaempft' }, 'Noch zu wenige Spiele für einen Liga-Vergleich.');
  const n = Math.max(...zeilen.map((x) => x.anzahl));
  return h('div', { class: 'rangstreifen' },
    h('div', { class: 'rz rz-kopf', 'aria-hidden': 'true' }, h('span'), h('span'), h('span', { class: 'rz-skala' }, h('span', null, 'Platz 1 · bester Wert'), h('span', null, `Platz ${n}`)), h('span')),
    zeilen.map((x) => {
      const pos = x.anzahl > 1 ? (x.rang - 1) / (x.anzahl - 1) : 0;
      const zeile = h('div', { class: `rz ${x.drittel || 'mittel'}`, role: 'group', 'aria-label': `${x.t}: ${kennzahlText(x, x.wert)}, Platz ${x.rang} von ${x.anzahl}` },
        h('span', { class: 'rz-label' }, x.kurz || x.t),
        h('span', { class: 'rz-wert' }, kennzahlText(x, x.wert)),
        h('span', { class: 'rz-spur', 'aria-hidden': 'true' }, h('b', { class: 'rz-punkt', style: { left: `${pos * 100}%` } })),
        h('span', { class: 'rz-rang' }, `Platz ${x.rang}`, h('small', null, ` /${x.anzahl}`)));
      tooltipAn(zeile, () => `<b>${esc(x.t)}</b><br>${esc(name)}: ${kennzahlText(x, x.wert)} – Platz ${x.rang} von ${x.anzahl}<br>Liga-Schnitt: ${kennzahlText(x, x.schnitt)}${x.bester ? `<br>Bester Wert: ${esc(teamName(x.bester.k))} (${kennzahlText(x, x.bester.v)})` : ''}`);
      return zeile;
    }));
}

/** Zwei Spalten: was gut läuft / wo es hakt. Einträge: { text, tun }. */
export function staerkenBlock({ gut, schlecht, titelGut, titelSchlecht, leerGut, leerSchlecht, hinweisGut = null }) {
  const spalte = (titel, liste, art, leerText, hinweis) => h('div', { class: `sw-spalte ${art}` },
    h('h3', null, h('span', { class: 'sw-icon', 'aria-hidden': 'true' }, art === 'gut' ? '✓' : '!'), titel),
    hinweis ? h('p', { class: 'klein gedaempft', style: { margin: '0 0 6px' } }, hinweis) : null,
    liste.length
      ? h('ul', { class: 'sw-liste' }, liste.map((x) => h('li', null, h('div', { class: 'sw-text' }, x.text), x.tun ? h('div', { class: 'sw-tun' }, h('b', null, '→ '), x.tun) : null)))
      : h('p', { class: 'klein gedaempft' }, leerText));
  return h('div', { class: 'sw' }, spalte(titelGut, gut, 'gut', leerGut, hinweisGut), spalte(titelSchlecht, schlecht, 'schlecht', leerSchlecht));
}

/**
 * Zwei Teams nebeneinander je Kennzahl: links Team A (rot), rechts Team B (grau), der bessere Wert ist markiert.
 * zeilen: [{ label, a, b, text?: (v) => string, hoch: true|false|null, hinweis? }]
 */
export function duellVergleich(zeilen, [nameA, nameB]) {
  let aBesser = 0, bBesser = 0;
  const reihen = zeilen.map((z) => {
    const f = z.text || ((v) => zahl(v, 1));
    const da = z.a !== null && z.a !== undefined, db = z.b !== null && z.b !== undefined;
    const max = Math.max(1e-9, z.max ?? Math.max(da ? z.a : 0, db ? z.b : 0));
    let besser = null;
    if (da && db && z.hoch !== null && z.hoch !== undefined && Math.abs(z.a - z.b) > 1e-9) besser = (z.hoch ? z.a > z.b : z.a < z.b) ? 'a' : 'b';
    if (besser === 'a') aBesser++; else if (besser === 'b') bBesser++;
    const wert = (seite, v, vorhanden) => h('span', { class: `dv-wert ${seite} ${besser === seite ? 'besser' : ''}`, title: besser === seite ? 'besserer Wert' : null },
      besser === seite ? h('span', { class: 'dv-haken', 'aria-label': 'besser' }, '▲') : null, vorhanden ? f(v) : '–');
    const zeile = h('div', { class: 'dv-zeile' },
      wert('a', z.a, da),
      h('span', { class: 'dv-spur a' }, h('b', { style: { width: `${da ? Math.max(2, (z.a / max) * 100) : 0}%` } })),
      h('span', { class: 'dv-label' }, z.label),
      h('span', { class: 'dv-spur b' }, h('b', { style: { width: `${db ? Math.max(2, (z.b / max) * 100) : 0}%` } })),
      wert('b', z.b, db));
    if (z.hinweis) tooltipAn(zeile, z.hinweis);
    return zeile;
  });
  const el = h('div', { class: 'duell' },
    h('div', { class: 'dv-zeile dv-kopf' }, h('span', { class: 'dv-wert a' }, nameA), h('span'), h('span', { class: 'dv-label' }, ''), h('span'), h('span', { class: 'dv-wert b' }, nameB)),
    reihen);
  el.zaehler = { a: aBesser, b: bBesser, n: zeilen.length };
  return el;
}

/** Aktuelle Serien als kurze Liste (nur was auffällt). */
export function serienListe(se, { wir = true } = {}) {
  const P = (n, ein, mehr) => `${n} ${n === 1 ? ein : mehr}`;
  const out = [];
  if (se.siege >= 2) out.push({ art: 'gut', text: `${se.siege} Siege in Folge` });
  else if (se.ungeschlagen >= 3) out.push({ art: 'gut', text: `seit ${P(se.ungeschlagen, 'Spiel', 'Spielen')} ungeschlagen` });
  if (se.niederlagen >= 2) out.push({ art: 'schlecht', text: `${se.niederlagen} Niederlagen in Folge` });
  if (se.ohneSieg >= 3 && se.ohneSieg > se.niederlagen) out.push({ art: 'schlecht', text: `seit ${se.ohneSieg} Spielen ohne Sieg` });
  if (se.zuNull >= 2) out.push({ art: 'gut', text: `${se.zuNull} Spiele in Folge zu Null` });
  else if (se.mitGegentor >= 4) out.push({ art: 'schlecht', text: `seit ${se.mitGegentor} Spielen mit Gegentor` });
  if (se.ohneTor >= 2) out.push({ art: 'schlecht', text: `${se.ohneTor} Spiele in Folge ohne eigenes Tor` });
  else if (se.mitTor >= 4) out.push({ art: 'gut', text: `${wir ? 'Trifft' : 'trifft'} seit ${se.mitTor} Spielen` });
  return out;
}
export function serienBlock(se, opt) {
  const liste = serienListe(se, opt);
  return h('div', null,
    liste.length ? h('ul', { class: 'serien' }, liste.map((x) => h('li', { class: x.art }, h('span', { class: 'sw-icon', 'aria-hidden': 'true' }, x.art === 'gut' ? '✓' : '!'), x.text)))
      : h('p', { class: 'klein gedaempft' }, 'Gerade keine auffällige Serie.'),
    h('p', { class: 'klein gedaempft', style: { marginTop: '8px' } }, `Längste Serie ohne Niederlage: ${se.laengsteUngeschlagen} · ohne Sieg: ${se.laengsteOhneSieg}`));
}
