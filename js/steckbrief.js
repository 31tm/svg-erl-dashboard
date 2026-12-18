// Gegner-Steckbrief: eine Seite zum Ausdrucken (A4) oder als Bild/Text fürs Handy (WhatsApp).
import { h, esc, zahl, datum, wochentag, uhrzeit, datumZeit, logo, icon, toast } from './ui.js';
import { naechstesSpiel } from './analyse.js';
import { ABSCHNITTE } from './daten.js';
import { lies } from './speicher.js';
import { gegnerProfil, PHASEN } from './seite-gegner.js';

export const ALLE_PHASEN = [...PHASEN, { k: 'sonstiges', t: 'Schlüsselspieler & Sonstiges' }];

export default function seite(ctx, [param]) {
  const M = ctx.M, ich = M.ich;
  const ns = naechstesSpiel(M, ich);
  const key = param && M.teams[param] ? param : ns ? (ns.heim === ich ? ns.gast : ns.heim) : null;
  if (!key) return h('div', { class: 'karte' }, h('p', null, 'Kein Gegner gewählt.'), h('a', { class: 'knopf', href: '#/gegner' }, 'Zur Gegneranalyse'));
  const G = gegnerProfil(M, key);
  const T = G.team, ti = G.ti, z = G.zukunft;
  const notizen = ALLE_PHASEN.map((p) => ({ ...p, text: lies(`notiz|${key}|${p.k}`, '') || '' }));
  const ort = G.wirHeim === null ? null : G.wirHeim ? { t: 'auswärts', b: G.auswB } : { t: 'daheim', b: G.heimB };
  const maxF = Math.max(...G.a.fuer), maxG = Math.max(...G.a.gegen);

  const leiste = h('div', { class: 'knopfreihe keindruck', style: { marginBottom: '14px' } },
    h('a', { class: 'knopf', href: `#/gegner/${encodeURIComponent(key)}` }, icon('zurueck'), 'Zurück'),
    h('button', { class: 'knopf primaer', type: 'button', onclick: () => window.print() }, icon('drucken'), 'Drucken / PDF'),
    h('button', { class: 'knopf', type: 'button', onclick: () => alsBild(M, G, notizen, ort) }, icon('teilen'), 'Als Bild teilen'),
    h('button', { class: 'knopf', type: 'button', onclick: () => alsText(M, G, notizen, ort) }, 'Als Text'));

  const zelle = (v, max, farbe) => h('td', { class: 'c', style: { background: v && v === max ? farbe : null, fontWeight: v === max && v ? 700 : 400 } }, v);
  const blatt = h('article', { class: 'steckbrief' },
    h('header', { class: 'sb-kopf' },
      logo(T.logo, T.name, 56),
      h('div', { style: { flex: 1, minWidth: 0 } },
        h('div', { class: 'sb-ueber' }, 'Gegner-Steckbrief'),
        h('h1', null, T.name),
        h('div', { class: 'klein' }, z ? `${wochentag(z.datum, true)}, ${datum(z.datum)}${z.zeitOffen ? '' : `, ${uhrzeit(z.datum)} Uhr`} · ${G.wirHeim ? 'Heimspiel' : `Auswärtsspiel${z.ort ? ` (${z.ort})` : ''}`}` : 'Kein Termin im Spielplan')),
      h('div', { class: 'sb-rang' }, h('b', null, ti ? `${ti.rang}.` : '–'), h('span', null, ti ? `${ti.pkt} Pkt.` : ''))),
    h('div', { class: 'sb-zahlen' },
      sbZahl('Bilanz', `${G.b.s}-${G.b.u}-${G.b.n}`),
      sbZahl('Tore/Spiel', zahl(G.b.tfpg, 1)),
      sbZahl('Gegentore/Spiel', zahl(G.b.tgpg, 1)),
      ort ? sbZahl(`${ort.t === 'daheim' ? 'Daheim' : 'Auswärts'}`, `${ort.b.s}-${ort.b.u}-${ort.b.n}`) : null,
      h('div', { class: 'sb-zahl' }, h('span', null, 'Form (letzte 5)'), h('div', { class: 'form', style: { gap: '4px' } }, G.l5.map((t) => h('span', { class: `ergebnis-punkt k ${t.erg}` }, t.erg))))),
    h('div', { class: 'sb-spalten' },
      h('section', null, h('h2', null, 'Worauf achten'),
        G.hinw.length ? h('ul', { class: 'sb-liste' }, G.hinw.slice(0, 5).map((x) => h('li', null, h('b', null, x.text), h('br'), h('span', null, `→ ${x.tun}`)))) : h('p', { class: 'klein' }, 'Zu wenige Spiele.')),
      h('section', null, h('h2', null, 'Tore nach Spielminute'),
        h('table', { class: 'sb-tab' },
          h('thead', null, h('tr', null, h('th', null, ''), ABSCHNITTE.map((a) => h('th', { class: 'c' }, a)))),
          h('tbody', null,
            h('tr', null, h('td', null, 'Tore'), G.a.fuer.map((v) => zelle(v, maxF, 'var(--info-hell)'))),
            h('tr', null, h('td', null, 'Gegentore'), G.a.gegen.map((v) => zelle(v, maxG, 'var(--niederlage-hell)'))))),
        h('h2', null, 'Spieler'),
        h('ul', { class: 'sb-liste' },
          G.top.length ? h('li', null, h('b', null, 'Torschützen: '), G.top.slice(0, 3).map((p) => `${p.name}${p.nr ? ` (#${p.nr})` : ''} ${p.tore}`).join(', ')) : null,
          G.inForm.size ? h('li', null, h('b', null, 'In Form: '), [...G.inForm.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, c]) => `${n} (${c} in 5 Sp.)`).join(', ')) : null,
          G.sperren.length ? h('li', null, h('b', null, 'Sperren/Karten: '), G.sperren.map((s) => `${s.name} (${s.status === 'gesperrt' ? 'gesperrt' : s.status === 'warnung1' ? '1 Gelbe vor Sperre' : `${s.gelb} Gelbe`})`).join(', ')) : null,
          G.av.mit.length ? h('li', null, h('b', null, `Voraussichtliche Startelf (${G.av.mit.length} Ber.): `), G.av.wahrscheinlich.map((p) => p.name.split(' ').slice(-1)[0]).join(', ')) : null,
          G.wa.ersterSchnitt ? h('li', null, h('b', null, 'Wechsel: '), `erster Wechsel Ø ${zahl(G.wa.ersterSchnitt, 0)}. Minute`) : null),
        h('h2', null, 'Direkter Vergleich'),
        h('p', { class: 'klein' }, [...G.direkt.map((t) => `${t.heim ? 'H' : 'A'} ${t.tf}:${t.tg} (diese Saison)`), ...G.frueher.slice(0, 4).map((s) => `${s.wirHeim ? 'H' : 'A'} ${s.tf}:${s.tg} (${s.saison.replace('-', '/')})`)].join(' · ') || 'Kein Duell in den letzten Saisonen.'))),
    h('section', { class: 'sb-notizen' }, h('h2', null, 'Unser Matchplan'),
      h('div', { class: 'sb-phasen' }, notizen.map((n) => h('div', { class: 'sb-phase' }, h('b', null, n.t), n.text ? h('p', null, n.text) : h('p', { class: 'sb-leer' }, ' '))))),
    h('footer', { class: 'sb-fuss' }, `Daten: ÖFB (vereine.oefb.at), Stand ${datumZeit(M.meta.stand)} · ${G.db.bekannt} von ${G.db.laut} Spielen des Gegners bekannt · SVG Erl Trainer-Dashboard`));

  return h('div', null, leiste, blatt);
}

function sbZahl(label, wert) { return h('div', { class: 'sb-zahl' }, h('span', null, label), h('b', null, wert)); }

// ---------------------------------------------------------------- Text (WhatsApp)
function textFassung(M, G, notizen, ort) {
  const z = G.zukunft, T = G.team;
  const zeilen = [`*Gegner-Steckbrief: ${T.name}*`];
  if (z) zeilen.push(`${wochentag(z.datum, true)}, ${datum(z.datum)}${z.zeitOffen ? '' : ` ${uhrzeit(z.datum)} Uhr`} · ${G.wirHeim ? 'Heimspiel' : 'Auswärtsspiel'}`);
  if (G.ti) zeilen.push(`Platz ${G.ti.rang}, ${G.ti.pkt} Punkte · Bilanz ${G.b.s}-${G.b.u}-${G.b.n} · Tore ${G.b.tf}:${G.b.tg}`);
  zeilen.push(`Form: ${G.l5.map((t) => t.erg).join(' ')}${ort ? ` · ${ort.t === 'daheim' ? 'Daheim' : 'Auswärts'}: ${ort.b.s}-${ort.b.u}-${ort.b.n}` : ''}`);
  if (G.hinw.length) { zeilen.push('', '*Worauf achten*'); G.hinw.slice(0, 5).forEach((x) => zeilen.push(`• ${x.text}\n  → ${x.tun}`)); }
  if (G.top.length) zeilen.push('', `*Torschützen:* ${G.top.slice(0, 3).map((p) => `${p.name} ${p.tore}`).join(', ')}`);
  const mit = notizen.filter((n) => n.text);
  if (mit.length) { zeilen.push('', '*Matchplan*'); mit.forEach((n) => zeilen.push(`• ${n.t}: ${n.text}`)); }
  return zeilen.join('\n');
}
async function alsText(M, G, notizen, ort) {
  const text = textFassung(M, G, notizen, ort);
  try {
    if (navigator.share) await navigator.share({ title: `Steckbrief ${G.team.name}`, text });
    else { await navigator.clipboard.writeText(text); toast('Text kopiert – in WhatsApp einfügen'); }
  } catch { /* abgebrochen */ }
}

// ---------------------------------------------------------------- Bild (PNG, ohne externe Bibliothek)
function umbrechen(c, text, breite) {
  const woerter = String(text).split(/\s+/);
  const zeilen = []; let z = '';
  for (const w of woerter) {
    const test = z ? `${z} ${w}` : w;
    if (c.measureText(test).width > breite && z) { zeilen.push(z); z = w; } else z = test;
  }
  if (z) zeilen.push(z);
  return zeilen;
}
/** Zeichnet den Steckbrief als Bild (Canvas) – ohne externe Bibliothek. */
export function steckbriefCanvas(M, G, notizen, ort) {
  const B = 1080, P = 56, innen = B - 2 * P;
  const farbe = { erl: '#b5121b', text: '#1d1d1f', grau: '#5f5f66', linie: '#e4e4e9', S: '#1f8a4c', U: '#8e8e96', N: '#e0483d', flaeche: '#f7f7f9' };
  const schrift = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  // Zuerst Höhe messen (Trockenlauf), dann zeichnen.
  const zeichne = (c, messen) => {
    let y = 0;
    const font = (g, w = 400) => { c.font = `${w} ${g}px ${schrift}`; };
    const absatz = (text, g, w, f, abstand = 8, einzug = 0) => {
      font(g, w); c.fillStyle = f;
      for (const z of umbrechen(c, text, innen - einzug)) { y += g * 1.3; if (!messen) c.fillText(z, P + einzug, y); }
      y += abstand;
    };
    // Kopf
    if (!messen) { c.fillStyle = farbe.erl; c.fillRect(0, 0, B, 210); }
    font(26, 600); c.fillStyle = 'rgba(255,255,255,.85)'; y = 66; if (!messen) c.fillText('GEGNER-STECKBRIEF', P, y);
    let gr = 52; font(gr, 750);
    while (c.measureText(G.team.name).width > innen - 190 && gr > 28) { gr -= 2; font(gr, 750); }
    c.fillStyle = '#fff'; y += 64; if (!messen) c.fillText(G.team.name, P, y);
    const z = G.zukunft;
    font(28, 400); c.fillStyle = 'rgba(255,255,255,.92)'; y += 44;
    if (!messen) c.fillText(z ? `${wochentag(z.datum, true)}, ${datum(z.datum)}${z.zeitOffen ? '' : ` · ${uhrzeit(z.datum)} Uhr`} · ${G.wirHeim ? 'Heimspiel' : 'Auswärts'}` : '', P, y);
    if (!messen && G.ti) { font(84, 800); c.fillStyle = '#fff'; c.textAlign = 'right'; c.fillText(`${G.ti.rang}.`, B - P, 140); font(26, 500); c.fillText(`${G.ti.pkt} Punkte`, B - P, 178); c.textAlign = 'left'; }
    y = 250;
    // Kennzahlen-Kacheln
    const kacheln = [['Bilanz', `${G.b.s}-${G.b.u}-${G.b.n}`], ['Tore/Spiel', zahl(G.b.tfpg, 1)], ['Gegentore/Spiel', zahl(G.b.tgpg, 1)], ort ? [ort.t === 'daheim' ? 'Daheim' : 'Auswärts', `${ort.b.s}-${ort.b.u}-${ort.b.n}`] : ['Punkte/Spiel', zahl(G.b.ppg, 2)]];
    const kb = (innen - 3 * 16) / 4;
    kacheln.forEach(([l, w], i) => {
      const x = P + i * (kb + 16);
      if (!messen) {
        c.fillStyle = farbe.flaeche; c.beginPath(); c.roundRect(x, y, kb, 120, 18); c.fill();
        font(22, 500); c.fillStyle = farbe.grau; c.fillText(l, x + 20, y + 40);
        font(46, 750); c.fillStyle = farbe.text; c.fillText(w, x + 20, y + 96);
      }
    });
    y += 150;
    // Form
    font(24, 600); c.fillStyle = farbe.grau; if (!messen) c.fillText('Form (letzte 5, älteste links)', P, y + 30);
    G.l5.forEach((t, i) => {
      if (messen) return;
      const cx = P + 420 + i * 70, cy = y + 22;
      c.fillStyle = farbe[t.erg]; c.beginPath(); c.arc(cx, cy, 26, 0, Math.PI * 2); c.fill();
      font(26, 750); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(t.erg, cx, cy + 9); c.textAlign = 'left';
    });
    y += 80;
    const ueberschrift = (t) => { y += 18; absatz(t.toUpperCase(), 24, 700, farbe.erl, 6); if (!messen) { c.fillStyle = farbe.linie; c.fillRect(P, y - 2, innen, 2); } y += 8; };
    if (G.hinw.length) {
      ueberschrift('Worauf achten');
      G.hinw.slice(0, 5).forEach((x) => { absatz(`${x.symbol}  ${x.text}`, 30, 650, farbe.text, 2); absatz(`→ ${x.tun}`, 26, 400, farbe.grau, 14, 44); });
    }
    if (G.top.length || G.sperren.length) {
      ueberschrift('Spieler');
      if (G.top.length) absatz(`Torschützen: ${G.top.slice(0, 3).map((p) => `${p.name} (${p.tore})`).join(', ')}`, 28, 400, farbe.text, 6);
      if (G.inForm.size) absatz(`In Form: ${[...G.inForm.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, k]) => `${n} (${k} in 5 Spielen)`).join(', ')}`, 28, 400, farbe.text, 6);
      if (G.sperren.length) absatz(`Sperren/Karten: ${G.sperren.map((s) => `${s.name} (${s.status === 'gesperrt' ? 'gesperrt' : s.status === 'warnung1' ? '1 vor Sperre' : `${s.gelb} Gelbe`})`).join(', ')}`, 28, 400, farbe.text, 6);
    }
    const mit = notizen.filter((n) => n.text);
    if (mit.length) {
      ueberschrift('Unser Matchplan');
      mit.forEach((n) => { absatz(n.t, 28, 700, farbe.text, 0); absatz(n.text, 28, 400, farbe.text, 12); });
    }
    y += 30;
    absatz(`Daten: ÖFB · Stand ${datumZeit(M.meta.stand)}`, 22, 400, farbe.grau, 30);
    return y;
  };
  const mess = document.createElement('canvas').getContext('2d');
  const H = Math.ceil(zeichne(mess, true));
  const canvas = document.createElement('canvas');
  canvas.width = B; canvas.height = H;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, B, H);
  zeichne(c, false);
  return canvas;
}
async function alsBild(M, G, notizen, ort) {
  const canvas = steckbriefCanvas(M, G, notizen, ort);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const dateiname = `Steckbrief-${G.team.kurz.replace(/[^\wäöüÄÖÜß-]+/g, '_')}.png`;
  const datei = new File([blob], dateiname, { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [datei] })) { await navigator.share({ files: [datei], title: `Steckbrief ${G.team.name}` }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: dateiname });
  document.body.appendChild(a); a.click(); a.remove();
  toast('Bild gespeichert (Downloads)');
}
