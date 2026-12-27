/* PassSAFE – Stav aplikace, pomocníci DOM, vzhled, schránka a animace.
   Soubory js/app/*.js sdílejí jeden prostor jmen (běžné skripty, načítané v pořadí z index.html). */
'use strict';

const Kat = window.PS_Kat;
const { hostname, podtitul } = window.PS_TYPY;
const Trezor = window.PS_Trezor;
const U = window.PS_Uloziste;
const G = window.PS_Generator;
const Disk = window.PS_Disk;
const Bio = window.PS_Bio;
const CFG = window.PS_CONFIG || (window.PS_CONFIG = {});
const VERZE = '2.7.16';

const TEMATA = {
  d: [['grafit', L('Grafit'), '#0e0e10', '#18181b', '#e4e4e7'], ['pulnoc', L('Půlnoc'), '#0a1020', '#111a2e', '#60a5fa'], ['les', L('Les'), '#0b130f', '#122019', '#4ade80'], ['lilek', L('Lilek'), '#120e1a', '#1b1527', '#c4a5fb'], ['jantar', L('Jantar'), '#14110d', '#1e1a14', '#fbbf24'], ['kryo', L('Kryo'), '#081b25', '#102b37', '#84f0f3']],
  s: [['grafit', L('Grafit'), '#f4f4f5', '#ffffff', '#27272a'], ['obloha', L('Obloha'), '#eaf1fb', '#ffffff', '#1d4ed8'], ['mentol', L('Mentol'), '#e8f4ef', '#ffffff', '#0f766e'], ['levandule', L('Levandule'), '#f1edf9', '#ffffff', '#6d28d9'], ['pisek', L('Písek'), '#f6f0e6', '#fffdf9', '#b45309'], ['kryo', L('Kryo'), '#ecf8fa', '#ffffff', '#075d6a']],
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
  return d.toLocaleString(PS_Jazyk.locale, o);
}
const cas = (ms) => new Date(ms || Date.now()).toLocaleTimeString(PS_Jazyk.locale, { hour: '2-digit', minute: '2-digit' });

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

// ---- výběr ve vzhledu aplikace místo systémového rozbalovacího okna (všechny <select> v aplikaci)
function nahradSelect(sel) {
  if (sel.classList.contains('nahrazeny') || sel.multiple) return;
  sel.classList.add('nahrazeny');
  const tl = h('button', { type: 'button', class: (sel.className.replace('nahrazeny', '') + ' vyber-tl').trim(), 'aria-haspopup': 'dialog' });
  const popis = () => {
    const o = sel.options[sel.selectedIndex];
    tl.replaceChildren(h('span', null, o ? o.textContent : '—'), ik('down', 16));
    tl.setAttribute('aria-label', (sel.getAttribute('aria-label') || '') + ': ' + (o ? o.textContent : ''));
    tl.disabled = sel.disabled; tl.hidden = sel.hidden;
  };
  popis();
  sel.addEventListener('change', popis);
  if (sel.id) { tl.id = sel.id + '-tl'; const l = document.querySelector('label[for="' + sel.id + '"]'); if (l) l.htmlFor = tl.id; }
  tl.addEventListener('click', () => {
    popis();
    const d = dialog(h('div', { class: 'dlg-telo' },
      h('h2', null, sel.getAttribute('aria-label') || L('Vyber')),
      h('div', { class: 'vyber-seznam', role: 'listbox' }, Array.from(sel.options).filter((o) => !o.hidden).map((o) => h('button', {
        type: 'button', class: 'vyber-moznost' + (o.selected ? ' aktivni' : ''), role: 'option', 'aria-selected': String(o.selected), disabled: o.disabled,
        onclick: () => { d.close(); if (sel.value !== o.value) { sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); sel.dispatchEvent(new Event('input', { bubbles: true })); } popis(); }
      }, o.textContent, o.selected ? ik('check', 18) : null))),
      h('div', { class: 'akce' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, L('Zrušit')))));
    const a = d.querySelector('.vyber-moznost.aktivni'); if (a) a.focus();
  });
  sel.after(tl);
}
new MutationObserver(() => document.querySelectorAll('select:not(.nahrazeny)').forEach(nahradSelect))
  .observe(document.documentElement, { childList: true, subtree: true });

function potvrd(nadpis, text, tlacitko, nebezpecne) {
  return new Promise((res) => {
    let ok = false;
    const d = dialog(h('div', { class: 'dlg-telo' },
      h('h2', null, nadpis),
      h('p', null, text),
      h('div', { class: 'akce' },
        h('button', { class: 'btn', onclick: () => d.close() }, L('Zrušit')),
        h('button', { class: 'btn ' + (nebezpecne ? 'nebezpeci' : 'primarni'), onclick: () => { ok = true; d.close(); } }, tlacitko || L('Potvrdit')))
    ), { onclose: () => res(ok) });
  });
}

function zeptejHeslo(nadpis, text) {
  return new Promise((res) => {
    let hodnota = null;
    const inp = h('input', { type: 'password', class: 'inp', autocomplete: 'off', 'aria-label': L('Heslo') });
    const d = dialog(h('form', { class: 'dlg-telo', onsubmit: (e) => { e.preventDefault(); hodnota = inp.value; d.close(); } },
      h('h2', null, nadpis),
      text ? h('p', null, text) : null,
      inp,
      h('div', { class: 'akce' },
        h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, L('Zrušit')),
        h('button', { type: 'submit', class: 'btn primarni' }, L('Pokračovat')))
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
  window.PS_Ikony.nastavSadu(n.ikony);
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
const REZIM_NAZEV = { auto: 'AUTO', light: L('SVĚTLÉ'), dark: L('TMAVÉ') };
const REZIM_TIP = { auto: L('barevné téma nastavené automaticky podle tvého zařízení'), light: L('barevné téma nastaveno na SVĚTLÉ'), dark: L('barevné téma nastaveno na TMAVÉ') };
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
      class: 'tema-tl', 'aria-label': L('Barevné téma: ') + REZIM_NAZEV[m] + L('. Kliknutím přepneš na ') + REZIM_NAZEV[dalsi],
      onclick: async () => {
        S.nastaveni.motiv = dalsi; pouzijMotiv(); await U.ulozNastaveni(S.nastaveni);
        vykresli();
        if (!matchMedia('(hover: hover)').matches) toast(REZIM_NAZEV[dalsi] + L(' – ') + REZIM_TIP[dalsi]);
      }
    }, ik('tema_' + m, 20), m === 'auto' ? h('span', { class: 'tema-odznak', 'aria-hidden': 'true' }, 'A') : null),
    h('div', { class: 'tema-tip', role: 'tooltip' }, h('b', null, REZIM_NAZEV[m]), L(' – ') + REZIM_TIP[m],
      h('small', null, L('Kliknutím přepneš na ') + REZIM_NAZEV[dalsi])));
}

// Pozadí: vestavěná nebo vlastní (uložené jen v tomto zařízení jako data URL)
const POZADI = [['puvodni', L('Kód'), 'img/pozadi.jpg', 'img/pozadi/kod-n.jpg'],
  ['serverovna', L('Serverovna'), 'img/pozadi/serverovna.jpg', 'img/pozadi/serverovna-n.jpg'],
  ['obvody', L('Obvody'), 'img/pozadi/obvody.jpg', 'img/pozadi/obvody-n.jpg'],
  ['hexy', L('Hexagony'), 'img/pozadi/hexy.jpg', 'img/pozadi/hexy-n.jpg'],
  ['matrix', L('Matrix'), 'img/pozadi/matrix.jpg', 'img/pozadi/matrix-n.jpg'],
  ['konstelace', L('Konstelace'), 'img/pozadi/konstelace.jpg', 'img/pozadi/konstelace-n.jpg'],
  ['vlny', L('Vlny'), 'img/pozadi/vlny.jpg', 'img/pozadi/vlny-n.jpg'],
  ['horizont', L('Horizont'), 'img/pozadi/horizont.jpg', 'img/pozadi/horizont-n.jpg'],
  ['topografie', L('Topografie'), 'img/pozadi/topografie.jpg', 'img/pozadi/topografie-n.jpg'],
  ['tunel', L('Datový tunel'), 'img/pozadi/tunel.jpg', 'img/pozadi/tunel-n.jpg'],
  ['bokeh', L('Bokeh'), 'img/pozadi/bokeh.jpg', 'img/pozadi/bokeh-n.jpg'],
  ['krystal', L('Krystal'), 'img/pozadi/krystal.jpg', 'img/pozadi/krystal-n.jpg'],
  ['topsecret', L('Top secret'), 'img/topsecret.svg', 'img/topsecret.svg']];
function urlPozadi() {
  const v = (S.nastaveni && S.nastaveni.pozadiVolba) || 'puvodni';
  if (v === 'vlastni' && S.vlastniPozadi) return S.vlastniPozadi;
  const z = POZADI.find((x) => x[0] === v) || POZADI[0];
  return new URL(z[2], location.href).href;
}
// zmenší obrázek na max. 1920 px a uloží jako JPEG (kvůli místu v zařízení)
async function nactiVlastniPozadi(soubor) {
  if (!/^image\/(jpeg|png|webp)$/.test(soubor.type)) throw new Error(L('Podporované formáty jsou JPG, PNG a WebP.'));
  if (soubor.size > 15 * 1024 * 1024) throw new Error(L('Obrázek je větší než 15 MB.'));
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
    toast(L('Kopírování se nepodařilo'), 'chyba');
    return;
  }
  animujKopirovani(tl, S.nastaveni.schrankaS);
  const s = S.nastaveni.schrankaS;
  toast((co || L('Zkopírováno')) + (s ? L(' – schránku smažu za {0} s', s) : ''));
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
      h('h2', null, L('Povolit kopírování hesel?')),
      h('p', null, L('PassSAFE po zkopírování schránku sám smaže (dobu nastavíš níže v „Smazat schránku po“). Slabé místo ale může být systém:')),
      h('ul', { class: 'doporuceni' },
        h('li', null, h('b', null, L('Historie schránky (Win+V)')), L(' si nechá kopii hesla, i když ji PassSAFE ze schránky smaže. Prohlížeč tomu neumí zabránit.')),
        h('li', null, h('b', null, L('Synchronizace schránky')), L(' mezi zařízeními (Windows, Phone Link, klávesnice v telefonu) může heslo poslat i jinam.'))),
      h('p', null, h('b', null, L('Doporučení: ')), L('ve Windows otevři Nastavení → Systém → Schránka a vypni „Historie schránky“ i „Synchronizovat mezi zařízeními“. Na telefonu vypni synchronizaci schránky v klávesnici.')),
      h('p', { class: 'drobne' }, L('Proti škodlivému programu, který už v zařízení běží, neochrání žádný správce hesel.')),
      h('div', { class: 'akce' },
        h('button', { class: 'btn', onclick: () => d.close() }, L('Zrušit')),
        h('button', { class: 'btn primarni', onclick: () => { ok = true; d.close(); } }, ik('check', 18), L('Rozumím, povolit')))
    ), { onclose: () => res(ok) });
  });
}
