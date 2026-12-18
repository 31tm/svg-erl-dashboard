// Offline-Fähigkeit: immer zuerst das Netz fragen (damit Updates sofort da sind),
// bei fehlender Verbindung die zuletzt gespeicherte Version zeigen.
const CACHE = 'svgerl-2026-12-18-211212';
const GRUNDGERUEST = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/favicon-64.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/vereinslogo.png',
  'js/app.js', 'js/ui.js', 'js/daten.js', 'js/speicher.js', 'js/github.js', 'js/analyse.js', 'js/auswertung.js', 'js/auswertung-ui.js', 'js/ticker.js', 'js/scorer.js', 'js/charts.js', 'js/filter.js',
  'js/seite-uebersicht.js', 'js/seite-team.js', 'js/seite-kader.js', 'js/seite-gegner.js', 'js/seite-liga.js',
  'js/seite-erfassen.js', 'js/seite-einstellungen.js', 'js/steckbrief.js', 'js/aufstellung-ui.js', 'js/spielplanung.js', 'js/berichte.js', 'js/lokal.js', 'js/seite-berichte.js', 'js/tabellenverlauf.js', 'js/excel.js', 'js/training-import.js', 'js/ausfaelle.js', 'js/formation.js', 'js/vorschlaege.js', 'js/start-hilfe.js', 'data/data.json', 'config.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(GRUNDGERUEST)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/__lokal/') || url.pathname.includes('/__testgh')) return; // GitHub-API, ÖFB-Logos, lokaler Server: nicht anfassen
  const schluessel = url.origin + url.pathname; // ohne ?t=… (Cache-Brecher)
  e.respondWith((async () => {
    try {
      const antwort = await fetch(e.request, { cache: 'no-store' });
      if (antwort.ok) { const c = await caches.open(CACHE); c.put(schluessel, antwort.clone()); }
      return antwort;
    } catch (err) {
      const treffer = await caches.match(schluessel) || await caches.match(e.request, { ignoreSearch: true });
      if (treffer) return treffer;
      if (e.request.mode === 'navigate') { const start = await caches.match(new URL('./', location.href).href); if (start) return start; }
      throw err;
    }
  })());
});
