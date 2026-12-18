// Seite 4: Gegneranalyse – Profil jedes Teams, Standard = nächster Gegner.
// Reiter: Überblick · Spieler & Aufstellung · Ergebnisse · Matchplan.
import { h, karte, bedeutung, fuerTraining, zahl, esc, datum, wochentag, uhrzeit, leer, icon, hilfe, logo, ergebnisPunkt, tooltipAn, reiterLeiste, waehleReiter, anfuegen, sortierTabelle } from './ui.js';
import {
  teamSpiele, bilanz, abschnitte, fuehrungRueckstand, tabellenInfo, naechstesSpiel, spieleGegen, frueherGegen, datenbasis,
  wechselAnalyse, startelfAnalyse, topTorschuetzenTeam, sperrStatus, gegenAehnliche, ligaAbschnitte, gegnerHinweise, sicht, ABS_TXT, aufstellungsVerlauf, ENTSTEHUNG,
} from './analyse.js';
import { ligaVergleich, staerkenSchwaechen, spielerEinfluss, gegnerStaerke, gemeinsameGegner } from './auswertung.js';
import { staerkenBlock, duellVergleich } from './auswertung-ui.js';
import { tickerAuswertung, ART_TEXT } from './ticker.js';
import { startelfKarten, oefbEinsaetzeKarte } from './aufstellung-ui.js';
import { abschnittChart, minutenHistogramm, rangliste, spielTip } from './charts.js';
import { norm } from './daten.js';
import { lies, schreib } from './speicher.js';
import { kennzahl, ergChip, torListe } from './seite-team.js';

export const PHASEN = [
  { k: 'angriff', t: 'Eigener Ballbesitz', p: 'Wo ist der Gegner verwundbar? z. B. Räume hinter den Außenverteidigern, langsame Innenverteidiger …' },
  { k: 'verteidigung', t: 'Gegner hat den Ball', p: 'Wie baut er auf? Wen zustellen? Wie hoch anlaufen?' },
  { k: 'umschaltenOff', t: 'Nach Ballgewinn', p: 'Schnell in die Tiefe? Wer startet? Wo sind Lücken nach seinem Ballverlust?' },
  { k: 'umschaltenDef', t: 'Nach Ballverlust', p: 'Sofort nachsetzen oder zurückfallen? Wie konterstark ist der Gegner, wer ist schnell?' },
  { k: 'standards', t: 'Standards', p: 'Kopfballstarke Spieler, Eckenvarianten, Freistoßschützen – und unsere eigenen Varianten.' },
];

/** Alles, was über einen Gegner bekannt ist – genutzt von Seite und Steckbrief. */
export function gegnerProfil(M, key) {
  const ich = M.ich;
  const team = M.teams[key];
  const ts = teamSpiele(M, key, { wettbewerb: 'liga' });
  const zukunft = M.spiele.filter((s) => !s.beendet && !s.abgesagt && ((s.heim === ich && s.gast === key) || (s.heim === key && s.gast === ich))).sort((a, b) => (a.datum || 0) - (b.datum || 0))[0] || null;
  const wirHeim = zukunft ? zukunft.heim === ich : null;
  const ti = tabellenInfo(M, key);
  const b = bilanz(ts);
  const heimB = bilanz(ts.filter((t) => t.heim)), auswB = bilanz(ts.filter((t) => !t.heim));
  const a = abschnitte(ts);
  const fr = fuehrungRueckstand(ts);
  const db = datenbasis(M, key);
  const top = topTorschuetzenTeam(M, key);
  const inForm = new Map();
  for (const t of ts.slice(-5)) for (const e of t.tore) if (e.fuer && !e.eigentor && e.spieler) inForm.set(e.spieler, (inForm.get(e.spieler) || 0) + 1);
  const karten = [...(team?.kader || [])].map((p) => ({ ...p, punkte: p.gelb + 3 * p.gelbrot + 5 * p.rot })).filter((p) => p.punkte > 0).sort((x, y) => y.punkte - x.punkte);
  const sperren = sperrStatus(M, key);
  const wa = wechselAnalyse(ts);
  const sa = startelfAnalyse(ts, 5);
  const av = aufstellungsVerlauf(M, key, ts);
  const direkt = spieleGegen(M, ich, key).filter((s) => s.beendet && s.tore).map((s) => sicht(s, ich));
  const frueher = frueherGegen(M, ich, key).map((s) => {
    const wirH = s.heim === ich;
    const tf = wirH ? s.tore[0] : s.tore[1], tg = wirH ? s.tore[1] : s.tore[0];
    return { ...s, wirHeim: wirH, tf, tg, erg: tf > tg ? 'S' : tf === tg ? 'U' : 'N' };
  });
  const aehnlich = gegenAehnliche(M, key, ich, 3);
  const hinw = gegnerHinweise(M, key, wirHeim ?? true);
  const l5 = ts.slice(-5);
  return { key, team, ts, zukunft, wirHeim, ti, b, heimB, auswB, a, fr, db, top, inForm, karten, sperren, wa, sa, av, direkt, frueher, aehnlich, hinw, l5, p5: l5.reduce((s, t) => s + t.pkt, 0) };
}

function notizFeld(key, phase) {
  const ta = h('textarea', { rows: 3, placeholder: phase.p, 'aria-label': `Notiz ${phase.t}` });
  ta.value = lies(`notiz|${key}|${phase.k}`, '') || '';
  let timer;
  const status = h('small', { class: 'gedaempft' }, ta.value ? 'gespeichert' : '');
  ta.addEventListener('input', () => {
    status.textContent = '…';
    clearTimeout(timer);
    timer = setTimeout(() => { schreib(`notiz|${key}|${phase.k}`, ta.value.trim() || null); status.textContent = 'gespeichert ✓'; }, 700);
  });
  return h('div', { class: 'feld' }, h('label', null, phase.t, ' ', status), ta);
}

const REITER = [
  { id: 'ueberblick', text: 'Überblick' },
  { id: 'spieler', text: 'Spieler & Aufstellung' },
  { id: 'ergebnisse', text: 'Ergebnisse' },
  { id: 'matchplan', text: 'Matchplan' },
];

export default function seite(ctx, [param, reiterParam]) {
  const M = ctx.M, ich = M.ich;
  const ns = naechstesSpiel(M, ich);
  const naechsterKey = ns ? (ns.heim === ich ? ns.gast : ns.heim) : null;
  const tab = M.tabellen.gesamt || [];
  const key = param && M.teams[param] ? param : naechsterKey || tab.find((z) => z.team !== ich)?.team;
  const reiter = waehleReiter('gegner', REITER, reiterParam);
  const wrap = h('div');
  const auswahl = h('select', { 'aria-label': 'Gegner wählen', style: { maxWidth: '100%', fontSize: '1rem', fontWeight: 600 }, onchange: (e) => ctx.navigiere(`gegner/${encodeURIComponent(e.target.value)}/${reiter}`) },
    tab.filter((z) => z.team !== ich).map((z) => h('option', { value: z.team, selected: z.team === key }, `${z.rang}. ${M.teams[z.team]?.kurz || z.name}${z.team === naechsterKey ? '  – nächster Gegner' : ''}`)));
  wrap.appendChild(h('div', { class: 'seitenkopf' }, h('h1', null, 'Gegneranalyse'), h('p', { class: 'untertitel' }, 'Profil jedes Teams der Liga – voreingestellt ist der nächste Gegner')));
  wrap.appendChild(h('div', { class: 'filterleiste', style: { alignItems: 'center' } }, h('label', { class: 'klein', style: { fontWeight: 600 } }, 'Team:'), auswahl));
  if (!key) { wrap.appendChild(leer('Keine Teams gefunden')); return wrap; }

  const G = gegnerProfil(M, key);
  const T = G.team, ti = G.ti;
  const kurz = T.kurz;
  const istNaechster = key === naechsterKey;

  // ---------- Kopf (auf jedem Reiter) ----------
  const z = G.zukunft;
  wrap.appendChild(h('section', { class: 'karte gegner-kopf' },
    h('div', { style: { display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' } },
      logo(T.logo, T.name, 64),
      h('div', { style: { flex: '1 1 220px', minWidth: 0 } },
        h('h2', { style: { fontSize: '1.35rem', margin: 0 } }, T.name),
        h('p', { class: 'klein', style: { margin: '2px 0 8px' } },
          ti ? `Platz ${ti.rang} · ${ti.pkt} Punkte aus ${ti.sp} Spielen · ${ti.tore}:${ti.gegentore} Tore` : '',
          T.homepage ? [' · ', h('a', { href: T.homepage, target: '_blank', rel: 'noopener' }, 'Vereinsseite')] : null),
        h('div', { class: 'form', style: { gap: '8px' } }, G.l5.map((t) => ergebnisPunkt(t, true)), G.l5.length ? h('span', { class: 'klein', style: { marginLeft: '6px' } }, `${G.p5} Pkt. aus den letzten ${G.l5.length}`) : null)),
      h('div', { class: 'knopfreihe keindruck' },
        h('a', { class: 'knopf primaer', href: `#/steckbrief/${encodeURIComponent(key)}` }, icon('drucken'), 'Steckbrief'))),
    z ? h('p', { class: 'infobox', style: { marginTop: '12px' } }, h('b', null, z === ns ? 'Nächstes Spiel: ' : 'Nächstes Duell: '),
      `${wochentag(z.datum, true)}, ${datum(z.datum)}${z.zeitOffen ? ' (Uhrzeit noch offen)' : `, ${uhrzeit(z.datum)} Uhr`} · ${G.wirHeim ? 'bei uns daheim' : `auswärts${z.ort ? ` (${z.ort})` : ''}`}`) : null,
    !G.db.vollstaendig ? h('p', { class: 'infobox warn', style: { marginTop: '10px' } }, h('b', null, 'Datenbasis: '),
      `${G.db.bekannt} von ${G.db.laut} Spielen bekannt. Der ÖFB-Spielplan dieses Vereins lädt nur im Browser nach; seine Spiele kennt das Dashboard über die Spielpläne der Gegner. Tabelle und Kader sind trotzdem vollständig.`) : null));
  wrap.appendChild(reiterLeiste(`gegner/${encodeURIComponent(key)}`, REITER, reiter));
  const raster = h('div', { class: 'raster' });
  wrap.appendChild(raster);

  if (reiter === 'ueberblick') {
    const lvSie = ligaVergleich(M, key, {});
    const lvWir = ligaVergleich(M, ich, {});
    const wert = (lv, k) => lv.find((x) => x.k === k);
    const wirTi = tabellenInfo(M, ich);
    // ---------- Kurz gesagt: Lage + Stärken/Schwächen ----------
    const nurOrt = G.wirHeim === null ? null : G.wirHeim ? 'auswaerts' : 'heim';
    const sb = staerkenSchwaechen(lvSie, { eigen: false, nurOrt, max: 4 });
    const vorsicht = [...sb.gut], chancen = [...sb.schlecht];
    const toreTeam = ti?.tore || G.b.tf || 0;
    if (G.top[0] && toreTeam && G.top[0].tore / toreTeam >= 0.25) vorsicht.push({ text: `${G.top[0].name} erzielte ${G.top[0].tore} von ${toreTeam} Toren (${Math.round((G.top[0].tore / toreTeam) * 100)} %).`, tun: 'Enge Bewachung, Zuspiele auf ihn früh unterbinden.' });
    const gesperrt = G.sperren.filter((x) => x.status === 'gesperrt'), warn1 = G.sperren.filter((x) => x.status === 'warnung1');
    if (gesperrt.length) chancen.push({ text: `Gesperrt: ${gesperrt.map((x) => x.name).join(', ')}.`, tun: 'Fehlt wahrscheinlich im nächsten Spiel – bei der Gegner-Aufstellung berücksichtigen.' });
    if (warn1.length) chancen.push({ text: `Eine Gelbe vor der Sperre: ${warn1.map((x) => x.name).join(', ')}.`, tun: 'Diese Spieler gehen ungern in Zweikämpfe – Dribblings gegen sie lohnen sich.' });
    const einfluss = spielerEinfluss(G.ts);
    const wichtig = einfluss.zeilen.filter((x) => x.start >= 4 && x.ohne >= 3 && x.diff !== null && x.diff >= 0.6).sort((a, b) => b.diff - a.diff)[0];
    if (wichtig) vorsicht.push({ text: `Mit ${wichtig.name} in der Startelf holt ${kurz} ${zahl(wichtig.ppgMit, 1)} Punkte pro Spiel, ohne ihn ${zahl(wichtig.ppgOhne, 1)} (${wichtig.ohne} Spiele).`, tun: `Spielt ${wichtig.name.split(/\s+/).slice(-1)[0]}, ihn eng begleiten – fehlt er, ist ${kurz} spürbar schwächer.` });
    let lage = '';
    if (ti && wirTi) {
      const d = ti.pkt - wirTi.pkt;
      lage = `<strong>${esc(kurz)}</strong> ist Tabellen-${ti.rang}. mit ${ti.pkt} Punkten – ${d > 0 ? `${d} ${d === 1 ? 'Punkt' : 'Punkte'} vor uns` : d < 0 ? `${-d} ${d === -1 ? 'Punkt' : 'Punkte'} hinter uns` : 'punktgleich mit uns'} (Platz ${wirTi.rang}). `;
    }
    if (G.l5.length) lage += `Form: ${G.p5} Punkte aus den letzten ${G.l5.length} Spielen. `;
    const ortB = G.wirHeim === null ? null : G.wirHeim ? G.auswB : G.heimB;
    if (ortB?.sp) lage += `Gegen uns spielt ${esc(kurz)} ${G.wirHeim ? 'auswärts' : 'daheim'} – dort ${ortB.s} Siege, ${ortB.u} Remis, ${ortB.n} Niederlagen.`;
    raster.appendChild(karte({ titel: 'Kurz gesagt', unter: `Verglichen mit allen Teams der Liga · Vorschläge für Training und Aufstellung`, klasse: 's12' },
      lage ? h('p', { class: 'lage', html: lage }) : null,
      staerkenBlock({
        gut: vorsicht.slice(0, 5), schlecht: chancen.slice(0, 5),
        titelGut: `Vorsicht – darin ist ${kurz} stark`, titelSchlecht: 'Chancen für uns',
        leerGut: 'Nichts im oberen Drittel der Liga.', leerSchlecht: 'Keine klare Schwäche im unteren Drittel der Liga.',
        hinweisGut: sb.gutEhestens ? 'Nichts im oberen Drittel der Liga – am stärksten noch:' : null,
      })));

    // ---------- Wir gegen sie ----------
    const zeile = (label, k, hoch, st, extra = {}) => {
      const a = wert(lvWir, k), b = wert(lvSie, k);
      return { label, a: a?.wert ?? null, b: b?.wert ?? null, hoch, text: (v) => (a?.pct ? `${Math.round(v * 100)} %` : zahl(v, st)), hinweis: `<b>${esc(a?.t || label)}</b><br>${esc(M.teams[ich]?.kurz || 'Wir')}: ${a?.rang ? `Platz ${a.rang}` : '–'} · ${esc(kurz)}: ${b?.rang ? `Platz ${b.rang}` : '–'} von ${b?.anzahl || a?.anzahl || '–'}`, ...extra };
    };
    const ortZeile = G.wirHeim === null ? null : {
      label: G.wirHeim ? 'Punkte am Spielort (wir daheim, sie auswärts)' : 'Punkte am Spielort (wir auswärts, sie daheim)',
      a: wert(lvWir, G.wirHeim ? 'heimPpg' : 'auswPpg')?.wert ?? null, b: wert(lvSie, G.wirHeim ? 'auswPpg' : 'heimPpg')?.wert ?? null, hoch: true, text: (v) => zahl(v, 2),
    };
    const dz = [
      { label: `Punkte in der Tabelle (Platz ${wirTi?.rang ?? '–'} gegen ${ti?.rang ?? '–'})`, a: wirTi?.pkt ?? null, b: ti?.pkt ?? null, hoch: true, text: (v) => `${v}` },
      zeile('Punkte pro Spiel', 'ppg', true, 2),
      zeile('Form (letzte 5)', 'form5', true, 2),
      zeile('Tore pro Spiel', 'tfpg', true, 1),
      zeile('Gegentore pro Spiel', 'tgpg', false, 1),
      ortZeile,
      zeile('1. Halbzeit (Punkte)', 'hz1Ppg', true, 2),
      zeile('2. Halbzeit (Punkte)', 'hz2Ppg', true, 2),
      zeile('Gegentore ab Minute 76', 'schlussGegen', false, 2),
      zeile('Punkte nach Rückstand', 'nachRueckstand', true, 2),
    ].filter(Boolean);
    const dv = duellVergleich(dz, [M.teams[ich]?.kurz || 'Wir', kurz]);
    const besserWir = dz.filter((z) => z.a !== null && z.b !== null && z.hoch !== null && (z.hoch ? z.a > z.b : z.a < z.b)).map((z) => z.label.replace(/ \(.*\)$/, ''));
    raster.appendChild(karte({ titel: 'Wir gegen sie', unter: 'Ganze Saison, nur Liga · ▲ = besserer Wert · antippen für den Liga-Platz', klasse: 's8' },
      dv,
      bedeutung(`${esc(kurz)} ist in <strong>${dv.zaehler.b}</strong> von ${dv.zaehler.n} Werten besser, wir in <strong>${dv.zaehler.a}</strong>.${besserWir.length ? ` Unser Vorteil: ${esc(besserWir.slice(0, 4).join(', '))}.` : ''}`),
      fuerTraining(esc(besserWir.includes('2. Halbzeit') || besserWir.includes('Gegentore ab Minute 76') ? 'Wir sind hinten raus stärker – das Spiel lange offen halten und in der Schlussphase zuschlagen.'
        : besserWir.includes('1. Halbzeit') ? 'Wir starten besser – von Beginn an Druck machen und früh in Führung gehen.'
          : dv.zaehler.b > dv.zaehler.a + 3 ? `${kurz} ist in fast allem besser – kompakt verteidigen, Konter und Standards als Chance nutzen, nicht ins offene Messer laufen.` : 'Ausgeglichenes Duell – Tagesform, Standards und die Schlussphase entscheiden.'))));

    // ---------- Schlüsselspieler ----------
    const sk = karte({ titel: 'Schlüsselspieler', unter: 'Tore laut ÖFB-Kader, Form aus den letzten 5 Spielen', klasse: 's4', aktionen: [h('a', { class: 'knopf klein text', href: `#/gegner/${encodeURIComponent(key)}/spieler` }, 'Mehr')] });
    anfuegen(sk,
      G.top.length ? h('ul', { class: 'liste-einfach' }, G.top.slice(0, 3).map((p) => h('li', null, h('b', null, p.name), p.nr ? h('small', { class: 'gedaempft' }, ` #${p.nr}`) : null, ` – ${p.tore} ${p.tore === 1 ? 'Tor' : 'Tore'} in ${p.einsaetze} Spielen`))) : h('p', { class: 'klein' }, 'Keine Torschützen im Kader eingetragen.'),
      G.inForm.size ? h('p', { class: 'klein', style: { marginTop: '8px' } }, h('b', null, 'Zuletzt getroffen: '), [...G.inForm.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([n, c]) => `${n} (${c})`).join(', ')) : null,
      G.sperren.length ? h('p', { class: 'klein' }, h('b', null, 'Karten: '), G.sperren.slice(0, 4).map((x) => `${x.name} (${x.status === 'gesperrt' ? 'gesperrt' : x.status === 'warnung1' ? '1 vor Sperre' : x.status === 'warnung2' ? '2 vor Sperre' : 'prüfen'})`).join(', ')) : null,
      G.av.wahrscheinlich.length >= 11 ? h('p', { class: 'klein' }, h('b', null, 'Wahrscheinliche Startelf: '), G.av.wahrscheinlich.map((p) => p.name.split(/\s+/).slice(-1)[0]).join(', ')) : null);
    raster.appendChild(sk);

    // ---------- Wann fallen die Tore? ----------
    const la = ligaAbschnitte(M, {});
    const vgl = la.proSpielTeam.map((x) => x * G.ts.length);
    const sumF = G.a.fuer.reduce((x, y) => x + y, 0), sumG = G.a.gegen.reduce((x, y) => x + y, 0);
    const iF = G.a.fuer.indexOf(Math.max(...G.a.fuer)), iG = G.a.gegen.indexOf(Math.max(...G.a.gegen));
    raster.appendChild(karte({ titel: 'Wann trifft und kassiert der Gegner?', unter: `${G.ts.length} Ligaspiele · Tore je 15 Minuten`, klasse: 's8' },
      abschnittChart({ fuer: G.a.fuer, gegen: G.a.gegen, vergleichFuer: vgl, vergleichGegen: vgl, vergleichText: 'Liga-Schnitt' }),
      bedeutung(`${sumF ? `${esc(kurz)} trifft am häufigsten <strong>${ABS_TXT[iF]}</strong> (${G.a.fuer[iF]} von ${sumF}). ` : ''}${sumG ? `Die meisten Gegentore kassiert ${esc(kurz)} <strong>${ABS_TXT[iG]}</strong> (${G.a.gegen[iG]} von ${sumG}).` : ''}`),
      fuerTraining(esc(sumG >= 4 ? (iG >= 4 ? 'Der Gegner wird hinten raus anfällig: offensive Joker für die Schlussphase bereithalten, Tempo hochhalten.' : iG <= 1 ? 'Der Gegner braucht Zeit, um ins Spiel zu finden: von Beginn an hoch anlaufen.' : iG === 3 ? 'Direkt nach der Pause ist der Gegner verwundbar – mit Tempo aus der Kabine kommen.' : 'In dieser Phase gezielt Druck machen.') : 'Noch zu wenige Tore für ein klares Muster.'))));

    // ---------- Daheim und auswärts ----------
    const ort = G.wirHeim === null ? null : G.wirHeim ? 'Auswärts' : 'Daheim';
    raster.appendChild(karte({ titel: 'Daheim und auswärts', klasse: 's4' },
      h('div', { class: 'tabelle-wrap' }, h('table', { class: 'kompakt' },
        h('thead', null, h('tr', null, h('th', null, ''), h('th', { class: 'r' }, 'Sp.'), h('th', { class: 'r' }, 'S-U-N'), h('th', { class: 'r' }, 'Tore'), h('th', { class: 'r', title: 'Punkte pro Spiel' }, 'P./Sp.'))),
        h('tbody', null, [['Daheim', G.heimB], ['Auswärts', G.auswB]].map(([n, x]) => h('tr', { class: ort === n ? 'erl' : '' },
          h('td', null, n, ort === n ? h('div', null, h('span', { class: 'pille rot' }, 'gegen uns')) : null), h('td', { class: 'r' }, x.sp), h('td', { class: 'r' }, `${x.s}-${x.u}-${x.n}`), h('td', { class: 'r' }, `${x.tf}:${x.tg}`), h('td', { class: 'r' }, h('b', null, zahl(x.ppg, 1)))))))),
      ort ? bedeutung(`Gegen uns spielt ${esc(kurz)} <strong>${ort.toLowerCase()}</strong>: ${(ort === 'Daheim' ? G.heimB : G.auswB).s} Siege, ${(ort === 'Daheim' ? G.heimB : G.auswB).u} Remis, ${(ort === 'Daheim' ? G.heimB : G.auswB).n} Niederlagen.`) : null));

    // ---------- Führung und Rückstand ----------
    const fr = G.fr;
    const hzF = fr.hz.F, hzR = fr.hz.R;
    raster.appendChild(karte({ titel: 'Nach Führung und Rückstand', klasse: 's4' },
      h('div', { class: 'kennzahlen' },
        kennzahl('Führung verspielt', fr.gefuehrt.verspielt, `von ${fr.gefuehrt.sp} Spielen mit Führung`),
        kennzahl('Rückstand aufgeholt', fr.zurueck.aufgeholt, `von ${fr.zurueck.sp} · ${fr.zurueck.gedreht}× gedreht`)),
      h('p', { class: 'klein', style: { marginTop: '10px' } }, `Pausenführung: ${hzF.S}× gewonnen, ${hzF.U}× Remis, ${hzF.N}× verloren. Pausenrückstand: ${hzR.S}× gewonnen, ${hzR.U}× Remis, ${hzR.N}× verloren.`),
      bedeutung(fr.zurueck.sp >= 2 && fr.zurueck.aufgeholt / fr.zurueck.sp >= 0.4 ? `${esc(kurz)} gibt nicht auf – auch eine Führung gegen dieses Team ist nicht sicher.` : fr.gefuehrt.sp >= 2 && fr.gefuehrt.verspielt / fr.gefuehrt.sp >= 0.4 ? `${esc(kurz)} verspielt oft Führungen – auch nach einem Rückstand dranbleiben.` : 'Kein auffälliges Muster.')));

    // ---------- Liveticker ----------
    const ta = tickerAuswertung(G.ts);
    if (ta.spiele) {
      const pro = (n) => zahl(n / ta.spiele, 1);
      const ENT = Object.fromEntries(ENTSTEHUNG.map((x) => [x.k, x.t]));
      const herk = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${ENT[k] || ART_TEXT[k] || k} ${n}`).join(' · ');
      const gef = [...ta.spielerF.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      raster.appendChild(karte({ titel: 'Laut Liveticker', unter: `${ta.spiele} ${ta.spiele === 1 ? 'Spiel' : 'Spiele'} von ${kurz} mit Ticker-Text`, klasse: 's6' },
        h('div', { class: 'kennzahlen' },
          kennzahl('Chancen pro Spiel', `${pro(ta.chancenF)} : ${pro(ta.chancenG)}`, `${kurz} : Gegner`),
          kennzahl('Ecken pro Spiel', `${pro(ta.eckenF)} : ${pro(ta.eckenG)}`, 'sofern erwähnt')),
        Object.keys(ta.herkunftF).length ? h('p', { class: 'klein', style: { marginTop: '10px' } }, h('b', null, 'Tore entstehen: '), herk({ ...ta.herkunftF, ...ta.artF })) : null,
        Object.keys(ta.herkunftG).length ? h('p', { class: 'klein' }, h('b', null, 'Gegentore entstehen: '), herk({ ...ta.herkunftG, ...ta.artG })) : null,
        gef.length ? h('p', { class: 'klein' }, h('b', null, 'Oft bei Chancen genannt: '), gef.map(([n, c]) => `${n} (${c})`).join(', ')) : null,
        bedeutung('Grober Anhaltspunkt: Der Ticker wird von Vereinsleuten geschrieben, nicht jede Szene steht drin.')));
    }
    return wrap;
  }

  if (reiter === 'spieler') {
    // ---------- Torschützen, Karten, Einsätze ----------
    const toreTeam = ti?.tore || G.b.tf || 1;
    raster.appendChild(karte({ titel: 'Torschützen', unter: 'Laut ÖFB-Kader (ganze Saison)', klasse: 's4' },
      G.top.length ? rangliste(G.top.slice(0, 6).map((p) => ({ name: `${p.name}${p.nr ? ` #${p.nr}` : ''}`, wert: p.tore, tip: `<b>${esc(p.name)}</b><br>${p.tore} Tore in ${p.einsaetze} Einsätzen<br>${Math.round((p.tore / toreTeam) * 100)} % der Teamtore` }))) : h('p', { class: 'klein' }, 'Keine Torschützen im Kader eingetragen.'),
      G.inForm.size ? h('p', { class: 'klein', style: { marginTop: '10px' } }, h('b', null, 'In Form (letzte 5 Spiele): '), [...G.inForm.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([n, c]) => `${n} (${c})`).join(', ')) : null,
      G.wa.joker.length ? h('p', { class: 'klein' }, h('b', null, 'Jokertore: '), G.wa.joker.map((j) => `${j.spieler} (${j.min}')`).join(', ')) : null,
      G.top[0] ? fuerTraining(esc(G.top[0].tore / toreTeam >= 0.3 ? `${G.top[0].name} ist die Lebensversicherung (${Math.round((G.top[0].tore / toreTeam) * 100)} % der Tore): enge Manndeckung bzw. Zuspiele auf ihn früh unterbinden.` : 'Die Tore verteilen sich – auf die Ordnung als Ganzes achten, nicht auf einen Spieler.')) : null));

    raster.appendChild(oefbEinsaetzeKarte(M, key, { klasse: 's4' }));

    raster.appendChild(karte({ titel: 'Karten und Sperren', klasse: 's4' },
      G.sperren.length ? h('div', { class: 'sperrliste', style: { marginBottom: '10px' } }, G.sperren.map((s) => h('div', { class: 'sperre' },
        h('div', { class: 'text' }, h('b', null, s.name), h('span', { class: 'klein' }, s.grund)),
        h('span', { class: `pille ${s.status === 'gesperrt' ? 'rot' : s.status === 'warnung1' ? 'gelb' : ''}` }, s.status === 'gesperrt' ? 'gesperrt' : s.status === 'warnung1' ? '1 vor Sperre' : s.status === 'warnung2' ? '2 vor Sperre' : 'prüfen')))) : h('p', { class: 'klein' }, 'Niemand gesperrt oder kurz vor einer Sperre.'),
      G.karten.length ? h('div', null, h('p', { class: 'klein', style: { fontWeight: 600, margin: '6px 0' } }, 'Kartenreichste Spieler'),
        h('ul', { class: 'liste-einfach' }, G.karten.slice(0, 5).map((p) => h('li', null, h('b', null, p.name), ` – ${[p.gelb ? `${p.gelb}× Gelb` : '', p.gelbrot ? `${p.gelbrot}× Gelb-Rot` : '', p.rot ? `${p.rot}× Rot` : ''].filter(Boolean).join(', ')}`)))) : null,
      bedeutung('Wer kurz vor einer Sperre steht, geht ungern in Zweikämpfe – Dribblings gegen ihn lohnen sich.')));

    // ---------- Startelf & Minuten (aus Berichten) ----------
    const { karten } = startelfKarten(ctx, key, G.ts, { eigen: false, kurz });
    karten.forEach((k) => raster.appendChild(k));

    // ---------- Wenn er fehlt ----------
    const se = spielerEinfluss(G.ts);
    if (se.spiele >= 4) {
      const zeilen = se.zeilen.filter((x) => x.start >= 3).sort((a, b) => b.start - a.start);
      const auffaellig = zeilen.filter((x) => x.ohne >= 3 && x.diff !== null && x.diff >= 0.5).sort((a, b) => b.diff - a.diff).slice(0, 3);
      const vz = (v) => (v === null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${zahl(Math.abs(v), 1)}`);
      raster.appendChild(karte({ titel: 'Wie wichtig ist wer?', unter: `Punkte pro Spiel mit und ohne den Spieler in der Startelf · ${se.spiele} Spielberichte`, klasse: 's6' },
        sortierTabelle([
          { key: 'name', titel: 'Spieler', wert: (x) => x.name, zelle: (x) => h('span', { class: 'name' }, x.name) },
          { key: 'start', titel: 'Startelf', r: true },
          { key: 'ppgMit', titel: 'mit', titelLang: 'Punkte pro Spiel mit ihm in der Startelf', r: true, zelle: (x) => (x.ppgMit === null ? '–' : zahl(x.ppgMit, 1)) },
          { key: 'ppgOhne', titel: 'ohne', titelLang: 'Punkte pro Spiel ohne ihn', r: true, zelle: (x) => (x.ppgOhne === null ? '–' : `${zahl(x.ppgOhne, 1)}${x.ohne < 3 ? '*' : ''}`) },
          { key: 'diff', titel: 'Unterschied', r: true, zelle: (x) => h('b', { class: x.diff >= 0.5 ? 'plus' : x.diff <= -0.5 ? 'minus' : 'gedaempft' }, vz(x.diff)) },
        ], zeilen.slice(0, 14), { start: 'start' }),
        h('p', { class: 'klein gedaempft' }, '* weniger als 3 Spiele ohne ihn – kaum aussagekräftig.'),
        bedeutung(auffaellig.length ? `Ohne <strong>${auffaellig.map((x) => esc(x.name)).join(', ')}</strong> holt ${esc(kurz)} deutlich weniger Punkte. Fehlt einer davon (Sperre, Verletzung), ist das eine Chance für uns. Kleine Zahlen – ein Hinweis, kein Beweis.` : `Bei ${esc(kurz)} hängen die Punkte nicht an einem einzelnen Spieler.`)));
    }

    // ---------- Wechselverhalten ----------
    if (G.wa.anzahl) {
      raster.appendChild(karte({ titel: 'Wann wechselt der Gegner?', unter: `Aus ${G.wa.spiele} Spielbericht(en)`, klasse: 's6' },
        h('p', { class: 'klein', style: { fontWeight: 600 } }, `Wechsel: Ø ${zahl(G.wa.schnitt, 0)}. Minute, erster Wechsel Ø ${zahl(G.wa.ersterSchnitt, 0)}.`),
        minutenHistogramm(G.wa.minuten, { text: 'Wechsel' }),
        G.wa.ersterSchnitt ? bedeutung(G.wa.ersterSchnitt >= 65 ? `${esc(kurz)} wechselt spät – ab etwa der 60. Minute lassen dort oft die Kräfte nach.` : `${esc(kurz)} wechselt früh (erster Wechsel Ø ${zahl(G.wa.ersterSchnitt, 0)}. Minute) – mit frischen Kräften nach der Pause rechnen.`) : null));
    }

    // ---------- Berichte holen ----------
    const berichtListe = [...G.ts].reverse().slice(0, 8);
    const mitB = G.ts.filter((t) => t.details).length;
    raster.appendChild(karte({ titel: 'Spielberichte des Gegners', unter: `${mitB} von ${G.ts.length} übernommen · je mehr, desto genauer die Startelf-Auswertung`, klasse: 's6' },
      h('div', { class: 'tabelle-wrap' }, h('table', null, h('tbody', null, berichtListe.map((t) => h('tr', null,
        h('td', null, datum(t.datum, { jahr: false })), h('td', null, `${t.heim ? 'H' : 'A'} ${t.gegnerKurz}`), h('td', { class: 'r' }, ergChip(t)),
        h('td', { class: 'r' }, t.details ? h('span', { class: 'pille gruen' }, '✓ übernommen') : t.spiel.url ? h('button', { class: 'knopf klein', type: 'button', onclick: () => ctx.berichtOeffnen(t.spiel.url) }, icon('bericht'), 'Bericht öffnen') : '–')))))),
      h('p', { class: 'klein', style: { marginTop: '8px' } }, '„Bericht öffnen“ → auf der ÖFB-Seite das Lesezeichen „→ SVG Erl Dashboard“ antippen → fertig. Viele auf einmal: ', h('a', { href: '#/berichte' }, 'Seite „Spielberichte“'), ' – dort geht es Bericht für Bericht weiter.')));
    return wrap;
  }

  if (reiter === 'ergebnisse') {
    // ---------- Direkter Vergleich ----------
    const dv = karte({ titel: 'Direkter Vergleich', unter: 'Aus unserer Sicht', klasse: 's6' });
    if (G.direkt.length || G.frueher.length) {
      const zeilen = [
        ...G.direkt.map((t) => ({ saison: 'diese Saison', datum: t.datum, ort: t.heim ? 'H' : 'A', chip: ergChip(t) })),
        ...G.frueher.map((s) => ({ saison: s.saison.replace('-', '/'), datum: s.datum, ort: s.wirHeim ? 'H' : 'A', chip: h('span', { class: `erg-chip ${s.erg}` }, `${s.tf}:${s.tg}`), art: s.art })),
      ];
      const bil = { S: 0, U: 0, N: 0 };
      G.direkt.forEach((t) => bil[t.erg]++); G.frueher.forEach((s) => bil[s.erg]++);
      anfuegen(dv,
        h('div', { class: 'kennzahlen' }, kennzahl('Bilanz', `${bil.S}-${bil.U}-${bil.N}`, `S – U – N aus ${zeilen.length} Duellen`)),
        h('table', { style: { marginTop: '10px' } }, h('tbody', null, zeilen.map((zl) => h('tr', null, h('td', null, zl.saison, zl.art && zl.art !== 'Liga' ? h('small', { class: 'gedaempft' }, ` · ${zl.art}`) : null), h('td', null, datum(zl.datum)), h('td', null, zl.ort), h('td', { class: 'r' }, zl.chip))))),
        bedeutung(`Frühere Saisonen: bis zu ${M.meta.vergleichSaisons || 3} Jahre zurück, soweit beim ÖFB vorhanden.`));
    } else anfuegen(dv, h('p', { class: 'klein' }, 'Kein Duell in dieser und den letzten Saisonen gefunden.'));
    raster.appendChild(dv);

    // ---------- Gegen wen punktet der Gegner? ----------
    const gs = gegnerStaerke(M, key, {});
    if (gs) {
      const max = Math.max(1, ...gs.gruppen.map((g) => g.b.ppg));
      const ichRang = gs.rang.get(ich);
      const unsere = gs.gruppen.find((g) => ichRang >= g.von && ichRang <= g.bis);
      raster.appendChild(karte({ titel: `Gegen wen punktet ${kurz}?`, unter: 'Nach aktuellem Tabellenplatz der Gegner', klasse: 's6' },
        h('div', { class: 'gs-liste' }, gs.gruppen.map((g) => h('div', { class: `gs-zeile ${g === unsere ? 'unsere' : ''}` },
          h('div', { class: 'gs-kopf' }, h('b', null, g.t), h('span', { class: 'klein gedaempft' }, ` · Platz ${g.von}–${g.bis}`), g === unsere ? h('span', { class: 'pille rot', style: { marginLeft: '6px' } }, 'hier stehen wir') : null),
          h('div', { class: 'gs-werte' },
            h('span', { class: 'gs-balken' }, h('b', { style: { width: `${g.b.sp ? Math.max(3, (g.b.ppg / max) * 100) : 0}%` } })),
            h('span', { class: 'gs-zahl' }, g.b.sp ? `${zahl(g.b.ppg, 2)} P./Sp.` : '–'),
            h('span', { class: 'klein gedaempft gs-bilanz' }, g.b.sp ? `${g.b.sp} Sp. · ${g.b.s}-${g.b.u}-${g.b.n} · ${g.b.tf}:${g.b.tg}` : 'noch kein Spiel'))))),
        unsere?.b.sp ? bedeutung(`Gegen Teams aus unserer Tabellenregion holt ${esc(kurz)} <strong>${zahl(unsere.b.ppg, 2)}</strong> Punkte pro Spiel (insgesamt ${zahl(G.b.ppg, 2)}).`) : null));
    }

    // ---------- Gemeinsame Gegner ----------
    const gg = gemeinsameGegner(M, ich, key);
    if (gg.zeilen.length) {
      const wirK = M.teams[ich]?.kurz || 'Wir';
      const zelle = (liste) => liste.map((t) => [ergChip(t, `${t.heim ? 'H' : 'A'} ${t.tf}:${t.tg}`), ' ']);
      const besser = gg.zeilen.filter((z) => z.bA.ppg > z.bB.ppg).length, schlechter = gg.zeilen.filter((z) => z.bA.ppg < z.bB.ppg).length;
      raster.appendChild(karte({ titel: 'Gemeinsame Gegner', unter: `Wie haben ${wirK} und ${kurz} gegen dieselben Teams gespielt? · sortiert nach Tabellenplatz`, klasse: 's12' },
        h('div', { class: 'tabelle-wrap' }, h('table', null,
          h('thead', null, h('tr', null, h('th', null, 'Gegner'), h('th', null, wirK), h('th', null, kurz), h('th', { class: 'r' }, 'Punkte'))),
          h('tbody', null, gg.zeilen.map((z) => h('tr', null,
            h('td', null, `${z.rang < 99 ? `${z.rang}. ` : ''}${z.kurz}`),
            h('td', null, zelle(z.a)), h('td', null, zelle(z.b)),
            h('td', { class: 'r' }, h('b', { class: z.bA.pkt > z.bB.pkt ? 'plus' : z.bA.pkt < z.bB.pkt ? 'minus' : '' }, `${z.bA.pkt} : ${z.bB.pkt}`))))))),
        bedeutung(`Gegen ${gg.zeilen.length} gemeinsame Gegner: ${esc(wirK)} <strong>${gg.bA.pkt} Punkte</strong> (${gg.bA.tf}:${gg.bA.tg}), ${esc(kurz)} <strong>${gg.bB.pkt} Punkte</strong> (${gg.bB.tf}:${gg.bB.tg}). Gegen ${besser} davon waren wir besser, gegen ${schlechter} schlechter.`),
        fuerTraining(esc(gg.bA.pkt > gg.bB.pkt + 3 ? `Gegen dieselben Gegner haben wir mehr geholt als ${kurz} – mit Selbstvertrauen ins Spiel gehen.` : gg.bB.pkt > gg.bA.pkt + 3 ? `${kurz} hat gegen dieselben Gegner klar mehr geholt – realistisch planen, kompakt stehen und auf Standards und Konter setzen.` : 'Gegen dieselben Gegner ähnlich stark – ein offenes Spiel.'))));
    }

    // ---------- Gegen ähnliche Teams ----------
    const ae = G.aehnlich;
    if (ae.ref) {
      raster.appendChild(karte({ titel: 'Gegen Teams auf Augenhöhe mit uns', unter: `Teams auf Platz ${Math.max(1, ae.ref.rang - 3)}–${Math.min(tab.length, ae.ref.rang + 3)} (rund um unseren Platz ${ae.ref.rang})`, klasse: 's6' },
        ae.spiele.length ? [
          h('div', { class: 'kennzahlen' }, kennzahl('Bilanz', `${ae.bilanz.s}-${ae.bilanz.u}-${ae.bilanz.n}`, `${ae.bilanz.tf}:${ae.bilanz.tg} Tore`), kennzahl('Punkte/Spiel', zahl(ae.bilanz.ppg, 2), `insgesamt ${zahl(G.b.ppg, 2)}`)),
          h('p', { class: 'klein', style: { marginTop: '10px' } }, ae.spiele.map((t) => [ergChip(t, `${t.heim ? 'H' : 'A'} ${t.gegnerKurz} ${t.tf}:${t.tg}`), ' '])),
          bedeutung(ae.bilanz.ppg + 0.4 < G.b.ppg ? `Gegen Teams in unserer Tabellenregion punktet ${esc(kurz)} schwächer als sonst – eine echte Chance.` : ae.bilanz.ppg > G.b.ppg + 0.4 ? `Gegen Teams in unserer Region punktet ${esc(kurz)} sogar besser als sonst – Vorsicht.` : `Gegen Teams in unserer Region punktet ${esc(kurz)} etwa wie sonst auch.`),
        ] : h('p', { class: 'klein' }, 'Noch keine Spiele gegen Teams in unserer Tabellenregion.')));
    }

    // ---------- Alle Spiele ----------
    raster.appendChild(karte({ titel: 'Alle Ergebnisse', unter: `${G.ts.length} bekannte Ligaspiele, neuestes oben · antippen für die Torschützen`, klasse: 's12' },
      h('div', { class: 'tabelle-wrap' }, h('table', null, h('tbody', null, [...G.ts].reverse().map((t) => {
        const tr = h('tr', null, h('td', null, datum(t.datum, { jahr: false })), h('td', null, t.heim ? 'H' : 'A'), h('td', { class: 'knapp' }, t.gegnerName), h('td', { class: 'r' }, t.htf !== null ? h('small', { class: 'gedaempft' }, `(${t.htf}:${t.htg}) `) : null, h('span', { class: `erg-chip ${t.erg}` }, `${t.tf}:${t.tg}`)));
        tooltipAn(tr, () => `${spielTip(t)}<br>${torListe(t) || ''}`);
        return tr;
      }))))));
    return wrap;
  }

  // ---------- Reiter „Matchplan“: Notizen zu den 5 Spielphasen ----------
  raster.appendChild(karte({ titel: 'Unser Matchplan', unter: 'Eigene Notizen zu den 5 Spielphasen – speichern automatisch, erscheinen im Steckbrief und in der Spielplanung', klasse: 's12', aktionen: [hilfe('Die 5 Spielphasen: eigener Ballbesitz, gegnerischer Ballbesitz, Umschalten nach Ballgewinn, Umschalten nach Ballverlust und Standardsituationen. Für jede Phase kurz notieren, was gegen diesen Gegner wichtig ist.')] },
    h('div', { class: 'zweispaltig' }, PHASEN.map((p) => notizFeld(key, p)), notizFeld(key, { k: 'sonstiges', t: 'Schlüsselspieler & Sonstiges', p: 'z. B. Nr. 10 sehr schnell, Torwart schwach bei hohen Bällen, Platz klein/Kunstrasen …' })),
    h('div', { class: 'knopfreihe', style: { marginTop: '6px' } },
      h('a', { class: 'knopf', href: `#/steckbrief/${encodeURIComponent(key)}` }, icon('drucken'), 'Gegner-Steckbrief'),
      istNaechster ? h('a', { class: 'knopf primaer', href: '#/spielplan' }, icon('drucken'), 'Spielplanung drucken (mit Aufstellung)') : null)));
  return wrap;
}
