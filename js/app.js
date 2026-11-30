/* PassSAFE – uživatelské rozhraní. */
(function () {
  'use strict';

  const Kat = window.PS_Kat;
  const { hostname, podtitul } = window.PS_TYPY;
  const Trezor = window.PS_Trezor;
  const U = window.PS_Uloziste;
  const G = window.PS_Generator;
  const Disk = window.PS_Disk;
  const Bio = window.PS_Bio;
  const CFG = window.PS_CONFIG || (window.PS_CONFIG = {});
  const VERZE = '2.0.0';

  const TEMATA = {
    d: [['grafit', 'Grafit', '#0e0e10', '#18181b', '#e4e4e7'], ['pulnoc', 'Půlnoc', '#0a1020', '#111a2e', '#60a5fa'], ['les', 'Les', '#0b130f', '#122019', '#4ade80'], ['lilek', 'Lilek', '#120e1a', '#1b1527', '#c4a5fb'], ['jantar', 'Jantar', '#14110d', '#1e1a14', '#fbbf24']],
    s: [['grafit', 'Grafit', '#f4f4f5', '#ffffff', '#27272a'], ['obloha', 'Obloha', '#eaf1fb', '#ffffff', '#1d4ed8'], ['mentol', 'Mentol', '#e8f4ef', '#ffffff', '#0f766e'], ['levandule', 'Levandule', '#f1edf9', '#ffffff', '#6d28d9'], ['pisek', 'Písek', '#f6f0e6', '#fffdf9', '#b45309']],
  };
  const STARA_SCHEMATA = { tyrkys: ['les', 'mentol'], modra: ['pulnoc', 'obloha'], fialova: ['lilek', 'levandule'], oranzova: ['jantar', 'pisek'], zelena: ['les', 'mentol'] };

  // ------------------------------------------------------------ stav
  const S = {
    trezor: null,
    nastaveni: null,
    sync: {},                   // { zapnuto, fileId, ucet, verze, spinavy, cas } – jen v tomto zařízení
    syncStav: null,
    sekce: 'prehled',           // prehled | trezor | generator | nastaveni | kos
    filtr: { typ: 'vse', stitek: null, fav: false, q: '', problem: null },
    razeni: 'nazev',
    vybrana: null,
    ulozeno: null,
    ukladani: Promise.resolve(),
    venku: 0,                   // běží přihlášení Google / otisk → nezamykat při skrytí
    cidZeSouboru: !!CFG.googleClientId,
    genVolby: { rezim: 'heslo', delka: 20, male: true, velke: true, cisla: true, symboly: true, bezZamenitelnych: true, slov: 5, oddelovac: '-', velkaPismena: true, cislo: true }
  };
  const app = document.getElementById('app');

  // ------------------------------------------------------------ pomocníci DOM
  function h(tag, attrs, ...deti) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'class') el.className = v;
        else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = !!v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const d of deti.flat(Infinity)) {
      if (d == null || d === false) continue;
      el.append(d instanceof Node ? d : document.createTextNode(String(d)));
    }
    return el;
  }
  const $ = (sel, root) => (root || document).querySelector(sel);
  const ik = (jmeno, velikost, cls) => window.PS_Ikony.svg(jmeno, velikost || 20, cls);
  const kopie = (x) => JSON.parse(JSON.stringify(x));

  function toast(text, typ) {
    const t = h('div', { class: 'toast ' + (typ || '') }, text);
    const box = $('#toasty');
    while (box.children.length >= 2) box.firstChild.remove();
    box.append(t);
    setTimeout(() => t.classList.add('pryc'), 3200);
    setTimeout(() => t.remove(), 3600);
  }

  function datum(ms, sCasem) {
    if (!ms) return '—';
    const d = new Date(ms);
    const o = { day: 'numeric', month: 'numeric', year: 'numeric' };
    if (sCasem) Object.assign(o, { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleString('cs-CZ', o);
  }
  const cas = (ms) => new Date(ms || Date.now()).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });

  function dialog(obsah, opt) {
    opt = opt || {};
    const d = h('dialog', { class: 'dlg ' + (opt.cls || '') });
    d.append(obsah);
    document.body.append(d);
    d.addEventListener('close', () => { d.remove(); if (opt.onclose) opt.onclose(d.returnValue); });
    d.addEventListener('cancel', (e) => { if (opt.nezavirat) e.preventDefault(); });
    d.showModal();
    return d;
  }

  function potvrd(nadpis, text, tlacitko, nebezpecne) {
    return new Promise((res) => {
      let ok = false;
      const d = dialog(h('div', { class: 'dlg-telo' },
        h('h2', null, nadpis),
        h('p', null, text),
        h('div', { class: 'akce' },
          h('button', { class: 'btn', onclick: () => d.close() }, 'Zrušit'),
          h('button', { class: 'btn ' + (nebezpecne ? 'nebezpeci' : 'primarni'), onclick: () => { ok = true; d.close(); } }, tlacitko || 'Potvrdit'))
      ), { onclose: () => res(ok) });
    });
  }

  function zeptejHeslo(nadpis, text) {
    return new Promise((res) => {
      let hodnota = null;
      const inp = h('input', { type: 'password', class: 'inp', autocomplete: 'off', 'aria-label': 'Heslo' });
      const d = dialog(h('form', { class: 'dlg-telo', onsubmit: (e) => { e.preventDefault(); hodnota = inp.value; d.close(); } },
        h('h2', null, nadpis),
        text ? h('p', null, text) : null,
        inp,
        h('div', { class: 'akce' },
          h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Zrušit'),
          h('button', { type: 'submit', class: 'btn primarni' }, 'Pokračovat'))
      ), { onclose: () => res(hodnota) });
      inp.focus();
    });
  }

  function volba(nadpis, text, moznosti) {
    return new Promise((res) => {
      let v = null;
      const d = dialog(h('div', { class: 'dlg-telo' },
        h('h2', null, nadpis), text ? h('p', null, text) : null,
        h('div', { class: 'akce svisle' }, moznosti.map(([k, t, cls]) =>
          h('button', { class: 'btn ' + (cls || ''), onclick: () => { v = k; d.close(); } }, t)))), { onclose: () => res(v) });
    });
  }

  function prepinac(zapnuto, onzmena, label) {
    return h('input', { type: 'checkbox', role: 'switch', class: 'prepinac', checked: zapnuto, 'aria-label': label, onchange: (e) => onzmena(e.target.checked, e.target) });
  }

  // ------------------------------------------------------------ vzhled
  function pouzijMotiv() {
    const n = S.nastaveni || {};
    const m = n.motiv || 'auto';
    if (m === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', m);
    const tmavy = m === 'dark' || (m === 'auto' && TMAVY_MQ.matches);
    const tema = tmavy ? 'd-' + temaPro('d', n) : 's-' + temaPro('s', n);
    document.documentElement.setAttribute('data-tema', tema);
    const t = TEMATA[tema[0]].find((x) => x[0] === tema.slice(2));
    if (n.efekty !== false) document.documentElement.dataset.efekty = 'zive'; else delete document.documentElement.dataset.efekty;
    document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.setAttribute('content', t ? t[2] : (tmavy ? '#0e0e10' : '#f4f4f5')));
    pozadi();
  }

  const TMAVY_MQ = window.matchMedia('(prefers-color-scheme: dark)');
  TMAVY_MQ.addEventListener('change', () => pouzijMotiv());
  // Téma pro režim ('d' tmavý, 's' světlý); starší nastavení „schema“ převede na nejbližší téma.
  function temaPro(r, n) {
    const k = r === 'd' ? 'temaD' : 'temaS';
    if (n[k] && TEMATA[r].some((x) => x[0] === n[k])) return n[k];
    const stare = STARA_SCHEMATA[n.schema];
    return stare ? stare[r === 'd' ? 0 : 1] : 'grafit';
  }

  // Přepínač tématu AUTO → SVĚTLÉ → TMAVÉ (jedno kulaté tlačítko s nápovědou, jako na webu ProfiZ).
  const REZIM_NAZEV = { auto: 'AUTO', light: 'SVĚTLÉ', dark: 'TMAVÉ' };
  const REZIM_TIP = { auto: 'barevné téma nastavené automaticky podle tvého zařízení', light: 'barevné téma nastaveno na SVĚTLÉ', dark: 'barevné téma nastaveno na TMAVÉ' };
  const REZIM_PORADI = ['auto', 'light', 'dark'];
  function prepinacTematu(cls) {
    const m = (S.nastaveni && S.nastaveni.motiv) || 'auto';
    const dalsi = REZIM_PORADI[(REZIM_PORADI.indexOf(m) + 1) % 3];
    // nápověda má position: fixed, aby ji neořízl boční panel s posuvníkem
    const umisti = (e) => {
      const tip = e.currentTarget.querySelector('.tema-tip'), r = e.currentTarget.getBoundingClientRect();
      tip.style.top = (r.bottom + 10) + 'px';
      tip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - 24, innerWidth - 268)) + 'px';
    };
    return h('div', { class: 'tema-obal ' + (cls || ''), onmouseenter: umisti, onfocusin: umisti },
      h('button', {
        class: 'tema-tl', 'aria-label': 'Barevné téma: ' + REZIM_NAZEV[m] + '. Kliknutím přepneš na ' + REZIM_NAZEV[dalsi],
        onclick: async () => {
          S.nastaveni.motiv = dalsi; pouzijMotiv(); await U.ulozNastaveni(S.nastaveni);
          vykresli();
          if (!matchMedia('(hover: hover)').matches) toast(REZIM_NAZEV[dalsi] + ' – ' + REZIM_TIP[dalsi]);
        }
      }, ik('tema_' + m, 20), m === 'auto' ? h('span', { class: 'tema-odznak', 'aria-hidden': 'true' }, 'A') : null),
      h('div', { class: 'tema-tip', role: 'tooltip' }, h('b', null, REZIM_NAZEV[m]), ' – ' + REZIM_TIP[m],
        h('small', null, 'Kliknutím přepneš na ' + REZIM_NAZEV[dalsi])));
  }

  // Pozadí: vestavěná nebo vlastní (uložené jen v tomto zařízení jako data URL)
  const POZADI = [['puvodni', 'Kód', 'img/pozadi.jpg', 'img/pozadi/kod-n.jpg'],
    ['serverovna', 'Serverovna', 'img/pozadi/serverovna.jpg', 'img/pozadi/serverovna-n.jpg'],
    ['obvody', 'Obvody', 'img/pozadi/obvody.jpg', 'img/pozadi/obvody-n.jpg'],
    ['hexy', 'Hexagony', 'img/pozadi/hexy.jpg', 'img/pozadi/hexy-n.jpg'],
    ['matrix', 'Matrix', 'img/pozadi/matrix.jpg', 'img/pozadi/matrix-n.jpg'],
    ['konstelace', 'Konstelace', 'img/pozadi/konstelace.jpg', 'img/pozadi/konstelace-n.jpg'],
    ['vlny', 'Vlny', 'img/pozadi/vlny.jpg', 'img/pozadi/vlny-n.jpg'],
    ['horizont', 'Horizont', 'img/pozadi/horizont.jpg', 'img/pozadi/horizont-n.jpg'],
    ['topografie', 'Topografie', 'img/pozadi/topografie.jpg', 'img/pozadi/topografie-n.jpg'],
    ['tunel', 'Datový tunel', 'img/pozadi/tunel.jpg', 'img/pozadi/tunel-n.jpg'],
    ['bokeh', 'Bokeh', 'img/pozadi/bokeh.jpg', 'img/pozadi/bokeh-n.jpg'],
    ['krystal', 'Krystal', 'img/pozadi/krystal.jpg', 'img/pozadi/krystal-n.jpg'],
    ['topsecret', 'Top secret', 'img/topsecret.svg', 'img/topsecret.svg']];
  function urlPozadi() {
    const v = (S.nastaveni && S.nastaveni.pozadiVolba) || 'puvodni';
    if (v === 'vlastni' && S.vlastniPozadi) return S.vlastniPozadi;
    const z = POZADI.find((x) => x[0] === v) || POZADI[0];
    return new URL(z[2], location.href).href;
  }
  // zmenší obrázek na max. 1920 px a uloží jako JPEG (kvůli místu v zařízení)
  async function nactiVlastniPozadi(soubor) {
    if (!/^image\/(jpeg|png|webp)$/.test(soubor.type)) throw new Error('Podporované formáty jsou JPG, PNG a WebP.');
    if (soubor.size > 15 * 1024 * 1024) throw new Error('Obrázek je větší než 15 MB.');
    const bmp = await createImageBitmap(soubor);
    const k = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return { url: c.toDataURL('image/jpeg', 0.82), sirka: bmp.width, vyska: bmp.height };
  }

  let pozadiMod = '';
  function pozadi(mod) {
    if (mod !== undefined) pozadiMod = mod;
    const el = $('#pozadi');
    if (el) {
      el.dataset.mod = S.nastaveni && S.nastaveni.pozadi === false ? '' : pozadiMod;
      el.style.setProperty('--foto', 'url("' + urlPozadi() + '")');
    }
  }

  // ------------------------------------------------------------ schránka
  let schrankaTimer = null, schrankaCekaNaFokus = false;
  // ---- animace (krátké, vypnuté při „omezit pohyb“)
  const bezPohybu = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pauza = (ms) => new Promise((r) => setTimeout(r, ms));
  let posledniTl = null, posledniCas = 0;
  window.addEventListener('pointerdown', (e) => { posledniTl = e.target.closest && e.target.closest('button'); posledniCas = Date.now(); }, true);
  window.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { posledniTl = document.activeElement && document.activeElement.closest('button'); posledniCas = Date.now(); } }, true);
  function animujKopirovani(tl, sekundy) {
    if (!tl || !tl.isConnected || tl.classList.contains('zkopirovano')) return;
    const puv = [...tl.childNodes];
    tl.style.minWidth = tl.offsetWidth + 'px';
    tl.classList.add('zkopirovano');
    tl.replaceChildren(ik('check', 18));
    if (sekundy && !bezPohybu()) tl.style.setProperty('--t', sekundy + 's');
    setTimeout(() => { if (tl.isConnected) { tl.classList.remove('zkopirovano'); tl.style.removeProperty('--t'); tl.style.removeProperty('min-width'); tl.replaceChildren(...puv); } }, Math.max(1500, (sekundy || 0) * 1000));
  }
  function protoc(el, text) {
    if (bezPohybu() || !el.isConnected) { el.textContent = text; return; }
    const Z = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%&*+-=?@';
    const t0 = performance.now(), delka = 320;
    el.dataset.cil = text;
    const krok = (t) => {
      if (el.dataset.cil !== text) return;
      const hotovo = Math.min(1, (t - t0) / delka), pevne = Math.floor(text.length * hotovo);
      el.textContent = text.slice(0, pevne) + Array.from(text.slice(pevne), (c) => c === ' ' ? ' ' : Z[Math.floor(Math.random() * Z.length)]).join('');
      if (hotovo < 1) requestAnimationFrame(krok);
    };
    requestAnimationFrame(krok);
  }
  function nabehniCislo(el, cil, ms) {
    if (bezPohybu() || !cil) { el.textContent = String(cil); return; }
    const t0 = performance.now();
    const krok = (t) => { const x = Math.min(1, (t - t0) / ms); el.textContent = String(Math.round(cil * (1 - (1 - x) ** 3))); if (x < 1) requestAnimationFrame(krok); };
    el.textContent = '0'; requestAnimationFrame(krok);
  }

  async function kopiruj(text, co) {
    const tl = Date.now() - posledniCas < 1500 ? posledniTl : null;
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      toast('Kopírování se nepodařilo', 'chyba');
      return;
    }
    animujKopirovani(tl, S.nastaveni.schrankaS);
    const s = S.nastaveni.schrankaS;
    toast((co || 'Zkopírováno') + (s ? ` – schránku smažu za ${s} s` : ''));
    clearTimeout(schrankaTimer);
    if (s) schrankaTimer = setTimeout(vymazSchranku, s * 1000);
  }
  async function vymazSchranku() {
    if (!document.hasFocus()) { schrankaCekaNaFokus = true; return; }
    try { await navigator.clipboard.writeText(''); schrankaCekaNaFokus = false; } catch (e) { schrankaCekaNaFokus = true; }
  }
  window.addEventListener('focus', () => { if (schrankaCekaNaFokus) vymazSchranku(); });
  const smiKopirovatHesla = () => !!(S.nastaveni && S.nastaveni.kopirovatHesla);

  // Před povolením kopírování hesel ukáže doporučení k zabezpečení schránky.
  function doporuceniSchranky() {
    return new Promise((res) => {
      let ok = false;
      const d = dialog(h('div', { class: 'dlg-telo' },
        h('h2', null, 'Povolit kopírování hesel?'),
        h('p', null, 'PassSAFE po zkopírování schránku sám smaže (dobu nastavíš níže v „Smazat schránku po“). Slabé místo ale může být systém:'),
        h('ul', { class: 'doporuceni' },
          h('li', null, h('b', null, 'Historie schránky (Win+V)'), ' si nechá kopii hesla, i když ji PassSAFE ze schránky smaže. Prohlížeč tomu neumí zabránit.'),
          h('li', null, h('b', null, 'Synchronizace schránky'), ' mezi zařízeními (Windows, Phone Link, klávesnice v telefonu) může heslo poslat i jinam.')),
        h('p', null, h('b', null, 'Doporučení: '), 've Windows otevři Nastavení → Systém → Schránka a vypni „Historie schránky“ i „Synchronizovat mezi zařízeními“. Na telefonu vypni synchronizaci schránky v klávesnici.'),
        h('p', { class: 'drobne' }, 'Proti škodlivému programu, který už v zařízení běží, neochrání žádný správce hesel.'),
        h('div', { class: 'akce' },
          h('button', { class: 'btn', onclick: () => d.close() }, 'Zrušit'),
          h('button', { class: 'btn primarni', onclick: () => { ok = true; d.close(); } }, ik('check', 18), 'Rozumím, povolit'))
      ), { onclose: () => res(ok) });
    });
  }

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
      zamekTimer = setTimeout(() => zamkni('Trezor se zamkl po nečinnosti'), m * 60000);
    }
    prodluzRelaci();
  }
  ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach((ev) => window.addEventListener(ev, restartZamku, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!S.trezor || S.venku) return;
    if (document.hidden) {
      if (S.nastaveni.zamykatHned) S.ukladani.finally(() => { if (document.hidden && !S.venku) zamkni(); });
    } else if (zamekTermin && Date.now() >= zamekTermin) {
      zamkni('Trezor se zamkl po nečinnosti');
    }
  });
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
    S.uniky = null; S.vyber = null;
    S.trezor = null;
    S.vybrana = null;
    S.filtr = { typ: 'vse', stitek: null, fav: false, q: '', problem: null };
    S.sekce = 'prehled';
    S.navKlic = null; S.navHloubka = 0;
    document.querySelectorAll('dialog').forEach((d) => d.remove());
    S.zamykani = true;
    await obrazovkaZamceno(zprava);
    S.zamykani = false;
  }

  // ------------------------------------------------------------ ukládání
  function uloz(zeSync) {
    if (!zeSync) S.zmeny = (S.zmeny || 0) + 1;
    S.ukladani = S.ukladani.catch(() => {}).then(async () => {
      nastavStav('uklada');
      const bytes = await S.trezor.uloz();
      const z = await U.ulozTrezor(bytes);
      S.ulozeno = z.cas;
      let soubor = false;
      try { soubor = await U.zapisDoSouboru(bytes); } catch (e) { console.warn(e); }
      nastavStav(soubor ? 'soubor' : 'ok');
      if (!zeSync && syncZapnuto()) {
        if (!S.sync.spinavy) await ulozSync({ spinavy: true });
        naplanujSync();
      }
    }).catch((e) => {
      console.error(e);
      nastavStav('chyba');
      toast('Uložení se nepodařilo: ' + e.message, 'chyba');
    });
    return S.ukladani;
  }

  function nastavStav(st) {
    const el = $('#stav-ulozeni');
    if (!el) return;
    const t = {
      uklada: 'Ukládám…',
      ok: 'Uloženo ' + cas(S.ulozeno),
      soubor: 'Uloženo i do souboru ' + cas(S.ulozeno),
      chyba: 'Chyba ukládání'
    }[st];
    el.textContent = t || '';
    el.className = 'stav ' + st;
  }

  // ------------------------------------------------------------ Google Disk: přihlášení
  const maClientId = () => !!CFG.googleClientId;

  function textChybyGoogle(e) {
    return {
      OKNO_ZABLOKOVANO: 'Prohlížeč zablokoval přihlašovací okno. Povol pro PassSAFE vyskakovací okna a zkus to znovu.',
      CHYBI_CLIENT_ID: 'Chybí ID klienta Google. Doplň ho v Nastavení → Google Disk.',
      ZAMITNUTO: 'Přihlášení k Googlu bylo zrušeno.',
      CHYBI_OPRAVNENI: 'Bez povolení přístupu k souborům na Disku to nepůjde. Při přihlášení přístup povol.',
      OKNO_ZAVRENO: 'Přihlašovací okno se zavřelo dřív, než přihlášení skončilo.',
      VYPRSELO: 'Přihlášení trvalo příliš dlouho, zkus to znovu.',
      NEDOSTUPNE: 'Google Disk není dostupný. Jsi připojený k internetu?',
      PRIHLASENI: 'Přihlášení ke Googlu vypršelo, přihlas se znovu.',
      SPATNE_HESLO: 'Špatné hlavní heslo.',
      NENI_KDBX: 'Soubor na Disku není trezor KeePass.'
    }[e.message] || e.message;
  }

  // Musí se volat přímo z kliknutí (okno se otevírá hned, jinak ho prohlížeč zablokuje).
  function prihlasGoogle(o) {
    S.venku++;
    const pr = Disk.prihlas(o);
    return pr.finally(() => setTimeout(() => { S.venku = Math.max(0, S.venku - 1); }, 1500));
  }

  // když chybí ID klienta, nejdřív se na něj zeptá; pokračování spustí kliknutím na tlačítko v dialogu
  function sClientId(pokracuj) {
    if (maClientId()) return pokracuj();
    const inp = h('input', { class: 'inp mono', id: 'cid', placeholder: '….apps.googleusercontent.com', spellcheck: 'false', autocomplete: 'off' });
    const chyba = h('p', { class: 'chyba-txt' });
    const d = dialog(h('form', {
      class: 'dlg-telo', onsubmit: (e) => {
        e.preventDefault();
        const v = inp.value.trim();
        if (!/\.apps\.googleusercontent\.com$/.test(v)) { chyba.textContent = 'ID klienta končí na .apps.googleusercontent.com'; return; }
        CFG.googleClientId = v;
        S.nastaveni.googleClientId = v;
        U.ulozNastaveni(S.nastaveni);
        d.close();
        pokracuj();
      }
    }, h('h2', null, 'ID klienta Google'),
    h('p', { class: 'drobne' }, 'Aplikace se ke Google Disku přihlašuje přes tvůj vlastní projekt v Google Cloud. Vlož jeho ID klienta (typ Webová aplikace).'),
    inp, chyba,
    h('div', { class: 'akce' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Zrušit'),
      h('button', { type: 'submit', class: 'btn primarni' }, 'Pokračovat k přihlášení'))));
    inp.focus();
  }

  // ------------------------------------------------------------ synchronizace s Google Diskem
  let syncTimer = null, syncBezi = null;
  const syncZapnuto = () => !!(S.sync && S.sync.zapnuto);

  async function ulozSync(zmena) {
    S.sync = zmena === null ? {} : Object.assign({}, S.sync, zmena);
    await U.ulozSyncStav(S.sync);
  }

  function backend() {
    if (!syncZapnuto()) return null;
    return Disk.backend(async () => S.sync.fileId || null, async (id) => ulozSync({ fileId: id }));
  }

  function naplanujSync(ms) {
    clearTimeout(syncTimer);
    if (syncZapnuto()) syncTimer = setTimeout(() => synchronizuj().catch(() => {}), ms == null ? 1500 : ms);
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
  }

  function popisSync() {
    if (!syncZapnuto()) return 'Vypnuto – trezor je jen v tomto zařízení.';
    const t = [];
    if (S.syncStav) t.push(S.syncStav.text);
    if (S.sync.cas) t.push('poslední synchronizace ' + datum(S.sync.cas, true));
    if (S.sync.spinavy) t.push('změny čekají na odeslání');
    return t.join(' · ');
  }

  async function sloucVzdalene(trezor, bytes, tiche, prvni) {
    let heslo = null;
    for (;;) {
      try {
        await trezor.slouc(bytes, heslo);
        if (heslo != null) toast('Převzato nové hlavní heslo z jiného zařízení');
        return 'slouceno';
      } catch (e) {
        if (tiche) throw new Error('ZRUSENO');
        if (e.message === 'SPATNE_HESLO' && prvni && heslo == null) e.message = 'JINY_TREZOR';
        if (e.message === 'SPATNE_HESLO') {
          heslo = await zeptejHeslo('Trezor na Disku má jiné heslo', heslo == null
            ? 'Hlavní heslo bylo asi změněno na jiném zařízení. Zadej ho a převezmu ho i tady.'
            : 'Heslo nesouhlasí, zkus to znovu.');
          if (heslo == null) throw new Error('ZRUSENO');
          continue;
        }
        if (e.message === 'JINY_TREZOR') {
          const v = await volba('Na Google Disku je jiný trezor', prvni
            ? 'Na Disku už je uložený trezor PassSAFE, který nejde sloučit s tímto (jiný trezor nebo jiné hlavní heslo). Co s ním?'
            : 'Soubor na Disku patří k jinému trezoru, takže se nedá sloučit. Co s ním?', [
            ['disk', 'Použít trezor z Disku (tento zůstane v historii verzí)', 'primarni'],
            ['tento', 'Přepsat Disk tímto trezorem', 'nebezpeci'],
            [null, 'Zrušit']]);
          if (v === 'tento') return 'prepsat';
          if (v !== 'disk') throw new Error('ZRUSENO');
          let t = null;
          while (!t) {
            const h0 = await zeptejHeslo('Heslo trezoru z Disku', 'Zadej hlavní heslo trezoru, který je na Google Disku.');
            if (h0 == null) throw new Error('ZRUSENO');
            try { t = await Trezor.otevri(bytes, h0); } catch (x) { toast('Špatné heslo', 'chyba'); }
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
    if (syncBezi) return syncBezi;
    syncBezi = (async () => {
      const b = backend();
      if (!b || !S.trezor) return;
      if (!(await Disk.maToken())) { stavSync('prihlasit', 'Klepni pro připojení Google Disku'); return; }
      let trezor = S.trezor;
      stavSync('bezi', 'Synchronizuji s Google Diskem…');
      try {
        await S.ukladani;
        for (let pokus = 0; pokus < 4; pokus++) {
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
              trezor = S.trezor;
              trezor.nactiKategorie();
              await uloz(true);
              await ulozSync({ verze: d.verze, spinavy: false, cas: Date.now() });
              vykresli();
              break;
            }
            if (S.trezor !== trezor) return;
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
              const zmeneno = (S.zmeny || 0) !== zmenyPred;
              await ulozSync({ verze: r.verze, spinavy: zmeneno, cas: Date.now() });
              if (zmeneno) naplanujSync(500);
            } catch (e) {
              if (e.message === 'KONFLIKT') continue;
              throw e;
            }
          }
          break;
        }
        if (S.nastaveni.zalohyDisk !== false && Date.now() - (S.sync.zalohaDisk || 0) > 7 * 24 * 3600 * 1000) {
          try { await Disk.zalohuj(await trezor.uloz(), 8); await ulozSync({ zalohaDisk: Date.now() }); } catch (e) { console.warn('záloha na Disk', e); }
        }
        await U.oznacZalohu();
        stavSync('ok', 'Synchronizováno ' + cas());
        if (o.rucne) toast('Synchronizováno s Google Diskem');
      } catch (e) {
        console.warn('sync', e);
        if (e.message === 'PRIHLASENI') {
          stavSync('prihlasit', 'Klepni pro připojení Google Disku');
          if (o.rucne) toast(textChybyGoogle(e), 'chyba');
          return;
        }
        const txt = {
          NEDOSTUPNE: 'Bez připojení – změny počkají',
          ZRUSENO: 'Synchronizace přerušena'
        }[e.message] || ('Chyba synchronizace: ' + e.message);
        stavSync(e.message === 'NEDOSTUPNE' ? 'offline' : 'chyba', txt);
        if (o.rucne) toast(txt, 'chyba');
      } finally {
        syncBezi = null;
      }
    })();
    return syncBezi;
  }

  // tlačítko stavu synchronizace; když vypršelo přihlášení, klepnutí otevře přihlášení Google
  function klikSync() {
    if (S.syncStav && S.syncStav.st === 'prihlasit') {
      if (!maClientId()) return sClientId(klikSync);
      prihlasGoogle({ hint: S.sync.ucet })
        .then(() => synchronizuj({ rucne: true }))
        .catch((e) => toast(textChybyGoogle(e), 'chyba'));
      return;
    }
    synchronizuj({ rucne: true });
  }

  function syncTlacitko(cls) {
    if (!syncZapnuto()) return null;
    const st = S.syncStav || { st: 'nic', text: 'Google Disk' };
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
    if (!(await potvrd('Odpojit Google Disk?', 'Trezor zůstane v tomto zařízení i na Disku, jen se přestanou synchronizovat.', 'Odpojit'))) return;
    await S.ukladani;
    await Disk.odhlas();
    await ulozSync(null);
    S.syncStav = null;
    vykresli();
  }

  // ------------------------------------------------------------ úvodní obrazovky
  function obal(...deti) {
    pozadi('prihlaseni');
    app.replaceChildren(h('main', { class: 'uvod' },
      h('div', { class: 'uvod-karta' },
        h('div', { class: 'logo' + (S.zamykani ? ' zaklapnuto' : '') }, ik(S.zamykani ? 'lock' : 'shield', 38)),
        h('h1', null, 'PassSAFE'),
        ...deti)));
  }

  function obrazovkaUvod() {
    const souborInp = h('input', { type: 'file', accept: '.kdbx', hidden: true, onchange: () => importuj(souborInp.files[0], true) });
    obal(
      h('p', { class: 'podnadpis' }, 'Osobní šifrovaný trezor hesel. Data se šifrují jen v tomto zařízení.'),
      h('button', { class: 'btn primarni velke', onclick: () => sClientId(otevriZDisku) }, ik('google'), 'Otevřít trezor z Google Disku'),
      h('button', { class: 'btn velke', onclick: () => obrazovkaVytvor() }, ik('plus'), 'Vytvořit nový trezor'),
      h('button', { class: 'btn velke', onclick: () => souborInp.click() }, ik('upload'), 'Otevřít soubor .kdbx'),
      souborInp,
      h('p', { class: 'drobne' }, 'Trezor je ve formátu KeePass (KDBX4), otevřeš ho i v KeePassXC nebo KeePassDX.'),
      h('p', { class: 'drobne' }, h('a', { href: 'soukromi.html', target: '_blank', rel: 'noopener' }, 'Zásady ochrany soukromí'))
    );
  }

  // otevře existující trezor z Google Disku (volá se z kliknutí)
  function otevriZDisku() {
    prihlasGoogle({ vybratUcet: true }).then(async () => {
      const ucet = await Disk.ucet();
      const f = await Disk.najdiSoubor();
      if (!f) {
        const v = await volba('Na Disku zatím žádný trezor není', `Na Google Disku${ucet ? ' účtu ' + ucet : ''} jsem nenašel složku PassSAFE s trezorem. Vytvoř nový trezor, uloží se tam.`, [
          ['novy', 'Vytvořit nový trezor na Disku', 'primarni'], [null, 'Zavřít']]);
        if (v === 'novy') obrazovkaVytvor({ disk: ucet });
        return;
      }
      const bytes = await Disk.stahniId(f.id);
      let t = null;
      while (!t) {
        const heslo = await zeptejHeslo('Hlavní heslo', `Trezor z Google Disku${ucet ? ' (' + ucet + ')' : ''}. Zadej jeho hlavní heslo.`);
        if (heslo == null) return;
        try { t = await Trezor.otevri(bytes, heslo); } catch (e) { toast(textChybyGoogle(e), 'chyba'); if (e.message !== 'SPATNE_HESLO') return; }
      }
      S.trezor = t;
      await ulozSync({ zapnuto: true, fileId: f.id, ucet, verze: String(f.version), spinavy: false, cas: Date.now() });
      await uloz(true);
      toast('Trezor stažen z Google Disku');
      spustTrezor();
    }).catch((e) => toast(textChybyGoogle(e), 'chyba'));
  }

  function silomer(inp) {
    const bar = h('div', { class: 'silomer' }, h('div', { class: 'silomer-pas' }));
    const txt = h('div', { class: 'silomer-txt' });
    const upd = () => {
      const b = G.odhad(inp.value);
      const r = G.hodnoceni(b);
      bar.firstChild.style.width = (inp.value ? r.proc : 0) + '%';
      bar.dataset.tr = inp.value ? r.tr : '';
      txt.textContent = inp.value ? `${r.txt} (odhad ${Math.round(b)} bitů)` : '';
    };
    inp.addEventListener('input', upd);
    upd();
    return h('div', null, bar, txt);
  }

  function obrazovkaVytvor(o) {
    o = o || {};
    const h1 = h('input', { type: 'password', class: 'inp', id: 'nove-heslo', autocomplete: 'new-password', minlength: 10, required: true });
    const h2 = h('input', { type: 'password', class: 'inp', id: 'nove-heslo2', autocomplete: 'new-password', required: true });
    const rozumim = h('input', { type: 'checkbox', id: 'rozumim', required: true });
    const chyba = h('p', { class: 'chyba-txt' });
    const btn = h('button', { type: 'submit', class: 'btn primarni velke' }, 'Vytvořit trezor');
    const form = h('form', {
      class: 'formular',
      onsubmit: async (e) => {
        e.preventDefault();
        chyba.textContent = '';
        if (h1.value.length < 10) { chyba.textContent = 'Hlavní heslo musí mít alespoň 10 znaků.'; return; }
        if (h1.value !== h2.value) { chyba.textContent = 'Hesla se neshodují.'; return; }
        btn.disabled = true; btn.textContent = 'Vytvářím…';
        try {
          S.trezor = await Trezor.vytvor(h1.value, 'PassSAFE');
          h1.value = h2.value = '';
          if (o.disk != null) await ulozSync({ zapnuto: true, fileId: null, verze: null, ucet: o.disk, spinavy: true, cas: 0 });
          else await ulozSync(null);
          await uloz();
          toast('Trezor je vytvořený');
          spustTrezor();
        } catch (err) {
          console.error(err);
          chyba.textContent = 'Nepodařilo se vytvořit trezor: ' + err.message;
          btn.disabled = false; btn.textContent = 'Vytvořit trezor';
        }
      }
    },
    h('label', { for: 'nove-heslo' }, 'Hlavní heslo (alespoň 10 znaků, ideálně 4+ náhodná slova)'),
    h1, silomer(h1),
    h('label', { for: 'nove-heslo2' }, 'Hlavní heslo znovu'),
    h2,
    h('label', { class: 'check' }, rozumim, ' Rozumím, že zapomenuté hlavní heslo nejde obnovit a data by byla ztracená.'),
    chyba, btn,
    h('button', { type: 'button', class: 'btn text', onclick: obrazovkaUvod }, 'Zpět'));
    obal(h('p', { class: 'podnadpis' }, o.disk != null
      ? 'Nový trezor se uloží na tvůj Google Disk do složky PassSAFE. Nastav hlavní heslo.'
      : 'Nastav hlavní heslo. Je to jediné heslo, které si budeš pamatovat.'), form);
    h1.focus();
  }

  // ---- relace přes obnovení stránky: heslo zašifrované klíčem, který nejde vyexportovat (IndexedDB),
  // šifrovaný text jen v sessionStorage této karty (zavřením karty zmizí) a s vypršením = konec nečinnosti
  const RELACE = 'ps-relace';
  async function ulozRelaci(heslo) {
    try {
      if (S.nastaveni.pamatovatObnoveni === false) return vymazRelaci();
      const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(heslo)));
      await U.nastavHodnotu('relaceKlic', k);
      const b = (u) => btoa(String.fromCharCode(...u));
      sessionStorage.setItem(RELACE, JSON.stringify({ iv: b(iv), ct: b(ct), do: 0 }));
      prodluzRelaci();
    } catch (e) { /* bez relace to funguje jako dřív */ }
  }
  function prodluzRelaci() {
    try {
      const r = JSON.parse(sessionStorage.getItem(RELACE) || 'null'); if (!r) return;
      r.do = zamekTermin || 0; sessionStorage.setItem(RELACE, JSON.stringify(r));
    } catch (e) {}
  }
  function vymazRelaci() {
    try { sessionStorage.removeItem(RELACE); } catch (e) {}
    U.nastavHodnotu('relaceKlic', null).catch(() => {});
  }
  async function obnovRelaci() {
    try {
      const r = JSON.parse(sessionStorage.getItem(RELACE) || 'null');
      if (!r || S.nastaveni.pamatovatObnoveni === false) return null;
      if (r.do && Date.now() >= r.do) { vymazRelaci(); return null; }
      const k = await U.hodnota('relaceKlic'); if (!k) return null;
      const z = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: z(r.iv) }, k, z(r.ct)));
    } catch (e) { vymazRelaci(); return null; }
  }

  async function otevrenoHeslem(z, heslo) {
    const t = await Trezor.otevri(z.bytes, heslo);
    const logo = document.querySelector('.uvod .logo');
    if (logo && !bezPohybu()) { logo.classList.add('odemceno'); logo.replaceChildren(ik('lock_open', 38)); await pauza(280); }
    S.trezor = t; S.vstup = true;
    S.ulozeno = z.cas;
    spustTrezor();
    ulozRelaci(heslo);
  }

  async function obrazovkaZamceno(zprava) {
    const ulozeny = await U.nactiTrezor();
    if (!ulozeny) return obrazovkaUvod();
    const inp = h('input', { type: 'password', class: 'inp', id: 'hlavni-heslo', autocomplete: 'off', placeholder: 'Hlavní heslo', 'aria-label': 'Hlavní heslo', required: true });
    const chyba = h('p', { class: 'chyba-txt' });
    const btn = h('button', { type: 'submit', class: 'btn primarni velke' }, 'Odemknout');
    const form = h('form', {
      class: 'formular',
      onsubmit: async (e) => {
        e.preventDefault();
        chyba.textContent = '';
        btn.disabled = true; btn.textContent = 'Odemykám…';
        // požádat o přístup k propojenému souboru, dokud trvá kliknutí uživatele
        U.opravneniSouboru(true).catch(() => {});
        try {
          await otevrenoHeslem(await U.nactiTrezor(), inp.value);
          inp.value = '';
        } catch (err) {
          btn.disabled = false; btn.textContent = 'Odemknout';
          chyba.textContent = err.message === 'SPATNE_HESLO' ? 'Špatné hlavní heslo.' : 'Trezor se nepodařilo otevřít: ' + err.message;
          inp.select();
        }
      }
    }, inp, chyba, btn);

    const bioZap = Bio && await Bio.zapnuto().catch(() => false);
    const odemkniOtiskem = async () => {
      chyba.textContent = '';
      let heslo;
      const vyzva = cekejNaOtisk();
      try {
        heslo = await venku(() => Bio.odemkni());
      } catch (e) {
        vyzva();
        if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') chyba.textContent = 'Otisk se nepodařilo ověřit: ' + (e.message || e.name);
        return;
      }
      vyzva();
      try {
        await otevrenoHeslem(await U.nactiTrezor(), heslo);
      } catch (err) {
        if (err.message === 'SPATNE_HESLO') {
          await Bio.vypni();
          chyba.textContent = 'Hlavní heslo se mezitím změnilo, otisk jsem vypnul. Odemkni heslem a otisk zapni znovu v Nastavení.';
          if (otisk) otisk.remove();
        } else chyba.textContent = 'Trezor se nepodařilo otevřít: ' + err.message;
      }
    };
    const otisk = bioZap ? h('button', { type: 'button', class: 'otisk', 'aria-label': 'Odemknout otiskem prstu', title: 'Odemknout otiskem prstu', onclick: odemkniOtiskem }, ik('finger', 56)) : null;

    obal(
      zprava ? h('p', { class: 'info-txt' }, zprava) : h('p', { class: 'podnadpis' }, bioZap ? 'Přilož prst, nebo zadej hlavní heslo.' : 'Trezor je zamčený.'),
      otisk,
      form,
      h('p', { class: 'drobne' }, 'Naposledy uloženo ' + datum(ulozeny.cas, true))
    );
    if (otisk && !zprava) setTimeout(() => { if (!S.trezor && document.body.contains(otisk)) odemkniOtiskem(); }, 300);
    else if (!matchMedia('(pointer: coarse)').matches) inp.focus();
  }

  async function importuj(soubor, novy) {
    if (!soubor) return;
    const data = await soubor.arrayBuffer();
    const heslo = await zeptejHeslo('Otevřít ' + soubor.name, 'Zadej heslo k tomuto souboru.');
    if (heslo == null) return;
    let t;
    try {
      t = await Trezor.otevri(data, heslo);
    } catch (e) {
      toast(e.message === 'SPATNE_HESLO' ? 'Špatné heslo nebo soubor vyžaduje soubor s klíčem.' : e.message === 'NENI_KDBX' ? 'Tohle není soubor KeePass (.kdbx).' : 'Soubor nejde otevřít: ' + e.message, 'chyba');
      return;
    }
    if (!novy) {
      const ok = await potvrd('Nahradit trezor?', `Aktuální trezor nahradím souborem ${soubor.name}. Současná verze zůstane v historii verzí.` +
        (syncZapnuto() ? ' Změna se pak promítne i na Google Disk.' : ''), 'Nahradit', true);
      if (!ok) return;
    }
    if (t.db.header.versionMajor < 4) t.db.upgrade();
    S.trezor = t;
    if (novy) await ulozSync(null);
    else if (syncZapnuto()) await ulozSync({ verze: '__nahrazeno__', spinavy: true });
    if (Bio) Bio.vypni().catch(() => {});
    await uloz();
    toast('Soubor otevřen a uložen do trezoru');
    S.vybrana = null;
    spustTrezor();
  }

  // ------------------------------------------------------------ import z CSV s mapováním polí
  async function importCSV(seznamSouboru) {
    const I = window.PS_ImportCSV;
    if (!seznamSouboru || !seznamSouboru.length) return;
    const soubory = [];
    for (const f of seznamSouboru) {
      const buf = await f.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buf);
      if (text.includes('\uFFFD')) text = new TextDecoder('windows-1250').decode(buf);
      soubory.push({ name: f.name, text });
    }
    const analyzy = I.analyzuj(soubory).filter((a) => a.hlavicka.length);
    if (!analyzy.length) { toast('V souborech nejsou žádná data', 'chyba'); return; }
    const skryteCile = new Set(['pass', 'cislo', 'cvv', 'pin', 'otp', 'vlastni_skryte']);
    const ukazka = (a, i) => { const r = a.radky.find((x) => (x[i] || '').trim()); return r ? r[i].trim() : ''; };

    const sekce = analyzy.map((a) => {
      const radkyMap = a.hlavicka.map((hl, i) => {
        const vzor = ukazka(a, i);
        const vzorEl = h('span', { class: 'map-vzor' });
        const kresliVzor = () => { vzorEl.textContent = !vzor ? '(prázdné)' : skryteCile.has(a.mapa[i]) ? '••••••' : vzor.length > 40 ? vzor.slice(0, 40) + '…' : vzor; };
        kresliVzor();
        const sel = h('select', { class: 'inp male', 'aria-label': 'Sloupec ' + hl, onchange: (e) => { a.mapa[i] = e.target.value; kresliVzor(); } },
          I.CILE.map(([k, t]) => h('option', { value: k, selected: (a.mapa[i] || '') === k }, t)));
        return h('div', { class: 'map-radek' }, h('div', { class: 'map-sloupec' }, h('b', null, hl || 'Sloupec ' + (i + 1)), vzorEl), sel);
      });
      const katSel = h('select', { class: 'inp male', 'aria-label': 'Kategorie pro ' + a.name, onchange: (e) => { a.typ = e.target.value; } },
        h('option', { value: 'auto' }, 'Automaticky podle obsahu'),
        Kat.seznam().map((k) => h('option', { value: k.id }, k.nazev)));
      return h('section', { class: 'map-soubor' },
        h('h3', null, a.name, h('span', { class: 'drobne' }, ' · ' + pocetText(a.radky.length))),
        h('label', { class: 'nast-radek' }, h('span', null, 'Uložit do kategorie'), katSel),
        radkyMap);
    });
    const dupl = h('input', { type: 'checkbox', checked: true });
    const ok = await new Promise((res) => {
      let v = false;
      const d = dialog(h('div', { class: 'dlg-telo' },
        h('h2', null, 'Import z CSV'),
        h('p', { class: 'drobne' }, 'U každého sloupce vyber, kam patří. Předvyplnil jsem to podle názvů sloupců (aWallet, Chrome, Bitwarden, LastPass, KeePass…). Data se zpracují jen v tomto prohlížeči.'),
        sekce,
        h('label', { class: 'nast-radek' }, h('span', null, 'Přeskočit položky, které už v trezoru jsou'), dupl),
        h('div', { class: 'akce' },
          h('button', { class: 'btn', onclick: () => d.close() }, 'Zrušit'),
          h('button', { class: 'btn primarni', onclick: () => { v = true; d.close(); } }, 'Pokračovat'))
      ), { cls: 'siroky', onclose: () => res(v) });
    });
    if (!ok) return;

    const { polozky } = I.preved(analyzy, Kat);
    const existujici = new Set(dupl.checked ? S.trezor.polozky(false).map(I.klicDuplicity) : []);
    const nove = polozky.filter((p) => !existujici.has(I.klicDuplicity(p)));
    if (!nove.length) { toast(polozky.length ? 'Všechny položky už v trezoru jsou' : 'Nenašel jsem žádné položky', 'chyba'); return; }
    const poKat = {};
    for (const p of nove) poKat[p.type] = (poKat[p.type] || 0) + 1;
    const prehled = Object.entries(poKat).map(([k, n]) => Kat.def(k).nazev + ': ' + n).join(', ');
    const potvrzeno = await potvrd('Naimportovat ' + pocetText(nove.length) + '?',
      prehled + (polozky.length > nove.length ? `. Přeskočím ${polozky.length - nove.length} duplicitních.` : '.') +
      ' Po importu CSV soubory smaž, obsahují hesla nešifrovaně.', 'Importovat');
    if (!potvrzeno) return;
    for (const p of nove) S.trezor.ulozPolozku(p);
    S.trezor.nactiKategorie && S.trezor.nactiKategorie();
    await uloz();
    toast('Naimportováno ' + pocetText(nove.length));
    S.sekce = 'trezor'; S.filtr.typ = 'vse'; S.vybrana = null;
    vykresli();
  }

  // ------------------------------------------------------------ hlavní obrazovka
  function spustTrezor() {
    S.trezor.nactiKategorie();
    if (S.filtr.typ !== 'vse' && !Kat.existuje(S.filtr.typ)) S.filtr.typ = 'vse';
    restartZamku();
    U.opravneniSouboru(false).then((st) => {
      if (st === 'prompt') toast('Propojený soubor zálohy potřebuje znovu povolit v Nastavení', 'info');
    }).catch(() => {});
    if (syncZapnuto() && !S.syncStav) S.syncStav = { st: 'nic', text: 'Google Disk' };
    vykresli();
    if (syncZapnuto()) synchronizuj();
  }

  const NAV = [
    { id: 'prehled', txt: 'Přehled', ik: 'home' },
    { id: 'trezor', txt: 'Trezor', ik: 'lock' },
    { id: 'generator', txt: 'Generátor', ik: 'dice' },
    { id: 'nastaveni', txt: 'Nastavení', ik: 'gear' }
  ];

  function jdi(sekce) {
    S.sekce = sekce;
    S.vyber = null;
    if (sekce === 'nastaveni') S.nastSekce = null;
    S.vybrana = null;
    vykresli();
    window.scrollTo(0, 0);
  }

  // ---------------- navigace Zpět / Nahoru (napojeno na historii prohlížeče → funguje i systémové Zpět)
  const navKlic = () => JSON.stringify([S.sekce, S.filtr.typ, S.filtr.stitek, S.filtr.fav, S.filtr.problem, S.vybrana, S.sekce === 'nastaveni' ? S.nastSekce || null : null]);
  function navZapis() {
    const k = navKlic();
    if (S.navObnova) { S.navObnova = false; S.navKlic = k; return; }
    if (k === S.navKlic) return;
    if (S.navKlic == null) { history.replaceState({ nav: k, hl: 0 }, ''); S.navHloubka = 0; }
    else { S.navHloubka = (S.navHloubka || 0) + 1; history.pushState({ nav: k, hl: S.navHloubka }, ''); }
    S.navKlic = k;
  }
  window.addEventListener('popstate', (e) => {
    if (!S.trezor || !e.state || !e.state.nav) return;
    if (document.querySelector('dialog[open]')) document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    try {
      const [sekce, typ, stitek, fav, problem, vybrana, nastSekce] = JSON.parse(e.state.nav);
      S.sekce = sekce; S.nastSekce = nastSekce || null; Object.assign(S.filtr, { typ, stitek, fav, problem });
      S.vybrana = vybrana && S.trezor.polozka(vybrana) ? vybrana : null;
    } catch (_) { return; }
    S.navHloubka = e.state.hl || 0; S.navObnova = true;
    vykresli();
  });
  const muzeZpet = () => (S.navHloubka || 0) > 0;
  function tlZpet(cls) {
    return h('button', { class: 'btn nav-zpet ' + (cls || ''), title: 'Zpět', 'aria-label': 'Zpět', disabled: !muzeZpet(), onclick: () => { if (muzeZpet()) history.back(); } }, ik('back', 18), h('span', null, 'Zpět'));
  }
  function nahoru(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(n).overflowY)) n.scrollTo({ top: 0, behavior: 'smooth' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function navDolni() {
    return h('div', { class: 'nav-dolni' }, S.sekce === 'prehled' ? null : tlZpet(),
      h('button', { class: 'btn nav-nahoru', title: 'Nahoru', 'aria-label': 'Nahoru', onclick: (e) => nahoru(e.currentTarget) }, ik('up', 18), h('span', null, 'Nahoru')));
  }

  function vykresli() {
    if (!S.trezor) return;
    navZapis();
    const polozky = S.trezor.polozky(false);
    const bocni = h('nav', { class: 'bocni', 'aria-label': 'Hlavní navigace' },
      h('div', { class: 'bocni-logo' }, h('button', { class: 'logo-tl', title: 'Přehled', onclick: () => jdi('prehled') }, ik('shield', 26), h('span', null, 'PassSAFE')), prepinacTematu('vlevo')),
      NAV.filter((n) => n.id !== 'trezor').map((n) => h('button', { class: 'nav-pol' + (S.sekce === n.id ? ' aktivni' : ''), onclick: () => jdi(n.id) }, ik(n.ik), n.txt)),
      h('div', { class: 'bocni-nadpis' }, 'Kategorie'),
      h('button', {
        class: 'nav-pol male' + (S.sekce === 'trezor' && S.filtr.typ === 'vse' && !S.filtr.fav ? ' aktivni' : ''),
        onclick: () => { S.sekce = 'trezor'; S.filtr.typ = 'vse'; S.filtr.fav = false; S.vybrana = null; vykresli(); }
      }, ik('lock', 18), 'Vše', h('span', { class: 'pocet' }, polozky.length || '')),
      h('button', {
        class: 'nav-pol male' + (S.sekce === 'trezor' && S.filtr.fav ? ' aktivni' : ''),
        onclick: () => { S.sekce = 'trezor'; S.filtr.typ = 'vse'; S.filtr.fav = true; S.vybrana = null; vykresli(); }
      }, ik('star', 18), 'Oblíbené', h('span', { class: 'pocet' }, polozky.filter((p) => p.fav).length || '')),
      Kat.seznam().map((k) => {
        const pocet = polozky.filter((p) => p.type === k.id).length;
        return h('button', {
          class: 'nav-pol male' + (S.sekce === 'trezor' && S.filtr.typ === k.id && !S.filtr.fav ? ' aktivni' : ''),
          onclick: () => { S.sekce = 'trezor'; S.filtr.typ = k.id; S.filtr.fav = false; S.vybrana = null; vykresli(); }
        }, ik(k.ikona, 18), k.nazev, h('span', { class: 'pocet' }, pocet || ''));
      }),
      h('button', { class: 'nav-pol male' + (S.sekce === 'kos' ? ' aktivni' : ''), onclick: () => jdi('kos') }, ik('trash', 18), 'Koš'),
      h('div', { class: 'bocni-pata' },
        syncTlacitko(),
        h('span', { id: 'stav-ulozeni', class: 'stav' }),
        h('button', { class: 'btn male', onclick: () => zamkni() }, ik('lock', 18), 'Zamknout'))
    );

    let obsah;
    if (S.sekce === 'generator') obsah = sekceGenerator();
    else if (S.sekce === 'nastaveni') obsah = sekceNastaveni();
    else if (S.sekce === 'kos') obsah = sekceKos();
    else if (S.sekce === 'prehled') obsah = sekcePrehled(polozky);
    else obsah = sekceTrezor(polozky);

    if (S.sekce === 'trezor') {
      const r = obsah.querySelector('.hlavicka-radek'); if (r) r.prepend(tlZpet('ikonove-mobil'));
      const sl = obsah.querySelector('.sloupec-seznam'), fab = sl && sl.querySelector('.fab');
      if (sl) sl.insertBefore(navDolni(), fab);
      const det = obsah.querySelector('.sloupec-detail'); if (det) det.append(navDolni());
    } else {
      if (S.sekce !== 'prehled') obsah.prepend(h('div', { class: 'nav-horni' }, tlZpet()));
      obsah.append(navDolni());
    }

    const spodni = h('nav', { class: 'spodni', 'aria-label': 'Navigace' },
      NAV.map((n) => h('button', { class: 'spodni-pol' + (S.sekce === n.id || (n.id === 'trezor' && S.sekce === 'kos') ? ' aktivni' : ''), onclick: () => jdi(n.id) }, ik(n.ik, 22), h('span', null, n.txt))));

    const prechod = [];
    if (S.vstup) S.vstupDo = Date.now() + 350;
    if (S.vstupDo > Date.now()) prechod.push('vstup');
    else if (S.predSekce && S.predSekce !== S.sekce) prechod.push('prechod-sekce');
    if (S.vybrana && S.vybrana !== S.predVybrana && S.sekce === 'trezor') prechod.push('prechod-detail');
    const animSkore = S.sekce === 'prehled' && (S.vstup || S.predSekce !== 'prehled');
    S.vstup = false; S.predSekce = S.sekce; S.predVybrana = S.vybrana;
    if (prechod.length && !S.klid) setTimeout(() => { const r = document.querySelector('.rozlozeni'); if (r) r.classList.remove('vstup', 'prechod-sekce', 'prechod-detail'); }, 450);
    pozadi(S.sekce === 'trezor' ? 'seznam' : 'jine');
    app.replaceChildren(h('div', { class: 'rozlozeni sekce-' + S.sekce + (S.vybrana ? ' s-detailem' : '') + (S.klid ? ' klid' : '') + (prechod.length && !S.klid ? ' ' + prechod.join(' ') : '') }, bocni, obsah, spodni));
    if (animSkore && !bezPohybu()) {
      const sk = document.querySelector('.skore'); if (sk) { sk.classList.add('nabeh'); setTimeout(() => sk.classList.remove('nabeh'), 750); nabehniCislo(sk.querySelector('b'), +sk.querySelector('b').textContent, 700); }
      document.querySelectorAll('.prehled-dlazdice b').forEach((b) => nabehniCislo(b, +b.textContent, 600));
    }
    if (S.ulozeno) nastavStav('ok');
  }

  // ---------------- seznam položek
  const norm = (x) => String(x || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9@.]+/g, '');

  function filtruj(polozky) {
    const f = S.filtr;
    const q = norm(f.q);
    let out = polozky.filter((p) => {
      if (f.typ !== 'vse' && p.type !== f.typ) return false;
      if (f.fav && !p.fav) return false;
      if (f.stitek && !p.tags.includes(f.stitek)) return false;
      if (f.problem && !(S.problemy && S.problemy[f.problem].has(p.id))) return false;
      if (!q) return true;
      const def = Kat.def(p.type);
      const hledat = [p.title, p.notes, p.tags.join(' '), def.nazev];
      for (const d of Kat.vsechnaPole(def)) if (!Kat.CHRANENE.has(d.kind)) hledat.push(p.f[d.kdbx]);
      for (const c of p.custom) { hledat.push(c.name); if (!c.hidden) hledat.push(c.value); }
      return norm(hledat.join(' ')).includes(q);
    });
    if (S.razeni === 'zmena') out.sort((a, b) => b.modified - a.modified);
    else out.sort((a, b) => (b.fav - a.fav) || a.title.localeCompare(b.title, 'cs'));
    return out;
  }

  // ------------------------------------------------------------ přehled (hlavní obrazovka)
  const PROBLEM_TXT = { unik: 'Hesla nalezená v únicích dat', slabe: 'Slabá hesla', opak: 'Opakovaná hesla', stare: 'Hesla starší než rok', karty: 'Karty, které končí nebo už prošly' };
  const ROK = 365 * 24 * 3600 * 1000;

  function analyzaBezpecnosti(polozky) {
    const sHeslem = polozky.filter((p) => p.f.Password);
    const slabe = new Set(), opak = new Set(), stare = new Set(), karty = new Set();
    const podleHesla = new Map();
    for (const p of sHeslem) {
      if (G.odhad(p.f.Password) < 50) slabe.add(p.id);
      if (p.modified && Date.now() - p.modified > ROK) stare.add(p.id);
      const a = podleHesla.get(p.f.Password) || []; a.push(p.id); podleHesla.set(p.f.Password, a);
    }
    for (const ids of podleHesla.values()) if (ids.length > 1) ids.forEach((id) => opak.add(id));
    const konciKarty = [];
    for (const p of polozky) {
      const m = String(p.f.Platnost || '').match(/^(\d{2})\s*\/\s*(\d{2})$/);
      if (!m) continue;
      const konec = new Date(2000 + +m[2], +m[1], 1).getTime();
      const zbyva = konec - Date.now();
      if (zbyva < 60 * 24 * 3600 * 1000) { karty.add(p.id); konciKarty.push({ p, prosla: zbyva <= 0 }); }
    }
    const unik = new Set(sHeslem.filter((p) => S.uniky && S.uniky.hesla.get(p.f.Password) > 0).map((p) => p.id));
    const spatne = new Set([...unik, ...slabe, ...opak, ...stare]);
    const skore = sHeslem.length ? Math.round(100 * (1 - (unik.size * 1.5 + slabe.size * 1 + opak.size * 0.8 + stare.size * 0.3) / (sHeslem.length * 2.1))) : 100;
    return { unik, slabe, opak, stare, karty, konciKarty, skore: Math.max(0, Math.min(100, skore)), sHeslem: sHeslem.length, vPoradku: sHeslem.length - spatne.size };
  }

  // ---- kontrola úniků (Have I Been Pwned, k-anonymita: odchází jen prvních 5 znaků SHA-1 otisku)
  async function sha1Hex(t) {
    const b = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(t)));
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  async function zkontrolujUniky() {
    const hesla = [...new Set(S.trezor.polozky(false).map((p) => p.f.Password).filter(Boolean))];
    if (!hesla.length) { toast('V trezoru nejsou žádná hesla'); return; }
    S.uniky = { hesla: new Map(), cas: 0, bezi: true }; vykresli();
    const podlePrefixu = new Map();
    for (const h0 of hesla) { const x = await sha1Hex(h0); const pr = x.slice(0, 5); (podlePrefixu.get(pr) || podlePrefixu.set(pr, []).get(pr)).push([h0, x.slice(5)]); }
    let chyba = false;
    const fronta = [...podlePrefixu.entries()];
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (fronta.length) {
        const [pr, seznam] = fronta.shift();
        try {
          const r = await fetch('https://api.pwnedpasswords.com/range/' + pr, { headers: { 'Add-Padding': 'true' }, cache: 'no-store', referrerPolicy: 'no-referrer' });
          if (!r.ok) throw new Error(r.status);
          const mapa = new Map((await r.text()).split('\n').map((l) => { const [suf, n] = l.trim().split(':'); return [suf, +n]; }));
          for (const [h0, suf] of seznam) S.uniky.hesla.set(h0, mapa.get(suf) || 0);
        } catch (e) { chyba = true; }
      }
    }));
    S.uniky.bezi = false; S.uniky.cas = Date.now(); S.uniky.chyba = chyba;
    const n = S.trezor.polozky(false).filter((p) => p.f.Password && S.uniky.hesla.get(p.f.Password) > 0).length;
    toast(chyba ? 'Kontrola se nepovedla celá, zkontroluj připojení' : n ? `Nalezeno ${pocetText(n)} s uniklým heslem` : 'Žádné heslo nebylo nalezeno v únicích', chyba || n ? 'chyba' : undefined);
    if (S.sekce === 'prehled') vykresli();
  }

  function sekcePrehled(polozky) {
    const a = analyzaBezpecnosti(polozky);
    S.problemy = a;
    const otevriFiltr = (problem) => { S.sekce = 'trezor'; S.filtr = Object.assign({}, S.filtr, { typ: 'vse', fav: false, stitek: null, q: '', problem }); S.vybrana = null; vykresli(); };
    const otevriPolozku = (p) => { S.sekce = 'trezor'; S.filtr.problem = null; S.vybrana = p.id; vykresli(); };
    const barva = a.skore >= 80 ? 'ok' : a.skore >= 50 ? 'warn' : 'danger';
    const dlazdice = (klic, n, txt, ikona) => h('button', { class: 'prehled-dlazdice' + (n ? ' je' : ''), disabled: !n, onclick: () => otevriFiltr(klic) },
      ik(ikona, 20), h('b', null, String(n)), h('span', null, txt));
    const radekPolozky = (p, pod) => h('button', { class: 'prehled-polozka', onclick: () => otevriPolozku(p) },
      h('span', { class: 'avatar' }, ik(Kat.def(p.type).ikona, 18)),
      h('span', { class: 'polozka-text' }, h('span', { class: 'polozka-nazev' }, p.title || 'Bez názvu'), h('span', { class: 'polozka-pod' }, pod)));

    const obl = polozky.filter((p) => p.fav).sort((x, y) => x.title.localeCompare(y.title, 'cs')).slice(0, 6);
    const posledni = polozky.slice().sort((x, y) => y.modified - x.modified).slice(0, 5);

    const upozorneni = [];
    for (const k of a.konciKarty) upozorneni.push(h('li', null, ik('card', 16), k.p.title + (k.prosla ? ' – karta už prošla' : ' – karta brzy končí (' + k.p.f.Platnost + ')')));
    if (a.unik.size) upozorneni.push(h('li', null, ik('alert', 16), pocetText(a.unik.size) + ' s heslem nalezeným v únicích dat – změň je'));
    if (a.stare.size) upozorneni.push(h('li', null, ik('history', 16), pocetText(a.stare.size) + ' s heslem starším než rok'));
    if (syncZapnuto() && S.sync.spinavy) upozorneni.push(h('li', null, ik('cloud', 16), 'Změny čekají na odeslání na Google Disk'));
    if (!syncZapnuto()) upozorneni.push(h('li', null, ik('cloud', 16), 'Trezor se nesynchronizuje s Google Diskem'));

    const bannerDisk = bannerSync(polozky.length);
    return h('div', { class: 'obsah prehled' },
      bannerDisk ? h('div', { class: 'prehled-banner' }, bannerDisk) : null,
      h('section', { class: 'karta prehled-hlava' },
        h('div', null, h('h1', null, 'Přehled'), h('p', { class: 'drobne' }, pocetText(polozky.length) + ' v trezoru')),
        h('div', { class: 'akce' },
          h('button', { class: 'btn primarni', onclick: () => novaPolozka() }, ik('plus', 18), 'Nová položka'),
          h('button', { class: 'btn', onclick: () => jdi('generator') }, ik('dice', 18), 'Generátor'),
          h('button', { class: 'btn', onclick: () => zamkni() }, ik('lock', 18), 'Zamknout'))),

      h('section', { class: 'karta prehled-bezpecnost' },
        h('h2', null, 'Bezpečnost hesel'),
        h('div', { class: 'skore-radek' },
          h('div', { class: 'skore ' + barva, style: '--p:' + a.skore }, h('b', null, String(a.skore)), h('span', null, 'ze 100')),
          h('p', { class: 'drobne' }, a.sHeslem ? `${a.vPoradku} z ${a.sHeslem} hesel je v pořádku. Klepnutím na číslo zobrazíš položky.` : 'Zatím tu nejsou žádná hesla.')),
        h('div', { class: 'unik-radek' },
          S.uniky && S.uniky.bezi ? h('span', { class: 'drobne' }, 'Kontroluji úniky…')
            : h('button', { class: 'btn male', onclick: zkontrolujUniky }, ik('shield', 16), S.uniky ? 'Zkontrolovat úniky znovu' : 'Zkontrolovat úniky hesel'),
          h('span', { class: 'drobne' }, S.uniky && S.uniky.cas ? 'Zkontrolováno ' + datum(S.uniky.cas, true) + '.' : 'Porovná hesla s databází uniklých hesel. Odchází jen prvních 5 znaků otisku hesla, heslo nikdy.')),
        h('div', { class: 'prehled-dlazdice-mrizka' + (S.uniky && S.uniky.cas ? ' ctyri' : '') },
          S.uniky && S.uniky.cas ? dlazdice('unik', a.unik.size, 'v únicích', 'alert') : null,
          dlazdice('slabe', a.slabe.size, 'slabých', 'alert'),
          dlazdice('opak', a.opak.size, 'opakovaných', 'copy'),
          dlazdice('stare', a.stare.size, 'starších než rok', 'history'))),

      h('section', { class: 'karta' }, h('h2', null, 'Upozornění'),
        upozorneni.length ? h('ul', { class: 'prehled-upozorneni' }, upozorneni) : h('p', { class: 'drobne' }, 'Vše v pořádku, nic nevyžaduje pozornost.')),

      h('section', { class: 'karta' }, h('h2', null, 'Oblíbené'),
        obl.length ? h('div', { class: 'prehled-seznam' }, obl.map((p) => radekPolozky(p, podtitul(p) || Kat.def(p.type).nazev)))
          : h('p', { class: 'drobne' }, 'Hvězdičkou v detailu položky si přidáš oblíbené sem.')),

      h('section', { class: 'karta' }, h('h2', null, 'Naposledy upravené'),
        posledni.length ? h('div', { class: 'prehled-seznam' }, posledni.map((p) => radekPolozky(p, datum(p.modified, true)))) : h('p', { class: 'drobne' }, 'Zatím nic.')),

      h('section', { class: 'karta' }, h('h2', null, 'Kategorie'),
        h('div', { class: 'prehled-kategorie' }, Kat.seznam().map((k) => {
          const n = polozky.filter((p) => p.type === k.id).length;
          return h('button', { class: 'prehled-kat', onclick: () => { S.sekce = 'trezor'; S.filtr.typ = k.id; S.filtr.fav = false; S.filtr.problem = null; S.vybrana = null; vykresli(); } },
            ik(k.ikona, 18), h('span', null, k.nazev), h('b', null, String(n)));
        })))
    );
  }

  function sekceTrezor(polozky) {
    const vysledky = filtruj(polozky);
    const hledani = h('input', {
      type: 'search', class: 'inp hledat', id: 'hledat', placeholder: 'Hledat…', value: S.filtr.q, 'aria-label': 'Hledat',
      oninput: (e) => { S.filtr.q = e.target.value; prekresliSeznam(polozky); }
    });
    const cipy = h('div', { class: 'cipy mobil-jen', role: 'toolbar', 'aria-label': 'Filtr kategorie' },
      h('button', { class: 'cip' + (S.filtr.typ === 'vse' && !S.filtr.fav ? ' aktivni' : ''), onclick: () => { S.filtr.typ = 'vse'; S.filtr.fav = false; vykresli(); } }, 'Vše'),
      h('button', { class: 'cip' + (S.filtr.fav ? ' aktivni' : ''), onclick: () => { S.filtr.fav = !S.filtr.fav; vykresli(); } }, ik('star', 14), 'Oblíbené'),
      Kat.seznam().map((k) => h('button', { class: 'cip' + (S.filtr.typ === k.id ? ' aktivni' : ''), onclick: () => { S.filtr.typ = S.filtr.typ === k.id ? 'vse' : k.id; vykresli(); } }, ik(k.ikona, 14), k.nazev))
    );
    const stitky = S.trezor.stitky();
    const stitkyEl = stitky.length ? h('div', { class: 'cipy stitky', 'aria-label': 'Štítky' },
      stitky.map(([t, n]) => h('button', { class: 'cip stitek' + (S.filtr.stitek === t ? ' aktivni' : ''), onclick: () => { S.filtr.stitek = S.filtr.stitek === t ? null : t; vykresli(); } }, '#' + t, h('span', { class: 'pocet' }, n)))) : null;

    const razeni = h('select', { class: 'razeni', 'aria-label': 'Řazení', onchange: (e) => { S.razeni = e.target.value; prekresliSeznam(polozky); } },
      h('option', { value: 'nazev', selected: S.razeni === 'nazev' }, 'Podle názvu'),
      h('option', { value: 'zmena', selected: S.razeni === 'zmena' }, 'Poslední změna'));

    const seznam = h('ul', { class: 'seznam', id: 'seznam' });
    naplnSeznam(seznam, vysledky, polozky.length);

    const sloupec = h('section', { class: 'sloupec-seznam' },
      h('header', { class: 'hlavicka' },
        h('div', { class: 'hlavicka-radek' }, hledani,
          h('button', { class: 'btn primarni pc-jen', 'aria-label': 'Přidat položku', onclick: () => novaPolozka() }, ik('plus', 18), 'Nová'),
          syncTlacitko('mobil-jen ikonove'),
          prepinacTematu('mobil-jen'),
          h('button', { class: 'btn ikonove mobil-jen', 'aria-label': 'Zamknout', title: 'Zamknout', onclick: () => zamkni() }, ik('lock'))),
        cipy, stitkyEl,
        S.filtr.problem ? h('div', { class: 'filtr-problem' }, ik('alert', 16), PROBLEM_TXT[S.filtr.problem],
          h('button', { class: 'btn male', onclick: () => { S.filtr.problem = null; vykresli(); } }, 'Zrušit filtr')) : null,
        h('div', { class: 'radek-info' }, h('span', { id: 'pocet-vysledku' }, pocetText(vysledky.length)),
          h('button', { class: 'btn male vybrat-tl' + (S.vyber ? ' aktivni' : ''), onclick: () => { S.vyber = S.vyber ? null : new Set(); S.vybrana = null; vykresli(); } }, ik('check', 16), S.vyber ? 'Zrušit výběr' : 'Vybrat'), razeni),
        hromadnaLista(vysledky)),
      bannerSync(polozky.length),
      seznam,
      h('button', { class: 'fab', 'aria-label': 'Přidat položku', onclick: () => novaPolozka() }, ik('plus', 28)));

    const detail = h('section', { class: 'sloupec-detail' }, S.vybrana ? detailPolozky(S.vybrana) : prazdnyDetail(polozky.length));
    return h('div', { class: 'obsah dva-sloupce' }, sloupec, detail);
  }

  function pocetText(n) {
    return n === 1 ? '1 položka' : n >= 2 && n <= 4 ? `${n} položky` : `${n} položek`;
  }

  function prekresliSeznam(polozky) {
    const v = filtruj(polozky);
    naplnSeznam($('#seznam'), v, polozky.length);
    $('#pocet-vysledku').textContent = pocetText(v.length);
  }

  function naplnSeznam(ul, vysledky, celkem) {
    ul.replaceChildren();
    if (!vysledky.length) {
      ul.append(h('li', { class: 'prazdno' }, celkem ? 'Nic nenalezeno.' : 'Trezor je zatím prázdný. Přidej první položku tlačítkem +.'));
      return;
    }
    for (const p of vysledky) {
      const def = Kat.def(p.type);
      const heslo = p.f.Password;
      const vyb = S.vyber && S.vyber.has(p.id);
      ul.append(h('li', { class: 'polozka' + (S.vybrana === p.id && !S.vyber ? ' vybrana' : '') + (vyb ? ' oznacena' : '') },
        S.vyber ? h('input', { type: 'checkbox', class: 'vyber-box', checked: vyb, 'aria-label': 'Vybrat ' + p.title, onchange: () => { prepniVyber(p.id); } }) : null,
        h('button', { class: 'polozka-hlavni', onclick: () => { if (S.vyber) { prepniVyber(p.id); return; } S.vybrana = p.id; vykresli(); } },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, ik(def.ikona)),
          h('span', { class: 'polozka-text' },
            h('span', { class: 'polozka-nazev' }, p.fav ? ik('star', 14, 'hvezdicka') : null, p.title || 'Bez názvu'),
            h('span', { class: 'polozka-pod' }, podtitul(p) || def.nazev))),
        heslo && smiKopirovatHesla() && !S.vyber ? h('button', { class: 'btn ikonove kopir', title: 'Kopírovat heslo', 'aria-label': 'Kopírovat heslo ' + p.title, onclick: () => kopiruj(heslo, 'Heslo zkopírováno') }, ik('copy')) : null));
    }
  }

  // ---- hromadné úpravy
  function prepniVyber(id) { if (S.vyber.has(id)) S.vyber.delete(id); else S.vyber.add(id); S.klid = true; vykresli(); S.klid = false; }
  function hromadnaLista(vysledky) {
    if (!S.vyber) return null;
    const ids = [...S.vyber].filter((id) => S.trezor.polozka(id));
    const n = ids.length;
    return h('div', { class: 'hromadna-lista', role: 'toolbar', 'aria-label': 'Hromadné úpravy' },
      h('span', { class: 'hl-pocet' }, n ? 'Vybráno ' + n : 'Klepni na položky'),
      h('button', { class: 'btn male', onclick: () => { const vse = vysledky.every((p) => S.vyber.has(p.id)); vysledky.forEach((p) => vse ? S.vyber.delete(p.id) : S.vyber.add(p.id)); vykresli(); } }, vysledky.length && vysledky.every((p) => S.vyber.has(p.id)) ? 'Nic' : 'Vše'),
      h('button', { class: 'btn male', disabled: !n, onclick: () => presunDialog(null, ids) }, ik('move', 16), 'Přesunout'),
      h('button', { class: 'btn male', disabled: !n, onclick: async () => { const fav = !ids.every((id) => S.trezor.polozka(id).fav); ids.forEach((id) => { const x = S.trezor.polozka(id); x.fav = fav; S.trezor.ulozPolozku(x); }); vykresli(); await uloz(); toast(fav ? 'Přidáno do oblíbených' : 'Odebráno z oblíbených'); } }, ik('star', 16), 'Oblíbené'),
      h('button', { class: 'btn male nebezpeci', disabled: !n, onclick: async () => {
        if (!(await potvrd('Přesunout do koše?', `${pocetText(n)} přesunu do koše. Odtud je jde obnovit.`, 'Přesunout do koše', true))) return;
        ids.forEach((id) => S.trezor.smaz(id)); S.vyber = new Set(); vykresli(); await uloz(); toast(pocetText(n) + ' v koši');
      } }, ik('trash', 16), 'Do koše'),
      h('button', { class: 'btn male primarni', onclick: () => { S.vyber = null; vykresli(); } }, 'Hotovo'));
  }

  function bannerSync(pocet) {
    if (!syncZapnuto()) {
      return h('div', { class: 'banner' },
        h('span', null, 'Trezor je zatím jen v tomto zařízení.'),
        h('button', { class: 'btn male primarni', onclick: pripojDisk }, ik('google', 16), 'Připojit Google Disk'));
    }
    if (!pocet) return null;
    return null;
  }

  function prazdnyDetail(pocet) {
    return h('div', { class: 'detail-prazdny' },
      ik('shield', 72),
      h('p', null, pocet ? 'Vyber položku ze seznamu.' : 'Začni přidáním první položky.'),
      h('button', { class: 'btn primarni', onclick: () => novaPolozka() }, ik('plus', 18), 'Nová položka'));
  }

  // ---------------- detail položky
  function radekPole(label, hodnota, o) {
    o = o || {};
    if (!hodnota) return null;
    const skryte = !!o.skryte;
    const val = h(o.vice ? 'pre' : 'span', { class: 'pole-hodnota' + (skryte ? ' skryte' : '') + (o.mono ? ' mono' : '') }, skryte ? '••••••••••' : hodnota);
    let odkryto = false;
    const oko = skryte ? h('button', {
      class: 'btn ikonove', 'aria-label': 'Zobrazit ' + label, title: 'Zobrazit / skrýt',
      onclick: () => { odkryto = !odkryto; val.textContent = odkryto ? hodnota : '••••••••••'; val.classList.toggle('skryte', !odkryto); }
    }, ik('eye')) : null;
    const odkaz = o.url ? h('a', { class: 'btn ikonove', href: /^[a-z]+:\/\//i.test(hodnota) ? hodnota : 'https://' + hodnota, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Otevřít', title: 'Otevřít' }, ik('open')) : null;
    return h('div', { class: 'pole' },
      h('div', { class: 'pole-label' }, label),
      h('div', { class: 'pole-radek' }, val,
        h('div', { class: 'pole-akce' }, oko, odkaz,
          skryte && !smiKopirovatHesla() ? null :
          h('button', { class: 'btn ikonove', 'aria-label': 'Kopírovat ' + label, title: 'Kopírovat', onclick: () => kopiruj(hodnota, label + ' zkopírováno') }, ik('copy')))));
  }

  // ---- 2FA kódy (TOTP, RFC 6238): tajný klíč base32 nebo otpauth:// odkaz
  function totpParam(v) {
    let secret = String(v || '').trim(), digits = 6, period = 30, alg = 'SHA-1';
    if (/^otpauth:/i.test(secret)) {
      try {
        const u = new URL(secret); const q = u.searchParams;
        secret = q.get('secret') || ''; digits = +q.get('digits') || 6; period = +q.get('period') || 30;
        alg = { SHA256: 'SHA-256', SHA512: 'SHA-512' }[(q.get('algorithm') || '').toUpperCase()] || 'SHA-1';
      } catch (e) { return null; }
    }
    secret = secret.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
    if (!/^[A-Z2-7]{8,}$/.test(secret)) return null;
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bity = '';
    for (const c of secret) bity += A.indexOf(c).toString(2).padStart(5, '0');
    const klic = new Uint8Array(Math.floor(bity.length / 8)).map((_, i) => parseInt(bity.slice(i * 8, i * 8 + 8), 2));
    return { klic, digits: Math.min(10, Math.max(6, digits)), period: Math.max(10, period), alg };
  }
  async function totpKod(par, cas) {
    const citac = Math.floor(cas / 1000 / par.period), b = new DataView(new ArrayBuffer(8));
    b.setUint32(0, Math.floor(citac / 2 ** 32)); b.setUint32(4, citac >>> 0);
    const k = await crypto.subtle.importKey('raw', par.klic, { name: 'HMAC', hash: par.alg }, false, ['sign']);
    const hm = new Uint8Array(await crypto.subtle.sign('HMAC', k, b.buffer)), o = hm[hm.length - 1] & 15;
    const n = ((hm[o] & 127) << 24 | hm[o + 1] << 16 | hm[o + 2] << 8 | hm[o + 3]) % 10 ** par.digits;
    return String(n).padStart(par.digits, '0');
  }
  function radekTotp(tajny) {
    const par = totpParam(tajny);
    if (!par) return null;
    const kod = h('span', { class: 'pole-hodnota mono totp-kod' }, '······');
    const kruh = h('span', { class: 'totp-kruh', 'aria-hidden': 'true' });
    let aktualni = '';
    const el = h('div', { class: 'pole' }, h('div', { class: 'pole-label' }, '2FA kód'),
      h('div', { class: 'pole-radek' }, kod, h('div', { class: 'pole-akce' }, kruh,
        h('button', { class: 'btn ikonove', 'aria-label': 'Kopírovat 2FA kód', title: 'Kopírovat', onclick: () => kopiruj(aktualni, '2FA kód zkopírován') }, ik('copy')))));
    const tik = async () => {
      if (!el.isConnected && aktualni) { clearInterval(t); return; }
      const ted = Date.now(), zbyva = par.period - (Math.floor(ted / 1000) % par.period);
      kruh.style.setProperty('--p', String(Math.round(100 * zbyva / par.period)));
      kruh.textContent = String(zbyva);
      kruh.classList.toggle('konci', zbyva <= 5);
      const k = await totpKod(par, ted).catch(() => null);
      if (k && k !== aktualni) { aktualni = k; kod.textContent = k.slice(0, Math.ceil(k.length / 2)) + ' ' + k.slice(Math.ceil(k.length / 2)); }
    };
    const t = setInterval(tik, 1000); tik();
    return el;
  }

  const volbyPole = (d) => ({
    skryte: Kat.CHRANENE.has(d.kind), url: d.kind === 'url', vice: d.kind === 'secretarea' || d.kind === 'textarea',
    mono: d.kind === 'password' || d.kind === 'secret'
  });

  function presunDialog(p, ids) {
    ids = ids || [p.id];
    const d = dialog(h('div', { class: 'dlg-telo' },
      h('h2', null, 'Přesunout do kategorie'),
      h('p', { class: 'drobne' }, (p ? `„${p.title}“` : pocetText(ids.length)) + ' – vyplněná pole, která nová kategorie nemá, zůstanou zachovaná jako vlastní pole.'),
      h('div', { class: 'typy-mrizka' },
        Kat.seznam().filter((k) => !p || k.id !== p.type).map((k) => h('button', {
          class: 'typ-volba', onclick: async () => {
            d.close();
            ids.forEach((id) => S.trezor.presun(id, k.id));
            vykresli();
            await uloz();
            toast((ids.length > 1 ? pocetText(ids.length) + ' přesunuto' : 'Přesunuto') + ' do kategorie ' + k.nazev);
          }
        }, h('span', { class: 'avatar' }, ik(k.ikona)), k.nazev))),
      h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Zrušit'))));
  }

  function historieHeselEl(p) {
    const hist = S.trezor.historieHesel(p.id);
    if (!hist.length) return null;
    return h('details', { class: 'rozbal historie-hesel' },
      h('summary', null, ik('history', 16), ` Předchozí hesla (${hist.length})`),
      hist.map((x) => h('div', { class: 'historie-radek' },
        radekPole(x.cas ? 'Používáno do ' + datum(x.cas, true) : 'Starší heslo', x.heslo, { skryte: true, mono: true }),
        h('button', { class: 'btn male', onclick: async () => {
          if (!(await potvrd('Vrátit toto heslo?', 'Současné heslo se uloží do historie a toto se znovu stane aktuálním.', 'Vrátit heslo'))) return;
          p.f.Password = x.heslo; S.trezor.ulozPolozku(p); vykresli(); await uloz(); toast('Heslo vráceno');
        } }, 'Vrátit'))));
  }

  function detailPolozky(id) {
    const p = S.trezor.polozka(id);
    if (!p) { S.vybrana = null; return prazdnyDetail(1); }
    const def = Kat.def(p.type);
    const pole = Kat.vsechnaPole(def).map((d) => radekPole(d.label, p.f[d.kdbx], volbyPole(d)));
    return h('article', { class: 'detail' },
      h('header', { class: 'detail-hlavicka' },
        h('button', { class: 'btn ikonove zpet', 'aria-label': 'Zpět na seznam', onclick: () => { S.vybrana = null; vykresli(); } }, ik('back')),
        h('span', { class: 'avatar velky', 'aria-hidden': 'true' }, ik(def.ikona, 26)),
        h('div', { class: 'detail-nazev' }, h('h2', null, p.title), h('span', { class: 'odznak' }, def.nazev)),
        h('button', {
          class: 'btn ikonove hvezda' + (p.fav ? ' zapnuto' : ''), 'aria-label': p.fav ? 'Odebrat z oblíbených' : 'Přidat do oblíbených', title: 'Oblíbené',
          onclick: async () => { p.fav = !p.fav; S.trezor.ulozPolozku(p); vykresli(); await uloz(); }
        }, ik('star', 22))),
      h('div', { class: 'detail-pole' },
        pole,
        p.custom.filter((c) => c.name === 'otp').map((c) => radekTotp(c.value)),
        p.custom.map((c) => radekPole(c.name === 'otp' ? '2FA – tajný klíč' : c.name, c.value, { skryte: c.hidden, mono: c.hidden, vice: c.value.includes('\n') })),
        radekPole(p.type === 'note' ? 'Text poznámky' : 'Poznámka', p.notes, { vice: true }),
        p.tags.length ? h('div', { class: 'pole' }, h('div', { class: 'pole-label' }, 'Štítky'),
          h('div', { class: 'cipy' }, p.tags.map((t) => h('button', { class: 'cip stitek', onclick: () => { S.filtr.stitek = t; S.vybrana = null; vykresli(); } }, '#' + t)))) : null,
        historieHeselEl(p)),
      h('footer', { class: 'detail-pata' },
        h('div', { class: 'drobne' }, `Vytvořeno ${datum(p.created)} · Změněno ${datum(p.modified, true)}` + (p.historyCount ? ` · starší verze: ${p.historyCount}` : '')),
        h('div', { class: 'akce' },
          h('button', {
            class: 'btn nebezpeci', onclick: async () => {
              if (!(await potvrd('Smazat položku?', `„${p.title}“ přesunu do koše. Odtud ji jde obnovit.`, 'Přesunout do koše', true))) return;
              S.trezor.smaz(p.id); S.vybrana = null; vykresli(); await uloz(); toast('Přesunuto do koše');
            }
          }, ik('trash', 18), 'Smazat'),
          h('button', { class: 'btn', onclick: () => presunDialog(p) }, ik('move', 18), 'Přesunout'),
          h('button', { class: 'btn primarni', onclick: () => editor(p) }, ik('edit', 18), 'Upravit'))));
  }

  // ---------------- editor položky
  function novaPolozka(typ) {
    const otevri = (t) => editor({ id: null, type: t, title: '', f: {}, notes: '', tags: S.filtr.stitek ? [S.filtr.stitek] : [], fav: false, custom: [] });
    if (typ) return otevri(typ);
    if (S.filtr.typ !== 'vse' && Kat.existuje(S.filtr.typ)) return otevri(S.filtr.typ);
    const d = dialog(h('div', { class: 'dlg-telo' },
      h('h2', null, 'Nová položka'),
      h('div', { class: 'typy-mrizka' },
        Kat.seznam().map((k) => h('button', { class: 'typ-volba', onclick: () => { d.close(); otevri(k.id); } },
          h('span', { class: 'avatar' }, ik(k.ikona)), k.nazev))),
      h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Zrušit'))));
  }

  let poleCit = 0;
  function polePrvek(d, hodnota) {
    const id = 'f-' + (++poleCit);
    const tajne = d.kind === 'password' || d.kind === 'secret';
    let inp;
    if (d.kind === 'select') {
      const opts = d.opts || [];
      inp = h('select', { class: 'inp', id },
        h('option', { value: '' }, '—'),
        opts.map((o) => h('option', { value: o, selected: o === hodnota }, o)));
      if (hodnota && !opts.includes(hodnota)) inp.append(h('option', { value: hodnota, selected: true }, hodnota));
    } else if (d.kind === 'secretarea' || d.kind === 'textarea') {
      inp = h('textarea', { class: 'inp' + (d.kind === 'secretarea' ? ' mono' : ''), id, rows: 3, spellcheck: 'false' }, hodnota || '');
    } else {
      inp = h('input', {
        class: 'inp' + (tajne ? ' mono tajne' : ''), id, value: hodnota || '',
        // skrytá pole nejsou type=password, aby je správce hesel prohlížeče nenabízel ukládat
        type: tajne ? 'text' : d.kind === 'url' ? 'url' : d.kind === 'email' ? 'email' : d.kind === 'date' ? 'date' : 'text',
        inputmode: d.kind === 'number' ? 'numeric' : null,
        autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', 'data-1p-ignore': true, 'data-lpignore': 'true',
        spellcheck: 'false'
      });
    }
    inp.dataset.kdbx = d.kdbx;
    const prvky = [inp];
    if (tajne) {
      prvky.push(h('button', { type: 'button', class: 'btn ikonove', 'aria-label': 'Zobrazit ' + d.label, onclick: () => { inp.classList.toggle('tajne'); } }, ik('eye')));
    }
    if (d.kind === 'password') {
      prvky.push(h('button', {
        type: 'button', class: 'btn ikonove', 'aria-label': 'Vygenerovat heslo', title: 'Vygenerovat heslo',
        onclick: async () => { const v = await vyberHeslo(); if (v) { inp.value = v; inp.classList.remove('tajne'); inp.dispatchEvent(new Event('input')); } }
      }, ik('dice')));
    }
    inp.addEventListener('input', () => { const b = inp.closest('.f-pole'); if (b) { b.classList.remove('spatne'); b.querySelector('.f-chyba').textContent = ''; } });
    return h('div', { class: 'f-pole' },
      h('label', { for: id }, d.label, d.req ? h('span', { class: 'povinne' }, ' *') : null),
      h('div', { class: 'f-radek' }, prvky),
      d.kind === 'password' ? silomer(inp) : null,
      h('div', { class: 'f-chyba', 'aria-live': 'polite' }));
  }

  function editor(puvodni) {
    const p = kopie(puvodni);
    const titul = h('input', { class: 'inp', id: 'f-title', value: p.title, autocomplete: 'off', placeholder: 'např. Seznam e-mail, router v obýváku', oninput: () => { const b = titul.closest('.f-pole'); b.classList.remove('spatne'); b.querySelector('.f-chyba').textContent = ''; } });
    const poleBox = h('div', { class: 'pole-box' });
    const precti = () => { poleBox.querySelectorAll('[data-kdbx]').forEach((el) => { p.f[el.dataset.kdbx] = el.value; }); };
    const kresliPole = () => { poleBox.replaceChildren(...Kat.vsechnaPole(Kat.def(p.type)).map((d) => polePrvek(d, p.f[d.kdbx]))); };
    kresliPole();
    const katSel = h('select', { class: 'inp', id: 'f-kat', onchange: () => { precti(); p.type = katSel.value; kresliPole(); nadpis.textContent = (p.id ? 'Upravit položku' : 'Nová položka'); } },
      Kat.seznam().map((k) => h('option', { value: k.id, selected: k.id === p.type }, k.nazev)));
    const stitky = h('input', { class: 'inp', id: 'f-tags', value: p.tags.join(', '), placeholder: 'např. práce, rodina', autocomplete: 'off', list: 'stitky-list' });
    const stitkyList = h('datalist', { id: 'stitky-list' }, S.trezor.stitky().map(([t]) => h('option', { value: t })));
    const pozn = h('textarea', { class: 'inp', id: 'f-notes', rows: p.type === 'note' ? 10 : 3 }, p.notes);
    const fav = h('input', { type: 'checkbox', id: 'f-fav', checked: p.fav });
    const vlastni = h('div', { class: 'vlastni' });
    const pridejVlastni = (c) => {
      const n = h('input', { class: 'inp', value: c.name, placeholder: 'Název pole', 'aria-label': 'Název pole' });
      const v = h('input', { class: 'inp' + (c.hidden ? ' mono tajne' : ''), value: c.value, placeholder: 'Hodnota', 'aria-label': 'Hodnota', type: 'text', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', 'data-1p-ignore': true, 'data-lpignore': 'true' });
      const sk = h('input', { type: 'checkbox', checked: c.hidden, onchange: () => { v.classList.toggle('tajne', sk.checked); v.classList.toggle('mono', sk.checked); } });
      const radek = h('div', { class: 'vlastni-radek' }, n, v,
        h('label', { class: 'check male', title: 'Skryté (šifrované) pole' }, sk, 'skryté'),
        h('button', { type: 'button', class: 'btn ikonove', 'aria-label': 'Odebrat pole', onclick: () => radek.remove() }, ik('close', 18)));
      radek._data = () => ({ name: n.value.trim(), value: v.value, hidden: sk.checked });
      vlastni.append(radek);
    };
    p.custom.forEach(pridejVlastni);
    const chyba = h('p', { class: 'chyba-txt' });
    const nadpis = h('h2', null, p.id ? 'Upravit položku' : 'Nová položka');

    const form = h('form', {
      class: 'dlg-telo editor', novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        precti();
        // kontrola polí: povinná a formát
        const def = Kat.def(p.type);
        let prvni = null;
        const pozor = [];
        const ukaz = (el, text) => { const b = el.closest('.f-pole'); b.classList.add('spatne'); b.querySelector('.f-chyba').textContent = text; if (!prvni) prvni = el; };
        if (!titul.value.trim() && p.f.SSID) titul.value = p.f.SSID.trim();
        if (!titul.value.trim()) ukaz(titul, 'Povinné pole');
        for (const d of Kat.vsechnaPole(def)) {
          const el = poleBox.querySelector(`[data-kdbx="${CSS.escape(d.kdbx)}"]`);
          const r = Kat.over(d, p.f[d.kdbx]);
          if (r && r.chyba && el) ukaz(el, r.chyba);
          else if (r && r.pozor) pozor.push(d.label + ': ' + r.pozor);
        }
        if (prvni) { chyba.textContent = 'Oprav zvýrazněná pole.'; prvni.focus(); return; }
        for (const d of Kat.vsechnaPole(def)) if (p.f[d.kdbx] != null) p.f[d.kdbx] = Kat.uprav(d, p.f[d.kdbx]);
        if (pozor.length) toast(pozor.join(' · '), 'info');
        p.title = titul.value.trim();
        p.tags = stitky.value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
        p.notes = pozn.value;
        p.fav = fav.checked;
        p.custom = Array.from(vlastni.children, (r) => r._data()).filter((c) => c.name);
        const jmena = p.custom.map((c) => c.name);
        if (new Set(jmena).size !== jmena.length) { chyba.textContent = 'Vlastní pole musí mít různé názvy.'; return; }
        const id = S.trezor.ulozPolozku(p);
        S.vybrana = id;
        dlg.close();
        S.sekce = 'trezor';
        vykresli();
        await uloz();
        toast('Uloženo');
      }
    },
    nadpis,
    h('div', { class: 'f-pole' }, h('label', { for: 'f-title' }, 'Název (k čemu to je)', h('span', { class: 'povinne' }, ' *')), titul, h('div', { class: 'f-chyba', 'aria-live': 'polite' })),
    h('div', { class: 'f-pole' }, h('label', { for: 'f-kat' }, 'Kategorie'), katSel),
    poleBox,
    h('div', { class: 'f-pole' }, h('label', { for: 'f-notes' }, p.type === 'note' ? 'Text poznámky' : 'Poznámka'), pozn),
    h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, 'Další pole'), vlastni,
      h('div', { class: 'akce vlevo' },
        h('button', { type: 'button', class: 'btn male', onclick: () => pridejVlastni({ name: '', value: '', hidden: false }) }, ik('plus', 16), 'Přidat pole'),
        h('button', { type: 'button', class: 'btn male', onclick: () => { if (!Array.from(vlastni.children).some((r) => r._data().name === 'otp')) pridejVlastni({ name: 'otp', value: '', hidden: true }); } }, ik('key', 16), 'Přidat 2FA klíč'))),
    h('div', { class: 'f-pole' }, h('label', { for: 'f-tags' }, 'Štítky (oddělené čárkou)'), stitky, stitkyList),
    h('label', { class: 'check' }, fav, ' Oblíbená položka'),
    chyba,
    h('div', { class: 'akce' },
      h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Zrušit'),
      h('button', { type: 'submit', class: 'btn primarni' }, 'Uložit')));
    const dlg = dialog(form, { cls: 'siroky' });
    titul.focus();
  }

  // ---------------- generátor
  function genPanel(onPouzij) {
    const o = S.genVolby;
    const vystup = h('output', { class: 'gen-vystup mono', 'aria-live': 'polite' });
    const sila = h('div', { class: 'silomer' }, h('div', { class: 'silomer-pas' }));
    const silaTxt = h('div', { class: 'silomer-txt' });
    let aktualni = '';
    const generuj = () => {
      const r = G.generuj(o);
      aktualni = r.text;
      vystup.textContent = r.text;
      const hd = G.hodnoceni(r.bity);
      sila.firstChild.style.width = hd.proc + '%';
      sila.dataset.tr = hd.tr;
      silaTxt.textContent = `${hd.txt} · ${Math.round(r.bity)} bitů náhody`;
    };
    const volby = h('div', { class: 'gen-volby' });
    const kresliVolby = () => {
      volby.replaceChildren();
      const rez = h('div', { class: 'segment', role: 'radiogroup' },
        [['heslo', 'Heslo ze znaků'], ['fraze', 'Fráze z českých slov']].map(([v, t]) =>
          h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.rezim === v), class: o.rezim === v ? 'aktivni' : '', onclick: () => { o.rezim = v; kresliVolby(); generuj(); } }, t)));
      volby.append(rez);
      if (o.rezim === 'heslo') {
        const delkaVal = h('span', { class: 'hodnota' }, o.delka);
        volby.append(
          h('label', { class: 'rozsah' }, 'Délka ', delkaVal,
            h('input', { type: 'range', min: 8, max: 64, value: o.delka, oninput: (e) => { o.delka = +e.target.value; delkaVal.textContent = o.delka; generuj(); } })),
          ...[['velke', 'Velká písmena A–Z'], ['male', 'Malá písmena a–z'], ['cisla', 'Číslice 0–9'], ['symboly', 'Symboly !#$…'], ['bezZamenitelnych', 'Bez zaměnitelných znaků (0/O, 1/l)']].map(([k, t]) =>
            h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o[k], onchange: (e) => { o[k] = e.target.checked; generuj(); } }), ' ' + t)));
      } else {
        const slovVal = h('span', { class: 'hodnota' }, o.slov);
        volby.append(
          h('label', { class: 'rozsah' }, 'Počet slov ', slovVal,
            h('input', { type: 'range', min: 3, max: 10, value: o.slov, oninput: (e) => { o.slov = +e.target.value; slovVal.textContent = o.slov; generuj(); } })),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.velkaPismena, onchange: (e) => { o.velkaPismena = e.target.checked; generuj(); } }), ' Velké první písmeno'),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.cislo, onchange: (e) => { o.cislo = e.target.checked; generuj(); } }), ' Přidat číslici'),
          h('label', { class: 'rozsah' }, 'Oddělovač ',
            h('select', { class: 'inp male', onchange: (e) => { o.oddelovac = e.target.value; generuj(); } },
              [['-', 'pomlčka -'], ['.', 'tečka .'], ['_', 'podtržítko _'], [' ', 'mezera'], ['', 'nic']].map(([v, t]) => h('option', { value: v, selected: o.oddelovac === v }, t)))));
      }
    };
    kresliVolby();
    generuj();
    return h('div', { class: 'generator' },
      vystup, sila, silaTxt,
      h('div', { class: 'akce' },
        h('button', { type: 'button', class: 'btn', onclick: () => { generuj(); protoc(vystup, aktualni); } }, ik('refresh', 18), 'Znovu'),
        smiKopirovatHesla() ? h('button', { type: 'button', class: 'btn', onclick: () => kopiruj(aktualni, 'Heslo zkopírováno') }, ik('copy', 18), 'Kopírovat') : null,
        onPouzij ? h('button', { type: 'button', class: 'btn primarni', onclick: () => onPouzij(aktualni) }, ik('check', 18), 'Použít') : null),
      volby);
  }

  function vyberHeslo() {
    return new Promise((res) => {
      let v = null;
      const d = dialog(h('div', { class: 'dlg-telo' }, h('h2', null, 'Generátor hesel'),
        genPanel((x) => { v = x; d.close(); }),
        h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Zrušit'))), { onclose: () => res(v) });
    });
  }

  function sekceGenerator() {
    return h('div', { class: 'obsah jeden-sloupec' }, h('section', { class: 'karta' },
      h('h1', null, 'Generátor hesel'),
      h('p', { class: 'drobne' }, 'Hesla vznikají kryptograficky bezpečnou náhodou přímo v zařízení.'),
      genPanel(null)));
  }

  // ---------------- koš
  function sekceKos() {
    const v = S.trezor.polozky(true).sort((a, b) => b.modified - a.modified);
    return h('div', { class: 'obsah jeden-sloupec' }, h('section', { class: 'karta' },
      h('h1', null, 'Koš'),
      h('p', { class: 'drobne' }, 'Smazané položky. Obnovíš je, nebo je smažeš natrvalo.'),
      v.length ? h('ul', { class: 'seznam' }, v.map((p) => h('li', { class: 'polozka' },
        h('div', { class: 'polozka-hlavni' },
          h('span', { class: 'avatar' }, ik(Kat.def(p.type).ikona)),
          h('span', { class: 'polozka-text' }, h('span', { class: 'polozka-nazev' }, p.title), h('span', { class: 'polozka-pod' }, 'Smazáno ' + datum(p.modified, true)))),
        h('button', { class: 'btn male', onclick: async () => { S.trezor.obnov(p.id); vykresli(); await uloz(); toast('Obnoveno'); } }, 'Obnovit'),
        h('button', { class: 'btn male nebezpeci', onclick: async () => {
          if (!(await potvrd('Smazat natrvalo?', `„${p.title}“ se smaže natrvalo.`, 'Smazat natrvalo', true))) return;
          S.trezor.smazTrvale(p.id); vykresli(); await uloz();
        } }, 'Smazat')))) : h('p', { class: 'prazdno' }, 'Koš je prázdný.'),
      v.length ? h('div', { class: 'akce' }, h('button', { class: 'btn nebezpeci', onclick: async () => {
        if (!(await potvrd('Vysypat koš?', `Natrvalo smažu ${pocetText(v.length)}.`, 'Vysypat', true))) return;
        S.trezor.vysypKos(); vykresli(); await uloz();
      } }, ik('trash', 18), 'Vysypat koš')) : null));
  }

  // ---------------- zálohy
  function stahni(bytes, jmeno) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    const a = h('a', { href: url, download: jmeno });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function exportCSV() {
    if (!(await potvrd('Export do CSV', 'Soubor CSV bude NEŠIFROVANÝ: kdokoli, kdo ho otevře, uvidí všechna hesla. Po použití ho smaž, i z koše a ze složky Stažené soubory. Na zálohu použij raději soubor .kdbx.', 'Pokračovat', true))) return;
    const heslo = await zeptejHeslo('Potvrď hlavním heslem', 'Export je citlivá akce, proto zadej hlavní heslo.');
    if (heslo == null) return;
    if (!(await overHeslo(heslo))) { toast('Špatné hlavní heslo', 'chyba'); return; }
    const polozky = S.trezor.polozky(false);
    const zaklad = ['Kategorie', 'Název', 'Uživatelské jméno', 'Heslo', 'E-mail', 'Webová adresa', 'Poznámka', 'Štítky', 'Oblíbené'];
    const mapa = { UserName: 'Uživatelské jméno', Password: 'Heslo', 'E-mail': 'E-mail', URL: 'Webová adresa' };
    const dalsi = new Set();
    const radky = polozky.map((p) => {
      const r = { Kategorie: Kat.def(p.type).nazev, 'Název': p.title, 'Poznámka': p.notes, 'Štítky': p.tags.join(', '), 'Oblíbené': p.fav ? 'ano' : '' };
      for (const [k, v] of Object.entries(p.f)) { if (!v) continue; const def = Kat.vsechnaPole(Kat.def(p.type)).find((d) => d.kdbx === k); const jm = mapa[k] || (def ? def.label : k); r[jm] = v; if (!zaklad.includes(jm)) dalsi.add(jm); }
      for (const c of p.custom) { const jm = c.name === 'otp' ? '2FA tajný klíč' : c.name; r[jm] = c.value; if (!zaklad.includes(jm)) dalsi.add(jm); }
      return r;
    });
    const sloupce = zaklad.concat([...dalsi]);
    const pole = (v) => { v = String(v == null ? '' : v); return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const csv = '\ufeff' + [sloupce.map(pole).join(';')].concat(radky.map((r) => sloupce.map((c) => pole(r[c])).join(';'))).join('\r\n');
    const d = new Date(), dva = (n) => String(n).padStart(2, '0');
    stahni(new TextEncoder().encode(csv), `PassSAFE-export-${d.getFullYear()}-${dva(d.getMonth() + 1)}-${dva(d.getDate())}-NESIFROVANE.csv`);
    toast('Export stažen. Po použití soubor smaž.');
  }

  async function exportuj() {
    await S.ukladani;
    const bytes = await S.trezor.uloz();
    const d = new Date();
    const jmeno = `PassSAFE-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.kdbx`;
    stahni(bytes, jmeno);
    await U.oznacZalohu();
    toast('Záloha stažena: ' + jmeno);
  }

  async function historieVerzi() {
    const h0 = await U.historie();
    const d = dialog(h('div', { class: 'dlg-telo' },
      h('h2', null, 'Historie verzí'),
      h('p', { class: 'drobne' }, 'Posledních 20 uložených verzí celého trezoru v tomto zařízení.'),
      h('ul', { class: 'seznam-verzi' }, h0.map((z, i) => h('li', null,
        h('span', null, datum(z.cas, true), i === 0 ? ' (aktuální)' : ''),
        h('span', { class: 'drobne' }, Math.round(z.bytes.byteLength / 1024 * 10) / 10 + ' kB'),
        h('button', { class: 'btn male', onclick: () => stahni(z.bytes, `PassSAFE-verze-${new Date(z.cas).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.kdbx`) }, 'Stáhnout'),
        i > 0 ? h('button', { class: 'btn male', onclick: async () => {
          if (!(await potvrd('Obnovit tuto verzi?', `Trezor vrátím do stavu z ${datum(z.cas, true)}. Současný stav zůstane v historii.`, 'Obnovit'))) return;
          const heslo = await zeptejHeslo('Heslo této verze', 'Zadej hlavní heslo, které platilo v té době.');
          if (heslo == null) return;
          let t;
          try { t = await Trezor.otevri(z.bytes, heslo); } catch (e) { toast('Špatné heslo', 'chyba'); return; }
          // obnovená verze se sloučí s Diskem jako nová změna; když se liší heslo, otisk se vypne
          S.trezor = t;
          S.trezor.nactiKategorie();
          if (Bio) Bio.vypni().catch(() => {});
          if (syncZapnuto()) await ulozSync({ verze: '__obnoveno__', spinavy: true });
          d.close(); S.vybrana = null; await uloz(); vykresli(); toast('Verze obnovena');
        } }, 'Obnovit') : null))),
      h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Zavřít'))), { cls: 'siroky' });
  }

  async function overHeslo(heslo) {
    try { await Trezor.otevri(await S.trezor.uloz(), heslo); return true; } catch (e) { return false; }
  }

  function zmenaHesla() {
    const a = h('input', { type: 'password', class: 'inp', autocomplete: 'current-password', id: 'zh-stare' });
    const b = h('input', { type: 'password', class: 'inp', autocomplete: 'new-password', id: 'zh-nove' });
    const c = h('input', { type: 'password', class: 'inp', autocomplete: 'new-password', id: 'zh-nove2' });
    const chyba = h('p', { class: 'chyba-txt' });
    const d = dialog(h('form', {
      class: 'dlg-telo', onsubmit: async (e) => {
        e.preventDefault();
        chyba.textContent = '';
        if (!(await overHeslo(a.value))) { chyba.textContent = 'Současné heslo nesouhlasí.'; return; }
        if (b.value.length < 10) { chyba.textContent = 'Nové heslo musí mít alespoň 10 znaků.'; return; }
        if (b.value !== c.value) { chyba.textContent = 'Nová hesla se neshodují.'; return; }
        if (syncZapnuto()) await synchronizuj().catch(() => {});
        await S.trezor.zmenHeslo(b.value);
        await uloz();
        ulozRelaci(b.value);
        const bylBio = Bio && await Bio.zapnuto().catch(() => false);
        if (bylBio) await Bio.vypni();
        d.close();
        toast('Hlavní heslo změněno.' + (bylBio ? ' Otisk prstu zapni znovu v Nastavení.' : ''));
        vykresli();
      }
    },
    h('h2', null, 'Změnit hlavní heslo'),
    h('label', { for: 'zh-stare' }, 'Současné heslo'), a,
    h('label', { for: 'zh-nove' }, 'Nové heslo'), b, silomer(b),
    h('label', { for: 'zh-nove2' }, 'Nové heslo znovu'), c,
    h('p', { class: 'drobne' }, 'Ostatní zařízení si nové heslo vyžádají při příští synchronizaci.'),
    chyba,
    h('div', { class: 'akce' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Zrušit'), h('button', { type: 'submit', class: 'btn primarni' }, 'Změnit'))));
    a.focus();
  }

  function zachrannyList() {
    const dnes = datum(Date.now());
    const list = h('div', { class: 'tisk-list' },
      h('h1', null, 'PassSAFE – záchranný list'),
      h('p', null, `Vytištěno ${dnes}. Ulož na bezpečné místo doma (ne k počítači).`),
      h('h2', null, 'Hlavní heslo (napiš rukou)'),
      h('div', { class: 'tisk-radek' }), h('div', { class: 'tisk-radek' }),
      h('h2', null, 'Kde je trezor'),
      h('ul', null,
        h('li', null, 'Aplikace PassSAFE v mobilu a na PC (webová stránka z NAS).'),
        h('li', null, 'Google Disk' + (S.sync.ucet ? ' účtu ' + S.sync.ucet : '') + ', složka PassSAFE, soubor PassSAFE.kdbx.'),
        h('li', null, 'Ruční zálohy: soubory PassSAFE-RRRR-MM-DD.kdbx na disku / flashce.')),
      h('h2', null, 'Když aplikace nefunguje'),
      h('p', null, 'Soubor .kdbx stáhni z Google Disku a otevři ho v KeePassXC (keepassxc.org) na PC nebo KeePassDX na Androidu stejným hlavním heslem.'),
      h('h2', null, 'Poznámky'),
      h('div', { class: 'tisk-radek' }), h('div', { class: 'tisk-radek' }));
    document.body.append(list);
    document.body.classList.add('tisk');
    const konec = () => { document.body.classList.remove('tisk'); list.remove(); window.removeEventListener('afterprint', konec); };
    window.addEventListener('afterprint', konec);
    window.print();
  }

  // ---------------- nastavení: Google Disk
  function kartaDisk() {
    const zap = syncZapnuto();
    const cidInp = h('input', { class: 'inp mono', id: 'cid-nast', value: S.nastaveni.googleClientId || '', placeholder: '….apps.googleusercontent.com', spellcheck: 'false', autocomplete: 'off' });
    const cidCast = S.cidZeSouboru ? null : h('details', { class: 'rozbal', open: !maClientId() },
      h('summary', null, 'ID klienta Google' + (maClientId() ? ' (nastaveno)' : ' – chybí')),
      h('p', { class: 'drobne' }, 'V Google Cloud (projekt PassSAFE) vytvoř ID klienta OAuth typu Webová aplikace. Povolený původ JavaScriptu: ',
        h('code', null, location.origin), ', URI přesměrování: ', h('code', null, Disk.redirectUri()), '.'),
      h('div', { class: 'f-radek' }, cidInp, h('button', { class: 'btn', onclick: async () => {
        const v = cidInp.value.trim();
        if (v && !/\.apps\.googleusercontent\.com$/.test(v)) { toast('ID klienta končí na .apps.googleusercontent.com', 'chyba'); return; }
        S.nastaveni.googleClientId = v; CFG.googleClientId = v;
        await U.ulozNastaveni(S.nastaveni); toast('Uloženo'); vykresli();
      } }, 'Uložit')));
    return h('section', { class: 'karta' }, h('h2', null, ik('google', 18), ' Google Disk'),
      h('p', { class: 'drobne' }, 'Zašifrovaný trezor se ukládá na tvůj Google Disk do složky PassSAFE a každá změna se hned synchronizuje mezi mobilem a PC. Aplikace vidí jen soubory, které sama vytvořila.'),
      zap ? h('div', { class: 'nast-radek' }, h('span', null, 'Účet'), h('b', null, S.sync.ucet || '—')) : null,
      h('div', { class: 'drobne', id: 'disk-stav' }, popisSync()),
      h('div', { class: 'akce vlevo' },
        zap ? h('button', { class: 'btn primarni', onclick: klikSync }, ik('sync', 18), 'Synchronizovat teď')
          : h('button', { class: 'btn primarni', onclick: pripojDisk }, ik('google', 18), 'Připojit Google Disk'),
        zap ? h('button', { class: 'btn', onclick: pripojDisk }, ik('user', 18), 'Změnit účet') : null,
        zap ? h('button', { class: 'btn nebezpeci', onclick: odpojDisk }, 'Odpojit') : null),
      cidCast);
  }

  // ---------------- nastavení: kategorie
  function kartaKategorie() {
    const seznam = Kat.seznam();
    const uloz2 = async (novy) => { S.trezor.ulozKategorie(novy); vykresli(); await uloz(); };
    const posun = (i, o) => { const n = kopie(seznam); const [x] = n.splice(i, 1); n.splice(i + o, 0, x); uloz2(n); };
    return h('section', { class: 'karta' }, h('h2', null, 'Kategorie'),
      h('p', { class: 'drobne' }, 'Každá položka má vždy název, uživatelské jméno, e-mail, heslo a poznámku. Kategorie k nim přidává svá pole. Smazat jde jen prázdnou kategorii.'),
      h('ul', { class: 'kat-seznam' }, seznam.map((k, i) => {
        const n = S.trezor.pocetVKategorii(k.id, false);
        return h('li', null,
          h('span', { class: 'avatar' }, ik(k.ikona)),
          h('span', { class: 'kat-text' }, h('b', null, k.nazev),
            h('span', { class: 'drobne' }, pocetText(n) + ' · ' + (k.pole.length ? 'polí navíc: ' + k.pole.length : 'jen základní pole'))),
          h('button', { class: 'btn ikonove', 'aria-label': 'Posunout nahoru', title: 'Nahoru', disabled: i === 0, onclick: () => posun(i, -1) }, ik('up')),
          h('button', { class: 'btn ikonove', 'aria-label': 'Posunout dolů', title: 'Dolů', disabled: i === seznam.length - 1, onclick: () => posun(i, 1) }, ik('down')),
          h('button', { class: 'btn ikonove', 'aria-label': 'Upravit ' + k.nazev, title: 'Upravit', onclick: () => editorKategorie(k) }, ik('edit')),
          h('button', {
            class: 'btn ikonove', 'aria-label': 'Smazat ' + k.nazev, disabled: n > 0 || seznam.length < 2,
            title: n > 0 ? 'Kategorie není prázdná – nejdřív z ní položky přesuň nebo smaž' : 'Smazat',
            onclick: async () => {
              if (!(await potvrd('Smazat kategorii?', `Kategorie „${k.nazev}“ je prázdná, smažu ji.`, 'Smazat', true))) return;
              try { S.trezor.smazKategorii(k.id); } catch (e) { toast('Kategorie není prázdná', 'chyba'); return; }
              if (S.filtr.typ === k.id) S.filtr.typ = 'vse';
              vykresli(); await uloz(); toast('Kategorie smazána');
            }
          }, ik('trash')));
      })),
      h('div', { class: 'akce vlevo' },
        h('button', { class: 'btn', onclick: () => editorKategorie(null) }, ik('plus', 18), 'Nová kategorie')));
  }

  function editorKategorie(puv) {
    const k = puv ? kopie(puv) : { id: null, nazev: '', ikona: 'folder', pole: [] };
    const nazev = h('input', { class: 'inp', id: 'k-nazev', value: k.nazev, autocomplete: 'off', placeholder: 'např. Banky' });
    const ikony = h('div', { class: 'ikony-mrizka', role: 'radiogroup', 'aria-label': 'Ikona' });
    const kresliIkony = () => ikony.replaceChildren(...window.PS_Ikony.PRO_KATEGORIE.map((i) => h('button', {
      type: 'button', class: 'ikona-volba' + (k.ikona === i ? ' aktivni' : ''), role: 'radio', 'aria-checked': String(k.ikona === i), 'aria-label': 'Ikona ' + i,
      onclick: () => { k.ikona = i; kresliIkony(); }
    }, ik(i, 22))));
    kresliIkony();
    const poleBox = h('div', { class: 'pole-defs' });
    const radky = [];
    const kresliPole = () => {
      poleBox.replaceChildren(...radky.map((r, i) => {
        r.nahoru.disabled = i === 0; r.dolu.disabled = i === radky.length - 1;
        return r.el;
      }));
      if (!radky.length) poleBox.append(h('p', { class: 'drobne' }, 'Žádná pole navíc – jen základní pole.'));
    };
    const pridej = (d) => {
      const r = { kdbx: d.kdbx || null };
      const label = h('input', { class: 'inp', value: d.label || '', placeholder: 'Název pole', 'aria-label': 'Název pole' });
      const druh = h('select', { class: 'inp', 'aria-label': 'Druh pole', onchange: () => { moz.hidden = druh.value !== 'select'; } },
        Kat.DRUHY.map(([v, t]) => h('option', { value: v, selected: (d.kind || 'text') === v }, t)));
      const pov = h('input', { type: 'checkbox', checked: !!d.req, 'aria-label': 'Povinné pole' });
      const moz = h('input', { class: 'inp moznosti', value: (d.opts || []).join(', '), placeholder: 'Možnosti oddělené čárkou', 'aria-label': 'Možnosti výběru', hidden: (d.kind || 'text') !== 'select' });
      r.nahoru = h('button', { type: 'button', class: 'btn ikonove', 'aria-label': 'Nahoru', onclick: () => { const i = radky.indexOf(r); radky.splice(i, 1); radky.splice(i - 1, 0, r); kresliPole(); } }, ik('up', 18));
      r.dolu = h('button', { type: 'button', class: 'btn ikonove', 'aria-label': 'Dolů', onclick: () => { const i = radky.indexOf(r); radky.splice(i, 1); radky.splice(i + 1, 0, r); kresliPole(); } }, ik('down', 18));
      r.el = h('div', { class: 'pole-def' }, label, druh,
        h('div', { class: 'pole-def-akce' }, h('label', { class: 'check male', title: 'Povinné pole' }, pov, 'povinné'), r.nahoru, r.dolu,
          h('button', { type: 'button', class: 'btn ikonove', 'aria-label': 'Odebrat pole', onclick: () => { radky.splice(radky.indexOf(r), 1); kresliPole(); } }, ik('close', 18))),
        moz);
      r.data = () => ({ kdbx: r.kdbx, label: label.value.trim(), kind: druh.value, req: pov.checked || undefined, check: druh.value === (d.kind || 'text') ? d.check : undefined, opts: druh.value === 'select' ? moz.value.split(',').map((x) => x.trim()).filter(Boolean) : undefined });
      radky.push(r);
    };
    k.pole.forEach(pridej);
    kresliPole();
    const chyba = h('p', { class: 'chyba-txt' });
    const form = h('form', {
      class: 'dlg-telo', novalidate: true, onsubmit: async (e) => {
        e.preventDefault();
        chyba.textContent = '';
        const jmeno = nazev.value.trim();
        if (!jmeno) { chyba.textContent = 'Vyplň název kategorie.'; return; }
        if (Kat.seznam().some((x) => x.id !== k.id && norm(x.nazev) === norm(jmeno))) { chyba.textContent = 'Kategorie s tímto názvem už existuje.'; return; }
        const defs = radky.map((r) => r.data()).filter((d) => d.label);
        const labely = defs.map((d) => norm(d.label));
        if (new Set(labely).size !== labely.length) { chyba.textContent = 'Pole musí mít různé názvy.'; return; }
        const obsazene = new Set(defs.filter((d) => d.kdbx).map((d) => d.kdbx));
        for (const d of defs) {
          if (!d.kdbx) { d.kdbx = Kat.klicPole(d.label, obsazene); obsazene.add(d.kdbx); }
          if (d.kind === 'select' && !d.opts.length) { chyba.textContent = `Pole „${d.label}“ potřebuje možnosti výběru.`; return; }
          if (!d.opts) delete d.opts;
        }
        const nova = { id: k.id || Kat.noveId(jmeno), nazev: jmeno, ikona: k.ikona, pole: defs };
        const seznam = kopie(Kat.seznam());
        const i = seznam.findIndex((x) => x.id === nova.id);
        if (i >= 0) seznam[i] = nova; else seznam.push(nova);
        S.trezor.ulozKategorie(seznam);
        dlg.close();
        vykresli();
        await uloz();
        toast(puv ? 'Kategorie upravena' : 'Kategorie přidána');
      }
    },
    h('h2', null, puv ? 'Upravit kategorii' : 'Nová kategorie'),
    h('div', { class: 'f-pole' }, h('label', { for: 'k-nazev' }, 'Název'), nazev),
    h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, 'Ikona'), ikony),
    h('div', { class: 'zaklad-pole' }, 'Základní pole (vždy): Název, Uživatelské jméno, E-mail, Heslo, Poznámka'),
    h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, 'Pole navíc'), poleBox,
      h('button', { type: 'button', class: 'btn male', onclick: () => { pridej({ kind: 'text' }); kresliPole(); radky[radky.length - 1].el.querySelector('input').focus(); } }, ik('plus', 16), 'Přidat pole')),
    puv ? h('p', { class: 'drobne' }, 'Odebrané pole se z položek nesmaže – údaje v něm zůstanou jako vlastní pole.') : null,
    chyba,
    h('div', { class: 'akce' },
      h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Zrušit'),
      h('button', { type: 'submit', class: 'btn primarni' }, 'Uložit')));
    const dlg = dialog(form, { cls: 'siroky' });
    nazev.focus();
  }

  // ---------------- nastavení: otisk prstu
  // Okno Windows Hello / Androidu kreslí systém a text do něj dát nejde, proto výzva v aplikaci.
  function cekejNaOtisk() {
    const el = h('div', { class: 'vyzva-otisk', role: 'status' }, ik('finger', 40),
      h('b', null, 'Přilož prst ke čtečce otisků'),
      h('span', null, 'Na PC případně zadej PIN Windows Hello. Pokud se nic neděje, zkontroluj, že je čtečka připojená.'));
    document.body.append(el);
    return () => el.remove();
  }

  function radekOtisk() {
    const el = h('div', { class: 'nast-radek' }, h('span', null, 'Odemykat otiskem prstu'), h('span', { class: 'drobne' }, 'Zjišťuji…'));
    if (!Bio) return null;
    (async () => {
      const umi = await Bio.podporovano();
      const zap = await Bio.zapnuto().catch(() => false);
      if (!umi && !zap) { el.lastChild.textContent = 'Toto zařízení ho nepodporuje'; return; }
      if (zap && (await Bio.rezim().catch(() => null)) === 'zarizeni') el.after(h('p', { class: 'drobne' }, 'Otisk běží v záložním režimu (telefon neumí PRF): heslo je zašifrované klíčem uloženým jen v tomto prohlížeči.'));
      el.lastChild.replaceWith(prepinac(zap, async (stav, prv) => {
        if (!stav) { await Bio.vypni(); toast('Otisk prstu vypnutý'); return; }
        prv.checked = false;
        const heslo = await zeptejHeslo('Zapnout otisk prstu', 'Zadej hlavní heslo. Uložím ho jen v tomto zařízení, zašifrované klíčem, který uvolní jen tvůj otisk.');
        if (heslo == null) return;
        if (!(await overHeslo(heslo))) { toast('Špatné hlavní heslo', 'chyba'); return; }
        const ok = await volba('Přilož prst', 'Po klepnutí tě telefon požádá o otisk prstu (nebo zámek obrazovky).', [['ano', 'Pokračovat', 'primarni'], [null, 'Zrušit']]);
        if (ok !== 'ano') return;
        const vyzva = cekejNaOtisk();
        try {
          await venku(() => Bio.zapni(heslo, 'PassSAFE')).finally(vyzva);
          prv.checked = true;
          toast('Otisk prstu zapnutý');
        } catch (e) {
          if (e.message === 'PRF_NEPODPOROVANO' && !Bio.rezim) {
            toast('Na serveru je stará verze souboru js/bio.js. Nahraj novou a aplikaci znovu otevři.', 'chyba'); return;
          }
          if (e.message === 'PRF_NEPODPOROVANO') {
            const z = await volba('Telefon neumí nejbezpečnější režim',
              'Tento telefon nebo prohlížeč neumí odvodit šifrovací klíč přímo z otisku (chybí podpora PRF). Můžu zapnout záložní režim: hlavní heslo zašifruji klíčem, který zůstane jen v tomto prohlížeči a nejde z něj vyexportovat, a aplikace ho použije až po ověření otiskem. Je to pohodlné, ale méně bezpečné: kdo by ovládl tento telefon i prohlížeč (např. škodlivý program nebo odemčený rootnutý telefon), mohl by se k heslu dostat i bez otisku. Na ztraceném zamčeném telefonu data v bezpečí zůstávají.',
              [['ano', 'Zapnout záložní režim', 'primarni'], [null, 'Nechat vypnuté']]);
            if (z !== 'ano') { toast('Otisk zůstal vypnutý'); return; }
            const vyzva2 = cekejNaOtisk();
            try {
              await venku(() => Bio.zapni(heslo, 'PassSAFE', true)).finally(vyzva2);
              prv.checked = true; toast('Otisk prstu zapnutý (záložní režim)'); vykresli();
            } catch (e2) { toast(e2.name === 'NotAllowedError' ? 'Ověření bylo zrušeno.' : 'Otisk se nepodařilo zapnout: ' + (e2.message || e2.name), 'chyba'); }
            return;
          }
          toast(e.name === 'NotAllowedError' ? 'Ověření bylo zrušeno.' : 'Otisk se nepodařilo zapnout: ' + (e.message || e.name), 'chyba');
        }
      }, 'Odemykat otiskem prstu'));
    })();
    return el;
  }

  function sekceNastaveni() {
    const n = S.nastaveni;
    const zmen = async (k, v) => { n[k] = v; if (['motiv', 'temaD', 'temaS', 'pozadi', 'pozadiVolba', 'efekty'].includes(k)) pouzijMotiv(); if (k === 'zamekMin') restartZamku(); await U.ulozNastaveni(n); };
    const vyber = (k, moznosti, label) => h('label', { class: 'nast-radek' }, h('span', null, label),
      h('select', { class: 'inp male', onchange: (e) => zmen(k, isNaN(+e.target.value) ? e.target.value : +e.target.value) },
        moznosti.map(([v, t]) => h('option', { value: v, selected: n[k] === v }, t))));

    const souborStav = h('div', { class: 'drobne' }, 'Zjišťuji…');
    const souborAkce = h('div', { class: 'akce vlevo' });
    const kresliSoubor = async () => {
      souborAkce.replaceChildren();
      if (!U.umiSoubor()) { souborStav.textContent = 'Tento prohlížeč neumí zapisovat do souboru (použij Stáhnout zálohu).'; return; }
      const hnd = await U.soubor();
      const st = await U.opravneniSouboru(false);
      if (!hnd) {
        souborStav.textContent = 'Žádný soubor není propojený.';
        souborAkce.append(h('button', { class: 'btn', onclick: async () => {
          try { await U.propojSoubor(); await uloz(); toast('Soubor propojen, trezor uložen'); } catch (e) { if (e.name !== 'AbortError') toast(e.message, 'chyba'); }
          kresliSoubor();
        } }, 'Propojit soubor zálohy…'));
      } else {
        souborStav.textContent = `Propojeno: ${hnd.name}` + (st === 'granted' ? ' – ukládá se automaticky při každé změně.' : ' – potřebuje povolit přístup.');
        if (st !== 'granted') souborAkce.append(h('button', { class: 'btn primarni', onclick: async () => { await U.opravneniSouboru(true); await uloz(); kresliSoubor(); } }, 'Povolit přístup'));
        souborAkce.append(h('button', { class: 'btn', onclick: async () => { await U.odpojSoubor(); kresliSoubor(); } }, 'Odpojit'));
      }
    };
    kresliSoubor();

    const importInp = h('input', { type: 'file', accept: '.kdbx', hidden: true, onchange: () => importuj(importInp.files[0], false) });
    const csvInp = h('input', { type: 'file', accept: '.csv,text/csv', multiple: true, hidden: true, onchange: () => { importCSV(Array.from(csvInp.files)); csvInp.value = ''; } });

    const vlastniInp = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: async () => {
      const f = vlastniInp.files[0]; vlastniInp.value = '';
      if (!f) return;
      try {
        const r = await nactiVlastniPozadi(f);
        S.vlastniPozadi = r.url;
        await U.nastavHodnotu('pozadiVlastni', r.url);
        await zmen('pozadiVolba', 'vlastni');
        toast(r.sirka < 1280 ? `Pozadí nastaveno, ale má jen ${r.sirka}×${r.vyska} px – může být rozmazané` : 'Vlastní pozadí nastaveno');
        vykresli();
      } catch (e) { toast(e.message || 'Obrázek se nepodařilo načíst', 'chyba'); }
    } });
    const vyberPozadi = () => {
      const akt = n.pozadiVolba || 'puvodni';
      const volba = (id, txt, nahled) => h('button', {
        class: 'schema pozadi-volba' + (akt === id ? ' aktivni' : ''), role: 'radio', 'aria-checked': String(akt === id),
        onclick: async () => { if (id === 'vlastni' && !S.vlastniPozadi) { vlastniInp.click(); return; } await zmen('pozadiVolba', id); vykresli(); }
      }, h('span', { class: 'pozadi-nahled', style: nahled ? 'background-image:url("' + nahled + '")' : '' }, nahled ? null : ik('upload', 20)), txt);
      return h('div', null,
        h('div', { class: 'f-label' }, 'Obrázek na pozadí'),
        h('div', { class: 'schemata', role: 'radiogroup', 'aria-label': 'Obrázek na pozadí' },
          POZADI.map(([id, t, , nahled]) => volba(id, t, nahled)),
          volba('vlastni', 'Vlastní', S.vlastniPozadi || null)),
        h('div', { class: 'akce vlevo' }, h('button', { class: 'btn male', onclick: () => vlastniInp.click() }, ik('upload', 16), S.vlastniPozadi ? 'Nahrát jiný vlastní obrázek…' : 'Nahrát vlastní obrázek…'), vlastniInp,
          S.vlastniPozadi ? h('button', { class: 'btn male', onclick: async () => { S.vlastniPozadi = null; await U.nastavHodnotu('pozadiVlastni', null); if (n.pozadiVolba === 'vlastni') await zmen('pozadiVolba', 'puvodni'); vykresli(); } }, 'Odebrat vlastní') : null),
        h('p', { class: 'drobne' }, 'Vlastní obrázek: JPG, PNG nebo WebP do 15 MB. Ideální je 1920 × 1080 px (na šířku, pro PC) nebo 1080 × 1920 px (na výšku, pro mobil). Tmavší obrázek bez textu vypadá nejlíp. Uloží se zmenšený jen v tomto zařízení, do trezoru ani na Disk se neposílá.'));
    };
    const vyberTema = (r) => {
      const k = r === 'd' ? 'temaD' : 'temaS', akt = temaPro(r, n);
      return h('div', { class: 'schemata', role: 'radiogroup', 'aria-label': r === 'd' ? 'Tmavé téma' : 'Světlé téma' },
        TEMATA[r].map(([id, t, bg, panel, acc]) => h('button', {
          class: 'schema' + (akt === id ? ' aktivni' : ''), role: 'radio', 'aria-checked': String(akt === id),
          onclick: async () => { await zmen(k, id); vykresli(); }
        }, h('span', { class: 'schema-barva', style: 'background:' + bg, 'aria-hidden': 'true' },
          h('i', { style: 'background:' + panel }), h('i', { style: 'background:' + acc })), t)));
    };
    const rezim = h('div', { class: 'segment tri', role: 'radiogroup', 'aria-label': 'Světlý nebo tmavý režim' },
      [['auto', 'Podle zařízení'], ['light', 'Světlý'], ['dark', 'Tmavý']].map(([v, t]) => h('button', {
        role: 'radio', 'aria-checked': String(n.motiv === v), class: n.motiv === v ? 'aktivni' : '',
        onclick: async () => { await zmen('motiv', v); vykresli(); }
      }, t)));

    const SEKCE = {
      vzhled: () => [h('section', { class: 'karta' },
        h('h2', null, 'Barvy a režim'),
        h('div', { class: 'f-label' }, 'Režim'), rezim,
        h('div', { class: 'f-label' }, 'Tmavé téma'), vyberTema('d'),
        h('div', { class: 'f-label' }, 'Světlé téma'), vyberTema('s'),
        h('p', { class: 'drobne' }, 'V režimu „Podle zařízení“ se téma přepne samo podle toho, jestli má zařízení zapnutý tmavý vzhled.'),
        h('div', { class: 'nast-radek' }, h('span', null, 'Živý vzhled (sklo, záře, animace)'), prepinac(n.efekty !== false, (v) => zmen('efekty', v), 'Živý vzhled')),
        h('div', { class: 'nast-radek' }, h('span', null, 'Obrázky na pozadí'), prepinac(n.pozadi !== false, (v) => zmen('pozadi', v), 'Obrázky na pozadí')),
        vyberPozadi())],

      zabezpeceni: () => [h('section', { class: 'karta' }, h('h2', null, 'Odemykání a zamykání'),
        radekOtisk(),
        vyber('zamekMin', [[1, '1 minuta'], [5, '5 minut'], [15, '15 minut'], [30, '30 minut'], [0, 'Nikdy']], 'Zamknout po nečinnosti'),
        h('div', { class: 'nast-radek' }, h('span', null, 'Zamknout hned při přepnutí do jiného okna'), prepinac(!!n.zamykatHned, (v) => zmen('zamykatHned', v), 'Zamknout hned při přepnutí do jiného okna')),
        h('p', { class: 'drobne' }, 'Vypnuto: trezor se zamkne až po nastavené době nečinnosti, i když mezitím přepneš do jiného okna nebo aplikace. Heslo nebo otisk se pak chce jen při spuštění a po nečinnosti.'),
        h('div', { class: 'nast-radek' }, h('span', null, 'Zůstat odemčený po obnovení stránky'), prepinac(n.pamatovatObnoveni !== false, async (v) => { await zmen('pamatovatObnoveni', v); if (!v) vymazRelaci(); else if (S.trezor) toast('Platí od příštího odemčení'); }, 'Zůstat odemčený po obnovení stránky')),
        h('p', { class: 'drobne' }, 'Po obnovení stránky (F5) zůstane trezor odemčený až do konce nastavené doby nečinnosti. Platí jen v této kartě prohlížeče; po jejím zavření, zamknutí nebo vypršení doby se heslo chce znovu.'),
        h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: zmenaHesla }, ik('key', 18), 'Změnit hlavní heslo'))),
      h('section', { class: 'karta' }, h('h2', null, 'Schránka'),
        h('div', { class: 'nast-radek' }, h('span', null, 'Kopírování hesel do schránky'), prepinac(smiKopirovatHesla(), async (v, el) => {
          if (v && !(await doporuceniSchranky())) { el.checked = false; return; }
          await zmen('kopirovatHesla', v);
          toast(v ? 'Kopírování hesel povoleno' : 'Kopírování hesel vypnuto');
        }, 'Kopírování hesel do schránky')),
        h('p', { class: 'drobne' }, 'Týká se hesel, PINů, čísel karet a dalších skrytých polí. Jméno, e-mail nebo adresu jde kopírovat vždy.'),
        vyber('schrankaS', [[15, '15 s'], [30, '30 s'], [60, '60 s'], [0, 'Nemazat']], 'Smazat schránku po'))],

      sync: () => [kartaDisk()],
      kategorie: () => [kartaKategorie()],

      zalohy: () => [h('section', { class: 'karta' }, h('h2', null, 'Zálohy'),
        h('p', { class: 'drobne' }, 'Všechny zálohy jsou zašifrované hlavním heslem a otevřou se i v KeePassu.'),
        h('h3', null, 'Týdenní záloha na Google Disk'),
        h('div', { class: 'nast-radek' }, h('span', null, 'Jednou týdně uložit zálohu na Disk'), prepinac(n.zalohyDisk !== false, (v) => zmen('zalohyDisk', v), 'Jednou týdně uložit zálohu na Disk')),
        h('p', { class: 'drobne' }, (syncZapnuto() ? (S.sync.zalohaDisk ? 'Poslední záloha ' + datum(S.sync.zalohaDisk, true) + '. ' : 'Zatím žádná záloha. ') : 'Funguje, když je zapnutá synchronizace s Google Diskem. ') + 'Ukládá se do složky PassSAFE jako PassSAFE-zaloha-datum.kdbx, drží se posledních 8.'),
        h('h3', null, 'Soubor na PC (automaticky)'), souborStav, souborAkce,
        h('h3', null, 'Ruční záloha a obnova'),
        h('div', { class: 'akce vlevo' },
          h('button', { class: 'btn', onclick: exportuj }, ik('download', 18), 'Stáhnout zálohu .kdbx'),
          h('button', { class: 'btn', onclick: historieVerzi }, ik('history', 18), 'Historie verzí'),
          h('button', { class: 'btn', onclick: () => importInp.click() }, ik('upload', 18), 'Otevřít soubor .kdbx…'), importInp),
        h('h3', null, 'Záchranný list'),
        h('p', { class: 'drobne' }, 'Vytiskni list, rukou na něj napiš hlavní heslo a ulož ho doma.'),
        h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: zachrannyList }, ik('print', 18), 'Vytisknout záchranný list'))),
      h('section', { class: 'karta' }, h('h2', null, 'Import z jiného správce hesel'),
        h('p', { class: 'drobne' }, 'Načte soubory CSV (aWallet, Chrome, Bitwarden, LastPass, KeePass…). U každého sloupce si vybereš, kam patří. Položky se přidají k současnému trezoru.'),
        h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: () => csvInp.click() }, ik('upload', 18), 'Importovat z CSV…'), csvInp)),
      h('section', { class: 'karta' }, h('h2', null, 'Export do CSV'),
        h('p', { class: 'drobne' }, 'Pro přechod do jiného správce hesel. Soubor je nešifrovaný, proto ho po použití smaž. Na běžnou zálohu slouží soubor .kdbx výše.'),
        h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: exportCSV }, ik('download', 18), 'Exportovat do CSV…')))],

      trezor: () => [h('section', { class: 'karta' }, h('h2', null, 'Tento trezor'),
        h('p', { class: 'drobne' }, `Formát KDBX ${S.trezor.db.header.versionMajor}.${S.trezor.db.header.versionMinor} · ${pocetText(S.trezor.polozky(false).length)} · PassSAFE ${VERZE} · `,
          h('a', { href: 'soukromi.html', target: '_blank', rel: 'noopener' }, 'Zásady ochrany soukromí')),
        h('div', { class: 'akce vlevo' },
          h('button', { class: 'btn nebezpeci', onclick: async () => {
            const heslo = await zeptejHeslo('Smazat trezor z tohoto zařízení', 'Smaže trezor, historii, propojení s Google Diskem a otisk z tohoto zařízení. Trezor na Google Disku a zálohy zůstanou. Pro potvrzení zadej hlavní heslo.');
            if (heslo == null) return;
            if (!(await overHeslo(heslo))) { toast('Špatné heslo', 'chyba'); return; }
            await S.ukladani;
            await U.smazVse(); S.trezor = null; S.sync = {}; S.syncStav = null; obrazovkaUvod(); toast('Trezor smazán z tohoto zařízení');
          } }, 'Smazat trezor z tohoto zařízení')))]
    };

    const zamek = n.zamekMin ? `zámek po ${n.zamekMin} min` : 'bez automatického zámku';
    const syncTxt = syncZapnuto() ? 'Google Disk zapnutý' : 'jen v tomto zařízení';
    const OBLASTI = [
      ['vzhled', 'Vzhled', 'tema_auto', 'Režim, barevná témata, živý vzhled, obrázek na pozadí', { auto: 'Podle zařízení', light: 'Světlý', dark: 'Tmavý' }[n.motiv] || ''],
      ['zabezpeceni', 'Zabezpečení', 'shield', 'Otisk prstu, automatické zamykání, schránka, hlavní heslo', zamek],
      ['sync', 'Synchronizace', 'sync', 'Google Disk, účet a ruční synchronizace', syncTxt],
      ['kategorie', 'Kategorie', 'folder', 'Úprava, přidání a řazení kategorií a jejich polí', Kat.seznam().length + ' kategorií'],
      ['zalohy', 'Zálohy a import', 'download', 'Soubor na PC, stažení zálohy, historie verzí, záchranný list, import z CSV', ''],
      ['trezor', 'O trezoru', 'lock', 'Informace o trezoru, soukromí, smazání z tohoto zařízení', 'PassSAFE ' + VERZE]
    ];
    const KRATKE = { sync: 'Sync', zalohy: 'Zálohy' };
    const akt = OBLASTI.find((o) => o[0] === S.nastSekce);
    if (!akt) {
      return h('div', { class: 'obsah jeden-sloupec' },
        h('h1', { class: 'nast-titulek' }, 'Nastavení'),
        h('div', { class: 'nast-oblasti' }, OBLASTI.map(([id, t, ikona, popis, stav]) => h('button', { class: 'nast-oblast', onclick: () => { S.nastSekce = id; vykresli(); window.scrollTo(0, 0); } },
          h('span', { class: 'avatar' }, ik(ikona, 22)),
          h('span', { class: 'nast-oblast-text' }, h('b', null, t), h('span', null, popis), stav ? h('small', null, stav) : null),
          ik('next', 18)))));
    }
    return h('div', { class: 'obsah jeden-sloupec' },
      h('div', { class: 'nast-drobecky' },
        h('button', { class: 'odkaz', onclick: () => { S.nastSekce = null; vykresli(); } }, 'Nastavení'), h('span', null, '›'), h('b', null, akt[1])),
      h('div', { class: 'nast-zalozky', role: 'tablist', 'aria-label': 'Oblasti nastavení' }, OBLASTI.map(([id, t, ikona]) => h('button', {
        class: 'nast-zalozka' + (id === akt[0] ? ' aktivni' : ''), role: 'tab', 'aria-selected': String(id === akt[0]),
        onclick: () => { S.nastSekce = id; vykresli(); }
      }, ik(ikona, 18), h('span', null, KRATKE[id] || t)))),
      h('h1', { class: 'nast-titulek' }, akt[1]),
      SEKCE[akt[0]]());
  }

  // ------------------------------------------------------------ klávesy
  document.addEventListener('keydown', (e) => {
    if (!S.trezor || document.querySelector('dialog[open]')) return;
    const vInput = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (e.key === '/' && !vInput && S.sekce === 'trezor') { e.preventDefault(); const q = $('#hledat'); if (q) q.focus(); }
    if (e.key === 'Escape' && S.vybrana) { S.vybrana = null; vykresli(); }
  });

  // ------------------------------------------------------------ start
  async function start() {
    S.nastaveni = await U.nastaveni();
    try { S.vlastniPozadi = await U.hodnota('pozadiVlastni'); } catch (e) { S.vlastniPozadi = null; }
    if (!CFG.googleClientId && S.nastaveni.googleClientId) CFG.googleClientId = S.nastaveni.googleClientId;
    S.sync = await U.syncStav();
    if (S.sync.url || (S.sync.verze && !S.sync.zapnuto)) { S.sync = {}; await U.ulozSyncStav({}); } // staré údaje z verze 1.1
    pouzijMotiv();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    const z = await U.nactiTrezor();
    const heslo = z && await obnovRelaci();
    if (heslo) { try { await otevrenoHeslem(z, heslo); return; } catch (e) { vymazRelaci(); } }
    await obrazovkaZamceno();
  }
  start().catch((e) => {
    console.error(e);
    app.replaceChildren(h('main', { class: 'uvod' }, h('div', { class: 'uvod-karta' }, h('h1', null, 'PassSAFE'), h('p', { class: 'chyba-txt' }, 'Aplikaci se nepodařilo spustit: ' + e.message))));
  });

  window.PS_App = { S, zamkni };
})();
