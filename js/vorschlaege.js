// Aufstellungsvorschläge austauschen: Jeder Trainer legt eigene Vorschläge an, die anderen sehen sie,
// geben „Daumen hoch“, kommentieren und vergleichen sie mit der aktuellen Aufstellung. Wer die Aufstellung
// macht, übernimmt den besten Vorschlag mit einem Tipp (die bisherige Aufstellung wird vorher als Vorschlag gesichert).
// Speicher: vorschlag|ID, Kommentare vkomm|ID|KID, Daumen vstimme|ID|WER – jeder Kommentar und jede Stimme ist ein
// eigener Eintrag, damit sich gleichzeitige Eingaben mehrerer Trainer nie gegenseitig überschreiben.
import { h, karte, datum, datumZeit, toast, dialog, icon, leer, hilfe } from './ui.js';
import { lies, schreib, loesche, alle, info, trainerName, geraetSpeichern, geraetId, syncAktiv } from './speicher.js';
import { norm } from './daten.js';
import { naechstesSpiel } from './analyse.js';
import { SYSTEME, formationNormal, aufstellungLesen, spielfeldSvg, unterschied } from './formation.js';
import { verfuegbarkeit, zumSpiel, spielTag, ausfallText, LAGE_TEXT, tagText } from './ausfaelle.js';
import { aufstellungKarte, aufstellungCheck } from './seite-kader.js';

const GESEHEN = 'svgerl.gesehen.v1';
export const neueId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const kurz = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
/** Wie kurz(), aber Zeilenumbrüche bleiben (Notizen, Kommentare). */
const textKurz = (s, n) => String(s || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const istMeins = (v) => !v?.von || (!!trainerName() && norm(v.von) === norm(trainerName()));
const stimmKey = () => norm(trainerName()) || `geraet-${geraetId()}`;

// ---------------------------------------------------------------- Daten
// Alles, was aus dem Team-Speicher kommt, wird beim Lesen in eine feste Form gebracht – ein kaputter oder
// absichtlich verfälschter Eintrag darf keine Seite zum Absturz bringen.
const zahl = (x) => (Number.isFinite(x) && x > 0 ? x : 0);
const aktuelle = () => aufstellungLesen(lies('formation|aktuell', null));
/** Ein Vorschlag so, wie er gespeichert wird (nur bekannte Felder). */
function gespeichertesFormat(id) {
  const v = vorschlaege().find((x) => x.id === id);
  if (!v) return {};
  const { id: _i, t: _t, zuletztVon: _z, ...rest } = v;
  return rest;
}
const textOder = (x, n) => (typeof x === 'string' ? kurz(x, n) : '');
export function vorschlaege() {
  return alle('vorschlag|').filter((x) => x.v && typeof x.v === 'object' && !Array.isArray(x.v))
    .map((x) => {
      const v = x.v;
      return {
        ...formationNormal(v), id: x.key.slice('vorschlag|'.length), titel: textOder(v.titel, 60) || 'Vorschlag', von: textOder(v.von, 40),
        erstellt: zahl(v.erstellt) || x.t, geaendert: zahl(v.geaendert) || x.t, spiel: typeof v.spiel === 'string' || typeof v.spiel === 'number' ? String(v.spiel) : null,
        gegner: textOder(v.gegner, 80) || null, spielDatum: zahl(v.spielDatum) || null, notiz: typeof v.notiz === 'string' ? textKurz(v.notiz, 1000) : '',
        t: x.t, zuletztVon: textOder(x.von, 40),
      };
    })
    .sort((a, b) => (b.geaendert || b.t || 0) - (a.geaendert || a.t || 0));
}
const kommentare = (id) => alle(`vkomm|${id}|`).filter((x) => typeof x.v?.text === 'string' && x.v.text.trim())
  .map((x) => ({ key: x.key, text: textKurz(x.v.text, 1000), von: textOder(x.v.von, 40), zeit: zahl(x.v.zeit) || x.t })).sort((a, b) => (a.zeit || 0) - (b.zeit || 0));
const stimmen = (id) => alle(`vstimme|${id}|`).filter((x) => x.v?.ja === true).map((x) => ({ key: x.key, name: textOder(x.v.name, 40) || 'jemand' }));
function naechstes(M) {
  const ns = naechstesSpiel(M, M.ich);
  const gegner = ns ? (ns.heim === M.ich ? ns.gastInfo : ns.heimInfo) : null;
  return { ns, gegner };
}
/** Vorschläge fürs nächste Spiel (ohne nächstes Spiel: die ohne Spielbezug). */
export function vorschlaegeFuersSpiel(M) {
  const { ns } = naechstes(M);
  return vorschlaege().filter((v) => (ns ? v.spiel === ns.id : !v.spiel));
}
function gesehen() { try { return JSON.parse(localStorage.getItem(GESEHEN)) || {}; } catch { return {}; } }
function gesehenSetzen(werte) { try { localStorage.setItem(GESEHEN, JSON.stringify({ ...gesehen(), ...werte })); } catch { /* egal */ } }

/** Ohne Namen weiß niemand, von wem ein Vorschlag ist – einmal fragen und auf dem Gerät merken. */
async function nameSicherstellen() {
  if (trainerName()) return trainerName();
  const f = h('input', { type: 'text', placeholder: 'z. B. Hans', maxlength: 40, autocomplete: 'nickname' });
  setTimeout(() => f.focus(), 50);
  const ok = await dialog({ titel: 'Wie heißt du?', inhalt: h('div', null, h('p', null, 'Dein Name steht bei deinen Vorschlägen und Kommentaren, damit die Kollegen wissen, von wem sie sind. Er wird auf diesem Gerät gemerkt (änderbar unter Einstellungen → Trainer-Team).'), h('div', { class: 'feld' }, h('label', null, 'Dein Name'), f)),
    knoepfe: [{ text: 'Abbrechen', wert: false }, { text: 'Weiter', wert: true, primaer: true }] });
  const name = kurz(f.value, 40);
  if (!ok || !name) return null;
  geraetSpeichern({ name });
  return name;
}

// ---------------------------------------------------------------- Anlegen, Übernehmen, Löschen
async function neuerVorschlag(ctx, vorlage, { titel: titelVorgabe, frage = true } = {}) {
  const name = await nameSicherstellen();
  if (!name) return null;
  const { ns, gegner } = naechstes(ctx.M);
  const fTitel = h('input', { type: 'text', value: titelVorgabe || `Vorschlag von ${name}`, maxlength: 60 });
  if (frage) {
    setTimeout(() => fTitel.select(), 50);
    const ok = await dialog({ titel: 'Neuer Aufstellungsvorschlag', inhalt: h('div', null,
      h('div', { class: 'feld' }, h('label', null, 'Titel ', h('small', null, '(z. B. „Offensiv mit 2 Spitzen“)')), fTitel),
      h('p', { class: 'klein' }, gegner ? `Für das nächste Spiel gegen ${gegner.name} (${datum(ns.datum, { jahr: false })}).` : 'Ohne bestimmtes Spiel.')),
    knoepfe: [{ text: 'Abbrechen', wert: false }, { text: 'Anlegen', wert: true, primaer: true }] });
    if (!ok) return null;
  }
  const id = neueId();
  const jetzt = Date.now();
  schreib(`vorschlag|${id}`, { titel: kurz(fTitel.value, 60) || 'Vorschlag', ...formationNormal(vorlage), von: name, erstellt: jetzt, geaendert: jetzt, spiel: ns?.id || null, gegner: gegner?.name || null, spielDatum: ns?.datum || null, notiz: textKurz(vorlage?.notiz, 1000) });
  return id;
}

async function uebernehmen(ctx, v) {
  const aktuell = aktuelle();
  const u = unterschied(v, aktuell);
  if (u.gleich) { toast('Die Aufstellung entspricht diesem Vorschlag schon.'); return; }
  const besetzt = formationNormal(aktuell).slots.some(Boolean) || formationNormal(aktuell).bank.length;
  const istSchonVorschlag = vorschlaege().some((x) => unterschied(x, aktuell).gleich);
  const ok = await dialog({ titel: 'Vorschlag als Aufstellung übernehmen?', inhalt: h('div', null,
    h('p', null, `„${v.titel}“ von ${v.von || 'unbekannt'} wird zur Aufstellung fürs nächste Spiel (für Druckansicht, „Wer war dabei?“ und den Check).`),
    unterschiedListe(u, 'gegenüber der bisherigen Aufstellung'),
    besetzt && !istSchonVorschlag ? h('p', { class: 'klein' }, 'Die bisherige Aufstellung geht nicht verloren: Sie wird vorher als Vorschlag „Bisherige Aufstellung“ gesichert.') : null),
  knoepfe: [{ text: 'Abbrechen', wert: false }, { text: 'Übernehmen', wert: true, primaer: true }] });
  if (!ok) return;
  if (besetzt && !istSchonVorschlag) {
    const alt = info('formation|aktuell');
    const name = trainerName() || alt?.von || '';
    const { ns, gegner } = naechstes(ctx.M);
    schreib(`vorschlag|${neueId()}`, { titel: `Bisherige Aufstellung (${datumZeit(Date.now())})`, ...formationNormal(aktuell), von: alt?.von || name, erstellt: Date.now(), geaendert: Date.now(), spiel: ns?.id || null, gegner: gegner?.name || null, spielDatum: ns?.datum || null, notiz: 'Automatisch gesichert, bevor ein Vorschlag übernommen wurde.' });
  }
  schreib('formation|aktuell', { ...formationNormal(v), ausVorschlag: v.id, ausVorschlagTitel: v.titel, ausVorschlagVon: v.von || '' });
  toast('Übernommen ✓ – das ist jetzt die Aufstellung fürs nächste Spiel');
  ctx.navigiere('kader/aufstellung');
}

async function loeschen(ctx, v) {
  const ok = await dialog({ titel: 'Vorschlag löschen?', inhalt: h('p', null, `„${v.titel}“ wird für alle Trainer gelöscht – samt Kommentaren und Daumen.`), knoepfe: [{ text: 'Abbrechen', wert: false }, { text: 'Löschen', wert: true, primaer: true }] });
  if (!ok) return;
  loesche(`vorschlag|${v.id}`);
  for (const k of kommentare(v.id)) loesche(k.key);
  for (const s of stimmen(v.id)) loesche(s.key);
  toast('Vorschlag gelöscht');
  ctx.navigiere('kader/vorschlaege');
}

async function daumen(ctx, v) {
  const name = await nameSicherstellen();
  if (!name) return;
  const key = `vstimme|${v.id}|${stimmKey()}`;
  if (lies(key, null)?.ja) loesche(key); else schreib(key, { ja: true, name });
  ctx.render();
}

// ---------------------------------------------------------------- Bausteine
/** „Neu: …, Raus: …, andere Position: …“ */
function unterschiedListe(u, wozu = 'gegenüber der aktuellen Aufstellung') {
  if (u.gleich) return h('p', { class: 'klein' }, h('span', { class: 'pille gruen' }, '✓ gleich'), ` Entspricht der aktuellen Aufstellung.`);
  const zeilen = [
    u.systemAnders ? h('li', null, h('b', null, 'Anderes System')) : null,
    u.rein.length ? h('li', null, h('b', null, 'Neu in der Startelf: '), u.rein.map((x) => `${x.n} (${x.l})`).join(', ')) : null,
    u.raus.length ? h('li', null, h('b', null, 'Nicht mehr in der Startelf: '), u.raus.map((x) => x.n).join(', ')) : null,
    u.anders.length ? h('li', null, h('b', null, 'Andere Position: '), u.anders.map((x) => `${x.n} (${x.l} statt ${x.vorher})`).join(', ')) : null,
    u.bankRein.length || u.bankRaus.length ? h('li', null, h('b', null, 'Bank: '), [u.bankRein.length ? `dazu ${u.bankRein.join(', ')}` : '', u.bankRaus.length ? `nicht mehr ${u.bankRaus.join(', ')}` : ''].filter(Boolean).join('; ')) : null,
  ].filter(Boolean);
  return h('div', { class: 'unterschied' }, h('p', { class: 'klein gedaempft' }, `Unterschied ${wozu}:`), h('ul', { class: 'liste-einfach klein' }, zeilen));
}

function lageFunktion(ctx, sperren) {
  const sp = spielTag(ctx.M);
  return { sp, lageVon: (n) => { const vf = verfuegbarkeit(n, sperren); return { vf, lage: zumSpiel(vf, sp?.tag) }; } };
}

/** Karte eines Vorschlags (Liste oder Detailansicht). */
function vorschlagKarte(ctx, v, kader, sperren, { detail = false, neu = false } = {}) {
  const f = formationNormal(v);
  const aktuell = aktuelle();
  const hatAktuell = formationNormal(aktuell).slots.some(Boolean);
  const u = unterschied(v, aktuell);
  const { sp, lageVon } = lageFunktion(ctx, sperren);
  const geplant = [...f.slots, ...f.bank].filter(Boolean).map((n) => ({ n, ...lageVon(n) }));
  const fehlen = geplant.filter((x) => x.lage === 'fehlt');
  const fraglich = geplant.filter((x) => x.lage === 'fraglich' || x.lage === 'zurueck');
  const st = stimmen(v.id);
  const ichDafuer = st.some((s) => s.key === `vstimme|${v.id}|${stimmKey()}`);
  const km = kommentare(v.id);
  const istAktuell = hatAktuell && u.gleich;
  const besetzt = f.slots.filter(Boolean).length;
  const amSpiel = sp ? ` am ${tagText(sp.tag)}` : '';
  return karte({ titel: v.titel, unter: `von ${v.von || 'unbekannt'} · ${datumZeit(v.geaendert || v.t)}${v.zuletztVon && v.von && norm(v.zuletztVon) !== norm(v.von) ? ` (zuletzt geändert von ${v.zuletztVon})` : ''}`, klasse: detail ? 's6' : 's4 vorschlag',
    aktionen: [neu ? h('span', { class: 'pille blau' }, 'neu') : null, istAktuell ? h('span', { class: 'pille gruen', title: 'Das ist die aktuelle Aufstellung fürs nächste Spiel' }, '✓ aktuell') : null, h('span', { class: 'pille' }, f.system)].filter(Boolean) },
    h('div', { class: 'vorschlag-feld' }, spielfeldSvg(SYSTEME[f.system], f.slots, kader, lageVon, { markiert: hatAktuell && !istAktuell ? u.markiert : null, label: `Vorschlag ${v.titel}: ${f.system}` })),
    hatAktuell && !istAktuell ? h('p', { class: 'klein gedaempft legende-blau' }, h('i', { class: 'punkt-blau' }), 'blau hinterlegt = anders als die aktuelle Aufstellung') : null,
    f.bank.length ? h('p', { class: 'klein' }, h('b', null, `Bank (${f.bank.length}): `), f.bank.join(', ')) : null,
    besetzt < 11 ? h('p', { class: 'klein gedaempft' }, `${besetzt} von 11 Positionen besetzt.`) : null,
    v.notiz ? h('p', { class: 'vorschlag-notiz' }, v.notiz) : null,
    fehlen.length ? h('p', { class: 'infobox rot klein' }, h('b', null, `Fehlen${amSpiel}: `), fehlen.map((x) => `${x.n} (${ausfallText(x.vf, { notiz: false })})`).join(', ')) : null,
    fraglich.length ? h('p', { class: 'infobox warn klein', style: { marginTop: '6px' } }, h('b', null, 'Fraglich: '), fraglich.map((x) => `${x.n} (${LAGE_TEXT[x.lage]})`).join(', ')) : null,
    hatAktuell && !istAktuell ? unterschiedListe(u) : null,
    h('div', { class: 'vorschlag-fuss' },
      h('button', { type: 'button', class: `knopf klein ${ichDafuer ? 'aktiv' : ''}`, 'aria-pressed': String(ichDafuer), title: st.length ? `Daumen hoch von: ${st.map((s) => s.name).join(', ')}` : 'Gefällt mir', onclick: () => daumen(ctx, v) }, '👍', st.length ? ` ${st.length}` : ''),
      st.length ? h('span', { class: 'klein gedaempft' }, st.map((s) => s.name).join(', ')) : null,
      h('span', { class: 'abstand' }),
      detail ? null : h('a', { class: 'knopf klein', href: `#/kader/vorschlaege/${encodeURIComponent(v.id)}` }, `💬 ${km.length || ''} ${istMeins(v) ? 'Bearbeiten' : 'Öffnen'}`.replace('  ', ' ')),
      istAktuell ? null : h('button', { type: 'button', class: 'knopf klein primaer', onclick: () => uebernehmen(ctx, v), title: 'Als Aufstellung fürs nächste Spiel übernehmen' }, 'Übernehmen')));
}

function kommentarKarte(ctx, v) {
  const km = kommentare(v.id);
  const feld = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'z. B. „Gute Idee, aber Huber ist nach der Verletzung noch nicht bei 90 Minuten.“' });
  const senden = async () => {
    const text = textKurz(feld.value, 1000);
    if (!text) { feld.focus(); return; }
    const name = await nameSicherstellen();
    if (!name) return;
    schreib(`vkomm|${v.id}|${neueId()}`, { text, von: name, zeit: Date.now() });
    feld.value = '';
    toast('Kommentar gespeichert');
    ctx.render();
  };
  return karte({ titel: 'Kommentare', unter: km.length ? `${km.length} Kommentar${km.length === 1 ? '' : 'e'}` : 'Noch keine – was meinst du dazu?', klasse: 's6' },
    km.length ? h('ul', { class: 'kommentare' }, km.map((k) => h('li', null,
      h('div', { class: 'kopf' }, h('b', null, k.von || 'jemand'), h('span', { class: 'gedaempft' }, datumZeit(k.zeit)),
        istMeins(k) && k.von ? h('button', { type: 'button', class: 'knopf text klein', 'aria-label': 'Kommentar löschen', onclick: async () => { const ok = await dialog({ titel: 'Kommentar löschen?', inhalt: h('p', null, k.text), knoepfe: [{ text: 'Abbrechen', wert: false }, { text: 'Löschen', wert: true, primaer: true }] }); if (ok) { loesche(k.key); ctx.render(); } } }, '✕') : null),
      h('p', null, k.text)))) : null,
    h('div', { class: 'feld', style: { marginTop: '10px' } }, h('label', null, 'Dein Kommentar'), feld),
    h('div', { class: 'knopfreihe' }, h('button', { type: 'button', class: 'knopf primaer', onclick: senden }, 'Senden')));
}

/** Woher/wohin speichert der Aufstellungs-Editor? – die echte Aufstellung fürs nächste Spiel. */
export function quelleAktuell(ctx) {
  const f = aktuelle();
  const i = info('formation|aktuell');
  const anzahl = ctx?.M ? vorschlaegeFuersSpiel(ctx.M).filter((v) => !unterschied(v, f).gleich).length : 0;
  const teile = [];
  if (i?.von && i.t) teile.push(`Zuletzt geändert von ${i.von} am ${datumZeit(i.t)}`);
  if (f?.ausVorschlag) teile.push(`Grundlage: Vorschlag „${kurz(f.ausVorschlagTitel, 60)}“${f.ausVorschlagVon ? ` von ${f.ausVorschlagVon}` : ''}`);
  return {
    lesen: () => aktuelle(),
    schreiben: (wert) => { const alt = aktuelle() || {}; schreib('formation|aktuell', { ...formationNormal(wert), ...(alt.ausVorschlag ? { ausVorschlag: alt.ausVorschlag, ausVorschlagTitel: alt.ausVorschlagTitel, ausVorschlagVon: alt.ausVorschlagVon } : {}) }); },
    oben: teile.length || anzahl ? h('div', { class: 'aufstellung-info' },
      teile.length ? h('p', { class: 'klein gedaempft' }, teile.join(' · ')) : null,
      anzahl ? h('p', { class: 'infobox klein' }, `${anzahl} ${anzahl === 1 ? 'anderer Vorschlag' : 'andere Vorschläge'} fürs nächste Spiel. `, h('a', { href: '#/kader/vorschlaege' }, 'Vorschläge ansehen →')) : null) : null,
    knoepfe: ctx ? h('button', { class: 'knopf text', type: 'button', title: 'Diese Aufstellung den Kollegen als Vorschlag zeigen', onclick: async () => {
      const id = await neuerVorschlag(ctx, aktuelle(), {});
      if (id) { toast('Als Vorschlag gespeichert ✓'); ctx.navigiere(`kader/vorschlaege/${id}`); }
    } }, 'Als Vorschlag speichern') : null,
  };
}
/** … oder ein Vorschlag. */
function quelleVorschlag(ctx, v) {
  return {
    lesen: () => formationNormal(lies(`vorschlag|${v.id}`, null)),
    schreiben: (wert) => { schreib(`vorschlag|${v.id}`, { ...gespeichertesFormat(v.id), ...formationNormal(wert), geaendert: Date.now() }); },
    titel: `Vorschlag bearbeiten`,
    unter: 'Positionen antippen – die Kollegen sehen jede Änderung',
    druck: false,
    oben: null,
    knoepfe: null,
  };
}

// ---------------------------------------------------------------- Reiter „Vorschläge“
export function vorschlagReiter(ctx, kader, sperren) {
  const M = ctx.M;
  const { ns, gegner } = naechstes(M);
  const alleV = vorschlaege();
  const jetzt = alleV.filter((v) => (ns ? v.spiel === ns.id : !v.spiel));
  const frueher = alleV.filter((v) => !jetzt.includes(v));
  const zuletztGesehen = gesehen().vorschlaege || 0;
  const istNeu = (v) => !istMeins(v) && (v.geaendert || v.t || 0) > zuletztGesehen;
  // erst nach dem Zeichnen als gesehen merken
  setTimeout(() => gesehenSetzen({ vorschlaege: Date.now() }), 1500);
  const nachStimmen = (a, b) => stimmen(b.id).length - stimmen(a.id).length || (b.geaendert || 0) - (a.geaendert || 0);
  const karten = [];
  karten.push(karte({ titel: 'Aufstellungsvorschläge', unter: gegner ? `Fürs nächste Spiel gegen ${gegner.name}${ns?.datum ? ` am ${datum(ns.datum, { jahr: false })}` : ''}` : 'Kein nächstes Spiel im Spielplan', klasse: 's12',
    aktionen: [hilfe('Jeder Trainer kann eigene Aufstellungen vorschlagen. Die anderen sehen sie, geben Daumen hoch und schreiben Kommentare. „Übernehmen“ macht einen Vorschlag zur Aufstellung fürs nächste Spiel (Druckansicht, Check, „Wer war dabei?“) – die bisherige wird dabei als Vorschlag gesichert.')] },
    h('p', { class: 'klein' }, 'Jeder Trainer kann hier eigene Aufstellungen vorschlagen. Die Kollegen sehen sie, geben 👍 und kommentieren. Blau markiert ist, was sich gegenüber der aktuellen Aufstellung ändert. „Neuer Vorschlag“ startet mit der aktuellen Aufstellung, „Leer beginnen“ mit einem leeren Feld.'),
    !syncAktiv() ? h('p', { class: 'infobox warn klein' }, 'Dieses Gerät ist noch nicht mit dem Trainer-Team verbunden – Vorschläge sehen die Kollegen erst danach. ', h('a', { href: '#/einstellungen' }, 'Einstellungen → Trainer-Team')) : null,
    !trainerName() ? h('p', { class: 'infobox klein', style: { marginTop: '8px' } }, 'Tipp: Unter Einstellungen → Trainer-Team deinen Namen eintragen. Sonst fragt das Dashboard beim ersten Vorschlag danach.') : null,
    h('div', { class: 'knopfreihe', style: { marginTop: '10px' } },
      h('button', { type: 'button', class: 'knopf primaer', title: 'Startet mit der aktuellen Aufstellung – dann nur noch ändern, was anders sein soll', onclick: async () => { const id = await neuerVorschlag(ctx, aktuelle()); if (id) ctx.navigiere(`kader/vorschlaege/${id}`); } }, icon('plus'), 'Neuer Vorschlag'),
      h('button', { type: 'button', class: 'knopf', onclick: async () => { const id = await neuerVorschlag(ctx, { system: aktuelle()?.system || '4-4-2', slots: [], bank: [] }); if (id) ctx.navigiere(`kader/vorschlaege/${id}`); } }, 'Leer beginnen'),
      h('a', { class: 'knopf text', href: '#/kader/aufstellung' }, 'Zur aktuellen Aufstellung'))));
  if (!jetzt.length) karten.push(karte({ klasse: 's12' }, leer('Noch keine Vorschläge fürs nächste Spiel', 'Mit „Neuer Vorschlag“ legst du einen an – die Kollegen sehen ihn sofort.')));
  for (const v of [...jetzt].sort(nachStimmen)) karten.push(vorschlagKarte(ctx, v, kader, sperren, { neu: istNeu(v) }));
  if (frueher.length) {
    karten.push(karte({ titel: 'Frühere Vorschläge', unter: `${frueher.length} – zu anderen Spielen`, klasse: 's12' },
      h('details', { class: 'erklaerung' }, h('summary', null, 'Anzeigen'),
        h('ul', { class: 'liste-einfach' }, frueher.map((v) => h('li', null,
          h('a', { href: `#/kader/vorschlaege/${encodeURIComponent(v.id)}` }, v.titel),
          ` – ${v.von || 'unbekannt'}${v.gegner ? `, gegen ${v.gegner}` : ''}${v.spielDatum ? ` (${datum(v.spielDatum, { jahr: false })})` : ''}`))))));
  }
  return karten;
}

/** Ein Vorschlag im Detail: bearbeiten (eigener) oder ansehen, kommentieren, vergleichen, übernehmen. */
export function vorschlagDetail(ctx, kader, sperren, id, neuZeichnen) {
  const v = vorschlaege().find((x) => x.id === id);
  const zurueck = h('a', { class: 'knopf klein text', href: '#/kader/vorschlaege' }, icon('zurueck'), 'Alle Vorschläge');
  if (!v) return [karte({ klasse: 's12' }, zurueck, leer('Diesen Vorschlag gibt es nicht mehr', 'Vielleicht wurde er gelöscht.'))];
  const karten = [];
  const meins = istMeins(v);
  const kopf = karte({ klasse: 's12 vorschlag-kopf' },
    h('div', { class: 'knopfreihe', style: { alignItems: 'center' } }, zurueck,
      h('span', { class: 'abstand' }),
      meins ? null : h('button', { type: 'button', class: 'knopf klein', onclick: async () => { const nid = await neuerVorschlag(ctx, v, { titel: `${kurz(v.titel.replace(/ \(geändert\)$/, ''), 48)} (geändert)` }); if (nid) ctx.navigiere(`kader/vorschlaege/${nid}`); } }, 'Als eigene Kopie bearbeiten'),
      meins ? h('button', { type: 'button', class: 'knopf klein text', onclick: () => loeschen(ctx, v) }, 'Löschen') : null));
  karten.push(kopf);
  if (meins) {
    const fTitel = h('input', { type: 'text', value: v.titel, maxlength: 60 });
    const fNotiz = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'Idee dahinter, z. B. „Gegen Kirchdorf hoch anlaufen, deshalb Maier vorne.“' });
    fNotiz.value = v.notiz || '';
    const speichern = () => { schreib(`vorschlag|${v.id}`, { ...gespeichertesFormat(v.id), titel: kurz(fTitel.value, 60) || 'Vorschlag', notiz: textKurz(fNotiz.value, 1000), geaendert: Date.now() }); toast('Gespeichert ✓'); };
    fTitel.addEventListener('change', speichern);
    fNotiz.addEventListener('change', speichern);
    karten.push(aufstellungKarte(ctx, kader, sperren, null, neuZeichnen, quelleVorschlag(ctx, v)));
    karten.push(karte({ titel: 'Titel und Idee', unter: `Dein Vorschlag · angelegt ${datumZeit(v.erstellt)}`, klasse: 's6' },
      h('div', { class: 'feld' }, h('label', null, 'Titel'), fTitel),
      h('div', { class: 'feld' }, h('label', null, 'Idee / Begründung'), fNotiz),
      h('p', { class: 'klein gedaempft' }, 'Wird beim Verlassen des Feldes gespeichert.')));
    karten.push(vorschlagKarte(ctx, v, kader, sperren, { detail: true }));
  } else {
    karten.push(vorschlagKarte(ctx, v, kader, sperren, { detail: true }));
  }
  karten.push(kommentarKarte(ctx, v));
  karten.push(aufstellungCheck(ctx, kader, sperren, formationNormal(v), 'Check dieses Vorschlags'));
  return karten;
}
