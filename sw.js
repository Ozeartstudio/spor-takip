// Çevrimdışı çalışma: uygulama dosyalarını telefona önbellekler.
// Uygulama dosyalarını değiştirdiğinde SURUM değerini artır (spor-v2 gibi); telefon yeni sürümü bir sonraki açılışta alır.
const SURUM = 'spor-v1';
const DOSYALAR = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYALAR)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(k => Promise.all(k.filter(x => x !== SURUM).map(x => caches.delete(x))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => {
      if (res.ok) { const k = res.clone(); caches.open(SURUM).then(c => c.put(e.request, k)); }
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
