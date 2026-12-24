// Testy chyb opravených po auditu 2.7.14 (spustit na čerstvém tests/server.js).
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`;
const HESLO = 'Velmi-Tajne-Heslo-42', NOVE = 'Uplne-Jine-Kladivo-97-Strom';
const ok = (c, t) => { console.log((c ? 'OK   ' : 'FAIL ') + t); if (!c) process.exitCode = 1; };

(async () => {
  const b = await chromium.launch();
  const novy = async (opt) => {
    const c = await b.newContext(Object.assign({ locale: 'cs-CZ', viewport: { width: 1280, height: 800 }, acceptDownloads: true }, opt));
    const p = await c.newPage();
    p.on('pageerror', (e) => ok(false, 'chyba stránky: ' + e.message));
    await p.goto(URL0);
    return p;
  };
  const vytvor = async (p) => {
    await p.getByText('Vytvořit nový trezor').click();
    await p.fill('#nove-heslo', HESLO); await p.fill('#nove-heslo2', HESLO); await p.check('#rozumim');
    await p.click('button:has-text("Vytvořit trezor")'); await p.waitForSelector('.rozlozeni');
  };
  const polozka = "(title, heslo, x) => S.trezor.ulozPolozku(Object.assign({ type: 'web', title, f: { Password: heslo }, notes: '', tags: [], custom: [] }, x))";

  const sDiskem = async () => {
    const p = await novy();
    // slabé hlavní heslo se ptá
    await p.getByText('Vytvořit nový trezor').click();
    await p.fill('#nove-heslo', 'Password123'); await p.fill('#nove-heslo2', 'Password123'); await p.check('#rozumim');
    await p.click('button:has-text("Vytvořit trezor")');
    ok(await p.locator('dialog:has-text("hlavní heslo je slabé")').count() === 1, 'slabé hlavní heslo: dotaz');
    await p.click('dialog button:has-text("Zrušit")'); await p.click('.uvod-zpet');
    await p.click('button.odkaz:has-text("Zásady ochrany soukromí")');
    await p.waitForSelector('dialog .soukromi h1'); ok(p.url() === URL0, 'zásady soukromí v okně aplikace'); await p.click('dialog button:has-text("Zavřít")');
    await vytvor(p);
    await p.evaluate(() => { CFG.googleClientId = '1-t.apps.googleusercontent.com'; });
    await p.click('.banner button:has-text("Připojit Google Disk")');
    await p.waitForFunction(() => S.syncStav && S.syncStav.st === 'ok', null, { timeout: 20000 });
    ok(await p.evaluate(() => localStorage.getItem('passsafe-oauth')) === null, 'token Google nezůstal v localStorage');

    // obnovení starší verze přes obrazovku, se zapnutou synchronizací
    const ids = await p.evaluate(`(async () => { const n = ${polozka};
      const a = n('Obnovovaná', 'STARE-heslo'), z = n('Smazaná natrvalo', 'zzz'); await uloz(); await synchronizuj();
      await new Promise((r) => setTimeout(r, 1200));
      const q = S.trezor.polozka(a); q.f.Password = 'NOVE-heslo'; S.trezor.ulozPolozku(q); S.trezor.smazTrvale(z); const c = n('Přidaná později', 'ccc');
      await uloz(); await synchronizuj(); await new Promise((r) => setTimeout(r, 1200)); return { a, c }; })()`);
    await p.evaluate(() => historieVerzi());
    await p.locator('.seznam-verzi li').nth(1).getByText('Obnovit').click();
    await p.locator('dialog button:has-text("Obnovit")').last().click();
    await p.locator('dialog input[type=password]').fill(HESLO); await p.click('dialog button:has-text("Pokračovat")');
    await p.waitForSelector('.toast:has-text("Verze obnovena")');
    const stav = () => p.evaluate(({ a, c }) => ({ h: S.trezor.polozka(a).f.Password, kos: S.trezor.polozky(true).some((x) => x.id === c), nazvy: S.trezor.polozky(false).map((x) => x.title).sort() }), ids);
    await p.evaluate(() => synchronizuj()); let s = await stav();
    ok(s.h === 'STARE-heslo', 'obnovená verze vydrží synchronizaci: ' + s.h);
    ok(s.kos, 'později přidaná položka je v koši');
    ok(s.nazvy.join() === 'Obnovovaná,Smazaná natrvalo', 'vrátila se i natrvalo smazaná: ' + s.nazvy);
    // druhé zařízení, které má novější stav, obnovu převezme
    ok(await p.evaluate(async (a) => {
      const h = await U.historie(), nov = await Trezor.otevri(h.find((_, i) => i === 1).bytes, 'Velmi-Tajne-Heslo-42');
      const f = await Disk.najdiSoubor(); await nov.slouc(await Disk.stahniId(f.id)); return nov.polozka(a).f.Password;
    }, ids.a) === 'STARE-heslo', 'druhé zařízení převezme obnovenou verzi');

    // změna hesla a úklid starých kopií
    await p.evaluate(() => zmenaHesla());
    await p.fill('#zh-stare', HESLO); await p.fill('#zh-nove', NOVE); await p.fill('#zh-nove2', NOVE); await p.click('dialog button:has-text("Změnit")');
    await p.click('dialog button:has-text("Smazat starší kopie")');
    await p.waitForSelector('.toast:has-text("Starší kopie smazané, i na Google Disku")', { timeout: 20000 });
    const { log } = await (await fetch(URL0 + 'test/stav')).json();
    ok(log.some((x) => /^delete .*PassSAFE-zaloha/.test(x)) && log.some((x) => x.startsWith('delete-revize')), 'staré zálohy a verze na Disku smazané');
    const zustalo = await p.evaluate(async ([stare, nove]) => {
      const jde = async (b, h) => { try { await Trezor.otevri(b, h); return true; } catch (e) { return false; } };
      const kopie = (await U.historie()).map((z) => z.bytes); kopie.push(await Disk.stahniId((await Disk.najdiSoubor()).id));
      const o = { n: kopie.length, stare: 0, nove: 0 }; for (const k of kopie) { o.stare += await jde(k, stare); o.nove += await jde(k, nove); } return o;
    }, [HESLO, NOVE]);
    ok(zustalo.stare === 0 && zustalo.nove === zustalo.n, 'žádná kopie nejde otevřít starým heslem: ' + JSON.stringify(zustalo));
    const zal = (await (await fetch(URL0 + 'test/stav')).json()).disky; ok(Object.values(zal).flat().filter((f) => f.name.startsWith('PassSAFE-zaloha')).length === 1, 'na Disku je jedna nová záloha');
    ok(await p.evaluate(async () => { await S.ukladani; clearTimeout(syncTimer); await U.smazVse(); const db = await new Promise((r) => { const q = indexedDB.open('passsafe'); q.onsuccess = () => r(q.result); }); return new Promise((r) => { const q = db.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => r(q.result.filter((k) => !['nastaveni', 'pozadiVlastni'].includes(k)).length); }); }) === 0, 'smazání trezoru uklidí i záznamy a klíče');
  };

  const bezDisku = async () => {
    const p = await novy(); await vytvor(p);
    const sila = await p.evaluate(() => { const o = (x) => Math.round(G.odhad(x)), g = (r) => Math.min(...Array.from({ length: 200 }, () => { const x = G.generuj(Object.assign({}, S.genVolby, r)); return G.odhad(x.text) - x.bity * 0.8; })); return { slaba: ['Password123', 'Heslo12345', 'Praha2026!', 'P@ssw0rd', 'aaaaaaaaaaaa', '12345678901234', 'Honza1985', 'qwertz123456'].map((x) => [x, o(x)]), hlavni: o('Velmi-Tajne-Heslo-42'), nahodna: g({ rezim: 'heslo', delka: 16 }), fraze: g({ rezim: 'fraze' }) }; });
    ok(sila.slaba.every(([, b0]) => b0 < 40), 'běžná hesla jsou slabá: ' + JSON.stringify(sila.slaba));
    ok(sila.hlavni >= 40 && sila.nahodna > 0 && sila.fraze > 0, 'náhodná hesla a fráze zůstávají silné: ' + JSON.stringify(sila));

    const pr = await p.evaluate(`(async () => { const n = ${polozka}; const o = {};
      const id = n('S přílohou', 'x'); const d = new Uint8Array(500000); for (let i = 0; i < d.length; i += 50000) crypto.getRandomValues(d.subarray(i, i + 50000));
      await S.trezor.nastavPrilohy(id, [{ name: 'a.bin', data: d }]); for (let i = 0; i < 15; i++) { const q = S.trezor.polozka(id); q.fav = !q.fav; S.trezor.ulozPolozku(q); }
      o.s = (await S.trezor.uloz()).byteLength; o.priloha = S.trezor.priloha(id, 'a.bin').length; o.historie = S.trezor.najdi(id).history.length;
      const q = S.trezor.polozka(id); S.trezor.ulozPolozku(q); await S.trezor.nastavPrilohy(id, []); o.bez = (await S.trezor.uloz()).byteLength; return o; })()`);
    ok(pr.s > 500000 && pr.priloha === 500000 && pr.bez < 20000, 'smazaná příloha nezabírá místo: ' + JSON.stringify(pr));
    ok(pr.historie === 10, 'nejvýš 10 starších verzí položky');

    const st = await p.evaluate(`(() => { const n = ${polozka}; const id = n('Staré', 'aBc-1234-xyz-QWE'), e = S.trezor.najdi(id); const r = Date.now() - 3 * 365 * 864e5;
      e.times.lastModTime = new Date(r); e.fields.delete('PassSAFE.HesloOd'); const je = () => analyzaBezpecnosti(S.trezor.polozky(false)).stare.has(id); const o = [je()];
      for (let i = 0; i < 14; i++) { const q = S.trezor.polozka(id); q.fav = !q.fav; S.trezor.ulozPolozku(q); S.trezor.db.cleanup({ historyRules: true }); } o.push(je());
      const q = S.trezor.polozka(id); q.f.Password = 'jine-Heslo-99-kk'; S.trezor.ulozPolozku(q); o.push(je()); return o; })()`);
    ok(st.join() === 'true,true,false', 'stáří hesla: hvězdička ho nezmění, nové heslo ano: ' + st);

    await p.evaluate(`(() => { const n = ${polozka}; n('Slabá', 'abc'); jdi('prehled'); })()`);
    await p.locator('.prehled-dlazdice:has-text("slab")').click(); const vf = await p.locator('#seznam .polozka').count();
    await p.click('.bocni .nav-pol:has-text("Vše")'); const po = await p.locator('#seznam .polozka').count();
    ok(vf < po && await p.locator('.filtr-problem').count() === 0, `Vše zruší filtr problémů (${vf} → ${po})`);

    const [zaloha] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => exportuj())]);
    const cesta = await zaloha.path();
    await p.evaluate(`(async () => { const n = ${polozka}; n('Po záloze', 'q'); await uloz(); jdi('nastaveni'); S.nastSekce = 'sync'; vykresli(); })()`);
    await p.setInputFiles('input[accept=".kdbx"]', cesta);
    await p.locator('dialog input[type=password]').fill(HESLO); await p.click('dialog button:has-text("Pokračovat")'); await p.click('dialog button:has-text("Nahradit")');
    await p.waitForSelector('.toast:has-text("Obsah zálohy obnoven")');
    ok(await p.evaluate(() => S.trezor.polozky(true).some((x) => x.title === 'Po záloze')), 'otevření starší zálohy téhož trezoru = obnovení');

    ok(await p.evaluate(async () => { const v = []; for (let i = 0; i < 6; i++) { await U.ulozTrezor(new Uint8Array(12e6)); v.push((await U.historie()).length); } return v.at(-1); }) === 2, 'historie verzí nejvýš 30 MB');

    // mobilní aplikace: uložení přes nativní okno
    const nat = await p.evaluate(async () => { const o = []; window.PS_Nativ = { ulozSoubor: async (x) => { o.push(x.jmeno, atob(x.data)); } }; o.push(await stahni(new TextEncoder().encode('ahoj'), 'a.txt')); window.PS_Nativ.ulozSoubor = async () => { throw Object.assign(new Error('x'), { code: 'ZRUSENO' }); }; o.push(await stahni(new Uint8Array(1), 'b')); delete window.PS_Nativ; return o; });
    ok(nat.join() === 'a.txt,ahoj,true,false', 'mobil: soubor jde do nativního okna, zrušení se nehlásí jako úspěch: ' + nat);
  };

  const mobil = async () => {
    const p = await novy({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }); await vytvor(p);
    ok(await p.locator('.prehled .fab').isVisible(), 'mobil: + na Přehledu');
    await p.tap('.prehled .fab'); ok(await p.locator('dialog:has-text("Nová položka")').count() === 1, 'mobil: + otevře novou položku'); await p.click('dialog button:has-text("Zrušit")');
    await p.evaluate(`(() => { const n = ${polozka}; n('Velmi dlouhý název položky který se nevejde na jeden řádek', 'x', { tags: ['a'] }); jdi('trezor'); })()`);
    const male = await p.evaluate(() => [...document.querySelectorAll('.hlavicka button, .hlavicka input')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => e.className));
    ok(male.length === 0, 'mobil: plochy pro prst aspoň 40 px: ' + male);
    await p.tap('.polozka-hlavni'); const sirka = await p.evaluate(() => document.querySelector('.detail-nazev').offsetWidth);
    ok(sirka > 300, 'mobil: název v detailu přes celou šířku (' + sirka + ')');
  };
  await Promise.all([sDiskem(), bezDisku(), mobil()]);

  // pomalý NAS: stránka se otevře z uložené kopie (naposledy, zdržuje celý server)
  const p = await novy(); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForSelector('.uvod');
  await fetch(URL0 + 'test/pomalu?ms=15000'); const t0 = Date.now();
  await p.reload({ waitUntil: 'commit' }); await p.waitForSelector('.uvod h1'); const ms = Date.now() - t0;
  await fetch(URL0 + 'test/pomalu?ms=0');
  ok(ms < 6000, 'pomalý server: web se otevře z uložené kopie za ' + ms + ' ms');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
