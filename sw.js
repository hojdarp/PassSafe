/* PassSAFE – service worker: aplikace funguje offline. Data trezoru tu nejsou, jen soubory aplikace. */
const VERZE = 'passsafe-2.7.14';
const SOUBORY = [
  './', 'index.html', 'CHANGELOG.md', 'oauth.html', 'soukromi.html', 'css/app.css', 'manifest.webmanifest',
  'lib/kdbxweb.min.js', 'lib/argon2.umd.min.js', 'lib/capacitor.js', 'lib/qrcode.js', 'js/nativ.js',
  'js/config.js', 'js/jazyk.js', 'js/jazyky/en.js', 'js/slova-cs.js', 'js/slova-en.js', 'js/ikony.js', 'js/typy.js', 'js/trezor.js', 'js/uloziste.js', 'js/disk.js', 'js/bio.js',
  'js/generator.js', 'js/importcsv.js', 'js/app/jadro.js', 'js/app/synchronizace.js', 'js/app/uvod.js', 'js/app/hlavni.js', 'js/app/polozka.js', 'js/app/nastaveni.js', 'js/app/start.js', 'js/oauth.js', 'img/pozadi.jpg', 'img/topsecret.svg',
  'icons/favicon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERZE).then((c) => c.addAll(SOUBORY.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERZE).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // nejdřív síť (aby se aktualizace projevily), při výpadku cache.
  // cache: 'no-cache' = vždy se zeptat serveru, jestli se soubor nezměnil (jinak prohlížeč vrací staré kopie)
  e.respondWith(
    (e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request, { cache: 'no-cache' })).then((r) => {
      if (r.ok) { const kopie = r.clone(); caches.open(VERZE).then((c) => c.put(e.request, kopie)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
