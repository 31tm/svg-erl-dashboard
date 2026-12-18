// SVG-Grafiken. Jede Grafik zeichnet in echter Pixelbreite (gut lesbar am Handy),
// hat Tooltips (Maus, Fingertipp, Tastatur) und eine Tabellenansicht zum Aufklappen.
import { h, svgEl, tooltipAn, esc, zahl, einfacheTabelle, datum } from './ui.js';
import { ABSCHNITTE } from './daten.js';

/** Zeichnet bei jeder Größenänderung neu. zeichne(breite) -> SVG-Element */
export function responsiv(zeichne, { min = 260 } = {}) {
  const box = h('div', { class: 'chart-box' });
  let letzte = 0;
  const ro = new ResizeObserver((eintraege) => {
    const b = Math.max(min, Math.floor(eintraege[0].contentRect.width));
    if (Math.abs(b - letzte) < 4) return;
    letzte = b;
    box.innerHTML = '';
    box.appendChild(zeichne(b));
  });
  ro.observe(box);
  return box;
}

function legende(eintraege) {
  return h('div', { class: 'legende' }, eintraege.map((e) => h('span', null, h('i', { class: e.linie ? 'linie' : '', style: { background: e.farbe } }), e.text)));
}
function tabellenAnsicht(kopf, zeilen, klassen) {
  return h('details', { class: 'tabellenansicht' }, h('summary', null, 'Als Tabelle anzeigen'), einfacheTabelle(kopf, zeilen, klassen));
}
const pfadBalkenOben = (x, y, b, hoehe, r = 4) => {
  if (hoehe <= 0) return '';
  r = Math.min(r, hoehe, b / 2);
  return `M${x},${y + hoehe}V${y + r}Q${x},${y} ${x + r},${y}H${x + b - r}Q${x + b},${y} ${x + b},${y + r}V${y + hoehe}Z`;
};
const pfadBalkenUnten = (x, y, b, hoehe, r = 4) => {
  if (hoehe <= 0) return '';
  r = Math.min(r, hoehe, b / 2);
  return `M${x},${y}V${y + hoehe - r}Q${x},${y + hoehe} ${x + r},${y + hoehe}H${x + b - r}Q${x + b},${y + hoehe} ${x + b},${y + hoehe - r}V${y}Z`;
};
const pfadBalkenRechts = (x, y, b, hoehe, r = 4) => {
  if (b <= 0) return '';
  r = Math.min(r, b, hoehe / 2);
  return `M${x},${y}H${x + b - r}Q${x + b},${y} ${x + b},${y + r}V${y + hoehe - r}Q${x + b},${y + hoehe} ${x + b - r},${y + hoehe}H${x}Z`;
};
function schoeneSchritte(max, ziel = 4) {
  if (max <= 0) return [0, 1];
  const roh = max / ziel;
  const mag = 10 ** Math.floor(Math.log10(roh));
  const schritt = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= roh) || mag * 10;
  const out = [];
  for (let v = 0; v <= max + 1e-9; v += schritt) out.push(Math.round(v * 100) / 100);
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + schritt);
  return out;
}

// ---------------------------------------------------------------- Tore / Gegentore nach 15-Minuten-Abschnitten
/** Gespiegelte Säulen: Tore nach oben, Gegentore nach unten. Optional Vergleichswerte (Liga-Schnitt) als Strich. */
export function abschnittChart({ fuer, gegen, vergleichFuer, vergleichGegen, vergleichText = 'Liga-Schnitt', fuerText = 'Tore', gegenText = 'Gegentore', nurGegen = false, proSpiel = null }) {
  const fmt = (v) => (proSpiel ? zahl(v, 2) : zahl(v));
  const box = responsiv((B) => {
    const H = nurGegen ? 200 : 260;
    const rand = { l: 8, r: 8, t: 22, b: 30 };
    const innenB = B - rand.l - rand.r;
    const maxWert = Math.max(1e-9, ...fuer, ...gegen, ...(vergleichFuer || []), ...(vergleichGegen || []));
    const mitte = nurGegen ? rand.t : rand.t + (H - rand.t - rand.b) / 2;
    const halbH = nurGegen ? H - rand.t - rand.b - 6 : (H - rand.t - rand.b) / 2 - 10;
    const skala = (v) => (v / maxWert) * halbH;
    const slot = innenB / 6;
    const bb = Math.min(24, slot * 0.45);
    const svg = svgEl('svg', { class: 'chart', viewBox: `0 0 ${B} ${H}`, width: B, height: H, role: 'img', 'aria-label': `${fuerText} und ${gegenText} nach 15-Minuten-Abschnitten` });
    // Hälften-Trenner
    svg.appendChild(svgEl('line', { x1: rand.l + slot * 3, x2: rand.l + slot * 3, y1: rand.t - 14, y2: H - rand.b + 4, class: 'gitter' }));
    svg.appendChild(svgEl('text', { x: rand.l + slot * 1.5, y: rand.t - 8, 'text-anchor': 'middle', 'font-size': 11 }, '1. Halbzeit'));
    svg.appendChild(svgEl('text', { x: rand.l + slot * 4.5, y: rand.t - 8, 'text-anchor': 'middle', 'font-size': 11 }, '2. Halbzeit'));
    svg.appendChild(svgEl('line', { x1: rand.l, x2: B - rand.r, y1: mitte, y2: mitte, class: 'achse' }));
    for (let i = 0; i < 6; i++) {
      const cx = rand.l + slot * i + slot / 2;
      const x = cx - bb / 2;
      if (!nurGegen) {
        const hf = skala(fuer[i]);
        svg.appendChild(svgEl('path', { d: pfadBalkenOben(x, mitte - 1 - hf, bb, hf), fill: 'var(--tore)' }));
        if (fuer[i] > 0) svg.appendChild(svgEl('text', { x: cx, y: mitte - hf - 6, 'text-anchor': 'middle', class: 'wert-label' }, fmt(fuer[i])));
        if (vergleichFuer) { const v = skala(vergleichFuer[i]); svg.appendChild(svgEl('line', { x1: cx - bb / 2 - 5, x2: cx + bb / 2 + 5, y1: mitte - 1 - v, y2: mitte - 1 - v, stroke: 'var(--schnitt)', 'stroke-width': 2, 'stroke-linecap': 'round' })); }
      }
      const hg = skala(gegen[i]);
      const yUnten = nurGegen ? mitte : mitte + 1;
      if (nurGegen) svg.appendChild(svgEl('path', { d: pfadBalkenOben(x, H - rand.b - hg, bb, hg), fill: 'var(--gegentore)' }));
      else svg.appendChild(svgEl('path', { d: pfadBalkenUnten(x, yUnten, bb, hg), fill: 'var(--gegentore)' }));
      if (gegen[i] > 0) svg.appendChild(svgEl('text', { x: cx, y: nurGegen ? H - rand.b - hg - 6 : yUnten + hg + 14, 'text-anchor': 'middle', class: 'wert-label' }, fmt(gegen[i])));
      if (vergleichGegen) { const v = skala(vergleichGegen[i]); const y = nurGegen ? H - rand.b - v : yUnten + v; svg.appendChild(svgEl('line', { x1: cx - bb / 2 - 5, x2: cx + bb / 2 + 5, y1: y, y2: y, stroke: 'var(--schnitt)', 'stroke-width': 2, 'stroke-linecap': 'round' })); }
      svg.appendChild(svgEl('text', { x: cx, y: H - 8, 'text-anchor': 'middle' }, ABSCHNITTE[i]));
      const treffer = svgEl('rect', { x: rand.l + slot * i, y: 0, width: slot, height: H - 20, class: 'treffer' });
      tooltipAn(treffer, () => `<b>Minute ${ABSCHNITTE[i]}</b>${nurGegen ? '' : `<br>${fuerText}: ${fmt(fuer[i])}`}<br>${gegenText}: ${fmt(gegen[i])}${vergleichGegen ? `<br>${vergleichText}: ${nurGegen ? '' : `${fmt(vergleichFuer[i])} / `}${fmt(vergleichGegen[i])}` : ''}`);
      svg.appendChild(treffer);
    }
    if (!nurGegen) {
      svg.appendChild(svgEl('text', { x: rand.l, y: mitte - 6, 'font-size': 11 }, '▲'));
      svg.appendChild(svgEl('text', { x: rand.l, y: mitte + 15, 'font-size': 11 }, '▼'));
    }
    return svg;
  });
  const leg = [];
  if (!nurGegen) leg.push({ farbe: 'var(--tore)', text: `${fuerText} (nach oben)` });
  leg.push({ farbe: 'var(--gegentore)', text: nurGegen ? gegenText : `${gegenText} (nach unten)` });
  if (vergleichGegen) leg.push({ farbe: 'var(--schnitt)', text: vergleichText, linie: true });
  const kopf = ['Minute', ...(nurGegen ? [] : [fuerText]), gegenText, ...(vergleichGegen ? [vergleichText] : [])];
  const zeilen = ABSCHNITTE.map((a, i) => [a, ...(nurGegen ? [] : [fmt(fuer[i])]), fmt(gegen[i]), ...(vergleichGegen ? [nurGegen ? fmt(vergleichGegen[i]) : `${fmt(vergleichFuer[i])} / ${fmt(vergleichGegen[i])}`] : [])]);
  zeilen.push(['Summe', ...(nurGegen ? [] : [fmt(fuer.reduce((a, b) => a + b, 0))]), fmt(gegen.reduce((a, b) => a + b, 0)), ...(vergleichGegen ? [''] : [])]);
  return h('div', null, legende(leg), box, tabellenAnsicht(kopf, zeilen, ['', 'r', 'r', 'r']));
}

// ---------------------------------------------------------------- Linie: Punkteverlauf
export function punkteChart({ reihen, referenzen = [], xMax, xLabel = 'Spiel' }) {
  // reihen: [{name, farbe, punkte:[{nr, pkt, tip}], hervor}] ; referenzen: [{name, proSpiel}]
  const box = responsiv((B) => {
    const H = 240, rand = { l: 34, r: 92, t: 12, b: 28 };
    const iB = B - rand.l - rand.r, iH = H - rand.t - rand.b;
    const maxN = xMax || Math.max(1, ...reihen.flatMap((r) => r.punkte.map((p) => p.nr)));
    const maxP = Math.max(3, ...reihen.flatMap((r) => r.punkte.map((p) => p.pkt)), ...referenzen.map((r) => r.proSpiel * maxN));
    const ticks = schoeneSchritte(maxP, 4);
    const yMax = ticks[ticks.length - 1];
    const X = (n) => rand.l + (n / maxN) * iB, Y = (p) => rand.t + iH - (p / yMax) * iH;
    const svg = svgEl('svg', { class: 'chart', viewBox: `0 0 ${B} ${H}`, width: B, height: H, role: 'img', 'aria-label': 'Punkteverlauf über die Saison' });
    for (const t of ticks) {
      svg.appendChild(svgEl('line', { x1: rand.l, x2: rand.l + iB, y1: Y(t), y2: Y(t), class: 'gitter' }));
      svg.appendChild(svgEl('text', { x: rand.l - 6, y: Y(t) + 4, 'text-anchor': 'end' }, zahl(t)));
    }
    const schritt = maxN > 20 ? 5 : maxN > 10 ? 2 : 1;
    for (let n = 0; n <= maxN; n += schritt) svg.appendChild(svgEl('text', { x: X(n), y: H - 8, 'text-anchor': 'middle' }, n));
    const labels = [];
    for (const r of referenzen) {
      const y2 = Y(r.proSpiel * maxN);
      svg.appendChild(svgEl('line', { x1: X(0), y1: Y(0), x2: X(maxN), y2, stroke: 'var(--andere)', 'stroke-width': 1.5 }));
      labels.push({ y: y2, text: r.name, farbe: 'var(--text-2)' });
    }
    for (const r of reihen) {
      const pts = [{ nr: 0, pkt: 0 }, ...r.punkte];
      svg.appendChild(svgEl('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.nr)},${Y(p.pkt)}`).join(''), fill: 'none', stroke: r.farbe, 'stroke-width': r.hervor ? 2.5 : 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      const last = pts[pts.length - 1];
      svg.appendChild(svgEl('circle', { cx: X(last.nr), cy: Y(last.pkt), r: 4.5, fill: r.farbe, stroke: 'var(--flaeche)', 'stroke-width': 2 }));
      labels.push({ y: Y(last.pkt), text: `${r.name} ${last.pkt}`, farbe: 'var(--text)', fett: true, x: X(last.nr) });
      if (r.hervor) {
        for (const p of r.punkte) {
          const c = svgEl('circle', { cx: X(p.nr), cy: Y(p.pkt), r: 12, class: 'treffer' });
          tooltipAn(c, () => p.tip || `Spiel ${p.nr}: ${p.pkt} Punkte`);
          svg.appendChild(c);
        }
      }
    }
    // Endbeschriftungen ohne Überlappung (einfaches Verschieben)
    labels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
    for (const l of labels) svg.appendChild(svgEl('text', { x: rand.l + iB + 8, y: l.y + 4, 'font-size': 11.5, fill: l.farbe, 'font-weight': l.fett ? 650 : 400 }, l.text));
    svg.appendChild(svgEl('text', { x: rand.l + iB, y: H - 8, 'text-anchor': 'end', 'font-size': 10 }, ''));
    return svg;
  });
  const leg = [...reihen.map((r) => ({ farbe: r.farbe, text: r.name, linie: true })), ...referenzen.map((r) => ({ farbe: 'var(--andere)', text: `${r.name} (Tempo)`, linie: true }))];
  const haupt = reihen[0];
  return h('div', null, leg.length > 1 ? legende(leg) : null, box,
    tabellenAnsicht([xLabel, 'Punkte', 'Gegner', 'Ergebnis'], haupt.punkte.map((p) => [p.nr, p.pkt, p.t?.gegnerKurz || '', p.t ? `${p.t.tf}:${p.t.tg}` : '']), ['r', 'r', '', 'r']));
}

// ---------------------------------------------------------------- Streudiagramm Tore vs. Gegentore
export function streuChart({ punkte, xText = 'Tore', yText = 'Gegentore' }) {
  // punkte: [{x, y, name, hervor, tip}]
  const box = responsiv((B) => {
    const H = Math.min(440, Math.max(320, B * 0.7)), rand = { l: 40, r: 16, t: 30, b: 38 };
    const iB = B - rand.l - rand.r, iH = H - rand.t - rand.b;
    const xT = schoeneSchritte(Math.max(...punkte.map((p) => p.x)) * 1.06, 5), yT = schoeneSchritte(Math.max(...punkte.map((p) => p.y)) * 1.08, 5);
    const xM = xT[xT.length - 1], yM = yT[yT.length - 1];
    const X = (v) => rand.l + (v / xM) * iB;
    const Y = (v) => rand.t + (v / yM) * iH; // wenig Gegentore = oben (gut)
    const svg = svgEl('svg', { class: 'chart', viewBox: `0 0 ${B} ${H}`, width: B, height: H, role: 'img', 'aria-label': `${xText} gegen ${yText} aller Teams` });
    for (const t of xT) { svg.appendChild(svgEl('line', { x1: X(t), x2: X(t), y1: rand.t, y2: rand.t + iH, class: 'gitter' })); svg.appendChild(svgEl('text', { x: X(t), y: rand.t + iH + 16, 'text-anchor': 'middle' }, t)); }
    for (const t of yT) { svg.appendChild(svgEl('line', { x1: rand.l, x2: rand.l + iB, y1: Y(t), y2: Y(t), class: 'gitter' })); svg.appendChild(svgEl('text', { x: rand.l - 6, y: Y(t) + 4, 'text-anchor': 'end' }, t)); }
    svg.appendChild(svgEl('text', { x: rand.l + iB, y: H - 4, 'text-anchor': 'end', 'font-size': 11 }, `${xText} →`));
    svg.appendChild(svgEl('text', { x: 4, y: 12, 'font-size': 11 }, `↑ wenig ${yText} (oben = gut)`));
    // Mittelwerte als Orientierung
    const mx = punkte.reduce((s, p) => s + p.x, 0) / punkte.length, my = punkte.reduce((s, p) => s + p.y, 0) / punkte.length;
    svg.appendChild(svgEl('line', { x1: X(mx), x2: X(mx), y1: rand.t, y2: rand.t + iH, stroke: 'var(--linie-stark)', 'stroke-width': 1 }));
    svg.appendChild(svgEl('line', { x1: rand.l, x2: rand.l + iB, y1: Y(my), y2: Y(my), stroke: 'var(--linie-stark)', 'stroke-width': 1 }));
    const belegt = [];
    const sortiert = [...punkte].sort((a, b) => (a.hervor ? 1 : 0) - (b.hervor ? 1 : 0));
    for (const p of sortiert) {
      const cx = X(p.x), cy = Y(p.y);
      svg.appendChild(svgEl('circle', { cx, cy, r: p.hervor ? 7 : 5, fill: p.hervor ? 'var(--erl)' : 'var(--andere)', stroke: 'var(--flaeche)', 'stroke-width': 2 }));
    }
    for (const p of [...sortiert].reverse()) {
      const cx = X(p.x), cy = Y(p.y);
      const w = p.name.length * 6.4 + 4;
      const kand = [[cx + 9, cy + 4, 'start'], [cx - 9, cy + 4, 'end'], [cx, cy - 10, 'middle'], [cx, cy + 17, 'middle']];
      let gewaehlt = kand[0];
      for (const k of kand) {
        const x0 = k[2] === 'start' ? k[0] : k[2] === 'end' ? k[0] - w : k[0] - w / 2;
        const box2 = [x0, k[1] - 10, x0 + w, k[1] + 2];
        if (box2[0] < 0 || box2[2] > B) continue;
        if (!belegt.some((b) => !(box2[2] < b[0] || box2[0] > b[2] || box2[3] < b[1] || box2[1] > b[3]))) { gewaehlt = k; belegt.push(box2); break; }
      }
      svg.appendChild(svgEl('text', { x: gewaehlt[0], y: gewaehlt[1], 'text-anchor': gewaehlt[2], 'font-size': p.hervor ? 12.5 : 11, 'font-weight': p.hervor ? 700 : 400, fill: p.hervor ? 'var(--text)' : 'var(--text-2)' }, p.name));
      const t = svgEl('circle', { cx, cy, r: 13, class: 'treffer' });
      tooltipAn(t, () => p.tip || `<b>${esc(p.name)}</b><br>${xText}: ${p.x}<br>${yText}: ${p.y}`);
      svg.appendChild(t);
    }
    return svg;
  });
  return h('div', null, box, tabellenAnsicht(['Team', xText, yText], [...punkte].sort((a, b) => b.x - a.x).map((p) => [p.name, p.x, p.y]), ['', 'r', 'r']));
}

// ---------------------------------------------------------------- Zeitleiste Spielstand je Spiel
export function zeitleisteSvg(v, B = 300, H = 30) {
  const svg = svgEl('svg', { class: 'chart', viewBox: `0 0 ${B} ${H}`, width: '100%', height: H, preserveAspectRatio: 'none', role: 'img' });
  const X = (m) => (m / 90) * B;
  const farbe = { F: 'var(--sieg-hell)', U: 'var(--remis-hell)', R: 'var(--niederlage-hell)' };
  const kante = { F: 'var(--sieg)', U: 'var(--remis)', R: 'var(--niederlage)' };
  const yb = H / 2 - 5;
  for (const s of v.segs) {
    svg.appendChild(svgEl('rect', { x: X(s.von), y: yb, width: Math.max(0, X(s.bis) - X(s.von)), height: 10, fill: farbe[s.z] }));
    svg.appendChild(svgEl('rect', { x: X(s.von), y: yb + 8, width: Math.max(0, X(s.bis) - X(s.von)), height: 2, fill: kante[s.z] }));
  }
  svg.appendChild(svgEl('line', { x1: X(45), x2: X(45), y1: 2, y2: H - 2, stroke: 'var(--linie-stark)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
  for (const e of v.tore) {
    const x = X(Math.min(e.basis, 90));
    svg.appendChild(svgEl('line', { x1: x, x2: x, y1: e.fuer ? 2 : yb + 10, y2: e.fuer ? yb : H - 2, stroke: e.fuer ? 'var(--tore)' : 'var(--gegentore)', 'stroke-width': 2.5, 'vector-effect': 'non-scaling-stroke' }));
  }
  return svg;
}

// ---------------------------------------------------------------- Rangliste (horizontale Balken)
export function rangliste(zeilen, { wert = (z) => z.wert, text = (z) => zahl(wert(z)), max } = {}) {
  const m = max ?? Math.max(1e-9, ...zeilen.map(wert));
  return h('div', { class: 'balkenliste' }, zeilen.map((z, i) => {
    const zeile = h('div', { class: `balkenzeile ${z.hervor ? 'erl' : ''}` },
      h('span', { class: 'rang' }, z.rang ?? i + 1),
      h('span', { class: 'nm', title: z.name }, z.name),
      h('span', { class: 'spur' }, h('b', { style: { width: `${Math.max(1, (wert(z) / m) * 100)}%` } })),
      h('span', { class: 'w' }, text(z)));
    if (z.tip) tooltipAn(zeile, z.tip);
    return zeile;
  }));
}

// ---------------------------------------------------------------- Segmentbalken (Teile eines Ganzen)
export function segmentBalken(teile, { gesamtText } = {}) {
  // teile: [{text, wert, farbe}]
  const summe = teile.reduce((s, t) => s + t.wert, 0);
  const wrap = h('div', { style: { display: 'flex', gap: '2px', height: '28px', margin: '6px 0' }, role: 'img', 'aria-label': teile.map((t) => `${t.text}: ${t.wert}`).join(', ') });
  for (const t of teile) {
    if (!t.wert) continue;
    const anteil = t.wert / summe;
    const b = h('div', { style: { flex: `${t.wert} 1 0`, background: t.farbe, borderRadius: '4px', color: t.textFarbe || '#fff', fontSize: '.78rem', fontWeight: 650, display: 'flex', alignItems: 'center', paddingLeft: '6px', overflow: 'hidden', whiteSpace: 'nowrap', minWidth: '4px' } }, anteil >= 0.12 ? `${Math.round(anteil * 100)} %` : '');
    tooltipAn(b, `<b>${esc(t.text)}</b><br>${t.wert} von ${summe}${gesamtText ? ` ${gesamtText}` : ''} (${Math.round(anteil * 100)} %)`);
    wrap.appendChild(b);
  }
  return h('div', null, wrap, legende(teile.filter((t) => t.wert).map((t) => ({ farbe: t.farbe, text: `${t.text} (${t.wert})` }))));
}

// ---------------------------------------------------------------- Minuten-Histogramm (z. B. Wechselzeitpunkte)
export function minutenHistogramm(minuten, { farbe = 'var(--info)', text = 'Wechsel' } = {}) {
  const fach = [0, 0, 0, 0, 0, 0];
  for (const m of minuten) fach[Math.min(5, Math.max(0, Math.floor((Math.max(1, m) - 1) / 15)))]++;
  const box = responsiv((B) => {
    const H = 150, rand = { l: 8, r: 8, t: 18, b: 24 };
    const slot = (B - rand.l - rand.r) / 6, bb = Math.min(24, slot * 0.45), max = Math.max(1, ...fach);
    const svg = svgEl('svg', { class: 'chart', viewBox: `0 0 ${B} ${H}`, width: B, height: H, role: 'img', 'aria-label': `${text} nach Spielminute` });
    svg.appendChild(svgEl('line', { x1: rand.l, x2: B - rand.r, y1: H - rand.b, y2: H - rand.b, class: 'achse' }));
    fach.forEach((v, i) => {
      const cx = rand.l + slot * i + slot / 2, hh = (v / max) * (H - rand.t - rand.b - 6);
      svg.appendChild(svgEl('path', { d: pfadBalkenOben(cx - bb / 2, H - rand.b - hh, bb, hh), fill: farbe }));
      if (v) svg.appendChild(svgEl('text', { x: cx, y: H - rand.b - hh - 5, 'text-anchor': 'middle', class: 'wert-label' }, v));
      svg.appendChild(svgEl('text', { x: cx, y: H - 6, 'text-anchor': 'middle' }, ABSCHNITTE[i]));
    });
    return svg;
  });
  return h('div', null, box, tabellenAnsicht(['Minute', text], ABSCHNITTE.map((a, i) => [a, fach[i]]), ['', 'r']));
}

// ---------------------------------------------------------------- Vergleichsbalken (zwei Werte je Zeile)
export function vergleichsBalken(zeilen, namen, farben = ['var(--erl)', 'var(--andere)']) {
  // zeilen: [{label, a, b, fmt}] -> zwei horizontale Balken je Kennzahl
  const box = h('div', { class: 'balkenliste', style: { gap: '12px' } });
  for (const z of zeilen) {
    const m = Math.max(1e-9, z.a, z.b);
    const f = z.fmt || ((v) => zahl(v, 2));
    box.appendChild(h('div', null,
      h('div', { class: 'klein', style: { marginBottom: '4px', fontWeight: 600, color: 'var(--text)' } }, z.label),
      ...[['a', namen[0], farben[0]], ['b', namen[1], farben[1]]].map(([k, n, farbe]) =>
        h('div', { class: 'balkenzeile', style: { gridTemplateColumns: '0 74px 1fr 52px' } },
          h('span'), h('span', { class: 'nm klein' }, n),
          h('span', { class: 'spur' }, h('b', { style: { width: `${Math.max(1, (z[k] / m) * 100)}%`, background: farbe } })),
          h('span', { class: 'w' }, f(z[k]))))));
  }
  return h('div', null, legende([{ farbe: farben[0], text: namen[0] }, { farbe: farben[1], text: namen[1] }]), box);
}

// ---------------------------------------------------------------- Tabellenplatz je Spieltag (Platz 1 oben)
/**
 * reihen: [{ name, farbe, hervor, punkte: [{ nr, rang, frei }] }] – hervorgehobene Teams, das erste liegt oben
 * andere: [{ name, punkte: [{ nr, rang }] }] – übrige Teams als dünne graue Linien
 * tage: [{ nr, text }] · anzahl: Teams · abstieg: Zahl der Abstiegsplätze
 * tip(nr): Tooltip einer Spalte · aktiv: gewählter Spieltag · onWahl(nr): Spieltag angetippt
 * Das zurückgegebene Element hat .markiere(nr), um den gewählten Spieltag ohne Neuzeichnen zu markieren.
 */
export function platzChart({ reihen, andere = [], tage, anzahl, abstieg = 0, tip, aktiv = null, onWahl }) {
  const N = tage.length;
  let gewaehlt = aktiv;
  const box = responsiv((B) => {
    const H = B < 480 ? 290 : 330, rand = { l: 32, r: 84, t: 10, b: 30 };
    const iB = B - rand.l - rand.r, iH = H - rand.t - rand.b;
    const abstand = N > 1 ? iB / (N - 1) : iB;
    const X = (nr) => rand.l + (N > 1 ? (nr - 1) * abstand : iB / 2);
    const zeile = iH / Math.max(1, anzahl - 1);
    const Y = (rang) => rand.t + (rang - 1) * zeile;
    const svg = svgEl('svg', { class: 'chart platz-chart', viewBox: `0 0 ${B} ${H}`, width: B, height: H, role: 'img', 'aria-label': 'Tabellenplatz nach jedem Spieltag' });
    // Abstiegsplätze als rote Fläche
    if (abstieg > 0 && abstieg < anzahl) {
      const y1 = Y(anzahl - abstieg + 1) - zeile / 2, y2 = Y(anzahl) + zeile / 2;
      svg.appendChild(svgEl('rect', { x: rand.l - 8, y: y1, width: iB + 16, height: y2 - y1, rx: 4, fill: 'var(--niederlage-hell)' }));
    }
    // Plätze (y) und Spieltage (x)
    const allePlaetze = zeile >= 15;
    for (let r = 1; r <= anzahl; r++) {
      const wichtig = r === 1 || r % 5 === 0 || r === anzahl;
      if (wichtig) svg.appendChild(svgEl('line', { x1: rand.l - 8, x2: rand.l + iB + 8, y1: Y(r), y2: Y(r), class: 'gitter' }));
      if (allePlaetze || wichtig) svg.appendChild(svgEl('text', { x: rand.l - 12, y: Y(r) + 4, 'text-anchor': 'end', 'font-size': 10.5 }, `${r}.`));
    }
    const schritt = abstand >= 22 ? 1 : abstand >= 11 ? 2 : 5;
    for (const t of tage) {
      const zeigen = t.nr === N || ((t.nr - 1) % schritt === 0 && N - t.nr >= schritt);
      if (zeigen) svg.appendChild(svgEl('text', { x: X(t.nr), y: H - 10, 'text-anchor': 'middle', 'font-size': 11 }, t.nr));
    }
    const pfad = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.nr)},${Y(p.rang)}`).join('');
    for (const a of andere) svg.appendChild(svgEl('path', { d: pfad(a.punkte), fill: 'none', stroke: 'var(--andere)', 'stroke-width': 1.25, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    // Hervorgehobene Teams: das erste (Erl) zuletzt zeichnen, damit es oben liegt
    const labels = [];
    for (const r of [...reihen].reverse()) {
      svg.appendChild(svgEl('path', { d: pfad(r.punkte), fill: 'none', stroke: r.farbe, 'stroke-width': r.hervor ? 2.5 : 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      for (const p of r.punkte) {
        svg.appendChild(svgEl('circle', p.frei
          ? { cx: X(p.nr), cy: Y(p.rang), r: 3.5, fill: 'var(--flaeche)', stroke: r.farbe, 'stroke-width': 1.75 }
          : { cx: X(p.nr), cy: Y(p.rang), r: r.hervor ? 4.5 : 4, fill: r.farbe, stroke: 'var(--flaeche)', 'stroke-width': 1.5 }));
      }
      const last = r.punkte[r.punkte.length - 1];
      if (last) labels.push({ y: Y(last.rang), text: `${r.name} ${last.rang}.` });
    }
    // Endbeschriftungen ohne Überlappung
    labels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
    for (const l of labels) svg.appendChild(svgEl('text', { x: rand.l + iB + 12, y: l.y + 4, 'font-size': 11.5, fill: 'var(--text)', 'font-weight': 650 }, l.text));
    // Spalten: Fadenkreuz, Tooltip, Antippen wählt den Spieltag
    for (const t of tage) {
      const g = svgEl('g', { class: `spalte${t.nr === gewaehlt ? ' aktiv' : ''}`, 'data-nr': t.nr });
      g.appendChild(svgEl('line', { x1: X(t.nr), x2: X(t.nr), y1: rand.t - 6, y2: rand.t + iH + 6, class: 'fadenkreuz' }));
      const treffer = svgEl('rect', { x: X(t.nr) - abstand / 2, y: 0, width: abstand, height: H, class: 'treffer', 'aria-label': `Spieltag ${t.nr}` });
      if (tip) tooltipAn(treffer, () => tip(t.nr));
      if (onWahl) {
        treffer.addEventListener('click', () => onWahl(t.nr));
        treffer.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWahl(t.nr); } });
      }
      g.appendChild(treffer);
      svg.appendChild(g);
    }
    return svg;
  });
  const leg = [
    ...reihen.map((r) => ({ farbe: r.farbe, text: r.name, linie: true })),
    andere.length ? { farbe: 'var(--andere)', text: 'Andere Teams', linie: true } : null,
    abstieg > 0 ? { farbe: 'var(--niederlage-hell)', text: 'Abstiegsplätze' } : null,
  ].filter(Boolean);
  const kopf = ['Spieltag', 'Datum', ...reihen.map((r) => `${r.name}: Platz`)];
  const zeilen = tage.map((t) => [t.nr, t.text, ...reihen.map((r) => {
    const p = r.punkte.find((x) => x.nr === t.nr);
    return p ? `${p.rang}.${p.frei ? ' (spielfrei)' : ''}` : '–';
  })]);
  const el = h('div', null, legende(leg), box, tabellenAnsicht(kopf, zeilen, ['r', '', ...reihen.map(() => 'r')]));
  el.markiere = (nr) => {
    gewaehlt = nr;
    el.querySelectorAll('.spalte').forEach((g) => g.classList.toggle('aktiv', Number(g.getAttribute('data-nr')) === nr));
  };
  return el;
}

export function spielTip(t) {
  return `<b>${t.heim ? 'Heim' : 'Auswärts'} gegen ${esc(t.gegnerName)}</b><br>${datum(t.datum)} · ${t.tf}:${t.tg}${t.htf !== null ? ` (Halbzeit ${t.htf}:${t.htg})` : ''}`;
}
