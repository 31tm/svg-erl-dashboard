// Tabellen aus Excel lesen – ohne Zusatzbibliothek, alles bleibt im Browser:
// · .xlsx: ist ein ZIP-Archiv mit XML-Dateien; entpackt wird mit dem eingebauten DecompressionStream
// · .csv / .txt: Trennzeichen (Semikolon, Komma, Tabulator) wird erkannt
// · aus Excel kopierte Zellen: kommen als Text mit Tabulatoren
// Ergebnis immer: { blaetter: [{ name, zeilen: [[zelle, …], …] }] } – zelle ist Text, Zahl oder null.

export async function leseDatei(datei) {
  const buf = new Uint8Array(await datei.arrayBuffer());
  if (buf[0] === 0x50 && buf[1] === 0x4b) return leseXlsx(buf); // „PK“ = ZIP = .xlsx
  if (buf[0] === 0xd0 && buf[1] === 0xcf) {
    throw new Error('Das ist eine alte Excel-Datei (.xls). Bitte in Excel „Datei → Speichern unter → Excel-Arbeitsmappe (.xlsx)“ wählen – oder die Zellen kopieren und unten einfügen.');
  }
  return { blaetter: [{ name: datei.name, zeilen: leseText(dekodiere(buf)) }] };
}

export function leseEingefuegt(text) {
  return { blaetter: [{ name: 'Eingefügt', zeilen: leseText(text) }] };
}

function dekodiere(buf) {
  let t = new TextDecoder('utf-8').decode(buf);
  if (t.includes('�')) t = new TextDecoder('windows-1252').decode(buf); // ältere Excel-CSV
  return t.replace(/^﻿/, '');
}

/** CSV/TSV in Zeilen und Zellen zerlegen (Anführungszeichen werden beachtet). */
export function leseText(text) {
  const t = String(text || '').replace(/\r\n?/g, '\n');
  const probe = t.split('\n').slice(0, 30).join('\n');
  const [trenner, anzahl] = ['\t', ';', ','].map((c) => [c, probe.split(c).length - 1]).sort((a, b) => b[1] - a[1])[0];
  const tr = anzahl > 0 ? trenner : '\t';
  const out = [];
  let zeile = [], feld = '', inQ = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inQ) {
      if (c === '"') { if (t[i + 1] === '"') { feld += '"'; i++; } else inQ = false; } else feld += c;
      continue;
    }
    if (c === '"' && feld.trim() === '') { inQ = true; feld = ''; continue; }
    if (c === tr) { zeile.push(feld); feld = ''; continue; }
    if (c === '\n') { zeile.push(feld); out.push(zeile); zeile = []; feld = ''; continue; }
    feld += c;
  }
  if (feld !== '' || zeile.length) { zeile.push(feld); out.push(zeile); }
  return out.map((z) => z.map((s) => { const v = s.trim(); return v === '' ? null : v; }));
}

// ---------------------------------------------------------------- ZIP (nur lesen)
async function entpacke(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let ende = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { ende = i; break; }
  }
  if (ende < 0) throw new Error('Die Datei lässt sich nicht öffnen – ist es wirklich eine Excel-Datei (.xlsx)?');
  const anzahl = dv.getUint16(ende + 10, true);
  let p = dv.getUint32(ende + 16, true);
  const dateien = new Map();
  for (let n = 0; n < anzahl && dv.getUint32(p, true) === 0x02014b50; n++) {
    const nameL = dv.getUint16(p + 28, true), extraL = dv.getUint16(p + 30, true), kommL = dv.getUint16(p + 32, true);
    dateien.set(new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameL)), {
      methode: dv.getUint16(p + 10, true), groesse: dv.getUint32(p + 20, true), lokal: dv.getUint32(p + 42, true),
    });
    p += 46 + nameL + extraL + kommL;
  }
  return async (name) => {
    const e = dateien.get(name);
    if (!e) return null;
    const start = e.lokal + 30 + dv.getUint16(e.lokal + 26, true) + dv.getUint16(e.lokal + 28, true);
    const daten = buf.subarray(start, start + e.groesse);
    if (e.methode === 0) return new TextDecoder().decode(daten);
    if (e.methode !== 8) throw new Error('Die Excel-Datei ist ungewöhnlich gepackt. Bitte die Zellen kopieren und einfügen.');
    if (typeof DecompressionStream === 'undefined') throw new Error('Dieser Browser kann Excel-Dateien nicht öffnen. Bitte die Zellen in Excel kopieren und unten einfügen.');
    const strom = new Blob([daten]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(strom).text();
  };
}

const spaltenNr = (ref) => {
  const m = /^([A-Z]+)/.exec(ref || '');
  if (!m) return null;
  let n = 0;
  for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};
const alleNS = (el, name) => [...el.getElementsByTagNameNS('*', name)];

async function leseXlsx(buf) {
  const lies = await entpacke(buf);
  const xml = async (name) => {
    const t = await lies(name);
    return t ? new DOMParser().parseFromString(t, 'application/xml') : null;
  };
  const wb = await xml('xl/workbook.xml');
  if (!wb) throw new Error('In der Datei wurde keine Excel-Arbeitsmappe gefunden.');
  const rels = await xml('xl/_rels/workbook.xml.rels');
  const ziel = new Map(rels ? alleNS(rels, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]) : []);
  const sst = await xml('xl/sharedStrings.xml');
  // Texte (bei formatiertem Text stehen mehrere <t> in einem <si>; Lautschrift <rPh> auslassen)
  const texte = sst ? alleNS(sst, 'si').map((si) => alleNS(si, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('')) : [];

  const blaetter = [];
  for (const s of alleNS(wb, 'sheet')) {
    if (s.getAttribute('state') === 'hidden' || s.getAttribute('state') === 'veryHidden') continue;
    const rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id');
    let pfad = ziel.get(rid) || '';
    pfad = pfad.startsWith('/') ? pfad.slice(1) : `xl/${pfad.replace(/^\.\//, '')}`;
    const doc = await xml(pfad);
    if (!doc) continue;
    const zeilen = [];
    for (const row of alleNS(doc, 'row')) {
      const r = (parseInt(row.getAttribute('r'), 10) || zeilen.length + 1) - 1;
      const zeile = [];
      let spalte = 0;
      for (const c of alleNS(row, 'c')) {
        const nr = spaltenNr(c.getAttribute('r'));
        if (nr !== null) spalte = nr;
        const typ = c.getAttribute('t');
        const v = alleNS(c, 'v')[0]?.textContent;
        let wert = null;
        if (typ === 's') wert = texte[+v] ?? null;
        else if (typ === 'inlineStr') wert = alleNS(c, 't').map((t) => t.textContent).join('');
        else if (typ === 'str') wert = v ?? null;
        else if (typ === 'b') wert = v === '1' ? 'WAHR' : 'FALSCH';
        else if (typ === 'e') wert = null; // Fehlerwerte wie #NV
        else if (v !== undefined && v !== '') wert = Number(v);
        if (typeof wert === 'string') wert = wert.trim() || null;
        if (wert !== null && !(typeof wert === 'number' && Number.isNaN(wert))) zeile[spalte] = wert;
        spalte++;
      }
      zeilen[r] = Array.from(zeile, (x) => x ?? null);
    }
    blaetter.push({ name: s.getAttribute('name') || `Blatt ${blaetter.length + 1}`, zeilen: Array.from(zeilen, (z) => z || []) });
  }
  if (!blaetter.length) throw new Error('Die Excel-Datei enthält keine lesbaren Tabellenblätter.');
  return { blaetter };
}

// ---------------------------------------------------------------- Herunterladen (CSV, öffnet sich in Excel)
const csvFeld = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Zeilen als CSV (Semikolon, UTF-8 mit BOM – so öffnet Excel in Österreich Umlaute und Spalten richtig). */
export function csvHerunterladen(dateiname, zeilen) {
  const text = `﻿${zeilen.map((z) => z.map(csvFeld).join(';')).join('\r\n')}\r\n`;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = dateiname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
