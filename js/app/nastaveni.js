/* PassSAFE – Koš, zálohy a všechny části nastavení.
   Soubory js/app/*.js sdílejí jeden prostor jmen (běžné skripty, načítané v pořadí z index.html). */
'use strict';

// ---------------- koš
function sekceKos() {
  const v = S.trezor.polozky(true).sort((a, b) => b.modified - a.modified);
  return h('div', { class: 'obsah jeden-sloupec' }, h('section', { class: 'karta' },
    h('h1', null, L('Koš')),
    h('p', { class: 'drobne' }, L('Smazané položky. Obnovíš je, nebo je smažeš natrvalo.')),
    v.length ? h('ul', { class: 'seznam' }, v.map((p) => h('li', { class: 'polozka' },
      h('div', { class: 'polozka-hlavni' },
        h('span', { class: 'avatar' }, ik(Kat.def(p.type).ikona)),
        h('span', { class: 'polozka-text' }, h('span', { class: 'polozka-nazev' }, p.title), h('span', { class: 'polozka-pod' }, L('Smazáno ') + datum(p.modified, true)))),
      h('button', { class: 'btn male', onclick: async () => { S.trezor.obnov(p.id); vykresli(); await uloz(); toast(L('Obnoveno')); } }, L('Obnovit')),
      h('button', { class: 'btn male nebezpeci', onclick: async () => {
        if (!(await potvrd(L('Smazat natrvalo?'), L('„{0}“ se smaže natrvalo.', p.title), L('Smazat natrvalo'), true))) return;
        S.trezor.smazTrvale(p.id); vykresli(); await uloz();
      } }, L('Smazat'))))) : h('p', { class: 'prazdno' }, L('Koš je prázdný.')),
    v.length ? h('div', { class: 'akce' }, h('button', { class: 'btn nebezpeci', onclick: async () => {
      if (!(await potvrd(L('Vysypat koš?'), L('Natrvalo smažu {0}.', pocetText(v.length)), L('Vysypat'), true))) return;
      S.trezor.vysypKos(); vykresli(); await uloz();
    } }, ik('trash', 18), L('Vysypat koš'))) : null));
}

// ---------------- zálohy
// Vrátí true, když se soubor opravdu uložil (nebo ho prohlížeč začal stahovat).
async function stahni(bytes, jmeno) {
  if (window.PS_Nativ) {
    // mobilní aplikace: stahování jako v prohlížeči nefunguje, soubor uloží systémové okno „Uložit jako“
    try {
      const data = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => rej(r.error);
        r.readAsDataURL(new Blob([bytes]));
      });
      await venku(() => window.PS_Nativ.ulozSoubor({ jmeno, data }));
      return true;
    } catch (e) {
      if (e.code === 'ZRUSENO') toast(L('Uložení zrušeno')); else toast(L('Soubor se nepodařilo uložit: ') + (e.message || e.code), 'chyba');
      return false;
    }
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const a = h('a', { href: url, download: jmeno });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

async function exportCSV() {
  if (!(await potvrd(L('Export do CSV'), L('Soubor CSV bude NEŠIFROVANÝ: kdokoli, kdo ho otevře, uvidí všechna hesla. Po použití ho smaž, i z koše a ze složky Stažené soubory. Na zálohu použij raději soubor .kdbx.'), L('Pokračovat'), true))) return;
  const heslo = await zeptejHeslo(L('Potvrď hlavním heslem'), L('Export je citlivá akce, proto zadej hlavní heslo.'));
  if (heslo == null) return;
  if (!(await overHeslo(heslo))) { toast(L('Špatné hlavní heslo'), 'chyba'); return; }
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
  if (!(await stahni(new TextEncoder().encode(csv), `PassSAFE-export-${d.getFullYear()}-${dva(d.getMonth() + 1)}-${dva(d.getDate())}-NESIFROVANE.csv`))) return;
  toast(L('Export stažen. Po použití soubor smaž.'));
}

async function exportuj() {
  await S.ukladani;
  const bytes = await S.trezor.uloz();
  const d = new Date();
  const jmeno = `PassSAFE-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.kdbx`;
  if (!(await stahni(bytes, jmeno))) return;
  await U.oznacZalohu();
  toast(L('Záloha stažena: ') + jmeno);
}

async function historieVerzi() {
  const h0 = await U.historie();
  const d = dialog(h('div', { class: 'dlg-telo' },
    h('h2', null, L('Historie verzí')),
    h('p', { class: 'drobne' }, L('Posledních 20 uložených verzí celého trezoru v tomto zařízení.')),
    h('ul', { class: 'seznam-verzi' }, h0.map((z, i) => h('li', null,
      h('span', null, datum(z.cas, true), i === 0 ? L(' (aktuální)') : ''),
      h('span', { class: 'drobne' }, Math.round(z.bytes.byteLength / 1024 * 10) / 10 + ' kB'),
      h('button', { class: 'btn male', onclick: () => stahni(z.bytes, `PassSAFE-verze-${new Date(z.cas).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.kdbx`) }, L('Stáhnout')),
      i > 0 ? h('button', { class: 'btn male', onclick: async () => {
        if (!(await potvrd(L('Obnovit tuto verzi?'), L('Obsah vrátím do stavu z {0}. Později přidané položky přesunu do koše, hlavní heslo zůstane současné.', datum(z.cas, true)), L('Obnovit')))) return;
        const heslo = await zeptejHeslo(L('Heslo této verze'), L('Zadej hlavní heslo, které platilo v té době.'));
        if (heslo == null) return;
        let t;
        try { t = await Trezor.otevri(z.bytes, heslo); } catch (e) { toast(L('Špatné heslo'), 'chyba'); return; }
        if (S.trezor.stejnyTrezor(t)) S.trezor.obnovZe(t);
        else {
          // verze jiného trezoru (před nahrazením): vymění se celý; když se liší heslo, otisk se vypne
          S.trezor = t;
          S.trezor.nactiKategorie();
          if (Bio) Bio.vypni().catch(() => {});
          if (syncZapnuto()) await ulozSync({ verze: '__obnoveno__', spinavy: true });
        }
        d.close(); S.vybrana = null; await uloz(); vykresli(); toast(L('Verze obnovena'));
      } }, L('Obnovit')) : null))),
    h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, L('Zavřít')))), { cls: 'siroky' });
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
      if (!(await overHeslo(a.value))) { chyba.textContent = L('Současné heslo nesouhlasí.'); return; }
      if (b.value.length < 10) { chyba.textContent = L('Nové heslo musí mít alespoň 10 znaků.'); return; }
      if (b.value !== c.value) { chyba.textContent = L('Nová hesla se neshodují.'); return; }
      if (!(await potvrdSlabeHlavni(b.value))) return;
      if (syncZapnuto()) await synchronizuj().catch(() => {});
      await uloz(true); // převezme i změny z jiného okna, dokud platí staré heslo
      if (S.trezor.jineOkno) { chyba.textContent = textJineOkno(); return; }
      await S.trezor.zmenHeslo(b.value);
      await uloz();
      ulozRelaci(b.value);
      const bylBio = Bio && await Bio.zapnuto().catch(() => false);
      if (bylBio) await Bio.vypni();
      d.close();
      toast(L('Hlavní heslo změněno.') + (bylBio ? L(' Otisk prstu zapni znovu v Nastavení.') : ''));
      vykresli();
      await uklidPoZmeneHesla();
    }
  },
  h('h2', null, L('Změnit hlavní heslo')),
  h('label', { for: 'zh-stare' }, L('Současné heslo')), a,
  h('label', { for: 'zh-nove' }, L('Nové heslo')), b, silomer(b),
  h('label', { for: 'zh-nove2' }, L('Nové heslo znovu')), c,
  h('p', { class: 'drobne' }, L('Ostatní zařízení si nové heslo vyžádají při příští synchronizaci.')),
  chyba,
  h('div', { class: 'akce' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, L('Zrušit')), h('button', { type: 'submit', class: 'btn primarni' }, L('Změnit')))));
  a.focus();
}

// Starší kopie trezoru (v zařízení i na Disku) jdou dál otevřít starým hlavním heslem.
async function uklidPoZmeneHesla() {
  const v = await volba(L('Smazat starší kopie se starým heslem?'), syncZapnuto()
    ? L('Starší verze v tomto zařízení a zálohy na Google Disku jde dál otevřít starým heslem. Když ho mohl někdo zjistit, smaž je. Smažou se natrvalo, hned se vytvoří nová záloha.')
    : L('Starší verze v tomto zařízení jde dál otevřít starým heslem. Když ho mohl někdo zjistit, smaž je. Smažou se natrvalo.'), [
    ['smazat', L('Smazat starší kopie'), 'nebezpeci'], [null, L('Nechat')]]);
  if (v !== 'smazat' || !S.trezor) return;
  await S.ukladani;
  await U.smazStarsiVerze();
  if (!syncZapnuto()) { toast(L('Starší kopie smazané')); return; }
  try {
    await synchronizuj();
    // dokud nové heslo není na Disku, zálohy se nemažou
    if (S.sync.spinavy || !S.sync.fileId) throw new Error(L('nové heslo ještě není na Disku'));
    const chyby = await Disk.smazStareKopie(await S.trezor.uloz(), S.sync.fileId);
    await ulozSync({ zalohaDisk: Date.now() });
    toast(chyby ? L('Některé kopie na Disku se nepodařilo smazat ({0})', chyby) : L('Starší kopie smazané, i na Google Disku'), chyby ? 'chyba' : undefined);
  } catch (e) { toast(L('V zařízení smazáno, na Disku ne: ') + textChybyGoogle(e), 'chyba'); }
}

function zachrannyList() {
  const dnes = datum(Date.now());
  const list = h('div', { class: 'tisk-list' },
    h('h1', null, L('PassSAFE – záchranný list')),
    h('p', null, L('Vytištěno {0}. Ulož na bezpečné místo doma (ne k počítači).', dnes)),
    h('h2', null, L('Hlavní heslo (napiš rukou)')),
    h('div', { class: 'tisk-radek' }), h('div', { class: 'tisk-radek' }),
    h('h2', null, L('Kde je trezor')),
    h('ul', null,
      h('li', null, L('Aplikace PassSAFE v mobilu a na PC (webová stránka z NAS).')),
      h('li', null, L('Google Disk') + (S.sync.ucet ? L(' účtu ') + S.sync.ucet : '') + L(', složka PassSAFE, soubor PassSAFE.kdbx.')),
      h('li', null, L('Ruční zálohy: soubory PassSAFE-RRRR-MM-DD.kdbx na disku / flashce.'))),
    h('h2', null, L('Když aplikace nefunguje')),
    h('p', null, L('Soubor .kdbx stáhni z Google Disku a otevři ho v KeePassXC (keepassxc.org) na PC nebo KeePassDX na Androidu stejným hlavním heslem.')),
    h('h2', null, L('Poznámky')),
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
  const cidInp = h('input', { class: 'inp mono', id: 'cid-nast', value: S.nastaveni.googleClientId || '', placeholder: L('….apps.googleusercontent.com'), spellcheck: 'false', autocomplete: 'off' });
  const cidCast = S.cidZeSouboru || window.PS_Nativ ? null : h('details', { class: 'rozbal', open: !maClientId() },
    h('summary', null, L('Pokročilé: ID klienta Google') + (maClientId() ? L(' (nastaveno)') : L(' – chybí'))),
    h('p', { class: 'drobne' }, L('V Google Cloud (projekt PassSAFE) vytvoř ID klienta OAuth typu Webová aplikace. Povolený původ JavaScriptu: '),
      h('code', null, location.origin), L(', URI přesměrování: '), h('code', null, Disk.redirectUri()), '.'),
    h('div', { class: 'f-radek' }, cidInp, h('button', { class: 'btn', onclick: async () => {
      const v = cidInp.value.trim();
      if (v && !/\.apps\.googleusercontent\.com$/.test(v)) { toast(L('ID klienta končí na .apps.googleusercontent.com'), 'chyba'); return; }
      S.nastaveni.googleClientId = v; CFG.googleClientId = v;
      await U.ulozNastaveni(S.nastaveni); toast(L('Uloženo')); vykresli();
    } }, L('Uložit'))));
  return h('section', { class: 'karta' }, h('h2', null, ik('google', 18), ' ' + L('Google Disk')),
    h('p', { class: 'drobne' }, L('Zašifrovaný trezor se ukládá na tvůj Google Disk do složky PassSAFE a každá změna se hned synchronizuje mezi mobilem a PC. Aplikace vidí jen soubory, které sama vytvořila.')),
    zap ? h('div', { class: 'nast-radek' }, h('span', null, L('Účet')), h('b', null, S.sync.ucet || '—')) : null,
    h('div', { class: 'drobne', id: 'disk-stav' }, popisSync()),
    h('div', { class: 'akce vlevo' },
      zap ? h('button', { class: 'btn primarni', onclick: klikSync }, ik('sync', 18), L('Synchronizovat teď'))
        : h('button', { class: 'btn primarni', onclick: pripojDisk }, ik('google', 18), L('Připojit Google Disk')),
      zap ? h('button', { class: 'btn', onclick: pripojDisk }, ik('user', 18), L('Změnit účet')) : null,
      zap ? h('button', { class: 'btn nebezpeci', onclick: odpojDisk }, L('Odpojit')) : null),
    cidCast);
}

const ZAMEK_HNED = window.PS_Nativ ? L('Zamknout hned po přepnutí do jiné aplikace') : L('Zamknout hned při přepnutí do jiného okna');

// ---------------- nastavení: kategorie
function kartaKategorie() {
  const seznam = Kat.seznam();
  const uloz2 = async (novy) => { S.trezor.ulozKategorie(novy); vykresli(); await uloz(); };
  const posun = (i, o) => { const n = kopie(seznam); const [x] = n.splice(i, 1); n.splice(i + o, 0, x); uloz2(n); };
  return h('section', { class: 'karta' }, h('h2', null, L('Kategorie')),
    h('p', { class: 'drobne' }, L('Každá položka má vždy název, uživatelské jméno, e-mail, heslo a poznámku. Kategorie k nim přidává svá pole. Smazat jde jen prázdnou kategorii.')),
    h('ul', { class: 'kat-seznam' }, seznam.map((k, i) => {
      const n = S.trezor.pocetVKategorii(k.id, false);
      return h('li', null,
        h('span', { class: 'avatar' }, ik(k.ikona)),
        h('span', { class: 'kat-text' }, h('b', null, L(k.nazev)),
          h('span', { class: 'drobne' }, pocetText(n) + (k.pole.length ? ' · +' + Lpocet(k.pole.length, ['pole', 'pole', 'polí']) : ''))),
        h('div', { class: 'kat-akce' },
        h('button', { class: 'btn ikonove', 'aria-label': L('Posunout nahoru'), title: L('Nahoru'), disabled: i === 0, onclick: () => posun(i, -1) }, ik('up')),
        h('button', { class: 'btn ikonove', 'aria-label': L('Posunout dolů'), title: L('Dolů'), disabled: i === seznam.length - 1, onclick: () => posun(i, 1) }, ik('down')),
        h('button', { class: 'btn ikonove', 'aria-label': L('Upravit ') + L(k.nazev), title: L('Upravit'), onclick: () => editorKategorie(k) }, ik('edit')),
        h('button', {
          class: 'btn ikonove', 'aria-label': L('Smazat ') + L(k.nazev), disabled: n > 0 || seznam.length < 2,
          title: n > 0 ? L('Kategorie není prázdná – nejdřív z ní položky přesuň nebo smaž') : L('Smazat'),
          onclick: async () => {
            if (!(await potvrd(L('Smazat kategorii?'), L('Kategorie „{0}“ je prázdná, smažu ji.', L(k.nazev)), L('Smazat'), true))) return;
            try { S.trezor.smazKategorii(k.id); } catch (e) { toast(L('Kategorie není prázdná'), 'chyba'); return; }
            if (S.filtr.typ === k.id) S.filtr.typ = 'vse';
            vykresli(); await uloz(); toast(L('Kategorie smazána'));
          }
        }, ik('trash'))));
    })),
    h('div', { class: 'akce vlevo' },
      h('button', { class: 'btn', onclick: () => editorKategorie(null) }, ik('plus', 18), L('Nová kategorie'))));
}

function editorKategorie(puv) {
  const k = puv ? kopie(puv) : { id: null, nazev: '', ikona: 'folder', pole: [] };
  const nazev = h('input', { class: 'inp', id: 'k-nazev', value: L(k.nazev), autocomplete: 'off', placeholder: L('např. Banky') });
  const ikony = h('div', { class: 'ikony-mrizka', role: 'radiogroup', 'aria-label': L('Ikona') });
  const kresliIkony = () => ikony.replaceChildren(...window.PS_Ikony.PRO_KATEGORIE.map((i) => h('button', {
    type: 'button', class: 'ikona-volba' + (k.ikona === i ? ' aktivni' : ''), role: 'radio', 'aria-checked': String(k.ikona === i), 'aria-label': L('Ikona ') + i,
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
    if (!radky.length) poleBox.append(h('p', { class: 'drobne' }, L('Žádná pole navíc – jen základní pole.')));
  };
  const pridej = (d) => {
    const r = { kdbx: d.kdbx || null };
    const label = h('input', { class: 'inp', value: L(d.label) || '', placeholder: L('Název pole'), 'aria-label': L('Název pole') });
    const druh = h('select', { class: 'inp', 'aria-label': L('Druh pole'), onchange: () => { moz.hidden = druh.value !== 'select'; } },
      Kat.DRUHY.map(([v, t]) => h('option', { value: v, selected: (d.kind || 'text') === v }, t)));
    const pov = h('input', { type: 'checkbox', checked: !!d.req, 'aria-label': L('Povinné pole') });
    const moz = h('input', { class: 'inp moznosti', value: (d.opts || []).join(', '), placeholder: L('Možnosti oddělené čárkou'), 'aria-label': L('Možnosti výběru'), hidden: (d.kind || 'text') !== 'select' });
    r.nahoru = h('button', { type: 'button', class: 'btn ikonove', 'aria-label': L('Nahoru'), onclick: () => { const i = radky.indexOf(r); radky.splice(i, 1); radky.splice(i - 1, 0, r); kresliPole(); } }, ik('up', 18));
    r.dolu = h('button', { type: 'button', class: 'btn ikonove', 'aria-label': L('Dolů'), onclick: () => { const i = radky.indexOf(r); radky.splice(i, 1); radky.splice(i + 1, 0, r); kresliPole(); } }, ik('down', 18));
    r.el = h('div', { class: 'pole-def' }, label, druh,
      h('div', { class: 'pole-def-akce' }, h('label', { class: 'check male', title: L('Povinné pole') }, pov, L('povinné')), r.nahoru, r.dolu,
        h('button', { type: 'button', class: 'btn ikonove', 'aria-label': L('Odebrat pole'), onclick: () => { radky.splice(radky.indexOf(r), 1); kresliPole(); } }, ik('close', 18))),
      moz);
    r.data = () => ({ kdbx: r.kdbx, label: label.value.trim() === L(d.label) ? d.label : label.value.trim(), kind: druh.value, req: pov.checked || undefined, check: druh.value === (d.kind || 'text') ? d.check : undefined, opts: druh.value === 'select' ? moz.value.split(',').map((x) => x.trim()).filter(Boolean) : undefined });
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
      if (!jmeno) { chyba.textContent = L('Vyplň název kategorie.'); return; }
      if (Kat.seznam().some((x) => x.id !== k.id && norm(x.nazev) === norm(jmeno))) { chyba.textContent = L('Kategorie s tímto názvem už existuje.'); return; }
      const defs = radky.map((r) => r.data()).filter((d) => d.label);
      const labely = defs.map((d) => norm(d.label));
      if (new Set(labely).size !== labely.length) { chyba.textContent = L('Pole musí mít různé názvy.'); return; }
      const obsazene = new Set(defs.filter((d) => d.kdbx).map((d) => d.kdbx));
      for (const d of defs) {
        if (!d.kdbx) { d.kdbx = Kat.klicPole(d.label, obsazene); obsazene.add(d.kdbx); }
        if (d.kind === 'select' && !d.opts.length) { chyba.textContent = L('Pole „{0}“ potřebuje možnosti výběru.', L(d.label)); return; }
        if (!d.opts) delete d.opts;
      }
      const nova = { id: k.id || Kat.noveId(jmeno), nazev: jmeno === L(k.nazev) ? k.nazev : jmeno, ikona: k.ikona, pole: defs };
      const seznam = kopie(Kat.seznam());
      const i = seznam.findIndex((x) => x.id === nova.id);
      if (i >= 0) seznam[i] = nova; else seznam.push(nova);
      S.trezor.ulozKategorie(seznam);
      dlg.close();
      vykresli();
      await uloz();
      toast(puv ? L('Kategorie upravena') : L('Kategorie přidána'));
    }
  },
  h('h2', null, puv ? L('Upravit kategorii') : L('Nová kategorie')),
  h('div', { class: 'f-pole' }, h('label', { for: 'k-nazev' }, L('Název')), nazev),
  h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, L('Ikona')), ikony,
    h('button', { type: 'button', class: 'btn male ikony-dalsi', onclick: (e) => { const v = ikony.classList.toggle('vse'); e.currentTarget.replaceChildren(ik(v ? 'up' : 'down', 16), v ? L('Méně ikon') : L('Další ikony')); } }, ik('down', 16), L('Další ikony'))),
  h('div', { class: 'zaklad-pole' }, L('Základní pole (vždy): Název, Uživatelské jméno, E-mail, Heslo, Poznámka')),
  h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, L('Pole navíc')), poleBox,
    h('button', { type: 'button', class: 'btn male', onclick: () => { pridej({ kind: 'text' }); kresliPole(); radky[radky.length - 1].el.querySelector('input').focus(); } }, ik('plus', 16), L('Přidat pole'))),
  puv ? h('p', { class: 'drobne' }, L('Odebrané pole se z položek nesmaže – údaje v něm zůstanou jako vlastní pole.')) : null,
  chyba,
  h('div', { class: 'akce' },
    h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, L('Zrušit')),
    h('button', { type: 'submit', class: 'btn primarni' }, L('Uložit'))));
  const dlg = dialog(form, { cls: 'siroky' });
  nazev.focus();
}

// ---------------- nastavení: otisk prstu
// Okno Windows Hello / Androidu kreslí systém a text do něj dát nejde, proto výzva v aplikaci.
function cekejNaOtisk() {
  const el = h('div', { class: 'vyzva-otisk', role: 'status' }, ik('finger', 40),
    h('b', null, L('Přilož prst ke čtečce otisků')),
    h('span', null, L('Na PC případně zadej PIN Windows Hello. Pokud se nic neděje, zkontroluj, že je čtečka připojená.')));
  document.body.append(el);
  return () => el.remove();
}

function radekOtisk() {
  const el = h('div', { class: 'nast-radek' }, h('span', null, L('Odemykat otiskem prstu')), h('span', { class: 'drobne' }, L('Zjišťuji…')));
  if (!Bio) return null;
  (async () => {
    const umi = await Bio.podporovano();
    const zap = await Bio.zapnuto().catch(() => false);
    if (!umi && !zap) { el.lastChild.textContent = L('Toto zařízení ho nepodporuje'); return; }
    if (zap && (await Bio.rezim().catch(() => null)) === 'zarizeni') el.after(h('p', { class: 'drobne' }, L('Otisk běží v záložním režimu (telefon neumí PRF): heslo je zašifrované klíčem uloženým jen v tomto prohlížeči.')));
    el.lastChild.replaceWith(prepinac(zap, async (stav, prv) => {
      if (!stav) { await Bio.vypni(); toast(L('Otisk prstu vypnutý')); return; }
      prv.checked = false;
      const heslo = await zeptejHeslo(L('Zapnout otisk prstu'), L('Zadej hlavní heslo. Uložím ho jen v tomto zařízení, zašifrované klíčem, který uvolní jen tvůj otisk.'));
      if (heslo == null) return;
      if (!(await overHeslo(heslo))) { toast(L('Špatné hlavní heslo'), 'chyba'); return; }
      const ok = await volba(L('Přilož prst'), L('Po klepnutí tě telefon požádá o otisk prstu (nebo zámek obrazovky).'), [['ano', L('Pokračovat'), 'primarni'], [null, L('Zrušit')]]);
      if (ok !== 'ano') return;
      const vyzva = cekejNaOtisk();
      try {
        await venku(() => Bio.zapni(heslo, 'PassSAFE')).finally(vyzva);
        prv.checked = true;
        toast(L('Otisk prstu zapnutý'));
      } catch (e) {
        if (e.message === 'PRF_NEPODPOROVANO' && !Bio.rezim) {
          toast(L('Na serveru je stará verze souboru js/bio.js. Nahraj novou a aplikaci znovu otevři.'), 'chyba'); return;
        }
        if (e.message === 'PRF_NEPODPOROVANO') {
          const z = await volba(L('Telefon neumí nejbezpečnější režim'),
            L('Tento telefon nebo prohlížeč neumí odvodit šifrovací klíč přímo z otisku (chybí podpora PRF). Můžu zapnout záložní režim: hlavní heslo zašifruji klíčem, který zůstane jen v tomto prohlížeči a nejde z něj vyexportovat, a aplikace ho použije až po ověření otiskem. Je to pohodlné, ale méně bezpečné: kdo by ovládl tento telefon i prohlížeč (např. škodlivý program nebo odemčený rootnutý telefon), mohl by se k heslu dostat i bez otisku. Na ztraceném zamčeném telefonu data v bezpečí zůstávají.'),
            [['ano', L('Zapnout záložní režim'), 'primarni'], [null, L('Nechat vypnuté')]]);
          if (z !== 'ano') { toast(L('Otisk zůstal vypnutý')); return; }
          const vyzva2 = cekejNaOtisk();
          try {
            await venku(() => Bio.zapni(heslo, 'PassSAFE', true)).finally(vyzva2);
            prv.checked = true; toast(L('Otisk prstu zapnutý (záložní režim)')); vykresli();
          } catch (e2) { toast(e2.name === 'NotAllowedError' ? L('Ověření bylo zrušeno.') : L('Otisk se nepodařilo zapnout: ') + (e2.message || e2.name), 'chyba'); }
          return;
        }
        toast(e.name === 'NotAllowedError' ? L('Ověření bylo zrušeno.') : L('Otisk se nepodařilo zapnout: ') + (e.message || e.name), 'chyba');
      }
    }, L('Odemykat otiskem prstu')));
  })();
  return el;
}

function sekceNastaveni() {
  const n = S.nastaveni;
  const zmen = async (k, v) => { n[k] = v; if (['motiv', 'temaD', 'temaS', 'pozadi', 'pozadiVolba', 'efekty', 'ikony'].includes(k)) pouzijMotiv(); if (k === 'zamekMin') restartZamku(); await U.ulozNastaveni(n); };
  const vyber = (k, moznosti, label) => h('label', { class: 'nast-radek' }, h('span', null, label),
    h('select', { class: 'inp male', onchange: (e) => zmen(k, isNaN(+e.target.value) ? e.target.value : +e.target.value) },
      moznosti.map(([v, t]) => h('option', { value: v, selected: n[k] === v }, t))));

  const souborStav = h('div', { class: 'drobne' }, L('Zjišťuji…'));
  const souborAkce = h('div', { class: 'akce vlevo' });
  const kresliSoubor = async () => {
    souborAkce.replaceChildren();
    if (!U.umiSoubor()) { souborStav.textContent = L('Tento prohlížeč neumí zapisovat do souboru (použij Stáhnout zálohu).'); return; }
    const hnd = await U.soubor();
    const st = await U.opravneniSouboru(false);
    if (!hnd) {
      souborStav.textContent = L('Žádný soubor není propojený.');
      souborAkce.append(h('button', { class: 'btn', onclick: async () => {
        try { await U.propojSoubor(); await uloz(); toast(L('Soubor propojen, trezor uložen')); } catch (e) { if (e.name !== 'AbortError') toast(e.message, 'chyba'); }
        kresliSoubor();
      } }, L('Propojit soubor zálohy…')));
    } else {
      souborStav.textContent = L('Propojeno: {0}', hnd.name) + (st === 'granted' ? L(' – ukládá se automaticky při každé změně.') : L(' – potřebuje povolit přístup.'));
      if (st !== 'granted') souborAkce.append(h('button', { class: 'btn primarni', onclick: async () => { await U.opravneniSouboru(true); await uloz(); kresliSoubor(); } }, L('Povolit přístup')));
      souborAkce.append(h('button', { class: 'btn', onclick: async () => { await U.odpojSoubor(); kresliSoubor(); } }, L('Odpojit')));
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
      toast(r.sirka < 1280 ? L('Pozadí nastaveno, ale má jen {0} px – může být rozmazané', r.sirka + '×' + r.vyska) : L('Vlastní pozadí nastaveno'));
      vykresli();
    } catch (e) { toast(e.message || L('Obrázek se nepodařilo načíst'), 'chyba'); }
  } });
  const vyberPozadi = () => {
    const akt = n.pozadiVolba || 'puvodni';
    const volba = (id, txt, nahled) => h('button', {
      class: 'schema pozadi-volba' + (akt === id ? ' aktivni' : ''), role: 'radio', 'aria-checked': String(akt === id),
      onclick: async () => { if (id === 'vlastni' && !S.vlastniPozadi) { vlastniInp.click(); return; } await zmen('pozadiVolba', id); vykresli(); }
    }, h('span', { class: 'pozadi-nahled', style: nahled ? 'background-image:url("' + nahled + '")' : '' }, nahled ? null : ik('upload', 20)), txt);
    return h('div', null,
      h('div', { class: 'f-label' }, L('Obrázek na pozadí')),
      h('div', { class: 'schemata', role: 'radiogroup', 'aria-label': L('Obrázek na pozadí') },
        POZADI.map(([id, t, , nahled]) => volba(id, t, nahled)),
        volba('vlastni', L('Vlastní'), S.vlastniPozadi || null)),
      h('div', { class: 'akce vlevo' }, h('button', { class: 'btn male', onclick: () => vlastniInp.click() }, ik('upload', 16), S.vlastniPozadi ? L('Nahrát jiný vlastní obrázek…') : L('Nahrát vlastní obrázek…')), vlastniInp,
        S.vlastniPozadi ? h('button', { class: 'btn male', onclick: async () => { S.vlastniPozadi = null; await U.nastavHodnotu('pozadiVlastni', null); if (n.pozadiVolba === 'vlastni') await zmen('pozadiVolba', 'puvodni'); vykresli(); } }, L('Odebrat vlastní')) : null),
      h('p', { class: 'drobne' }, L('Vlastní obrázek: JPG, PNG nebo WebP do 15 MB. Ideální je 1920 × 1080 px (na šířku, pro PC) nebo 1080 × 1920 px (na výšku, pro mobil). Tmavší obrázek bez textu vypadá nejlíp. Uloží se zmenšený jen v tomto zařízení, do trezoru ani na Disk se neposílá.')));
  };
  const vyberTema = (r) => {
    const k = r === 'd' ? 'temaD' : 'temaS', akt = temaPro(r, n);
    return h('div', { class: 'schemata', role: 'radiogroup', 'aria-label': r === 'd' ? L('Tmavé téma') : L('Světlé téma') },
      TEMATA[r].map(([id, t, bg, panel, acc]) => h('button', {
        class: 'schema' + (akt === id ? ' aktivni' : ''), role: 'radio', 'aria-checked': String(akt === id),
        onclick: async () => { await zmen(k, id); vykresli(); }
      }, h('span', { class: 'schema-barva', style: 'background:' + bg, 'aria-hidden': 'true' },
        h('i', { style: 'background:' + panel }), h('i', { style: 'background:' + acc })), t)));
  };
  const NAZVY_SAD = { '': L('Výchozí'), chatgpt: 'ChatGPT', blender: 'Blender' };
  const vyberIkon = () => {
    const akt = window.PS_Ikony.SADY.includes(n.ikony) ? n.ikony : '';
    return h('div', { class: 'schemata', role: 'radiogroup', 'aria-label': L('Sada ikon') },
      ['', ...window.PS_Ikony.SADY].map((id) => h('button', {
        class: 'schema' + (akt === id ? ' aktivni' : ''), role: 'radio', 'aria-checked': String(akt === id),
        onclick: async () => { await zmen('ikony', id); vykresli(); }
      }, h('span', { class: 'sada-nahled', 'aria-hidden': 'true' },
        ['web', 'mail', 'lock', 'key'].map((j) => window.PS_Ikony.svg(j, 24, '', id))), NAZVY_SAD[id] || id)));
  };
  const rezim = h('div', { class: 'segment tri', role: 'radiogroup', 'aria-label': L('Světlý nebo tmavý režim') },
    [['auto', L('Podle zařízení')], ['light', L('Světlý')], ['dark', L('Tmavý')]].map(([v, t]) => h('button', {
      role: 'radio', 'aria-checked': String(n.motiv === v), class: n.motiv === v ? 'aktivni' : '',
      onclick: async () => { await zmen('motiv', v); vykresli(); }
    }, t)));

  const jazykVolba = h('div', { class: 'segment tri', role: 'radiogroup', 'aria-label': L('Jazyk aplikace') },
    [['auto', L('Automaticky')], ...PS_Jazyk.DOSTUPNE].map(([v, t]) => h('button', {
      role: 'radio', 'aria-checked': String(PS_Jazyk.volba === v), class: PS_Jazyk.volba === v ? 'aktivni' : '',
      onclick: () => { if (PS_Jazyk.volba === v) return; PS_Jazyk.nastav(v); location.reload(); }
    }, t)));

  const SEKCE = {
    vzhled: () => [h('section', { class: 'karta' },
      h('h2', null, L('Jazyk')), jazykVolba,
      h('p', { class: 'drobne' }, L('Automaticky = podle jazyka systému. Po změně se aplikace znovu načte a zamkne.'))),
      h('section', { class: 'karta' },
      h('h2', null, L('Barvy a režim')),
      h('div', { class: 'f-label' }, L('Režim')), rezim,
      h('div', { class: 'f-label' }, L('Tmavé téma')), vyberTema('d'),
      h('div', { class: 'f-label' }, L('Světlé téma')), vyberTema('s'),
      h('p', { class: 'drobne' }, L('V režimu „Podle zařízení“ se téma přepne samo podle toho, jestli má zařízení zapnutý tmavý vzhled.')),
      h('div', { class: 'nast-radek' }, h('span', null, L('Živý vzhled (sklo, záře, animace)')), prepinac(n.efekty !== false, (v) => zmen('efekty', v), L('Živý vzhled'))),
      h('div', { class: 'nast-radek' }, h('span', null, L('Obrázky na pozadí')), prepinac(n.pozadi !== false, (v) => zmen('pozadi', v), L('Obrázky na pozadí'))),
      vyberPozadi()),
      h('section', { class: 'karta' }, h('h2', null, L('Sada ikon')), vyberIkon())],

    zabezpeceni: () => [h('section', { class: 'karta' }, h('h2', null, L('Odemykání a zamykání')),
      radekOtisk(),
      vyber('zamekMin', [1, 5, 15, 30].map((m) => [m, Lpocet(m, ['minuta', 'minuty', 'minut'])]).concat([ [0, L('Nikdy')]]), L('Zamknout po nečinnosti')),
      h('div', { class: 'nast-radek' }, h('span', null, ZAMEK_HNED), prepinac(!!n.zamykatHned, (v) => zmen('zamykatHned', v), ZAMEK_HNED)),
      h('p', { class: 'drobne' }, L('Vypnuto: trezor se zamkne až po nastavené době nečinnosti, i když mezitím přepneš do ') + (window.PS_Nativ ? L('jiné aplikace') : L('jiného okna nebo aplikace')) + L('. Heslo nebo otisk se pak chce jen při spuštění a po nečinnosti.')),
      // v mobilní aplikaci se stránka neobnovuje, volba tam nemá smysl
      window.PS_Nativ ? null : h('div', { class: 'nast-radek' }, h('span', null, L('Zůstat odemčený po obnovení stránky')), prepinac(n.pamatovatObnoveni !== false, async (v) => { await zmen('pamatovatObnoveni', v); if (!v) vymazRelaci(); else if (S.trezor) toast(L('Platí od příštího odemčení')); }, L('Zůstat odemčený po obnovení stránky'))),
      window.PS_Nativ ? null : h('p', { class: 'drobne' }, L('Po obnovení stránky (F5) zůstane trezor odemčený až do konce nastavené doby nečinnosti. Platí jen v této kartě prohlížeče; po jejím zavření, zamknutí nebo vypršení doby se heslo chce znovu.')),
      h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: zmenaHesla }, ik('key', 18), L('Změnit hlavní heslo')))),
    h('section', { class: 'karta' }, h('h2', null, L('Schránka')),
      h('div', { class: 'nast-radek' }, h('span', null, L('Kopírování hesel do schránky')), prepinac(smiKopirovatHesla(), async (v, el) => {
        if (v && !(await doporuceniSchranky())) { el.checked = false; return; }
        await zmen('kopirovatHesla', v);
        toast(v ? L('Kopírování hesel povoleno') : L('Kopírování hesel vypnuto'));
      }, L('Kopírování hesel do schránky'))),
      h('p', { class: 'drobne' }, L('Týká se hesel, PINů, čísel karet a dalších skrytých polí. Jméno, e-mail nebo adresu jde kopírovat vždy.')),
      vyber('schrankaS', [[15, '15 s'], [30, '30 s'], [60, '60 s'], [0, L('Nemazat')]], L('Smazat schránku po')))],

    sync: () => [kartaDisk(), ...SEKCE.zalohy()],
    kategorie: () => [kartaKategorie()],

    zalohy: () => [h('section', { class: 'karta' }, h('h2', null, L('Zálohy')),
      h('p', { class: 'drobne' }, L('Všechny zálohy jsou zašifrované hlavním heslem a otevřou se i v KeePassu.')),
      h('h3', null, L('Týdenní záloha na Google Disk')),
      h('div', { class: 'nast-radek' }, h('span', null, L('Jednou týdně uložit zálohu na Disk')), prepinac(n.zalohyDisk !== false, (v) => zmen('zalohyDisk', v), L('Jednou týdně uložit zálohu na Disk'))),
      h('p', { class: 'drobne' }, (syncZapnuto() ? (S.sync.zalohaDisk ? L('Poslední záloha ') + datum(S.sync.zalohaDisk, true) + '. ' : L('Zatím žádná záloha. ')) : L('Funguje, když je zapnutá synchronizace s Google Diskem. ')) + L('Ukládá se do složky PassSAFE jako PassSAFE-zaloha-datum.kdbx, drží se posledních 8.')),
      h('h3', null, L('Soubor na PC (automaticky)')), souborStav, souborAkce,
      h('h3', null, L('Ruční záloha a obnova')),
      h('div', { class: 'akce vlevo' },
        h('button', { class: 'btn', onclick: exportuj }, ik('download', 18), L('Stáhnout zálohu .kdbx')),
        h('button', { class: 'btn', onclick: historieVerzi }, ik('history', 18), L('Historie verzí')),
        h('button', { class: 'btn', onclick: () => importInp.click() }, ik('upload', 18), L('Otevřít soubor .kdbx…')), importInp),
      h('h3', null, L('Záchranný list')),
      h('p', { class: 'drobne' }, window.PS_Nativ ? L('Z mobilní aplikace tisknout nejde. List vytiskneš na PC ve webové verzi PassSAFE na stejném místě v Nastavení.')
        : L('Vytiskni list, rukou na něj napiš hlavní heslo a ulož ho doma.')),
      window.PS_Nativ ? null : h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: zachrannyList }, ik('print', 18), L('Vytisknout záchranný list')))),
    h('section', { class: 'karta' }, h('h2', null, L('Import z jiného správce hesel')),
      h('p', { class: 'drobne' }, L('Načte soubory CSV (aWallet, Chrome, Bitwarden, LastPass, KeePass…). U každého sloupce si vybereš, kam patří. Položky se přidají k současnému trezoru.')),
      h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: () => csvInp.click() }, ik('upload', 18), L('Importovat z CSV…')), csvInp)),
    h('section', { class: 'karta' }, h('h2', null, L('Export do CSV')),
      h('p', { class: 'drobne' }, L('Pro přechod do jiného správce hesel. Soubor je nešifrovaný, proto ho po použití smaž. Na běžnou zálohu slouží soubor .kdbx výše.')),
      h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: exportCSV }, ik('download', 18), L('Exportovat do CSV…'))))],

    trezor: () => [h('section', { class: 'karta' }, h('h2', null, L('Tento trezor')),
      h('p', { class: 'drobne' }, L('Formát KDBX {0}', S.trezor.db.header.versionMajor + '.' + S.trezor.db.header.versionMinor) + ` · ${pocetText(S.trezor.polozky(false).length)} · PassSAFE ${VERZE} · `,
        h('button', { type: 'button', class: 'odkaz', onclick: ukazSoukromi }, L('Zásady ochrany soukromí'))),
      h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: ukazZmeny }, ik('history', 18), L('Co je nového (seznam změn)')))),
    h('section', { class: 'karta' }, h('h2', null, L('Kompatibilní s KeePass')),
      h('p', { class: 'drobne' }, L('Trezor se ukládá ve standardním formátu KDBX 4, stejném jako KeePass. Nejsi tak vázaný na tuto aplikaci: soubor otevřeš stejným hlavním heslem i v KeePassXC (Windows, Mac, Linux), KeePassDX (Android) nebo Strongboxu (iPhone).')),
      h('ul', { class: 'drobne info-seznam' },
        h('li', null, L('Šifrování AES-256, klíč z hlavního hesla přes Argon2id (64 MiB, 3 průchody).')),
        h('li', null, L('Hlavní heslo nikam neodchází a nikdo ho neumí obnovit, ani autor aplikace.')),
        h('li', null, syncZapnuto() ? L('Zašifrovaný soubor je v tomto zařízení a na tvém Google Disku ve složce PassSAFE.') : L('Zašifrovaný soubor je jen v tomto zařízení. Zálohu stáhneš v Nastavení → Synchronizace a zálohy.')),
        h('li', null, L('Soubor z KeePassu (.kdbx) jde v PassSAFE otevřít přes Otevřít soubor .kdbx v zálohách.')))),
    h('section', { class: 'karta nebezpecna' }, h('h2', null, L('Smazání z tohoto zařízení')),
      h('p', { class: 'drobne' }, L('Smaže trezor, historii, propojení s Google Diskem a otisk jen z tohoto zařízení.')),
      h('div', { class: 'akce vlevo' },
        h('button', { class: 'btn nebezpeci', onclick: smazTrezor }, ik('trash', 18), L('Smazat trezor z tohoto zařízení'))))]
  };

  const zamek = n.zamekMin ? L('zámek po {0} min', n.zamekMin) : L('bez automatického zámku');
  const syncTxt = syncZapnuto() ? L('Google Disk zapnutý') : L('jen v tomto zařízení');
  const OBLASTI = [
    ['vzhled', L('Vzhled'), 'tema_auto', L('Jazyk, režim, barevná témata, živý vzhled, obrázek na pozadí'), { auto: L('Podle zařízení'), light: L('Světlý'), dark: L('Tmavý') }[n.motiv] || ''],
    ['zabezpeceni', L('Zabezpečení'), 'shield', L('Otisk prstu, automatické zamykání, schránka, hlavní heslo'), zamek],
    ['sync', L('Synchronizace a zálohy'), 'sync', L('Google Disk, soubor na PC, stažení zálohy, historie verzí, záchranný list, import a export'), syncTxt],
    ['kategorie', L('Kategorie'), 'folder', L('Úprava, přidání a řazení kategorií a jejich polí'), Lpocet(Kat.seznam().length, ['kategorie', 'kategorie', 'kategorií'])],
    ['trezor', L('O trezoru'), 'lock', L('Informace o trezoru, soukromí, smazání z tohoto zařízení'), L('PassSAFE ') + VERZE]
  ];
  const KRATKE = { zabezpeceni: L('Ochrana'), sync: L('Sync a zálohy') };
  const akt = OBLASTI.find((o) => o[0] === S.nastSekce);
  if (!akt) {
    return h('div', { class: 'obsah jeden-sloupec' },
      h('h1', { class: 'nast-titulek' }, L('Nastavení')),
      h('div', { class: 'nast-oblasti' }, OBLASTI.map(([id, t, ikona, popis, stav]) => h('button', { class: 'nast-oblast', onclick: () => { S.nastSekce = id; vykresli(); window.scrollTo(0, 0); } },
        h('span', { class: 'avatar' }, ik(ikona, 22)),
        h('span', { class: 'nast-oblast-text' }, h('b', null, t), h('span', null, popis), stav ? h('small', null, stav) : null),
        ik('next', 18)))));
  }
  return h('div', { class: 'obsah jeden-sloupec' },
    h('div', { class: 'nast-zalozky', role: 'tablist', 'aria-label': L('Oblasti nastavení') }, OBLASTI.filter((o) => o[0] !== 'trezor').map(([id, t, ikona]) => h('button', {
      class: 'nast-zalozka' + (id === akt[0] ? ' aktivni' : ''), role: 'tab', 'aria-selected': String(id === akt[0]),
      onclick: () => { S.nastSekce = id; vykresli(); }
    }, ik(ikona, 18), h('span', null, KRATKE[id] || t)))),
    // název oblasti už nese vybraná záložka; O trezoru záložku nemá
    h('h1', { class: 'nast-titulek' + (akt[0] === 'trezor' ? '' : ' jen-ctecka') }, akt[1]),
    SEKCE[akt[0]]());
}

// zásady soukromí v okně aplikace (samostatná stránka by v mobilu aplikaci nahradila)
async function ukazSoukromi() {
  let telo;
  try {
    const r = await fetch('soukromi.html', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status);
    telo = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('main .karta');
  } catch (e) { toast(L('Zásady se nepodařilo načíst'), 'chyba'); return; }
  const d = dialog(h('div', { class: 'dlg-telo' }, h('div', { class: 'zmeny soukromi' }, Array.from(telo.childNodes, (x) => document.importNode(x, true))),
    h('div', { class: 'akce' }, h('button', { class: 'btn primarni', onclick: () => d.close() }, L('Zavřít')))));
}

// seznam změn z CHANGELOG.md (jednoduchý převod: ## nadpis, - odrážka)
async function ukazZmeny() {
  let txt;
  try { const r = await fetch('CHANGELOG.md', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); txt = await r.text(); } catch (e) { toast(L('Seznam změn se nepodařilo načíst'), 'chyba'); return; }
  const obsah = h('div', { class: 'zmeny' });
  let ul = null;
  for (const r of txt.split('\n')) {
    if (r.startsWith('## ')) { obsah.append(h('h3', null, r.slice(3))); ul = null; }
    else if (r.startsWith('- ')) { if (!ul) { ul = h('ul'); obsah.append(ul); } ul.append(h('li', null, r.slice(2))); }
  }
  const d = dialog(h('div', { class: 'dlg-telo' }, h('h2', null, L('Seznam změn')), obsah,
    h('div', { class: 'akce' }, h('button', { class: 'btn primarni', onclick: () => d.close() }, L('Zavřít')))));
}

// Smazání trezoru ze zařízení: hlavní heslo + opsání slova SMAZAT (pojistka proti omylu)
async function smazTrezor() {
  const kopie = syncZapnuto() && S.sync.cas;
  const heslo = await zeptejHeslo(L('Smazat trezor z tohoto zařízení'), L('Pro potvrzení zadej hlavní heslo.'));
  if (heslo == null) return;
  if (!(await overHeslo(heslo))) { toast(L('Špatné heslo'), 'chyba'); return; }
  const slovo = L('SMAZAT');
  const inp = h('input', { class: 'inp', autocomplete: 'off', spellcheck: 'false', placeholder: slovo });
  const tl = h('button', { class: 'btn nebezpeci', type: 'submit', disabled: true }, ik('trash', 18), L('Smazat'));
  inp.addEventListener('input', () => { tl.disabled = inp.value.trim().toUpperCase() !== slovo; });
  const ok = await new Promise((res) => {
    let hotovo = false;
    const d = dialog(h('form', { class: 'dlg-telo', onsubmit: (e) => { e.preventDefault(); if (tl.disabled) return; hotovo = true; d.close(); res(true); } },
      h('h2', null, L('Opravdu smazat?')),
      h('p', null, kopie
        ? L('Trezor zůstane na Google Disku, odkud ho po smazání znovu otevřeš.')
        : L('Pozor: trezor není na Google Disku. Pokud nemáš stažený soubor .kdbx, hesla se ztratí natrvalo.')),
      h('p', { class: 'drobne' }, L('Pro potvrzení napiš {0}:', slovo)), inp,
      h('div', { class: 'akce' }, h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, L('Zrušit')), tl)));
    d.addEventListener('close', () => { if (!hotovo) res(false); });
    setTimeout(() => inp.focus(), 50);
  });
  if (!ok) return;
  await uklidniSync();
  await U.smazVse(); S.trezor = null; S.sync = {}; S.syncStav = null; obrazovkaUvod(); toast(L('Trezor smazán z tohoto zařízení'));
}
