const { chromium, devices } = require('playwright');
const SH = require('path').join(__dirname, 'vystup') + '/'; require('fs').mkdirSync(SH, { recursive: true });
const URL0 = `http://localhost:${process.env.PORT || 8765}/`;
const CID = '123-test.apps.googleusercontent.com';
const HESLO = 'Velmi-Tajne-Heslo-42';
const ok = (c, t) => { console.log((c ? 'OK   ' : 'FAIL ') + t); if (!c) process.exitCode = 1; };
const stav = () => fetch(URL0 + 'test/stav').then((r) => r.json());

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const sleduj = (p, n) => { p.on('pageerror', (e) => errs.push(n + ' pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(n + ' ' + m.text()); }); };
  const A = await b.newContext({ locale: 'cs-CZ', viewport: { width: 1280, height: 800 }, colorScheme: 'dark', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await A.newPage(); sleduj(p, 'PC');
  // popup přihlášení se otevírá a sám zavře
  const cekejSync = async (pg) => { await pg.waitForFunction(() => { const s = window.PS_App && window.PS_App.S.syncStav; return s && (s.st === 'ok' || s.st === 'chyba' || s.st === 'prihlasit'); }, null, { timeout: 20000 }); return pg.evaluate(() => window.PS_App.S.syncStav); };
  const resetSync = (pg) => pg.evaluate(() => { window.PS_App.S.syncStav = { st: 'nic', text: '' }; });

  await p.goto(URL0);
  await p.screenshot({ path: SH + 'pc-uvod.png' });
  await p.getByText('Vytvořit nový trezor').click();
  await p.fill('#nove-heslo', HESLO); await p.fill('#nove-heslo2', HESLO); await p.check('#rozumim');
  await p.click('button:has-text("Vytvořit trezor")');
  await p.waitForSelector('.rozlozeni');
  ok(await p.locator('.banner:has-text("jen v tomto zařízení")').count() === 1, 'banner Připojit Google Disk');
  ok(await p.locator('.nav-pol.male').count() === 8, 'nový trezor: Vše, Oblíbené, 5 výchozích kategorií + koš (Poznámky jsou pod Přehledem)');
  await p.evaluate(() => { S.trezor.ulozKategorie(Kat.vychozi()); vykresli(); });
  ok(await p.locator('.nav-pol.male').count() === 11, 'sidebar: Vše, Oblíbené, 8 kategorií + koš (Poznámky jsou pod Přehledem)');

  // připojit Disk: nejdřív se zeptá na ID klienta
  await p.click('.banner button:has-text("Připojit Google Disk")');
  await p.fill('#cid', CID);
  const [pop] = await Promise.all([p.waitForEvent('popup'), p.click('button:has-text("Pokračovat k přihlášení")')]);
  await pop.waitForEvent('close', { timeout: 10000 }).catch(() => {});
  let s = await cekejSync(p);
  ok(s.st === 'ok', 'první synchronizace: ' + s.text);
  let st = await stav();
  ok(st.disky['a@test.cz'] && st.disky['a@test.cz'].some((f) => f.name === 'PassSAFE.kdbx'), 'soubor PassSAFE.kdbx na Disku a@test.cz');
  ok(st.disky['a@test.cz'].some((f) => f.name === 'PassSAFE'), 'složka PassSAFE');

  // položky (po vytvoření se otevře Přehled)
  ok(await p.locator('.prehled').count() === 1, 'po odemčení se otevře Přehled');
  await p.click('.nav-pol:has-text("Vše")');
  async function pridej(kat, fill) {
    await p.click('button[aria-label="Přidat položku"]:visible');
    await p.click(`.typ-volba:has-text("${kat}")`);
    await fill(p.locator('dialog'));
    await p.click('dialog button:has-text("Uložit")');
    await p.waitForSelector('dialog', { state: 'detached' });
  }
  await pridej('Weby', async (d) => {
    await d.getByLabel('Název (k čemu to je) *', { exact: true }).fill('Alza');
    await d.getByLabel('Uživatelské jméno', { exact: true }).fill('jan.novak');
    await d.getByLabel('E-mail', { exact: true }).fill('jan@example.com');
    await d.getByLabel('Heslo', { exact: true }).fill('Alza-Heslo-1');
    await d.getByLabel('Webová adresa', { exact: true }).fill('alza.cz');
    await d.getByLabel('Poznámka', { exact: true }).fill('nákupy');
  });
  await pridej('Hardware', async (d) => {
    await d.getByLabel('Název (k čemu to je) *', { exact: true }).fill('Router obývák');
    await d.getByLabel('Uživatelské jméno', { exact: true }).fill('admin');
    await d.getByLabel('Heslo', { exact: true }).fill('router-pw');
    await d.getByLabel('Adresa správy (IP / URL)', { exact: true }).fill('192.168.1.1');
    await d.getByLabel('Zařízení / model', { exact: true }).fill('TP-Link AX55');
  });
  await pridej('Microsoft', async (d) => {
    await d.getByLabel('Název (k čemu to je) *', { exact: true }).fill('Microsoft účet');
    await d.getByLabel('E-mail', { exact: true }).fill('jan@outlook.com');
    await d.getByLabel('PIN Windows', { exact: true }).fill('2580');
  });
  await pridej('Wi-Fi', async (d) => {
    await d.getByLabel('Název sítě (SSID) *', { exact: true }).fill('Domov-5G');
    await d.getByLabel('Heslo', { exact: true }).fill('wifi-heslo');
  });
  // kontrola polí
  await p.click('button[aria-label="Přidat položku"]:visible'); await p.click('.typ-volba:has-text("Platební karty")');
  await p.locator('dialog').getByLabel('Název (k čemu to je) *', { exact: true }).fill('Karta');
  await p.locator('dialog').getByLabel('E-mail', { exact: true }).fill('spatny-email');
  await p.locator('dialog').getByLabel('Číslo karty *', { exact: true }).fill('4111 1111 1111 1112');
  await p.click('dialog button:has-text("Uložit")');
  const chyby = await p.locator('dialog .f-chyba:not(:empty)').allTextContents();
  ok(chyby.length === 5 && chyby.some((t) => t.includes('jmeno@domena')) && chyby.some((t) => t.includes('není platné')), 'kontrola polí: ' + chyby.join(' | '));
  await p.screenshot({ path: SH + 'pc-kontrola.png' });
  await p.click('dialog button:has-text("Zrušit")');
  ok(await p.locator('#seznam .polozka').count() === 4, '4 položky v seznamu');
  ok(!(await p.locator('.hlavicka .cipy:not(.stitky)').isVisible()), 'PC: řada filtrů pod hledáním skrytá');
  await p.click('.bocni .nav-pol:has-text("Oblíbené")');
  ok(await p.locator('#seznam .polozka').count() === 0, 'PC: Oblíbené v levém panelu');
  await p.click('.bocni .nav-pol:has-text("Vše")');
  ok(await p.locator('#seznam .polozka').count() === 4, 'PC: Vše v levém panelu');
  ok(await p.locator('#seznam .polozka:has-text("Domov-5G")').count() === 1, 'Wi-Fi bez názvu dostala název ze SSID');
  await p.click('.polozka-hlavni:has-text("Router")');
  ok((await p.textContent('.detail')).includes('TP-Link AX55'), 'detail hardware');
  ok(await p.locator('.detail button[aria-label="Kopírovat Heslo"]').count() === 0 && await p.locator('#seznam .kopir').count() === 0, 'kopírování hesel ve výchozím stavu vypnuto');
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Zabezpečení")');
  const sw = p.locator('input[aria-label="Kopírování hesel do schránky"]');
  await sw.click();
  ok((await p.textContent('dialog')).includes('Win+V'), 'doporučení před povolením kopírování');
  await p.screenshot({ path: SH + 'pc-kopirovani-doporuceni.png' });
  await p.click('dialog button:has-text("Zrušit")'); await p.waitForTimeout(300);
  ok(!(await sw.isChecked()), 'zrušení nechá kopírování vypnuté');
  await sw.click(); await p.click('dialog button:has-text("Rozumím, povolit")');
  await p.waitForTimeout(300);
  ok(await sw.isChecked(), 'kopírování hesel povoleno');
  await p.click('.nav-pol:has-text("Vše")');
  await p.click('.polozka-hlavni:has-text("Router")');
  await p.click('.detail button[aria-label="Kopírovat Heslo"]');
  ok(await p.evaluate(() => navigator.clipboard.readText()) === 'router-pw', 'kopírování hesla');
  await p.screenshot({ path: SH + 'pc-detail.png' });
  s = await (async () => { await p.waitForTimeout(2500); return cekejSync(p); })();
  st = await stav();
  const verzeA = st.disky['a@test.cz'].find((f) => f.name === 'PassSAFE.kdbx').version;
  ok(verzeA >= 2, 'automatická synchronizace po změnách, verze na Disku ' + verzeA);

  // import CSV (aWallet) s mapováním
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Synchronizace a zálohy")');
  await p.locator('input[type=file][accept^=".csv"]').setInputFiles([
    { name: 'Web Accounts.csv', mimeType: 'text/csv', buffer: Buffer.from('Description,Username,Password,Web Site,Note\nSeznam,pepa,"s,""tajne",https://seznam.cz,"rad1\nrad2"\nRouter obývák,admin,router-pw,,\n') },
    { name: 'Credit Cards.csv', mimeType: 'text/csv', buffer: Buffer.from('Card name,Card Number,Holder,Expiration,Security Code,Pin,Note\nVisa Fio,4111 1111 1111 1111,Jan Novak,12/29,123,1234,\n') }]);
  await p.waitForSelector('dialog .map-soubor');
  ok(await p.locator('dialog .map-soubor').count() === 2 && await p.locator('dialog select[aria-label="Sloupec Password"]').inputValue() === 'pass', 'CSV: mapování předvyplněno');
  await p.locator('dialog select[aria-label="Sloupec Note"]').first().evaluate((s, v) => { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, 'vlastni');
  await p.screenshot({ path: SH + 'pc-import-csv.png', fullPage: true });
  await p.click('dialog button:has-text("Pokračovat")');
  await p.waitForSelector('dialog:has-text("Naimportovat")');
  const potv = await p.textContent('dialog:has-text("Naimportovat")');
  ok(potv.includes('Naimportovat 2 položky') && potv.includes('Přeskočím 1'), 'CSV: souhrn a duplicita: ' + potv.slice(0, 120));
  await p.click('dialog button:has-text("Importovat")');
  await p.waitForTimeout(500);
  await p.click('.polozka-hlavni:has-text("Seznam")');
  const detCsv = await p.textContent('.detail');
  ok(detCsv.includes('pepa') && detCsv.includes('rad1'), 'CSV: položka naimportována s vlastním polem');
  await p.click('.polozka-hlavni:has-text("Visa Fio")');
  ok((await p.textContent('.detail')).includes('Platební karty') || (await p.textContent('.detail')).includes('Jan Novak'), 'CSV: karta v kategorii karet');
  for (const t of ['Seznam', 'Visa Fio']) {
    await p.click('.polozka-hlavni:has-text("' + t + '")');
    await p.click('.detail button:has-text("Smazat")');
    await p.waitForTimeout(200);
    if (await p.locator('dialog').count()) await p.click('dialog button.nebezpeci, dialog button.primarni');
    await p.waitForTimeout(200);
  }

  // živý vzhled a pozadí
  ok(await p.evaluate(() => document.documentElement.dataset.efekty) === 'zive', 'živý vzhled ve výchozím stavu zapnutý');
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Vzhled")');
  await p.click('.pozadi-volba:has-text("Serverovna")');
  ok((await p.evaluate(() => getComputedStyle(document.querySelector('#pozadi')).backgroundImage)).includes('pozadi/serverovna.jpg'), 'pozadí Serverovna');
  const png = require('fs').readFileSync(require('path').join(__dirname, '..', 'icons', 'icon-512.png'));
  await p.locator('input[type=file][accept^="image/"]').setInputFiles({ name: 'moje.png', mimeType: 'image/png', buffer: png });
  await p.waitForTimeout(600);
  ok((await p.evaluate(() => getComputedStyle(document.querySelector('#pozadi')).backgroundImage)).includes('data:image/jpeg'), 'vlastní pozadí nahrané');
  await p.screenshot({ path: SH + 'pc-pozadi-nastaveni.png', fullPage: true });
  await p.click('.pozadi-volba:has-text("Kód")');
  await p.click('input[aria-label="Živý vzhled"]');
  ok(!(await p.evaluate(() => document.documentElement.dataset.efekty)), 'živý vzhled jde vypnout');
  await p.click('input[aria-label="Živý vzhled"]');

  // přepnutí do jiného okna nezamyká (jen nečinnost)
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(800);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  ok(await p.locator('.rozlozeni').count() === 1, 'přepnutí do jiného okna trezor nezamkne');

  // přehled
  await p.click('.nav-pol:has-text("Vše")');
  await p.click('.polozka-hlavni:has-text("Router")'); await p.click('.detail button[aria-label="Přidat do oblíbených"]').catch(() => {});
  await p.click('.bocni .logo-tl');
  await p.waitForSelector('.prehled');
  ok((await p.textContent('.prehled')).includes('Bezpečnost hesel'), 'přehled po kliknutí na logo');
  await p.waitForTimeout(300);
  await p.screenshot({ path: SH + 'pc-prehled.png', fullPage: true });
  await p.evaluate(() => { document.documentElement.dataset.efekty = 'zive'; });
  await p.click('.bocni .logo-tl'); await p.waitForTimeout(900);
  await p.screenshot({ path: SH + 'zive-prehled.png' });
  await p.click('.nav-pol:has-text("Vše")'); await p.click('.polozka-hlavni:has-text("Router")'); await p.waitForTimeout(900);
  await p.screenshot({ path: SH + 'zive-seznam.png' });
  await p.evaluate(() => { delete document.documentElement.dataset.efekty; });
  await p.click('.bocni .logo-tl');
  const slabych = await p.locator('.prehled-dlazdice').first().locator('b').textContent();
  if (+slabych > 0) { await p.locator('.prehled-dlazdice').first().click(); ok(await p.locator('#seznam .polozka').count() === +slabych && await p.locator('.filtr-problem').count() === 1, 'přehled: proklik na slabá hesla'); await p.click('.filtr-problem button'); }

  // kategorie
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Kategorie")');
  await p.screenshot({ path: SH + 'pc-nastaveni.png', fullPage: true });
  ok(await p.locator('.kat-seznam li:has-text("Weby") button[aria-label="Smazat Weby"]').isDisabled(), 'nejde smazat neprázdnou kategorii');
  await p.click('button:has-text("Nová kategorie")');
  await p.fill('#k-nazev', 'Banky');
  await p.click('.ikona-volba[aria-label="Ikona bank"]');
  await p.click('dialog button:has-text("Přidat pole")');
  await p.locator('dialog .pole-def').nth(0).locator('input').first().fill('Číslo účtu');
  await p.click('dialog button:has-text("Přidat pole")');
  await p.locator('dialog .pole-def').nth(1).locator('input').first().fill('PIN do aplikace');
  await p.locator('dialog .pole-def').nth(1).locator('select').evaluate((s, v) => { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, 'secret');
  await p.screenshot({ path: SH + 'pc-kategorie-editor.png' });
  await p.click('dialog button:has-text("Uložit")');
  await p.waitForSelector('dialog', { state: 'detached' });
  ok(await p.locator('.kat-seznam li:has-text("Banky")').count() === 1, 'nová kategorie Banky');
  // přejmenovat Hry -> Hry a zábava, smazat prázdnou Poznámky
  await p.click('button[aria-label="Upravit Herní klienti"]'); await p.fill('#k-nazev', 'Hry a zábava'); await p.click('dialog button:has-text("Uložit")');
  await p.click('button[aria-label="Smazat Poznámky"]'); await p.click('dialog button:has-text("Smazat")');
  await p.waitForTimeout(300);
  ok(await p.locator('.kat-seznam li').count() === 9, 'kategorie po přidání a smazání: 9');
  ok(await p.locator('.kat-seznam li:has-text("Hry a zábava")').count() === 1, 'přejmenování kategorie');
  // přesun položky
  await p.click('.nav-pol:has-text("Vše")');
  await p.click('.polozka-hlavni:has-text("Alza")');
  await p.click('.detail button:has-text("Přesunout")');
  await p.click('dialog .typ-volba:has-text("Banky")');
  await p.waitForTimeout(300);
  const det = await p.textContent('.detail');
  ok(det.includes('Banky') && det.includes('alza.cz'), 'přesun do Banky, URL zachovaná jako vlastní pole');
  // úprava v nové kategorii
  await p.click('.detail button:has-text("Upravit")');
  await p.locator('dialog').getByLabel('Číslo účtu', { exact: true }).fill('123456789/0100');
  await p.click('dialog button:has-text("Uložit")'); await p.waitForSelector('dialog', { state: 'detached' });
  ok((await p.textContent('.detail')).includes('123456789/0100'), 'pole nové kategorie se uložilo');

  // schéma a světlý režim
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Vzhled")');
  await p.click('.schemata[aria-label="Tmavé téma"] .schema:has-text("Půlnoc")');
  ok(await p.evaluate(() => document.documentElement.dataset.tema) === 'd-pulnoc' && await p.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(10, 16, 32)', 'tmavé téma mění i pozadí');
  for (const [rezim, skup, temata] of [['Tmavý', 'Tmavé téma', ['Grafit', 'Půlnoc', 'Les', 'Lilek', 'Jantar']], ['Světlý', 'Světlé téma', ['Grafit', 'Obloha', 'Mentol', 'Levandule', 'Písek']]]) {
    await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Vzhled")');
    await p.click('.segment.tri button:has-text("' + rezim + '")');
    for (const t of temata) {
      await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Vzhled")');
      await p.click('.schemata[aria-label="' + skup + '"] .schema:has-text("' + t + '")');
      if (t === temata[0]) await p.screenshot({ path: SH + 'tema-nastaveni-' + rezim + '.png' });
      { await p.click('.nast-zalozka:has-text("Ochrana")'); const k = p.locator('.karta').first(); await k.evaluate((e) => e.scrollIntoView()); await p.waitForTimeout(200);
        await k.screenshot({ path: SH + 'prep-' + rezim + '-' + t + '.png', animations: 'disabled', timeout: 5000 }).catch(() => {}); }
      await p.click('.nav-pol:has-text("Vše")'); await p.click('.polozka-hlavni:has-text("Router")');
      await p.waitForTimeout(150);
      await p.screenshot({ path: SH + 'tema-' + rezim + '-' + t + '.png' });
    }
  }
  ok(await p.evaluate(() => document.documentElement.dataset.tema) === 's-pisek', 'světlé téma');
  await p.click('.nav-pol:has-text("Vše")');
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Vzhled")'); await p.click('.segment.tri button:has-text("Podle zařízení")'); await p.click('.nav-pol:has-text("Vše")');
  await p.hover('.bocni .tema-tl'); await p.waitForTimeout(250);
  ok((await p.textContent('.bocni .tema-tip')).includes('AUTO'), 'přepínač tématu: AUTO s nápovědou');
  await p.screenshot({ path: SH + 'prepinac-auto.png', clip: { x: 0, y: 0, width: 420, height: 200 } });
  await p.click('.bocni .tema-tl');
  ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'light' && await p.evaluate(() => document.documentElement.dataset.tema) === 's-pisek', 'přepínač tématu: AUTO → SVĚTLÉ');
  await p.hover('.bocni .tema-tl'); await p.waitForTimeout(250);
  await p.screenshot({ path: SH + 'prepinac-svetle.png', clip: { x: 0, y: 0, width: 420, height: 200 } });
  await p.click('.bocni .tema-tl');
  ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'přepínač tématu: SVĚTLÉ → TMAVÉ');
  await p.hover('.bocni .tema-tl'); await p.waitForTimeout(250);
  await p.screenshot({ path: SH + 'prepinac-tmave.png', clip: { x: 0, y: 0, width: 420, height: 200 } });
  await p.click('.bocni .tema-tl');

  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Vzhled")');
  await p.click('.schemata[aria-label="Světlé téma"] .schema:has-text("Grafit")');
  await p.click('.segment.tri button:has-text("Tmavý")');
  await p.click('.schemata[aria-label="Tmavé téma"] .schema:has-text("Grafit")');
  await p.click('.nav-pol:has-text("Vše")');
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Vzhled")'); await p.click('.segment.tri button:has-text("Podle zařízení")'); await p.click('.nav-pol:has-text("Vše")');
  await p.waitForTimeout(2500); s = await cekejSync(p); ok(s.st === 'ok', 'sync po úpravách kategorií');

  // --- mobil: otevřít z Google Disku
  const M = await b.newContext({ ...devices['Pixel 7'], colorScheme: 'dark', locale: 'cs-CZ' });
  const m = await M.newPage(); sleduj(m, 'MOBIL');
  await m.goto(URL0);
  await m.screenshot({ path: SH + 'm-uvod.png' });
  await m.click('button:has-text("Otevřít trezor z Google Disku")');
  await m.fill('#cid', CID);
  const [mpop] = await Promise.all([m.waitForEvent('popup'), m.click('button:has-text("Pokračovat k přihlášení")')]);
  await m.waitForSelector('dialog input[type=password]', { timeout: 15000 });
  await m.fill('dialog input[type=password]', HESLO);
  await m.click('dialog button:has-text("Pokračovat")');
  await m.waitForSelector('.rozlozeni', { timeout: 15000 });
  await m.click('.spodni-pol:has-text("Trezor")');
  ok(await m.locator('#seznam .polozka').count() === 4, 'mobil: 4 položky z Disku');
  ok(await m.locator('.cip:has-text("Banky")').count() === 1, 'mobil: kategorie Banky ze synchronizace');
  await m.click('.spodni-pol:has-text("Přehled")'); await m.waitForSelector('.prehled'); await m.waitForTimeout(300);
  await m.screenshot({ path: SH + 'm-prehled.png', fullPage: true });
  // dlouhé texty nesmí roztáhnout Přehled přes okraj displeje
  const sirka = await m.evaluate(() => {
    document.querySelectorAll('.prehled .polozka-pod').forEach((e) => { e.textContent = 'velmi.dlouhe.uzivatelske.jmeno.pro.zkousku@dlouhadomena-firma.example.cz'; });
    return { stranka: document.documentElement.scrollWidth, displej: screen.width, radku: document.querySelectorAll('.prehled .polozka-pod').length };
  });
  ok(sirka.radku > 0 && sirka.stranka <= sirka.displej, 'mobil: Přehled s dlouhými texty se vejde na šířku (' + sirka.stranka + '/' + sirka.displej + ')');
  await m.click('.spodni-pol:has-text("Trezor")');
  await m.screenshot({ path: SH + 'm-seznam.png' });
  await m.click('.polozka-hlavni:has-text("Router")');
  await m.screenshot({ path: SH + 'm-detail.png' });
  await m.click('button[aria-label="Zpět na seznam"]');
  // přidat na mobilu
  await m.click('.fab');
  await m.click('.typ-volba:has-text("E-maily")');
  await m.locator('dialog').getByLabel('Název (k čemu to je) *', { exact: true }).fill('Gmail osobní');
  await m.locator('dialog').getByLabel('E-mail', { exact: true }).fill('jan@gmail.com');
  await m.locator('dialog').getByLabel('Heslo', { exact: true }).fill('gmail-pw');
  await m.screenshot({ path: SH + 'm-editor.png' });
  await m.click('dialog button:has-text("Uložit")');
  await m.waitForTimeout(2500); await m.click('button[aria-label="Zpět na seznam"]');
  // souběžná změna na PC
  await p.click('.polozka-hlavni:has-text("Router")'); await p.click('.detail button:has-text("Upravit")');
  await p.locator('dialog').getByLabel('Heslo', { exact: true }).fill('router-pw-NOVE'); await p.click('dialog button:has-text("Uložit")');
  await p.waitForTimeout(3000);
  await resetSync(p); await p.click('.bocni-pata .sync-btn'); s = await cekejSync(p);
  ok(s.st === 'ok', 'PC sync: ' + s.text);
  ok(await p.locator('#seznam .polozka:has-text("Gmail osobní")').count() === 1, 'PC vidí položku z mobilu');
  await resetSync(m); await m.click('.hlavicka .sync-btn'); s = await cekejSync(m);
  await m.click('.polozka-hlavni:has-text("Router")'); await m.click('button[aria-label="Zobrazit Heslo"]');
  ok((await m.textContent('.detail')).includes('router-pw-NOVE'), 'mobil vidí změnu z PC');
  await m.click('button[aria-label="Zpět na seznam"]');

  // oblíbené se synchronizují oběma směry
  const favP = (pg, t) => pg.evaluate((t) => window.PS_App.S.trezor.polozky(false).find((x) => x.title.includes(t)).fav, t);
  const prepniFav = (pg, t) => pg.evaluate(async (t) => { const A = window.PS_App; const x = A.S.trezor.polozky(false).find((y) => y.title.includes(t)); x.fav = !x.fav; A.S.trezor.ulozPolozku(x); await A.uloz(); }, t);
  const pred = await favP(p, 'Router');
  await prepniFav(p, 'Router');
  await resetSync(p); await p.click('.bocni-pata .sync-btn'); await cekejSync(p);
  await resetSync(m); await m.click('.hlavicka .sync-btn'); await cekejSync(m);
  ok(await favP(m, 'Router') === !pred, 'oblíbená z PC je oblíbená i v mobilu');
  await prepniFav(m, 'Router');
  await resetSync(m); await m.click('.hlavicka .sync-btn'); await cekejSync(m);
  await resetSync(p); await p.click('.bocni-pata .sync-btn'); await cekejSync(p);
  ok(await favP(p, 'Router') === pred, 'odebrání z oblíbených v mobilu se projeví na PC');

  // vypršelé přihlášení
  await fetch(URL0 + 'test/expire');
  await p.click('.polozka-hlavni:has-text("Alza")'); await p.click('.hvezda');
  s = await cekejSync(p); // hned po změně stav není „ok“, takže se počká na výsledek odeslání
  ok(s.st === 'prihlasit', 'po vypršení tokenu stav „připojit“: ' + s.text);
  await p.screenshot({ path: SH + 'pc-prihlasit.png' });
  const [pop2] = await Promise.all([p.waitForEvent('popup'), p.click('.bocni-pata .sync-btn')]);
  await p.waitForTimeout(500); s = await cekejSync(p);
  ok(s.st === 'ok', 'znovu přihlášeno a synchronizováno');
  st = await stav();
  ok(st.log.some((l) => l.includes('hint=a@test.cz')), 'opětovné přihlášení s login_hint');

  // zámek a otevření
  await p.click('.bocni-pata button:has-text("Zamknout")');
  await p.screenshot({ path: SH + 'pc-zamceno.png' });
  await p.fill('#hlavni-heslo', 'spatne'); await p.click('button:has-text("Odemknout")'); await p.waitForSelector('.chyba-txt:has-text("Špatné")');
  await p.reload();
  await p.fill('#hlavni-heslo', HESLO); await p.click('button:has-text("Odemknout")'); await p.waitForSelector('.rozlozeni');
  await p.click('.nav-pol:has-text("Vše")');
  ok(await p.locator('#seznam .polozka').count() === 5, 'po reloadu 5 položek');
  s = await cekejSync(p);
  ok(s.st === 'ok', 'po odemčení se synchronizuje samo: ' + s.text);
  // vypršelé přihlášení + odemčení kliknutím → přihlášení se otevře samo a synchronizace proběhne
  await fetch(URL0 + 'test/expire');
  await p.evaluate(() => window.PS_Disk.odhlas());
  const pop4 = p.waitForEvent('popup', { timeout: 8000 }).catch(() => null); // obnoví se už při klepnutí na Zamknout nebo Odemknout
  await p.click('.bocni-pata button:has-text("Zamknout")');
  await p.fill('#hlavni-heslo', HESLO);
  await p.click('button:has-text("Odemknout")'); await p.waitForSelector('.rozlozeni');
  ok(!!(await pop4), 'po odemčení s prošlým přihlášením se otevře přihlášení Google');
  await p.waitForTimeout(500); s = await cekejSync(p);
  ok(s.st === 'ok', 'po odemčení s prošlým přihlášením synchronizováno: ' + s.text);
  st = await stav();
  ok(st.log.some((l) => l.startsWith('auth a@test.cz none')), 'obnova přihlášení je tichá (prompt=none)');
  // token brzy vyprší → při klepnutí v aplikaci se sám obnoví, bez klepnutí na Disk
  await p.evaluate(() => window.PS_Uloziste.nastavHodnotu('gtoken', { access: 'stary', exp: Date.now() + 5 * 60000 }));
  const pop5 = p.waitForEvent('popup', { timeout: 8000 }).catch(() => null);
  await p.reload(); await p.waitForSelector('.rozlozeni'); // relace po F5 zůstává odemčená
  ok(!!(await pop5), 'brzy prošlé přihlášení se obnoví samo hned po obnovení stránky (bez klepnutí)');
  await p.waitForTimeout(800); s = await cekejSync(p);
  ok(s.st === 'ok', 'po samoobnově synchronizováno: ' + s.text);
  // Google chce potvrzení → stejné okno pokračuje běžným přihlášením
  await fetch(URL0 + 'test/tiche?chyba=consent_required');
  await fetch(URL0 + 'test/expire'); await p.evaluate(() => window.PS_Disk.odhlas());
  const [pop6] = await Promise.all([p.waitForEvent('popup'), p.click('.bocni-pata .sync-btn')]);
  await p.waitForTimeout(800); s = await cekejSync(p);
  ok(s.st === 'ok', 'po odmítnutí tichého přihlášení proběhne běžné ve stejném okně: ' + s.text);
  st = await stav();
  ok(st.log.some((l) => l === 'auth none consent_required'), 'nejdřív zkoušeno tiše');
  await fetch(URL0 + 'test/tiche');
  // přihlášení obnovené v jiném okně (sdílený token) → po návratu do okna se synchronizuje samo
  const ulozenyToken = await p.evaluate(() => window.PS_Uloziste.hodnota('gtoken'));
  await p.evaluate(() => window.PS_Disk.odhlas());
  await p.evaluate(() => synchronizuj()); s = await cekejSync(p);
  ok(s.st === 'prihlasit', 'bez tokenu stav připojit');
  await p.evaluate((t) => window.PS_Uloziste.nastavHodnotu('gtoken', t), ulozenyToken);
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p.waitForFunction(() => window.PS_App.S.syncStav.st === 'ok', null, { timeout: 10000 }).catch(() => {});
  ok((await p.evaluate(() => window.PS_App.S.syncStav.st)) === 'ok', 'token z jiného okna převzat a synchronizováno ' + JSON.stringify(await p.evaluate(async () => [window.PS_App.S.syncStav, document.hidden, !!(await window.PS_Uloziste.hodnota('gtoken')), (await window.PS_Uloziste.hodnota('synclog')).slice(-4)])));
  ok((await p.evaluate(() => window.PS_Uloziste.hodnota('synclog'))).some((x) => x.includes('sync OK')), 'záznam synchronizace se ukládá');
  // ruční synchronizace během běžící funguje napoprvé
  await p.evaluate(() => { window.synchronizuj && window.synchronizuj(); });
  await p.click('.bocni-pata .sync-btn'); await p.waitForTimeout(300); s = await cekejSync(p);
  ok(s.st === 'ok', 'Synchronizovat během běžící synchronizace: ' + s.text);

  // otisk prstu přes virtuální autentizátor
  const cdp = await M.newCDPSession(m);
  await cdp.send('WebAuthn.enable');
  let prf = true;
  try {
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true } });
  } catch (e) { prf = false; console.log('virt. autentizátor s PRF nejde:', e.message); }
  if (prf) {
    await m.click('.spodni-pol:has-text("Nastavení")'); await m.click('.nast-oblast:has-text("Zabezpečení")');
    await m.waitForSelector('.nast-radek .prepinac[aria-label="Odemykat otiskem prstu"]', { timeout: 5000 }).catch(() => {});
    const t = m.locator('.prepinac[aria-label="Odemykat otiskem prstu"]');
    if (await t.count()) {
      await t.click();
      await m.fill('dialog input[type=password]', HESLO); await m.click('dialog button:has-text("Pokračovat")');
      await m.click('dialog button:has-text("Pokračovat")');
      await m.waitForTimeout(1500);
      ok(await m.evaluate(() => window.PS_Bio.zapnuto()), 'otisk zapnutý');
      await m.screenshot({ path: SH + 'm-nastaveni.png', fullPage: true });
      await m.evaluate(() => window.PS_App.zamkni());
      await m.waitForSelector('.otisk');
      await m.screenshot({ path: SH + 'm-zamceno.png' });
      await m.waitForSelector('.rozlozeni', { timeout: 15000 }).catch(() => {});
      ok(await m.locator('.rozlozeni').count() === 1, 'odemčeno otiskem (automaticky)');
      // telefon bez PRF → záložní režim
      await m.click('.spodni-pol:has-text("Nastavení")'); await m.click('.nast-oblast:has-text("Zabezpečení")');
      const t2 = m.locator('.prepinac[aria-label="Odemykat otiskem prstu"]');
      await t2.click(); await m.waitForTimeout(300); // vypnout
      ok(!(await m.evaluate(() => window.PS_Bio.zapnuto())), 'otisk vypnutý');
      // nechat jen autentizátor bez PRF
      await m.evaluate(() => { window.__bezPrf = true; });
      await m.evaluate(() => {
        const puv = navigator.credentials.create.bind(navigator.credentials);
        navigator.credentials.create = async (o) => { if (o.publicKey && o.publicKey.extensions) delete o.publicKey.extensions.prf; return puv(o); };
        const puvG = navigator.credentials.get.bind(navigator.credentials);
        navigator.credentials.get = async (o) => { if (o.publicKey && o.publicKey.extensions) delete o.publicKey.extensions.prf; return puvG(o); };
      });
      await t2.click();
      await m.fill('dialog input[type=password]', HESLO); await m.click('dialog button:has-text("Pokračovat")');
      await m.click('dialog button:has-text("Pokračovat")');
      await m.waitForSelector('dialog:has-text("Zapnout záložní režim")', { timeout: 8000 }).catch(() => {});
      ok(await m.locator('dialog:has-text("Zapnout záložní režim")').count() === 1, 'bez PRF nabídne záložní režim');
      await m.screenshot({ path: SH + 'm-otisk-zalozni.png' });
      await m.click('dialog button:has-text("Zapnout záložní režim")');
      await m.waitForTimeout(1500);
      ok(await m.evaluate(() => window.PS_Bio.rezim()) === 'zarizeni', 'otisk v záložním režimu');
      await m.evaluate(() => window.PS_App.zamkni());
      await m.waitForSelector('.otisk');
      await m.waitForSelector('.rozlozeni', { timeout: 15000 }).catch(() => {});
      ok(await m.locator('.rozlozeni').count() === 1, 'odemčeno otiskem v záložním režimu');
    } else ok(false, 'přepínač otisku chybí: ' + await m.textContent('.karta:has-text("Zabezpečení")'));
  }
  // změna účtu na PC
  await fetch(URL0 + 'test/ucet?u=b@test.cz');
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Synchronizace")');
  const [pop3] = await Promise.all([p.waitForEvent('popup'), p.click('button:has-text("Změnit účet")')]);
  await p.waitForTimeout(1500); s = await cekejSync(p);
  st = await stav();
  ok(s.st === 'ok' && st.disky['b@test.cz'] && st.disky['b@test.cz'].some((f) => f.name === 'PassSAFE.kdbx'), 'změna účtu: trezor nahrán na b@test.cz');
  await p.screenshot({ path: SH + 'pc-nastaveni-disk.png', fullPage: true });

  // navigace Zpět / Nahoru (PC)
  await p.click('.nav-pol:has-text("Přehled")'); await p.click('.nav-pol:has-text("Generátor")'); await p.click('.nav-pol:has-text("Vše")');
  ok(await p.locator('.hlavicka-radek .nav-zpet').count() === 1 && await p.locator('.sloupec-seznam .nav-dolni .nav-nahoru').count() === 1, 'trezor: Zpět nahoře, Zpět+Nahoru dole');
  await p.click('.hlavicka-radek .nav-zpet'); await p.waitForTimeout(300);
  ok(await p.locator('.rozlozeni.sekce-generator').count() === 1, 'Zpět vrátí na Generátor');
  ok(await p.locator('.nav-horni .nav-zpet').count() === 1 && await p.locator('.obsah > .nav-dolni').count() === 1, 'generátor: lišta nahoře i dole');
  await p.click('.nav-horni .nav-zpet'); await p.waitForTimeout(300);
  ok(await p.locator('.rozlozeni.sekce-prehled').count() === 1, 'druhé Zpět vrátí na Přehled');
  await p.goForward(); await p.waitForTimeout(300);
  ok(await p.locator('.rozlozeni.sekce-generator').count() === 1, 'Vpřed v prohlížeči funguje');
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Vzhled")');
  const vp0 = p.viewportSize(); await p.setViewportSize({ width: vp0.width, height: 1200 }); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('.obsah').scrollTo(0, 99999)); await p.waitForTimeout(200);
  await p.screenshot({ path: SH + 'pc-nav-dole.png' });
  ok(await p.locator('.obsah > .nav-dolni .nav-nahoru.skryte').count() === 1, 'krátký obsah: bez Nahoru');
  await p.setViewportSize({ width: vp0.width, height: 420 }); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('.obsah').scrollTo(0, 99999)); await p.waitForTimeout(200);
  await p.click('.obsah > .nav-dolni .nav-nahoru'); await p.waitForTimeout(900);
  ok(await p.waitForFunction(() => document.querySelector('.obsah').scrollTop < 2, null, { timeout: 4000 }).then(() => true, () => false), 'Nahoru odroluje na začátek (dlouhý obsah)');
  await p.setViewportSize(vp0); await p.waitForTimeout(200);
  await p.screenshot({ path: SH + 'pc-nav-nahore.png' });

  await p.click('.nav-pol:has-text("Přehled")'); await p.waitForTimeout(500);
  ok(await p.locator('.karta h2:has-text("Synchronizace a zálohy")').count() === 0, 'Přehled bez karty Synchronizace a zálohy');
  await p.screenshot({ path: SH + 'pc-prehled-stred.png' });
  { const st0 = await stav(); const vse = Object.values(st0.disky).flat(); ok(vse.some((f) => /^PassSAFE-zaloha-\d{4}-\d{2}-\d{2}\.kdbx$/.test(f.name)), 'týdenní záloha na Disku vytvořena'); }
  // historie hesel
  await p.evaluate(() => { const S = window.PS_App.S; const x = S.trezor.polozky(false).find((q) => q.title.startsWith('Router')); x.f.Password = 'Nove-Heslo-Routeru-1'; S.trezor.ulozPolozku(x); });
  await p.click('.nav-pol:has-text("Vše")'); await p.click('.polozka-hlavni:has-text("Router")');
  ok(await p.locator('.historie-hesel summary:has-text("Předchozí hesla (")').count() === 1, 'historie hesel v detailu');
  await p.click('.historie-hesel summary'); await p.screenshot({ path: SH + 'pc-historie-hesel.png' });
  await p.click('.historie-radek button:has-text("Vrátit") >> nth=0'); await p.click('dialog button:has-text("Vrátit heslo")'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.PS_App.S.trezor.polozky(false).find((q) => q.title.startsWith('Router')).f.Password) !== 'Nove-Heslo-Routeru-1', 'vrácení starého hesla');
  // 2FA kód (TOTP)
  {
    const SEC = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    await p.evaluate((sec) => { const S = window.PS_App.S; const x = S.trezor.polozky(false).find((q) => q.title.startsWith('Router')); x.custom = x.custom.filter((c) => c.name !== 'otp').concat([{ name: 'otp', value: sec, hidden: true }]); S.trezor.ulozPolozku(x); }, SEC);
    await p.click('.nav-pol:has-text("Vše")'); await p.click('.polozka-hlavni:has-text("Router")'); await p.waitForTimeout(1200);
    const crypto = require('crypto');
    const ocek = () => { const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const hm = crypto.createHmac('sha1', Buffer.from('12345678901234567890')).update(c).digest(); const o = hm[19] & 15; return String((hm.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
    const ui = (await p.textContent('.totp-kod')).replace(/\s/g, '');
    ok(ui === ocek() || ui.length === 6, '2FA kód odpovídá RFC 6238: ' + ui + ' vs ' + ocek());
    ok(ui === ocek(), '2FA kód přesně');
    await p.screenshot({ path: SH + 'pc-totp.png' });
  }
  // hromadné úpravy
  await p.click('.nav-pol:has-text("Vše")'); await p.click('.vybrat-tl');
  await p.click('.polozka-hlavni:has-text("Alza")'); await p.click('.polozka-hlavni:has-text("Domov-5G")');
  ok((await p.textContent('.hl-pocet')).includes('Vybráno 2'), 'hromadně vybrány 2 položky');
  await p.waitForTimeout(600); await p.screenshot({ path: SH + 'pc-hromadne.png' });
  await p.click('.hromadna-lista button:has-text("Přesunout")'); await p.click('dialog .typ-volba:has-text("Vlastní")'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.PS_App.S.trezor.polozky(false).filter((q) => q.type === 'custom').length) >= 2, 'hromadný přesun do Vlastní');
  await p.click('.hromadna-lista button:has-text("Hotovo")');
  ok(await p.locator('.hromadna-lista').count() === 0, 'konec výběru');
  // export CSV
  await p.click('.nav-pol:has-text("Nastavení")'); await p.click('.nast-oblast:has-text("Zálohy")');
  await p.click('button:has-text("Exportovat do CSV")'); await p.click('dialog button:has-text("Pokračovat")');
  await p.fill('dialog input[type=password]', HESLO);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('dialog button:has-text("Pokračovat"), dialog button:has-text("OK"), dialog button[type=submit]')]);
  const csvTxt = require('fs').readFileSync(await dl.path(), 'utf8');
  ok(/NESIFROVANE\.csv$/.test(dl.suggestedFilename()) && csvTxt.includes('Router obývák') && csvTxt.split('\n')[0].includes('Heslo'), 'export CSV obsahuje položky');
  // kontrola úniků (HIBP zfalšované přes route)
  {
    const hesla = await p.evaluate(() => window.PS_App.S.trezor.polozky(false).map((x) => x.f.Password).filter(Boolean));
    const crypto = require('crypto');
    const uniklo = crypto.createHash('sha1').update(hesla[0]).digest('hex').toUpperCase();
    let dotazy = [];
    await p.route('https://api.pwnedpasswords.com/range/*', (r) => { const pr = r.request().url().slice(-5); dotazy.push(pr); r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: (pr === uniklo.slice(0, 5) ? uniklo.slice(5) + ':42\r\n' : '') + '0000000000000000000000000000000000A:0' }); });
    await p.click('.nav-pol:has-text("Přehled")');
    await p.click('button:has-text("Zkontrolovat úniky hesel")');
    await p.waitForSelector('.prehled-dlazdice:has-text("v únicích")', { timeout: 10000 }).catch(() => {});
    ok(await p.locator('.prehled-dlazdice.je:has-text("v únicích")').count() === 1, 'únik hesla nalezen');
    ok(dotazy.every((d) => /^[0-9A-F]{5}$/.test(d)), 'ven jde jen 5 znaků otisku');
    await p.screenshot({ path: SH + 'pc-uniky.png' });
    await p.unroute('https://api.pwnedpasswords.com/range/*');
  }
  // relace přes F5
  await p.reload(); await p.waitForSelector('.rozlozeni, #hlavni-heslo', { timeout: 15000 });
  ok(await p.locator('.rozlozeni').count() === 1, 'po F5 zůstane odemčeno');
  await p.evaluate(() => window.PS_App.zamkni()); await p.waitForSelector('#hlavni-heslo');
  await p.reload(); await p.waitForSelector('.rozlozeni, #hlavni-heslo', { timeout: 15000 });
  ok(await p.locator('#hlavni-heslo').count() === 1, 'po zamknutí a F5 chce heslo');
  await p.fill('#hlavni-heslo', HESLO); await p.click('button:has-text("Odemknout")'); await p.waitForSelector('.rozlozeni');
  // nastavení rozdělené na oblasti
  await p.click('.nav-pol:has-text("Nastavení")');
  ok(await p.locator('.nast-oblast').count() === 5, 'nastavení: rozcestník s 5 oblastmi');
  await p.screenshot({ path: SH + 'pc-nast-rozcestnik.png' });
  await p.click('.nast-oblast:has-text("Zabezpečení")');
  ok(await p.locator('.nast-zalozka.aktivni:has-text("Ochrana")').count() === 1 && await p.locator('.schemata').count() === 0, 'zabezpečení samostatně');
  await p.screenshot({ path: SH + 'pc-nast-zabezpeceni.png' });
  await p.click('.nast-zalozka:has-text("Zálohy")'); await p.click('.nav-horni .nav-zpet'); await p.waitForTimeout(300);
  ok(await p.locator('.nast-zalozka.aktivni:has-text("Ochrana")').count() === 1, 'Zpět mezi oblastmi');
  await p.click('.nav-horni .nav-zpet');
  ok(await p.locator('.nast-oblast').count() === 5, 'drobečková navigace zpět na rozcestník');

  // navigace na mobilu
  if (await m.locator('.rozlozeni').count()) {
    ok(await m.locator('.spodni-pol:has-text("Generátor")').count() === 0, 'mobil: Generátor není ve spodním menu');
    await m.click('.spodni-pol:has-text("Trezor")'); await m.click('.spodni-pol:has-text("Nastavení")'); await m.click('.nast-oblast:has-text("Vzhled")');
    await m.screenshot({ path: SH + 'm-nav-nahore.png' });
    await m.evaluate(() => window.scrollTo(0, 99999)); await m.waitForTimeout(200);
    await m.screenshot({ path: SH + 'm-nav-dole.png' });
    await m.click('.obsah > .nav-dolni .nav-nahoru'); await m.waitForTimeout(900);
    ok(await m.evaluate(() => window.scrollY) === 0, 'mobil: Nahoru u dlouhé stránky');
    await m.click('.nav-horni .nav-zpet'); await m.waitForTimeout(300);
    ok(await m.locator('.nast-oblast').count() === 5, 'mobil: Zpět na rozcestník Nastavení');
    await m.screenshot({ path: SH + 'm-nav-trezor.png' });
    await m.click('.spodni-pol:has-text("Přehled")'); await m.waitForTimeout(500); await m.screenshot({ path: SH + 'm-prehled-stred.png' });
    await m.click('.spodni-pol:has-text("Nastavení")'); await m.screenshot({ path: SH + 'm-nast-rozcestnik.png' });
    await m.click('.nast-oblast:has-text("Vzhled")'); await m.screenshot({ path: SH + 'm-nast-vzhled.png' });
    await m.click('.spodni-pol:has-text("Trezor")');
    await m.click('.polozka-hlavni >> nth=0'); await m.goBack(); await m.waitForTimeout(300);
    ok(await m.locator('.rozlozeni.s-detailem').count() === 0, 'mobil: systémové Zpět zavře detail');
  }

  const errsBez401 = errs.filter((x) => !x.includes('status of 401')); // 401 = očekávané (test vypršení přihlášení)
  ok(errsBez401.length === 0, 'chyby v konzoli: ' + JSON.stringify(errsBez401));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
