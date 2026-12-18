// Spielberichte sammeln: welche Berichte gibt es, welche fehlen, in welcher Reihenfolge lohnt sich das Sammeln?
import { lies } from './speicher.js';

export const oefbUrl = (url) => (String(url || '').startsWith('http') ? url : `https://vereine.oefb.at${url}`);

/**
 * Alle beendeten Spiele mit Spielbericht-Adresse, in sinnvoller Sammel-Reihenfolge:
 * 1. eigene Spiele (Liga + Cup), 2. Spiele des nächsten Gegners, 3. der weiteren Gegner in Spielplan-Reihenfolge,
 * 4. alle übrigen Ligaspiele. Innerhalb jeder Gruppe das neueste Spiel zuerst.
 * Ergebnis: [{ s, gruppe: 'erl'|'naechster'|'gegner'|'rest', gegner, da, ticker, geprueft }]
 * ticker: Zahl der Liveticker-Einträge · geprueft: Bericht wurde mit einer Version übernommen, die den Ticker mitliest
 */
export function berichtListe(M) {
  if (!M) return [];
  const ich = M.ich;
  const gespielt = M.spiele.filter((s) => s.beendet && !s.abgesagt && s.id && s.url && (s.heim === ich || s.gast === ich || s.art === 'Liga'));
  const neuZuerst = (a, b) => (b.datum || 0) - (a.datum || 0);
  const kommende = [...new Set(M.spiele
    .filter((s) => !s.beendet && !s.abgesagt && (s.heim === ich || s.gast === ich))
    .sort((a, b) => (a.datum || 0) - (b.datum || 0))
    .map((s) => (s.heim === ich ? s.gast : s.heim)))];
  const out = [];
  const drin = new Set();
  const dazu = (liste, gruppe, gegner = null) => {
    for (const s of [...liste].sort(neuZuerst)) {
      if (drin.has(s.id)) continue;
      drin.add(s.id);
      const b = lies(`bericht|${s.id}`);
      out.push({ s, gruppe, gegner, da: !!b, ticker: b?.ticker?.length || 0, geprueft: !!b?.tickerGeprueft });
    }
  };
  dazu(gespielt.filter((s) => s.heim === ich || s.gast === ich), 'erl');
  kommende.forEach((g, i) => dazu(gespielt.filter((s) => s.heim === g || s.gast === g), i === 0 ? 'naechster' : 'gegner', g));
  dazu(gespielt, 'rest');
  return out;
}

export function spielText(M, s) {
  const kurz = (k, name) => M.teams[k]?.kurz || name || k;
  return `${kurz(s.heim, s.heimName)} – ${kurz(s.gast, s.gastName)}`;
}

/**
 * Nächster fehlender Bericht (optional ohne die Spiel-Id, die gerade gespeichert wird).
 * Sind alle da: das nächste eigene Spiel (bzw. des nächsten Gegners), dessen Bericht noch ohne Liveticker-Prüfung übernommen wurde.
 */
export function naechsterFehlender(M, ohneId = null) {
  const liste = berichtListe(M);
  return liste.find((x) => !x.da && x.s.id !== ohneId) || tickerOffen(liste, ohneId)[0] || null;
}
/** Eigene Spiele und Spiele des nächsten Gegners, deren Bericht vor dem Liveticker-Update übernommen wurde. */
export function tickerOffen(liste, ohneId = null) {
  return liste.filter((x) => x.da && !x.geprueft && x.s.id !== ohneId && (x.gruppe === 'erl' || x.gruppe === 'naechster'));
}
