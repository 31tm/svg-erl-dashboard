// Spielplanung zum Ausdrucken (A4): Aufstellung auf dem Spielfeld, Bank, Ausfälle, Aufgaben,
// Matchplan (5 Spielphasen) und das Wichtigste zum Gegner. Grundlage: die Aufstellung unter Kader → Aufstellung.
import { h, datum, wochentag, uhrzeit, datumZeit, icon } from './ui.js';
import { naechstesSpiel, sperrStatus } from './analyse.js';
import { norm } from './daten.js';
import { lies } from './speicher.js';
import { SYSTEME, spielfeldSvg, aufstellungLesen } from './formation.js';
import { verfuegbarkeit, zumSpiel, isoTag, ausfallText, LAGE_TEXT } from './ausfaelle.js';
import { gegnerProfil } from './seite-gegner.js';
import { ALLE_PHASEN } from './steckbrief.js';

const tagText = (iso) => (iso ? new Intl.DateTimeFormat('de-AT', { day: '2-digit', month: '2-digit' }).format(new Date(`${iso}T12:00:00`)) : '');

export default function seite(ctx) {
  const M = ctx.M, ich = M.ich;
  const kader = M.teams[ich]?.kader || [];
  const name = M.meta.anzeigeName || M.teams[ich]?.kurz || 'Wir';
  const ns = naechstesSpiel(M, ich);
  const gegnerKey = ns ? (ns.heim === ich ? ns.gast : ns.heim) : null;
  const G = gegnerKey && M.teams[gegnerKey] ? gegnerProfil(M, gegnerKey) : null;
  const f = aufstellungLesen(lies('formation|aktuell', null)) || { system: '4-4-2', slots: [], bank: [] };
  const sys = SYSTEME[f.system] ? f.system : '4-4-2';
  const slots = SYSTEME[sys];
  const belegung = slots.map((_, i) => (f.slots || [])[i] || null);
  const bank = f.bank || [];
  const sperren = sperrStatus(M, ich);
  const nr = (n) => kader.find((p) => norm(p.name) === norm(n))?.nr;
  const eingeplant = new Set([...belegung, ...bank].filter(Boolean).map(norm));
  const spieltag = ns ? isoTag(ns.datum) : null;
  const lageVon = (n) => { const vf = verfuegbarkeit(n, sperren); return { vf, lage: zumSpiel(vf, spieltag) }; };
  const RANG = { fehlt: 0, zurueck: 1, fraglich: 2 };
  const ausfaelle = kader.map((p) => ({ p, ...lageVon(p.name) })).filter((x) => x.vf.status !== 'fit').sort((a, b) => RANG[a.lage] - RANG[b.lage] || a.p.name.localeCompare(b.p.name, 'de'));
  const gelbGefahr = sperren.filter((s) => s.status === 'warnung1');
  const notizen = G ? ALLE_PHASEN.map((p) => ({ ...p, text: lies(`notiz|${gegnerKey}|${p.k}`, '') || '' })) : [];
  const besetzt = belegung.filter(Boolean).length;

  const leiste = h('div', { class: 'knopfreihe keindruck', style: { marginBottom: '14px', alignItems: 'center' } },
    h('a', { class: 'knopf', href: '#/kader/aufstellung' }, icon('zurueck'), 'Zur Aufstellung'),
    h('button', { class: 'knopf primaer', type: 'button', onclick: () => window.print() }, icon('drucken'), 'Drucken / als PDF'),
    G ? h('a', { class: 'knopf', href: `#/gegner/${encodeURIComponent(gegnerKey)}/matchplan` }, 'Matchplan bearbeiten') : null,
    h('span', { class: 'klein' }, besetzt < 11 ? `Erst ${besetzt} von 11 Positionen besetzt – leere Plätze bleiben zum Handschreiben frei.` : 'Tipp: Im Druckfenster „Als PDF speichern“ wählen, um die Planung per WhatsApp zu teilen.'));

  const z = G?.zukunft;
  const kopf = h('header', { class: 'sb-kopf' },
    h('span', { class: 'wappen gross', 'aria-hidden': 'true' }),
    h('div', { style: { flex: 1, minWidth: 0 } },
      h('div', { class: 'sb-ueber' }, 'Spielplanung'),
      h('h1', null, G ? (z && !G.wirHeim ? `${G.team.name} – ${name}` : `${name} – ${G.team.name}`) : name),
      h('div', { class: 'klein' }, z ? `${wochentag(z.datum, true)}, ${datum(z.datum)}${z.zeitOffen ? ' (Uhrzeit offen)' : `, ${uhrzeit(z.datum)} Uhr`} · ${G.wirHeim ? 'Heimspiel' : `Auswärtsspiel${z.ort ? ` (${z.ort})` : ''}`}${G.ti ? ` · Gegner auf Platz ${G.ti.rang}` : ''}` : 'Kein nächstes Spiel im Spielplan')),
    h('div', { class: 'sb-rang' }, h('b', null, sys), h('span', null, 'System')));

  const rechts = h('div', { class: 'sp-rechts' },
    h('h2', null, `Ersatzbank (${bank.length})`),
    bank.length ? h('ol', { class: 'sp-liste' }, bank.map((n) => h('li', null, h('b', null, nr(n) ? `${nr(n)} ` : ''), n))) : h('div', { class: 'sp-linien' }, [1, 2, 3, 4, 5].map(() => h('i'))),
    h('h2', null, ausfaelle.some((x) => x.lage !== 'fehlt') ? 'Fehlen / fraglich' : 'Fehlen'),
    ausfaelle.length ? h('ul', { class: 'sp-liste' }, ausfaelle.map(({ p, vf, lage }) => h('li', null, h('b', null, p.name), ` – ${ausfallText(vf)}${lage !== 'fehlt' ? ` → ${LAGE_TEXT[lage]}` : ''}${eingeplant.has(norm(p.name)) ? ' – eingeplant!' : ''}`))) : h('p', { class: 'klein' }, 'Niemand – alle fit.'),
    gelbGefahr.length ? [h('h2', null, 'Achtung Gelb'), h('ul', { class: 'sp-liste' }, gelbGefahr.map((s) => h('li', null, h('b', null, s.name), ` – nächste Gelbe = Sperre${eingeplant.has(norm(s.name)) ? ' (eingeplant)' : ''}`)))] : null,
    h('h2', null, 'Aufgaben'),
    h('div', { class: 'sp-aufgaben' }, ['Kapitän', 'Elfmeter', 'Ecken links', 'Ecken rechts', 'Freistöße'].map((a) => h('div', null, h('span', null, a), h('i')))));

  const gegnerTeil = G ? (() => {
    const av = G.av;
    const elf = av.mit.length ? av.wahrscheinlich : [...(G.team.kader || [])].filter((p) => p.einsaetze > 0).sort((a, b) => b.einsaetze - a.einsaetze).slice(0, 11);
    return h('section', { class: 'sp-gegner' },
      h('div', null, h('h2', null, `Worauf achten bei ${G.team.kurz}`),
        G.hinw.length ? h('ul', { class: 'sb-liste' }, G.hinw.slice(0, 3).map((x) => h('li', null, h('b', null, x.text), h('br'), h('span', null, `→ ${x.tun}`)))) : h('p', { class: 'klein' }, 'Zu wenige Spiele für Hinweise.')),
      h('div', null, h('h2', null, av.mit.length ? `Voraussichtliche Startelf (${av.mit.length} Bericht${av.mit.length === 1 ? '' : 'e'})` : 'Stammspieler laut ÖFB-Einsätzen'),
        elf.length ? h('p', { class: 'sp-elf' }, elf.map((p) => h('span', null, p.nr ? h('b', null, `${p.nr} `) : null, p.name))) : h('p', { class: 'klein' }, 'Kein Kader lesbar.'),
        h('ul', { class: 'sb-liste' },
          G.top.length ? h('li', null, h('b', null, 'Torschützen: '), G.top.slice(0, 3).map((p) => `${p.name} ${p.tore}`).join(', ')) : null,
          G.sperren.filter((s) => s.status === 'gesperrt').length ? h('li', null, h('b', null, 'Gesperrt: '), G.sperren.filter((s) => s.status === 'gesperrt').map((s) => s.name).join(', ')) : null,
          G.wa.ersterSchnitt ? h('li', null, h('b', null, 'Wechselt: '), `erster Wechsel Ø ${Math.round(G.wa.ersterSchnitt)}. Minute`) : null)));
  })() : null;

  const blatt = h('article', { class: 'steckbrief spielplan' },
    kopf,
    h('div', { class: 'sp-oben' }, h('div', { class: 'sp-feld-wrap' }, spielfeldSvg(slots, belegung, kader, lageVon)), rechts),
    G ? h('section', { class: 'sb-notizen' }, h('h2', null, `Matchplan gegen ${G.team.kurz}`),
      h('div', { class: 'sb-phasen' }, notizen.map((n) => h('div', { class: 'sb-phase' }, h('b', null, n.t), n.text ? h('p', null, n.text) : h('p', { class: 'sb-leer' }, ' '))))) : null,
    gegnerTeil,
    h('footer', { class: 'sb-fuss' }, `Erstellt ${datumZeit(Date.now())} · Daten: ÖFB, Stand ${datumZeit(M.meta.stand)} · SVG Erl Trainer-Dashboard`));

  if (!besetzt && !bank.length) {
    leiste.appendChild(h('p', { class: 'infobox warn', style: { flexBasis: '100%', margin: '4px 0 0' } }, 'Noch keine Aufstellung eingetragen. Unter Kader & Spieler → Aufstellung die Spieler auf die Positionen tippen – oder das Blatt leer ausdrucken und von Hand ausfüllen.'));
  }
  return h('div', null, leiste, blatt);
}
