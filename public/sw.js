// Offline-Modus: Alles, was die App einmal geladen hat, wird zwischengespeichert.
// Seiten: erst Netz, bei Offline aus dem Speicher. Dateien (JS, CSS, Schrift, Bilder):
// sofort aus dem Speicher, im Hintergrund aktualisieren.
// BAUSTAND wird bei jedem `npm run build` automatisch ersetzt (vite.config.ts).
// So ist sw.js nach jeder Änderung anders, und die App zeigt sicher „Neu laden“.
const BAUSTAND = 'entwicklung';
const CACHE = 'abatehate-v7-' + BAUSTAND; // Nummer erhöhen, wenn sich Symbole o. Ä. ändern
const START = ['./', './index.html', './manifest.webmanifest', './abate-logo.svg', './icon.svg', './favicon.svg', './icon-192.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  // Neue Version wartet, bis die App „Neu laden“ sagt (siehe src/ui/webapp.ts).
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(START)));
});

self.addEventListener('message', (e) => {
  if (e.data === 'neu-starten') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))),
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    }),
  );
});
