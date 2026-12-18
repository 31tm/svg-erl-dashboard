// Seite 3: Kader & Spieler – Reiter: Spieler (Verfügbarkeit, Gelbsperren, Tabelle), Startelf & Minuten,
// Training & Anwesenheit, Aufstellung (mit Druckansicht für die Spielplanung).
import { h, svgEl, karte, bedeutung, fuerTraining, zahl, prozent, esc, datum, wochentag, leer, icon, hilfe, dialog, toast, sortierTabelle, segment, schalter, tooltipAn, reiterLeiste, waehleReiter } from './ui.js';
import { spielerTabelle, sperrStatus, naechstesSpiel, teamSpiele, anwesenheit, trainingsEinheiten, trainingsZeitraum } from './analyse.js';
import { importKarte, spielerVerzeichnis, GRUENDE } from './training-import.js';
import { csvHerunterladen } from './excel.js';
import { startelfKarten, oefbEinsaetzeKarte } from './aufstellung-ui.js';
import { norm } from './daten.js';
import { lies, schreib, alle, info } from './speicher.js';
import { SYSTEME, spielfeldLinien, aufstellungLesen } from './formation.js';
import { vorschlagReiter, vorschlagDetail, vorschlaegeFuersSpiel, quelleAktuell } from './vorschlaege.js';
import { scorerReiter } from './scorer.js';
import { filterleiste, filterText } from './filter.js';
import { kennzahl } from './seite-team.js';
import { STATUS, STATUS_T, PLATZHALTER, LANG_WEG, verfuegbarkeit, punkt, statusZeichen, heute, tagText, plusTage, spielTag, zumSpiel, LAGE_TEXT, ausfallText, ausfallDaten, ausfallKarte, ausfallKurz, ausfallEintragen } from './ausfaelle.js';

export { STATUS, verfuegbarkeit };
export const GRUPPEN = ['Tor', 'Abwehr', 'Mittelfeld', 'Sturm'];

export function positionVon(p) {
  return lies(`pos|${norm(p.name)}`, null) || (p.pos === 'Tor' ? 'Tor' : '');
}

// ---------------------------------------------------------------- Spieler bearbeiten (Dialog)
export async function spielerDialog(p, zeile, nachher, vorgabe = {}) {
  const v = lies(`verf|${norm(p.name)}`, null) || { status: 'fit' };
  const warFit = !v.status || v.status === 'fit';
  let status = warFit && vorgabe.status ? vorgabe.status : v.status || 'fit';
  let pos = lies(`pos|${norm(p.name)}`, null) || (p.pos === 'Tor' ? 'Tor' : '');
  const statusChips = h('div', { class: 'chips' });
  const seit = h('input', { type: 'date', value: (!warFit && v.seit) || heute(), max: heute() });
  const bis = h('input', { type: 'date', value: (!warFit && v.bis) || '' });
  const notiz = h('textarea', { rows: 2 });
  notiz.value = v.notiz || '';
  const schnell = h('div', { class: 'chips dauer-chips' },
    [['1 Woche', 7], ['2 Wochen', 14], ['4 Wochen', 28], ['6 Wochen', 42], ['3 Monate', 91]].map(([t, n]) => h('button', { type: 'button', class: 'chip klein', onclick: () => { bis.value = plusTage(seit.value || heute(), n); } }, `+ ${t}`)),
    h('button', { type: 'button', class: 'chip klein', onclick: () => { bis.value = ''; } }, 'Offen'));
  const seitFeld = h('div', { class: 'feld' }, h('label', null, 'Seit'), seit);
  const bisLabel = h('label', null);
  const bisFeld = h('div', { class: 'feld' }, bisLabel, bis, schnell);
  const aktualisieren = () => {
    const weg = status !== 'fit';
    seitFeld.hidden = !weg; bisFeld.hidden = !weg;
    bisLabel.replaceChildren('Voraussichtlich zurück am ', h('small', null, status === 'abwesend' ? '(leer lassen, wenn noch offen)' : '(optional – danach fragt das Dashboard nach)'));
    notiz.placeholder = PLATZHALTER[status] || '';
  };
  const zeichneStatus = () => {
    statusChips.innerHTML = '';
    STATUS.forEach((s) => statusChips.appendChild(h('button', { type: 'button', class: 'chip', 'aria-pressed': String(status === s.k), onclick: () => { status = s.k; zeichneStatus(); aktualisieren(); } }, punkt(s.k), s.t)));
  };
  const posChips = h('div', { class: 'chips' });
  const zeichnePos = () => {
    posChips.innerHTML = '';
    GRUPPEN.forEach((g) => posChips.appendChild(h('button', { type: 'button', class: 'chip', 'aria-pressed': String(pos === g), onclick: () => { pos = pos === g ? '' : g; zeichnePos(); } }, g)));
  };
  zeichneStatus(); zeichnePos(); aktualisieren();
  const stats = zeile ? h('p', { class: 'klein' }, `Saison: ${zeile.einsaetzeKader ?? '–'} Einsätze · ${zeile.toreKader ?? zeile.toreSpiele} Tore · ${zeile.gelb ?? 0} Gelb${zeile.gelbrot ? ` · ${zeile.gelbrot} Gelb-Rot` : ''}${zeile.rot ? ` · ${zeile.rot} Rot` : ''}${zeile.minuten ? ` · ${zeile.minuten} Minuten (aus Berichten)` : ''}`) : null;
  const ok = await dialog({
    titel: `${p.nr ? `#${p.nr} ` : ''}${p.name}`,
    inhalt: h('div', null, stats,
      h('div', { class: 'feld' }, h('span', { class: 'lbl' }, 'Verfügbarkeit'), statusChips),
      h('div', { class: 'feld-reihe' }, seitFeld, bisFeld),
      h('div', { class: 'feld' }, h('label', null, 'Notiz'), notiz),
      h('div', { class: 'feld' }, h('span', { class: 'lbl' }, 'Position ', h('small', null, '(für die Aufstellung; steht nicht im ÖFB-Kader)')), posChips)),
    knoepfe: [{ text: 'Abbrechen', wert: false }, { text: 'Speichern', wert: true, primaer: true }],
  });
  if (!ok) return;
  if (status === 'fit') {
    const zurueck = !warFit ? { zurueck: heute(), war: { status: v.status, seit: v.seit || null, bis: v.bis || null, notiz: v.notiz || null } } : { zurueck: v.zurueck || null, war: v.war || null };
    schreib(`verf|${norm(p.name)}`, { status, seit: null, bis: null, notiz: notiz.value.trim() || null, name: p.name, ...zurueck });
  } else {
    schreib(`verf|${norm(p.name)}`, { status, seit: seit.value || heute(), bis: bis.value || null, notiz: notiz.value.trim() || null, name: p.name });
  }
  if (pos !== (lies(`pos|${norm(p.name)}`, null) || '')) schreib(`pos|${norm(p.name)}`, pos || null);
  toast(status === 'fit' && !warFit ? `${p.name} ist wieder fit ✓` : 'Gespeichert ✓');
  nachher?.();
}

// ---------------------------------------------------------------- Aufstellungen
export { SYSTEME, spielfeldLinien };

/** Aufstellung bearbeiten. quelle: woher/wohin (Standard: die Aufstellung fürs nächste Spiel; sonst ein Vorschlag). */
export function aufstellungKarte(ctx, kader, sperren, zeilenMap, neuZeichnen, quelle = quelleAktuell(ctx)) {
  const gespeichert = aufstellungLesen(quelle.lesen()) || { system: '4-4-2', slots: [], bank: [] };
  const sys = SYSTEME[gespeichert.system] ? gespeichert.system : '4-4-2';
  const slots = SYSTEME[sys];
  const belegung = [...(gespeichert.slots || [])];
  const bank = [...(gespeichert.bank || [])];
  const speichern = (aenderung) => { quelle.schreiben({ system: sys, slots: belegung, bank, ...aenderung }); neuZeichnen(); };
  const vergeben = new Set([...belegung, ...bank].filter(Boolean).map(norm));
  const ns = naechstesSpiel(ctx.M, ctx.M.ich);
  const gegner = ns ? (ns.heim === ctx.M.ich ? ns.gastInfo : ns.heimInfo) : null;
  const sp = spielTag(ctx.M);
  const lageVon = (name) => { const vf = verfuegbarkeit(name, sperren); return { vf, lage: zumSpiel(vf, sp?.tag) }; };
  const amSpiel = sp ? ` am ${tagText(sp.tag)}` : '';

  async function waehle(titel, gruppe, aktuell, setzen) {
    const liste = [...kader].map((p) => ({ p, ...lageVon(p.name) })).sort((a, b) => {
      const ga = positionVon(a.p) === gruppe ? 0 : 1, gb = positionVon(b.p) === gruppe ? 0 : 1;
      return ga - gb || (b.p.einsaetze || 0) - (a.p.einsaetze || 0);
    });
    const wahl = h('div', { class: 'spielerwahl' });
    let gewaehlt;
    const d = document.getElementById('dialog');
    const knopf = ({ p, vf, lage }) => {
      const belegt = vergeben.has(norm(p.name)) && norm(p.name) !== norm(aktuell || '');
      return h('button', { type: 'button', class: lage === 'fehlt' ? 'nicht' : '', style: { opacity: belegt ? 0.5 : null }, onclick: () => { gewaehlt = p.name; d.close('"ok"'); } },
        statusZeichen(vf) || punkt('fit'), h('b', { style: { minWidth: '2.2em' } }, p.nr ? `#${p.nr}` : ''), h('span', { style: { flex: 1 } }, p.name),
        h('small', { class: 'gedaempft' }, [positionVon(p), vf.status !== 'fit' ? ausfallText(vf, { notiz: false }) : '', lage !== 'fit' && sp ? `${LAGE_TEXT[lage]}${amSpiel}` : '', belegt ? 'schon eingeteilt' : ''].filter(Boolean).join(' · ')));
    };
    const da = liste.filter((x) => x.lage === 'fit'), fraglich = liste.filter((x) => x.lage === 'fraglich' || x.lage === 'zurueck'), weg = liste.filter((x) => x.lage === 'fehlt');
    da.forEach((x) => wahl.appendChild(knopf(x)));
    if (fraglich.length) { wahl.appendChild(h('div', { class: 'trenner' }, `Fraglich (${fraglich.length})`)); fraglich.forEach((x) => wahl.appendChild(knopf(x))); }
    if (weg.length) { wahl.appendChild(h('div', { class: 'trenner' }, `Fallen aus${amSpiel} (${weg.length})`)); weg.forEach((x) => wahl.appendChild(knopf(x))); }
    const r = await dialog({ titel, inhalt: h('div', null, gruppe ? h('p', { class: 'klein' }, `Oben: Spieler mit Position „${gruppe}“ (Position im Spieler-Dialog festlegen). Verletzte und abwesende Spieler stehen ganz unten.`) : null, wahl), knoepfe: [{ text: 'Platz leeren', wert: 'leer' }, { text: 'Abbrechen', wert: null }] });
    if (r === 'ok' && gewaehlt) setzen(gewaehlt);
    else if (r === 'leer') setzen(null);
  }

  const feld = h('div', { class: 'spielfeld', role: 'group', 'aria-label': `Aufstellung ${sys}` }, spielfeldLinien());
  slots.forEach((s, i) => {
    const name = belegung[i] || null;
    const p = name ? kader.find((x) => norm(x.name) === norm(name)) : null;
    const { vf, lage } = name ? lageVon(name) : { vf: null, lage: null };
    const warn = lage && lage !== 'fit';
    const nachname = name ? name.split(' ').slice(-1)[0] : s.l;
    const knopf = h('button', { type: 'button', class: `slot ${name ? '' : 'leer'} ${warn ? `lage-${lage}` : ''}`, style: { left: `${s.x}%`, top: `${s.y}%` }, title: name ? `${name}${warn ? ` – ${ausfallText(vf)}${sp ? ` · ${LAGE_TEXT[lage]}${amSpiel}` : ''}` : ''}` : `${s.l} besetzen`, 'aria-label': name ? `${s.l}: ${name}${warn ? ` (${STATUS_T[vf.status]}, ${LAGE_TEXT[lage]})` : ''}` : `${s.l} besetzen` },
      h('span', { class: 'trikot' }, name ? (p?.nr || '?') : '+', warn ? statusZeichen(vf) : null), h('span', { class: 'nm' }, nachname));
    knopf.addEventListener('click', () => waehle(`${s.l} besetzen`, s.g, name, (neu) => {
      const alt = belegung.findIndex((x) => x && neu && norm(x) === norm(neu));
      if (alt >= 0 && alt !== i) belegung[alt] = belegung[i] || null; // tauschen
      const b = bank.findIndex((x) => neu && norm(x) === norm(neu)); if (b >= 0) bank.splice(b, 1);
      belegung[i] = neu; speichern();
    }));
    feld.appendChild(knopf);
  });

  const bankBox = h('div', { class: 'chips' });
  bank.forEach((n, i) => {
    const { vf, lage } = lageVon(n);
    bankBox.appendChild(h('button', { type: 'button', class: `chip ${lage !== 'fit' ? `bank-lage-${lage}` : ''}`, title: `${lage !== 'fit' ? `${ausfallText(vf)} – ` : ''}Antippen zum Entfernen`, onclick: () => { bank.splice(i, 1); speichern(); } }, statusZeichen(vf) || punkt('fit'), ' ', n, ' ✕'));
  });
  if (bank.length < 9) bankBox.appendChild(h('button', { type: 'button', class: 'chip', onclick: () => waehle('Ersatzbank', '', null, (neu) => { if (neu && !bank.some((x) => norm(x) === norm(neu)) && !belegung.some((x) => x && norm(x) === norm(neu))) { bank.push(neu); speichern(); } }) }, '+ Ersatzspieler'));

  const geplant = [...belegung, ...bank].filter(Boolean).map((n) => ({ n, ...lageVon(n) }));
  const fehlen = geplant.filter((x) => x.lage === 'fehlt'), fraglich = geplant.filter((x) => x.lage === 'fraglich' || x.lage === 'zurueck');
  const markiert = [...new Set(geplant.filter((x) => x.lage !== 'fit').map((x) => x.vf.status))];
  const besetzt = belegung.filter(Boolean).length;
  const alsText = () => {
    const teile = [`Aufstellung${gegner ? ` gegen ${gegner.name}` : ''} (${sys})`];
    for (const g of GRUPPEN) {
      const n = slots.map((s, i) => (s.g === g && belegung[i] ? belegung[i] : null)).filter(Boolean);
      if (n.length) teile.push(`${g}: ${n.join(', ')}`);
    }
    if (bank.length) teile.push(`Bank: ${bank.join(', ')}`);
    return teile.join('\n');
  };
  const teilen = async () => {
    const text = alsText();
    try {
      if (navigator.share) await navigator.share({ title: 'Aufstellung', text });
      else { await navigator.clipboard.writeText(text); toast('Aufstellung als Text kopiert'); }
    } catch { /* abgebrochen */ }
  };

  return karte({ titel: quelle.titel || 'Aufstellung', unter: quelle.unter || (gegner ? `Planung fürs nächste Spiel gegen ${gegner.name}` : 'Planung fürs nächste Spiel'), klasse: 's6',
    aktionen: [quelle.druck === false ? null : h('a', { class: 'knopf klein primaer', href: '#/spielplan' }, icon('drucken'), 'Druckansicht'), h('button', { class: 'knopf klein', type: 'button', onclick: teilen }, icon('teilen'), 'Als Text')].filter(Boolean) },
    quelle.oben || null,
    h('div', { style: { marginBottom: '10px' } }, segment(Object.keys(SYSTEME).map((k) => ({ wert: k, text: k })), sys, (w) => { quelle.schreiben({ system: w, slots: belegung, bank }); neuZeichnen(); }, 'Spielsystem')),
    feld,
    h('div', { class: 'feld', style: { marginTop: '12px' } }, h('span', { class: 'lbl' }, `Ersatzbank (${bank.length})`), bankBox),
    markiert.length ? h('div', { class: 'aus-legende' }, markiert.map((k) => h('span', null, statusZeichen({ status: k }), STATUS_T[k])), fehlen.length ? h('span', null, h('i', { class: 'ring rot' }), 'fehlt') : null, fraglich.length ? h('span', null, h('i', { class: 'ring gelb' }), 'fraglich') : null) : null,
    fehlen.length ? h('p', { class: 'infobox rot' }, h('b', null, `Eingeplant, fehlen aber${amSpiel}: `), fehlen.map((x) => `${x.n} (${ausfallText(x.vf, { notiz: false })})`).join(', ')) : null,
    fraglich.length ? h('p', { class: 'infobox warn', style: { marginTop: '8px' } }, h('b', null, 'Fraglich – vorher im Training testen: '), fraglich.map((x) => `${x.n} (${ausfallText(x.vf, { notiz: false })})`).join(', ')) : null,
    bedeutung(`${besetzt} von 11 Positionen besetzt. Antippen, um einen Spieler zu wählen; ein schon eingeteilter Spieler tauscht automatisch den Platz. Verletzte und abwesende Spieler sind markiert: graues Trikot mit rotem Ring = fehlt, gelber Ring = fraglich, das Zeichen zeigt den Grund.`),
    h('div', { class: 'knopfreihe', style: { marginTop: '8px' } },
      h('button', { class: 'knopf text', type: 'button', onclick: async () => { const ok = await dialog({ titel: 'Aufstellung leeren?', inhalt: h('p', null, 'Alle Positionen und die Ersatzbank werden geleert.'), knoepfe: [{ text: 'Abbrechen', wert: false }, { text: 'Leeren', wert: true, primaer: true }] }); if (ok) { quelle.schreiben({ system: sys, slots: [], bank: [] }); neuZeichnen(); } } }, 'Leeren'), quelle.knoepfe || null),
    quelle.unten || null);
}

// ---------------------------------------------------------------- Training erfassen
const tagMs = (tag) => Date.parse(`${tag}T12:00:00`);
const GRUND_TEXT = { entschuldigt: 'entschuldigt', verletzt: 'verletzt', krank: 'krank', urlaub: 'Urlaub' };
const MODI = [
  { wert: 'da', text: 'Da' }, { wert: 'entschuldigt', text: 'Entschuldigt' }, { wert: 'verletzt', text: 'Verletzt' },
  { wert: 'krank', text: 'Krank' }, { wert: 'urlaub', text: 'Urlaub' },
];
const springeZu = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

function trainingKarte(kader, neuZeichnen) {
  const tag = sessionStorage.getItem('svgerl.trainingTag') || heute();
  const modus = sessionStorage.getItem('svgerl.trainingModus') || 'da';
  const key = `training|${tag}`;
  const eintrag = lies(key, null);
  const da = new Set(eintrag?.da || []);
  const abw = { ...(eintrag?.abw || {}) };
  const kaderMap = new Map(kader.map((p) => [norm(p.name), p]));
  const trainiert = new Set(alle('training|').flatMap((x) => x.v?.da || []));
  const alleSp = spielerVerzeichnis(kader);
  const aktive = alleSp.filter((s) => s.extra || (kaderMap.get(s.key)?.einsaetze || 0) > 0 || trainiert.has(s.key) || da.has(s.key) || abw[s.key] || lies(`pos|${s.key}`, null));
  const liste = aktive.length >= 11 ? aktive : alleSp;
  // z = Zeitstempel je Spieler: So können zwei Trainer gleichzeitig abhaken, ohne sich zu überschreiben.
  const z = { ...(eintrag?.z || {}) };
  const speichern = (spieler) => {
    for (const k of da) delete abw[k];
    if (spieler) z[spieler] = Date.now();
    const wert = { ...(eintrag || {}), da: [...da], gesamt: liste.length, z };
    if (Object.keys(abw).length) wert.abw = abw; else delete wert.abw;
    schreib(key, wert);
    neuZeichnen();
  };
  const chips = h('div', { class: 'chips' }, liste.map((s) => {
    const g = abw[s.key];
    const vf = kaderMap.has(s.key) ? verfuegbarkeit(s.name) : null;
    return h('button', { type: 'button', class: `chip ${g ? 'abw' : ''}`, 'aria-pressed': String(da.has(s.key)), title: g ? `${s.name}: ${GRUND_TEXT[g]}` : vf && vf.status !== 'fit' ? `${s.name}: ${ausfallText(vf)}` : null, onclick: () => {
      if (modus === 'da') { if (da.has(s.key)) da.delete(s.key); else da.add(s.key); }
      else { da.delete(s.key); if (abw[s.key] === modus) delete abw[s.key]; else abw[s.key] = modus; }
      speichern(s.key);
    } }, vf && vf.status !== 'fit' ? statusZeichen(vf, 'vorne') : null, s.name, g ? h('small', { class: 'grund', 'aria-label': GRUND_TEXT[g] }, GRUENDE[g]) : null);
  }));
  const datumFeld = h('input', { type: 'date', value: tag, max: heute(), onchange: (e) => { sessionStorage.setItem('svgerl.trainingTag', e.target.value || heute()); neuZeichnen(); } });
  const zuletzt = alle('training|').filter((x) => x.v?.da?.length).map((x) => x.key.split('|')[1]).sort().reverse().slice(0, 6);
  const nAbw = Object.keys(abw).length;
  return karte({ titel: 'Training erfassen', unter: 'Tag wählen, antippen wer da war – speichert sofort', klasse: 's6', id: 'training-erfassen' },
    h('div', { class: 'erfassen-kopf' },
      h('div', { class: 'feld' }, h('label', null, 'Trainingstag'), datumFeld),
      h('div', { class: 'feld' }, h('span', { class: 'lbl' }, 'Antippen bedeutet'), segment(MODI, modus, (w) => { sessionStorage.setItem('svgerl.trainingModus', w); neuZeichnen(); }, 'Antippen bedeutet'))),
    zuletzt.length ? h('div', { class: 'tage-schnell' }, h('span', { class: 'klein gedaempft' }, 'Zuletzt erfasst:'),
      zuletzt.map((t) => h('button', { type: 'button', class: 'chip klein', 'aria-pressed': String(t === tag), onclick: () => { sessionStorage.setItem('svgerl.trainingTag', t); neuZeichnen(); } }, `${wochentag(tagMs(t))} ${datum(tagMs(t), { jahr: false })}`))) : null,
    chips,
    h('p', { class: 'klein', style: { marginTop: '8px' } },
      h('b', null, `${da.size} Spieler da`),
      nAbw ? ` · ${nAbw} abgemeldet (${Object.entries(Object.values(abw).reduce((m, g) => ({ ...m, [g]: (m[g] || 0) + 1 }), {})).map(([g, n]) => `${n} ${GRUND_TEXT[g]}`).join(', ')})` : '',
      modus !== 'da' ? ` · Antippen trägt jetzt „${GRUND_TEXT[modus]}“ ein (nochmal antippen = wieder weg).` : '',
      aktive.length >= 11 ? ' Gezeigt werden Spieler mit Einsatz, Training oder Position.' : ''),
    (() => { const i = info(key); return i?.t && eintrag ? h('p', { class: 'klein gedaempft' }, `Zuletzt geändert${i.von ? ` von ${i.von}` : ''} am ${datum(i.t)} um ${new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' }).format(new Date(i.t))}`) : null; })());
}
export function trainingsQuoten() {
  const einheiten = alle('training|').filter((x) => x.v?.da?.length).sort((a, b) => b.key.localeCompare(a.key)).slice(0, 12);
  const q = new Map();
  for (const e of einheiten) for (const n of e.v.da) q.set(n, (q.get(n) || 0) + 1);
  return { anzahl: einheiten.length, quote: (name) => (einheiten.length ? (q.get(norm(name)) || 0) / einheiten.length : null) };
}

// ---------------------------------------------------------------- Trainings-Übersicht
const ZEITRAEUME = { saison: 'Ganze Saison', herbst: 'Herbst', fruehjahr: 'Frühjahr', letzte10: 'Letzte 10' };
const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const abwText = (abw) => Object.entries(abw || {}).map(([g, n]) => `${n}× ${GRUND_TEXT[g] || g}`).join(', ');
const nachTraining = (a, b) => b.training - a.training || (b.quote ?? 0) - (a.quote ?? 0) || a.name.localeCompare(b.name, 'de');
/** Rang mit Gleichstand: gleiche Anzahl = gleicher Platz */
function mitRang(zeilen) {
  let rang = 0, vorher = null;
  return zeilen.map((z, i) => { if (z.training !== vorher) { rang = i + 1; vorher = z.training; } return { ...z, rang }; });
}

function beteiligungChart(einheiten, schnitt) {
  const letzte = einheiten.slice(-30);
  const max = Math.max(1, ...letzte.map((e) => e.da.size));
  const saeulen = h('div', { class: 'saeulen', role: 'img', 'aria-label': `Spieler pro Training, ${letzte.length} Einheiten, im Schnitt ${zahl(schnitt, 1)}` },
    letzte.map((e) => {
      const b = h('div', { class: 'saeule' }, letzte.length <= 16 ? h('span', null, e.da.size) : null, h('i', { style: { height: `${Math.max(4, (e.da.size / max) * 100)}%` } }));
      const nAbw = Object.keys(e.abw || {}).length;
      tooltipAn(b, `${wochentag(tagMs(e.tag))}, ${datum(tagMs(e.tag))}<br><b>${e.da.size} Spieler</b>${nAbw ? `<br>${nAbw} abgemeldet` : ''}`);
      return b;
    }));
  return h('div', null, saeulen, h('div', { class: 'saeulen-achse' }, h('span', null, datum(tagMs(letzte[0].tag), { jahr: false })), h('span', null, datum(tagMs(letzte[letzte.length - 1].tag), { jahr: false }))));
}

function monatsListe(einheiten) {
  const m = new Map();
  for (const e of einheiten) {
    const k = e.tag.slice(0, 7);
    if (!m.has(k)) m.set(k, { k, n: 0, summe: 0 });
    const x = m.get(k); x.n++; x.summe += e.da.size;
  }
  const liste = [...m.values()];
  if (liste.length < 2) return null;
  return h('div', { class: 'monate' }, liste.map((x) => h('div', { class: 'monat' },
    h('span', { class: 'mn' }, MONATE[+x.k.slice(5, 7) - 1]),
    h('b', null, `${x.n} Training${x.n === 1 ? '' : 's'}`),
    h('span', { class: 'klein gedaempft' }, `Ø ${zahl(x.summe / x.n, 1)} Spieler`))));
}

function trainingsKarten(ctx, kader, sperren, neuZeichnen) {
  const M = ctx.M;
  const saisonAlle = trainingsEinheiten(M);
  const moeglich = Object.keys(ZEITRAEUME).filter((k) => k === 'saison' || (k === 'letzte10' ? saisonAlle.length > 10 : trainingsZeitraum(saisonAlle, k).length && trainingsZeitraum(saisonAlle, k).length < saisonAlle.length));
  let zr = sessionStorage.getItem('svgerl.anwZeitraum') || 'saison';
  if (!moeglich.includes(zr)) zr = 'saison';
  const an = anwesenheit(M, { training: zr });
  const N = an.einheiten.length;
  const alleSpiele = teamSpiele(M, M.ich, { wettbewerb: 'pflicht' }).length;
  const karten = [];

  const zeilen = an.zeilen.filter((z) => z.training || z.spiele || z.einsaetzeOefb || Object.keys(z.abw).length);
  const imTraining = [...an.zeilen].filter((z) => z.training || Object.keys(z.abw).length).sort(nachTraining);
  const fleissig = imTraining.filter((z) => z.quote >= 0.8);
  const langWeg = new Set(kader.filter((p) => LANG_WEG.includes(verfuegbarkeit(p.name, sperren).status)).map((p) => norm(p.name)));
  const selten = zeilen.filter((z) => z.training > 0 && z.quote < 0.5 && (z.spiele || z.einsaetzeOefb) && !langWeg.has(z.key)).sort((a, b) => a.quote - b.quote);
  const problem = selten.filter((z) => z.start >= 2);
  const nieDa = N >= 4 ? zeilen.filter((z) => !z.training && (z.spiele || z.einsaetzeOefb) && !langWeg.has(z.key)) : [];
  const top = imTraining.length ? imTraining.filter((z) => z.training === imTraining[0].training) : [];
  const saison = String(M.meta.saison || '').replace('-', '/');
  const zrText = zr === 'saison' ? (N ? `Saison ${saison} · seit ${datum(tagMs(an.einheiten[0].tag))}` : `Saison ${saison}`)
    : zr === 'letzte10' ? 'Die letzten 10 erfassten Trainings' : `${ZEITRAEUME[zr]} (${zr === 'herbst' ? 'Juli bis Dezember' : 'Jänner bis Juni'})`;

  // ---------- 1. Auf einen Blick ----------
  const zrWahl = moeglich.length > 1 ? segment(moeglich.map((k) => ({ wert: k, text: ZEITRAEUME[k] })), zr, (w) => { sessionStorage.setItem('svgerl.anwZeitraum', w); neuZeichnen(); }, 'Zeitraum') : null;
  const sprung = h('div', { class: 'knopfreihe' },
    h('button', { type: 'button', class: 'knopf klein', onclick: () => springeZu('training-erfassen') }, icon('plus'), 'Training erfassen'),
    h('button', { type: 'button', class: 'knopf klein', onclick: () => springeZu('excel-import') }, icon('bericht'), 'Aus Excel'));
  karten.push(karte({ titel: 'Trainings auf einen Blick', unter: zrText, klasse: 's12', aktionen: [zrWahl, sprung].filter(Boolean) },
    N ? h('div', { class: 'kennzahlen' },
      kennzahl('Trainings', N, zr === 'saison' ? `bis ${datum(tagMs(an.einheiten[N - 1].tag), { jahr: false })}` : `von ${an.alleEinheiten} in der Saison`),
      kennzahl('Ø pro Training', zahl(an.schnitt, 1), `Spieler · zuletzt ${an.einheiten[N - 1].da.size}`),
      kennzahl('Am öftesten da', top.length > 2 ? `${top.length} Spieler` : top.map((z) => z.name).join(' & '), `${top[0].training} von ${N} Trainings (${prozent(top[0].quote)})${top.length > 2 ? ` – ${top.slice(0, 4).map((z) => z.name).join(', ')}${top.length > 4 ? ' …' : ''}` : ''}`, { klasse: 'name' }),
      kennzahl('Fast immer da', fleissig.length, 'Spieler ab 80 %'),
      kennzahl('Unter 50 %', selten.length, 'Spieler mit Einsätzen, die selten trainieren'))
      : leer('Noch kein Training erfasst', 'Unten antippen, wer da war – oder eine Excel-Liste übernehmen.'),
    N ? bedeutung(`${fleissig.length ? `Fast immer da (ab 80 %): <strong>${esc(fleissig.slice(0, 10).map((z) => z.name).join(', '))}</strong>${fleissig.length > 10 ? ` und ${fleissig.length - 10} weitere` : ''}. ` : ''}${selten.length ? `Selten im Training (unter 50 %): ${esc(selten.slice(0, 8).map((z) => `${z.name} ${prozent(z.quote)}`).join(', '))}.` : 'Niemand mit Einsätzen liegt unter 50 %.'}${langWeg.size ? ` Verletzte, Kranke und dauerhaft Abwesende (${langWeg.size}) zählen hier nicht als „selten“.` : ''}`) : null,
    N ? fuerTraining(esc(problem.length ? `${problem.map((z) => z.name).join(', ')} ${problem.length === 1 ? 'stand' : 'standen'} öfter in der Startelf, ${problem.length === 1 ? 'war' : 'waren'} aber bei weniger als der Hälfte der Trainings – ansprechen und Regeln klar machen (wer trainiert, spielt).`
      : selten.length ? 'Die Trainingsbeteiligung als Kriterium für die Aufstellung offen kommunizieren – das stärkt die, die immer da sind.' : 'Starke Beteiligung – die Mannschaft zieht mit.')) : null));
  if (!N) return { karten, an, zeilen, imTraining: [] };

  // ---------- 2. Rangliste ----------
  const alleZeigen = sessionStorage.getItem('svgerl.rangAlle') === '1';
  const rang = mitRang(imTraining);
  const gezeigt = alleZeigen ? rang : rang.slice(0, 15);
  const liste = h('ol', { class: 'trainings-rang' }, gezeigt.map((z) => {
    const p = z.p || kader.find((x) => norm(x.name) === z.key) || { name: z.name };
    const vf = verfuegbarkeit(z.name, sperren);
    const li = h('li', { class: z.quote < 0.5 ? 'wenig' : '' },
      h('span', { class: 'rang' }, z.rang),
      h('button', { type: 'button', class: 'nm', onclick: () => spielerDialog(p, null, neuZeichnen) }, punkt(vf.status), z.name),
      h('span', { class: 'anz' }, h('b', null, `${z.training}×`), h('span', { class: 'gedaempft' }, ` · ${prozent(z.quote)}`)),
      h('span', { class: 'spur', 'aria-hidden': 'true' }, h('b', { style: { width: `${Math.max(2, z.quote * 100)}%` } })));
    tooltipAn(li, `<b>${esc(z.name)}</b><br>${z.training} von ${N} Trainings da (${prozent(z.quote)})${Object.keys(z.abw).length ? `<br>Abgemeldet: ${esc(abwText(z.abw))}` : ''}${z.serie >= 3 ? `<br>Zuletzt ${z.serie}× in Folge da` : ''}${z.zuletzt ? `<br>Zuletzt da: ${datum(tagMs(z.zuletzt))}` : ''}`);
    return li;
  }));
  karten.push(karte({ titel: 'Wer war am öftesten im Training?', unter: `${imTraining.length} Spieler · Platz nach Anzahl der Trainings`, klasse: 's6' },
    liste,
    rang.length > 15 ? h('button', { type: 'button', class: 'knopf text', onclick: () => { sessionStorage.setItem('svgerl.rangAlle', alleZeigen ? '0' : '1'); neuZeichnen(); } }, alleZeigen ? 'Weniger zeigen' : `Alle ${rang.length} zeigen`) : null,
    nieDa.length ? bedeutung(`Bei keinem dieser Trainings dabei, aber mit Einsätzen in der Saison: ${esc(nieDa.slice(0, 8).map((z) => z.name).join(', '))}${nieDa.length > 8 ? ` und ${nieDa.length - 8} weitere` : ''}. Vielleicht verletzt, in der Reserve oder nicht mehr im Verein?`) : null));

  // ---------- 3. Spieler pro Training ----------
  const n = an.einheiten.map((e) => e.da.size);
  const rekord = an.einheiten.reduce((m, e) => (e.da.size > m.da.size ? e : m), an.einheiten[0]);
  karten.push(karte({ titel: 'Spieler pro Training', unter: N > 30 ? 'Die letzten 30 Einheiten' : `${N} Einheiten`, klasse: 's6' },
    beteiligungChart(an.einheiten, an.schnitt),
    monatsListe(an.einheiten),
    bedeutung((() => {
      const meiste = `Die meisten waren am ${datum(tagMs(rekord.tag))} da (${rekord.da.size}).`;
      if (N < 4) return meiste;
      const a = n.slice(-3).reduce((s, x) => s + x, 0) / 3;
      const b = an.schnitt;
      return `${a < b - 2 ? `Zuletzt nur <strong>${zahl(a, 1)}</strong> Spieler pro Training – deutlich unter dem Schnitt von ${zahl(b, 1)}.` : a > b + 2 ? `Zuletzt <strong>${zahl(a, 1)}</strong> Spieler pro Training – mehr als im Schnitt (${zahl(b, 1)}).` : `Die Beteiligung ist stabil bei rund ${zahl(b, 0)} Spielern.`} ${meiste}`;
    })())));
  return { karten, an, zeilen, imTraining };
}

// ---------------------------------------------------------------- Trainingsliste (wie in Excel)
function trainingsListe(an, imTraining, neuZeichnen) {
  const tage = an.einheiten;
  const zelle = (z, e) => (e.da.has(z.key) ? 'x' : e.abw[z.key] ? GRUENDE[e.abw[z.key]] : '');
  const exportieren = () => {
    const fmt = (t) => `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}`;
    const zeilen = [['Spieler', ...tage.map((e) => fmt(e.tag)), 'Summe', 'Quote']];
    for (const z of imTraining) zeilen.push([z.name, ...tage.map((e) => zelle(z, e)), z.training, prozent(z.quote)]);
    zeilen.push(['Anwesend', ...tage.map((e) => e.da.size), '', '']);
    csvHerunterladen(`SVG-Erl-Training-${heute()}.csv`, zeilen);
  };
  const kopf = h('tr', null, h('th', { class: 'nm' }, 'Spieler'),
    tage.map((e) => h('th', { class: 'tg' }, h('button', { type: 'button', title: `${wochentag(tagMs(e.tag), true)}, ${datum(tagMs(e.tag))} – antippen zum Bearbeiten`, onclick: () => { sessionStorage.setItem('svgerl.trainingTag', e.tag); neuZeichnen(); setTimeout(() => springeZu('training-erfassen'), 60); } },
      h('span', null, wochentag(tagMs(e.tag))), h('b', null, `${+e.tag.slice(8, 10)}.${+e.tag.slice(5, 7)}.`)))),
    h('th', { class: 'sm' }, 'Summe'));
  const zeilen = imTraining.map((z) => h('tr', null, h('th', { class: 'nm', scope: 'row' }, z.name),
    tage.map((e) => {
      const w = zelle(z, e);
      return h('td', { class: w === 'x' ? 'da' : w ? 'abw' : '' }, w === 'x' ? h('i', { 'aria-label': 'da' }) : w ? h('span', { title: GRUND_TEXT[e.abw[z.key]] }, w) : '');
    }),
    h('td', { class: 'sm' }, h('b', null, z.training), h('span', { class: 'gedaempft' }, ` ${prozent(z.quote)}`))));
  const fuss = h('tr', { class: 'summe' }, h('th', { class: 'nm', scope: 'row' }, 'Anwesend'), tage.map((e) => h('td', null, e.da.size)), h('td', { class: 'sm' }, `Ø ${zahl(an.schnitt, 1)}`));
  const wrap = h('div', { class: 'matrix-wrap' }, h('table', { class: 'trainings-matrix' }, h('thead', null, kopf), h('tbody', null, zeilen), h('tfoot', null, fuss)));
  requestAnimationFrame(() => { wrap.scrollLeft = wrap.scrollWidth; }); // neueste Trainings rechts sichtbar
  return karte({ titel: 'Trainingsliste', unter: 'Wie eine Excel-Liste: ● = da · E entschuldigt · V verletzt · K krank · U Urlaub · Datum antippen zum Bearbeiten', klasse: 's12',
    aktionen: [h('button', { type: 'button', class: 'knopf klein', onclick: exportieren, title: 'Als Datei speichern, die sich in Excel öffnet' }, icon('speichern'), 'Für Excel herunterladen')] },
  wrap);
}

// ---------------------------------------------------------------- Anwesenheit je Spieler (Training + Spiele)
function anwesenheitTabelle(an, zeilen, kader, sperren, neuZeichnen, alleSpiele) {
  const spalten = [
    { key: 'name', titel: 'Spieler', wert: (z) => z.name, zelle: (z) => {
      const p = z.p || kader.find((x) => norm(x.name) === z.key) || { name: z.name };
      const vf = verfuegbarkeit(z.name, sperren);
      return h('button', { type: 'button', class: 'knopf text', style: { padding: '2px 0', minHeight: 0, fontWeight: 600, textAlign: 'left' }, onclick: () => spielerDialog(p, null, neuZeichnen) }, punkt(vf.status), z.name);
    } },
    { key: 'quote', titel: 'Training', r: true, wert: (z) => z.quote, titelLang: 'Anteil der erfassten Trainings', zelle: (z) => (z.quote === null ? '–' : h('div', { class: 'mb mb-quote' }, h('i', { style: { width: `${Math.round(z.quote * 100)}%`, background: z.quote < 0.5 ? 'var(--warnung)' : 'var(--sieg)' } }), h('span', null, `${z.training}/${an.einheiten.length}`))) },
    { key: 'verlauf', titel: 'Letzte Trainings', sortierbar: false, zelle: (z) => (z.verlauf.length ? h('span', { class: 'punkte-reihe', 'aria-label': `${z.verlauf.filter((v) => v.da).length} von ${z.verlauf.length} da` }, z.verlauf.map((v) => { const i = h('i', { class: v.da ? 'da' : '' }); tooltipAn(i, `${datum(tagMs(v.tag), { jahr: false })}: ${v.da ? 'da' : 'nicht da'}`); return i; })) : '–') },
    { key: 'spiele', titel: 'Spiele dabei', r: true, wert: (z) => (an.spiele.length ? z.spiele : null), zelle: (z) => (an.spiele.length ? `${z.spiele}/${an.spiele.length}` : '–'), titelLang: 'Im Spieltagskader (Startelf oder Bank) – aus „Wer war dabei?“ oder Spielbericht' },
    { key: 'start', titel: 'Startelf', r: true, wert: (z) => (an.spiele.length ? z.start : null) },
    { key: 'oefb', titel: 'Einsätze ÖFB', r: true, wert: (z) => z.einsaetzeOefb, titelLang: 'Einsätze laut ÖFB-Kader (ganze Saison, auch Kurzeinsätze)' },
  ];
  return karte({ titel: 'Training und Spiele je Spieler', unter: `Spalten antippen zum Sortieren · Punkte = letzte Trainings, ältestes links · Spiele erfasst: ${an.spiele.length} von ${alleSpiele}`, klasse: 's12' },
    zeilen.length ? sortierTabelle(spalten, zeilen, { start: an.einheiten.length ? 'quote' : 'oefb' }) : h('p', { class: 'klein' }, 'Noch keine Daten.'));
}

// ---------------------------------------------------------------- Check der geplanten Aufstellung
export function aufstellungCheck(ctx, kader, sperren, formation = null, titel = 'Check der Aufstellung') {
  const M = ctx.M;
  const f = formation || aufstellungLesen(lies('formation|aktuell', null)) || { slots: [], bank: [] };
  const geplant = [...(f.slots || []).filter(Boolean).map((n) => ({ n, rolle: 'Startelf' })), ...(f.bank || []).map((n) => ({ n, rolle: 'Bank' }))];
  const an = anwesenheit(M, { training: 'letzte10' });
  const zMap = new Map(an.zeilen.map((z) => [z.key, z]));
  const sp = new Map(sperren.map((s) => [norm(s.name), s]));
  const A = ausfallDaten(M, kader, sperren);
  const hinweise = [];
  for (const g of geplant) {
    const vf = verfuegbarkeit(g.n, sperren);
    const lage = zumSpiel(vf, A.sp?.tag);
    const z = zMap.get(norm(g.n));
    const s = sp.get(norm(g.n));
    if (lage !== 'fit') hinweise.push({ n: g.n, rolle: g.rolle, txt: ausfallText(vf), stufe: lage === 'fehlt' ? 'rot' : 'gelb' });
    else if (s && s.status === 'warnung1') hinweise.push({ n: g.n, rolle: g.rolle, txt: 'Nächste Gelbe = Sperre', stufe: 'gelb' });
    if (z && z.quote !== null && an.einheiten.length >= 4 && z.quote < 0.5) hinweise.push({ n: g.n, rolle: g.rolle, txt: `Nur ${z.training} von ${an.einheiten.length} Trainings`, stufe: 'gelb' });
  }
  // Fitte Spieler mit sehr guter Trainingsbeteiligung, die nicht eingeplant sind
  const eingeplant = new Set(geplant.map((g) => norm(g.n)));
  const draussen = an.einheiten.length >= 4 ? an.zeilen.filter((z) => z.quote >= 0.8 && !eingeplant.has(z.key) && verfuegbarkeit(z.name, sperren).status === 'fit').sort((a, b) => b.quote - a.quote).slice(0, 6) : [];
  return karte({ titel, unter: 'Ausfälle, Sperrgefahr und Trainingsbeteiligung (letzte 10 Einheiten)', klasse: 's6' },
    h('div', { class: 'check-ausfaelle' },
      h('div', { class: 'check-ausfaelle-kopf' }, h('b', null, A.aus.length ? `Nicht voll verfügbar${A.sp ? ` am ${tagText(A.sp.tag)}` : ''} (${A.aus.length})` : 'Ausfälle'),
        h('button', { type: 'button', class: 'knopf klein text', onclick: () => ausfallEintragen(kader, sperren, (p, v) => spielerDialog(p, null, () => ctx.render(), v)) }, icon('plus'), 'Ausfall eintragen')),
      ausfallKurz(A, { leerText: 'Niemand ist als verletzt, krank oder abwesend eingetragen.' })),
    !geplant.length ? h('p', { class: 'klein' }, 'Noch niemand eingeplant – links auf die Positionen tippen.')
      : hinweise.length ? h('div', { class: 'sperrliste' }, hinweise.map((x) => h('div', { class: 'sperre' }, h('div', { class: 'text' }, h('b', null, x.n), h('span', { class: 'klein' }, `${x.rolle} · ${x.txt}`)), h('span', { class: `pille ${x.stufe}` }, x.stufe === 'rot' ? 'fehlt' : 'prüfen'))))
        : h('p', { class: 'infobox' }, h('b', null, '✓ Passt: '), `Alle ${geplant.length} eingeplanten Spieler sind fit${an.einheiten.length >= 4 ? ' und waren bei mindestens der Hälfte der Trainings' : ''}.`),
    draussen.length ? bedeutung(`Nicht eingeplant, aber fast immer im Training: <strong>${esc(draussen.map((z) => `${z.name} (${z.training}/${an.einheiten.length})`).join(', '))}</strong>.`) : null,
    an.einheiten.length < 4 ? h('p', { class: 'klein', style: { marginTop: '8px' } }, 'Ab 4 erfassten Trainings prüft der Check auch die Trainingsbeteiligung.') : null);
}

// ---------------------------------------------------------------- Seite
const REITER = [
  { id: 'spieler', text: 'Spieler' },
  { id: 'scorer', text: 'Scorer', titel: 'Scorer-Tabelle (Tore + Vorlagen) und Vorlagen eintragen' },
  { id: 'startelf', text: 'Startelf & Minuten' },
  { id: 'training', text: 'Training & Anwesenheit' },
  { id: 'aufstellung', text: 'Aufstellung' },
  { id: 'vorschlaege', text: 'Vorschläge', titel: 'Aufstellungsvorschläge der Trainer austauschen' },
];

export default function seite(ctx, [param, unter]) {
  const M = ctx.M, ich = M.ich, f = ctx.filter;
  const team = M.teams[ich];
  const wrap = h('div');
  const neuZeichnen = () => ctx.render();
  const reiter = waehleReiter('kader', REITER, param);
  wrap.appendChild(h('div', { class: 'seitenkopf' }, h('h1', null, 'Kader & Spieler'),
    h('p', { class: 'untertitel' }, `${team?.kader?.length || 0} Spieler im ÖFB-Kader${team?.kaderStand ? ` · Stand ${datum(Date.parse(team.kaderStand))}` : ''}`)));
  const nVorschlaege = vorschlaegeFuersSpiel(M).length;
  wrap.appendChild(reiterLeiste('kader', REITER.map((r) => (r.id === 'vorschlaege' && nVorschlaege ? { ...r, zahl: nVorschlaege } : r)), reiter));
  if (!team?.kader?.length) { wrap.appendChild(leer('Kein Kader gefunden', 'Der Kader konnte beim letzten Abruf nicht gelesen werden.')); return wrap; }
  if (reiter === 'spieler' || reiter === 'startelf') wrap.appendChild(filterleiste(ctx, { ausreisser: false, wettbewerb: false }));
  if (reiter === 'scorer') wrap.appendChild(filterleiste(ctx, { ausreisser: false, hatCup: M.spiele.some((s) => s.art !== 'Liga' && (s.heim === ich || s.gast === ich)) }));

  const sperren = sperrStatus(M, ich);
  const kader = [...team.kader].sort((a, b) => (+a.nr || 99) - (+b.nr || 99));
  const raster = h('div', { class: 'raster', style: { marginTop: '16px' } });
  wrap.appendChild(raster);

  if (reiter === 'startelf') {
    const ts = teamSpiele(M, ich, { wettbewerb: 'pflicht', zeitraum: f.zeitraum, ausreisser: true });
    const { karten } = startelfKarten(ctx, ich, ts, { eigen: true, kurz: M.meta.anzeigeName || 'Wir' });
    karten.forEach((k) => raster.appendChild(k));
    raster.appendChild(oefbEinsaetzeKarte(M, ich, { klasse: 's4', eigen: true }));
    return wrap;
  }
  if (reiter === 'training') {
    const alleSpiele = teamSpiele(M, ich, { wettbewerb: 'pflicht' }).length;
    const { karten, an, zeilen, imTraining } = trainingsKarten(ctx, kader, sperren, neuZeichnen);
    karten.forEach((k) => raster.appendChild(k));
    raster.appendChild(trainingKarte(kader, neuZeichnen));
    raster.appendChild(importKarte(ctx, kader, neuZeichnen));
    if (an.einheiten.length) raster.appendChild(trainingsListe(an, imTraining, neuZeichnen));
    raster.appendChild(anwesenheitTabelle(an, zeilen, kader, sperren, neuZeichnen, alleSpiele));
    return wrap;
  }
  if (reiter === 'scorer') {
    scorerReiter(ctx, neuZeichnen).forEach((k) => raster.appendChild(k));
    return wrap;
  }
  if (reiter === 'aufstellung') {
    raster.appendChild(aufstellungKarte(ctx, kader, sperren, null, neuZeichnen));
    raster.appendChild(aufstellungCheck(ctx, kader, sperren));
    return wrap;
  }
  if (reiter === 'vorschlaege') {
    const karten = unter ? vorschlagDetail(ctx, kader, sperren, unter, neuZeichnen) : vorschlagReiter(ctx, kader, sperren, neuZeichnen);
    karten.forEach((k) => raster.appendChild(k));
    return wrap;
  }

  // ---------- Reiter „Spieler“: Ausfälle ----------
  raster.appendChild(ausfallKarte(M, kader, sperren, { bearbeiten: (p, v) => spielerDialog(p, null, neuZeichnen, v), nachher: neuZeichnen, klasse: 's6' }));

  // ---------- Gelbsperren ----------
  const erste = M.einst.gelbErste ?? 5, danach = M.einst.gelbDanach ?? 4;
  raster.appendChild(karte({ titel: 'Gelbsperren', unter: `Regel: ${erste}. Gelbe = 1 Spiel Sperre, danach jede ${danach}. weitere`, klasse: 's6', aktionen: [hilfe(`Laut ÖFB-Rechtspflegeordnung (§ 17–20): Nach der ${erste}. Gelben Karte ist ein Spieler für das nächste Meisterschaftsspiel gesperrt, danach nach jeder weiteren ${danach}. (also ${erste}., ${erste + danach}., ${erste + 2 * danach}. …). Gelb-Rot = automatisch 1 Spiel gesperrt; die Gelbe vor der Gelb-Roten zählt nicht mit. Rot = Sperre durch den Strafsenat. Cup-Karten werden getrennt gezählt. Die Zählung gilt für die ganze Saison.`)] },
    sperren.length ? h('div', { class: 'sperrliste' }, sperren.map((s) => {
      const aufSchwelle = (s.status === 'gesperrt' && /Gelbe/.test(s.grund)) || s.status === 'evtl';
      const ziel = aufSchwelle ? s.gelb : (s.naechsteSchwelle || s.gelb);
      const bisSchwelle = ziel > erste ? ziel - danach : 0;
      const kaestchen = [];
      for (let i = bisSchwelle + 1; i <= ziel; i++) kaestchen.push(h('i', { class: i <= s.gelb ? '' : 'leer' }));
      if (s.status === 'gesperrt' && /Rot/.test(s.grund)) kaestchen.push(h('i', { class: 'rot' }));
      return h('div', { class: 'sperre' },
        h('span', { class: 'karten', 'aria-label': `${s.gelb} Gelbe Karten` }, kaestchen),
        h('div', { class: 'text' }, h('b', null, `${s.nr ? `#${s.nr} ` : ''}${s.name}`), h('span', { class: 'klein' }, `${s.gelb} Gelbe${s.gelbrot ? ` · ${s.gelbrot}× Gelb-Rot` : ''}${s.rot ? ` · ${s.rot}× Rot` : ''} – ${s.grund}`)),
        h('span', { class: `pille ${s.status === 'gesperrt' ? 'rot' : s.status === 'warnung1' ? 'gelb' : ''}` }, s.status === 'gesperrt' ? 'gesperrt' : s.status === 'warnung1' ? '1 vor Sperre' : s.status === 'warnung2' ? '2 vor Sperre' : 'prüfen'));
    })) : h('p', { class: 'klein' }, 'Niemand ist gesperrt oder steht kurz vor einer Sperre.'),
    bedeutung('Die Karten zählt der ÖFB im Kader mit. Ob eine Sperre schon abgesessen ist, sieht das Dashboard nur mit übernommenem Spielbericht sicher – bei „prüfen“ bitte kurz nachsehen.'),
    sperren.some((s) => s.status === 'warnung1') ? fuerTraining(esc(`${sperren.filter((s) => s.status === 'warnung1').map((s) => s.name).join(', ')}: nächste Gelbe = Sperre. Vor wichtigen Spielen ansprechen (keine unnötigen Fouls, kein Meckern) oder bewusst vor einem leichteren Gegner „absitzen“ lassen.`)) : null));

  // ---------- Spielertabelle ----------
  const saison = f.zeitraum === 'saison';
  const st = spielerTabelle(M, ich, { wettbewerb: 'liga', zeitraum: f.zeitraum, ausreisser: true });
  const tq = trainingsQuoten();
  const mitBericht = st.berichte > 0;
  const nurAktive = sessionStorage.getItem('svgerl.nurAktive') !== '0';
  const zeilen = st.zeilen.filter((z) => !nurAktive || (z.einsaetzeKader || 0) > 0 || z.berichtSpiele > 0 || z.toreSpiele > 0);
  const spalten = [
    { key: 'nr', titel: '#', r: true, wert: (z) => +z.nr || 999, zelle: (z) => z.nr || '' },
    { key: 'name', titel: 'Spieler', wert: (z) => z.name, zelle: (z) => {
      const p = kader.find((x) => norm(x.name) === norm(z.name)) || { name: z.name, nr: z.nr };
      const vf = verfuegbarkeit(z.name, sperren);
      return h('button', { type: 'button', class: 'knopf text', style: { padding: '2px 0', minHeight: 0, fontWeight: 600, textAlign: 'left' }, onclick: () => spielerDialog(p, z, neuZeichnen), title: `${STATUS_T[vf.status]}${vf.notiz ? ` – ${vf.notiz}` : ''}` }, punkt(vf.status), z.name);
    } },
    { key: 'pos', titel: 'Pos.', wert: (z) => positionVon(z) || 'zz', zelle: (z) => positionVon(z) || h('span', { class: 'gedaempft' }, '–') },
    { key: 'einsaetze', titel: 'Einsätze', r: true, wert: (z) => (saison ? z.einsaetzeKader : z.berichtSpiele), titelLang: 'Einsätze (laut ÖFB-Kader)' },
    mitBericht ? { key: 'minuten', titel: 'Min.', r: true, wert: (z) => z.minuten, titelLang: 'Einsatzminuten (aus Spielberichten)' } : null,
    { key: 'tore', titel: 'Tore', r: true, wert: (z) => (saison ? z.toreKader ?? z.toreSpiele : z.toreSpiele) },
    { key: 'vorlagen', titel: 'Vorl.', r: true, wert: (z) => z.vorlagen || null, titelLang: 'Torvorlagen (selbst eingetragen – Reiter „Scorer“)' },
    mitBericht ? { key: 'joker', titel: 'Joker', r: true, wert: (z) => z.joker, titelLang: 'Jokertore: Tore nach Einwechslung' } : null,
    { key: 'gelb', titel: 'Gelb', r: true, wert: (z) => (saison ? z.gelb : z.kartenSpiele.GELB), zelle: (z) => { const g = saison ? z.gelb : z.kartenSpiele.GELB; return g ? h('span', { class: g >= erste - 1 && saison ? 'minus' : '' }, g) : '0'; } },
    { key: 'gelbrot', titel: 'G-R', r: true, wert: (z) => (saison ? z.gelbrot : z.kartenSpiele.GR), titelLang: 'Gelb-Rot' },
    { key: 'rot', titel: 'Rot', r: true, wert: (z) => (saison ? z.rot : z.kartenSpiele.ROT) },
    tq.anzahl ? { key: 'training', titel: 'Training', r: true, wert: (z) => tq.quote(z.name), zelle: (z) => (tq.quote(z.name) === null ? '–' : `${Math.round(tq.quote(z.name) * 100)} %`), titelLang: `Trainingsbeteiligung (letzte ${tq.anzahl} erfasste Einheiten)` } : null,
  ].filter(Boolean);
  const topTor = [...zeilen].sort((a, b) => (b.toreKader ?? b.toreSpiele) - (a.toreKader ?? a.toreSpiele))[0];
  const toreGesamt = zeilen.reduce((s, z) => s + ((saison ? z.toreKader : z.toreSpiele) || 0), 0);
  const verschiedene = zeilen.filter((z) => ((saison ? z.toreKader : z.toreSpiele) || 0) > 0).length;
  raster.appendChild(karte({ titel: 'Spielertabelle', unter: saison ? 'Einsätze, Tore und Karten laut ÖFB' : `${filterText(f)} – Tore und Karten aus den Spielen dieses Zeitraums`, klasse: 's12',
    aktionen: [schalter('Nur mit Einsatz', nurAktive, (an) => { sessionStorage.setItem('svgerl.nurAktive', an ? '1' : '0'); neuZeichnen(); })] },
    sortierTabelle(spalten, zeilen, { start: 'einsaetze', zeilenKlasse: (z) => (z.nichtImKader ? 'gedaempft' : '') }),
    bedeutung(`${verschiedene} verschiedene Torschützen, ${toreGesamt} Tore. ${topTor && toreGesamt ? `Bester Schütze: <strong>${esc(topTor.name)}</strong> (${saison ? topTor.toreKader : topTor.toreSpiele}).` : ''} Namen antippen für Verfügbarkeit und Position. Startelf und Minuten: Reiter „Startelf & Minuten“. Tore + Vorlagen: Reiter „Scorer“.`),
    fuerTraining(esc(verschiedene <= 3 && toreGesamt >= 5 ? 'Die Tore hängen an wenigen Spielern – Abschlusstraining für Mittelfeld und Abwehr (Standards!) einbauen, um unberechenbarer zu werden.' : 'Torgefahr ist breit verteilt – gut für die Unberechenbarkeit.'))));
  return wrap;
}
