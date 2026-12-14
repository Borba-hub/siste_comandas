/* =====================================================================
 * MARCOS LANCHES — Service Worker
 * Deixa o app abrindo mesmo com Wi-Fi fraco ou sem internet no salão.
 * Estratégia "rede primeiro": sempre tenta a versão mais nova do servidor
 * (Vercel) e, se a rede falhar, usa a cópia guardada no aparelho.
 * Ao publicar mudanças não é preciso mexer aqui.
 * ===================================================================== */
const CACHE = 'comandas-v2';
const SHELL = [
  '/',
  '/css/styles.css',
  '/js/config.js',
  '/js/menu.js',
  '/js/env.js',
  '/js/vendor/supabase.js',
  '/js/cloud.js',
  '/js/app.js',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // impressora, webhook e Supabase passam direto

  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? '/' : req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req.mode === 'navigate' ? '/' : req, { ignoreSearch: true })
          .then(hit => hit || caches.match('/'))
      )
  );
});
