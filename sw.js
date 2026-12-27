/* PassSAFE – service worker: aplikace funguje offline. Data trezoru tu nejsou, jen soubory aplikace. */
const VERZE = 'passsafe-2.7.16';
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
  e.waitUntil((async () => {
    const nova = await caches.open(VERZE);
    for (const k of (await caches.keys()).filter((x) => x !== VERZE)) {
      // obrázkové ikony se ukládají, až když si je člověk zvolí: přenést, ať po aktualizaci nechybí bez připojení
      const stara = await caches.open(k);
      for (const r of await stara.keys()) if (r.url.includes('/img/ikony/')) await nova.put(r, await stara.match(r));
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});
// Server neodpověděl do 3 s → platí uložená kopie. Dalších 10 s se bere rovnou, ať se stránka neskládá ze dvou verzí.
const LIMIT = 3000;
let pomaluDo = 0;
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // nejdřív síť (aby se aktualizace projevily), při výpadku nebo pomalém spojení cache.
  // cache: 'no-cache' = vždy se zeptat serveru, jestli se soubor nezměnil (jinak prohlížeč vrací staré kopie)
  const sit = (e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request, { cache: 'no-cache' })).then((r) => {
    if (r.ok) { const kopie = r.clone(); caches.open(VERZE).then((c) => c.put(e.request, kopie)).catch(() => {}); }
    return r;
  });
  e.waitUntil(sit.catch(() => {})); // i pomalá odpověď ještě obnoví uloženou kopii
  const ulozena = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith((async () => {
    const prvni = await Promise.race([sit.catch(() => null), new Promise((res) => setTimeout(res, Date.now() < pomaluDo ? 0 : LIMIT, 'pomalu'))]);
    if (prvni && prvni !== 'pomalu') return prvni;
    const k = await ulozena();
    if (k) { if (prvni === 'pomalu') pomaluDo = Date.now() + 10000; return k; }
    // v cache není: počkat na síť, při výpadku úvodní stránka
    return sit.catch(() => caches.match('index.html'));
  })());
});
