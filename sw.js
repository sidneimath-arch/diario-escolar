/* Guarda o app no aparelho para abrir sem internet. Mude VERSAO ao publicar alterações. */
const VERSAO = 'diario-v7';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'nucleo.js', 'armazem.js', 'graficos.js', 'pdf.js', 'brasao.jpg', 'provas.js', 'banco.js', 'telaprovas.js', 'app.js', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('diario-') && n !== VERSAO).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSAO).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? c.match('index.html') : null) || fetch(e.request))));
});
