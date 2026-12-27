/* Service Worker — Controle da Horta
   Guarda o próprio app no celular (é um único arquivo HTML, sem backend)
   para abrir mesmo sem internet ou com sinal fraco. */

const CACHE = 'horta-v53';
const PAGINA = './index.html';
const ARQUIVOS = [PAGINA, './manifest.json', './icons/icon-v2-192.png', './fundo-inicio.jpg'];
const ESPERA_MS = 3000; // sinal fraco: se a versão nova não chegar nesse tempo, abre a que está guardada

self.addEventListener('install', (event) => {
  // 'no-cache' = confere cada arquivo com o servidor antes de guardar. Sem isso o navegador
  // podia guardar de novo o manifest.json antigo, e o ícone do app não trocava.
  const pedidos = ARQUIVOS.map((arquivo) => new Request(arquivo, { cache: 'no-cache' }));
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(pedidos)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  // Apaga só as cópias antigas da Horta: os outros apps deste endereço guardam as deles no mesmo lugar.
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('horta-') && k !== CACHE).map((k) => caches.delete(k))))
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
  event.respondWith(ehHtml ? abrirPagina(event, url) : abrirArquivo(event.request, url));
});

// Tenta a versão nova primeiro. Sem internet, com sinal fraco ou com o site fora do ar, abre a
// cópia guardada (e, se a nova chegar depois, ela fica guardada para a próxima vez).
async function abrirPagina(event, url) {
  const ehInicio = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  const chave = ehInicio ? PAGINA : event.request; // o início é sempre o mesmo arquivo, com ou sem "?..."
  const cache = await caches.open(CACHE);
  const guardada = await cache.match(chave);
  if (!guardada) {
    const resp = await fetch(event.request);
    if (resp.ok) event.waitUntil(cache.put(chave, resp.clone()));
    return resp;
  }
  const nova = fetch(event.request)
    .then((resp) => (resp.ok ? cache.put(chave, resp.clone()).then(() => resp) : guardada))
    .catch(() => guardada);
  event.waitUntil(nova);
  return Promise.race([nova, new Promise((pronto) => setTimeout(() => pronto(guardada), ESPERA_MS))]);
}

async function abrirArquivo(pedido, url) {
  const cache = await caches.open(CACHE);
  const guardado = await cache.match(pedido);
  if (guardado) return guardado;
  const resp = await fetch(pedido);
  // Guarda de novo se outro app deste endereço tiver apagado a cópia
  if (resp.ok && ARQUIVOS.some((arquivo) => url.pathname.endsWith(arquivo.slice(1)))) await cache.put(pedido, resp.clone());
  return resp;
}
