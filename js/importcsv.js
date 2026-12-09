/* PassSAFE – import z CSV (aWallet, Chrome, Bitwarden, LastPass, KeePass, 1Password…).
   Vše běží jen v prohlížeči. Výstup: pole položek ve tvaru, který bere Trezor.ulozPolozku. */
(function () {
  'use strict';

  // RFC 4180: uvozovky, zdvojené uvozovky, nové řádky uvnitř hodnoty; oddělovač , ; nebo tabulátor
  function parsuj(text) {
    text = text.replace(/^﻿/, '');
    const prvni = text.split(/\r?\n/, 1)[0] || '';
    const sep = [',', ';', '\t'].map((s) => [s, prvni.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const radky = []; let radek = [], pole = '', uvoz = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (uvoz) {
        if (c === '"') { if (text[i + 1] === '"') { pole += '"'; i++; } else uvoz = false; }
        else pole += c;
      } else if (c === '"' && pole === '') uvoz = true;
      else if (c === sep) { radek.push(pole); pole = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        radek.push(pole); pole = '';
        if (radek.some((x) => x !== '')) radky.push(radek);
        radek = [];
      } else pole += c;
    }
    radek.push(pole);
    if (radek.some((x) => x !== '')) radky.push(radek);
    return radky;
  }

  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

  // sloupec → cíl
  const MAPA = {
    title: ['title', 'name', 'account', 'nazev', 'card name', 'description', 'popis', 'polozka', 'entry'],
    user: ['username', 'login', 'user', 'user name', 'login name', 'login username', 'uzivatelske jmeno', 'uzivatel', 'jmeno', 'account name'],
    pass: ['password', 'heslo', 'login password', 'pass', 'passwd'],
    url: ['url', 'website', 'web site', 'web', 'login uri', 'uri', 'address', 'adresa', 'web address', 'site'],
    email: ['email', 'e mail', 'mail', 'email address'],
    notes: ['note', 'notes', 'comment', 'comments', 'extra', 'poznamka', 'poznamky'],
    folder: ['folder', 'group', 'grouping', 'category', 'kategorie', 'slozka', 'skupina', 'type'],
    otp: ['totp', 'otp', 'otpauth', 'login totp', 'one time password'],
    fav: ['favorite', 'fav', 'oblibene'],
    cislo: ['card number', 'cardnumber', 'number', 'cislo karty'],
    drzitel: ['holder', 'card holder', 'cardholder', 'cardholder name', 'drzitel'],
    cvv: ['security code', 'cvv', 'cvc', 'cvv2'],
    platnost: ['expiration', 'expiry', 'expiration date', 'expires', 'platnost', 'valid thru'],
    pin: ['pin', 'pin code'],
    banka: ['bank', 'banka', 'bank name']
  };
  const IGNOROVAT = new Set(['reprompt', 'fields', 'login fido2credentials', 'id', 'uuid', 'created', 'modified', 'last modified', 'timecreated', 'timelastused', 'timepasswordchanged']);

  function mapujHlavicku(hl) {
    const n = hl.map(norm), m = {};
    const bank = n.includes('bank') && !n.includes('card number');
    n.forEach((h, i) => {
      if (IGNOROVAT.has(h)) return;
      // aWallet „Banking“: Bank = název, Name = uživatel
      if (bank && h === 'bank') { m[i] = 'title'; return; }
      if (bank && h === 'name') { m[i] = 'user'; return; }
      for (const [cil, jmena] of Object.entries(MAPA)) if (jmena.includes(h) && !Object.values(m).includes(cil)) { m[i] = cil; return; }
    });
    // bez sloupce s názvem vezmi první sloupec (aWallet: první sloupec = popis)
    if (!Object.values(m).includes('title') && m[0] === undefined) m[0] = 'title';
    return m;
  }

  function kategorie(zdroj, p, Kat) {
    const k = norm(zdroj);
    const ex = (id) => Kat.existuje(id) ? id : null;
    let typ = null;
    if (p.karta) typ = ex('card');
    else if (/wi ?fi|wlan/.test(k)) typ = ex('wifi');
    else if (/mail/.test(k)) typ = ex('email');
    else if (/game|hry|steam/.test(k)) typ = ex('game');
    else if (/note|poznam/.test(k)) typ = ex('note');
    else if (/microsoft|windows/.test(k)) typ = ex('microsoft');
    else if (/hardware|router|device|zariz/.test(k)) typ = ex('hardware');
    else if (/web|shop|internet|login/.test(k)) typ = ex('web');
    if (!typ) typ = p.f.URL ? ex('web') : null;
    if (!typ && !p.f.Password && !p.f.UserName && p.notes) typ = ex('note');
    return typ || ex('custom') || Kat.seznam()[0].id;
  }

  // Cíle pro výběr v mapování (klíč, popis)
  const CILE = [
    ['', L('— nepřevádět —')], ['title', L('Název')], ['user', L('Uživatelské jméno')], ['pass', L('Heslo')], ['email', L('E-mail')],
    ['url', L('Webová adresa')], ['notes', L('Poznámka')], ['folder', L('Štítek (složka / skupina)')], ['fav', L('Oblíbené (ano/ne)')],
    ['cislo', L('Karta: číslo')], ['drzitel', L('Karta: držitel')], ['platnost', L('Karta: platnost')], ['cvv', L('Karta: CVV')], ['pin', L('PIN')],
    ['banka', L('Banka')], ['otp', L('2FA tajný klíč')], ['vlastni', L('Vlastní pole (pod názvem sloupce)')], ['vlastni_skryte', L('Vlastní skryté pole')]
  ];

  // soubory: [{name, text}] → [{name, hlavicka, radky, mapa: {index: cil}, typ: 'auto'|id}]
  function analyzuj(soubory) {
    return soubory.map((s) => {
      const vse = parsuj(s.text);
      const hlavicka = vse[0] || [], mapa = mapujHlavicku(hlavicka);
      hlavicka.forEach((h, i) => { if (mapa[i] === undefined) mapa[i] = IGNOROVAT.has(norm(h)) ? '' : /pass|heslo|pin|code|kod|secret|klic|key/i.test(h) ? 'vlastni_skryte' : 'vlastni'; });
      return { name: s.name, hlavicka, radky: vse.slice(1), mapa, typ: 'auto' };
    });
  }

  // analyzy → { polozky, souhrn: [{soubor, pocet}] }
  function preved(analyzy, Kat) {
    const polozky = [], souhrn = [];
    for (const s of analyzy) {
      const hl = s.hlavicka, mapa = s.mapa, radky = [hl].concat(s.radky);
      if (radky.length < 2) { souhrn.push({ soubor: s.name, pocet: 0 }); continue; }
      const zdrojNazev = s.name.replace(/\.csv$/i, '');
      let pocet = 0;
      for (const r of radky.slice(1)) {
        const p = { id: null, type: null, title: '', f: {}, notes: '', tags: [], fav: false, custom: [] };
        let slozka = '', karta = false;
        r.forEach((v, i) => {
          v = String(v == null ? '' : v).trim();
          if (!v) return;
          const cil = mapa[i];
          switch (cil) {
            case 'title': p.title = v; break;
            case 'user': p.f.UserName = v; break;
            case 'pass': p.f.Password = v; break;
            case 'url': p.f.URL = v; break;
            case 'email': p.f['E-mail'] = v; break;
            case 'notes': p.notes = p.notes ? p.notes + '\n' + v : v; break;
            case 'folder': slozka = v; break;
            case 'otp': p.custom.push({ name: 'otp', value: v, hidden: true }); break;
            case 'fav': p.fav = /^(1|true|ano|yes)$/i.test(v); break;
            case 'cislo': p.f['Číslo karty'] = v.replace(/\s+/g, ' '); karta = true; break;
            case 'drzitel': p.f['Držitel'] = v; break;
            case 'cvv': p.f.CVV = v; break;
            case 'platnost': p.f.Platnost = v; break;
            case 'pin': p.f.PIN = v; break;
            case 'banka': p.f.Banka = v; break;
            case 'vlastni': case 'vlastni_skryte': {
              const jm = (hl[i] || 'Pole ' + (i + 1)).trim();
              p.custom.push({ name: jm, value: v, hidden: cil === 'vlastni_skryte' });
              break;
            }
            default: break;
          }
        });
        if (!p.title && !p.f.UserName && !p.f.Password && !p.notes && !karta) continue;
        p.karta = karta;
        p.type = s.typ && s.typ !== 'auto' && Kat.existuje(s.typ) ? s.typ : kategorie(slozka + ' ' + zdrojNazev, p, Kat);
        delete p.karta;
        if (p.type !== 'card') {
          // pole karty mimo kartu → vlastní pole
          for (const k of ['Číslo karty', 'Držitel', 'CVV', 'Platnost', 'Banka']) if (p.f[k]) { p.custom.push({ name: k, value: p.f[k], hidden: k === 'CVV' || k === 'Číslo karty' }); delete p.f[k]; }
        }
        if (!p.title) p.title = p.f.UserName || p.f['E-mail'] || p.f.URL || 'Bez názvu';
        if (slozka) p.tags.push(slozka.slice(0, 40));
        polozky.push(p); pocet++;
      }
      souhrn.push({ soubor: s.name, pocet });
    }
    return { polozky, souhrn };
  }

  const klicDuplicity = (p) => [norm(p.title), p.f.UserName || '', p.f.Password || '', p.f['Číslo karty'] || ''].join('\u0001');

  window.PS_ImportCSV = { parsuj, analyzuj, preved, klicDuplicity, CILE };
})();
