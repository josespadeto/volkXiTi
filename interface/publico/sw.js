/* volkXiTi — service worker mínimo da PWA.
   Guarda só a casca estática (tela de pareamento, manifesto, ícone).
   NUNCA guarda API, vídeo, legenda ou projeto: isso é sempre rede local. */
const CASCA = 'volkxiti-casca-v1';
const ARQUIVOS = ['/parear', '/manifest.webmanifest', '/icone.svg', '/icone-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CASCA).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((nomes) => Promise.all(nomes.filter((n) => n !== CASCA).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return; // rede, sem cache
  if (e.request.mode === 'navigate') {
    // tela sempre fresca do PC; sem rede, mostra o pareamento guardado
    e.respondWith(fetch(e.request).catch(() => caches.match('/parear')));
    return;
  }
  if (ARQUIVOS.includes(url.pathname)) {
    e.respondWith(caches.match(url.pathname).then((guardado) => guardado || fetch(e.request)));
  }
});
