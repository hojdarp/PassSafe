/* PassSAFE – Detail položky, 2FA kódy, editor položky a generátor hesel.
   Soubory js/app/*.js sdílejí jeden prostor jmen (běžné skripty, načítané v pořadí z index.html). */
'use strict';

// ---------------- detail položky
function radekPole(label, hodnota, o) {
  o = o || {};
  if (!hodnota) return null;
  const skryte = !!o.skryte;
  const adresa = o.url ? (/^[a-z]+:\/\//i.test(hodnota) ? hodnota : 'https://' + hodnota) : null;
  // webová adresa je sama odkazem, otevře se v novém okně
  const val = adresa && !skryte
    ? h('a', { class: 'pole-hodnota odkaz', href: adresa, target: '_blank', rel: 'noopener noreferrer', title: L('Otevřít v novém okně') }, hodnota)
    : h(o.vice ? 'pre' : 'span', { class: 'pole-hodnota' + (skryte ? ' skryte' : '') + (o.mono ? ' mono' : '') }, skryte ? '••••••••••' : hodnota);
  let odkryto = false;
  const oko = skryte ? h('button', {
    class: 'btn ikonove', 'aria-label': L('Zobrazit ') + label, title: L('Zobrazit / skrýt'),
    onclick: () => { odkryto = !odkryto; val.textContent = odkryto ? hodnota : '••••••••••'; val.classList.toggle('skryte', !odkryto); }
  }, ik('eye')) : null;
  const odkaz = o.url ? h('a', { class: 'btn ikonove', href: adresa, target: '_blank', rel: 'noopener noreferrer', 'aria-label': L('Otevřít'), title: L('Otevřít') }, ik('open')) : null;
  return h('div', { class: 'pole' },
    h('div', { class: 'pole-label' }, label),
    h('div', { class: 'pole-radek' }, val,
      h('div', { class: 'pole-akce' }, oko, odkaz,
        skryte && !smiKopirovatHesla() ? null :
        h('button', { class: 'btn ikonove', 'aria-label': L('Kopírovat ') + label, title: L('Kopírovat'), onclick: () => kopiruj(hodnota, label + L(' zkopírováno')) }, ik('copy')))));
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
  const el = h('div', { class: 'pole' }, h('div', { class: 'pole-label' }, L('2FA kód')),
    h('div', { class: 'pole-radek' }, kod, h('div', { class: 'pole-akce' }, kruh,
      h('button', { class: 'btn ikonove', 'aria-label': L('Kopírovat 2FA kód'), title: L('Kopírovat'), onclick: () => kopiruj(aktualni, L('2FA kód zkopírován')) }, ik('copy')))));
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
    h('h2', null, L('Přesunout do kategorie')),
    h('p', { class: 'drobne' }, (p ? `„${p.title}“` : pocetText(ids.length)) + L(' – vyplněná pole, která nová kategorie nemá, zůstanou zachovaná jako vlastní pole.')),
    h('div', { class: 'typy-mrizka' },
      Kat.seznam().filter((k) => !p || k.id !== p.type).map((k) => h('button', {
        class: 'typ-volba', onclick: async () => {
          d.close();
          ids.forEach((id) => S.trezor.presun(id, k.id));
          vykresli();
          await uloz();
          toast((ids.length > 1 ? pocetText(ids.length) + L(' přesunuto') : L('Přesunuto')) + L(' do kategorie {0}', L(k.nazev)));
        }
      }, h('span', { class: 'avatar' }, ik(k.ikona)), L(k.nazev)))),
    h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, L('Zrušit')))));
}

function historieHeselEl(p) {
  const hist = S.trezor.historieHesel(p.id);
  if (!hist.length) return null;
  return h('details', { class: 'rozbal historie-hesel' },
    h('summary', null, ik('history', 16), ' ' + L('Předchozí hesla ({0})', hist.length)),
    hist.map((x) => h('div', { class: 'historie-radek' },
      radekPole(x.cas ? L('Používáno do ') + datum(x.cas, true) : L('Starší heslo'), x.heslo, { skryte: true, mono: true }),
      h('button', { class: 'btn male', onclick: async () => {
        if (!(await potvrd(L('Vrátit toto heslo?'), L('Současné heslo se uloží do historie a toto se znovu stane aktuálním.'), L('Vrátit heslo')))) return;
        p.f.Password = x.heslo; S.trezor.ulozPolozku(p); vykresli(); await uloz(); toast(L('Heslo vráceno'));
      } }, L('Vrátit')))));
}

// ---------------- přílohy (nativní KDBX binaries, max 1 MB na soubor)
const PRILOHA_MAX = 1024 * 1024;
function velikost(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toLocaleString(PS_Jazyk.locale, { maximumFractionDigits: 1 }) + ' kB';
  return (n / 1048576).toLocaleString(PS_Jazyk.locale, { maximumFractionDigits: 1 }) + ' MB';
}
function prilohyDetailEl(p) {
  if (!p.prilohy || !p.prilohy.length) return null;
  return h('div', { class: 'pole prilohy' },
    h('div', { class: 'pole-label' }, L('Přílohy ({0})', p.prilohy.length)),
    p.prilohy.map((x) => h('div', { class: 'priloha' },
      h('span', { class: 'priloha-ik' }, ik('file', 18)),
      h('span', { class: 'priloha-nazev' }, x.name, h('small', null, velikost(x.size))),
      h('button', { class: 'btn male', 'aria-label': L('Stáhnout') + ' ' + x.name, onclick: async () => {
        const d = S.trezor.priloha(p.id, x.name);
        if (!d) { toast(L('Příloha nenalezena'), 'chyba'); return; }
        if (await stahni(d, x.name)) toast(L('Příloha uložena (nešifrovaně)'), 'info');
      } }, ik('download', 16), L('Stáhnout')))));
}
function prilohyEditor(seznam) {
  const box = h('div', { class: 'prilohy-seznam' });
  const vyber = h('input', { type: 'file', multiple: true, hidden: true, onchange: async () => {
    for (const f of Array.from(vyber.files)) {
      if (f.size > PRILOHA_MAX) { toast(L('„{0}“ je větší než 1 MB, nelze přiložit.', f.name), 'chyba'); continue; }
      let name = f.name, i = 2;
      while (seznam.some((x) => x.name === name)) name = f.name.replace(/(\.[^.]*)?$/, ` (${i++})$1`);
      seznam.push({ name, size: f.size, data: new Uint8Array(await f.arrayBuffer()) });
    }
    vyber.value = ''; kresli();
  } });
  const kresli = () => box.replaceChildren(...seznam.map((x, i) => h('div', { class: 'priloha' },
    h('span', { class: 'priloha-ik' }, ik('file', 18)),
    h('span', { class: 'priloha-nazev' }, x.name, h('small', null, velikost(x.size))),
    h('button', { type: 'button', class: 'btn ikonove', 'aria-label': L('Odebrat přílohu'), title: L('Odebrat přílohu'), onclick: () => { seznam.splice(i, 1); kresli(); } }, ik('close', 18)))));
  kresli();
  return h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, L('Přílohy')), box, vyber,
    h('div', { class: 'akce vlevo' },
      h('button', { type: 'button', class: 'btn male', onclick: () => vyber.click() }, ik('attach', 16), L('Přidat soubor'))),
    h('div', { class: 'drobne stred' }, L('Soubor do 1 MB (např. klíč, certifikát). Uloží se zašifrovaně v trezoru.')));
}

// ---------------- propojené položky (UUID v poli PassSAFE.Propojení, zobrazují se na obou stranách)
function propojeneId(p) {
  const ven = (p.odkazy || []).filter((x) => x !== p.id);
  const dovnitr = S.trezor.polozky(false).filter((q) => q.id !== p.id && (q.odkazy || []).includes(p.id)).map((q) => q.id);
  return Array.from(new Set(ven.concat(dovnitr)));
}
function radekPropojeni(q, akce) {
  return h('div', { class: 'propojeni' }, avatarPolozky(q),
    h('span', { class: 'polozka-text' }, h('span', { class: 'polozka-nazev' }, q.title || L('Bez názvu')), h('span', { class: 'polozka-pod' }, podtitul(q) || L(Kat.def(q.type).nazev))),
    akce);
}
function propojeniDetailEl(p) {
  const pol = propojeneId(p).map((id) => S.trezor.polozka(id)).filter(Boolean);
  if (!pol.length) return null;
  return h('div', { class: 'pole propojene' },
    h('div', { class: 'pole-label' }, L('Propojené položky ({0})', pol.length)),
    pol.map((q) => h('button', { class: 'propojeni-tl', onclick: () => { S.vybrana = q.id; vykresli(); } },
      radekPropojeni(q, h('span', { class: 'propojeni-sipka' }, ik('next', 18))))));
}
function vyberPolozku(vynech) {
  return new Promise((ok) => {
    const vse = S.trezor.polozky(false).filter((q) => !vynech.includes(q.id)).sort((a, b) => a.title.localeCompare(b.title, 'cs'));
    const seznam = h('div', { class: 'propojeni-vyber' });
    const hledej = h('input', { class: 'inp', type: 'search', placeholder: L('Hledat položku…'), autocomplete: 'off', oninput: () => kresli() });
    const kresli = () => {
      const t = hledej.value.trim().toLowerCase();
      const v = vse.filter((q) => !t || (q.title + ' ' + (podtitul(q) || '')).toLowerCase().includes(t)).slice(0, 50);
      seznam.replaceChildren(...(v.length ? v.map((q) => h('button', { type: 'button', class: 'propojeni-tl', onclick: () => { d.close(); ok(q.id); } }, radekPropojeni(q, null)))
        : [h('p', { class: 'prazdno' }, L('Nic nenalezeno'))]));
    };
    const d = dialog(h('div', { class: 'dlg-telo' }, h('h2', null, L('Propojit položku')), hledej, seznam,
      h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => { d.close(); ok(null); } }, L('Zrušit')))));
    d.addEventListener('close', () => ok(null));
    kresli(); hledej.focus();
  });
}
function propojeniEditor(p, odkazy) {
  const box = h('div', { class: 'propojeni-seznam' });
  const kresli = () => box.replaceChildren(...odkazy.map((id) => S.trezor.polozka(id)).filter(Boolean).map((q) => radekPropojeni(q,
    h('button', { type: 'button', class: 'btn ikonove', 'aria-label': L('Zrušit propojení'), title: L('Zrušit propojení'), onclick: () => { odkazy.splice(odkazy.indexOf(q.id), 1); kresli(); } }, ik('close', 18)))));
  kresli();
  return h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, L('Propojené položky')), box,
    h('div', { class: 'akce vlevo' },
      h('button', { type: 'button', class: 'btn male', onclick: async () => { const id = await vyberPolozku(odkazy.concat(p.id ? [p.id] : [])); if (id) { odkazy.push(id); kresli(); } } }, ik('link', 16), L('Propojit položku'))),
    h('div', { class: 'drobne stred' }, L('Např. jiný přístup ke stejnému webu nebo aplikaci. Propojení se ukáže u obou položek.')));
}

function detailPolozky(id) {
  const p = S.trezor.polozka(id);
  if (!p) { S.vybrana = null; return prazdnyDetail(1); }
  const def = Kat.def(p.type);
  const pole = Kat.vsechnaPole(def).map((d) => radekPole(L(d.label), p.f[d.kdbx], volbyPole(d)));
  return h('article', { class: 'detail' },
    h('header', { class: 'detail-hlavicka' },
      h('button', { class: 'btn ikonove zpet', 'aria-label': L('Zpět na seznam'), onclick: () => { S.vybrana = null; vykresli(); } }, ik('back')),
      avatarPolozky(p, true),
      h('div', { class: 'detail-nazev' }, h('h2', null, p.title), h('span', { class: 'odznak' }, L(def.nazev))),
      h('button', {
        class: 'btn ikonove hvezda' + (p.fav ? ' zapnuto' : ''), 'aria-label': p.fav ? L('Odebrat z oblíbených') : L('Přidat do oblíbených'), title: L('Oblíbené'),
        onclick: async () => { p.fav = !p.fav; S.trezor.ulozPolozku(p); vykresli(); await uloz(); }
      }, ik(p.fav ? 'star_fill' : 'star', 22))),
    h('div', { class: 'detail-pole' },
      pole,
      p.custom.filter((c) => c.name === 'otp').map((c) => radekTotp(c.value)),
      p.custom.map((c) => radekPole(c.name === 'otp' ? L('2FA – tajný klíč') : c.name, c.value, { skryte: c.hidden, mono: c.hidden, vice: c.value.includes('\n') })),
      radekPole(p.type === 'note' ? L('Text poznámky') : L('Poznámka'), p.notes, { vice: true }),
      propojeniDetailEl(p),
      prilohyDetailEl(p),
      p.tags.length ? h('div', { class: 'pole' }, h('div', { class: 'pole-label' }, L('Štítky')),
        h('div', { class: 'cipy' }, p.tags.map((t) => h('button', { class: 'cip stitek', onclick: () => { S.filtr.stitek = t; S.vybrana = null; vykresli(); } }, '#' + t)))) : null,
      historieHeselEl(p)),
    h('footer', { class: 'detail-pata' },
      h('div', { class: 'drobne' }, L('Vytvořeno {0} · Změněno {1}', datum(p.created), datum(p.modified, true)) + (p.historyCount ? L(' · starší verze: {0}', p.historyCount) : '')),
      p.type === 'wifi' && p.f.SSID ? h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => wifiQR(p) }, ik('wifi', 18), L('QR kód'))) : null,
      // páry: Smazat + Upravit, Přesunout + Duplikovat
      h('div', { class: 'akce' },
        h('button', {
          class: 'btn nebezpeci', onclick: async () => {
            if (!(await potvrd(L('Smazat položku?'), L('„{0}“ přesunu do koše. Odtud ji jde obnovit.', p.title), L('Přesunout do koše'), true))) return;
            S.trezor.smaz(p.id); S.vybrana = null; vykresli(); await uloz(); toast(L('Přesunuto do koše'));
          }
        }, ik('trash', 18), L('Smazat')),
        h('button', { class: 'btn primarni', onclick: () => editor(p) }, ik('edit', 18), L('Upravit')),
        h('button', { class: 'btn', onclick: () => presunDialog(p) }, ik('move', 18), L('Přesunout')),
        h('button', { class: 'btn', onclick: () => editor(Object.assign(kopie(p), { id: null, title: p.title + L(' (kopie)'), fav: false })) }, ik('copy', 18), L('Duplikovat')))));
}

// ---------------- editor položky
function novaPolozka(typ) {
  const otevri = (t) => editor({ id: null, type: t, title: '', f: {}, notes: '', tags: S.filtr.stitek ? [S.filtr.stitek] : [], fav: false, custom: [] });
  if (typ) return otevri(typ);
  if (S.filtr.typ !== 'vse' && Kat.existuje(S.filtr.typ)) return otevri(S.filtr.typ);
  const d = dialog(h('div', { class: 'dlg-telo' },
    h('h2', null, L('Nová položka')),
    h('div', { class: 'typy-mrizka' },
      Kat.seznam().map((k) => h('button', { class: 'typ-volba', onclick: () => { d.close(); otevri(k.id); } },
        h('span', { class: 'avatar' }, ik(k.ikona)), L(k.nazev)))),
    h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, L('Zrušit')))));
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
    prvky.push(h('button', { type: 'button', class: 'btn ikonove', 'aria-label': L('Zobrazit ') + L(d.label), onclick: () => { inp.classList.toggle('tajne'); } }, ik('eye')));
  }
  let genTl = null;
  if (d.kind === 'password') {
    // Generovat pod polem hesla přes celou šířku, aby pole mělo celý řádek
    genTl = h('button', {
      type: 'button', class: 'btn gen-tl', 'aria-label': L('Vygenerovat heslo'), title: L('Otevře generátor hesel'),
      onclick: async () => { const v = await vyberHeslo(); if (v) { inp.value = v; inp.classList.remove('tajne'); inp.dispatchEvent(new Event('input')); } }
    }, ik('dice', 18), h('span', null, L('Generovat')));
  }
  inp.addEventListener('input', () => { const b = inp.closest('.f-pole'); if (b) { b.classList.remove('spatne'); b.querySelector('.f-chyba').textContent = ''; } });
  return h('div', { class: 'f-pole' },
    h('label', { for: id }, L(d.label), d.req ? h('span', { class: 'povinne' }, ' *') : null),
    h('div', { class: 'f-radek' }, prvky),
    genTl,
    d.kind === 'password' ? silomer(inp) : null,
    h('div', { class: 'f-chyba', 'aria-live': 'polite' }));
}

function editor(puvodni) {
  const p = kopie(puvodni);
  const titul = h('input', { class: 'inp', id: 'f-title', value: p.title, autocomplete: 'off', placeholder: L('např. Seznam e-mail, router v obýváku'), oninput: () => { const b = titul.closest('.f-pole'); b.classList.remove('spatne'); b.querySelector('.f-chyba').textContent = ''; } });
  const poleBox = h('div', { class: 'pole-box' });
  const precti = () => { poleBox.querySelectorAll('[data-kdbx]').forEach((el) => { p.f[el.dataset.kdbx] = el.value; }); };
  const kresliPole = () => { poleBox.replaceChildren(...Kat.vsechnaPole(Kat.def(p.type)).map((d) => polePrvek(d, p.f[d.kdbx]))); };
  kresliPole();
  const katSel = h('select', { class: 'inp', id: 'f-kat', onchange: () => { precti(); p.type = katSel.value; kresliPole(); nadpis.textContent = (p.id ? L('Upravit položku') : L('Nová položka')); } },
    Kat.seznam().map((k) => h('option', { value: k.id, selected: k.id === p.type }, L(k.nazev))));
  const stitky = h('input', { class: 'inp', id: 'f-tags', value: p.tags.join(', '), placeholder: L('např. práce, rodina'), autocomplete: 'off', list: 'stitky-list' });
  const stitkyList = h('datalist', { id: 'stitky-list' }, S.trezor.stitky().map(([t]) => h('option', { value: t })));
  const pozn = h('textarea', { class: 'inp', id: 'f-notes', rows: p.type === 'note' ? 10 : 3 }, p.notes);
  const fav = h('input', { type: 'checkbox', id: 'f-fav', checked: p.fav });
  const vlastni = h('div', { class: 'vlastni' });
  const pridejVlastni = (c) => {
    const n = h('input', { class: 'inp', value: c.name, placeholder: L('Název pole'), 'aria-label': L('Název pole') });
    const v = h('input', { class: 'inp' + (c.hidden ? ' mono tajne' : ''), value: c.value, placeholder: L('Hodnota'), 'aria-label': L('Hodnota'), type: 'text', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', 'data-1p-ignore': true, 'data-lpignore': 'true' });
    const sk = h('input', { type: 'checkbox', checked: c.hidden, onchange: () => { v.classList.toggle('tajne', sk.checked); v.classList.toggle('mono', sk.checked); } });
    const radek = h('div', { class: 'vlastni-radek' }, n, v,
      h('label', { class: 'check male', title: L('Skryté (šifrované) pole') }, sk, L('skryté')),
      h('button', { type: 'button', class: 'btn ikonove', 'aria-label': L('Odebrat pole'), onclick: () => radek.remove() }, ik('close', 18)));
    radek._data = () => ({ name: n.value.trim(), value: v.value, hidden: sk.checked });
    vlastni.append(radek);
  };
  p.custom.forEach(pridejVlastni);
  const prilohy = (p.prilohy || []).map((x) => Object.assign({}, x));
  // propojení: vlastní odkazy + položky, které odkazují sem (při uložení se sjednotí do této položky)
  const odkazy = p.id ? propojeneId(p) : (p.odkazy || []).slice();
  const chyba = h('p', { class: 'chyba-txt' });
  const nadpis = h('h2', null, p.id ? L('Upravit položku') : L('Nová položka'));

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
      if (!titul.value.trim()) ukaz(titul, L('Povinné pole'));
      for (const d of Kat.vsechnaPole(def)) {
        const el = poleBox.querySelector(`[data-kdbx="${CSS.escape(d.kdbx)}"]`);
        const r = Kat.over(d, p.f[d.kdbx]);
        if (r && r.chyba && el) ukaz(el, r.chyba);
        else if (r && r.pozor) pozor.push(d.label + ': ' + r.pozor);
      }
      if (prvni) { chyba.textContent = L('Oprav zvýrazněná pole.'); prvni.focus(); return; }
      for (const d of Kat.vsechnaPole(def)) if (p.f[d.kdbx] != null) p.f[d.kdbx] = Kat.uprav(d, p.f[d.kdbx]);
      if (pozor.length) toast(pozor.join(' · '), 'info');
      p.title = titul.value.trim();
      p.tags = stitky.value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
      p.notes = pozn.value;
      p.fav = fav.checked;
      p.custom = Array.from(vlastni.children, (r) => r._data()).filter((c) => c.name);
      const jmena = p.custom.map((c) => c.name);
      if (new Set(jmena).size !== jmena.length) { chyba.textContent = L('Vlastní pole musí mít různé názvy.'); return; }
      delete p.prilohy;
      p.odkazy = odkazy.slice();
      const id = S.trezor.ulozPolozku(p);
      await S.trezor.nastavPrilohy(id, prilohy);
      // zrušené propojení odebrat i z položek, které odkazovaly sem
      for (const q of S.trezor.polozky(false)) {
        if (q.id !== id && (q.odkazy || []).includes(id) && !odkazy.includes(q.id)) { q.odkazy = q.odkazy.filter((x) => x !== id); S.trezor.ulozPolozku(q); }
      }
      S.vybrana = id;
      dlg.close();
      S.sekce = 'trezor';
      vykresli();
      await uloz();
      toast(L('Uloženo'));
    }
  },
  nadpis,
  h('div', { class: 'f-pole' }, h('label', { for: 'f-title' }, L('Název (k čemu to je)'), h('span', { class: 'povinne' }, ' *')), titul, h('div', { class: 'f-chyba', 'aria-live': 'polite' })),
  h('div', { class: 'f-pole' }, h('label', { for: 'f-kat' }, L('Kategorie')), katSel),
  poleBox,
  h('div', { class: 'f-pole' }, h('label', { for: 'f-notes' }, p.type === 'note' ? L('Text poznámky') : L('Poznámka')), pozn),
  h('div', { class: 'f-pole' }, h('div', { class: 'f-label' }, L('Další pole')), vlastni,
    h('div', { class: 'akce vlevo' },
      h('button', { type: 'button', class: 'btn male', onclick: () => pridejVlastni({ name: '', value: '', hidden: false }) }, ik('plus', 16), L('Přidat pole')),
      h('button', { type: 'button', class: 'btn male', onclick: () => { if (!Array.from(vlastni.children).some((r) => r._data().name === 'otp')) pridejVlastni({ name: 'otp', value: '', hidden: true }); } }, ik('key', 16), L('Přidat 2FA klíč')))),
  propojeniEditor(p, odkazy),
  prilohyEditor(prilohy),
  h('div', { class: 'f-pole' }, h('label', { for: 'f-tags' }, L('Štítky (oddělené čárkou)')), stitky, stitkyList),
  h('label', { class: 'check' }, fav, L(' Oblíbená položka')),
  chyba,
  h('div', { class: 'akce' },
    h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, L('Zrušit')),
    h('button', { type: 'submit', class: 'btn primarni' }, L('Uložit'))));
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
    silaTxt.textContent = L('{0} · {1} bitů náhody', hd.txt, Math.round(r.bity));
  };
  const volby = h('div', { class: 'gen-volby' });
  const kresliVolby = () => {
    volby.replaceChildren();
    const rez = h('div', { class: 'segment', role: 'radiogroup' },
      [['heslo', L('Heslo ze znaků')], ['fraze', L('Fráze z českých slov')]].map(([v, t]) =>
        h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.rezim === v), class: o.rezim === v ? 'aktivni' : '', onclick: () => { o.rezim = v; kresliVolby(); generuj(); } }, t)));
    volby.append(rez);
    if (o.rezim === 'heslo') {
      const delkaVal = h('span', { class: 'hodnota' }, o.delka);
      volby.append(
        h('label', { class: 'rozsah' }, L('Délka '), delkaVal,
          h('input', { type: 'range', min: 8, max: 64, value: o.delka, oninput: (e) => { o.delka = +e.target.value; delkaVal.textContent = o.delka; generuj(); } })),
        ...[['velke', L('Velká písmena A–Z')], ['male', L('Malá písmena a–z')], ['cisla', L('Číslice 0–9')], ['symboly', L('Symboly !#$…')], ['bezZamenitelnych', L('Bez zaměnitelných znaků (0/O, 1/l)')]].map(([k, t]) =>
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o[k], onchange: (e) => { o[k] = e.target.checked; generuj(); } }), ' ' + t)));
    } else {
      const slovVal = h('span', { class: 'hodnota' }, o.slov);
      volby.append(
        h('label', { class: 'rozsah' }, L('Počet slov '), slovVal,
          h('input', { type: 'range', min: 3, max: 10, value: o.slov, oninput: (e) => { o.slov = +e.target.value; slovVal.textContent = o.slov; generuj(); } })),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.velkaPismena, onchange: (e) => { o.velkaPismena = e.target.checked; generuj(); } }), L(' Velké první písmeno')),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.cislo, onchange: (e) => { o.cislo = e.target.checked; generuj(); } }), L(' Přidat číslici')),
        h('label', { class: 'rozsah' }, L('Oddělovač '),
          h('select', { class: 'inp male', onchange: (e) => { o.oddelovac = e.target.value; generuj(); } },
            [['-', L('pomlčka -')], ['.', L('tečka .')], ['_', L('podtržítko _')], [' ', L('mezera')], ['', L('nic')]].map(([v, t]) => h('option', { value: v, selected: o.oddelovac === v }, t)))));
    }
  };
  kresliVolby();
  generuj();
  const hist = h('div', { class: 'gen-historie' });
  const kresliHist = () => {
    const g = S.genHistorie || [];
    hist.replaceChildren(g.length ? h('details', null, h('summary', null, L('Historie generátoru ({0})', g.length)),
      h('p', { class: 'drobne' }, L('Hesla, která jsi zkopíroval nebo použil. Drží se jen do zamknutí trezoru.')),
      h('ul', { class: 'gen-hist-seznam' }, g.map((x) => h('li', null, h('span', { class: 'mono' }, x.heslo), h('small', null, cas(x.cas)),
        smiKopirovatHesla() ? h('button', { type: 'button', class: 'btn ikonove', 'aria-label': L('Kopírovat'), onclick: () => kopiruj(x.heslo, L('Heslo zkopírováno')) }, ik('copy', 16)) : null)))) : '');
  };
  kresliHist();
  return h('div', { class: 'generator' },
    vystup, sila, silaTxt,
    h('div', { class: 'akce' },
      h('button', { type: 'button', class: 'btn', onclick: () => { generuj(); protoc(vystup, aktualni); } }, ik('refresh', 18), L('Znovu')),
      smiKopirovatHesla() ? h('button', { type: 'button', class: 'btn', onclick: () => { zapisGen(aktualni); kopiruj(aktualni, L('Heslo zkopírováno')); kresliHist(); } }, ik('copy', 18), L('Kopírovat')) : null,
      onPouzij ? h('button', { type: 'button', class: 'btn primarni', onclick: () => { zapisGen(aktualni); onPouzij(aktualni); } }, ik('check', 18), L('Použít')) : null),
    volby, hist);
}

function vyberHeslo() {
  return new Promise((res) => {
    let v = null;
    const d = dialog(h('div', { class: 'dlg-telo' }, h('h2', null, L('Generátor hesel')),
      genPanel((x) => { v = x; d.close(); }),
      h('div', { class: 'akce' }, h('button', { class: 'btn', onclick: () => d.close() }, L('Zrušit')))), { onclose: () => res(v) });
  });
}

function sekceGenerator() {
  return h('div', { class: 'obsah jeden-sloupec' }, h('section', { class: 'karta' },
    h('h1', null, L('Generátor hesel')),
    h('p', { class: 'drobne' }, L('Hesla vznikají kryptograficky bezpečnou náhodou přímo v zařízení.')),
    genPanel(null)));
}

// Wi‑Fi jako QR kód: telefon návštěvy se připojí naskenováním fotoaparátem
function wifiQR(p) {
  const esc = (x) => String(x || '').replace(/([\\;,:"])/g, '\\$1');
  const zab = String(p.f['Zabezpečení'] || '').toUpperCase();
  const typ = !p.f.Password || /OTEV|OPEN|ŽÁDN|NONE/.test(zab) ? 'nopass' : zab.includes('WEP') ? 'WEP' : 'WPA';
  const skryta = /^(ano|yes|true)$/i.test(String(p.f['Skrytá síť'] || ''));
  const data = 'WIFI:T:' + typ + ';S:' + esc(p.f.SSID) + ';' + (typ === 'nopass' ? '' : 'P:' + esc(p.f.Password) + ';') + (skryta ? 'H:true;' : '') + ';';
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  const qr = qrcode(0, 'M'); qr.addData(data, 'Byte'); qr.make();
  const obr = h('div', { class: 'qr-obr', role: 'img', 'aria-label': L('QR kód sítě {0}', p.f.SSID) });
  obr.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
  const d = dialog(h('div', { class: 'dlg-telo qr-dlg' },
    h('h2', null, p.f.SSID), obr,
    h('p', { class: 'drobne' }, L('Naskenuj fotoaparátem telefonu a připojíš se bez opisování hesla.')),
    h('div', { class: 'akce' }, h('button', { class: 'btn primarni', onclick: () => d.close() }, L('Zavřít')))));
}

// historie generátoru: jen v paměti, smaže se při zamknutí
function zapisGen(heslo) {
  if (!heslo) return;
  S.genHistorie = [{ heslo, cas: Date.now() }, ...(S.genHistorie || []).filter((x) => x.heslo !== heslo)].slice(0, 10);
}
