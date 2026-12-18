// Seite 6: Spiel erfassen – am Handy in unter 5 Minuten. Alles speichert sofort und hängt fest am Spiel (Spiel-Nummer).
import { h, karte, esc, datum, wochentag, leer, icon, toast, hilfe, anfuegen } from './ui.js';
import { tickerTor, ART_TEXT } from './ticker.js';
import { teamSpiele, torSchluessel, ENTSTEHUNG, spielZusatz } from './analyse.js';
import { norm } from './daten.js';
import { lies, schreib } from './speicher.js';
import { vorlageSpeichern, OHNE } from './scorer.js';
import { aufstellungLesen } from './formation.js';
import { berichtUebernehmen } from './app.js';

function stepper(label, wert, aendern) {
  const out = h('output', null, wert);
  const setze = (v) => { const n = Math.max(0, Math.min(99, v)); out.textContent = n; aendern(n); };
  return h('div', { class: 'feld' }, h('span', { class: 'lbl' }, label),
    h('div', { class: 'stepper' },
      h('button', { type: 'button', 'aria-label': `${label} minus eins`, onclick: () => setze(+out.textContent - 1) }, '−'),
      out,
      h('button', { type: 'button', 'aria-label': `${label} plus eins`, onclick: () => setze(+out.textContent + 1) }, '+')));
}

export function einfuegenBox() {
  const ta = h('textarea', { rows: 3, placeholder: 'Hier einfügen (lange drücken → Einfügen)' });
  return h('details', { class: 'erklaerung' }, h('summary', null, 'Bericht über die Zwischenablage einfügen'),
    h('p', { class: 'klein' }, 'Falls das Dashboard beim Antippen des Lesezeichens nicht offen war, hat das Lesezeichen den Bericht in die Zwischenablage kopiert. Hier einfügen und übernehmen:'),
    ta,
    h('div', { class: 'knopfreihe', style: { marginTop: '8px' } }, h('button', { type: 'button', class: 'knopf primaer', onclick: async () => {
      let roh;
      try { roh = JSON.parse(ta.value.trim()); } catch { toast('Das ist kein kopierter Spielbericht.'); return; }
      await berichtUebernehmen(roh?.typ === 'svg-erl-spielbericht' ? roh.daten : roh, null);
      ta.value = '';
    } }, 'Übernehmen')));
}

export default function seite(ctx, [param]) {
  const M = ctx.M, ich = M.ich;
  const alle = teamSpiele(M, ich, { wettbewerb: 'alle' });
  const wrap = h('div');
  wrap.appendChild(h('div', { class: 'seitenkopf' }, h('h1', null, 'Spiel erfassen'), h('p', { class: 'untertitel' }, 'Torentstehung, Standards und Eindrücke – speichert bei jedem Antippen')));
  if (!alle.length) { wrap.appendChild(leer('Noch kein beendetes Spiel', 'Sobald das erste Ergebnis beim ÖFB steht, kannst du es hier erfassen.')); return wrap; }

  const gewaehlt = alle.find((t) => t.id === param) || alle[alle.length - 1];
  const auswahl = h('select', { 'aria-label': 'Spiel wählen', style: { fontWeight: 600 }, onchange: (e) => ctx.navigiere(`erfassen/${encodeURIComponent(e.target.value)}`) },
    [...alle].reverse().map((t) => {
      const fertig = istErfasst(t);
      return h('option', { value: t.id, selected: t.id === gewaehlt.id }, `${datum(t.datum, { jahr: false })} ${t.heim ? 'H' : 'A'} ${t.gegnerKurz} ${t.tf}:${t.tg}${t.details ? ' · Bericht ✓' : ''}${fertig ? ' · erfasst ✓' : ''}`);
    }));
  wrap.appendChild(h('div', { class: 'filterleiste', style: { position: 'static' } }, h('label', { class: 'klein', style: { fontWeight: 600 } }, 'Spiel: '), auswahl));

  const t = gewaehlt;
  const raster = h('div', { class: 'raster', style: { marginTop: '16px' } });
  wrap.appendChild(raster);
  const zus = spielZusatz(t.id) || {};
  const speichereZusatz = (aenderung) => { Object.assign(zus, aenderung); schreib(`spiel|${t.id}`, { ...zus, gegner: t.gegnerName, datum: t.datum }); };

  // ---------- Kopf + Spielbericht ----------
  const kopf = karte({ klasse: 's12' },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' } },
      h('span', { class: `erg-chip ${t.erg}`, style: { fontSize: '1.4rem', padding: '6px 14px' } }, `${t.tf}:${t.tg}`),
      h('div', { style: { flex: 1, minWidth: '180px' } },
        h('h2', { style: { margin: 0 } }, `${t.heim ? 'Heim' : 'Auswärts'} gegen ${t.gegnerName}`),
        h('p', { class: 'klein', style: { margin: 0 } }, `${wochentag(t.datum, true)}, ${datum(t.datum)}${t.htf !== null ? ` · Halbzeit ${t.htf}:${t.htg}` : ''} · ${t.art}`))),
    h('div', { class: 'trenner' }),
    t.details
      ? h('p', { class: 'infobox' }, h('b', null, '✓ Spielbericht übernommen'), ` – Aufstellung, Wechsel und Karten sind drin (${t.details.anzahl?.start || 0} Startspieler, ${t.details.ereignisse.filter((e) => e.typ === 'WECHSEL').length} Wechsel).`,
        t.spiel.url ? [' ', h('button', { type: 'button', class: 'knopf text', onclick: () => ctx.berichtOeffnen(t.spiel.url) }, 'Neu laden')] : null)
      : h('div', null,
        h('p', { class: 'klein', style: { marginTop: 0 } }, h('b', null, 'Schritt 1 (optional, 20 Sekunden): '), 'ÖFB-Spielbericht öffnen und dort das Lesezeichen „→ SVG Erl Dashboard“ antippen. Dann kennt das Dashboard Aufstellung, Wechsel, Minuten und Karten. ', hilfe('Der ÖFB schützt die Spielberichte vor automatischem Auslesen. Deshalb holt sie das Dashboard nicht selbst, sondern du öffnest den Bericht ganz normal in deinem Browser und das Lesezeichen schickt die sichtbaren Daten hierher. Einrichtung einmalig unter Einstellungen.')),
        h('div', { class: 'knopfreihe' },
          t.spiel.url ? h('button', { type: 'button', class: 'knopf primaer', onclick: () => ctx.berichtOeffnen(t.spiel.url) }, icon('bericht'), 'Spielbericht öffnen') : h('span', { class: 'klein' }, 'Kein Link zum Spielbericht vorhanden.'),
          h('a', { class: 'knopf text', href: '#/einstellungen' }, 'Lesezeichen einrichten')),
        einfuegenBox()));
  raster.appendChild(kopf);

  // ---------- Wer war dabei? ----------
  raster.appendChild(dabeiKarte(ctx, t));

  // ---------- Tore ----------
  const tore = t.spiel.ereignisse;
  const torKarte = karte({ titel: `Tore (${tore.length})`, unter: 'Wie ist jedes Tor entstanden? Einmal antippen genügt.', klasse: 's8' });
  if (!tore.length) torKarte.append(h('p', { class: 'klein' }, t.tf + t.tg ? 'Zu diesem Spiel sind keine Torschützen im Spielplan eingetragen.' : '0:0 – keine Tore zu erfassen.'));
  const kader = (M.teams[ich]?.kader || []).filter((p) => p.einsaetze > 0).sort((a, b) => b.einsaetze - a.einsaetze);
  const imSpiel = t.details?.aufstellung?.[t.seite] ? [...t.details.aufstellung[t.seite].start, ...t.details.aufstellung[t.seite].ersatz].map((p) => p.name) : [];
  const vorlagenListe = [...new Set([...imSpiel, ...kader.map((p) => p.name)])];
  const tk = h('div', { class: 'zweispaltig' });
  tore.forEach((e) => {
    const fuer = e.team === t.seite;
    const sk = torSchluessel(t.id, e, tore);
    const wert = lies(sk, null) || {};
    let ent = wert.entstehung || (e.elfmeter ? 'elfmeter' : null);
    let tv = null;
    try { tv = t.details?.ticker?.length ? tickerTor(t, e) : null; } catch { tv = null; }
    const chips = h('div', { class: 'chips' });
    const zeichne = () => {
      chips.innerHTML = '';
      ENTSTEHUNG.forEach((x) => chips.appendChild(h('button', { type: 'button', class: `chip ${!ent && tv?.vorschlag === x.k ? 'vorschlag' : ''}`, title: !ent && tv?.vorschlag === x.k ? 'Vorschlag laut Liveticker – antippen zum Bestätigen' : null, 'aria-pressed': String(ent === x.k), onclick: () => {
        ent = ent === x.k ? null : x.k; zeichne();
        schreib(sk, { ...(lies(sk, null) || {}), entstehung: ent, spieler: e.spieler, min: e.min, fuer });
      } }, x.t)));
    };
    zeichne();
    const karteTor = h('div', { class: 'torkarte', style: { borderLeft: `4px solid ${fuer ? 'var(--tore)' : 'var(--gegentore)'}` } },
      h('div', { class: 'kopfzeile' }, h('span', { class: 'min' }, `${e.min || '?'}'`), h('span', null, fuer ? '⚽ Tor' : 'Gegentor'), h('span', { style: { fontWeight: 400 } }, e.spieler || 'unbekannt'),
        e.elfmeter ? h('span', { class: 'pille' }, 'Elfmeter') : null, e.eigentor ? h('span', { class: 'pille' }, 'Eigentor') : null, e.unsicher ? h('span', { class: 'pille gelb', title: 'Torschütze/Team aus dem Spielplan nicht eindeutig' }, 'unsicher') : null),
      chips,
      tv?.text ? h('p', { class: 'ticker-zitat' }, h('b', null, 'Liveticker: '), `„${tv.text.length > 220 ? `${tv.text.slice(0, 217)}…` : tv.text}“`,
        tv.vorschlag || tv.art ? h('span', { class: 'gedaempft' }, ` → ${[tv.vorschlag ? (ENTSTEHUNG.find((x) => x.k === tv.vorschlag)?.t || tv.vorschlag) : null, tv.art ? ART_TEXT[tv.art] : null].filter(Boolean).join(', ')}${!ent && tv.vorschlag ? ' (gestrichelt markiert – antippen zum Bestätigen)' : ''}`) : null) : null);
    if (fuer && !e.eigentor) {
      const sel = h('select', { 'aria-label': 'Vorlage von', onchange: () => vorlageSpeichern(t.id, e, tore, sel.value, fuer) },
        h('option', { value: '' }, '– Vorlage: noch offen –'),
        h('option', { value: OHNE, selected: !wert.vorlage && (wert.keineVorlage || e.elfmeter) }, e.elfmeter ? 'Ohne Vorlage (Elfmeter)' : 'Ohne Vorlage (Einzelaktion, direkter Standard …)'),
        vorlagenListe.filter((n) => norm(n) !== norm(e.spieler)).map((n) => h('option', { value: n, selected: wert.vorlage === n }, `Vorlage: ${n}`)));
      karteTor.appendChild(sel);
    }
    tk.appendChild(karteTor);
  });
  torKarte.append(tk);
  raster.appendChild(torKarte);

  // ---------- Standards ----------
  raster.appendChild(karte({ titel: 'Standards', unter: 'Grob mitzählen reicht', klasse: 's4' },
    h('div', { class: 'zweispaltig', style: { gridTemplateColumns: '1fr 1fr' } },
      stepper('Ecken für uns', zus.eckenFuer || 0, (n) => speichereZusatz({ eckenFuer: n })),
      stepper('Ecken gegen uns', zus.eckenGegen || 0, (n) => speichereZusatz({ eckenGegen: n })),
      stepper('Freistöße für uns', zus.freistoesseFuer || 0, (n) => speichereZusatz({ freistoesseFuer: n })),
      stepper('Freistöße gegen uns', zus.freistoesseGegen || 0, (n) => speichereZusatz({ freistoesseGegen: n }))),
    h('p', { class: 'klein' }, 'Freistöße = gefährliche Freistöße in Tornähe (Flanke oder Schuss).')));

  // ---------- Eindrücke ----------
  const textFeld = (feld, label, placeholder) => {
    const ta = h('textarea', { rows: 3, placeholder });
    ta.value = zus[feld] || '';
    let timer;
    const st = h('small', { class: 'gedaempft' }, ta.value ? 'gespeichert' : '');
    ta.addEventListener('input', () => { st.textContent = '…'; clearTimeout(timer); timer = setTimeout(() => { speichereZusatz({ [feld]: ta.value.trim() || null }); st.textContent = 'gespeichert ✓'; }, 600); });
    return h('div', { class: 'feld' }, h('label', null, label, ' ', st), ta);
  };
  raster.appendChild(karte({ titel: 'Eindrücke', unter: 'Kurz und ehrlich – nur für dich', klasse: 's12' },
    h('div', { class: 'zweispaltig' },
      textFeld('gut', '👍 Was war gut?', 'z. B. Pressing in der 1. Halbzeit, Ecken-Variante hat funktioniert'),
      textFeld('schlecht', '👎 Was war schlecht?', 'z. B. Abstände nach Ballverlust, zu viele lange Bälle'),
      textFeld('training', '→ Fürs nächste Training', 'z. B. Umschalten nach Ballverlust üben'),
      textFeld('sonstiges', 'Sonstiges', 'Platz, Wetter, Schiedsrichter, Stimmung …'))));

  // ---------- Fortschritt / Nachholen ----------
  const offen = [...alle].reverse().filter((x) => !x.details && x.spiel.url).slice(0, 12);
  if (offen.length) {
    raster.appendChild(karte({ titel: 'Spielberichte nachholen', unter: `${alle.filter((x) => x.details).length} von ${alle.length} Spielen haben einen Bericht`, klasse: 's12' },
      h('p', { class: 'klein' }, 'Für Einsatzminuten, Wechsel-Auswertung und Jokertore. Je Spiel: „Öffnen“ → auf der ÖFB-Seite Lesezeichen antippen → zurück. Auch Spiele der Gegner gehen (Gegneranalyse).'),
      h('div', { class: 'tabelle-wrap' }, h('table', null, h('tbody', null, offen.map((x) => h('tr', null,
        h('td', null, datum(x.datum, { jahr: false })), h('td', null, `${x.heim ? 'H' : 'A'} ${x.gegnerKurz}`), h('td', { class: 'r' }, h('span', { class: `erg-chip ${x.erg}` }, `${x.tf}:${x.tg}`)),
        h('td', { class: 'r' }, h('button', { type: 'button', class: 'knopf klein', onclick: () => ctx.berichtOeffnen(x.spiel.url) }, icon('bericht'), 'Öffnen')))))))));
  }
  return wrap;
}

// ---------------------------------------------------------------- Wer war dabei? (Startelf / Bank)
function dabeiKarte(ctx, t) {
  const M = ctx.M;
  const kader = [...(M.teams[M.ich]?.kader || [])].sort((a, b) => (+a.nr || 99) - (+b.nr || 99));
  const k = karte({ titel: 'Wer war dabei?', unter: 'Für Anwesenheit und Startelf-Auswertung · speichert bei jedem Antippen', klasse: 's12' });
  const a = t.details?.aufstellung?.[t.seite];
  if (a?.start?.length) {
    k.append(h('p', { class: 'infobox' }, h('b', null, '✓ Aus dem Spielbericht: '), `${a.start.length} in der Startelf, ${a.ersatz.length} auf der Bank – hier ist nichts zu tun.`),
      h('p', { class: 'klein' }, h('b', null, 'Startelf: '), a.start.map((p) => p.name).join(', ')));
    return k;
  }
  const schluessel = `dabei|${t.id}`;
  const d = lies(schluessel, null) || { start: [], bank: [] };
  const namen = new Map(kader.map((p) => [norm(p.name), p.name]));
  [...(d.start || []), ...(d.bank || [])].forEach((n) => { if (!namen.has(norm(n))) namen.set(norm(n), n); });
  const start = new Set((d.start || []).map(norm)), bank = new Set((d.bank || []).map(norm));
  const speichern = () => schreib(schluessel, start.size || bank.size ? { start: [...start].map((x) => namen.get(x)), bank: [...bank].map((x) => namen.get(x)), gegner: t.gegnerName, datum: t.datum } : null);
  const aktive = kader.filter((p) => (p.einsaetze || 0) > 0 || start.has(norm(p.name)) || bank.has(norm(p.name)) || lies(`pos|${norm(p.name)}`, null));
  const zeigeAlle = aktive.length < 14;
  const oben = zeigeAlle ? kader : aktive;
  const weitere = zeigeAlle ? [] : kader.filter((p) => !aktive.includes(p));
  const zaehler = h('p', { class: 'klein', style: { marginTop: '10px', fontWeight: 600 } });
  const box1 = h('div', { class: 'chips' }), box2 = h('div', { class: 'chips', style: { marginTop: '8px' } });
  const zeichne = () => {
    for (const [box, liste] of [[box1, oben], [box2, weitere]]) {
      box.innerHTML = '';
      for (const p of liste) {
        const key = norm(p.name);
        const st = start.has(key) ? 'start' : bank.has(key) ? 'bank' : '';
        box.appendChild(h('button', { type: 'button', class: `chip dabei ${st}`, 'aria-label': `${p.name}: ${st === 'start' ? 'Startelf' : st === 'bank' ? 'Bank' : 'nicht dabei'}`, onclick: () => {
          if (start.has(key)) { start.delete(key); bank.add(key); } else if (bank.has(key)) bank.delete(key); else start.add(key);
          speichern(); zeichne();
        } }, st ? h('b', { class: 'tag' }, st === 'start' ? 'S' : 'B') : null, p.nr ? h('small', { class: 'nr' }, p.nr) : null, p.name));
      }
    }
    zaehler.textContent = `Startelf: ${start.size}${start.size === 11 ? ' ✓' : start.size ? ' (sollten 11 sein)' : ''} · Bank: ${bank.size}`;
  };
  zeichne();
  const ausPlan = () => {
    const f = aufstellungLesen(lies('formation|aktuell', null));
    if (!f || !(f.slots || []).filter(Boolean).length) { toast('Keine geplante Aufstellung vorhanden (Kader & Spieler → Aufstellung).', 4000); return; }
    start.clear(); bank.clear();
    f.slots.filter(Boolean).forEach((n) => { namen.set(norm(n), namen.get(norm(n)) || n); start.add(norm(n)); });
    (f.bank || []).forEach((n) => { namen.set(norm(n), namen.get(norm(n)) || n); if (!start.has(norm(n))) bank.add(norm(n)); });
    speichern(); zeichne(); toast('Aus der geplanten Aufstellung übernommen – Abweichungen einfach antippen.', 3500);
  };
  anfuegen(k,
    h('p', { class: 'klein', style: { marginTop: 0 } }, 'Antippen: 1× = Startelf ', h('b', { class: 'tag-bsp' }, 'S'), ', 2× = Bank oder eingewechselt ', h('b', { class: 'tag-bsp bank' }, 'B'), ', 3× = nicht dabei. Liegt der Spielbericht vor, übernimmt das Dashboard alles selbst.'),
    h('div', { class: 'knopfreihe', style: { margin: '8px 0 12px' } },
      h('button', { type: 'button', class: 'knopf', onclick: ausPlan }, icon('kader'), 'Aus geplanter Aufstellung übernehmen'),
      h('button', { type: 'button', class: 'knopf text', onclick: () => { start.clear(); bank.clear(); speichern(); zeichne(); } }, 'Alle zurücksetzen')),
    box1,
    weitere.length ? h('details', { class: 'erklaerung' }, h('summary', null, `Weitere ${weitere.length} Spieler aus dem ÖFB-Kader`), box2) : null,
    zaehler);
  return k;
}

function istErfasst(t) {
  const z = spielZusatz(t.id);
  if (z && (z.gut || z.schlecht || z.eckenFuer || z.eckenGegen)) return true;
  return t.spiel.ereignisse.length > 0 && t.spiel.ereignisse.every((e) => lies(torSchluessel(t.id, e, t.spiel.ereignisse), null)?.entstehung || e.elfmeter);
}
