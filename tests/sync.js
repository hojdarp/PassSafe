// Testy, že se změny neztratí a že „Synchronizováno“ nelže. Každý scénář má vlastní server a běží souběžně.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const PORT0 = +process.env.PORT || 8800;
const HESLO = 'Velmi-Tajne-Heslo-42', NOVE = 'Uplne-Jine-Kladivo-97-Strom';
const ok = (c, t) => { console.log((c ? 'OK   ' : 'FAIL ') + t); if (!c) process.exitCode = 1; };
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));
const stavSync = (p) => p.evaluate(() => ({ st: S.syncStav && S.syncStav.st, ceka: !!S.sync.spinavy }));
const cekejOk = (p, ms) => p.waitForFunction(() => S.syncStav && S.syncStav.st === 'ok' && !S.sync.spinavy, null, { timeout: ms || 15000 }).then(() => true, () => false);
const nazvy = (p) => p.evaluate(() => S.trezor.polozky(false).map((x) => x.title + (x.fav ? '*' : '')).sort().join());
const pridej = (p, t) => p.evaluate((t) => { S.trezor.ulozPolozku({ type: 'web', title: t, f: {}, notes: '', tags: [], custom: [] }); return uloz(); }, t);
const hvezda = (p, t) => p.evaluate((t) => { const x = S.trezor.polozky(false).find((y) => y.title === t); x.fav = true; S.trezor.ulozPolozku(x); return uloz(); }, t);
// co je opravdu na Disku (otevře se stažený soubor)
const naDisku = async (p, url) => {
  const d = Buffer.from(await (await fetch(url + 'test/soubor?u=a@test.cz')).arrayBuffer()).toString('base64');
  return p.evaluate(async ([d, h]) => { const t = await PS_Trezor.otevri(Uint8Array.from(atob(d), (c) => c.charCodeAt(0)).buffer, h); return t.polozky(false).map((x) => x.title + (x.fav ? '*' : '')).sort().join(); }, [d, HESLO]);
};
async function odemkni(p, heslo) {
  await p.waitForSelector('#hlavni-heslo, .rozlozeni');
  if (await p.locator('#hlavni-heslo').count()) { await p.fill('#hlavni-heslo', heslo || HESLO); await p.click('button:has-text("Odemknout")'); }
  await p.waitForSelector('.rozlozeni');
}

(async () => {
  const b = await chromium.launch();
  let port = PORT0;
  async function scenar(jmeno, fn) {
    const P = port++, url = `http://localhost:${P}/`;
    const srv = spawn(process.execPath, [require('path').join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: P }), stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      await new Promise((r) => srv.stdout.once('data', r));
      const c = await b.newContext({ locale: 'cs-CZ', viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
      const p = await c.newPage();
      p.on('pageerror', (e) => ok(false, jmeno + ': chyba stránky: ' + e.message));
      await p.goto(url); await p.getByText('Vytvořit nový trezor').click();
      await p.fill('#nove-heslo', HESLO); await p.fill('#nove-heslo2', HESLO); await p.check('#rozumim');
      await p.click('button:has-text("Vytvořit trezor")'); await p.waitForSelector('.rozlozeni');
      await p.evaluate(() => { CFG.googleClientId = '1-t.apps.googleusercontent.com'; });
      await p.click('.banner button:has-text("Připojit Google Disk")');
      await p.waitForFunction(() => S.syncStav && S.syncStav.st === 'ok', null, { timeout: 20000 });
      await pridej(p, 'Alza'); await cekejOk(p); await pauza(1200); // časy v KDBX jsou na celé sekundy
      await fn({ p, c, url });
    } catch (e) { ok(false, jmeno + ': ' + e.message.slice(0, 300)); }
    srv.kill();
  }
  const druheOkno = async (c, url) => { const q = await c.newPage(); await q.goto(url); await odemkni(q); await cekejOk(q); return q; };

  const scenare = [
    ['stav hned po změně', async ({ p, url }) => {
      const s = await p.evaluate(() => { const x = S.trezor.polozky(false)[0]; x.fav = true; S.trezor.ulozPolozku(x); uloz(); return S.syncStav.st; });
      ok(s === 'ceka', 'hned po změně stav „čeká“, ne „synchronizováno“: ' + s);
      ok(await cekejOk(p) && await naDisku(p, url) === 'Alza*', 'změna je na Disku');
    }],
    ['změna během týdenní zálohy', async ({ p, url }) => {
      await p.route(/upload\/drive\/v3\/files\?uploadType=multipart/, async (r) => { await pauza(5000); r.continue(); });
      await p.evaluate(() => { S.sync.zalohaDisk = 0; synchronizuj(); }); await pauza(800);
      await hvezda(p, 'Alza');
      ok(await cekejOk(p, 12000) && await naDisku(p, url) === 'Alza*', 'změna během zálohy se odešle hned po ní');
    }],
    ['opakovaný konflikt', async ({ p, url }) => {
      let v = 1000;
      const re = /gapi\/drive\/v3\/files\/[^/?]+\?fields/;
      await p.route(re, async (r) => { const x = await r.fetch(); const j = await x.json(); j.version = String(v++); r.fulfill({ response: x, json: j }); });
      await hvezda(p, 'Alza');
      await p.waitForFunction(() => /zkusím to znovu/.test(S.syncStav.text), null, { timeout: 15000 }).catch(() => {});
      const s = await stavSync(p);
      ok(s.st === 'ceka' && s.ceka, 'po čtyřech konfliktech se nehlásí synchronizováno: ' + JSON.stringify(s));
      await p.unroute(re); await p.evaluate(() => naplanujSync(0));
      ok(await cekejOk(p) && await naDisku(p, url) === 'Alza*', 'po uklidnění se změna odešle');
    }],
    ['zavření těsně po uložení', async ({ p, url }) => {
      // aplikace „zmizí“ hned po zápisu trezoru do zařízení
      await p.evaluate(() => { const u = U.ulozTrezor.bind(U); U.ulozTrezor = async (x) => { await u(x); window.__zapsano = true; return new Promise(() => {}); }; });
      p.evaluate(() => { const x = S.trezor.polozky(false)[0]; x.fav = true; S.trezor.ulozPolozku(x); uloz(); });
      await p.waitForFunction(() => window.__zapsano); await p.reload(); await odemkni(p);
      ok(await cekejOk(p) && await naDisku(p, url) === 'Alza*', 'změna se odešle po znovuotevření');
    }],
    ['dvě okna, první bez internetu', async ({ p, c, url }) => {
      const q = await druheOkno(c, url);
      await p.route('**/gapi/**', (r) => r.abort());
      await hvezda(p, 'Alza'); await p.waitForFunction(() => S.syncStav.st === 'offline'); await p.close();
      await pridej(q, 'Router');
      ok(await cekejOk(q) && await nazvy(q) === 'Alza*,Router', 'druhé okno převzalo změnu z prvního: ' + await nazvy(q));
      ok(await naDisku(q, url) === 'Alza*,Router', 'na Disku jsou změny z obou oken');
      await q.reload(); await odemkni(q);
      ok(await nazvy(q) === 'Alza*,Router', 'obě změny jsou i v zařízení');
    }],
    ['dvě okna, druhé jen synchronizuje', async ({ p, c, url }) => {
      const q = await druheOkno(c, url);
      await p.route('**/gapi/**', (r) => r.abort());
      await hvezda(p, 'Alza'); await p.waitForFunction(() => S.syncStav.st === 'offline'); await p.close();
      await q.evaluate(() => synchronizuj());
      ok(await cekejOk(q) && await naDisku(q, url) === 'Alza*', 'druhé okno odešle změnu z prvního i bez vlastní úpravy');
    }],
    ['dvě okna ukládají najednou', async ({ p, c, url }) => {
      const q = await druheOkno(c, url);
      await Promise.all([pridej(p, 'Z prvního'), pridej(q, 'Z druhého'), pridej(p, 'Z prvního 2')]);
      await cekejOk(p); await cekejOk(q); await p.evaluate(() => synchronizuj()); await q.evaluate(() => synchronizuj()); await cekejOk(p); await cekejOk(q);
      const ma = 'Alza,Z druhého,Z prvního,Z prvního 2';
      ok(await naDisku(p, url) === ma && await nazvy(q) === ma, 'souběžné uložení: nic nechybí: ' + await naDisku(p, url));
    }],
    ['nové heslo v jiném okně', async ({ p, c, url }) => {
      const q = await druheOkno(c, url);
      await p.evaluate(async (h) => { clearTimeout(syncTimer); await S.trezor.zmenHeslo(h); await uloz(); }, NOVE);
      await pridej(q, 'Router');
      ok(await q.locator('.toast:has-text("v jiném okně")').count() > 0, 'druhé okno řekne, že se trezor změnil jinde');
      const r = await q.evaluate(async ([s, n]) => { const h = await U.historie(); const o = async (z, x) => PS_Trezor.otevri(z.bytes, x).then((t) => t.polozky(false).length, () => -1); return [await o(await U.nactiTrezor(), n), await o(h[1], s)]; }, [HESLO, NOVE]);
      ok(r[0] === 1 && r[1] === 2, 'nové heslo zůstalo a změna je v historii verzí: ' + r);
    }],
  ];
  // po čtyřech, ať se počítač nezahltí (šifrování je náročné)
  const fronta = scenare.slice();
  await Promise.all([1, 2, 3, 4].map(async () => { while (fronta.length) await scenar(...fronta.shift()); }));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
