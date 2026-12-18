// GitHub-API: Dateien lesen/schreiben, Abruf starten. Nur aktiv, wenn ein Token hinterlegt ist.

// Nur zum Testen am eigenen PC: eine nachgebaute GitHub-Schnittstelle auf demselben Server (nie im Internet).
const API = (() => {
  try {
    const t = ['localhost', '127.0.0.1'].includes(location.hostname) && localStorage.getItem('svgerl.testapi');
    if (t && t.startsWith(`${location.origin}/__testgh`)) return t;
  } catch { /* egal */ }
  return 'https://api.github.com';
})();

export function b64encode(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function b64decode(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function gh(pfad, token, opt = {}) {
  const res = await fetch(API + pfad, {
    method: opt.method || 'GET',
    headers: {
      Accept: opt.accept || 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opt.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: opt.body ? JSON.stringify(opt.body) : undefined,
    cache: 'no-store',
  });
  return res;
}

function fehlerText(res, wo) {
  if (res.status === 401) return `${wo}: Token ungültig oder abgelaufen (401).`;
  if (res.status === 403) return `${wo}: keine Berechtigung (403) – Token-Rechte prüfen.`;
  if (res.status === 404) return `${wo}: nicht gefunden (404) – Name des Repositorys prüfen.`;
  if (res.status === 409) return `${wo}: Konflikt (409) – wird erneut versucht.`;
  if (res.status === 422) return `${wo}: ungültige Anfrage (422).`;
  return `${wo}: Fehler ${res.status}.`;
}

/** Datei lesen -> { text, sha } oder null, wenn sie (noch) nicht existiert. */
export async function dateiLesen({ owner, repo, token, branch = 'main' }, pfad) {
  const meta = await gh(`/repos/${owner}/${repo}/contents/${encodeURI(pfad)}?ref=${branch}`, token);
  if (meta.status === 404) return null;
  if (!meta.ok) { const e = new Error(fehlerText(meta, pfad)); e.status = meta.status; throw e; }
  const j = await meta.json();
  let text;
  if (j.content && j.encoding === 'base64' && j.size < 900000) {
    text = b64decode(j.content);
  } else {
    const roh = await gh(`/repos/${owner}/${repo}/contents/${encodeURI(pfad)}?ref=${branch}`, token, { accept: 'application/vnd.github.raw+json' });
    if (!roh.ok) { const e = new Error(fehlerText(roh, pfad)); e.status = roh.status; throw e; }
    text = await roh.text();
  }
  return { text, sha: j.sha };
}

export async function dateiSchreiben({ owner, repo, token, branch = 'main' }, pfad, text, sha, nachricht) {
  const res = await gh(`/repos/${owner}/${repo}/contents/${encodeURI(pfad)}`, token, {
    method: 'PUT',
    body: { message: nachricht || `Dashboard: ${pfad} gespeichert`, content: b64encode(text), branch, ...(sha ? { sha } : {}) },
  });
  if (!res.ok) { const e = new Error(fehlerText(res, pfad)); e.status = res.status; throw e; }
  const j = await res.json();
  return j.content?.sha;
}

export async function repoPruefen({ owner, repo, token }) {
  const res = await gh(`/repos/${owner}/${repo}`, token);
  if (!res.ok) { const e = new Error(fehlerText(res, `${owner}/${repo}`)); e.status = res.status; throw e; }
  const j = await res.json();
  return { privat: j.private, rechte: j.permissions || {} };
}

export async function workflowStarten({ owner, repo, token, branch = 'main' }, datei = 'aktualisieren.yml') {
  const res = await gh(`/repos/${owner}/${repo}/actions/workflows/${datei}/dispatches`, token, {
    method: 'POST', body: { ref: branch, inputs: { modus: 'voll' } },
  });
  if (res.status !== 204) throw new Error(fehlerText(res, 'Abruf starten'));
  return Date.now();
}

export async function letzterLauf({ owner, repo, token }, datei = 'aktualisieren.yml') {
  const res = await gh(`/repos/${owner}/${repo}/actions/workflows/${datei}/runs?per_page=1&event=workflow_dispatch`, token);
  if (!res.ok) throw new Error(fehlerText(res, 'Abruf-Status'));
  const j = await res.json();
  const r = j.workflow_runs?.[0];
  return r ? { status: r.status, ergebnis: r.conclusion, start: Date.parse(r.created_at), url: r.html_url } : null;
}

/** owner/repo aus einer github.io-Adresse ableiten (https://NAME.github.io/REPO/). */
export function repoAusAdresse(loc = window.location) {
  const m = loc.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
  if (!m) return null;
  const repo = loc.pathname.split('/').filter(Boolean)[0];
  return { owner: m[1], repo: repo || `${m[1]}.github.io` };
}
