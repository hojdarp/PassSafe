/* PassSAFE – Hlavní obrazovka: rozložení, navigace, seznam, přehled, úniky hesel, hromadné úpravy.
   Soubory js/app/*.js sdílejí jeden prostor jmen (běžné skripty, načítané v pořadí z index.html). */
'use strict';

// ------------------------------------------------------------ hlavní obrazovka
function spustTrezor() {
  S.trezor.nactiKategorie();
  if (S.filtr.typ !== 'vse' && !Kat.existuje(S.filtr.typ)) S.filtr.typ = 'vse';
  restartZamku();
  U.opravneniSouboru(false).then((st) => {
    if (st === 'prompt') toast(L('Propojený soubor zálohy potřebuje znovu povolit v Nastavení'), 'info');
  }).catch(() => {});
  if (syncZapnuto() && !S.syncStav) S.syncStav = { st: 'nic', text: L('Google Disk') };
  vykresli();
  if (syncZapnuto()) synchronizujPoOdemceni();
}

// Po odemčení se hned synchronizuje. Přihlášení Google (platí hodinu) se na webu obnoví při klepnutí
// na Odemknout (obnovGoogleSamo), jinak hned po odemčení, pokud má web povolená vyskakovací okna.
async function synchronizujPoOdemceni() {
  if (Disk.prihlasuje()) await Disk.cekej();
  else await obnovGoogleBezKliku('po odemčení'); // vypršelé přihlášení obnoví hned (když prohlížeč okno pustí)
  if (S.trezor) synchronizuj().catch(() => {});
}

const NAV = [
  { id: 'prehled', txt: L('Přehled'), ik: 'home' },
  { id: 'trezor', txt: L('Trezor'), ik: 'lock' },
  { id: 'generator', txt: L('Generátor'), ik: 'dice' },
  { id: 'nastaveni', txt: L('Nastavení'), ik: 'gear' }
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
  return h('button', { class: 'btn nav-zpet ' + (cls || ''), title: L('Zpět'), 'aria-label': L('Zpět'), disabled: !muzeZpet(), onclick: () => { if (muzeZpet()) history.back(); } }, ik('back', 18), h('span', null, L('Zpět')));
}
function nahoru(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(n).overflowY)) n.scrollTo({ top: 0, behavior: 'smooth' });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
// Nahoru jen tam, kde je obsah delší než dvě výšky obrazovky (přání uživatele 1. 12.)
function aktualizujNahoru() {
  document.querySelectorAll('.nav-nahoru').forEach((tl) => {
    let kont = null;
    for (let n = tl.parentElement; n && n !== document.body; n = n.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 2) { kont = n; break; }
    }
    const vyska = kont ? kont.scrollHeight : document.documentElement.scrollHeight;
    const okno = kont ? kont.clientHeight : window.innerHeight;
    const kratke = vyska <= okno * 2;
    tl.classList.toggle('skryte', kratke);
    // krátká stránka: dolní lišta (Zpět + Nahoru) zmizí, Zpět zůstane jen nahoře
    const lista = tl.closest('.nav-dolni');
    if (lista) lista.classList.toggle('kratka', kratke && (!lista.querySelector('.nav-zpet') || !!document.querySelector('.nav-horni .nav-zpet, .hlavicka-radek .nav-zpet')));
  });
}
let nahoruCeka = 0;
const naplanujNahoru = () => { cancelAnimationFrame(nahoruCeka); nahoruCeka = requestAnimationFrame(aktualizujNahoru); };
window.addEventListener('resize', naplanujNahoru);
document.addEventListener('toggle', naplanujNahoru, true);

// kulaté + na mobilu (seznam i Přehled)
const tlFab = () => h('button', { class: 'fab', 'aria-label': L('Přidat položku'), onclick: () => novaPolozka() }, ik('plus', 28));

function navDolni() {
  return h('div', { class: 'nav-dolni' }, S.sekce === 'prehled' ? null : tlZpet(),
    h('button', { class: 'btn nav-nahoru', title: L('Nahoru'), 'aria-label': L('Nahoru'), onclick: (e) => nahoru(e.currentTarget) }, ik('up', 18), h('span', null, L('Nahoru'))));
}

function vykresli() {
  if (!S.trezor) return;
  navZapis();
  const polozky = S.trezor.polozky(false);
  const navKategorie = (k, male) => h('button', {
    class: 'nav-pol' + (male ? ' male' : '') + (S.sekce === 'trezor' && S.filtr.typ === k.id && !S.filtr.fav ? ' aktivni' : ''),
    onclick: () => { S.sekce = 'trezor'; S.filtr.typ = k.id; S.filtr.fav = false; S.filtr.problem = null; S.vybrana = null; vykresli(); }
  }, male ? ik(k.ikona, 18) : ik(k.ikona), L(k.nazev), h('span', { class: 'pocet' }, polozky.filter((p) => p.type === k.id).length || ''));
  const bocni = h('nav', { class: 'bocni', 'aria-label': L('Hlavní navigace') },
    h('div', { class: 'bocni-logo' }, h('button', { class: 'logo-tl', title: L('Přehled'), onclick: () => jdi('prehled') }, stitSync(26), h('span', { class: 'logo-text' }, h('span', null, 'PassSAFE'), h('small', { class: 'logo-verze' }, 'v' + VERZE))), prepinacTematu('vlevo')),
    NAV.filter((n) => n.id !== 'trezor').map((n) => [
      h('button', { class: 'nav-pol' + (S.sekce === n.id ? ' aktivni' : ''), onclick: () => jdi(n.id) }, ik(n.ik), n.txt),
      n.id === 'prehled' ? Kat.seznam().filter((k) => k.id === 'note').map((k) => navKategorie(k, false)) : null // Poznámky hned pod Přehledem
    ]),
    h('div', { class: 'bocni-nadpis' }, L('Kategorie')),
    h('button', {
      class: 'nav-pol male' + (S.sekce === 'trezor' && S.filtr.typ === 'vse' && !S.filtr.fav ? ' aktivni' : ''),
      onclick: () => { S.sekce = 'trezor'; S.filtr.typ = 'vse'; S.filtr.fav = false; S.filtr.stitek = null; S.filtr.problem = null; S.vybrana = null; vykresli(); }
    }, ik('lock', 18), L('Vše'), h('span', { class: 'pocet' }, polozky.length || '')),
    h('button', {
      class: 'nav-pol male' + (S.sekce === 'trezor' && S.filtr.fav ? ' aktivni' : ''),
      onclick: () => { S.sekce = 'trezor'; S.filtr.typ = 'vse'; S.filtr.fav = true; S.filtr.problem = null; S.vybrana = null; vykresli(); }
    }, ik('star', 18), L('Oblíbené'), h('span', { class: 'pocet' }, polozky.filter((p) => p.fav).length || '')),
    Kat.seznam().filter((k) => k.id !== 'note').map((k) => navKategorie(k, true)),
    h('button', { class: 'nav-pol male' + (S.sekce === 'kos' ? ' aktivni' : ''), onclick: () => jdi('kos') }, ik('trash', 18), L('Koš')),
    h('div', { class: 'bocni-pata' },
      syncTlacitko(),
      h('span', { id: 'stav-ulozeni', class: 'stav' }),
      h('button', { class: 'btn male', onclick: () => zamkni() }, ik('lock', 18), L('Zamknout')))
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
    if (S.sekce === 'prehled') obsah.append(tlFab());
  }

  const spodni = h('nav', { class: 'spodni', 'aria-label': L('Navigace') },
    [...NAV.filter((n) => n.id !== 'generator')].flatMap((n) => n.id === 'nastaveni' ? [{ id: 'oblibene', txt: L('Oblíbené'), ik: 'star' }, n] : [n]).map((n) => {
      const akt = n.id === 'oblibene' ? S.sekce === 'trezor' && S.filtr.fav : S.sekce === n.id && !(n.id === 'trezor' && S.filtr.fav) || (n.id === 'trezor' && S.sekce === 'kos');
      const klik = n.id === 'oblibene' ? () => { jdi('trezor'); S.filtr.typ = 'vse'; S.filtr.fav = true; S.filtr.problem = null; vykresli(); }
        : n.id === 'trezor' ? () => { jdi('trezor'); if (S.filtr.fav || S.filtr.problem) { S.filtr.fav = false; S.filtr.problem = null; vykresli(); } } : () => jdi(n.id);
      return h('button', { class: 'spodni-pol' + (akt ? ' aktivni' : ''), onclick: klik }, ik(n.ik, 22), h('span', null, n.txt));
    }));

  const prechod = [];
  if (S.vstup) S.vstupDo = Date.now() + 350;
  if (S.vstupDo > Date.now()) prechod.push('vstup');
  else if (S.predSekce && S.predSekce !== S.sekce) prechod.push('prechod-sekce');
  if (S.vybrana && S.vybrana !== S.predVybrana && S.sekce === 'trezor') prechod.push('prechod-detail');
  const animSkore = S.sekce === 'prehled' && (S.vstup || S.predSekce !== 'prehled');
  S.vstup = false; S.predSekce = S.sekce; S.predVybrana = S.vybrana;
  if (prechod.length && !S.klid) setTimeout(() => { const r = document.querySelector('.rozlozeni'); if (r) r.classList.remove('vstup', 'prechod-sekce', 'prechod-detail'); }, 450);
  pozadi(S.sekce === 'trezor' ? 'seznam' : 'jine');
  const horni = h('header', { class: 'horni-radek' },
    h('span', { class: 'horni-logo' }, stitSync(18), h('span', { class: 'logo-text' }, h('b', null, 'PassSAFE'), h('small', { class: 'logo-verze' }, 'v' + VERZE))),
    h('span', { class: 'horni-vpravo' }, h('span', { class: 'horni-pocet' }, pocetText(S.trezor.polozky(false).length)),
      h('button', { class: 'horni-zamek', 'aria-label': L('Zamknout'), title: L('Zamknout'), onclick: () => zamkni() }, ik('lock', 18))));
  app.replaceChildren(h('div', { class: 'rozlozeni sekce-' + S.sekce + (S.vybrana ? ' s-detailem' : '') + (S.klid ? ' klid' : '') + (prechod.length && !S.klid ? ' ' + prechod.join(' ') : '') }, horni, bocni, obsah, spodni));
  naplanujNahoru();
  // tablet na šířku má boční panel jen s ikonami – název položky jako nápověda
  document.querySelectorAll('.bocni .nav-pol, .bocni-pata .btn').forEach((b) => { if (!b.title) b.title = b.textContent.trim(); });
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
    const hledat = [p.title, p.notes, p.tags.join(' '), L(def.nazev)];
    for (const d of Kat.vsechnaPole(def)) if (!Kat.CHRANENE.has(d.kind)) hledat.push(p.f[d.kdbx]);
    for (const c of p.custom) { hledat.push(c.name); if (!c.hidden) hledat.push(c.value); }
    return norm(hledat.join(' ')).includes(q);
  });
  if (S.razeni === 'zmena') out.sort((a, b) => b.modified - a.modified);
  else out.sort((a, b) => (b.fav - a.fav) || a.title.localeCompare(b.title, 'cs'));
  return out;
}

// ------------------------------------------------------------ přehled (hlavní obrazovka)
const PROBLEM_TXT = { unik: L('Hesla nalezená v únicích dat'), slabe: L('Slabá hesla'), opak: L('Opakovaná hesla'), stare: L('Hesla starší než rok'), karty: L('Karty, které končí nebo už prošly') };
const ROK = 365 * 24 * 3600 * 1000;

function analyzaBezpecnosti(polozky) {
  const sHeslem = polozky.filter((p) => p.f.Password);
  const slabe = new Set(), opak = new Set(), stare = new Set(), karty = new Set();
  const podleHesla = new Map();
  for (const p of sHeslem) {
    if (G.odhad(p.f.Password) < 50) slabe.add(p.id);
    if (p.hesloOd && Date.now() - p.hesloOd > ROK) stare.add(p.id);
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
  if (!hesla.length) { toast(L('V trezoru nejsou žádná hesla')); return; }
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
  toast(chyba ? L('Kontrola se nepovedla celá, zkontroluj připojení') : n ? L('Nalezeno {0} s uniklým heslem', pocetText(n)) : L('Žádné heslo nebylo nalezeno v únicích'), chyba || n ? 'chyba' : undefined);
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
  const propojene = propojenePolozky();
  const radekPolozky = (p, pod) => h('button', { class: 'prehled-polozka', onclick: () => otevriPolozku(p) },
    avatarPolozky(p),
    h('span', { class: 'polozka-text' }, h('span', { class: 'polozka-nazev' }, p.title || L('Bez názvu')), h('span', { class: 'polozka-pod' }, pod)),
    znackyPolozky(p, propojene));

  const obl = polozky.filter((p) => p.fav).sort((x, y) => x.title.localeCompare(y.title, 'cs')).slice(0, 6);
  const posledni = polozky.slice().sort((x, y) => y.modified - x.modified).slice(0, 5);

  const upozorneni = [];
  for (const k of a.konciKarty) upozorneni.push(h('li', null, ik('card', 16), k.p.title + (k.prosla ? L(' – karta už prošla') : L(' – karta brzy končí (') + k.p.f.Platnost + ')')));
  if (a.unik.size) upozorneni.push(h('li', null, ik('alert', 16), pocetText(a.unik.size) + L(' s heslem nalezeným v únicích dat – změň je')));
  if (a.stare.size) upozorneni.push(h('li', null, ik('history', 16), pocetText(a.stare.size) + L(' s heslem starším než rok')));
  if (syncZapnuto() && S.sync.spinavy) upozorneni.push(h('li', { 'data-cekaji': '1' }, ik('cloud', 16), L('Změny čekají na odeslání na Google Disk')));
  if (!syncZapnuto()) upozorneni.push(h('li', null, ik('cloud', 16), L('Trezor se nesynchronizuje s Google Diskem')));

  const bannerDisk = bannerSync(polozky.length);
  // pořadí (mobil i PC): hledání, oblíbené, naposledy upravené, synchronizace, pak ostatní
  return h('div', { class: 'obsah prehled' },
    h('div', { class: 'prehled-hledat' }, ik('search', 18), h('input', {
      type: 'search', class: 'inp', placeholder: L('Hledat v trezoru…'), 'aria-label': L('Hledat v trezoru'),
      oninput: (e) => { S.filtr.q = e.target.value; S.filtr.typ = 'vse'; S.filtr.fav = false; S.filtr.stitek = null; S.filtr.problem = null; jdi('trezor'); const i = $('#hledat'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    })),

    h('section', { class: 'karta prehled-fav' }, h('h2', null, L('Oblíbené')),
      obl.length ? h('div', { class: 'prehled-seznam' }, obl.map((p) => radekPolozky(p, podtitul(p) || L(Kat.def(p.type).nazev))))
        : h('p', { class: 'drobne' }, L('Hvězdičkou v detailu položky si přidáš oblíbené sem.'))),

    h('section', { class: 'karta prehled-nedavne' }, h('h2', null, L('Naposledy upravené')),
      posledni.length ? h('div', { class: 'prehled-seznam' }, posledni.map((p) => radekPolozky(p, datum(p.modified, true)))) : h('p', { class: 'drobne' }, L('Zatím nic.'))),

    bannerDisk ? h('div', { class: 'prehled-banner' }, bannerDisk) : null,
    // stav synchronizace (zapnutá: tlačítko se stavem, vypnutá: výzva k připojení)
    syncZapnuto() ? h('div', { class: 'prehled-sync' }, syncTlacitko('plne')) : null,

    h('section', { class: 'karta prehled-hlava' },
      h('div', null, h('h1', null, L('Přehled')), h('p', { class: 'drobne' }, pocetText(polozky.length) + L(' v trezoru'))),
      h('div', { class: 'akce' },
        h('button', { class: 'btn primarni', onclick: () => novaPolozka() }, ik('plus', 18), L('Nová položka')),
        h('button', { class: 'btn', onclick: () => jdi('generator') }, ik('dice', 18), L('Generátor')))),

    h('section', { class: 'karta prehled-bezpecnost' },
      h('h2', null, L('Bezpečnost hesel')),
      h('div', { class: 'bezp-skore' }, h('div', { class: 'skore-radek' },
        h('div', { class: 'skore ' + barva, style: '--p:' + a.skore }, h('b', null, String(a.skore)), h('span', null, L('ze 100'))),
        h('p', { class: 'drobne' }, a.sHeslem ? L('{0} z {1} hesel je v pořádku. Klepnutím na číslo zobrazíš položky.', a.vPoradku, a.sHeslem) : L('Zatím tu nejsou žádná hesla.'))),
      h('div', { class: 'unik-radek' },
        S.uniky && S.uniky.bezi ? h('span', { class: 'drobne' }, L('Kontroluji úniky…'))
          : h('button', { class: 'btn male', onclick: zkontrolujUniky }, ik('shield', 16), S.uniky ? L('Zkontrolovat úniky znovu') : L('Zkontrolovat úniky hesel')),
        h('span', { class: 'drobne' }, S.uniky && S.uniky.cas ? L('Zkontrolováno ') + datum(S.uniky.cas, true) + '.' : L('Porovná hesla s databází uniklých hesel. Odchází jen prvních 5 znaků otisku hesla, heslo nikdy.')))),
      h('div', { class: 'bezp-stav' }, h('div', { class: 'prehled-dlazdice-mrizka' + (S.uniky && S.uniky.cas ? ' ctyri' : '') },
        S.uniky && S.uniky.cas ? dlazdice('unik', a.unik.size, L('v únicích'), 'alert') : null,
        dlazdice('slabe', a.slabe.size, L('slabých'), 'alert'),
        dlazdice('opak', a.opak.size, L('opakovaných'), 'copy'),
        dlazdice('stare', a.stare.size, L('starších než rok'), 'history')),
      h('div', { class: 'bezp-upozorneni' }, h('h3', null, L('Upozornění')),
        upozorneni.length ? h('ul', { class: 'prehled-upozorneni' }, upozorneni) : h('p', { class: 'drobne' }, L('Vše v pořádku, nic nevyžaduje pozornost.'))))),

    // jen mobil: na PC jsou kategorie v levém panelu
    h('section', { class: 'karta prehled-kat-karta' }, h('h2', null, L('Kategorie')),
      h('div', { class: 'prehled-kategorie' }, Kat.seznam().map((k) => {
        const n = polozky.filter((p) => p.type === k.id).length;
        return h('button', { class: 'prehled-kat', onclick: () => { S.sekce = 'trezor'; S.filtr.typ = k.id; S.filtr.fav = false; S.filtr.problem = null; S.vybrana = null; vykresli(); } },
          ik(k.ikona, 18), h('span', null, L(k.nazev)), h('b', null, String(n)));
      })))
  );
}

function sekceTrezor(polozky) {
  const vysledky = filtruj(polozky);
  const hledani = h('input', {
    type: 'search', class: 'inp hledat', id: 'hledat', placeholder: L('Hledat…'), value: S.filtr.q, 'aria-label': L('Hledat'),
    oninput: (e) => { S.filtr.q = e.target.value; prekresliSeznam(polozky); }
  });
  const cipy = h('div', { class: 'cipy mobil-jen', role: 'toolbar', 'aria-label': L('Filtr kategorie') },
    h('button', { class: 'cip' + (S.filtr.typ === 'vse' && !S.filtr.fav ? ' aktivni' : ''), onclick: () => { S.filtr.typ = 'vse'; S.filtr.fav = false; S.filtr.problem = null; vykresli(); } }, L('Vše')),
    h('button', { class: 'cip' + (S.filtr.fav ? ' aktivni' : ''), onclick: () => { S.filtr.fav = !S.filtr.fav; vykresli(); } }, ik('star', 14), L('Oblíbené')),
    Kat.seznam().map((k) => h('button', { class: 'cip' + (S.filtr.typ === k.id ? ' aktivni' : ''), onclick: () => { S.filtr.typ = S.filtr.typ === k.id ? 'vse' : k.id; S.filtr.problem = null; vykresli(); } }, ik(k.ikona, 14), L(k.nazev)))
  );
  const stitky = S.trezor.stitky();
  const stitkyEl = stitky.length ? h('div', { class: 'cipy stitky', 'aria-label': L('Štítky') },
    stitky.map(([t, n]) => h('button', { class: 'cip stitek' + (S.filtr.stitek === t ? ' aktivni' : ''), onclick: () => { S.filtr.stitek = S.filtr.stitek === t ? null : t; vykresli(); } }, '#' + t, h('span', { class: 'pocet' }, n)))) : null;

  const razeni = h('select', { class: 'razeni', 'aria-label': L('Řazení'), onchange: (e) => { S.razeni = e.target.value; prekresliSeznam(polozky); } },
    h('option', { value: 'nazev', selected: S.razeni === 'nazev' }, L('Podle názvu')),
    h('option', { value: 'zmena', selected: S.razeni === 'zmena' }, L('Poslední změna')));

  const seznam = h('ul', { class: 'seznam', id: 'seznam' });
  naplnSeznam(seznam, vysledky, polozky.length);

  const sloupec = h('section', { class: 'sloupec-seznam' },
    h('header', { class: 'hlavicka' },
      h('div', { class: 'hlavicka-radek' }, hledani,
        h('button', { class: 'btn primarni pc-jen', 'aria-label': L('Přidat položku'), onclick: () => novaPolozka() }, ik('plus', 18), L('Nová')),
        syncTlacitko('mobil-jen ikonove'),
        prepinacTematu('mobil-jen')),
      cipy, stitkyEl,
      S.filtr.problem ? h('div', { class: 'filtr-problem' }, ik('alert', 16), PROBLEM_TXT[S.filtr.problem],
        h('button', { class: 'btn male', onclick: () => { S.filtr.problem = null; vykresli(); } }, L('Zrušit filtr'))) : null,
      h('div', { class: 'radek-info' }, h('span', { id: 'pocet-vysledku' }, filtrAktivni() ? pocetText(vysledky.length) : ''),
        h('button', { class: 'btn male vybrat-tl' + (S.vyber ? ' aktivni' : ''), onclick: () => { S.vyber = S.vyber ? null : new Set(); S.vybrana = null; vykresli(); } }, ik('check', 16), S.vyber ? L('Zrušit výběr') : L('Vybrat')), razeni),
      hromadnaLista(vysledky)),
    seznam, tlFab());

  const detail = h('section', { class: 'sloupec-detail' }, S.vybrana ? detailPolozky(S.vybrana) : prazdnyDetail(polozky.length));
  return h('div', { class: 'obsah dva-sloupce' }, sloupec, detail);
}

const filtrAktivni = () => !!(S.filtr.q || S.filtr.typ !== 'vse' || S.filtr.fav || S.filtr.stitek || S.filtr.problem);

function pocetText(n) {
  return Lpocet(n, ['položka', 'položky', 'položek']);
}

function prekresliSeznam(polozky) {
  const v = filtruj(polozky);
  naplnSeznam($('#seznam'), v, polozky.length);
  $('#pocet-vysledku').textContent = filtrAktivni() ? pocetText(v.length) : '';
}

function naplnSeznam(ul, vysledky, celkem) {
  ul.replaceChildren();
  if (!vysledky.length) {
    ul.append(h('li', { class: 'prazdno' }, celkem ? L('Nic nenalezeno.') : L('Trezor je zatím prázdný. Přidej první položku tlačítkem +.')));
    return;
  }
  const propojene = propojenePolozky();
  for (const p of vysledky) {
    const def = Kat.def(p.type);
    const heslo = p.f.Password;
    const vyb = S.vyber && S.vyber.has(p.id);
    ul.append(h('li', { class: 'polozka' + (S.vybrana === p.id && !S.vyber ? ' vybrana' : '') + (vyb ? ' oznacena' : '') },
      S.vyber ? h('input', { type: 'checkbox', class: 'vyber-box', checked: vyb, 'aria-label': L('Vybrat ') + p.title, onchange: () => { prepniVyber(p.id); } }) : null,
      h('button', { class: 'polozka-hlavni', onclick: () => { if (S.vyber) { prepniVyber(p.id); return; } S.vybrana = p.id; vykresli(); } },
        avatarPolozky(p),
        h('span', { class: 'polozka-text' },
          h('span', { class: 'polozka-nazev' }, p.fav ? ik('star_fill', 14, 'hvezdicka') : null, p.title || L('Bez názvu')),
          h('span', { class: 'polozka-pod' }, podtitul(p) || L(def.nazev))),
        znackyPolozky(p, propojene)),
      heslo && smiKopirovatHesla() && !S.vyber ? h('button', { class: 'btn ikonove kopir', title: L('Kopírovat heslo'), 'aria-label': L('Kopírovat heslo ') + p.title, onclick: () => kopiruj(heslo, L('Heslo zkopírováno')) }, ik('copy')) : null));
  }
}

// položky s propojením (odkazují jinam nebo na ně odkazuje jiná položka)
function propojenePolozky() {
  const propojene = new Set();
  for (const q of S.trezor.polozky(false)) for (const x of q.odkazy || []) { propojene.add(x); propojene.add(q.id); }
  return propojene;
}
// ikonky vpravo u položky (seznam i Přehled): propojení a přílohy
function znackyPolozky(p, propojene) {
  const pril = (p.prilohy || []).length, prop = propojene.has(p.id);
  if (!prop && !pril) return null;
  return h('span', { class: 'polozka-znacky' },
    prop ? h('span', { title: L('Má propojené položky'), 'aria-label': L('Má propojené položky') }, ik('link', 16)) : null,
    pril ? h('span', { title: L('Přílohy ({0})', pril), 'aria-label': L('Přílohy ({0})', pril) }, ik('attach', 16)) : null);
}

// ---- hromadné úpravy
function prepniVyber(id) { if (S.vyber.has(id)) S.vyber.delete(id); else S.vyber.add(id); S.klid = true; vykresli(); S.klid = false; }
function hromadnaLista(vysledky) {
  if (!S.vyber) return null;
  const ids = [...S.vyber].filter((id) => S.trezor.polozka(id));
  const n = ids.length;
  return h('div', { class: 'hromadna-lista', role: 'toolbar', 'aria-label': L('Hromadné úpravy') },
    h('span', { class: 'hl-pocet' }, n ? L('Vybráno ') + n : L('Klepni na položky')),
    h('button', { class: 'btn male', onclick: () => { const vse = vysledky.every((p) => S.vyber.has(p.id)); vysledky.forEach((p) => vse ? S.vyber.delete(p.id) : S.vyber.add(p.id)); vykresli(); } }, vysledky.length && vysledky.every((p) => S.vyber.has(p.id)) ? L('Nic') : L('Vše')),
    h('button', { class: 'btn male', disabled: !n, onclick: () => presunDialog(null, ids) }, ik('move', 16), L('Přesunout')),
    h('button', { class: 'btn male', disabled: !n, onclick: async () => { const fav = !ids.every((id) => S.trezor.polozka(id).fav); ids.forEach((id) => { const x = S.trezor.polozka(id); x.fav = fav; S.trezor.ulozPolozku(x); }); vykresli(); await uloz(); toast(fav ? L('Přidáno do oblíbených') : L('Odebráno z oblíbených')); } }, ik('star', 16), L('Oblíbené')),
    h('button', { class: 'btn male nebezpeci', disabled: !n, onclick: async () => {
      if (!(await potvrd(L('Přesunout do koše?'), L('{0} přesunu do koše. Odtud je jde obnovit.', pocetText(n)), L('Přesunout do koše'), true))) return;
      ids.forEach((id) => S.trezor.smaz(id)); S.vyber = new Set(); vykresli(); await uloz(); toast(pocetText(n) + L(' v koši'));
    } }, ik('trash', 16), L('Do koše')),
    h('button', { class: 'btn male primarni', onclick: () => { S.vyber = null; vykresli(); } }, L('Hotovo')));
}

function bannerSync(pocet) {
  if (!syncZapnuto()) {
    return h('div', { class: 'banner' },
      h('span', null, L('Trezor je zatím jen v tomto zařízení.')),
      h('button', { class: 'btn male primarni', onclick: pripojDisk }, ik('google', 16), L('Připojit Google Disk')));
  }
  if (!pocet) return null;
  return null;
}

function prazdnyDetail(pocet) {
  return h('div', { class: 'detail-prazdny' },
    ik('shield', 72),
    h('p', null, pocet ? L('Vyber položku ze seznamu.') : L('Začni přidáním první položky.')),
    h('button', { class: 'btn primarni', onclick: () => novaPolozka() }, ik('plus', 18), L('Nová položka')));
}

// barevný kroužek s počátečním písmenem názvu (bez stahování ikon webů)
function avatarPolozky(p, velky) {
  const t = String(p.title || '').trim();
  const m = t.match(/[\p{L}\p{N}]/u);
  if (!m) return h('span', { class: 'avatar' + (velky ? ' velky' : ''), 'aria-hidden': 'true' }, ik(Kat.def(p.type).ikona, velky ? 26 : 20));
  let x = 0; for (const c of t.toLowerCase()) x = (x * 31 + c.codePointAt(0)) >>> 0;
  return h('span', { class: 'avatar pismeno' + (velky ? ' velky' : ''), style: '--h:' + (x % 12) * 30, 'aria-hidden': 'true' }, m[0].toUpperCase());
}
