// Salva l'app sul dispositivo alla prima apertura, così funziona offline.
// Se modifichi i file, aumenta il numero di versione.
const V = 'scacchi-v3';
const FILES = ['./', './index.html', './app.js', './explain.js', './engine.js', './chess.js', './stockfish-19-lite-single.js', './stockfish-19-lite-single.wasm', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('scacchi-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
