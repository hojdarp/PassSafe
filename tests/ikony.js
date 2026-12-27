// Sady ikon (Nastavení → Vzhled): úplnost souborů, přepnutí, zapamatování, barevná tlačítka, práce bez připojení.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`;
let chyb = 0;
const ok = (v, t) => { if (!v) chyb++; console.log((v ? 'OK   ' : 'FAIL ') + t); };
const HESLO = 'zkusebni heslo pro ikony 42';

(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ locale: 'cs-CZ', viewport: { width: 1280, height: 900 }, colorScheme: 'dark' });
  const p = await c.newPage();
  const chybi = [];
  p.on('response', (r) => { if (r.url().includes('/img/ikony/') && r.status() >= 400) chybi.push(r.url()); });
  await p.goto(URL0);
  const { sady, jmena } = await p.evaluate(() => ({ sady: PS_Ikony.SADY, jmena: PS_Ikony.PRO_KATEGORIE }));
  const vsechna = [...fs.readFileSync(path.join(__dirname, '..', 'js', 'ikony.js'), 'utf8').split('const R = {')[1].split('\n  };')[0].matchAll(/^ {4}(\w+):/gm)].map((m) => m[1]);
  for (const s of sady) {
    const chybejici = vsechna.filter((j) => !fs.existsSync(path.join(__dirname, '..', 'img', 'ikony', s, j + '.webp')));
    ok(vsechna.length > 60 && !chybejici.length, `sada ${s}: všech ${vsechna.length} ikon má soubor ${chybejici.join(', ')}`);
  }
  await p.click('button:has-text("Vytvořit nový trezor")');
  const pole = p.locator('input[type=password]');
  await pole.nth(0).fill(HESLO); await pole.nth(1).fill(HESLO);
  await p.check('input[type=checkbox]');
  await p.click('button[type=submit]');
  await p.waitForSelector('.nav-pol');
  const naVzhled = () => p.evaluate(() => { S.sekce = 'nastaveni'; S.nastSekce = 'vzhled'; vykresli(); });
  const hrefy = () => p.$$eval('.nav-pol image', (x) => x.map((i) => i.getAttribute('href')));
  ok(!(await hrefy()).length, 'výchozí stav: původní čárové ikony');
  await naVzhled();
  for (const [nazev, id] of [['Blender', 'blender'], ['ChatGPT', 'chatgpt']]) {
    await p.click(`[aria-label="Sada ikon"] button:has-text("${nazev}")`);
    await p.waitForFunction((x) => (document.querySelector('.nav-pol image') || { getAttribute: () => '' }).getAttribute('href').includes('/' + x + '/'), id);
    ok((await hrefy()).every((x) => x.includes('/' + id + '/')), `přepnutí na ${nazev}`);
  }
  await p.evaluate(() => { S.sekce = 'prehled'; S.nastSekce = null; vykresli(); });
  await p.waitForSelector('.btn.primarni .ik-obr', { state: 'attached' });
  const tl = await p.$eval('.btn.primarni .ik-obr', (s) => [getComputedStyle(s.querySelector('path')).display, getComputedStyle(s.querySelector('image')).display]);
  ok(tl[0] === 'inline' && tl[1] === 'none', 'na barevném tlačítku je jednobarevná ikona ' + tl);
  await p.waitForLoadState('networkidle');
  await p.reload(); await p.waitForLoadState('networkidle');
  ok(await p.evaluate(async () => (await U.nastaveni()).ikony) === 'chatgpt' && await p.locator('.ik-obr').count() > 0, 'volba platí i po obnovení stránky');
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
  const ulozeno = await p.evaluate(async () => { const k = await caches.open((await caches.keys())[0]); return (await k.keys()).filter((r) => r.url.includes('/img/ikony/chatgpt/')).length; });
  ok(ulozeno === vsechna.length, `pro práci bez připojení uloženo ${ulozeno} ikon`);
  await c.setOffline(true);
  await p.reload(); await p.waitForSelector('.ik-obr', { state: 'attached' }); await p.waitForTimeout(800);
  ok(await p.locator('.ik-obr').count() > 0, 'bez připojení se ikony zobrazí');
  await c.setOffline(false);
  ok(!chybi.length, 'žádný obrázek nechybí ' + chybi.join(', '));
  void jmena;
  await b.close();
  console.log(chyb ? `CHYB: ${chyb}` : 'VŠE OK');
  process.exit(chyb ? 1 : 0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
