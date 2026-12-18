// Lokaler Betrieb am PC (abruf/lokal.py, gestartet mit „Dashboard starten.cmd“):
// Datenabruf per Knopf und Sicherung aller Eingaben und Spielberichte als Datei auf der Festplatte.
const KOPF = { 'X-SVG-Erl': '1' };
let lokalBekannt = null;

export async function lokalStatus() {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return null;
  try {
    const r = await fetch('__lokal/status', { headers: KOPF, cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.lokal ? j : null;
  } catch { return null; }
}

/** Läuft das Dashboard über den lokalen Server? (einmal geprüft, dann gemerkt) */
export async function istLokal() {
  if (lokalBekannt === null) lokalBekannt = !!(await lokalStatus());
  return lokalBekannt;
}
export const lokalSchonBekannt = () => lokalBekannt === true;

export async function lokalAbrufStarten() {
  const r = await fetch('__lokal/aktualisieren', { method: 'POST', headers: KOPF });
  return r.json();
}

/** Text der Sicherung · null = es gibt noch keine · undefined = nicht lesbar (dann nichts überschreiben) */
export async function sicherungLaden() {
  try {
    const r = await fetch('__lokal/sicherung', { headers: KOPF, cache: 'no-store' });
    if (r.status === 204) return null;
    return r.ok ? await r.text() : undefined;
  } catch { return undefined; }
}

export async function sicherungSchreiben(text) {
  try {
    const r = await fetch('__lokal/sicherung', { method: 'POST', headers: { ...KOPF, 'Content-Type': 'application/json' }, body: text });
    return r.ok;
  } catch { return false; }
}
