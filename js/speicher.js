// Dauerhafte Ablage der manuellen Eingaben.
// Immer im Browser (localStorage). Optional zusätzlich in einem privaten GitHub-Repository („Trainer-Team“):
// Dann sehen alle Trainer und alle ihre Geräte dieselben Eingaben (Training, Ausfälle, Aufstellung,
// Vorschläge, Spielberichte …). Jeder Eintrag trägt Zeitstempel und Namen des Trainers; beim Zusammenführen
// gewinnt der neuere Eintrag. Gelöschtes wird als null gemerkt. Beim Training wird je Spieler zusammengeführt,
// damit zwei Trainer gleichzeitig abhaken können, ohne sich zu überschreiben.
import { dateiLesen, dateiSchreiben, repoAusAdresse, repoPruefen } from './github.js';

const LS = { eingaben: 'svgerl.eingaben.v1', berichte: 'svgerl.berichte.v1', geraet: 'svgerl.geraet.v1', sync: 'svgerl.sync.v1' };
const DATEIEN = { eingaben: 'eingaben.json', berichte: 'spielberichte.json' };
const SYNC_TAKT_MS = 90e3; // so oft holt ein offenes Dashboard die Eingaben der Kollegen
const KEY_MUSTER = /^[a-z]{2,20}\|[^\u0000-\u001f]{1,300}$/;

function laden(key) { try { const o = JSON.parse(localStorage.getItem(key)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } }
function sichern(key, obj) {
  try { localStorage.setItem(key, JSON.stringify(obj)); return true; }
  catch (e) { console.warn('Speichern fehlgeschlagen', e); return false; }
}

const stores = { eingaben: laden(LS.eingaben), berichte: laden(LS.berichte) };
const zuhoerer = new Set();
let syncTimer = null;
let syncLaeuft = null;
let syncNochmal = false;
export const syncStatus = { zustand: 'lokal', text: 'Nur auf diesem Gerät gespeichert', zeit: null };

function storeFuer(key) { return key.startsWith('bericht|') ? 'berichte' : 'eingaben'; }

// ---------- Geräte-Einstellungen (werden NIE synchronisiert: Schlüssel bleiben auf dem Gerät) ----------
// token      = Team-Schlüssel: nur Lesen/Schreiben im privaten Notiz-Repository (darf an Kollegen gehen)
// abrufToken = optional, nur für den Betreuer: Abruf starten und config.json ändern im Dashboard-Repository
export const NAME_MUSTER = { owner: /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, repo: /^[A-Za-z0-9._-]{1,100}$/, token: /^(github_pat_|ghp_)[A-Za-z0-9_]{20,255}$/ };
export function geraet() {
  const g = laden(LS.geraet);
  const auto = repoAusAdresse();
  return {
    owner: g.owner || auto?.owner || '',
    repo: g.repo || auto?.repo || '',
    notizRepo: g.notizRepo || 'svg-erl-notizen',
    token: g.token || '',
    abrufToken: g.abrufToken || '',
    branch: g.branch || 'main',
    name: g.name || '',
    id: g.id || '',
  };
}
export function geraetSpeichern(werte) {
  for (const k of ['owner', 'repo', 'notizRepo']) {
    if (werte[k] && !NAME_MUSTER[k === 'notizRepo' ? 'repo' : k].test(werte[k])) throw new Error(`„${werte[k]}“ ist kein gültiger GitHub-Name.`);
  }
  const neu = { ...laden(LS.geraet), ...werte };
  if (typeof neu.name === 'string') neu.name = neu.name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40);
  sichern(LS.geraet, neu);
}
export function syncAktiv() { const g = geraet(); return !!(g.token && g.owner && g.notizRepo); }
/** Name des Trainers auf diesem Gerät (steht bei jedem Eintrag dabei). */
export function trainerName() { return geraet().name; }
/** Zufällige Kennung dieses Geräts (z. B. für Stimmen, damit niemand doppelt zählt). */
export function geraetId() {
  let { id } = geraet();
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 16);
    geraetSpeichern({ id });
  }
  return id;
}

// ---------- Einladung ins Trainer-Team ----------
// Ein Code (oder Link mit dem Code hinter dem #), der Repository und Team-Schlüssel enthält. Der Teil hinter #
// wird vom Browser nie an einen Server geschickt; das Dashboard entfernt ihn sofort aus der Adresszeile.
const EINLADUNG_PREFIX = 'SVGERL1.';
const b64url = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
export function einladungErzeugen({ owner, notizRepo, token }) {
  if (!NAME_MUSTER.owner.test(owner || '') || !NAME_MUSTER.repo.test(notizRepo || '') || !NAME_MUSTER.token.test(token || '')) throw new Error('Benutzername, Notiz-Repository oder Schlüssel fehlen bzw. sehen falsch aus.');
  return EINLADUNG_PREFIX + b64url(JSON.stringify({ o: owner, r: notizRepo, t: token }));
}
export function einladungLesen(code) {
  const roh = String(code || '').trim().replace(/^.*#\/beitreten\//, '').replace(/\s+/g, '');
  if (!roh.startsWith(EINLADUNG_PREFIX)) throw new Error('Das ist kein Einladungscode des Dashboards.');
  let j;
  try { j = JSON.parse(unb64url(roh.slice(EINLADUNG_PREFIX.length))); } catch { throw new Error('Der Einladungscode ist unvollständig – bitte ganz kopieren.'); }
  if (!NAME_MUSTER.owner.test(j?.o || '') || !NAME_MUSTER.repo.test(j?.r || '') || !NAME_MUSTER.token.test(j?.t || '')) throw new Error('Der Einladungscode ist beschädigt.');
  return { owner: j.o, notizRepo: j.r, token: j.t };
}

// ---------- Lesen / Schreiben ----------
export function lies(key, standard) {
  const e = stores[storeFuer(key)][key];
  return e && e.v !== null && e.v !== undefined ? e.v : standard;
}
/** Wann und von wem wurde ein Eintrag zuletzt geändert? */
export function info(key) {
  const e = stores[storeFuer(key)][key];
  return e ? { t: e.t || null, von: e.von || '' } : null;
}
export function alle(prefix) {
  const out = [];
  for (const name of ['eingaben', 'berichte']) {
    for (const [k, e] of Object.entries(stores[name])) {
      if (k.startsWith(prefix) && e && e.v !== null && e.v !== undefined) out.push({ key: k, v: e.v, t: e.t, von: e.von || '' });
    }
  }
  return out;
}
export function schreib(key, v) {
  const name = storeFuer(key);
  const von = trainerName();
  stores[name][key] = { v, t: Date.now(), ...(von ? { von } : {}) };
  if (!sichern(LS[name], stores[name])) {
    melde({ zustand: 'fehler', text: 'Speicher im Browser voll – bitte Datensicherung exportieren.' });
  }
  benachrichtigen(key);
  planeSync();
}
export function loesche(key) { schreib(key, null); }
export function aufAenderung(fn) { zuhoerer.add(fn); return () => zuhoerer.delete(fn); }
function benachrichtigen(key) { for (const fn of zuhoerer) { try { fn(key); } catch (e) { console.error(e); } } }

/** Die letzten Änderungen (für „Wer hat was geändert?“), neueste zuerst. */
export function letzteAenderungen(n = 20) {
  const out = [];
  for (const name of ['eingaben', 'berichte']) for (const [k, e] of Object.entries(stores[name])) if (e?.t) out.push({ key: k, t: e.t, von: e.von || '', geloescht: e.v === null || e.v === undefined, v: e.v });
  return out.sort((a, b) => b.t - a.t).slice(0, n);
}

// ---------- Zusammenführen ----------
/** Eintrag aus fremder Quelle (Repository, Sicherungsdatei) prüfen, bevor er übernommen wird. */
function gueltig(k, e) {
  return KEY_MUSTER.test(k) && e && typeof e === 'object' && !Array.isArray(e) && Number.isFinite(e.t) && e.t > 0 && e.t < Date.now() + 864e5 * 2
    && (e.von === undefined || (typeof e.von === 'string' && e.von.length <= 60)) && 'v' in e && wertPasst(k, e.v);
}
/** Grobe Typprüfung je Art von Eintrag: Ein kaputter Eintrag aus dem Team-Speicher soll keine Seite lahmlegen.
 *  Unbekannte Arten (z. B. von einer neueren Dashboard-Version) werden durchgelassen. */
const ART_TYP = { notiz: 'text', pos: 'text', spielername: 'text', einst: 'wert', training: 'training', verf: 'objekt', spiel: 'objekt', tor: 'objekt', dabei: 'objekt', bericht: 'objekt', formation: 'objekt', vorschlag: 'objekt', vkomm: 'objekt', vstimme: 'objekt' };
const istObjekt = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function wertPasst(k, v) {
  if (v === null) return true; // gelöscht
  switch (ART_TYP[k.slice(0, k.indexOf('|'))]) {
    case 'text': return typeof v === 'string' && v.length <= 20000;
    case 'wert': return ['string', 'number', 'boolean'].includes(typeof v);
    case 'training': return istObjekt(v) && Array.isArray(v.da) && v.da.every((x) => typeof x === 'string') && (v.z === undefined || istObjekt(v.z)) && (v.abw === undefined || istObjekt(v.abw));
    case 'objekt': return istObjekt(v);
    default: return true;
  }
}
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Training: je Spieler zusammenführen (z = Zeitstempel je Spieler). null = normal (neuer gewinnt). */
function trainingMergen(l, e) {
  const lv = l.v, ev = e.v;
  if (!lv || !ev || typeof lv !== 'object' || typeof ev !== 'object' || !lv.z || !ev.z) return null;
  if (gleich(lv, ev)) return null;
  const neuer = (e.t || 0) > (l.t || 0) ? e : l;
  const basis = neuer.v;
  const da = new Set(basis.da || []);
  const abw = { ...(basis.abw || {}) };
  const z = {};
  for (const p of new Set([...Object.keys(lv.z), ...Object.keys(ev.z)])) {
    const lz = +lv.z[p] || 0, ez = +ev.z[p] || 0;
    const q = ez > lz ? ev : lv;
    z[p] = Math.max(lz, ez);
    if ((q.da || []).includes(p)) da.add(p); else da.delete(p);
    if (q.abw && q.abw[p]) abw[p] = q.abw[p]; else delete abw[p];
  }
  const v = { ...basis, da: [...da], z };
  if (Object.keys(abw).length) v.abw = abw; else delete v.abw;
  return { v, t: Math.max(l.t || 0, e.t || 0), ...(neuer.von ? { von: neuer.von } : {}) };
}
function mergen(lokal, fern) {
  let lokalNeuer = false, fernNeuer = false, verworfen = 0;
  const out = { ...lokal };
  const quelle = fern && typeof fern === 'object' && !Array.isArray(fern) ? fern : {};
  for (const [k, e] of Object.entries(quelle)) {
    if (!gueltig(k, e)) { verworfen++; continue; }
    const l = Object.prototype.hasOwnProperty.call(out, k) ? out[k] : null;
    if (!l) { out[k] = e; fernNeuer = true; continue; }
    const fein = k.startsWith('training|') ? trainingMergen(l, e) : null;
    if (fein) {
      out[k] = fein;
      if (!gleich(fein.v, e.v)) lokalNeuer = true;
      if (!gleich(fein.v, l.v)) fernNeuer = true;
      continue;
    }
    if ((e.t || 0) > (l.t || 0)) { out[k] = e; fernNeuer = true; }
    else if ((l.t || 0) > (e.t || 0)) lokalNeuer = true;
  }
  for (const k of Object.keys(lokal)) if (!Object.prototype.hasOwnProperty.call(quelle, k)) lokalNeuer = true;
  if (verworfen) console.warn(`${verworfen} ungültige Einträge beim Zusammenführen ignoriert`);
  return { out, lokalNeuer, fernNeuer };
}

// ---------- Sync mit GitHub ----------
function melde(s) { Object.assign(syncStatus, s); benachrichtigen('__sync'); }
function planeSync() { if (!syncAktiv()) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => synchronisieren(), 1500); }

let privatGeprueft = { key: '', zeit: 0 };
export async function synchronisieren({ still = false } = {}) {
  if (!syncAktiv()) { melde({ zustand: 'lokal', text: 'Nur auf diesem Gerät gespeichert' }); return false; }
  if (syncLaeuft) { syncNochmal = true; return syncLaeuft; } // nach dem laufenden Abgleich gleich noch einmal
  syncLaeuft = (async () => {
    const g = geraet();
    const ziel = { owner: g.owner, repo: g.notizRepo, token: g.token, branch: g.branch };
    if (!still) melde({ zustand: 'laeuft', text: 'Gleiche ab …' });
    try {
      // Sicherheitsnetz: höchstens stündlich nachsehen, ob das Team-Repository noch privat ist.
      // Wurde es versehentlich öffentlich gestellt, wird nichts mehr hochgeladen.
      const pruefKey = `${g.owner}/${g.notizRepo}`;
      if (privatGeprueft.key !== pruefKey || Date.now() - privatGeprueft.zeit > 3600e3) {
        const r = await repoPruefen(ziel);
        if (r.privat !== true) { const e = new Error('Das Team-Repository ist ÖFFENTLICH – der Abgleich ist gestoppt, damit nichts nach außen gelangt. Bitte auf GitHub unter Settings wieder auf „Private“ stellen.'); e.oeffentlich = true; throw e; }
        privatGeprueft = { key: pruefKey, zeit: Date.now() };
      }
      let geaendert = false;
      for (const name of ['eingaben', 'berichte']) {
        let geschafft = false;
        for (let versuch = 0; versuch < 4 && !geschafft; versuch++) {
          const fern = await dateiLesen(ziel, DATEIEN[name]);
          let fernDaten = {};
          if (fern) {
            try { fernDaten = JSON.parse(fern.text || '{}'); } catch { throw new Error(`${DATEIEN[name]} im Repository ist beschädigt – bitte Tobi Bescheid geben (nichts wurde überschrieben).`); }
          }
          const { out, lokalNeuer, fernNeuer } = mergen(stores[name], fernDaten.eintraege || fernDaten);
          stores[name] = out;
          sichern(LS[name], out);
          if (fernNeuer) geaendert = true;
          if (!lokalNeuer && fern) { geschafft = true; break; }
          try {
            const text = JSON.stringify({ version: 1, geaendert: new Date().toISOString(), eintraege: out });
            await dateiSchreiben(ziel, DATEIEN[name], text, fern?.sha, `Eingaben gespeichert (${name}${g.name ? `, ${g.name}` : ''})`);
            geschafft = true;
          } catch (e) {
            if (e.status === 409 || e.status === 422) { await new Promise((r) => setTimeout(r, 400 + Math.random() * 900)); continue; } // jemand war schneller -> neu lesen, neu mergen
            throw e;
          }
        }
        if (!geschafft) throw new Error('Mehrere Geräte haben gleichzeitig gespeichert – wird gleich erneut versucht.');
      }
      melde({ zustand: 'synchron', text: 'Mit dem Trainer-Team abgeglichen', zeit: Date.now() });
      if (geaendert) benachrichtigen('__fern');
      return true;
    } catch (e) {
      const klar = e.status === 401 ? 'Der Team-Schlüssel ist abgelaufen oder wurde gelöscht. Bitte beim Betreuer einen neuen Einladungslink holen.'
        : e.status === 403 ? 'Der Team-Schlüssel darf das Team-Repository nicht (mehr) ändern. Bitte beim Betreuer einen neuen Einladungslink holen.'
        : e.status === 404 ? 'Das Team-Repository wurde nicht gefunden (umbenannt, gelöscht oder kein Zugriff mehr). Bitte beim Betreuer nachfragen.'
        : e instanceof TypeError ? 'GitHub ist gerade nicht erreichbar (Internet?).' : e.message;
      melde({ zustand: 'fehler', text: `Abgleich fehlgeschlagen: ${klar}` });
      return false;
    } finally {
      syncLaeuft = null;
      if (syncNochmal) { syncNochmal = false; setTimeout(() => synchronisieren({ still: true }), 300); }
    }
  })();
  return syncLaeuft;
}

/** Regelmäßig die Eingaben der Kollegen holen – nur solange das Dashboard sichtbar ist. */
let taktLaeuft = false;
export function syncTaktStarten() {
  if (taktLaeuft) return;
  taktLaeuft = true;
  let zuletzt = Date.now();
  const vielleicht = () => {
    if (document.hidden || !syncAktiv() || !navigator.onLine) return;
    if (Date.now() - zuletzt < SYNC_TAKT_MS - 5e3) return;
    zuletzt = Date.now();
    synchronisieren({ still: true });
  };
  setInterval(vielleicht, 15e3);
  // Zurück im Tab oder wieder online: sofort nachsehen (höchstens alle 20 Sekunden)
  const sofort = () => { if (!document.hidden && syncAktiv() && Date.now() - zuletzt > 20e3) { zuletzt = Date.now(); synchronisieren({ still: true }); } };
  document.addEventListener('visibilitychange', sofort);
  window.addEventListener('online', sofort);
  window.addEventListener('focus', sofort);
}

// ---------- Sicherung ----------
export function exportieren() {
  return JSON.stringify({ app: 'svg-erl-dashboard', version: 1, exportiert: new Date().toISOString(), eingaben: stores.eingaben, berichte: stores.berichte }, null, 1);
}
export function importieren(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error('Die Datei ist keine gültige Sicherung (kein JSON).'); }
  if (!j || typeof j !== 'object' || (j.app !== 'svg-erl-dashboard' && !j.eingaben)) throw new Error('Das ist keine Sicherung dieses Dashboards.');
  for (const name of ['eingaben', 'berichte']) {
    const { out } = mergen(stores[name], j[name] || {});
    stores[name] = out;
    sichern(LS[name], out);
  }
  benachrichtigen('__import');
  planeSync();
}
export function speicherGroesse() {
  return Math.round(((localStorage.getItem(LS.eingaben) || '').length + (localStorage.getItem(LS.berichte) || '').length) / 1024);
}
