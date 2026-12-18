// Gemeinsame Filterleiste: Zeitraum, Ausreißer, Wettbewerb.
import { h, segment, schalter, hilfe } from './ui.js';

export function filterleiste(ctx, { zeitraum = true, ausreisser = true, wettbewerb = true, hatCup = true } = {}) {
  const f = ctx.filter;
  const leiste = h('div', { class: 'filterleiste keindruck', role: 'toolbar', 'aria-label': 'Filter' });
  if (zeitraum) leiste.appendChild(segment([
    { wert: 'saison', text: 'Ganze Saison' },
    { wert: 'herbst', text: 'Herbst' },
    { wert: 'fruehjahr', text: 'Frühjahr' },
    { wert: 'letzte5', text: 'Letzte 5' },
  ], f.zeitraum, (w) => ctx.setFilter({ zeitraum: w }), 'Zeitraum'));
  if (wettbewerb && hatCup) leiste.appendChild(segment([
    { wert: 'liga', text: 'Nur Liga' },
    { wert: 'pflicht', text: '+ Cup', titel: 'Liga und Cup' },
    { wert: 'alle', text: '+ Test', titel: 'Liga, Cup und Testspiele' },
  ], f.wettbewerb, (w) => ctx.setFilter({ wettbewerb: w }), 'Wettbewerb'));
  if (ausreisser) {
    const s = schalter('Ausreißer', f.ausreisser, (an) => ctx.setFilter({ ausreisser: an }), 'Spiele mit sehr hohem Ergebnis (z. B. 0:15) ein- oder ausblenden');
    s.appendChild(hilfe(`Ausreißer = Spiel mit ${ctx.M?.einst?.ausreisserAb ?? 8} oder mehr Toren Unterschied (z. B. 0:15). Solche Spiele verzerren Durchschnittswerte. Schalter aus = ohne Ausreißer rechnen.`));
    leiste.appendChild(s);
  }
  return leiste;
}

export function filterText(f) {
  const z = { saison: 'ganze Saison', herbst: 'Herbst', fruehjahr: 'Frühjahr', letzte5: 'letzte 5 Spiele' }[f.zeitraum];
  const w = { liga: 'nur Liga', pflicht: 'Liga + Cup', alle: 'alle Spiele' }[f.wettbewerb];
  return `${z} · ${w}${f.ausreisser ? '' : ' · ohne Ausreißer'}`;
}
