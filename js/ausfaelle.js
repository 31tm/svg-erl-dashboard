// Ausfälle: verletzte, kranke, gesperrte und (dauerhaft) abwesende Spieler – erfassen, auf einen Blick zeigen
// und in der Aufstellung kennzeichnen.
// Gespeichert je Spieler unter verf|<schlüssel> → { status, seit, bis, notiz, name, zurueck?, war? }
// (bis = voraussichtlich zurück am; zurueck/war = wann und woraus er zuletzt wieder fit gemeldet wurde).
import { h, karte, bedeutung, fuerTraining, esc, dialog, toast, icon } from './ui.js';
import { norm } from './daten.js';
import { lies, schreib, alle, info as eintragInfo } from './speicher.js';
import { naechstesSpiel } from './analyse.js';
import { kennzahl } from './seite-team.js';

export const STATUS = [
  { k: 'fit', t: 'Fit' },
  { k: 'angeschlagen', t: 'Angeschlagen', z: '!' },
  { k: 'verletzt', t: 'Verletzt', z: '+' },
  { k: 'krank', t: 'Krank', z: 'K' },
  { k: 'gesperrt', t: 'Gesperrt', z: 'S' },
  { k: 'urlaub', t: 'Urlaub / kurz weg', z: 'U' },
  { k: 'abwesend', t: 'Dauerhaft abwesend', z: '–' },
];
export const STATUS_T = Object.fromEntries(STATUS.map((s) => [s.k, s.t]));
const ZEICHEN = Object.fromEntries(STATUS.map((s) => [s.k, s.z || '']));
/** Farben für den Druck (SVG braucht feste Werte) – passend zu .st-… in app.css */
export const STATUS_FARBE = { angeschlagen: '#d4a106', verletzt: '#c62828', krank: '#e8590c', gesperrt: '#6d28d9', urlaub: '#1971c2', abwesend: '#78716c' };
const REIHENFOLGE = ['verletzt', 'krank', 'abwesend', 'gesperrt', 'angeschlagen', 'urlaub'];
/** Wer länger fehlt, zählt nicht als „selten im Training“ */
export const LANG_WEG = ['verletzt', 'krank', 'abwesend'];
export const PLATZHALTER = {
  fit: 'z. B. kann nur dienstags trainieren',
  angeschlagen: 'z. B. Knie zwickt, nur dosiert trainieren',
  verletzt: 'z. B. Lauftraining ab Dienstag (bitte keine Diagnosen – das sehen alle Trainer)',
  krank: 'z. B. ab Donnerstag wieder da',
  gesperrt: 'z. B. Rote Karte – 2 Spiele',
  urlaub: 'z. B. Urlaub, Hochzeit, Prüfung',
  abwesend: 'z. B. Auslandssemester, Beruf, Bundesheer, Pause',
};

const TZ = 'Europe/Vienna';
export const heute = () => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date());
export const isoTag = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date(ms));
export const tagText = (iso) => (iso ? new Intl.DateTimeFormat('de-AT', { day: '2-digit', month: '2-digit' }).format(new Date(`${iso}T12:00:00`)) : '');
const tagMs = (iso) => Date.parse(`${iso}T12:00:00`);
export const tageZwischen = (a, b) => Math.round((tagMs(b) - tagMs(a)) / 864e5);
export const plusTage = (iso, n) => isoTag(tagMs(iso) + n * 864e5);
/** „5 Tage“ / „3 Wochen“ / „2 Monate“ – mit dativ: „5 Tagen“, „2 Monaten“ (für „in …“) */
function dauer(tage, dativ = false) {
  if (tage < 14) return tage === 1 ? (dativ ? '1 Tag' : '1 Tag') : `${tage} Tage${dativ ? 'n' : ''}`;
  if (tage < 60) return `${Math.round(tage / 7)} Wochen`;
  return `${Math.round(tage / 30.4)} Monate${dativ ? 'n' : ''}`;
}

export const punkt = (status) => h('span', { class: `status-punkt st-${status}`, 'aria-hidden': 'true' });
/** Kleines Zeichen in der Farbe des Grundes (+ verletzt, K krank, – dauerhaft weg …) */
export function statusZeichen(vf, extra = '') {
  if (!vf || vf.status === 'fit') return null;
  return h('span', { class: `st-zeichen st-${vf.status} ${extra}`, title: STATUS_T[vf.status], 'aria-label': STATUS_T[vf.status] }, ZEICHEN[vf.status]);
}

/** Wirksamer Status eines Spielers: manuell gesetzt, abgelaufen oder automatisch gesperrt (Gelbsperre). */
export function verfuegbarkeit(name, sperren = []) {
  const v = lies(`verf|${norm(name)}`, null);
  const sp = sperren.find((s) => norm(s.name) === norm(name) && s.status === 'gesperrt');
  if (v && v.status && v.status !== 'fit') {
    if (v.bis && v.bis < heute()) return { status: 'fit', hinweis: `Rückkehr war für ${tagText(v.bis)} geplant – bitte bestätigen`, ueberfaellig: true, manuell: v };
    return { status: v.status, seit: v.seit || null, bis: v.bis || null, notiz: v.notiz || null, manuell: v };
  }
  if (sp) return { status: 'gesperrt', notiz: sp.grund, auto: true };
  return { status: 'fit', notiz: v?.notiz, manuell: v };
}

/** Datum des nächsten Spiels (JJJJ-MM-TT) + Spiel, oder null */
export function spielTag(M) {
  const ns = naechstesSpiel(M, M.ich);
  if (!ns) return null;
  const g = ns.heim === M.ich ? ns.gastInfo : ns.heimInfo;
  return { tag: isoTag(ns.datum), ns, gegner: g?.kurz || g?.name || '' };
}
/** Für ein Spiel an diesem Tag: fit · fraglich (angeschlagen) · zurueck (Rückkehr bis dahin geplant) · fehlt */
export function zumSpiel(vf, tag) {
  if (!vf || vf.status === 'fit') return 'fit';
  if (vf.status === 'angeschlagen') return 'fraglich';
  if (vf.bis && tag && vf.bis <= tag) return 'zurueck';
  return 'fehlt';
}
export const LAGE_TEXT = { fit: 'verfügbar', fraglich: 'fraglich', zurueck: 'wohl wieder dabei', fehlt: 'fehlt' };

/** Kurzbeschreibung: „Verletzt · seit 12.11. · zurück ca. 20.12.“ */
export function ausfallText(vf, { status = true, notiz = true } = {}) {
  if (!vf || vf.status === 'fit') return '';
  const teile = [];
  if (status) teile.push(STATUS_T[vf.status]);
  if (vf.auto) { teile.push(vf.notiz); return teile.filter(Boolean).join(' · '); }
  if (vf.seit) teile.push(`seit ${tagText(vf.seit)}`);
  if (vf.bis) teile.push(`zurück ca. ${tagText(vf.bis)}`);
  else if (vf.status !== 'angeschlagen') teile.push('Rückkehr offen');
  if (notiz && vf.notiz) teile.push(vf.notiz);
  return teile.join(' · ');
}

/** Spieler wieder als fit melden (merkt sich, woraus er zurückkommt) */
export function wiederFit(p) {
  const key = `verf|${norm(p.name)}`;
  const v = lies(key, null) || {};
  schreib(key, { status: 'fit', seit: null, bis: null, notiz: null, name: p.name, zurueck: heute(),
    war: v.status && v.status !== 'fit' ? { status: v.status, seit: v.seit || null, bis: v.bis || null, notiz: v.notiz || null } : (v.war || null) });
}

/** Alle Ausfälle für die Anzeige. Aktive = Spieler mit Einsatz, Training oder Position (der ÖFB-Kader enthält auch Ehemalige). */
export function ausfallDaten(M, kader, sperren) {
  const sp = spielTag(M);
  const trainiert = new Set(alle('training|').flatMap((x) => x.v?.da || []));
  const liste = kader.map((p) => ({ p, vf: verfuegbarkeit(p.name, sperren) }));
  const aus = liste.filter((x) => x.vf.status !== 'fit').map((x) => ({ ...x, lage: zumSpiel(x.vf, sp?.tag) }))
    .sort((a, b) => REIHENFOLGE.indexOf(a.vf.status) - REIHENFOLGE.indexOf(b.vf.status) || (a.vf.bis || '9999').localeCompare(b.vf.bis || '9999') || a.p.name.localeCompare(b.p.name, 'de'));
  const aktiv = liste.filter((x) => (x.p.einsaetze || 0) > 0 || trainiert.has(norm(x.p.name)) || lies(`pos|${norm(x.p.name)}`, null) || x.vf.status !== 'fit');
  const h0 = heute();
  return {
    sp, aus, aktiv,
    fehlen: aus.filter((x) => x.lage === 'fehlt'),
    fraglich: aus.filter((x) => x.lage !== 'fehlt'),
    ueberfaellig: liste.filter((x) => x.vf.ueberfaellig),
    wiederFit: liste.filter((x) => x.vf.status === 'fit' && !x.vf.ueberfaellig && x.vf.manuell?.zurueck && tageZwischen(x.vf.manuell.zurueck, h0) <= 21),
  };
}

// ---------------------------------------------------------------- Oberfläche
/** Spieler auswählen, dann den Spieler-Dialog öffnen (mit „Verletzt“ vorausgewählt) */
export async function ausfallEintragen(kader, sperren, bearbeiten) {
  const d = document.getElementById('dialog');
  let gewaehlt = null;
  const liste = h('div', { class: 'spielerwahl' });
  const such = h('input', { type: 'search', placeholder: 'Name suchen …', 'aria-label': 'Spieler suchen', autocomplete: 'off' });
  const zeichne = () => {
    liste.innerHTML = '';
    const q = norm(such.value);
    const sortiert = [...kader].sort((a, b) => a.name.localeCompare(b.name, 'de'));
    for (const p of sortiert) {
      if (q && !norm(p.name).includes(q)) continue;
      const vf = verfuegbarkeit(p.name, sperren);
      liste.appendChild(h('button', { type: 'button', onclick: () => { gewaehlt = p; d.close('"ok"'); } },
        punkt(vf.status), h('b', { style: { minWidth: '2.2em' } }, p.nr ? `#${p.nr}` : ''), h('span', { style: { flex: 1 } }, p.name),
        vf.status !== 'fit' ? h('small', { class: 'gedaempft' }, STATUS_T[vf.status]) : null));
    }
    if (!liste.children.length) liste.appendChild(h('p', { class: 'klein' }, 'Kein Spieler mit diesem Namen im Kader.'));
  };
  such.addEventListener('input', zeichne);
  such.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = liste.querySelector('button'); if (b) { e.preventDefault(); b.click(); } } });
  zeichne();
  setTimeout(() => such.focus(), 60);
  const r = await dialog({ titel: 'Ausfall eintragen', inhalt: h('div', null, h('p', { class: 'klein' }, 'Welcher Spieler fällt aus? Danach Grund, seit wann und (wenn bekannt) bis wann eintragen.'), h('div', { class: 'feld' }, such), liste), knoepfe: [{ text: 'Abbrechen', wert: null }] });
  if (r === 'ok' && gewaehlt) bearbeiten(gewaehlt, { status: 'verletzt' });
}

function lageBadge(x, sp) {
  if (!sp) return null;
  const t = tagText(sp.tag);
  if (x.lage === 'fehlt') return h('span', { class: 'pille rot', title: `Fehlt voraussichtlich beim Spiel am ${t}${sp.gegner ? ` gegen ${sp.gegner}` : ''}` }, `fehlt am ${t}`);
  if (x.lage === 'zurueck') return h('span', { class: 'pille gelb', title: `Soll bis zum Spiel am ${t} zurück sein – vorher im Training testen` }, `zum ${t} zurück?`);
  return h('span', { class: 'pille gelb', title: `Einsatz am ${t} fraglich` }, 'fraglich');
}
const positionVon = (p) => lies(`pos|${norm(p.name)}`, null) || (p.pos === 'Tor' ? 'Tor' : '');

function ausfallZeile(x, sp, bearbeiten, nachher) {
  const { p, vf } = x;
  const info = [];
  if (vf.auto) info.push(vf.notiz, 'automatisch aus den Karten');
  else {
    if (vf.seit) { const t = tageZwischen(vf.seit, heute()); info.push(t <= 0 ? 'seit heute' : `seit ${tagText(vf.seit)} (${dauer(t)})`); }
    if (vf.bis) { const t = tageZwischen(heute(), vf.bis); info.push(`zurück ca. ${tagText(vf.bis)}${t > 0 ? ` (in ${dauer(t, true)})` : ' (heute)'}`); }
    else if (vf.status !== 'angeschlagen') info.push('Rückkehr offen');
    if (vf.notiz) info.push(vf.notiz);
    const ei = eintragInfo(`verf|${norm(p.name)}`);
    if (ei?.von) info.push(`eingetragen von ${ei.von}`);
  }
  const pos = positionVon(p);
  return h('div', { class: `ausfall lage-${x.lage}` },
    h('button', { type: 'button', class: 'ausfall-name', onclick: () => bearbeiten(p), title: 'Antippen zum Bearbeiten' },
      h('span', null, statusZeichen(vf), h('b', null, `${p.nr ? `#${p.nr} ` : ''}${p.name}`), pos ? h('small', { class: 'gedaempft' }, ` · ${pos}`) : null),
      h('span', { class: 'klein ausfall-info' }, info.filter(Boolean).join(' · '))),
    h('div', { class: 'ausfall-rechts' }, lageBadge(x, sp),
      vf.auto ? null : h('button', { type: 'button', class: 'knopf klein', title: `${p.name} wieder als fit melden`, onclick: () => { wiederFit(p); toast(`${p.name} ist wieder fit ✓`); nachher(); } }, '✓ Wieder fit')));
}

/** Große Karte „Ausfälle auf einen Blick“ (Kader → Spieler) */
export function ausfallKarte(M, kader, sperren, { bearbeiten, nachher, klasse = 's6' }) {
  const A = ausfallDaten(M, kader, sperren);
  const zaehl = (...k) => A.aus.filter((x) => k.includes(x.vf.status)).length;
  const verfuegbar = A.aktiv.filter((x) => x.vf.status === 'fit').length;
  const gruppen = REIHENFOLGE.map((k) => ({ k, liste: A.aus.filter((x) => x.vf.status === k) })).filter((g) => g.liste.length);
  const nn = (x) => x.p.name.split(' ').slice(-1)[0];
  return karte({ titel: 'Ausfälle auf einen Blick', unter: 'Verletzt, krank, gesperrt oder länger weg · Name antippen zum Ändern', klasse, id: 'ausfaelle',
    aktionen: [h('button', { type: 'button', class: 'knopf klein primaer', onclick: () => ausfallEintragen(kader, sperren, bearbeiten) }, icon('plus'), 'Ausfall eintragen')] },
    h('div', { class: 'kennzahlen' },
      kennzahl('Verfügbar', verfuegbar, `von ${A.aktiv.length} aktiven Spielern`),
      kennzahl('Verletzt / krank', zaehl('verletzt', 'krank'), zaehl('angeschlagen') ? `dazu ${zaehl('angeschlagen')} angeschlagen` : 'Spieler'),
      kennzahl('Dauerhaft weg', zaehl('abwesend'), zaehl('urlaub') ? `dazu ${zaehl('urlaub')} kurz weg` : 'Spieler')),
    A.ueberfaellig.length ? h('div', { class: 'infobox warn ausfall-pruefen' }, h('b', null, 'Bitte bestätigen: '),
      A.ueberfaellig.map(({ p, vf }) => h('div', { class: 'ausfall-pruefen-zeile' },
        h('span', null, `${p.name} (${STATUS_T[vf.manuell.status] || 'abwesend'}) – Rückkehr war für ${tagText(vf.manuell.bis)} geplant.`),
        h('span', { class: 'knopfreihe' },
          h('button', { type: 'button', class: 'knopf klein', onclick: () => { wiederFit(p); toast(`${p.name} ist wieder fit ✓`); nachher(); } }, '✓ Ist wieder fit'),
          h('button', { type: 'button', class: 'knopf klein text', onclick: () => bearbeiten(p) }, 'Noch nicht – verlängern'))))) : null,
    gruppen.length
      ? h('div', { class: 'ausfall-gruppen' }, gruppen.map((g) => h('section', { class: 'ausfall-gruppe' },
        h('h3', null, punkt(g.k), `${STATUS_T[g.k]} (${g.liste.length})`),
        g.liste.map((x) => ausfallZeile(x, A.sp, bearbeiten, nachher)))))
      : h('p', { class: 'infobox', style: { marginTop: '12px' } }, h('b', null, '✓ Alle fit. '), 'Verletzte, kranke oder länger abwesende Spieler über „Ausfall eintragen“ eintragen.'),
    A.wiederFit.length ? h('p', { class: 'klein wieder-fit' }, h('b', null, 'Wieder dabei: '),
      A.wiederFit.map(({ p, vf }) => `${p.name} (seit ${tagText(vf.manuell.zurueck)}${vf.manuell.war?.status ? `, war ${STATUS_T[vf.manuell.war.status].toLowerCase()}` : ''})`).join(', ')) : null,
    A.sp && A.aus.length ? bedeutung(`Fürs nächste Spiel am ${tagText(A.sp.tag)}${A.sp.gegner ? ` gegen ${esc(A.sp.gegner)}` : ''} ${A.fehlen.length ? `fehlen voraussichtlich <strong>${A.fehlen.length}</strong>: ${esc(A.fehlen.map((x) => x.p.name).join(', '))}` : 'fehlt voraussichtlich niemand'}.${A.fraglich.length ? ` Fraglich oder wohl wieder dabei: ${esc(A.fraglich.map((x) => x.p.name).join(', '))}.` : ''}`) : null,
    fuerTraining(esc(A.fehlen.length >= 4 ? `${A.fehlen.length} Ausfälle – Trainingsformen auf die verfügbare Spielerzahl anpassen und Ersatzspieler gezielt auf die freien Positionen vorbereiten.`
      : A.aus.length ? `Ersatz für ${A.aus.map(nn).join(', ')} im Training einspielen${A.fraglich.length ? `; ${A.fraglich.map(nn).join(', ')} vor dem Spiel im Training testen` : ''}.`
        : 'Volle Auswahl – Konkurrenzkampf im Training nutzen.')));
}

/** Kurze Liste (Übersicht, Aufstellung): Zeichen + Name + bis wann */
export function ausfallKurz(A, { leerText = 'Niemand fällt aus.' } = {}) {
  if (!A.aus.length) return h('p', { class: 'klein gedaempft' }, leerText);
  return h('div', { class: 'ausfall-kurz' }, A.aus.map((x) => {
    const bis = x.vf.auto ? 'Gelbsperre' : x.vf.bis ? `bis ${tagText(x.vf.bis)}` : x.vf.status === 'angeschlagen' ? 'fraglich' : 'offen';
    return h('span', { class: `ausfall-chip lage-${x.lage}`, title: `${x.p.name}: ${ausfallText(x.vf)}${A.sp ? ` – ${LAGE_TEXT[x.lage]} am ${tagText(A.sp.tag)}` : ''}` },
      statusZeichen(x.vf), h('b', null, x.p.name.split(' ').slice(-1)[0]), h('span', { class: 'gedaempft' }, bis));
  }));
}
