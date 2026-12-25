/* Service Worker — Controle da Horta
   Como o app é um único arquivo HTML (sem backend), o cache aqui é bem
   simples: guarda o próprio app para abrir mesmo sem internet. */

const CACHE = 'horta-v46';
const ARQUIVOS = ['./manifest.json', './icons/icon-v2-192.png', './fundo-inicio.jpg'];

self.addEventListener('install', (event) => {
  // 'no-cache' = confere cada arquivo com o servidor antes de guardar. Sem isso o navegador
  // podia guardar de novo o manifest.json antigo, e o ícone do app não trocava.
  const pedidos = ARQUIVOS.map((arquivo) => new Request(arquivo, { cache: 'no-cache' }));
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(pedidos)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Só cuida dos arquivos do próprio app. Firebase, Google, PIX e a IA vão direto
  // pela rede, sem passar pelo cache (evita atrapalhar a conexão em tempo real).
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const ehHtml = event.request.mode === 'navigate' || url.pathname.endsWith('index.html') || url.pathname.endsWith('/');
  if (ehHtml) {
    // Network-first pro HTML: sempre tenta buscar a versão nova primeiro,
    // e só cai pro cache guardado se estiver offline.
    event.respondWith(
      fetch(event.request).then((resp) => {
        const copia = resp.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copia));
        return resp;
      }).catch(() => caches.match(event.request))
    );
  } else {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
  }
});
