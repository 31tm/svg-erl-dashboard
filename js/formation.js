// Spielsysteme und Spielfeld-Zeichnung – gemeinsam für Aufstellung, Aufstellungsvorschläge und Druckansicht.
import { svgEl } from './ui.js';
import { norm } from './daten.js';
import { STATUS_FARBE } from './ausfaelle.js';

const S = (x, y, g, l) => ({ x, y, g, l });
const ABW4 = [S(14, 74, 'Abwehr', 'LV'), S(37, 78, 'Abwehr', 'IV'), S(63, 78, 'Abwehr', 'IV'), S(86, 74, 'Abwehr', 'RV')];
const TW = S(50, 91, 'Tor', 'TW');
export const SYSTEME = {
  '4-4-2': [TW, ...ABW4, S(14, 54, 'Mittelfeld', 'LM'), S(37, 59, 'Mittelfeld', 'ZM'), S(63, 59, 'Mittelfeld', 'ZM'), S(86, 54, 'Mittelfeld', 'RM'), S(37, 32, 'Sturm', 'ST'), S(63, 32, 'Sturm', 'ST')],
  '4-2-3-1': [TW, ...ABW4, S(37, 61, 'Mittelfeld', 'DM'), S(63, 61, 'Mittelfeld', 'DM'), S(16, 42, 'Mittelfeld', 'LA'), S(50, 39, 'Mittelfeld', 'OM'), S(84, 42, 'Mittelfeld', 'RA'), S(50, 22, 'Sturm', 'ST')],
  '4-3-3': [TW, ...ABW4, S(27, 56, 'Mittelfeld', 'ZM'), S(50, 61, 'Mittelfeld', 'DM'), S(73, 56, 'Mittelfeld', 'ZM'), S(17, 32, 'Sturm', 'LA'), S(50, 26, 'Sturm', 'ST'), S(83, 32, 'Sturm', 'RA')],
  '4-1-4-1': [TW, ...ABW4, S(50, 62, 'Mittelfeld', 'DM'), S(14, 45, 'Mittelfeld', 'LM'), S(35, 47, 'Mittelfeld', 'ZM'), S(65, 47, 'Mittelfeld', 'ZM'), S(86, 45, 'Mittelfeld', 'RM'), S(50, 25, 'Sturm', 'ST')],
  '3-5-2': [TW, S(27, 77, 'Abwehr', 'IV'), S(50, 80, 'Abwehr', 'IV'), S(73, 77, 'Abwehr', 'IV'), S(10, 52, 'Mittelfeld', 'LM'), S(32, 60, 'Mittelfeld', 'ZM'), S(50, 40, 'Mittelfeld', 'OM'), S(68, 60, 'Mittelfeld', 'ZM'), S(90, 52, 'Mittelfeld', 'RM'), S(35, 26, 'Sturm', 'ST'), S(65, 26, 'Sturm', 'ST')],
  '5-3-2': [TW, S(8, 66, 'Abwehr', 'LV'), S(29, 77, 'Abwehr', 'IV'), S(50, 80, 'Abwehr', 'IV'), S(71, 77, 'Abwehr', 'IV'), S(92, 66, 'Abwehr', 'RV'), S(28, 56, 'Mittelfeld', 'ZM'), S(50, 60, 'Mittelfeld', 'ZM'), S(72, 56, 'Mittelfeld', 'ZM'), S(36, 31, 'Sturm', 'ST'), S(64, 31, 'Sturm', 'ST')],
};
export const systemVon = (f) => (SYSTEME[f?.system] ? f.system : '4-4-2');
/** Gespeicherte Aufstellung (formation|aktuell) in fester Form lesen – auch wenn der Eintrag aus dem
 *  Team-Speicher kaputt ist. null = keine Aufstellung. */
export function aufstellungLesen(roh) {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const txt = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
  return { ...formationNormal(roh), ...(typeof roh.ausVorschlag === 'string' && roh.ausVorschlag
    ? { ausVorschlag: roh.ausVorschlag.slice(0, 40), ausVorschlagTitel: txt(roh.ausVorschlagTitel, 60), ausVorschlagVon: txt(roh.ausVorschlagVon, 40) } : {}) };
}
/** Formation in sauberer Form: immer 11 Plätze (null = leer), Bank als Liste. */
export function formationNormal(f) {
  const sys = systemVon(f);
  const name = (x) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 80) : null);
  const quelle = Array.isArray(f?.slots) ? f.slots : [];
  const slots = SYSTEME[sys].map((_, i) => name(quelle[i]));
  const bank = (Array.isArray(f?.bank) ? f.bank : []).map(name).filter(Boolean).slice(0, 12);
  return { system: sys, slots, bank };
}

export function spielfeldLinien() {
  return svgEl('svg', { class: 'linien', viewBox: '0 0 68 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svgEl('g', { fill: 'none', stroke: 'rgba(255,255,255,.75)', 'stroke-width': 0.4 },
      svgEl('rect', { x: 2, y: 2, width: 64, height: 96 }),
      svgEl('line', { x1: 2, y1: 50, x2: 66, y2: 50 }),
      svgEl('circle', { cx: 34, cy: 50, r: 7 }),
      svgEl('rect', { x: 14, y: 2, width: 40, height: 15 }), svgEl('rect', { x: 24, y: 2, width: 20, height: 5.5 }),
      svgEl('rect', { x: 14, y: 83, width: 40, height: 15 }), svgEl('rect', { x: 24, y: 92.5, width: 20, height: 5.5 })));
}

export const nachname = (n) => String(n || '').trim().split(/\s+/).slice(-1)[0];

/** Spielfeld als SVG (druckt sauber, auch ohne Hintergrundgrafiken). Eigenes Tor unten.
 *  markiert: optionale Menge von Slot-Nummern, die hervorgehoben werden (z. B. „anders als aktuell“). */
export function spielfeldSvg(slots, belegung, kader, lageVon = () => null, { markiert = null, label = 'Aufstellung auf dem Spielfeld' } = {}) {
  const nr = (n) => kader.find((p) => norm(p.name) === norm(n))?.nr || '';
  const namen = belegung.filter(Boolean);
  const anzeige = (n) => (namen.filter((x) => nachname(x) === nachname(n)).length > 1 ? n : nachname(n));
  const svg = svgEl('svg', { class: 'sp-feld', viewBox: '0 10 68 90', role: 'img', 'aria-label': label });
  svg.appendChild(svgEl('rect', { class: 'rasen', x: 0, y: 10, width: 68, height: 90, rx: 2, fill: '#eaf4ea' }));
  const linien = svgEl('g', { class: 'feldlinien', fill: 'none', stroke: '#7d9a80', 'stroke-width': 0.35 });
  linien.append(
    svgEl('rect', { x: 2, y: 2, width: 64, height: 96 }),
    svgEl('line', { x1: 2, y1: 50, x2: 66, y2: 50 }),
    svgEl('circle', { cx: 34, cy: 50, r: 7 }),
    svgEl('rect', { x: 14, y: 83, width: 40, height: 15 }), svgEl('rect', { x: 24, y: 92.5, width: 20, height: 5.5 }),
    svgEl('path', { d: 'M 28 83 A 7 7 0 0 1 40 83' }));
  svg.appendChild(linien);
  slots.forEach((s, i) => {
    const X = (s.x / 100) * 68, Y = s.y;
    const n = belegung[i];
    const g = svgEl('g');
    if (n) {
      if (markiert?.has(i)) g.appendChild(svgEl('circle', { class: 'markierung', cx: X, cy: Y, r: 5.2, fill: '#1971c2', opacity: 0.22 }));
      g.append(
        svgEl('circle', { cx: X, cy: Y, r: 3.7, fill: '#b5121b', stroke: '#fff', 'stroke-width': 0.6 }),
        svgEl('text', { x: X, y: Y + 1.15, 'text-anchor': 'middle', 'font-size': 3.1, 'font-weight': 700, fill: '#fff' }, String(nr(n) || '')),
        svgEl('text', { class: 'nm-text', x: X, y: Y + 7, 'text-anchor': 'middle', 'font-size': 2.75, 'font-weight': 650, fill: '#1d1d1f', stroke: '#eaf4ea', 'stroke-width': 0.9, 'paint-order': 'stroke' }, anzeige(n)));
      const l = lageVon(n);
      if (l && l.lage !== 'fit') {
        // Kennzeichnung: Ring (rot = fehlt, gelb = fraglich) und Zeichen für den Grund
        g.insertBefore(svgEl('circle', { cx: X, cy: Y, r: 4.6, fill: 'none', stroke: l.lage === 'fehlt' ? '#c62828' : '#d4a106', 'stroke-width': 0.8 }), g.firstChild);
        g.append(svgEl('circle', { cx: X + 3.3, cy: Y - 3.1, r: 1.7, fill: STATUS_FARBE[l.vf.status] || '#555', stroke: '#fff', 'stroke-width': 0.35 }),
          svgEl('text', { x: X + 3.3, y: Y - 2.45, 'text-anchor': 'middle', 'font-size': 2, 'font-weight': 800, fill: '#fff' }, { angeschlagen: '!', verletzt: '+', krank: 'K', gesperrt: 'S', urlaub: 'U', abwesend: '–' }[l.vf.status] || '?'));
      }
    } else {
      g.append(
        svgEl('circle', { cx: X, cy: Y, r: 3.7, fill: '#fff', stroke: '#8a8a93', 'stroke-width': 0.4, 'stroke-dasharray': '1 0.8' }),
        svgEl('text', { x: X, y: Y + 1, 'text-anchor': 'middle', 'font-size': 2.4, fill: '#5f5f66' }, s.l),
        svgEl('line', { x1: X - 7, x2: X + 7, y1: Y + 7.5, y2: Y + 7.5, stroke: '#8a8a93', 'stroke-width': 0.3 }));
    }
    svg.appendChild(g);
  });
  return svg;
}

/** Unterschied zweier Aufstellungen: wer neu in der Startelf ist, wer raus ist, wer die Position wechselt. */
export function unterschied(neu, alt) {
  const a = formationNormal(neu), b = formationNormal(alt);
  const posA = new Map(), posB = new Map();
  a.slots.forEach((n, i) => { if (n) posA.set(norm(n), { n, l: SYSTEME[a.system][i].l, i }); });
  b.slots.forEach((n, i) => { if (n) posB.set(norm(n), { n, l: SYSTEME[b.system][i].l, i }); });
  const rein = [...posA.values()].filter((x) => !posB.has(norm(x.n)));
  const raus = [...posB.values()].filter((x) => !posA.has(norm(x.n)));
  const anders = [...posA.values()].filter((x) => posB.has(norm(x.n)) && posB.get(norm(x.n)).l !== x.l).map((x) => ({ ...x, vorher: posB.get(norm(x.n)).l }));
  const bankA = new Set(a.bank.map(norm)), bankB = new Set(b.bank.map(norm));
  const bankRein = a.bank.filter((n) => !bankB.has(norm(n)));
  const bankRaus = b.bank.filter((n) => !bankA.has(norm(n)));
  const markiert = new Set([...rein, ...anders].map((x) => x.i));
  const gleich = !rein.length && !raus.length && !anders.length && !bankRein.length && !bankRaus.length && a.system === b.system;
  return { rein, raus, anders, bankRein, bankRaus, markiert, gleich, systemAnders: a.system !== b.system };
}
