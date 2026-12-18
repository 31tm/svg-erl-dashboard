// Hilfe statt endlosem Ladekreis: per Doppelklick geöffnet (file://) oder nach 15 s noch keine Daten.
// Eigene Datei (statt Skript direkt in index.html), damit die Sicherheitsregel (CSP) eingebettete Skripte verbieten kann.
(function () {
  function hilfe(titel, html) {
    var el = document.getElementById('laden');
    if (!el) return; // Dashboard läuft schon
    el.className = 'karte';
    el.innerHTML = '<h2>' + titel + '</h2>' + html;
    var knopf = el.querySelector('[data-neu-laden]');
    if (knopf) knopf.addEventListener('click', function () { location.reload(); });
  }
  if (location.protocol === 'file:') {
    hilfe('So startet das Dashboard nicht',
      '<p>Die Datei wurde direkt von der Festplatte geöffnet (Doppelklick auf index.html). Das blockiert der Browser aus Sicherheitsgründen, deshalb bleibt „Daten werden geladen“ stehen.</p>' +
      '<p><b>Am PC:</b> im Ordner <code>svg-erl-dashboard</code> die Datei <b>„Dashboard starten.cmd“</b> doppelklicken. Das Dashboard öffnet sich dann unter <code>http://localhost:8765</code>.</p>' +
      '<p><b>Am Handy:</b> die Adresse von GitHub Pages verwenden (Anleitung, Schritt 2 und 4).</p>');
    return;
  }
  setTimeout(function () {
    hilfe('Das Dashboard startet nicht',
      '<p>Nach 15 Sekunden sind die Daten immer noch nicht da.</p>' +
      '<ul><li>Seite neu laden (am PC Strg + F5, am Handy nach unten ziehen).</li>' +
      '<li>Am PC: Ist das schwarze Fenster von „Dashboard starten.cmd“ noch offen?</li>' +
      '<li>Hilft das nicht: im Browser die Website-Daten dieser Seite löschen und neu laden.</li></ul>' +
      '<p><button class="knopf primaer" type="button" data-neu-laden>Neu laden</button></p>');
  }, 15000);
})();
