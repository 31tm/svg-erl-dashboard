// Einstellungen: Datenstand, Verein/Saison, Regeln, Spielbericht-Lesezeichen, Geräte-Abgleich, Sicherung, Datenquellen.
import { h, karte, esc, datumZeit, datum, icon, toast, dialog, hilfe, leer } from './ui.js';
import { NAME_MUSTER, geraet, geraetSpeichern, syncAktiv, synchronisieren, syncStatus, exportieren, importieren, speicherGroesse, lies, schreib, alle, einladungErzeugen, einladungLesen, letzteAenderungen } from './speicher.js';
import { repoPruefen, dateiLesen, dateiSchreiben, workflowStarten } from './github.js';
import { einfuegenBox } from './seite-erfassen.js';

// ---------------------------------------------------------------- Trainer-Team
async function kopieren(text, was) {
  try { await navigator.clipboard.writeText(text); toast(`${was} kopiert`); }
  catch { await dialog({ titel: 'Zum Kopieren', inhalt: h('textarea', { rows: 5, readonly: true, onclick: (e) => e.target.select() }, text) }); }
}
/** Adresse, unter der Kollegen das Dashboard öffnen (GitHub Pages) – auch wenn man selbst lokal arbeitet. */
function teamAdresse(g) {
  if (/\.github\.io$/i.test(location.hostname)) return dashboardUrl();
  if (g.owner) return `https://${g.owner.toLowerCase()}.github.io/${g.repo || 'svg-erl-dashboard'}/`;
  return null;
}
/** Wer hat zuletzt etwas eingetragen? (aus den Namen an den Einträgen) */
function teamAktivitaet() {
  const m = new Map();
  for (const x of letzteAenderungen(100000)) {
    if (!x.von) continue;
    const a = m.get(x.von) || { name: x.von, zuletzt: 0, anzahl: 0 };
    a.zuletzt = Math.max(a.zuletzt, x.t); a.anzahl++;
    m.set(x.von, a);
  }
  return [...m.values()].sort((a, b) => b.zuletzt - a.zuletzt);
}
function nameFeld(g, nachher) {
  const f = h('input', { type: 'text', value: g.name, placeholder: 'z. B. Hans', maxlength: 40, autocomplete: 'nickname' });
  f.addEventListener('change', () => { geraetSpeichern({ name: f.value }); toast(f.value.trim() ? `Name „${f.value.trim()}“ gespeichert` : 'Name entfernt'); nachher?.(); });
  return f;
}
async function einladen() {
  const g = geraet();
  let code;
  try { code = einladungErzeugen(g); } catch (e) { toast(e.message, 5000); return; }
  const basis = teamAdresse(g);
  const link = basis ? `${basis}#/beitreten/${code}` : null;
  const text = `Einladung ins Trainer-Team SVG Erl: Link einmal antippen und deinen Namen eintragen. ${link || code}`;
  await dialog({ titel: 'Kollegen ins Trainer-Team einladen', inhalt: h('div', null,
    h('p', null, 'Schick diesen Link an Trainer-Kollegen – am besten im WhatsApp-Einzelchat, nicht in der Mannschaftsgruppe. Einmal öffnen, Namen eintragen, „Beitreten“ – ab dann sind auf dem Gerät dieselben Eingaben zu sehen (Training, Ausfälle, Aufstellung, Vorschläge, Spielberichte).'),
    link ? h('div', { class: 'feld' }, h('label', null, 'Einladungslink'), h('input', { type: 'text', readonly: true, value: link, onclick: (e) => e.target.select() })) : h('p', { class: 'infobox warn' }, 'Für einen Link fehlt der GitHub-Benutzername. Schick stattdessen den Code unten.'),
    h('div', { class: 'knopfreihe', style: { margin: '8px 0 12px' } },
      link ? h('button', { type: 'button', class: 'knopf primaer', onclick: () => kopieren(link, 'Link') }, 'Link kopieren') : null,
      navigator.share ? h('button', { type: 'button', class: 'knopf', onclick: () => navigator.share({ title: 'Trainer-Team SVG Erl', text }).catch(() => {}) }, icon('teilen'), 'Teilen …') : null,
      h('button', { type: 'button', class: 'knopf', onclick: () => kopieren(code, 'Code') }, 'Nur den Code kopieren')),
    h('p', { class: 'infobox warn' }, h('b', null, 'Wichtig: '), 'Wer diesen Link hat, kann alle Eingaben des Teams lesen und ändern. Nur an Trainer schicken. Hört jemand auf: den Team-Schlüssel auf GitHub löschen, einen neuen erstellen und den anderen neu einladen (Anleitung, Teil T).'),
    basis && !/\.github\.io$/i.test(location.hostname) ? h('p', { class: 'klein' }, `Der Link führt zu ${basis} – das funktioniert erst, wenn das Dashboard auf GitHub Pages veröffentlicht ist (Anleitung, Teil A).`) : null,
    h('p', { class: 'klein' }, 'Der Link enthält den Team-Schlüssel. Er darf nur Zugriff auf das private Notiz-Repository haben – nie deinen Abruf-Schlüssel hier eintragen.')) });
}
/** Gültige GitHub-Namen? (Text der Fehlermeldung oder null) */
function namenPruefen({ owner, notizRepo }) {
  if (!NAME_MUSTER.owner.test(owner)) return `„${owner}“ ist kein gültiger GitHub-Benutzername.`;
  if (!NAME_MUSTER.repo.test(notizRepo)) return `„${notizRepo}“ ist kein gültiger Repository-Name.`;
  return null;
}
/** Ist das Team-Repository erreichbar und PRIVAT? null = alles gut, sonst ein verständlicher Grund. */
async function privatPruefen({ owner, notizRepo, token }) {
  try {
    const r = await repoPruefen({ owner, repo: notizRepo, token });
    if (r.privat !== true) return `⚠ ${notizRepo} ist ÖFFENTLICH – bitte auf GitHub unter Settings auf „Private“ stellen. Es wurde nichts hochgeladen und nichts gespeichert`;
    return null;
  } catch (e) {
    if (/\(401\)/.test(e.message)) return '✗ Der Team-Schlüssel ist ungültig oder abgelaufen';
    if (/\(404\)/.test(e.message)) return `✗ ${owner}/${notizRepo} nicht gefunden – Name prüfen, und hat der Schlüssel Zugriff auf genau dieses Repository?`;
    return `✗ ${e.message}`;
  }
}
function teamKarte(ctx) {
  const g = geraet();
  const verbunden = syncAktiv();
  const status = h('p', { class: 'klein' }, verbunden
    ? `✓ Verbunden mit ${g.owner}/${g.notizRepo} · ${syncStatus.text}${syncStatus.zeit ? ` (${datumZeit(syncStatus.zeit)})` : ''}`
    : 'Nicht verbunden – Eingaben bleiben nur auf diesem Gerät.');
  const aktiv = teamAktivitaet();
  const inhalt = [
    h('p', { class: 'klein' }, 'Alle Trainer sehen dieselben Eingaben: Training, Ausfälle, Positionen, Aufstellung, Aufstellungsvorschläge, Matchplan und Spielberichte. Bei jeder Änderung steht dabei, wer sie gemacht hat. Neue Eingaben der Kollegen erscheinen nach spätestens etwa 2 Minuten.'),
    h('div', { class: 'feld' }, h('label', null, 'Dein Name ', hilfe('Steht bei deinen Eingaben und Aufstellungsvorschlägen, damit die Kollegen wissen, von wem sie sind. Gilt nur für dieses Gerät.')), nameFeld(g, () => ctx.render())),
    status,
  ];
  if (verbunden) {
    inhalt.push(h('div', { class: 'knopfreihe' },
      h('button', { type: 'button', class: 'knopf primaer', onclick: einladen }, icon('teilen'), 'Kollegen einladen'),
      h('button', { type: 'button', class: 'knopf', onclick: async () => { status.textContent = 'Gleiche ab …'; await synchronisieren(); status.textContent = syncStatus.text; ctx.render(); } }, 'Jetzt abgleichen'),
      h('button', { type: 'button', class: 'knopf', onclick: async () => {
        status.textContent = 'Prüfe …';
        const zeilen = [];
        try { const r = await repoPruefen({ owner: g.owner, repo: g.notizRepo, token: g.token }); zeilen.push(r.privat ? `✓ ${g.notizRepo} ist privat` : `⚠ ${g.notizRepo} ist ÖFFENTLICH – sofort auf privat stellen!`); if (r.rechte && r.rechte.push === false) zeilen.push('⚠ keine Schreibrechte'); } catch (e) { zeilen.push(`✗ ${e.message}`); }
        const ok = await synchronisieren(); zeilen.push(ok ? '✓ Abgleich klappt' : `✗ ${syncStatus.text}`);
        status.textContent = zeilen.join(' · ');
      } }, 'Verbindung testen'),
      h('button', { type: 'button', class: 'knopf text', onclick: async () => {
        const ok = await dialog({ titel: 'Dieses Gerät vom Trainer-Team trennen?', inhalt: h('p', null, 'Der Team-Schlüssel wird von diesem Gerät entfernt. Die Eingaben bleiben im Browser und beim Team erhalten. Wieder verbinden geht mit dem Einladungslink.'), knoepfe: [{ text: 'Abbrechen', wert: false }, { text: 'Trennen', wert: true, primaer: true }] });
        if (ok) { geraetSpeichern({ token: '' }); toast('Vom Team getrennt'); ctx.render(); }
      } }, 'Trennen')));
  } else {
    inhalt.push(h('a', { class: 'knopf primaer', href: '#/beitreten' }, 'Mit Einladung beitreten'));
  }
  if (aktiv.length) inhalt.push(h('p', { class: 'klein', style: { marginTop: '10px' } }, h('b', null, 'Zuletzt aktiv: '), aktiv.slice(0, 8).map((a) => `${a.name} (${datum(a.zuletzt, { jahr: false })})`).join(' · ')));
  if (!g.name) inhalt.splice(1, 0, h('p', { class: 'infobox warn' }, 'Bitte trag deinen Namen ein – sonst wissen die Kollegen nicht, von wem eine Eingabe ist.'));
  // Einrichtung des Teams selbst (Betreuer)
  const fOwner = h('input', { type: 'text', value: g.owner, placeholder: 'GitHub-Benutzername', autocomplete: 'off', spellcheck: 'false' });
  const fNotiz = h('input', { type: 'text', value: g.notizRepo, placeholder: 'svg-erl-notizen', autocomplete: 'off', spellcheck: 'false' });
  const fToken = h('input', { type: 'password', value: g.token, placeholder: 'github_pat_…', autocomplete: 'off', spellcheck: 'false' });
  const eStatus = h('p', { class: 'klein' });
  inhalt.push(h('details', { class: 'erklaerung', style: { marginTop: '12px' } }, h('summary', null, 'Team selbst einrichten (nur der Betreuer, einmalig)'),
    h('p', { class: 'klein' }, 'Anleitung Teil T: privates Repository anlegen und einen Team-Schlüssel erstellen, der NUR auf dieses Repository zugreift (Contents: Read and write). Dann hier eintragen und die Kollegen über „Kollegen einladen“ dazuholen.'),
    h('div', { class: 'zweispaltig' },
      h('div', { class: 'feld' }, h('label', null, 'GitHub-Benutzername'), fOwner),
      h('div', { class: 'feld' }, h('label', null, 'Privates Notiz-Repository'), fNotiz),
      h('div', { class: 'feld s2' }, h('label', null, 'Team-Schlüssel ', hilfe('Fine-grained personal access token: Repository access = nur svg-erl-notizen, Permissions = Contents: Read and write. Wird nur in diesem Browser gespeichert und über die Einladung an die Kollegen weitergegeben.')), fToken)),
    eStatus,
    h('button', { type: 'button', class: 'knopf', onclick: async () => {
      // Erst prüfen, dann speichern: Solange nicht feststeht, dass das Repository privat ist, darf der
      // automatische Abgleich nichts dorthin hochladen.
      const kandidat = { owner: fOwner.value.trim(), notizRepo: fNotiz.value.trim() || 'svg-erl-notizen', token: fToken.value.trim() };
      if (!kandidat.owner || !kandidat.token) { eStatus.textContent = 'Benutzername und Team-Schlüssel eintragen.'; return; }
      const fehlerName = namenPruefen(kandidat);
      if (fehlerName) { eStatus.textContent = fehlerName; return; }
      eStatus.textContent = 'Prüfe …';
      const urteil = await privatPruefen(kandidat);
      if (urteil) { eStatus.textContent = urteil; return; }
      geraetSpeichern(kandidat);
      const ok = await synchronisieren();
      eStatus.textContent = ok ? '✓ Eingerichtet – deine bisherigen Eingaben sind jetzt beim Team.' : `✗ ${syncStatus.text}`;
      if (ok) setTimeout(() => ctx.render(), 1200);
    } }, 'Speichern und testen')));
  return karte({ titel: 'Trainer-Team', unter: verbunden ? 'Gemeinsame Eingaben für alle Trainer' : 'Gemeinsame Eingaben für alle Trainer – noch nicht eingerichtet', klasse: 's6', id: 'team' }, inhalt);
}

/** Eigene Seite für den Einladungslink (#/beitreten/CODE) oder zum Einfügen eines Codes. */
function teamSeite(ctx) {
  const g = geraet();
  const wrap = h('div', null, h('div', { class: 'seitenkopf' }, h('h1', null, 'Trainer-Team beitreten')));
  let daten = null, fehler = null;
  if (ctx.einladung) { try { daten = einladungLesen(ctx.einladung); } catch (e) { fehler = e.message; } }
  const fName = h('input', { type: 'text', value: g.name, placeholder: 'z. B. Hans', maxlength: 40, autocomplete: 'nickname' });
  const fCode = h('textarea', { rows: 3, placeholder: 'SVGERL1.…', spellcheck: 'false' });
  const status = h('p', { class: 'klein' });
  const beitreten = async () => {
    let d = daten;
    if (!d) { try { d = einladungLesen(fCode.value); } catch (e) { status.textContent = e.message; return; } }
    const name = fName.value.trim();
    if (!name) { status.textContent = 'Bitte deinen Namen eintragen.'; fName.focus(); return; }
    status.textContent = 'Prüfe die Einladung …';
    const urteil = await privatPruefen(d);
    if (urteil) { status.textContent = `${urteil} – bitte beim Absender der Einladung nachfragen.`; return; }
    geraetSpeichern({ owner: d.owner, notizRepo: d.notizRepo, token: d.token, name });
    ctx.einladung = null;
    status.textContent = 'Verbinde mit dem Trainer-Team …';
    const ok = await synchronisieren();
    if (ok) { toast(`Willkommen im Trainer-Team, ${name} ✓`, 4000); ctx.neuBerechnen(); ctx.navigiere('uebersicht'); }
    else status.textContent = `${syncStatus.text} – bitte beim Absender nachfragen, ob die Einladung noch gilt.`;
  };
  const schon = syncAktiv() ? h('p', { class: 'infobox warn' }, `Dieses Gerät ist schon mit ${g.owner}/${g.notizRepo} verbunden. Beitreten ersetzt die Verbindung – deine Eingaben bleiben erhalten.`) : null;
  wrap.appendChild(h('div', { class: 'raster' }, karte({ klasse: 's6' },
    fehler ? h('p', { class: 'infobox rot' }, fehler) : null,
    daten ? h('p', null, 'Du wurdest ins ', h('b', null, 'Trainer-Team'), ' eingeladen. Danach siehst du dieselben Eingaben wie die Kollegen: Training, Ausfälle, Aufstellung, Aufstellungsvorschläge, Matchplan und Spielberichte.')
      : h('div', { class: 'feld' }, h('label', null, 'Einladungscode oder -link'), fCode),
    schon,
    h('div', { class: 'feld' }, h('label', null, 'Dein Name ', hilfe('Steht bei deinen Eingaben, damit die anderen wissen, von wem sie sind.')), fName),
    h('div', { class: 'knopfreihe' }, h('button', { type: 'button', class: 'knopf primaer', onclick: beitreten }, 'Beitreten'), h('a', { class: 'knopf text', href: '#/uebersicht' }, 'Abbrechen')),
    status,
    h('p', { class: 'klein gedaempft' }, 'Der Team-Schlüssel wird nur in diesem Browser gespeichert. Auf einem gemeinsam genutzten Gerät später unter Einstellungen → Trainer-Team → „Trennen“.'))));
  return wrap;
}

/** Wer hat was geändert? */
const KEY_TEXT = { training: 'Training', verf: 'Verfügbarkeit', pos: 'Position', formation: 'Aufstellung', vorschlag: 'Aufstellungsvorschlag', vkomm: 'Kommentar zu einem Vorschlag', vstimme: 'Daumen zu einem Vorschlag', bericht: 'Spielbericht', spiel: 'Spielnotiz', tor: 'Torentstehung', dabei: 'Wer war dabei?', notiz: 'Matchplan', einst: 'Regel', spielername: 'Spielername (Excel)' };
function beschreibe(x, M) {
  const [art, ...rest] = x.key.split('|');
  let text = KEY_TEXT[art] || art;
  const v = x.v && typeof x.v === 'object' ? x.v : {};
  const txt = (w, n = 60) => (typeof w === 'string' ? w.slice(0, n) : '');
  if (art === 'training') text += ` ${datum(Date.parse(`${rest[0]}T12:00:00`), { jahr: false })}`;
  else if (art === 'verf' && txt(v.name)) text += `: ${txt(v.name)}`;
  else if (art === 'vorschlag' && txt(v.titel)) text += ` „${txt(v.titel)}“`;
  else if (art === 'notiz' && M?.teams?.[rest[0]]) text += ` gegen ${M.teams[rest[0]].kurz}`;
  else if (['spiel', 'tor', 'dabei', 'bericht'].includes(art) && M) {
    const s = M.spiele?.find((sp) => sp.id === rest[0]);
    if (s) text += `: ${M.teams[s.heim]?.kurz || s.heimName || '?'} – ${M.teams[s.gast]?.kurz || s.gastName || '?'}`;
  }
  return x.geloescht ? `${text} (gelöscht)` : text;
}
/** Gleichartige Änderungen derselben Person kurz hintereinander (z. B. 30 Spielberichte) zusammenfassen. */
function gruppiert(liste, max) {
  const out = [];
  for (const x of liste) {
    const art = x.key.split('|')[0];
    const g = out[out.length - 1];
    if (g && g.art === art && g.von === x.von && g.letzt - x.t < 15 * 60e3) { g.n++; g.letzt = x.t; continue; }
    if (out.length >= max) break;
    out.push({ ...x, art, n: 1, letzt: x.t });
  }
  return out;
}
function aenderungenKarte(M) {
  const liste = gruppiert(letzteAenderungen(400), 12);
  return karte({ titel: 'Letzte Änderungen', unter: syncAktiv() ? 'Von allen Trainern im Team' : 'Auf diesem Gerät', klasse: 's6' },
    liste.length ? h('ul', { class: 'aenderungen' }, liste.map((x) => h('li', null,
      h('span', { class: 'wann' }, datumZeit(x.t)), h('span', { class: 'was' }, beschreibe(x, M) + (x.n > 1 ? ` und ${x.n - 1} weitere` : '')), h('span', { class: 'wer' }, x.von || '–'))))
      : h('p', { class: 'klein' }, 'Noch keine Eingaben.'));
}

/** Abruf-Schlüssel: nur für den Betreuer des Dashboards (startet den Abruf auf GitHub, ändert config.json). */
function abrufKarte(ctx) {
  const g = geraet();
  const fOwner = h('input', { type: 'text', value: g.owner, placeholder: 'GitHub-Benutzername', autocomplete: 'off', spellcheck: 'false' });
  const fRepo = h('input', { type: 'text', value: g.repo, placeholder: 'svg-erl-dashboard', autocomplete: 'off', spellcheck: 'false' });
  const fToken = h('input', { type: 'password', value: g.abrufToken, placeholder: 'github_pat_…', autocomplete: 'off', spellcheck: 'false' });
  const status = h('p', { class: 'klein' }, g.abrufToken ? '✓ Abruf-Schlüssel eingetragen: „Jetzt aktualisieren“ startet einen Abruf auf GitHub.' : 'Kein Abruf-Schlüssel – „Jetzt aktualisieren“ lädt die neueste Datei. GitHub ruft ohnehin jede Stunde ab.');
  return karte({ titel: 'Abruf auf GitHub', unter: 'Nur für den Betreuer – Kollegen brauchen das nicht', klasse: 's6' },
    h('details', { class: 'erklaerung' }, h('summary', null, g.abrufToken ? 'Abruf-Schlüssel ändern' : 'Abruf-Schlüssel eintragen'),
      h('p', { class: 'klein' }, 'Ein eigener Schlüssel nur für das Dashboard-Repository (Contents und Actions: Read and write, Anleitung Schritt 6). Damit startet „Jetzt aktualisieren“ sofort einen Abruf und „Verein und Saison“ lässt sich hier ändern. Diesen Schlüssel nie weitergeben – er könnte die Webseite verändern.'),
      h('div', { class: 'zweispaltig' },
        h('div', { class: 'feld' }, h('label', null, 'GitHub-Benutzername'), fOwner),
        h('div', { class: 'feld' }, h('label', null, 'Dashboard-Repository'), fRepo),
        h('div', { class: 'feld s2' }, h('label', null, 'Abruf-Schlüssel'), fToken)),
      status,
      h('div', { class: 'knopfreihe' },
        h('button', { type: 'button', class: 'knopf', onclick: async () => {
          try { geraetSpeichern({ owner: fOwner.value.trim(), repo: fRepo.value.trim(), abrufToken: fToken.value.trim() }); } catch (e) { status.textContent = e.message; return; }
          const gg = geraet();
          if (!gg.abrufToken) { status.textContent = 'Kein Schlüssel eingetragen.'; return; }
          if (gg.abrufToken === gg.token) { status.textContent = '⚠ Das ist derselbe Schlüssel wie der Team-Schlüssel. Bitte zwei getrennte Schlüssel verwenden (Anleitung Schritt 6 und Teil T).'; return; }
          status.textContent = 'Prüfe …';
          try { const r = await repoPruefen({ owner: gg.owner, repo: gg.repo, token: gg.abrufToken }); status.textContent = r.rechte?.push === false ? '⚠ Erreichbar, aber ohne Schreibrecht.' : `✓ ${gg.repo} erreichbar.`; } catch (e) { status.textContent = `✗ ${e.message}`; }
        } }, 'Speichern und testen'),
        g.abrufToken ? h('button', { type: 'button', class: 'knopf text', onclick: () => { geraetSpeichern({ abrufToken: '' }); toast('Abruf-Schlüssel entfernt'); ctx.render(); } }, 'Entfernen') : null)));
}

// ---------------------------------------------------------------- Lesezeichen (Bookmarklet)
function bookmarkletCode(zielUrl) {
  const code = `(()=>{const Z=${JSON.stringify(zielUrl)},U=new URL(Z).origin;
if(!/(^|\\.)oefb\\.at$/.test(location.hostname)){alert('Bitte auf einer Spielbericht-Seite von vereine.oefb.at antippen.');return;}
const H=t=>{let d=document.getElementById('svgerl-h');if(!d){d=document.createElement('div');d.id='svgerl-h';d.style.cssText='position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:2147483647;background:#b5121b;color:#fff;padding:12px 18px;border-radius:12px;font:600 15px system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.3);max-width:90vw';document.body.appendChild(d);}d.textContent=t;};
let p={};try{p=(window.SG&&SG.container&&SG.container.appPreloads)||{};}catch(e){}
const m={typ:'svg-erl-spielbericht',daten:{quelle:location.href,zeit:Date.now(),titel:document.title,preloads:JSON.parse(JSON.stringify(p)),text:(document.body.innerText||'').slice(0,100000)}};
let ok=false,w8=false;window.addEventListener('message',e=>{if(e.origin!==U||!e.data)return;const d=e.data;
if(d.typ==='svg-erl-warte'){w8=true;H(d.text||'Bitte im Dashboard-Tab bestätigen …');return;}
if(d.typ==='svg-erl-fehler'){ok=true;H('✗ '+(d.text||'Nicht übernommen – bitte im Dashboard nachsehen.'));return;}
if(d.typ!=='svg-erl-ok')return;ok=true;H('✓ Übernommen'+(d.info?': '+d.info:'')+(d.fortschritt?' · '+d.fortschritt:''));
const n=d.naechste;if(n&&String(n.url).indexOf('https://vereine.oefb.at/')===0){const a=document.createElement('a');a.href=n.url;a.textContent='Weiter zum nächsten Bericht: '+n.text+' →';a.style.cssText='display:block;margin-top:10px;background:#fff;color:#b5121b;padding:10px 14px;border-radius:10px;text-decoration:none;text-align:center;font-weight:700';document.getElementById('svgerl-h').appendChild(a);a.focus();}
else if(!n)H('✓ Übernommen'+(d.info?': '+d.info:'')+' · Alle Berichte sind im Dashboard.');});
H('Sende an SVG Erl Dashboard …');
try{navigator.clipboard&&navigator.clipboard.writeText(JSON.stringify(m)).catch(()=>{});}catch(e){}
let w=null;try{if(window.opener&&!window.opener.closed)w=window.opener;}catch(e){}
if(!w)w=window.open(Z+'#/import','svgerl');
let n=0;const s=()=>{if(ok||w8)return;if(n++>40){H('Dashboard nicht erreicht – die Daten sind in der Zwischenablage: im Dashboard unter „Spiel erfassen“ einfügen.');return;}try{w&&w.postMessage(m,U);}catch(e){}setTimeout(s,500);};s();})();`;
  return `javascript:${encodeURIComponent(code.replace(/\n/g, ''))}`;
}
function dashboardUrl() {
  return `${location.origin}${location.pathname.replace(/index\.html$/, '')}`;
}

/** Der rote Knopf zum Hineinziehen in die Lesezeichenleiste (auch auf der Seite „Spielberichte“). */
export function lesezeichenLink() {
  const url = bookmarkletCode(dashboardUrl());
  return h('a', { class: 'lesezeichen', href: url, title: 'In die Lesezeichenleiste ziehen', onclick: (e) => { e.preventDefault(); toast('Nicht hier klicken – mit der Maus in die Lesezeichenleiste ziehen.', 4000); } }, icon('bericht'), '→ SVG Erl Dashboard');
}

function lesezeichenKarte() {
  const url = bookmarkletCode(dashboardUrl());
  const link = lesezeichenLink();
  const anzahl = alle('bericht|').length;
  return karte({ titel: 'Spielberichte übernehmen (Lesezeichen)', unter: `${anzahl} Spielbericht(e) gespeichert`, klasse: 's12', id: 'lesezeichen' },
    h('p', null, 'Die ÖFB-Spielberichte (Aufstellung, Wechsel, Karten) sind vor automatischem Auslesen geschützt – das respektiert das Dashboard. Stattdessen öffnest du den Bericht ganz normal in deinem Browser und tippst ein Lesezeichen an. Das schickt die Daten, die du gerade siehst, ans Dashboard. Dauert pro Spiel etwa 20 Sekunden.'),
    h('p', { class: 'klein' }, `Das Lesezeichen gehört zu dieser Adresse (${dashboardUrl()}). Öffnest du das Dashboard später unter einer anderen Adresse (z. B. GitHub Pages), das Lesezeichen dort neu in die Leiste ziehen.`),
    h('div', { class: 'knopfreihe', style: { margin: '12px 0' } }, link, h('a', { class: 'knopf primaer', href: '#/berichte' }, 'Zur Sammelseite „Spielberichte“'),
      h('button', { type: 'button', class: 'knopf', onclick: async () => { try { await navigator.clipboard.writeText(url); toast('Lesezeichen-Code kopiert'); } catch { await dialog({ titel: 'Code zum Kopieren', inhalt: h('textarea', { rows: 6, readonly: true, onclick: (e) => e.target.select() }, url) }); } } }, 'Code kopieren')),
    h('details', { class: 'erklaerung', open: true }, h('summary', null, 'Am Laptop (Chrome, Edge, Firefox)'),
      h('ol', { class: 'liste-einfach' },
        h('li', null, 'Lesezeichenleiste einblenden: Strg + Umschalt + B.'),
        h('li', null, 'Den roten Knopf „→ SVG Erl Dashboard“ mit der Maus in die Leiste ziehen.'),
        h('li', null, 'Im Dashboard bei einem Spiel „Spielbericht öffnen“ wählen, auf der ÖFB-Seite das Lesezeichen anklicken – fertig.'))),
    h('details', { class: 'erklaerung' }, h('summary', null, 'Am iPhone (Safari)'),
      h('ol', { class: 'liste-einfach' },
        h('li', null, 'Oben „Code kopieren“ antippen.'),
        h('li', null, 'Diese Seite als Lesezeichen sichern (Teilen-Symbol → „Lesezeichen hinzufügen“), Name: SVG Erl.'),
        h('li', null, 'Lesezeichen öffnen → „Bearbeiten“ → das neue Lesezeichen antippen → die Adresse löschen und den kopierten Code einfügen.'),
        h('li', null, 'Auf der ÖFB-Spielberichtseite: Lesezeichen-Symbol → „SVG Erl“ antippen.'))),
    h('details', { class: 'erklaerung' }, h('summary', null, 'Am Android-Handy (Chrome)'),
      h('ol', { class: 'liste-einfach' },
        h('li', null, '„Code kopieren“ antippen, dann diese Seite mit ☆ als Lesezeichen speichern.'),
        h('li', null, 'Lesezeichen bearbeiten: Name „SVG Erl“, bei URL den kopierten Code einfügen.'),
        h('li', null, 'Auf der ÖFB-Spielberichtseite in die Adresszeile „SVG Erl“ tippen und den Vorschlag mit dem Stern antippen.'))),
    h('p', { class: 'klein' }, 'Falls das Dashboard beim Antippen nicht offen war, kopiert das Lesezeichen die Daten in die Zwischenablage. Dann hier oder unter „Spiel erfassen“ einfügen:'),
    einfuegenBox());
}

// ---------------------------------------------------------------- Seite
export default async function seite(ctx, rest, id) {
  const wrap = h('div');
  if (id === 'beitreten') return teamSeite(ctx);
  if (id === 'import') {
    wrap.append(h('div', { class: 'seitenkopf' }, h('h1', null, 'Spielbericht empfangen')),
      karte({ klasse: 's12' }, h('div', { class: 'laden' }, h('span', { class: 'spinner' }), ' Warte auf die Daten vom ÖFB-Fenster …'),
        h('p', { class: 'klein' }, 'Gleich erscheint eine Abfrage zum Übernehmen. Passiert nichts, auf der ÖFB-Seite das Lesezeichen noch einmal antippen oder unten aus der Zwischenablage einfügen.'),
        einfuegenBox()));
    return wrap;
  }
  const M = ctx.M;
  const meta = M?.meta || {};
  const g = geraet();
  wrap.appendChild(h('div', { class: 'seitenkopf' }, h('h1', null, 'Einstellungen'), h('p', { class: 'untertitel' }, 'Trainer-Team, Daten, Regeln und Hilfe')));
  const raster = h('div', { class: 'raster' });
  wrap.appendChild(raster);

  // ---------- Trainer-Team ----------
  raster.appendChild(teamKarte(ctx));

  // ---------- Datenstand ----------
  const dq = ctx.datenQuelle();
  raster.appendChild(karte({ titel: 'Datenstand', klasse: 's6', aktionen: [h('button', { class: 'knopf klein', type: 'button', onclick: () => ctx.aktualisieren() }, 'Jetzt aktualisieren')] },
    h('table', null, h('tbody', null,
      h('tr', null, h('td', null, 'Stand der Daten'), h('td', { class: 'r' }, h('b', null, datumZeit(meta.stand)))),
      h('tr', null, h('td', null, 'Letzter Abrufversuch'), h('td', { class: 'r' }, datumZeit(meta.letzterVersuch))),
      h('tr', null, h('td', null, 'Letzte Vollabfrage'), h('td', { class: 'r' }, datumZeit(meta.letzteVollabfrage))),
      h('tr', null, h('td', null, 'Quelle'), h('td', { class: 'r' }, dq.quelle === 'cache' ? 'gespeicherte Kopie (offline)' : 'Server')),
      meta.letzterFehler ? h('tr', null, h('td', null, 'Letzter Fehler'), h('td', { class: 'minus', style: { whiteSpace: 'normal', overflowWrap: 'anywhere' } }, meta.letzterFehler)) : null)),
    h('p', { class: 'klein' }, 'Automatisch: jeden Morgen gegen 5 Uhr ein vollständiger Abruf, an Spieltagen ab etwa 2 Stunden nach Anpfiff stündlich (bis das Ergebnis da ist). Der Knopf „Jetzt aktualisieren“ oben startet einen Abruf sofort (am PC mit „Dashboard starten“ oder mit Abruf-Schlüssel), sonst lädt er die neueste Datei und gleicht die Eingaben des Teams ab.'),
    (meta.warnungen || []).length ? h('details', { class: 'erklaerung' }, h('summary', null, `Hinweise vom letzten Abruf (${meta.warnungen.length})`),
      h('ul', { class: 'liste-einfach klein' }, meta.warnungen.map((w) => h('li', null, w))),
      h('p', { class: 'klein' }, '„Spielplan nicht direkt lesbar“ ist normal: Manche Vereinsseiten laden den Spielplan erst im Browser nach. Deren Spiele kennt das Dashboard trotzdem fast alle – über die Spielpläne ihrer Gegner.')) : null));

  // ---------- Wer hat was geändert? ----------
  raster.appendChild(aenderungenKarte(M));

  // ---------- Verein & Saison ----------
  let cfg = null;
  try { cfg = await (await fetch(`config.json?t=${Date.now()}`, { cache: 'no-store' })).json(); } catch { cfg = null; }
  const fVerein = h('input', { type: 'text', value: cfg?.verein || meta.verein || '', placeholder: 'z. B. SvgInnPackErl' });
  const fSaison = h('input', { type: 'text', value: cfg?.saison || meta.saison || '', placeholder: '2026-27', pattern: '\\d{4}-\\d{2}' });
  const fMann = h('input', { type: 'text', value: cfg?.mannschaft || meta.mannschaft || 'KM' });
  const fName = h('input', { type: 'text', value: cfg?.anzeigeName || meta.anzeigeName || '' });
  const editUrl = g.owner && g.repo ? `https://github.com/${encodeURIComponent(g.owner)}/${encodeURIComponent(g.repo)}/edit/${encodeURIComponent(g.branch || 'main')}/config.json` : null;
  raster.appendChild(karte({ titel: 'Verein und Saison', unter: 'Gilt für den automatischen Abruf', klasse: 's6' },
    h('div', { class: 'zweispaltig' },
      h('div', { class: 'feld' }, h('label', null, 'Verein ', hilfe('Der Teil der Adresse nach vereine.oefb.at/ – bei https://vereine.oefb.at/SvgInnPackErl/ also „SvgInnPackErl“. Du kannst auch die ganze Adresse einfügen.')), fVerein),
      h('div', { class: 'feld' }, h('label', null, 'Saison ', hilfe('Format JJJJ-JJ, z. B. 2027-28. Bei Saisonwechsel nur das ändern.')), fSaison),
      h('div', { class: 'feld' }, h('label', null, 'Mannschaft ', hilfe('KM = Kampfmannschaft, RES = Reserve (wie in der ÖFB-Adresse)')), fMann),
      h('div', { class: 'feld' }, h('label', null, 'Anzeigename'), fName)),
    h('div', { class: 'knopfreihe' },
      h('button', { type: 'button', class: 'knopf primaer', onclick: async () => {
        const verein = (fVerein.value.match(/oefb\.at\/([^/?#]+)/) || [])[1] || fVerein.value.trim();
        if (!/^\d{4}-\d{2}$/.test(fSaison.value.trim())) { toast('Saison bitte im Format 2027-28 angeben.'); return; }
        const neu = { ...(cfg || {}), verein, saison: fSaison.value.trim(), mannschaft: fMann.value.trim() || 'KM', anzeigeName: fName.value.trim() || 'SVG Erl' };
        const gg = geraet();
        if (!gg.abrufToken || !gg.owner || !gg.repo) {
          await dialog({ titel: 'So änderst du Verein oder Saison', inhalt: h('div', null,
            h('p', null, 'Ohne Abruf-Schlüssel (Karte „Abruf auf GitHub“) geht das direkt auf GitHub:'),
            h('ol', { class: 'liste-einfach' }, h('li', null, editUrl ? h('a', { href: editUrl, target: '_blank', rel: 'noopener' }, 'config.json auf GitHub bearbeiten') : 'In deinem Repository die Datei config.json öffnen und auf den Stift klicken.'),
              h('li', null, `Die Zeile "saison" auf "${neu.saison}" ändern (bzw. "verein").`), h('li', null, '„Commit changes“ klicken. Der nächste Abruf holt die neuen Daten.'))) });
          return;
        }
        try {
          if (!/^[A-Za-z0-9_-]{2,60}$/.test(verein)) { toast('Der Verein sieht nicht wie ein Teil einer ÖFB-Adresse aus.'); return; }
          if (!/^[A-Za-z0-9]{1,10}$/.test(neu.mannschaft)) { toast('Mannschaft bitte wie in der ÖFB-Adresse angeben (z. B. KM oder RES).'); return; }
          const ziel = { owner: gg.owner, repo: gg.repo, token: gg.abrufToken, branch: gg.branch };
          const datei = await dateiLesen(ziel, 'config.json');
          await dateiSchreiben(ziel, 'config.json', `${JSON.stringify(neu, null, 2)}\n`, datei?.sha, `Einstellungen: Saison ${neu.saison}, Verein ${neu.verein}`);
          await workflowStarten(ziel);
          toast('Gespeichert – der Abruf läuft, in ca. 3 Minuten „Aktualisieren“ drücken.', 6000);
        } catch (e) { toast(`Fehler: ${e.message}`, 6000); }
      } }, 'Speichern und neu abrufen'))));

  // ---------- Regeln ----------
  const zahlFeld = (key, label, std, min, max, hilfeText) => {
    const inp = h('input', { type: 'number', min, max, value: lies(`einst|${key}`, std), inputmode: 'numeric', style: { maxWidth: '110px' } });
    inp.addEventListener('change', () => { const v = Math.max(min, Math.min(max, parseInt(inp.value, 10) || std)); inp.value = v; schreib(`einst|${key}`, v); toast('Gespeichert – alle Auswertungen neu berechnet'); });
    return h('div', { class: 'feld' }, h('label', null, label, ' ', hilfe(hilfeText)), inp);
  };
  raster.appendChild(karte({ titel: 'Regeln', unter: 'Wirken sofort auf alle Auswertungen', klasse: 's6' },
    h('div', { class: 'zweispaltig' },
      zahlFeld('abstiegsplaetze', 'Abstiegsplätze', 2, 0, 6, 'Wie viele Teams am Saisonende absteigen. Die Regel für die 1. Landesliga Ost 2026/27 war bei der Erstellung nicht öffentlich bestätigt – bitte beim TFV prüfen.'),
      zahlFeld('ausreisserAb', 'Ausreißer ab … Tore Unterschied', 8, 3, 20, 'Spiele mit so vielen Toren Unterschied (z. B. 0:15) lassen sich in den Auswertungen ausblenden, weil sie Durchschnittswerte verzerren.'),
      zahlFeld('gelbErste', 'Erste Gelbsperre nach … Gelben', 5, 2, 10, 'ÖFB-Rechtspflegeordnung: nach der 5. Gelben 1 Spiel Sperre.'),
      zahlFeld('gelbDanach', 'Danach alle … weiteren Gelben', 4, 1, 10, 'ÖFB: danach nach jeder 4. weiteren Gelben (9., 13. …).')),
    h('p', { class: 'klein' }, h('span', { class: 'pille gelb' }, 'nicht offiziell bestätigt'), ' Abstiegsregel – die Gelbsperren-Regel stammt aus der ÖFB-Rechtspflegeordnung (§ 17–20).')));

  // ---------- Lesezeichen ----------
  raster.appendChild(lesezeichenKarte());

  // ---------- Abruf-Schlüssel (nur Betreuer) ----------
  raster.appendChild(abrufKarte(ctx));

  // ---------- Datensicherung ----------
  const datei = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' }, onchange: async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try { importieren(await f.text()); toast('Sicherung eingespielt ✓'); ctx.neuBerechnen(); } catch (err) { toast(err.message, 5000); }
  } });
  raster.appendChild(karte({ titel: 'Datensicherung', unter: `Eingaben auf diesem Gerät: ca. ${speicherGroesse()} KB`, klasse: 's6' },
    h('p', { class: 'klein' }, 'Sichert alle eigenen Eingaben in eine Datei. Beim Einspielen wird zusammengeführt – nichts geht verloren, der jeweils neuere Eintrag gewinnt.'),
    h('div', { class: 'knopfreihe' },
      h('button', { type: 'button', class: 'knopf', onclick: () => {
        const blob = new Blob([exportieren()], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: `svg-erl-sicherung-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.appendChild(a); a.click(); a.remove();
      } }, icon('speichern'), 'Sicherung herunterladen'),
      h('button', { type: 'button', class: 'knopf', onclick: () => datei.click() }, 'Sicherung einspielen'), datei)));

  // ---------- Datenquellen & Hinweise ----------
  raster.appendChild(karte({ titel: 'Woher kommen die Daten?', klasse: 's12' },
    h('ul', { class: 'liste-einfach' },
      h('li', null, h('b', null, 'Tabellen, Spielpläne, Ergebnisse, Torschützen, Kader und Karten: '), 'öffentliche Vereinsseiten des ÖFB (', h('a', { href: `https://vereine.oefb.at/${encodeURIComponent(meta.verein || 'SvgInnPackErl')}/`, target: '_blank', rel: 'noopener' }, 'vereine.oefb.at'), '). Abgerufen von einem kleinen Programm (auf GitHub oder am PC mit „Dashboard starten“), höchstens stündlich, mit ehrlicher Kennung und unter Beachtung der robots.txt.'),
      h('li', null, h('b', null, 'Wenn die ÖFB-Seite etwas leer schickt '), '(kommt seit Dezember 2026 zeitweise vor): Die Tabelle rechnet das Dashboard dann selbst aus den Ergebnissen aus – mit derselben Reihung wie der ÖFB. Beim Kader bleiben die Zahlen vom letzten erfolgreichen Abruf stehen; der nächste Abruf holt sie nach.'),
      h('li', null, h('b', null, 'Spielberichte (Aufstellung, Wechsel, Karten je Spiel): '), 'sind beim ÖFB vor automatischem Abruf geschützt. Das Dashboard umgeht diesen Schutz nicht – du übernimmst sie selbst per Lesezeichen aus deinem Browser.'),
      h('li', null, h('b', null, 'Ligaportal: '), 'erlaubt kein automatisches Auslesen. Für Spielberichte und Fotos einfach direkt ansehen: ', h('a', { href: 'https://www.ligaportal.at/tirol', target: '_blank', rel: 'noopener' }, 'ligaportal.at/tirol'), '.'),
      h('li', null, h('b', null, 'Eure Eingaben: '), 'nur im Browser und – wenn das Trainer-Team eingerichtet ist – im privaten GitHub-Repository des Teams. Bei Ausfällen bitte keine Diagnosen eintragen („verletzt, ca. 3 Wochen“ reicht).'),
      h('li', null, h('b', null, 'Nur für den privaten Gebrauch '), 'als Trainer. Bitte die Daten nicht weiterverbreiten.'))));

  return wrap;
}
