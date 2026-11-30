/* PassSAFE – uživatelské rozhraní. */
(function () {
  'use strict';

  const { TYPY, PORADI, CHRANENE, hostname } = window.PS_TYPY;
  const Trezor = window.PS_Trezor;
  const U = window.PS_Uloziste;
  const G = window.PS_Generator;
  const VERZE = '1.1.0';

  // ------------------------------------------------------------ stav
  const S = {
    trezor: null,
    nastaveni: null,
    sekce: 'trezor',            // trezor | generator | nastaveni | kos
    filtr: { typ: 'vse', stitek: null, fav: false, q: '' },
    razeni: 'nazev',
    vybrana: null,
    ulozeno: null,
    ukladani: Promise.resolve(),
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
  const ikona = (znak, cls) => h('span', { class: 'ik ' + (cls || ''), 'aria-hidden': 'true' }, znak);

  function toast(text, typ) {
    const t = h('div', { class: 'toast ' + (typ || '') }, text);
    const box = $('#toasty');
    while (box.children.length >= 2) box.firstChild.remove();
    box.append(t);
    setTimeout(() => t.classList.add('pryc'), 2600);
    setTimeout(() => t.remove(), 3000);
  }

  function datum(ms, sCasem) {
    if (!ms) return '—';
    const d = new Date(ms);
    const o = { day: 'numeric', month: 'numeric', year: 'numeric' };
    if (sCasem) Object.assign(o, { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleString('cs-CZ', o);
  }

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
      const inp = h('input', { type: 'password', class: 'inp', autocomplete: 'current-password', 'aria-label': 'Heslo' });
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

  // ------------------------------------------------------------ motiv
  function pouzijMotiv() {
    const m = (S.nastaveni && S.nastaveni.motiv) || 'auto';
    if (m === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', m);
  }

  // ------------------------------------------------------------ schránka
  let schrankaTimer = null, schrankaCekaNaFokus = false;
  async function kopiruj(text, co) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      toast('Kopírování se nepodařilo', 'chyba');
      return;
    }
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

  // ------------------------------------------------------------ automatický zámek
  let zamekTimer = null;
  function restartZamku() {
    clearTimeout(zamekTimer);
    if (!S.trezor) return;
    const m = S.nastaveni.zamekMin;
    if (m > 0) zamekTimer = setTimeout(() => zamkni('Trezor se zamkl po nečinnosti'), m * 60000);
  }
  ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach((ev) => window.addEventListener(ev, restartZamku, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && S.trezor && S.nastaveni.zamekPriSkryti) {
      S.ukladani.finally(() => { if (document.hidden) zamkni(); });
    }
  });

  async function zamkni(zprava) {
    await S.ukladani.catch(() => {});
    if (backend()) {
      const st = await U.syncStav();
      if (st.spinavy) await Promise.race([synchronizuj({ tiche: true }), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
    }
    clearTimeout(syncTimer);
    clearTimeout(zamekTimer);
    S.trezor = null;
    S.vybrana = null;
    S.filtr = { typ: 'vse', stitek: null, fav: false, q: '' };
    document.querySelectorAll('dialog').forEach((d) => d.remove());
    await obrazovkaZamceno(zprava);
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
      if (!zeSync && backend()) {
        const st = await U.syncStav();
        if (!st.spinavy) await U.ulozSyncStav(Object.assign(st, { spinavy: true }));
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
      ok: 'Uloženo ' + datum(S.ulozeno, true).split(' ').pop(),
      soubor: 'Uloženo i do souboru ' + datum(S.ulozeno, true).split(' ').pop(),
      chyba: 'Chyba ukládání'
    }[st];
    el.textContent = t || '';
    el.className = 'stav ' + st;
  }


  // ------------------------------------------------------------ synchronizace přes NAS (WebDAV)
  let syncTimer = null, syncBezi = null;

  function backend() {
    const u = S.trezor && S.trezor.syncUdaje();
    return u && u.url ? window.PS_WebDav.vytvor(u) : null;
  }

  function naplanujSync(ms) {
    clearTimeout(syncTimer);
    if (backend()) syncTimer = setTimeout(() => synchronizuj().catch(() => {}), ms == null ? 1500 : ms);
  }

  function stavSync(st, text) {
    S.syncStav = { st, text };
    document.querySelectorAll('[data-sync]').forEach((el) => {
      el.dataset.sync = st;
      el.title = text;
      const t = el.querySelector('.sync-txt');
      if (t) t.textContent = text;
    });
  }

  function volba(nadpis, text, moznosti) {
    return new Promise((res) => {
      let v = null;
      const d = dialog(h('div', { class: 'dlg-telo' },
        h('h2', null, nadpis), h('p', null, text),
        h('div', { class: 'akce svisle' }, moznosti.map(([k, t, cls]) =>
          h('button', { class: 'btn ' + (cls || ''), onclick: () => { v = k; d.close(); } }, t)))), { onclose: () => res(v) });
    });
  }

  async function sloucVzdalene(trezor, bytes, b, verze, tiche, prvni) {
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
          heslo = await zeptejHeslo('Trezor na NAS má jiné heslo', heslo == null
            ? 'Hlavní heslo bylo asi změněno na jiném zařízení. Zadej ho a převezmu ho i tady.'
            : 'Heslo nesouhlasí, zkus to znovu.');
          if (heslo == null) throw new Error('ZRUSENO');
          continue;
        }
        if (e.message === 'JINY_TREZOR') {
          const v = await volba('Na NAS je jiný trezor', prvni
            ? 'Na NAS už je uložený trezor, který nejde sloučit s tímto (jiný trezor nebo jiné hlavní heslo). Co s ním?'
            : 'Soubor na NAS patří k jinému trezoru, takže se nedá sloučit. Co s ním?', [
            ['nas', 'Použít trezor z NAS (tento zůstane v historii verzí)', 'primarni'],
            ['tento', 'Přepsat NAS tímto trezorem', 'nebezpeci'],
            [null, 'Zrušit']]);
          if (v === 'tento') return 'prepsat';
          if (v !== 'nas') throw new Error('ZRUSENO');
          let t = null;
          for (let h0 = null; !t;) {
            h0 = await zeptejHeslo('Heslo trezoru z NAS', 'Zadej hlavní heslo trezoru, který je na NAS.');
            if (h0 == null) throw new Error('ZRUSENO');
            try { t = await Trezor.otevri(bytes, h0); } catch (x) { toast('Špatné heslo', 'chyba'); }
          }
          if (!t.syncUdaje()) t.nastavSyncUdaje(trezor.syncUdaje());
          S.trezor = t; S.vybrana = null;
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
      let trezor = S.trezor;
      stavSync('bezi', 'Synchronizuji s NAS…');
      try {
        await S.ukladani;
        for (let pokus = 0; pokus < 4; pokus++) {
          const st = await U.syncStav();
          const vzdal = await b.stav();
          const zmenyPred = S.zmeny || 0;
          let nahrat = false, ocekavana = null;
          if (!vzdal) { nahrat = true; ocekavana = null; }
          else if (vzdal.verze === st.verze) {
            if (!st.spinavy) { await U.ulozSyncStav(Object.assign(st, { cas: Date.now() })); break; }
            nahrat = true; ocekavana = vzdal.verze;
          } else {
            const d = await b.stahni();
            const vysledek = await sloucVzdalene(trezor, d.bytes, b, d.verze, o.tiche, !st.verze);
            if (vysledek === 'nahrazeno') {
              trezor = S.trezor;
              await uloz(true);
              await U.ulozSyncStav({ verze: d.verze, spinavy: false, cas: Date.now() });
              vykresli();
              break;
            }
            if (S.trezor !== trezor) return;
            await uloz(true);
            await U.ulozSyncStav(Object.assign(st, { spinavy: true }));
            nahrat = true; ocekavana = d.verze;
            if (!document.querySelector('dialog[open]')) vykresli();
          }
          if (nahrat) {
            try {
              const r = await b.nahraj(await trezor.uloz(), ocekavana);
              const zmeneno = (S.zmeny || 0) !== zmenyPred;
              await U.ulozSyncStav({ verze: r.verze, spinavy: zmeneno, cas: Date.now() });
              if (zmeneno) naplanujSync(500);
            } catch (e) {
              if (e.message === 'KONFLIKT') continue;
              throw e;
            }
          }
          break;
        }
        await U.oznacZalohu();
        stavSync('ok', 'Synchronizováno ' + new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }));
        if (o.rucne) toast('Synchronizováno s NAS');
      } catch (e) {
        console.warn('sync', e);
        const txt = {
          NEDOSTUPNE: 'NAS nedostupný – změny počkají (je zapnutý Tailscale?)',
          PRIHLASENI: 'NAS odmítl jméno nebo heslo',
          SLOZKA: 'Složka na NAS neexistuje',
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

  function syncTlacitko(cls) {
    if (!backend()) return null;
    const st = S.syncStav || { st: 'nic', text: 'Synchronizace s NAS' };
    return h('button', { class: 'sync-btn ' + (cls || ''), 'data-sync': st.st, title: st.text, 'aria-label': 'Synchronizovat s NAS', onclick: () => synchronizuj({ rucne: true }) },
      h('span', { class: 'sync-ik', 'aria-hidden': 'true' }, '⇅'), h('span', { class: 'sync-txt' }, st.text));
  }

  setInterval(() => { if (S.trezor && !document.hidden) naplanujSync(0); }, 3 * 60000);
  window.addEventListener('online', () => naplanujSync(500));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) naplanujSync(500); });

  // ------------------------------------------------------------ úvodní obrazovky
  function obal(...deti) {
    app.replaceChildren(h('main', { class: 'uvod' },
      h('div', { class: 'uvod-karta' },
        h('div', { class: 'logo' }, h('img', { src: 'icons/icon.svg', alt: '', width: 64, height: 64 })),
        h('h1', null, 'PassSAFE'),
        ...deti)));
  }

  function obrazovkaUvod() {
    const souborInp = h('input', { type: 'file', accept: '.kdbx', hidden: true, onchange: () => importuj(souborInp.files[0], true) });
    obal(
      h('p', { class: 'podnadpis' }, 'Osobní šifrovaný trezor hesel. Data se šifrují jen v tomto zařízení.'),
      h('button', { class: 'btn primarni velke', onclick: obrazovkaVytvor }, 'Vytvořit nový trezor'),
      h('button', { class: 'btn velke', onclick: otevriZNas }, 'Otevřít trezor z NAS'),
      h('button', { class: 'btn velke', onclick: () => souborInp.click() }, 'Otevřít existující soubor .kdbx'),
      souborInp,
      h('p', { class: 'drobne' }, 'Soubor je ve formátu KeePass (KDBX4), otevřeš ho i v KeePassXC nebo KeePassDX.')
    );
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

  function obrazovkaVytvor() {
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
    obal(h('p', { class: 'podnadpis' }, 'Nastav hlavní heslo. Je to jediné heslo, které si budeš pamatovat.'), form);
    h1.focus();
  }

  async function obrazovkaZamceno(zprava) {
    const ulozeny = await U.nactiTrezor();
    if (!ulozeny) return obrazovkaUvod();
    const inp = h('input', { type: 'password', class: 'inp', id: 'hlavni-heslo', autocomplete: 'current-password', placeholder: 'Hlavní heslo', 'aria-label': 'Hlavní heslo', required: true });
    const chyba = h('p', { class: 'chyba-txt' }, zprava && !zprava.startsWith('!') ? '' : '');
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
          const z = await U.nactiTrezor();
          S.trezor = await Trezor.otevri(z.bytes, inp.value);
          S.ulozeno = z.cas;
          inp.value = '';
          spustTrezor();
        } catch (err) {
          btn.disabled = false; btn.textContent = 'Odemknout';
          chyba.textContent = err.message === 'SPATNE_HESLO' ? 'Špatné hlavní heslo.' : 'Trezor se nepodařilo otevřít: ' + err.message;
          inp.select();
        }
      }
    }, inp, chyba, btn);
    obal(
      zprava ? h('p', { class: 'info-txt' }, zprava) : h('p', { class: 'podnadpis' }, 'Trezor je zamčený.'),
      form,
      h('p', { class: 'drobne' }, 'Naposledy uloženo ' + datum(ulozeny.cas, true))
    );
    inp.focus();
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
      const ok = await potvrd('Nahradit trezor?', `Aktuální trezor nahradím souborem ${soubor.name}. Současná verze zůstane v historii verzí.`, 'Nahradit', true);
      if (!ok) return;
    }
    if (t.db.header.versionMajor < 4) t.db.upgrade();
    S.trezor = t;
    await uloz();
    toast('Soubor otevřen a uložen do trezoru');
    S.vybrana = null;
    spustTrezor();
  }

  // ------------------------------------------------------------ hlavní obrazovka
  function spustTrezor() {
    restartZamku();
    U.opravneniSouboru(false).then((st) => {
      if (st === 'prompt') toast('Propojený soubor zálohy potřebuje znovu povolit v Nastavení', 'info');
    }).catch(() => {});
    vykresli();
    if (backend()) synchronizuj();
  }

  const NAV = [
    { id: 'trezor', txt: 'Trezor', ik: '🔐' },
    { id: 'generator', txt: 'Generátor', ik: '🎲' },
    { id: 'nastaveni', txt: 'Nastavení', ik: '⚙️' }
  ];

  function jdi(sekce) {
    S.sekce = sekce;
    S.vybrana = null;
    vykresli();
  }

  function vykresli() {
    if (!S.trezor) return;
    const polozky = S.trezor.polozky(false);
    const bocni = h('nav', { class: 'bocni', 'aria-label': 'Hlavní navigace' },
      h('div', { class: 'bocni-logo' }, h('img', { src: 'icons/icon.svg', alt: '', width: 28, height: 28 }), h('span', null, 'PassSAFE')),
      NAV.map((n) => h('button', { class: 'nav-pol' + (S.sekce === n.id ? ' aktivni' : ''), onclick: () => jdi(n.id) }, ikona(n.ik), n.txt)),
      h('div', { class: 'bocni-nadpis' }, 'Typy'),
      PORADI.map((t) => {
        const pocet = polozky.filter((p) => p.type === t).length;
        return h('button', {
          class: 'nav-pol male' + (S.sekce === 'trezor' && S.filtr.typ === t ? ' aktivni' : ''),
          onclick: () => { S.sekce = 'trezor'; S.filtr.typ = t; S.vybrana = null; vykresli(); }
        }, ikona(TYPY[t].ikona), TYPY[t].mnozne, h('span', { class: 'pocet' }, pocet || ''));
      }),
      h('button', { class: 'nav-pol male' + (S.sekce === 'kos' ? ' aktivni' : ''), onclick: () => jdi('kos') }, ikona('🗑️'), 'Koš'),
      h('div', { class: 'bocni-pata' },
        syncTlacitko(),
        h('span', { id: 'stav-ulozeni', class: 'stav' }),
        h('button', { class: 'btn male', onclick: () => zamkni() }, ikona('🔒'), 'Zamknout'))
    );

    let obsah;
    if (S.sekce === 'generator') obsah = sekceGenerator();
    else if (S.sekce === 'nastaveni') obsah = sekceNastaveni();
    else if (S.sekce === 'kos') obsah = sekceKos();
    else obsah = sekceTrezor(polozky);

    const spodni = h('nav', { class: 'spodni', 'aria-label': 'Navigace' },
      NAV.map((n) => h('button', { class: 'spodni-pol' + (S.sekce === n.id || (n.id === 'trezor' && S.sekce === 'kos') ? ' aktivni' : ''), onclick: () => jdi(n.id) }, ikona(n.ik), h('span', null, n.txt))));

    app.replaceChildren(h('div', { class: 'rozlozeni sekce-' + S.sekce + (S.vybrana ? ' s-detailem' : '') }, bocni, obsah, spodni));
    if (S.ulozeno) nastavStav('ok');
  }

  // ---------------- seznam položek
  function filtruj(polozky) {
    const f = S.filtr;
    const norm = (x) => String(x || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9@.]+/g, '');
    const q = norm(f.q);
    let out = polozky.filter((p) => {
      if (f.typ !== 'vse' && p.type !== f.typ) return false;
      if (f.fav && !p.fav) return false;
      if (f.stitek && !p.tags.includes(f.stitek)) return false;
      if (!q) return true;
      const hledat = [p.title, p.notes, p.tags.join(' '), TYPY[p.type].nazev];
      for (const d of TYPY[p.type].pole) if (!CHRANENE.has(d.kind)) hledat.push(p.f[d.k]);
      for (const c of p.custom) { hledat.push(c.name); if (!c.hidden) hledat.push(c.value); }
      return norm(hledat.join(' ')).includes(q);
    });
    if (S.razeni === 'zmena') out.sort((a, b) => b.modified - a.modified);
    else out.sort((a, b) => (b.fav - a.fav) || a.title.localeCompare(b.title, 'cs'));
    return out;
  }

  function sekceTrezor(polozky) {
    const vysledky = filtruj(polozky);
    const hledani = h('input', {
      type: 'search', class: 'inp hledat', id: 'hledat', placeholder: 'Hledat…', value: S.filtr.q, 'aria-label': 'Hledat',
      oninput: (e) => { S.filtr.q = e.target.value; prekresliSeznam(polozky); }
    });
    const cipy = h('div', { class: 'cipy', role: 'toolbar', 'aria-label': 'Filtr typu' },
      h('button', { class: 'cip' + (S.filtr.typ === 'vse' && !S.filtr.fav ? ' aktivni' : ''), onclick: () => { S.filtr.typ = 'vse'; S.filtr.fav = false; vykresli(); } }, 'Vše'),
      h('button', { class: 'cip' + (S.filtr.fav ? ' aktivni' : ''), onclick: () => { S.filtr.fav = !S.filtr.fav; vykresli(); } }, '★ Oblíbené'),
      PORADI.map((t) => h('button', { class: 'cip' + (S.filtr.typ === t ? ' aktivni' : ''), onclick: () => { S.filtr.typ = S.filtr.typ === t ? 'vse' : t; vykresli(); } }, TYPY[t].mnozne))
    );
    const stitky = S.trezor.stitky();
    const stitkyEl = stitky.length ? h('div', { class: 'cipy stitky', 'aria-label': 'Štítky' },
      stitky.map(([t, n]) => h('button', { class: 'cip stitek' + (S.filtr.stitek === t ? ' aktivni' : ''), onclick: () => { S.filtr.stitek = S.filtr.stitek === t ? null : t; vykresli(); } }, '#' + t, h('span', { class: 'pocet' }, n)))) : null;

    const razeni = h('select', { class: 'razeni', 'aria-label': 'Řazení', onchange: (e) => { S.razeni = e.target.value; prekresliSeznam(polozky); } },
      h('option', { value: 'nazev', selected: S.razeni === 'nazev' }, 'Podle názvu'),
      h('option', { value: 'zmena', selected: S.razeni === 'zmena' }, 'Poslední změna'));

    const seznam = h('ul', { class: 'seznam', id: 'seznam' });
    naplnSeznam(seznam, vysledky, polozky.length);

    const zaloha = upozorneniZaloha(polozky.length);

    const sloupec = h('section', { class: 'sloupec-seznam' },
      h('header', { class: 'hlavicka' },
        h('div', { class: 'hlavicka-radek' }, hledani,
          h('button', { class: 'btn primarni pc-jen', 'aria-label': 'Přidat položku', onclick: () => novaPolozka() }, '+ Nová'),
          syncTlacitko('mobil-jen ikonove'),
          h('button', { class: 'btn ikonove mobil-jen', 'aria-label': 'Zamknout', onclick: () => zamkni() }, ikona('🔒'))),
        cipy, stitkyEl,
        h('div', { class: 'radek-info' }, h('span', { id: 'pocet-vysledku' }, pocetText(vysledky.length)), razeni)),
      zaloha,
      seznam,
      h('button', { class: 'fab', 'aria-label': 'Přidat položku', onclick: () => novaPolozka() }, '+'));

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
      const typ = TYPY[p.type];
      const heslo = p.f.password;
      ul.append(h('li', { class: 'polozka' + (S.vybrana === p.id ? ' vybrana' : '') },
        h('button', { class: 'polozka-hlavni', onclick: () => { S.vybrana = p.id; vykresli(); } },
          h('span', { class: 'avatar t-' + typ.barva, 'aria-hidden': 'true' }, typ.ikona),
          h('span', { class: 'polozka-text' },
            h('span', { class: 'polozka-nazev' }, p.fav ? '★ ' : '', p.title || 'Bez názvu'),
            h('span', { class: 'polozka-pod' }, typ.podtitul(p) || typ.nazev))),
        heslo ? h('button', { class: 'btn ikonove kopir', title: 'Kopírovat heslo', 'aria-label': 'Kopírovat heslo ' + p.title, onclick: () => kopiruj(heslo, 'Heslo zkopírováno') }, ikona('⧉')) : null));
    }
  }

  function upozorneniZaloha(pocet) {
    if (!pocet) return null;
    const el = h('div', { class: 'banner', hidden: true });
    U.posledniZaloha().then((t) => {
      if (Date.now() - t > 30 * 864e5) {
        el.hidden = false;
        el.append(h('span', null, t ? `Poslední záloha na disk: ${datum(t)}.` : 'Trezor ještě nemá zálohu mimo prohlížeč.'),
          h('button', { class: 'btn male primarni', onclick: exportuj }, 'Zálohovat'));
      }
    });
    return el;
  }

  function prazdnyDetail(pocet) {
    return h('div', { class: 'detail-prazdny' },
      h('img', { src: 'icons/icon.svg', alt: '', width: 72, height: 72 }),
      h('p', null, pocet ? 'Vyber položku ze seznamu.' : 'Začni přidáním první položky.'),
      h('button', { class: 'btn primarni', onclick: () => novaPolozka() }, '+ Nová položka'));
  }

  // ---------------- detail položky
  function radekPole(label, hodnota, o) {
    o = o || {};
    if (!hodnota) return null;
    const skryte = !!o.skryte;
    const val = h(o.vice ? 'pre' : 'span', { class: 'pole-hodnota' + (skryte ? ' skryte' : '') + (o.mono ? ' mono' : '') }, skryte ? '••••••••••' : hodnota);
    let odkryto = false;
    const oko = skryte ? h('button', {
      class: 'btn ikonove', 'aria-label': 'Zobrazit', title: 'Zobrazit / skrýt',
      onclick: () => { odkryto = !odkryto; val.textContent = odkryto ? hodnota : '••••••••••'; val.classList.toggle('skryte', !odkryto); }
    }, ikona('👁')) : null;
    const odkaz = o.url ? h('a', { class: 'btn ikonove', href: /^[a-z]+:\/\//i.test(hodnota) ? hodnota : 'https://' + hodnota, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Otevřít', title: 'Otevřít' }, ikona('↗')) : null;
    return h('div', { class: 'pole' },
      h('div', { class: 'pole-label' }, label),
      h('div', { class: 'pole-radek' }, val,
        h('div', { class: 'pole-akce' }, oko, odkaz,
          h('button', { class: 'btn ikonove', 'aria-label': 'Kopírovat ' + label, title: 'Kopírovat', onclick: () => kopiruj(hodnota, label + ' zkopírováno') }, ikona('⧉')))));
  }

  function detailPolozky(id) {
    const p = S.trezor.polozka(id);
    if (!p) { S.vybrana = null; return prazdnyDetail(1); }
    const typ = TYPY[p.type];
    const pole = typ.pole.map((d) => radekPole(d.label, p.f[d.k], {
      skryte: CHRANENE.has(d.kind), url: d.kind === 'url', vice: d.kind === 'secretarea', mono: d.kind === 'password' || d.kind === 'secret'
    }));
    return h('article', { class: 'detail' },
      h('header', { class: 'detail-hlavicka' },
        h('button', { class: 'btn ikonove zpet', 'aria-label': 'Zpět na seznam', onclick: () => { S.vybrana = null; vykresli(); } }, ikona('←')),
        h('span', { class: 'avatar velky t-' + typ.barva, 'aria-hidden': 'true' }, typ.ikona),
        h('div', { class: 'detail-nazev' }, h('h2', null, p.title), h('span', { class: 'odznak t-' + typ.barva }, typ.nazev)),
        h('button', {
          class: 'btn ikonove hvezda' + (p.fav ? ' zapnuto' : ''), 'aria-label': p.fav ? 'Odebrat z oblíbených' : 'Přidat do oblíbených', title: 'Oblíbené',
          onclick: async () => { p.fav = !p.fav; S.trezor.ulozPolozku(p); vykresli(); await uloz(); }
        }, p.fav ? '★' : '☆')),
      h('div', { class: 'detail-pole' },
        pole,
        p.custom.map((c) => radekPole(c.name, c.value, { skryte: c.hidden, mono: c.hidden })),
        radekPole('Poznámka', p.notes, { vice: true }),
        p.tags.length ? h('div', { class: 'pole' }, h('div', { class: 'pole-label' }, 'Štítky'),
          h('div', { class: 'cipy' }, p.tags.map((t) => h('button', { class: 'cip stitek', onclick: () => { S.filtr.stitek = t; S.vybrana = null; vykresli(); } }, '#' + t)))) : null),
      h('footer', { class: 'detail-pata' },
        h('div', { class: 'drobne' }, `Vytvořeno ${datum(p.created)} · Změněno ${datum(p.modified, true)}` + (p.historyCount ? ` · starší verze: ${p.historyCount}` : '')),
        h('div', { class: 'akce' },
          h('button', {
            class: 'btn nebezpeci', onclick: async () => {
              if (!(await potvrd('Smazat položku?', `„${p.title}“ přesunu do koše. Odtud ji jde obnovit.`, 'Přesunout do koše', true))) return;
              S.trezor.smaz(p.id); S.vybrana = null; vykresli(); await uloz(); toast('Přesunuto do koše');
            }
          }, 'Smazat'),
          h('button', { class: 'btn primarni', onclick: () => editor(p) }, 'Upravit'))));
  }

  // ---------------- editor položky
  function novaPolozka(typ) {
    if (typ) {
      const f = {};
      for (const d of TYPY[typ].pole) f[d.k] = d.def || '';
      return editor({ id: null, type: typ, title: '', f, notes: '', tags: S.filtr.stitek ? [S.filtr.stitek] : [], fav: false, custom: [] });
    }
    const d = dialog(h('div', { class: 'dlg-telo' },
      h('h2', null, 'Nová položka'),
      h('div', { class: 'typy-mrizka' },
        PORADI.map((t) => h('button', { class: 'typ-volba', onclick: () => { d.close(); novaPolozka(t); } },
          h('span', { class: 'avatar velky t-' + TYPY[t].barva }, TYPY[t].ikona), TYPY[t].nazev))),
      h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Zrušit'))));
    if (S.filtr.typ !== 'vse') { d.close(); novaPolozka(S.filtr.typ); }
  }

  function polePrvek(d, hodnota) {
    const id = 'f-' + d.k;
    let inp;
    if (d.kind === 'select') {
      inp = h('select', { class: 'inp', id, name: d.k },
        d.opts.map((o) => h('option', { value: o, selected: o === hodnota }, o)));
      if (hodnota && !d.opts.includes(hodnota)) inp.append(h('option', { value: hodnota, selected: true }, hodnota));
    } else if (d.kind === 'secretarea') {
      inp = h('textarea', { class: 'inp mono', id, name: d.k, rows: 4, spellcheck: 'false' }, hodnota || '');
    } else {
      inp = h('input', {
        class: 'inp' + (d.kind === 'password' || d.kind === 'secret' ? ' mono' : ''), id, name: d.k, value: hodnota || '',
        type: d.kind === 'password' || d.kind === 'secret' ? 'password' : d.kind === 'url' ? 'url' : 'text',
        autocomplete: d.kind === 'password' ? 'new-password' : d.autocomplete || 'off',
        inputmode: d.inputmode, placeholder: d.placeholder, spellcheck: 'false', required: d.req
      });
    }
    const prvky = [inp];
    if (d.kind === 'password' || d.kind === 'secret') {
      prvky.push(h('button', { type: 'button', class: 'btn ikonove', 'aria-label': 'Zobrazit', onclick: () => { inp.type = inp.type === 'password' ? 'text' : 'password'; } }, ikona('👁')));
    }
    if (d.kind === 'password') {
      prvky.push(h('button', {
        type: 'button', class: 'btn ikonove', 'aria-label': 'Vygenerovat heslo', title: 'Vygenerovat heslo',
        onclick: async () => { const v = await vyberHeslo(); if (v) { inp.value = v; inp.type = 'text'; inp.dispatchEvent(new Event('input')); } }
      }, ikona('🎲')));
    }
    return h('div', { class: 'f-pole' },
      h('label', { for: id }, d.label, d.req ? h('span', { class: 'povinne' }, ' *') : null),
      h('div', { class: 'f-radek' }, prvky),
      d.kind === 'password' ? silomer(inp) : null);
  }

  function editor(puvodni) {
    const p = JSON.parse(JSON.stringify(puvodni));
    const typ = TYPY[p.type];
    const titul = h('input', { class: 'inp', id: 'f-title', value: p.title, required: p.type !== 'wifi', autocomplete: 'off' });
    const polePrvky = typ.pole.map((d) => polePrvek(d, p.f[d.k]));
    const stitky = h('input', { class: 'inp', id: 'f-tags', value: p.tags.join(', '), placeholder: 'např. práce, rodina', autocomplete: 'off', list: 'stitky-list' });
    const stitkyList = h('datalist', { id: 'stitky-list' }, S.trezor.stitky().map(([t]) => h('option', { value: t })));
    const pozn = h('textarea', { class: 'inp', id: 'f-notes', rows: p.type === 'note' ? 10 : 3 }, p.notes);
    const fav = h('input', { type: 'checkbox', id: 'f-fav', checked: p.fav });
    const vlastni = h('div', { class: 'vlastni' });
    const pridejVlastni = (c) => {
      const n = h('input', { class: 'inp', value: c.name, placeholder: 'Název pole', 'aria-label': 'Název pole' });
      const v = h('input', { class: 'inp' + (c.hidden ? ' mono' : ''), value: c.value, placeholder: 'Hodnota', 'aria-label': 'Hodnota', type: c.hidden ? 'password' : 'text', autocomplete: 'off' });
      const sk = h('input', { type: 'checkbox', checked: c.hidden, onchange: () => { v.type = sk.checked ? 'password' : 'text'; } });
      const radek = h('div', { class: 'vlastni-radek' }, n, v,
        h('label', { class: 'check male', title: 'Skryté (šifrované) pole' }, sk, 'skryté'),
        h('button', { type: 'button', class: 'btn ikonove', 'aria-label': 'Odebrat pole', onclick: () => radek.remove() }, '✕'));
      radek._data = () => ({ name: n.value.trim(), value: v.value, hidden: sk.checked });
      vlastni.append(radek);
    };
    p.custom.forEach(pridejVlastni);
    if (p.type === 'custom' && !p.custom.length) { pridejVlastni({ name: '', value: '', hidden: false }); pridejVlastni({ name: '', value: '', hidden: true }); }
    const chyba = h('p', { class: 'chyba-txt' });

    const form = h('form', {
      class: 'dlg-telo editor', novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        p.title = titul.value.trim();
        for (const d of typ.pole) p.f[d.k] = form.elements[d.k].value;
        p.tags = stitky.value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
        p.notes = pozn.value;
        p.fav = fav.checked;
        p.custom = Array.from(vlastni.children, (r) => r._data()).filter((c) => c.name);
        const chybi = [];
        if (!p.title && p.type !== 'wifi') chybi.push(typ.titulek);
        for (const d of typ.pole) if (d.req && !String(p.f[d.k] || '').trim()) chybi.push(d.label);
        if (chybi.length) { chyba.textContent = 'Vyplň: ' + chybi.join(', '); return; }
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
    h('h2', null, (p.id ? 'Upravit: ' : 'Nová položka: ') + typ.nazev),
    h('div', { class: 'f-pole' }, h('label', { for: 'f-title' }, typ.titulek, p.type !== 'wifi' ? h('span', { class: 'povinne' }, ' *') : null), titul),
    polePrvky,
    h('div', { class: 'f-pole' }, h('label', { for: 'f-notes' }, p.type === 'note' ? 'Text poznámky' : 'Poznámka'), pozn),
    h('div', { class: 'f-pole' }, h('label', { for: 'f-tags' }, 'Štítky (oddělené čárkou)'), stitky, stitkyList),
    h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, 'Vlastní pole'), vlastni,
      h('button', { type: 'button', class: 'btn male', onclick: () => pridejVlastni({ name: '', value: '', hidden: false }) }, '+ Přidat pole')),
    h('label', { class: 'check' }, fav, ' Oblíbená položka'),
    chyba,
    h('div', { class: 'akce' },
      h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Zrušit'),
      h('button', { type: 'submit', class: 'btn primarni' }, 'Uložit')));
    const dlg = dialog(form, { cls: 'siroky' });
    (p.type === 'wifi' ? form.elements.ssid : titul).focus();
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
          [['velke', 'Velká písmena A–Z'], ['male', 'Malá písmena a–z'], ['cisla', 'Číslice 0–9'], ['symboly', 'Symboly !#$…'], ['bezZamenitelnych', 'Bez zaměnitelných znaků (0/O, 1/l)']].map(([k, t]) =>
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
        h('button', { type: 'button', class: 'btn', onclick: generuj }, ikona('↻'), 'Znovu'),
        h('button', { type: 'button', class: 'btn', onclick: () => kopiruj(aktualni, 'Heslo zkopírováno') }, ikona('⧉'), 'Kopírovat'),
        onPouzij ? h('button', { type: 'button', class: 'btn primarni', onclick: () => onPouzij(aktualni) }, 'Použít') : null),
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
          h('span', { class: 'avatar t-' + TYPY[p.type].barva }, TYPY[p.type].ikona),
          h('span', { class: 'polozka-text' }, h('span', { class: 'polozka-nazev' }, p.title), h('span', { class: 'polozka-pod' }, 'Smazáno ' + datum(p.modified, true)))),
        h('button', { class: 'btn male', onclick: async () => { S.trezor.obnov(p.id); vykresli(); await uloz(); toast('Obnoveno'); } }, 'Obnovit'),
        h('button', { class: 'btn male nebezpeci', onclick: async () => {
          if (!(await potvrd('Smazat natrvalo?', `„${p.title}“ se smaže natrvalo.`, 'Smazat natrvalo', true))) return;
          S.trezor.smazTrvale(p.id); vykresli(); await uloz();
        } }, 'Smazat')))) : h('p', { class: 'prazdno' }, 'Koš je prázdný.'),
      v.length ? h('div', { class: 'akce' }, h('button', { class: 'btn nebezpeci', onclick: async () => {
        if (!(await potvrd('Vysypat koš?', `Natrvalo smažu ${pocetText(v.length)}.`, 'Vysypat', true))) return;
        S.trezor.vysypKos(); vykresli(); await uloz();
      } }, 'Vysypat koš')) : null));
  }

  // ---------------- nastavení a zálohy
  function stahni(bytes, jmeno) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    const a = h('a', { href: url, download: jmeno });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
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
          try { S.trezor = await Trezor.otevri(z.bytes, heslo); } catch (e) { toast('Špatné heslo', 'chyba'); return; }
          d.close(); S.vybrana = null; await uloz(); vykresli(); toast('Verze obnovena');
        } }, 'Obnovit') : null))),
      h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, 'Zavřít'))), { cls: 'siroky' });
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
        try { await Trezor.otevri(await S.trezor.uloz(), a.value); } catch (err) { chyba.textContent = 'Současné heslo nesouhlasí.'; return; }
        if (b.value.length < 10) { chyba.textContent = 'Nové heslo musí mít alespoň 10 znaků.'; return; }
        if (b.value !== c.value) { chyba.textContent = 'Nová hesla se neshodují.'; return; }
        if (backend()) await synchronizuj().catch(() => {});
        await S.trezor.zmenHeslo(b.value);
        await uloz();
        d.close();
        toast('Hlavní heslo změněno. Ulož si novou zálohu.');
      }
    },
    h('h2', null, 'Změnit hlavní heslo'),
    h('label', { for: 'zh-stare' }, 'Současné heslo'), a,
    h('label', { for: 'zh-nove' }, 'Nové heslo'), b, silomer(b),
    h('label', { for: 'zh-nove2' }, 'Nové heslo znovu'), c,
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
        h('li', null, 'Aplikace PassSAFE v Chromu (PC a Android).'),
        h('li', null, 'Záloha: soubor PassSAFE-RRRR-MM-DD.kdbx na disku / flashce.'),
        h('li', null, 'Později také Google Disk, složka PassSAFE.')),
      h('h2', null, 'Když aplikace nefunguje'),
      h('p', null, 'Soubor .kdbx otevři v KeePassXC (keepassxc.org) na PC nebo KeePassDX na Androidu stejným hlavním heslem.'),
      h('h2', null, 'Poznámky'),
      h('div', { class: 'tisk-radek' }), h('div', { class: 'tisk-radek' }));
    document.body.append(list);
    document.body.classList.add('tisk');
    const konec = () => { document.body.classList.remove('tisk'); list.remove(); window.removeEventListener('afterprint', konec); };
    window.addEventListener('afterprint', konec);
    window.print();
  }


  function vychoziUrlNas() { return location.origin + '/dav/PassSAFE/PassSAFE.kdbx'; }

  function formularNas(udaje, sHlavnim) {
    const url = h('input', { class: 'inp', id: 'nas-url', type: 'url', value: (udaje && udaje.url) || vychoziUrlNas(), spellcheck: 'false' });
    const uz = h('input', { class: 'inp', id: 'nas-uz', value: (udaje && udaje.uzivatel) || '', autocomplete: 'username', spellcheck: 'false' });
    const he = h('input', { class: 'inp', id: 'nas-he', type: 'password', value: (udaje && udaje.heslo) || '', autocomplete: 'off' });
    const hl = sHlavnim ? h('input', { class: 'inp', id: 'nas-hlavni', type: 'password', autocomplete: 'current-password' }) : null;
    return {
      prvky: [
        h('label', { for: 'nas-url' }, 'Adresa souboru na NAS (WebDAV)'), url,
        h('label', { for: 'nas-uz' }, 'Uživatel NAS'), uz,
        h('label', { for: 'nas-he' }, 'Heslo uživatele NAS'), he,
        sHlavnim ? h('label', { for: 'nas-hlavni' }, 'Hlavní heslo trezoru') : null, hl],
      hodnoty: () => ({ url: url.value.trim(), uzivatel: uz.value.trim(), heslo: he.value, hlavni: hl ? hl.value : null })
    };
  }

  function chybaNas(e) {
    return { NEDOSTUPNE: 'NAS není dostupný. Je zapnutý Tailscale?', PRIHLASENI: 'NAS odmítl jméno nebo heslo.', SPATNE_HESLO: 'Špatné hlavní heslo.', NENI_KDBX: 'Soubor na NAS není trezor KeePass.' }[e.message] || e.message;
  }

  function otevriZNas() {
    const f = formularNas(null, true);
    const chyba = h('p', { class: 'chyba-txt' });
    const btn = h('button', { type: 'submit', class: 'btn primarni' }, 'Otevřít');
    const d = dialog(h('form', {
      class: 'dlg-telo', onsubmit: async (e) => {
        e.preventDefault();
        const v = f.hodnoty();
        chyba.textContent = ''; btn.disabled = true; btn.textContent = 'Stahuji…';
        try {
          const b = window.PS_WebDav.vytvor(v);
          const z = await b.stahni();
          if (!z) throw new Error('Na této adrese zatím žádný trezor není. Vytvoř nový trezor a v Nastavení zapni synchronizaci.');
          const t = await Trezor.otevri(z.bytes, v.hlavni);
          const puv = t.syncUdaje();
          const nove = { url: v.url, uzivatel: v.uzivatel, heslo: v.heslo };
          const zmena = JSON.stringify(puv) !== JSON.stringify(nove);
          if (zmena) t.nastavSyncUdaje(nove);
          S.trezor = t;
          await uloz(true);
          await U.ulozSyncStav({ verze: z.verze, spinavy: zmena, cas: Date.now() });
          d.close();
          toast('Trezor stažen z NAS');
          spustTrezor();
        } catch (err) {
          chyba.textContent = chybaNas(err);
          btn.disabled = false; btn.textContent = 'Otevřít';
        }
      }
    }, h('h2', null, 'Otevřít trezor z NAS'),
    h('p', { class: 'drobne' }, 'Stáhne zašifrovaný trezor z NAS a zapne synchronizaci v tomto zařízení.'),
    f.prvky, chyba,
    h('div', { class: 'akce' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Zrušit'), btn)), { cls: 'siroky' });
  }

  function kartaSync() {
    const u = S.trezor.syncUdaje();
    const f = formularNas(u, false);
    const stavEl = h('div', { class: 'drobne' }, u ? (S.syncStav ? S.syncStav.text : 'Zapnuto') : 'Vypnuto – trezor je jen v tomto zařízení.');
    U.syncStav().then((st) => { if (u && st.cas) stavEl.textContent = (S.syncStav ? S.syncStav.text + ' · ' : '') + 'poslední synchronizace ' + datum(st.cas, true) + (st.spinavy ? ' · změny čekají na odeslání' : ''); });
    const chyba = h('p', { class: 'chyba-txt' });
    const form = h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const v = f.hodnoty();
        chyba.textContent = '';
        if (!/^(https:\/\/|http:\/\/localhost[:/])/.test(v.url)) { chyba.textContent = 'Adresa musí začínat https://'; return; }
        try { await window.PS_WebDav.vytvor(v).stav(); } catch (err) { chyba.textContent = chybaNas(err); return; }
        S.trezor.nastavSyncUdaje({ url: v.url, uzivatel: v.uzivatel, heslo: v.heslo });
        if (!u) await U.ulozSyncStav({ spinavy: true });
        await uloz();
        await synchronizuj({ rucne: true });
        vykresli();
      }
    }, f.prvky, chyba,
    h('div', { class: 'akce vlevo' },
      h('button', { type: 'submit', class: 'btn primarni' }, u ? 'Uložit a synchronizovat' : 'Zapnout synchronizaci'),
      u ? h('button', { type: 'button', class: 'btn', onclick: () => synchronizuj({ rucne: true }).then(vykresli) }, 'Synchronizovat teď') : null,
      u ? h('button', { type: 'button', class: 'btn nebezpeci', onclick: async () => {
        if (!(await potvrd('Vypnout synchronizaci?', 'Trezor zůstane v tomto zařízení i na NAS, jen se přestanou synchronizovat.', 'Vypnout'))) return;
        S.trezor.nastavSyncUdaje(null); await U.ulozSyncStav({}); await uloz(true); S.syncStav = null; vykresli();
      } }, 'Vypnout') : null));
    return h('section', { class: 'karta' }, h('h2', null, 'Synchronizace přes NAS'),
      h('p', { class: 'drobne' }, 'Zašifrovaný trezor se ukládá na NAS (WebDAV) a odtud ho Cloud Sync zrcadlí na Google Disk. Údaje k NAS jsou uložené šifrovaně uvnitř trezoru.'),
      stavEl, form);
  }

  function sekceNastaveni() {
    const n = S.nastaveni;
    const zmen = async (k, v) => { n[k] = v; await U.ulozNastaveni(n); if (k === 'motiv') pouzijMotiv(); if (k === 'zamekMin') restartZamku(); };
    const volba = (k, moznosti, label) => h('label', { class: 'nast-radek' }, h('span', null, label),
      h('select', { class: 'inp male', onchange: (e) => zmen(k, isNaN(+e.target.value) ? e.target.value : +e.target.value) },
        moznosti.map(([v, t]) => h('option', { value: v, selected: n[k] === v }, t))));

    const souborStav = h('div', { class: 'drobne' }, 'Zjišťuji…');
    const souborAkce = h('div', { class: 'akce vlevo' });
    const kresliSoubor = async () => {
      souborAkce.replaceChildren();
      if (!U.umiSoubor()) { souborStav.textContent = 'Tento prohlížeč neumí zapisovat do souboru (na Androidu použij Export).'; return; }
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

    return h('div', { class: 'obsah jeden-sloupec' },
      h('section', { class: 'karta' }, h('h1', null, 'Nastavení'),
        h('h2', null, 'Vzhled a zabezpečení'),
        volba('motiv', [['auto', 'Podle systému'], ['light', 'Světlý'], ['dark', 'Tmavý']], 'Barevný režim'),
        volba('zamekMin', [[1, '1 minuta'], [5, '5 minut'], [15, '15 minut'], [30, '30 minut'], [0, 'Nikdy']], 'Zamknout po nečinnosti'),
        h('label', { class: 'nast-radek' }, h('span', null, 'Zamknout při skrytí aplikace'),
          h('input', { type: 'checkbox', checked: n.zamekPriSkryti, onchange: (e) => zmen('zamekPriSkryti', e.target.checked) })),
        volba('schrankaS', [[15, '15 s'], [30, '30 s'], [60, '60 s'], [0, 'Nemazat']], 'Smazat schránku po'),
        h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: zmenaHesla }, 'Změnit hlavní heslo'))),

      kartaSync(),

      h('section', { class: 'karta' }, h('h2', null, 'Zálohy'),
        h('p', { class: 'drobne' }, 'Všechny zálohy jsou zašifrované hlavním heslem a otevřou se i v KeePassu.'),
        h('h3', null, 'Soubor na PC (automaticky)'), souborStav, souborAkce,
        h('h3', null, 'Ruční záloha a obnova'),
        h('div', { class: 'akce vlevo' },
          h('button', { class: 'btn primarni', onclick: exportuj }, 'Stáhnout zálohu .kdbx'),
          h('button', { class: 'btn', onclick: historieVerzi }, 'Historie verzí'),
          h('button', { class: 'btn', onclick: () => importInp.click() }, 'Otevřít soubor .kdbx…'), importInp),
        h('h3', null, 'Záchranný list'),
        h('p', { class: 'drobne' }, 'Vytiskni list, rukou na něj napiš hlavní heslo a ulož ho doma.'),
        h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: zachrannyList }, 'Vytisknout záchranný list'))),

      h('section', { class: 'karta' }, h('h2', null, 'Tento trezor'),
        h('p', { class: 'drobne' }, `Formát KDBX ${S.trezor.db.header.versionMajor}.${S.trezor.db.header.versionMinor} · ${pocetText(S.trezor.polozky(false).length)} · PassSAFE ${VERZE}`),
        h('div', { class: 'akce vlevo' },
          h('button', { class: 'btn nebezpeci', onclick: async () => {
            const heslo = await zeptejHeslo('Smazat trezor z tohoto zařízení', 'Smaže trezor, historii i propojení souboru z tohoto prohlížeče. Zálohy na disku zůstanou. Pro potvrzení zadej hlavní heslo.');
            if (heslo == null) return;
            try { await Trezor.otevri(await S.trezor.uloz(), heslo); } catch (e) { toast('Špatné heslo', 'chyba'); return; }
            await U.smazVse(); S.trezor = null; obrazovkaUvod(); toast('Trezor smazán z tohoto zařízení');
          } }, 'Smazat trezor z tohoto zařízení'))));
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
    pouzijMotiv();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    await obrazovkaZamceno();
  }
  start().catch((e) => {
    console.error(e);
    app.replaceChildren(h('main', { class: 'uvod' }, h('div', { class: 'uvod-karta' }, h('h1', null, 'PassSAFE'), h('p', { class: 'chyba-txt' }, 'Aplikaci se nepodařilo spustit: ' + e.message))));
  });

  window.PS_App = { S, zamkni };
})();
