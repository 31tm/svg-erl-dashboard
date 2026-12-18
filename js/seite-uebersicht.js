// Seite 1: Übersicht – Tabellenplatz, Form, nächstes Spiel, Hinweise in Klartext.
import { h, karte, ergebnisPunkt, logo, datum, uhrzeit, wochentag, zahl, vorzeichen, bedeutung, icon, esc, tooltipAn } from './ui.js';
import { teamSpiele, bilanz, tabellenInfo, naechstesSpiel, spieleGegen, hinweise, punkteVerlauf, datenbasis, frueherGegen, sperrStatus } from './analyse.js';
import { ausfallDaten, ausfallKurz } from './ausfaelle.js';
import { punkteChart } from './charts.js';

export default function seite(ctx) {
  const M = ctx.M, ich = M.ich;
  const ti = tabellenInfo(M, ich);
  const ts = teamSpiele(M, ich, { wettbewerb: 'liga' });
  const b = bilanz(ts);
  const wrap = h('div');

  wrap.appendChild(h('div', { class: 'seitenkopf' },
    h('h1', null, 'Übersicht'),
    h('p', { class: 'untertitel' }, `${M.meta.liga || 'Liga'} · Saison ${String(M.meta.saison || '').replace('-', '/')}`)));

  // ---------- Kennzahlen ----------
  const kz = h('div', { class: 'kennzahlen', style: { marginBottom: '16px' } });
  if (ti) {
    kz.appendChild(h('div', { class: 'kennzahl held' }, h('div', { class: 'label' }, 'Tabellenplatz'), h('div', { class: 'wert' }, `${ti.rang}.`, h('small', null, `von ${ti.anzahl}`)),
      h('div', { class: 'zusatz' }, ti.tendenz > 0 ? h('span', { class: 'plus' }, `▲ ${ti.tendenz} seit letzter Runde`) : ti.tendenz < 0 ? h('span', { class: 'minus' }, `▼ ${-ti.tendenz} seit letzter Runde`) : 'unverändert'),
      h('a', { class: 'klein kachel-link', href: '#/liga/verlauf' }, 'Tabellenverlauf ansehen →')));
    kz.appendChild(h('div', { class: 'kennzahl' }, h('div', { class: 'label' }, 'Punkte'), h('div', { class: 'wert' }, ti.pkt),
      h('div', { class: 'zusatz' }, `aus ${ti.sp} Spielen: ${ti.s} Siege · ${ti.u} Remis · ${ti.n} Niederlagen`)));
    kz.appendChild(h('div', { class: 'kennzahl' }, h('div', { class: 'label' }, 'Tore'), h('div', { class: 'wert' }, `${ti.tore}:${ti.gegentore}`), h('div', { class: 'zusatz' }, `Tordifferenz ${vorzeichen(ti.diff)}`)));
    const abst = ti.imAbstieg
      ? h('div', { class: 'kennzahl' }, h('div', { class: 'label' }, 'Rückstand auf Rettung'), h('div', { class: 'wert minus' }, `−${ti.abstandRettung}`, h('small', null, ti.abstandRettung === 1 ? 'Punkt' : 'Punkte')), h('div', { class: 'zusatz' }, `auf Platz ${ti.ersterAbstieg - 1} (${ti.rettungTeam?.name ? M.teams[ti.rettungTeam.team]?.kurz : ''})`))
      : h('div', { class: 'kennzahl' }, h('div', { class: 'label' }, 'Vorsprung auf Abstiegsplatz'), h('div', { class: `wert ${ti.abstandZone <= 3 ? 'minus' : 'plus'}` }, `${ti.abstandZone >= 0 ? '+' : ''}${ti.abstandZone}`, h('small', null, ti.abstandZone === 1 ? 'Punkt' : 'Punkte')), h('div', { class: 'zusatz' }, `vor Platz ${ti.ersterAbstieg} (${M.teams[ti.zoneTeam?.team]?.kurz || ''})`));
    kz.appendChild(abst);
    kz.appendChild(h('div', { class: 'kennzahl' }, h('div', { class: 'label' }, 'Nach oben'), h('div', { class: 'wert' }, ti.abstandOben === null ? '–' : ti.abstandOben, h('small', null, ti.abstandOben === 1 ? 'Punkt' : 'Punkte')),
      h('div', { class: 'zusatz' }, ti.obenTeam ? `bis Platz ${ti.obenTeam.rang} (${M.teams[ti.obenTeam.team]?.kurz}) · Spitze ${ti.abstandSpitze} Pkt.` : 'Tabellenführer')));
  }
  wrap.appendChild(kz);
  if (ti) {
    wrap.appendChild(h('p', { class: 'klein', style: { margin: '-6px 0 16px' } },
      `Abstiegsregel: Die letzten ${ti.abstiegsplaetze} Plätze gelten hier als Abstiegsplätze. `,
      h('span', { class: 'pille gelb' }, 'nicht offiziell bestätigt'),
      ' Der TFV hat die Regel für die neue 1. Landesliga Ost 2026/27 bisher nicht öffentlich veröffentlicht – bitte prüfen und in den ',
      h('a', { href: '#/einstellungen' }, 'Einstellungen'), ' anpassen.'));
  }

  const raster = h('div', { class: 'raster' });
  wrap.appendChild(raster);

  // ---------- Nächstes Spiel (mit Ausfällen) ----------
  const ns = naechstesSpiel(M, ich);
  const A = ausfallDaten(M, M.teams[ich]?.kader || [], sperrStatus(M, ich));
  const ausfallBlock = h('div', { class: 'ausfall-uebersicht' },
    h('div', { class: 'ausfall-uebersicht-kopf' },
      h('b', null, A.aus.length ? (A.fehlen.length ? `Fehlen: ${A.fehlen.length}${A.fraglich.length ? ` · fraglich: ${A.fraglich.length}` : ''}` : `Fraglich: ${A.fraglich.length}`) : 'Ausfälle'),
      h('a', { class: 'klein', href: '#/kader/spieler' }, A.aus.length ? 'Alle Ausfälle →' : 'Ausfall eintragen →')),
    ausfallKurz(A, { leerText: '✓ Niemand als verletzt, krank oder abwesend eingetragen.' }));
  if (ns) {
    const wirHeim = ns.heim === ich;
    const gKey = wirHeim ? ns.gast : ns.heim;
    const gTi = tabellenInfo(M, gKey);
    const hin = spieleGegen(M, ich, gKey).filter((s) => s.beendet);
    const frueher = frueherGegen(M, ich, gKey);
    const cd = h('div', { class: 'countdown', 'aria-live': 'off' });
    const tick = () => {
      if (!cd.isConnected && cd.dataset.gestartet) return clearInterval(timer);
      cd.dataset.gestartet = '1';
      let ziel = ns.datum; if (ns.zeitOffen) ziel += 14 * 3600e3;
      const diff = Math.max(0, ziel - Date.now());
      const t = Math.floor(diff / 86400e3), st = Math.floor((diff % 86400e3) / 3600e3), mi = Math.floor((diff % 3600e3) / 60e3);
      cd.innerHTML = '';
      cd.append(h('div', null, h('b', null, t), h('span', null, t === 1 ? 'Tag' : 'Tage')));
      if (!ns.zeitOffen) cd.append(h('div', null, h('b', null, st), h('span', null, 'Std.')), h('div', null, h('b', null, mi), h('span', null, 'Min.')));
    };
    const timer = setInterval(tick, 30000); tick();
    const heimI = ns.heimInfo, gastI = ns.gastInfo;
    raster.appendChild(karte({ titel: 'Nächstes Spiel', klasse: 's6', aktionen: [h('a', { class: 'knopf klein', href: `#/gegner/${encodeURIComponent(gKey)}` }, icon('gegner'), 'Gegnerprofil')] },
      h('div', { class: 'naechstes' },
        h('div', { class: 'paarung' },
          h('div', { class: 'team' }, logo(heimI.logo, heimI.name), h('span', null, heimI.key === ich ? M.meta.anzeigeName || heimI.kurz : heimI.kurz)),
          h('div', { class: 'vs' }, 'gegen'),
          h('div', { class: 'team' }, logo(gastI.logo, gastI.name), h('span', null, gastI.key === ich ? M.meta.anzeigeName || gastI.kurz : gastI.kurz))),
        h('div', { class: 'metazeile' },
          h('span', null, `${wochentag(ns.datum, true)}, ${datum(ns.datum)}`),
          h('span', null, ns.zeitOffen ? 'Uhrzeit noch offen' : `${uhrzeit(ns.datum)} Uhr`),
          h('span', { class: `pille ${wirHeim ? 'rot' : ''}` }, wirHeim ? 'Heimspiel' : 'Auswärtsspiel')),
        cd,
        h('div', { class: 'metazeile' },
          gTi ? h('span', null, `Gegner: Platz ${gTi.rang}, ${gTi.pkt} Punkte`) : null,
          hin.length ? h('span', null, 'Hinspiel: ', ...hin.map((s) => { const sh = s.heim === ich; const tf = sh ? s.tore[0] : s.tore[1], tg = sh ? s.tore[1] : s.tore[0]; return h('b', { class: `erg-chip ${tf > tg ? 'S' : tf === tg ? 'U' : 'N'}` }, `${tf}:${tg}`); })) : null,
          frueher.length ? h('span', null, `Frühere Duelle: ${frueher.length}`) : null),
        ns.ort ? h('p', { class: 'klein', style: { textAlign: 'center' } }, `Spielort: ${ns.ort}`) : null,
        h('div', { class: 'knopfreihe', style: { justifyContent: 'center' } },
          h('a', { class: 'knopf primaer', href: `#/gegner/${encodeURIComponent(gKey)}` }, 'Auf den Gegner vorbereiten'),
          h('a', { class: 'knopf', href: `#/steckbrief/${encodeURIComponent(gKey)}` }, icon('drucken'), 'Steckbrief'))),
      ausfallBlock));
  } else {
    raster.appendChild(karte({ titel: 'Nächstes Spiel', klasse: 's6' }, h('p', { class: 'leer' }, 'Kein weiteres Spiel im Spielplan.'), ausfallBlock));
  }

  // ---------- Form ----------
  const letzte = ts.slice(-5);
  const p5 = letzte.reduce((s, t) => s + t.pkt, 0);
  const alleTs = teamSpiele(M, ich, { wettbewerb: 'liga' });
  raster.appendChild(karte({ titel: 'Formkurve', unter: 'Letzte 5 Ligaspiele (älteste links)', klasse: 's6' },
    h('div', { class: 'form', style: { gap: '10px', margin: '6px 0 12px' } }, letzte.map((t) => ergebnisPunkt(t))),
    h('div', { class: 'tabelle-wrap' }, h('table', null, h('tbody', null, [...letzte].reverse().map((t) => h('tr', null,
      h('td', null, datum(t.datum, { jahr: false })),
      h('td', null, t.heim ? 'H' : 'A'),
      h('td', { class: 'knapp' }, t.gegnerName),
      h('td', { class: 'r' }, h('span', { class: `erg-chip ${t.erg}` }, `${t.tf}:${t.tg}`))))))),
    bedeutung(`<strong>${p5} von ${letzte.length * 3} möglichen Punkten</strong> in den letzten ${letzte.length} Spielen (Saisonschnitt: ${zahl(b.ppg, 1)} Punkte pro Spiel${letzte.length ? `, zuletzt ${zahl(p5 / letzte.length, 1)}` : ''}).`)));

  // ---------- Hinweise ----------
  const hw = hinweise(M, ich, { wettbewerb: 'liga', zeitraum: 'saison', ausreisser: true }).slice(0, 4);
  raster.appendChild(karte({ titel: 'Was die Zahlen sagen', unter: 'Automatisch aus den aktuellen Daten berechnet', klasse: 's8' },
    hw.length ? h('div', { class: 'hinweise' }, hw.map((x) => h('div', { class: 'hinweis' }, h('div', { class: 'symbol', 'aria-hidden': 'true' }, x.symbol), h('div', { class: 'text' }, x.text), h('div', { class: 'tun', html: `<b>→ Training/Aufstellung:</b> ${esc(x.tun)}` }))))
      : h('p', { class: 'leer' }, 'Noch zu wenige Spiele für belastbare Hinweise.')));

  // ---------- Tabelle rund um uns ----------
  const tab = M.tabellen.gesamt || [];
  const r = ti?.rang || 1;
  const ausschnitt = tab.filter((z) => Math.abs(z.rang - r) <= 3 || z.rang === 1);
  raster.appendChild(karte({ titel: 'Tabelle', unter: 'Ausschnitt rund um uns', klasse: 's4', aktionen: [h('a', { class: 'knopf klein', href: '#/liga' }, 'Ganze Tabelle')] },
    h('div', { class: 'tabelle-wrap' }, h('table', null,
      h('thead', null, h('tr', null, h('th', { class: 'r' }, '#'), h('th', null, 'Team'), h('th', { class: 'r' }, 'Sp'), h('th', { class: 'r' }, 'Tore'), h('th', { class: 'r' }, 'Pkt'))),
      h('tbody', null, ausschnitt.map((z, i) => {
        const tr = h('tr', { class: `${z.team === ich ? 'erl' : ''} ${ti && z.rang >= ti.ersterAbstieg ? 'abstieg' : ''} ${ti && z.rang === ti.ersterAbstieg - 1 ? 'zone-linie' : ''}` },
          h('td', { class: 'r' }, z.rang), h('td', null, M.teams[z.team]?.kurz || z.name), h('td', { class: 'r' }, z.sp), h('td', { class: 'r' }, `${z.tore}:${z.gegentore}`), h('td', { class: 'r' }, h('b', null, z.pkt)));
        if (i > 0 && z.rang - ausschnitt[i - 1].rang > 1) return [h('tr', null, h('td', { colspan: 5, class: 'c klein' }, '⋯')), tr];
        return tr;
      })))),
    bedeutung('Rote Linie = Grenze zu den Abstiegsplätzen.')));

  // ---------- Punkteverlauf ----------
  if (ts.length >= 2 && ti) {
    const pv = punkteVerlauf(ts);
    const tab1 = tab[0], sicher = tab.find((z) => z.rang === ti.ersterAbstieg - 1);
    const refs = [];
    if (tab1 && tab1.team !== ich) refs.push({ name: `Platz 1 (${M.teams[tab1.team]?.kurz})`, proSpiel: tab1.pkt / Math.max(1, tab1.sp) });
    if (sicher && sicher.team !== ich) refs.push({ name: `Platz ${sicher.rang}`, proSpiel: sicher.pkt / Math.max(1, sicher.sp) });
    const tempoNoetig = sicher ? sicher.pkt / Math.max(1, sicher.sp) : null;
    raster.appendChild(karte({ titel: 'Punkteverlauf', unter: 'Gesammelte Punkte nach jedem Ligaspiel', klasse: 's8' },
      punkteChart({ reihen: [{ name: M.meta.anzeigeName || 'Wir', farbe: 'var(--erl)', hervor: true, punkte: pv.map((p) => ({ nr: p.nr, pkt: p.pkt, t: p.t, tip: `<b>Spiel ${p.nr}: ${p.pkt} Punkte</b><br>${p.t.heim ? 'H' : 'A'} ${esc(p.t.gegnerName)} ${p.t.tf}:${p.t.tg}` })) }], referenzen: refs, xMax: ts.length }),
      bedeutung(`Die grauen Linien zeigen, wie schnell Platz 1 und Platz ${sicher?.rang ?? '–'} im Schnitt punkten. ${tempoNoetig ? `Für den Klassenerhalt braucht es aktuell etwa <strong>${zahl(tempoNoetig, 2)} Punkte pro Spiel</strong> – ihr holt ${zahl(b.ppg, 2)}.` : ''}`)));
  }

  // ---------- Datenbasis / Spielberichte ----------
  const db = datenbasis(M, ich);
  const ohne = ts.filter((t) => !t.details);
  raster.appendChild(karte({ titel: 'Spielberichte', unter: 'Für Einsatzminuten, Wechsel, Karten pro Spiel und Jokertore', klasse: 's4' },
    h('div', { class: 'kennzahl', style: { boxShadow: 'none', marginBottom: '10px' } }, h('div', { class: 'label' }, 'Übernommen'), h('div', { class: 'wert' }, db.mitBericht, h('small', null, `von ${ts.length} Ligaspielen`))),
    ohne.length ? h('p', { class: 'klein' }, 'Die ÖFB-Spielberichte sind vor automatischem Auslesen geschützt. Mit einem Klick im eigenen Browser übernimmst du sie trotzdem – Anleitung unter Einstellungen.') : h('p', { class: 'klein' }, 'Alle Spielberichte sind übernommen. 👍'),
    ohne.length ? h('div', { class: 'knopfreihe' }, h('a', { class: 'knopf', href: '#/erfassen' }, icon('bericht'), 'Berichte nachholen'), h('a', { class: 'knopf text', href: '#/einstellungen' }, 'So geht’s')) : null));

  return wrap;
}
