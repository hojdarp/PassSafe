/* PassSAFE – Úvodní obrazovky (zamčeno, nový trezor), relace přes obnovení stránky, import CSV.
   Soubory js/app/*.js sdílejí jeden prostor jmen (běžné skripty, načítané v pořadí z index.html). */
'use strict';

// ------------------------------------------------------------ úvodní obrazovky
function obal(...deti) {
  pozadi('prihlaseni');
  app.replaceChildren(h('main', { class: 'uvod' },
    h('div', { class: 'uvod-karta' },
      // ilustrace podle tématu (CSS --ilu), zámek sedí na jejím horním okraji; u Grafitu bez obrázku
      h('div', { class: 'uvod-ilu' }, h('div', { class: 'uvod-ilu-obr', 'aria-hidden': 'true' }),
        h('div', { class: 'logo' + (S.zamykani ? ' zaklapnuto' : '') }, ik(S.zamykani ? 'lock' : 'shield', 38))),
      h('h1', null, 'PassSAFE'),
      ...deti)));
}

function obrazovkaUvod() {
  const souborInp = h('input', { type: 'file', accept: '.kdbx', hidden: true, onchange: () => importuj(souborInp.files[0], true) });
  obal(
    h('p', { class: 'podnadpis' }, L('Osobní šifrovaný trezor hesel. Data se šifrují jen v tomto zařízení.')),
    h('button', { class: 'btn primarni velke', onclick: () => sClientId(otevriZDisku) }, ik('google'), L('Otevřít trezor z Google Disku')),
    h('button', { class: 'btn velke', onclick: () => obrazovkaVytvor() }, ik('plus'), L('Vytvořit nový trezor')),
    h('button', { class: 'btn velke', onclick: () => souborInp.click() }, ik('upload'), L('Otevřít soubor .kdbx')),
    souborInp,
    h('p', { class: 'drobne' }, L('Trezor je ve formátu KeePass (KDBX4), otevřeš ho i v KeePassXC nebo KeePassDX.')),
    h('p', { class: 'drobne' }, h('button', { type: 'button', class: 'odkaz', onclick: ukazSoukromi }, L('Zásady ochrany soukromí')))
  );
}

// otevře existující trezor z Google Disku (volá se z kliknutí)
function otevriZDisku() {
  prihlasGoogle({ vybratUcet: true }).then(async () => {
    const ucet = await Disk.ucet();
    const f = await Disk.najdiSoubor();
    if (!f) {
      const v = await volba(L('Na Disku zatím žádný trezor není'), L('Na Google Disku{0} jsem nenašel složku PassSAFE s trezorem. Vytvoř nový trezor, uloží se tam.', ucet ? L(' účtu ') + ucet : ''), [
        ['novy', L('Vytvořit nový trezor na Disku'), 'primarni'], [null, L('Zavřít')]]);
      if (v === 'novy') obrazovkaVytvor({ disk: ucet });
      return;
    }
    const bytes = await Disk.stahniId(f.id);
    let t = null;
    while (!t) {
      const heslo = await zeptejHeslo(L('Hlavní heslo'), L('Trezor z Google Disku{0}. Zadej jeho hlavní heslo.', ucet ? ' (' + ucet + ')' : ''));
      if (heslo == null) return;
      try { t = await Trezor.otevri(bytes, heslo); } catch (e) { toast(textChybyGoogle(e), 'chyba'); if (e.message !== 'SPATNE_HESLO') return; }
    }
    S.trezor = t;
    await ulozSync({ zapnuto: true, fileId: f.id, ucet, verze: String(f.version), spinavy: false, cas: Date.now() });
    await uloz(true);
    toast(L('Trezor stažen z Google Disku'));
    spustTrezor();
  }).catch((e) => toast(textChybyGoogle(e), 'chyba'));
}

// slabé hlavní heslo jde použít jen po výslovném potvrzení
async function potvrdSlabeHlavni(heslo) {
  if (G.odhad(heslo) >= 40) return true;
  return potvrd(L('Tohle hlavní heslo je slabé'), L('Obsahuje běžná slova nebo řady znaků, které se zkoušejí jako první. Bezpečnější jsou čtyři a víc náhodných slov.'), L('Přesto použít'), true);
}

function silomer(inp) {
  const bar = h('div', { class: 'silomer' }, h('div', { class: 'silomer-pas' }));
  const txt = h('div', { class: 'silomer-txt' });
  const upd = () => {
    const b = G.odhad(inp.value);
    const r = G.hodnoceni(b);
    bar.firstChild.style.width = (inp.value ? r.proc : 0) + '%';
    bar.dataset.tr = inp.value ? r.tr : '';
    txt.textContent = inp.value ? L('{0} (odhad {1} bitů)', r.txt, Math.round(b)) : '';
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
  const btn = h('button', { type: 'submit', class: 'btn primarni velke' }, L('Vytvořit trezor'));
  const form = h('form', {
    class: 'formular',
    onsubmit: async (e) => {
      e.preventDefault();
      chyba.textContent = '';
      if (h1.value.length < 10) { chyba.textContent = L('Hlavní heslo musí mít alespoň 10 znaků.'); return; }
      if (h1.value !== h2.value) { chyba.textContent = L('Hesla se neshodují.'); return; }
      if (!(await potvrdSlabeHlavni(h1.value))) return;
      btn.disabled = true; btn.textContent = L('Vytvářím…');
      try {
        S.trezor = await Trezor.vytvor(h1.value, 'PassSAFE');
        h1.value = h2.value = '';
        if (o.disk != null) await ulozSync({ zapnuto: true, fileId: null, verze: null, ucet: o.disk, spinavy: true, cas: 0 });
        else await ulozSync(null);
        await uloz();
        toast(L('Trezor je vytvořený'));
        spustTrezor();
      } catch (err) {
        console.error(err);
        chyba.textContent = L('Nepodařilo se vytvořit trezor: ') + err.message;
        btn.disabled = false; btn.textContent = L('Vytvořit trezor');
      }
    }
  },
  h('label', { for: 'nove-heslo' }, L('Hlavní heslo (alespoň 10 znaků, ideálně 4+ náhodná slova)')),
  h1, silomer(h1),
  h('label', { for: 'nove-heslo2' }, L('Hlavní heslo znovu')),
  h2,
  h('label', { class: 'check' }, rozumim, L(' Rozumím, že zapomenuté hlavní heslo nejde obnovit a data by byla ztracená.')),
  chyba, btn,
  h('button', { type: 'button', class: 'btn nav-zpet uvod-zpet', onclick: obrazovkaUvod }, ik('back', 18), h('span', null, L('Zpět'))));
  obal(h('p', { class: 'podnadpis' }, o.disk != null
    ? L('Nový trezor se uloží na tvůj Google Disk do složky PassSAFE. Nastav hlavní heslo.')
    : L('Nastav hlavní heslo. Je to jediné heslo, které si budeš pamatovat.')), form);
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
  S.ulozeno = t.zaklad = z.cas;
  spustTrezor();
  ulozRelaci(heslo);
}

async function obrazovkaZamceno(zprava) {
  const ulozeny = await U.nactiTrezor();
  if (!ulozeny) return obrazovkaUvod();
  const inp = h('input', { type: 'password', class: 'inp', id: 'hlavni-heslo', autocomplete: 'off', placeholder: L('Hlavní heslo'), 'aria-label': L('Hlavní heslo'), required: true });
  const chyba = h('p', { class: 'chyba-txt' });
  const btn = h('button', { type: 'submit', class: 'btn primarni velke' }, L('Odemknout'));
  const form = h('form', {
    class: 'formular',
    onsubmit: async (e) => {
      e.preventDefault();
      chyba.textContent = '';
      btn.disabled = true; btn.textContent = L('Odemykám…');
      // požádat o přístup k propojenému souboru, dokud trvá kliknutí uživatele
      U.opravneniSouboru(true).catch(() => {});
      try {
        await otevrenoHeslem(await U.nactiTrezor(), inp.value);
        inp.value = '';
      } catch (err) {
        btn.disabled = false; btn.textContent = L('Odemknout');
        chyba.textContent = err.message === 'SPATNE_HESLO' ? L('Špatné hlavní heslo.') : L('Trezor se nepodařilo otevřít: ') + err.message;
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
      if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') chyba.textContent = L('Otisk se nepodařilo ověřit: ') + (e.message || e.name);
      return;
    }
    vyzva();
    try {
      await otevrenoHeslem(await U.nactiTrezor(), heslo);
    } catch (err) {
      if (err.message === 'SPATNE_HESLO') {
        await Bio.vypni();
        chyba.textContent = L('Hlavní heslo se mezitím změnilo, otisk jsem vypnul. Odemkni heslem a otisk zapni znovu v Nastavení.');
        if (otisk) otisk.remove();
      } else chyba.textContent = L('Trezor se nepodařilo otevřít: ') + err.message;
    }
  };
  const otisk = bioZap ? h('button', { type: 'button', class: 'otisk', 'aria-label': L('Odemknout otiskem prstu'), title: L('Odemknout otiskem prstu'), onclick: odemkniOtiskem }, ik('finger', 56)) : null;

  obal(
    zprava ? h('p', { class: 'info-txt' }, zprava) : h('p', { class: 'podnadpis' }, bioZap ? L('Přilož prst, nebo zadej hlavní heslo.') : L('Trezor je zamčený.')),
    otisk,
    form,
    h('p', { class: 'drobne' }, L('Naposledy uloženo ') + datum(ulozeny.cas, true))
  );
  // čtečka otisku se spustí sama, jakmile je aplikace na obrazovce (i po zamčení na pozadí)
  if (otisk) {
    const spust = () => { if (document.visibilityState !== 'visible') return; document.removeEventListener('visibilitychange', spust); setTimeout(() => { if (!S.trezor && document.body.contains(otisk)) odemkniOtiskem(); }, 300); };
    if (document.visibilityState === 'visible') spust(); else document.addEventListener('visibilitychange', spust);
  } else if (!matchMedia('(pointer: coarse)').matches) inp.focus();
}

async function importuj(soubor, novy) {
  if (!soubor) return;
  const data = await soubor.arrayBuffer();
  const heslo = await zeptejHeslo(L('Otevřít ') + soubor.name, L('Zadej heslo k tomuto souboru.'));
  if (heslo == null) return;
  let t;
  try {
    t = await Trezor.otevri(data, heslo);
  } catch (e) {
    toast(e.message === 'SPATNE_HESLO' ? L('Špatné heslo nebo soubor vyžaduje soubor s klíčem.') : e.message === 'NENI_KDBX' ? L('Tohle není soubor KeePass (.kdbx).') : L('Soubor nejde otevřít: ') + e.message, 'chyba');
    return;
  }
  if (!novy) {
    const ok = await potvrd(L('Nahradit trezor?'), L('Aktuální trezor nahradím souborem {0}. Současná verze zůstane v historii verzí.', soubor.name) +
      (syncZapnuto() ? L(' Změna se pak promítne i na Google Disk.') : ''), L('Nahradit'), true);
    if (!ok) return;
  }
  if (!novy && S.trezor.stejnyTrezor(t)) {
    // starší záloha téhož trezoru: vrátit obsah jako nové změny, jinak by ji synchronizace hned přepsala
    S.trezor.obnovZe(t);
    S.vybrana = null;
    await uloz();
    toast(L('Obsah zálohy obnoven, hlavní heslo zůstává současné'));
    vykresli();
    return;
  }
  if (t.db.header.versionMajor < 4) t.db.upgrade();
  S.trezor = t;
  if (novy) await ulozSync(null);
  else if (syncZapnuto()) await ulozSync({ verze: '__nahrazeno__', spinavy: true });
  if (Bio) Bio.vypni().catch(() => {});
  await uloz();
  toast(L('Soubor otevřen a uložen do trezoru'));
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
  if (!analyzy.length) { toast(L('V souborech nejsou žádná data'), 'chyba'); return; }
  const skryteCile = new Set(['pass', 'cislo', 'cvv', 'pin', 'otp', 'vlastni_skryte']);
  const ukazka = (a, i) => { const r = a.radky.find((x) => (x[i] || '').trim()); return r ? r[i].trim() : ''; };

  const sekce = analyzy.map((a) => {
    const radkyMap = a.hlavicka.map((hl, i) => {
      const vzor = ukazka(a, i);
      const vzorEl = h('span', { class: 'map-vzor' });
      const kresliVzor = () => { vzorEl.textContent = !vzor ? L('(prázdné)') : skryteCile.has(a.mapa[i]) ? '••••••' : vzor.length > 40 ? vzor.slice(0, 40) + '…' : vzor; };
      kresliVzor();
      const sel = h('select', { class: 'inp male', 'aria-label': L('Sloupec ') + hl, onchange: (e) => { a.mapa[i] = e.target.value; kresliVzor(); } },
        I.CILE.map(([k, t]) => h('option', { value: k, selected: (a.mapa[i] || '') === k }, t)));
      return h('div', { class: 'map-radek' }, h('div', { class: 'map-sloupec' }, h('b', null, hl || L('Sloupec ') + (i + 1)), vzorEl), sel);
    });
    const katSel = h('select', { class: 'inp male', 'aria-label': L('Kategorie pro ') + a.name, onchange: (e) => { a.typ = e.target.value; } },
      h('option', { value: 'auto' }, L('Automaticky podle obsahu')),
      Kat.seznam().map((k) => h('option', { value: k.id }, L(k.nazev))));
    return h('section', { class: 'map-soubor' },
      h('h3', null, a.name, h('span', { class: 'drobne' }, ' · ' + pocetText(a.radky.length))),
      h('label', { class: 'nast-radek' }, h('span', null, L('Uložit do kategorie')), katSel),
      radkyMap);
  });
  const dupl = h('input', { type: 'checkbox', checked: true });
  const ok = await new Promise((res) => {
    let v = false;
    const d = dialog(h('div', { class: 'dlg-telo' },
      h('h2', null, L('Import z CSV')),
      h('p', { class: 'drobne' }, L('U každého sloupce vyber, kam patří. Předvyplnil jsem to podle názvů sloupců (aWallet, Chrome, Bitwarden, LastPass, KeePass…). Data se zpracují jen v tomto prohlížeči.')),
      sekce,
      h('label', { class: 'nast-radek' }, h('span', null, L('Přeskočit položky, které už v trezoru jsou')), dupl),
      h('div', { class: 'akce' },
        h('button', { class: 'btn', onclick: () => d.close() }, L('Zrušit')),
        h('button', { class: 'btn primarni', onclick: () => { v = true; d.close(); } }, L('Pokračovat')))
    ), { cls: 'siroky', onclose: () => res(v) });
  });
  if (!ok) return;

  const { polozky } = I.preved(analyzy, Kat);
  const existujici = new Set(dupl.checked ? S.trezor.polozky(false).map(I.klicDuplicity) : []);
  const nove = polozky.filter((p) => !existujici.has(I.klicDuplicity(p)));
  if (!nove.length) { toast(polozky.length ? L('Všechny položky už v trezoru jsou') : L('Nenašel jsem žádné položky'), 'chyba'); return; }
  const poKat = {};
  for (const p of nove) poKat[p.type] = (poKat[p.type] || 0) + 1;
  const prehled = Object.entries(poKat).map(([k, n]) => L(Kat.def(k).nazev) + ': ' + n).join(', ');
  const potvrzeno = await potvrd(L('Naimportovat ') + pocetText(nove.length) + '?',
    prehled + (polozky.length > nove.length ? L('. Přeskočím {0} duplicitních.', polozky.length - nove.length) : '.') +
    L(' Po importu CSV soubory smaž, obsahují hesla nešifrovaně.'), L('Importovat'));
  if (!potvrzeno) return;
  for (const p of nove) S.trezor.ulozPolozku(p);
  S.trezor.nactiKategorie && S.trezor.nactiKategorie();
  await uloz();
  toast(L('Naimportováno ') + pocetText(nove.length));
  S.sekce = 'trezor'; S.filtr.typ = 'vse'; S.vybrana = null;
  vykresli();
}
