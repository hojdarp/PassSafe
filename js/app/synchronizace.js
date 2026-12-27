/* PassSAFE – Automatický zámek, ukládání, přihlášení ke Google Disku a synchronizace.
   Soubory js/app/*.js sdílejí jeden prostor jmen (běžné skripty, načítané v pořadí z index.html). */
'use strict';

// ------------------------------------------------------------ automatický zámek
// Zamyká se jen po nastavené nečinnosti. Přepnutí do jiného okna nebo aplikace časovač nezastaví ani nezkrátí
// (pokud si uživatel nezapne „Zamknout hned při přepnutí“). Termín se hlídá i po návratu, protože v pozadí
// prohlížeč časovače brzdí.
let zamekTimer = null, zamekTermin = 0;
function restartZamku() {
  clearTimeout(zamekTimer);
  zamekTermin = 0;
  if (!S.trezor) return;
  const m = S.nastaveni.zamekMin;
  if (m > 0) {
    zamekTermin = Date.now() + m * 60000;
    zamekTimer = setTimeout(() => zamkni(L('Trezor se zamkl po nečinnosti')), m * 60000);
  }
  prodluzRelaci();
}
['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach((ev) => window.addEventListener(ev, restartZamku, { passive: true }));
// skryto = jiné okno/karta (web) nebo aplikace v pozadí (mobilní aplikace: událost „pause“ z Capacitoru)
let naPozadi = false;
function zmenaViditelnosti(skryto) {
  naPozadi = skryto;
  if (!S.trezor || S.venku) return;
  if (skryto) {
    if (S.nastaveni.zamykatHned) S.ukladani.finally(() => { if (naPozadi && !S.venku) zamkni(); });
  } else if (zamekTermin && Date.now() >= zamekTermin) {
    zamkni(L('Trezor se zamkl po nečinnosti'));
  }
}
document.addEventListener('visibilitychange', () => zmenaViditelnosti(document.hidden));
document.addEventListener('pause', () => zmenaViditelnosti(true));
document.addEventListener('resume', () => zmenaViditelnosti(false));
// během přihlášení Google nebo přiložení prstu se aplikace na chvíli skryje – to není důvod zamykat
async function venku(fn) {
  S.venku++;
  try { return await fn(); } finally { setTimeout(() => { S.venku = Math.max(0, S.venku - 1); }, 1500); }
}

async function zamkni(zprava) {
  await S.ukladani.catch(() => {});
  if (syncZapnuto() && S.sync.spinavy && await Disk.maToken()) {
    await Promise.race([synchronizuj({ tiche: true }), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
  }
  clearTimeout(syncTimer);
  clearTimeout(zamekTimer);
  vymazRelaci();
  S.uniky = null; S.vyber = null; S.genHistorie = null; S.syncStav = null;
  S.trezor = null;
  S.vybrana = null;
  S.filtr = { typ: 'vse', stitek: null, fav: false, q: '', problem: null };
  S.sekce = 'prehled';
  S.navKlic = null; S.navHloubka = 0;
  // zavřít (ne jen odebrat), aby čekající dotazy dostaly odpověď „zrušeno“ a nic nezůstalo viset
  document.querySelectorAll('dialog').forEach((d) => { if (d.open) d.close(); d.remove(); });
  S.zamykani = true;
  await obrazovkaZamceno(zprava);
  S.zamykani = false;
}

// ------------------------------------------------------------ ukládání
const textJineOkno = () => L('Trezor se změnil v jiném okně (jiné heslo nebo jiný trezor). Zamkni ho a znovu odemkni.');

// Stejný trezor může být otevřený ve dvou oknech a obě ukládají na jedno místo. Když od našeho posledního
// uložení zapsalo jiné okno, jeho změny se nejdřív sloučí sem, aby je další uložení nepřepsalo.
// trezor.zaklad = čas uložené verze, ze které tohle okno vychází; bez něj jde o nový nebo nahrazený trezor.
async function prevezmiZJinehoOkna(trezor) {
  const z = await U.nactiTrezor();
  if (syncZapnuto() && !S.sync.spinavy && (await U.syncStav()).spinavy) S.sync = Object.assign({}, S.sync, { spinavy: true });
  if (!z || !trezor.zaklad || z.cas === trezor.zaklad) return;
  try {
    await trezor.slouc(z.bytes);
  } catch (e) {
    if (e.message !== 'SPATNE_HESLO' && e.message !== 'JINY_TREZOR') throw e;
    trezor.jineOkno = true;
    throw new Error('JINE_OKNO');
  }
  trezor.zaklad = z.cas;
  S.zmeny = (S.zmeny || 0) + 1;
  trezor.nactiKategorie();
  if (S.trezor === trezor && !document.querySelector('dialog[open]')) vykresli();
}
// totéž před synchronizací, ve frontě s ukládáním
function dozenOkna(trezor) {
  const pr = S.ukladani.catch(() => {}).then(() => prevezmiZJinehoOkna(trezor));
  S.ukladani = pr.catch(() => {});
  return pr;
}

// uloží trezor, jen když mezitím nezapsalo jiné okno; jinak sloučí a zkusí to znovu
async function zapisTrezor(trezor) {
  for (;;) {
    try { await prevezmiZJinehoOkna(trezor); } catch (e) {
      if (e.message !== 'JINE_OKNO') throw e;
      await U.zamek(async () => U.ulozTrezor(await trezor.uloz(), true));
      throw new Error(textJineOkno() + ' ' + L('Tvoje změna je v Historii verzí.'));
    }
    const bytes = await trezor.uloz();
    const hotovo = await U.zamek(async () => {
      const z = await U.nactiTrezor();
      if (z && trezor.zaklad && z.cas !== trezor.zaklad) return false;
      // značka „čeká na odeslání“ musí být zapsaná dřív než změna: kdyby se aplikace teď zavřela, odešle se příště
      if (syncZapnuto() && S.sync.spinavy) await ulozSync({ spinavy: true });
      S.ulozeno = trezor.zaklad = (await U.ulozTrezor(bytes)).cas;
      return true;
    });
    if (hotovo) return bytes;
  }
}

function uloz(zeSync) {
  if (!zeSync) {
    S.zmeny = (S.zmeny || 0) + 1;
    if (syncZapnuto()) {
      S.sync = Object.assign({}, S.sync, { spinavy: true });
      if (S.syncStav && S.syncStav.st === 'ok') stavSync('ceka', L('Změny čekají na odeslání'));
    }
  }
  S.ukladani = S.ukladani.catch(() => {}).then(async () => {
    nastavStav('uklada');
    const bytes = await zapisTrezor(S.trezor);
    let soubor = false;
    try { soubor = await U.zapisDoSouboru(bytes); } catch (e) { console.warn(e); }
    nastavStav(soubor ? 'soubor' : 'ok');
    if (!zeSync) naplanujSync();
  }).catch((e) => {
    console.error(e);
    nastavStav('chyba');
    toast(L('Uložení se nepodařilo: ') + e.message, 'chyba');
  });
  return S.ukladani;
}

function nastavStav(st) {
  const el = $('#stav-ulozeni');
  if (!el) return;
  const t = {
    uklada: L('Ukládám…'),
    ok: L('Uloženo ') + cas(S.ulozeno),
    soubor: L('Uloženo i do souboru ') + cas(S.ulozeno),
    chyba: L('Chyba ukládání')
  }[st];
  el.textContent = t || '';
  el.className = 'stav ' + st;
}

// ------------------------------------------------------------ Google Disk: přihlášení
const maClientId = () => !!CFG.googleClientId;

function textChybyGoogle(e) {
  return {
    OKNO_ZABLOKOVANO: L('Prohlížeč zablokoval přihlašovací okno. Povol pro PassSAFE vyskakovací okna a zkus to znovu.'),
    CHYBI_CLIENT_ID: L('Chybí ID klienta Google. Doplň ho v Nastavení → Google Disk.'),
    ZAMITNUTO: L('Přihlášení k Googlu bylo zrušeno.'),
    CHYBI_OPRAVNENI: L('Bez povolení přístupu k souborům na Disku to nepůjde. Při přihlášení přístup povol.'),
    OKNO_ZAVRENO: L('Přihlašovací okno se zavřelo dřív, než přihlášení skončilo.'),
    VYPRSELO: L('Přihlášení trvalo příliš dlouho, zkus to znovu.'),
    NEDOSTUPNE: L('Google Disk není dostupný. Jsi připojený k internetu?'),
    PRIHLASENI: L('Přihlášení ke Googlu vypršelo, přihlas se znovu.'),
    SPATNE_HESLO: L('Špatné hlavní heslo.'),
    NENI_KDBX: L('Soubor na Disku není trezor KeePass.')
  }[e.message] || e.message;
}

// Musí se volat přímo z kliknutí (okno se otevírá hned, jinak ho prohlížeč zablokuje).
function prihlasGoogle(o) {
  S.venku++;
  const pr = Disk.prihlas(o);
  return pr.finally(() => setTimeout(() => { S.venku = Math.max(0, S.venku - 1); }, 1500));
}

// Web: přihlášení Google platí jen hodinu. Když brzy vyprší (nebo už vypršelo), obnoví se samo při
// nejbližším klepnutí v aplikaci – okno se otevře a bez otázek hned zavře (u známého účtu).
let posledniObnova = 0;
function obnovGoogleSamo(e) {
  if (window.PS_Nativ || !syncZapnuto() || !S.sync.ucet || !maClientId()) return;
  const odpojeno = !!(S.syncStav && S.syncStav.st === 'prihlasit');
  if (Disk.prihlasuje() || (Disk.tokenTed(10 * 60000) && !odpojeno) || Date.now() - posledniObnova < 60000) return;
  const t = e.target;
  if (e.type === 'click' && t && t.closest && t.closest('input, textarea, select, label')) return; // nerušit psaní
  posledniObnova = Date.now();
  prihlasGoogle({ hint: S.sync.ucet, tichy: true }).then(syncPoPrihlaseni).catch(() => {});
}
// po získání přihlášení hned dohnat, co čeká (stav „připojit“ nebo neuložené změny)
function syncPoPrihlaseni() {
  if (S.trezor && syncZapnuto() && ((S.syncStav && S.syncStav.st === 'prihlasit') || S.sync.spinavy)) synchronizuj().catch(() => {});
}
document.addEventListener('click', (e) => { zablokovano = false; obnovGoogleSamo(e); }, true);
document.addEventListener('submit', (e) => { zablokovano = false; obnovGoogleSamo(e); }, true);

// Bez klepnutí (po odemčení otiskem nebo obnovením stránky, při návratu do okna, chvíli před vypršením):
// prohlížeč okno přihlášení pustí, jen když má PassSAFE povolená vyskakovací okna. Jinak se počká na klepnutí.
let zablokovano = false, tipUkazan = false;
async function obnovGoogleBezKliku(duvod) {
  // mobilní aplikace: přihlášení přes účet v telefonu jde i bez klepnutí (u známého účtu bez otázek)
  if (zablokovano || document.hidden || !S.trezor || !syncZapnuto() || !S.sync.ucet || !maClientId()) return false;
  if (Disk.prihlasuje() || Date.now() - posledniObnova < 60000) return false;
  if (await Disk.maToken() && Disk.tokenTed(5 * 60000)) return false;
  posledniObnova = Date.now();
  Disk.zaznam('obnova bez klepnutí: ' + duvod);
  try {
    await prihlasGoogle({ hint: S.sync.ucet, tichy: true });
    syncPoPrihlaseni();
    return true;
  } catch (e) {
    if (e.message === 'OKNO_ZABLOKOVANO') {
      zablokovano = true;
      if (!tipUkazan) { tipUkazan = true; toast(L('Tip: povol pro PassSAFE vyskakovací okna a Google Disk se bude připojovat úplně sám'), 'info'); }
    }
    return false;
  }
}
setInterval(() => { obnovGoogleBezKliku('před vypršením'); }, 60000);
// návrat do okna: přihlášení mohlo obnovit jiné okno PassSAFE (token je sdílený) → dohnat synchronizaci
async function poNavratu() {
  if (document.hidden || !S.trezor || !syncZapnuto()) return;
  if (await obnovGoogleBezKliku('návrat do okna')) return;
  if (S.syncStav && S.syncStav.st === 'prihlasit' && await Disk.maToken()) synchronizuj().catch(() => {});
}
window.addEventListener('focus', poNavratu);
document.addEventListener('visibilitychange', poNavratu);

// když chybí ID klienta, nejdřív se na něj zeptá; pokračování spustí kliknutím na tlačítko v dialogu
function sClientId(pokracuj) {
  if (maClientId()) return pokracuj();
  const inp = h('input', { class: 'inp mono', id: 'cid', placeholder: L('….apps.googleusercontent.com'), spellcheck: 'false', autocomplete: 'off' });
  const chyba = h('p', { class: 'chyba-txt' });
  const d = dialog(h('form', {
    class: 'dlg-telo', onsubmit: (e) => {
      e.preventDefault();
      const v = inp.value.trim();
      if (!/\.apps\.googleusercontent\.com$/.test(v)) { chyba.textContent = L('ID klienta končí na .apps.googleusercontent.com'); return; }
      CFG.googleClientId = v;
      S.nastaveni.googleClientId = v;
      U.ulozNastaveni(S.nastaveni);
      d.close();
      pokracuj();
    }
  }, h('h2', null, L('ID klienta Google')),
  h('p', { class: 'drobne' }, L('Aplikace se ke Google Disku přihlašuje přes tvůj vlastní projekt v Google Cloud. Vlož jeho ID klienta (typ Webová aplikace).')),
  inp, chyba,
  h('div', { class: 'akce' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, L('Zrušit')),
    h('button', { type: 'submit', class: 'btn primarni' }, L('Pokračovat k přihlášení')))));
  inp.focus();
}

// ------------------------------------------------------------ synchronizace s Google Diskem
let syncTimer = null, syncBezi = null, syncZacatek = 0, syncTrezor = null;
const syncZapnuto = () => !!(S.sync && S.sync.zapnuto);

async function ulozSync(zmena) {
  S.sync = zmena === null ? {} : Object.assign({}, S.sync, zmena);
  obnovStit();
  await U.ulozSyncStav(S.sync, !!zmena && !('spinavy' in zmena));
}

// Po odeslání na Disk: hotovo je, jen když mezitím nepřibyla změna tady ani v jiném okně.
function potvrdOdeslani(trezor, verze, zmenyPred) {
  return U.zamek(async () => {
    const z = await U.nactiTrezor();
    const jineOkno = !!(z && trezor.zaklad && z.cas !== trezor.zaklad);
    await ulozSync({ verze, spinavy: jineOkno || (S.zmeny || 0) !== zmenyPred, cas: Date.now() });
  });
}

function backend() {
  if (!syncZapnuto()) return null;
  return Disk.backend(async () => S.sync.fileId || null, async (id) => ulozSync({ fileId: id }));
}

function naplanujSync(ms) {
  clearTimeout(syncTimer);
  if (syncZapnuto()) syncTimer = setTimeout(() => synchronizuj().catch(() => {}), ms == null ? 1500 : ms);
}

// před smazáním trezoru nebo odpojením Disku: nechat doběhnout ukládání i synchronizaci, ať po sobě nic nezapíšou
async function uklidniSync() {
  clearTimeout(syncTimer);
  await S.ukladani;
  if (syncBezi) await Promise.race([syncBezi.catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  clearTimeout(syncTimer);
}

const SYNC_IKONA = { nic: 'sync', ok: 'syncOk', bezi: 'sync', offline: 'syncOff', chyba: 'syncErr', prihlasit: 'google' };

function stavSync(st, text) {
  S.syncStav = { st, text };
  document.querySelectorAll('[data-sync]').forEach((el) => {
    el.dataset.sync = st;
    el.title = text;
    el.setAttribute('aria-label', text);
    const t = el.querySelector('.sync-txt');
    if (t) t.textContent = text;
    const i = el.querySelector('.ik');
    if (i) i.replaceWith(ik(SYNC_IKONA[st] || 'sync', 18));
  });
  const k = $('#disk-stav');
  if (k) k.textContent = popisSync();
  // Přehled: po odeslání změn zmizí i upozornění „Změny čekají na odeslání“
  if (!S.sync.spinavy) document.querySelectorAll('.prehled-upozorneni li[data-cekaji]').forEach((li) => {
    const ul = li.parentNode; li.remove();
    if (ul && !ul.children.length) ul.replaceWith(h('p', { class: 'drobne' }, L('Vše v pořádku, nic nevyžaduje pozornost.')));
  });
  obnovStit();
}

// štít u loga podle synchronizace: zelený = synchronizováno, oranžový = čeká (odesílání, přihlášení, bez připojení),
// červený = chyba nebo data starší než den; bez synchronizace barvu nemá
function barvaStitu() {
  if (!syncZapnuto()) return '';
  const st = S.syncStav ? S.syncStav.st : 'nic';
  if (st === 'chyba') return 'chyba';
  if (S.sync.cas && Date.now() - S.sync.cas > 24 * 3600 * 1000 && st !== 'bezi') return 'chyba';
  if (st === 'ok' && !S.sync.spinavy) return 'ok';
  return 'ceka';
}
const POPIS_STITU = { ok: L('Synchronizováno'), ceka: L('Synchronizace čeká'), chyba: L('Problém se synchronizací nebo stará data') };
function stitSync(vel) {
  const b = barvaStitu();
  return h('span', { class: 'logo-stit', 'data-stav': b, title: POPIS_STITU[b] || '' }, ik('shield', vel));
}
function obnovStit() {
  const b = barvaStitu();
  document.querySelectorAll('.logo-stit').forEach((el) => { el.dataset.stav = b; el.title = POPIS_STITU[b] || ''; });
}

function popisSync() {
  if (!syncZapnuto()) return L('Vypnuto – trezor je jen v tomto zařízení.');
  const t = [];
  if (S.syncStav) t.push(S.syncStav.text);
  if (S.sync.cas) t.push(L('poslední synchronizace ') + datum(S.sync.cas, true));
  if (S.sync.spinavy && !(S.syncStav && S.syncStav.st === 'ceka')) t.push(L('změny čekají na odeslání'));
  return t.join(' · ');
}

async function sloucVzdalene(trezor, bytes, tiche, prvni) {
  let heslo = null;
  for (;;) {
    try {
      await trezor.slouc(bytes, heslo);
      if (heslo != null) toast(L('Převzato nové hlavní heslo z jiného zařízení'));
      return 'slouceno';
    } catch (e) {
      if (tiche) throw new Error('ZRUSENO');
      if (e.message === 'SPATNE_HESLO' && prvni && heslo == null) e.message = 'JINY_TREZOR';
      if (e.message === 'SPATNE_HESLO') {
        heslo = await zeptejHeslo(L('Trezor na Disku má jiné heslo'), heslo == null
          ? L('Hlavní heslo bylo asi změněno na jiném zařízení. Zadej ho a převezmu ho i tady.')
          : L('Heslo nesouhlasí, zkus to znovu.'));
        if (heslo == null) throw new Error('ZRUSENO');
        continue;
      }
      if (e.message === 'JINY_TREZOR') {
        const v = await volba(L('Na Google Disku je jiný trezor'), prvni
          ? L('Na Disku už je uložený trezor PassSAFE, který nejde sloučit s tímto (jiný trezor nebo jiné hlavní heslo). Co s ním?')
          : L('Soubor na Disku patří k jinému trezoru, takže se nedá sloučit. Co s ním?'), [
          ['disk', L('Použít trezor z Disku (tento zůstane v historii verzí)'), 'primarni'],
          ['tento', L('Přepsat Disk tímto trezorem'), 'nebezpeci'],
          [null, L('Zrušit')]]);
        if (v === 'tento') return 'prepsat';
        if (v !== 'disk') throw new Error('ZRUSENO');
        let t = null;
        while (!t) {
          const h0 = await zeptejHeslo(L('Heslo trezoru z Disku'), L('Zadej hlavní heslo trezoru, který je na Google Disku.'));
          if (h0 == null) throw new Error('ZRUSENO');
          try { t = await Trezor.otevri(bytes, h0); } catch (x) { toast(L('Špatné heslo'), 'chyba'); }
        }
        S.trezor = t; S.vybrana = null;
        if (Bio) Bio.vypni().catch(() => {});
        return 'nahrazeno';
      }
      throw e;
    }
  }
}

function synchronizuj(o) {
  o = o || {};
  // běžící synchronizace patří k tomuto trezoru – nespouštět druhou; synchronizace ze zamčené relace se nepočítá
  if (syncBezi && syncTrezor === S.trezor) return syncBezi;
  syncZacatek = Date.now();
  syncTrezor = S.trezor;
  // syncBezi se uvolní vždy, i když synchronizace skončí hned na začátku (třeba bez přihlášení) –
  // jinak by každá další synchronizace jen vrátila tuhle starou a nic by se nestalo
  let dalsiKolo = false;
  const tento = (async () => { await null; })().then(async () => {
    const b = backend();
    if (!b || !S.trezor) return;
    if (Disk.prihlasuje()) { stavSync('bezi', L('Připojuji Google Disk…')); await Disk.cekej(); }
    // přihlášení vypršelo → zkusit ho obnovit samo (po spuštění i po každé změně), teprve pak „Klepni“
    if (!(await Disk.maToken())) await obnovGoogleBezKliku('synchronizace');
    if (!(await Disk.maToken())) {
      Disk.zaznam('sync: chybí přihlášení');
      stavSync('prihlasit', L('Klepni pro připojení Google Disku'));
      if (o.rucne) toast(L('Nejdřív je potřeba se přihlásit ke Googlu'), 'chyba');
      return;
    }
    let trezor = S.trezor;
    stavSync('bezi', L('Synchronizuji s Google Diskem…'));
    try {
      await dozenOkna(trezor);
      let pokus = 0;
      for (; pokus < 4; pokus++) {
        const vzdal = await b.stav();
        const zmenyPred = S.zmeny || 0;
        let nahrat = false, ocekavana = null;
        if (!vzdal) { nahrat = true; ocekavana = null; }
        else if (vzdal.verze === S.sync.verze) {
          if (!S.sync.spinavy) { await ulozSync({ cas: Date.now() }); break; }
          nahrat = true; ocekavana = vzdal.verze;
        } else {
          const d = await b.stahni();
          if (!d) continue;
          const vysledek = await sloucVzdalene(trezor, d.bytes, o.tiche, !S.sync.verze);
          if (vysledek === 'nahrazeno') {
            trezor = S.trezor; syncTrezor = trezor;
            trezor.nactiKategorie();
            await uloz(true);
            await ulozSync({ verze: d.verze, spinavy: false, cas: Date.now() });
            vykresli();
            break;
          }
          if (S.trezor !== trezor) throw new Error('JINA_RELACE');
          if (vysledek === 'slouceno') {
            trezor.nactiKategorie();
            await uloz(true);
            if (!document.querySelector('dialog[open]')) vykresli();
          }
          await ulozSync({ spinavy: true });
          nahrat = true; ocekavana = d.verze;
        }
        if (nahrat) {
          try {
            const r = await b.nahraj(await trezor.uloz(), ocekavana);
            await potvrdOdeslani(trezor, r.verze, zmenyPred);
          } catch (e) {
            if (e.message === 'KONFLIKT') continue;
            throw e;
          }
        }
        break;
      }
      if (pokus === 4) { // soubor se pod rukama pořád měnil, nic se neodeslalo
        if (S.trezor !== trezor) return;
        const txt = L('Soubor na Disku se právě mění, zkusím to znovu');
        Disk.zaznam('sync: 4× konflikt');
        stavSync('ceka', txt);
        if (o.rucne) toast(txt);
        naplanujSync(30000);
        return;
      }
      if (S.nastaveni.zalohyDisk !== false && Date.now() - (S.sync.zalohaDisk || 0) > 7 * 24 * 3600 * 1000) {
        try { await Disk.zalohuj(await trezor.uloz(), 8); await ulozSync({ zalohaDisk: Date.now() }); } catch (e) { console.warn(L('záloha na Disk'), e); }
      }
      await U.oznacZalohu();
      if (S.trezor !== trezor) return;
      if (S.sync.spinavy) {
        // změna přibyla během synchronizace (její vlastní pokus se jen připojil k té běžící) → hned další kolo
        stavSync('ceka', L('Změny čekají na odeslání'));
        dalsiKolo = true;
        return;
      }
      stavSync('ok', L('Synchronizováno ') + cas());
      Disk.zaznam('sync OK');
      if (o.rucne) toast(L('Synchronizováno s Google Diskem'));
    } catch (e) {
      if (S.trezor !== trezor) return; // trezor se mezitím zamkl – stav patří nové relaci
      console.warn('sync', e);
      Disk.zaznam('sync chyba: ' + e.message);
      if (e.message === 'PRIHLASENI') {
        stavSync('prihlasit', L('Klepni pro připojení Google Disku'));
        if (o.rucne) toast(textChybyGoogle(e), 'chyba');
        return;
      }
      const txt = {
        NEDOSTUPNE: L('Bez připojení – změny počkají'),
        ZRUSENO: L('Synchronizace přerušena'),
        JINE_OKNO: textJineOkno()
      }[e.message] || (L('Chyba synchronizace: ') + e.message);
      stavSync(e.message === 'NEDOSTUPNE' ? 'offline' : 'chyba', txt);
      if (o.rucne) toast(txt, 'chyba');
    }
  }).finally(() => {
    if (syncBezi === tento) syncBezi = null;
    if (dalsiKolo) naplanujSync(500);
  });
  syncBezi = tento;
  return tento;
}

// tlačítko stavu synchronizace; když vypršelo přihlášení, klepnutí otevře přihlášení Google
// Ruční synchronizace: vždy ukáže, co se stalo (přihlášení, průběh, výsledek nebo chyba).
function klikSync(e) {
  const tl = e && e.currentTarget && e.currentTarget.tagName === 'BUTTON' ? e.currentTarget : null;
  if (syncBezi && syncTrezor === S.trezor && document.querySelector('dialog[open]')) { toast(L('Nejdřív dokonči otevřené okno')); return; }
  const potrebaPrihlasit = (S.syncStav && S.syncStav.st === 'prihlasit') || !Disk.tokenTed();
  const hotovo = () => { if (tl) { tl.disabled = false; tl.classList.remove('bezi'); } };
  if (tl) { tl.disabled = true; tl.classList.add('bezi'); }
  let cesta;
  if (potrebaPrihlasit) {
    if (!maClientId()) { hotovo(); return sClientId(klikSync); }
    // stav „přihlásit“ = Google token odmítl; na webu musí přihlašovací okno vzniknout přímo z kliknutí
    if ((S.syncStav && S.syncStav.st === 'prihlasit') || (!window.PS_Nativ && !Disk.tokenTed())) cesta = prihlasGoogle({ hint: S.sync.ucet, tichy: true });
    else cesta = Disk.maToken().then((ma) => ma ? null : prihlasGoogle({ hint: S.sync.ucet, tichy: true }));
  } else cesta = Promise.resolve();
  cesta.then(async () => {
    // když už synchronizace běží (třeba sama po odemčení), počká se na ni (nejdéle 20 s) a pak proběhne ruční
    if (syncBezi) {
      stavSync('bezi', L('Synchronizuji s Google Diskem…'));
      await Promise.race([syncBezi.catch(() => {}), new Promise((r) => setTimeout(r, 20000))]);
      syncBezi = null;
    }
    return synchronizuj({ rucne: true });
  })
    .catch((x) => toast(textChybyGoogle(x), 'chyba'))
    .finally(hotovo);
}

function syncTlacitko(cls) {
  if (!syncZapnuto()) return null;
  const st = S.syncStav || { st: 'nic', text: L('Google Disk') };
  return h('button', { class: 'sync-btn ' + (cls || ''), 'data-sync': st.st, title: st.text, 'aria-label': st.text, onclick: klikSync },
    ik(SYNC_IKONA[st.st] || 'sync', 18), h('span', { class: 'sync-txt' }, st.text));
}

setInterval(() => { if (S.trezor && !document.hidden) naplanujSync(0); }, 3 * 60000);
window.addEventListener('online', () => naplanujSync(500));
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.trezor) naplanujSync(500); });

// připojení Disku k otevřenému trezoru (i změna účtu)
function pripojDisk() {
  if (!maClientId()) return sClientId(pripojDisk);
  prihlasGoogle({ vybratUcet: true }).then(async () => {
    const ucet = await Disk.ucet();
    await ulozSync({ zapnuto: true, fileId: null, verze: null, ucet, spinavy: true, cas: 0 });
    await synchronizuj({ rucne: true });
    vykresli();
  }).catch((e) => toast(textChybyGoogle(e), 'chyba'));
}

async function odpojDisk() {
  if (!(await potvrd(L('Odpojit Google Disk?'), L('Trezor zůstane v tomto zařízení i na Disku, jen se přestanou synchronizovat.'), L('Odpojit')))) return;
  await uklidniSync();
  await Disk.odhlas();
  await ulozSync(null);
  S.syncStav = null;
  vykresli();
}
