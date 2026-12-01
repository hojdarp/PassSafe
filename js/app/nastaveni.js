/* PassSAFE – Koš, zálohy a všechny části nastavení.
   Soubory js/app/*.js sdílejí jeden prostor jmen (běžné skripty, načítané v pořadí z index.html). */
'use strict';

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

const ZAMEK_HNED = window.PS_Nativ ? 'Zamknout hned po přepnutí do jiné aplikace' : 'Zamknout hned při přepnutí do jiného okna';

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
          h('span', { class: 'drobne' }, pocetText(n) + (k.pole.length ? ' · +' + k.pole.length + ' ' + (k.pole.length === 1 ? 'pole' : k.pole.length < 5 ? 'pole' : 'polí') : ''))),
        h('div', { class: 'kat-akce' },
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
        }, ik('trash'))));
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
  h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, 'Ikona'), ikony,
    h('button', { type: 'button', class: 'btn male ikony-dalsi', onclick: (e) => { const v = ikony.classList.toggle('vse'); e.currentTarget.replaceChildren(ik(v ? 'up' : 'down', 16), v ? 'Méně ikon' : 'Další ikony'); } }, ik('down', 16), 'Další ikony')),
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
      h('div', { class: 'nast-radek' }, h('span', null, ZAMEK_HNED), prepinac(!!n.zamykatHned, (v) => zmen('zamykatHned', v), ZAMEK_HNED)),
      h('p', { class: 'drobne' }, 'Vypnuto: trezor se zamkne až po nastavené době nečinnosti, i když mezitím přepneš do ' + (window.PS_Nativ ? 'jiné aplikace' : 'jiného okna nebo aplikace') + '. Heslo nebo otisk se pak chce jen při spuštění a po nečinnosti.'),
      // v mobilní aplikaci se stránka neobnovuje, volba tam nemá smysl
      window.PS_Nativ ? null : h('div', { class: 'nast-radek' }, h('span', null, 'Zůstat odemčený po obnovení stránky'), prepinac(n.pamatovatObnoveni !== false, async (v) => { await zmen('pamatovatObnoveni', v); if (!v) vymazRelaci(); else if (S.trezor) toast('Platí od příštího odemčení'); }, 'Zůstat odemčený po obnovení stránky')),
      window.PS_Nativ ? null : h('p', { class: 'drobne' }, 'Po obnovení stránky (F5) zůstane trezor odemčený až do konce nastavené doby nečinnosti. Platí jen v této kartě prohlížeče; po jejím zavření, zamknutí nebo vypršení doby se heslo chce znovu.'),
      h('div', { class: 'akce vlevo' }, h('button', { class: 'btn', onclick: zmenaHesla }, ik('key', 18), 'Změnit hlavní heslo'))),
    h('section', { class: 'karta' }, h('h2', null, 'Schránka'),
      h('div', { class: 'nast-radek' }, h('span', null, 'Kopírování hesel do schránky'), prepinac(smiKopirovatHesla(), async (v, el) => {
        if (v && !(await doporuceniSchranky())) { el.checked = false; return; }
        await zmen('kopirovatHesla', v);
        toast(v ? 'Kopírování hesel povoleno' : 'Kopírování hesel vypnuto');
      }, 'Kopírování hesel do schránky')),
      h('p', { class: 'drobne' }, 'Týká se hesel, PINů, čísel karet a dalších skrytých polí. Jméno, e-mail nebo adresu jde kopírovat vždy.'),
      vyber('schrankaS', [[15, '15 s'], [30, '30 s'], [60, '60 s'], [0, 'Nemazat']], 'Smazat schránku po'))],

    sync: () => [kartaDisk(), ...SEKCE.zalohy()],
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
    ['sync', 'Synchronizace a zálohy', 'sync', 'Google Disk, soubor na PC, stažení zálohy, historie verzí, záchranný list, import a export', syncTxt],
    ['kategorie', 'Kategorie', 'folder', 'Úprava, přidání a řazení kategorií a jejich polí', Kat.seznam().length + ' kategorií'],
    ['trezor', 'O trezoru', 'lock', 'Informace o trezoru, soukromí, smazání z tohoto zařízení', 'PassSAFE ' + VERZE]
  ];
  const KRATKE = { zabezpeceni: 'Ochrana', sync: 'Sync a zálohy' };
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
