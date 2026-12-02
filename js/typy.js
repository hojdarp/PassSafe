/* PassSAFE – kategorie položek.
   Každá položka má pevná základní pole (název, uživatelské jméno, e-mail, heslo, poznámka).
   Kategorie k nim přidává svá pole navíc. Seznam kategorií je uložený šifrovaně v trezoru
   (a synchronizuje se s ním); tady jsou jen výchozí kategorie a pomocné funkce. */
(function () {
  'use strict';

  // základní pole každé položky (klíč = název pole v KDBX)
  const ZAKLAD = [
    { kdbx: 'UserName', label: 'Uživatelské jméno', kind: 'text', autocomplete: 'username' },
    { kdbx: 'E-mail', label: 'E-mail', kind: 'email', check: 'email' },
    { kdbx: 'Password', label: 'Heslo', kind: 'password' }
  ];

  // druhy polí, ze kterých jde skládat kategorii
  const DRUHY = [
    ['text', 'Text'],
    ['secret', L('Skryté (heslo, PIN, kód)')],
    ['url', L('Webová adresa')],
    ['email', 'E-mail'],
    ['number', L('Číslo')],
    ['date', L('Datum')],
    ['textarea', L('Víceřádkový text')],
    ['secretarea', L('Skrytý víceřádkový text')],
    ['select', L('Výběr ze seznamu')]
  ];

  // druhy polí, které se v KDBX ukládají jako chráněné (šifrované i v paměti)
  // otisky (FNV-1a) kategorií tak, jak je uložily starší verze s původními výchozími názvy a poli
  const STARE_VYCHOZI = new Set(['1udc6h6', '1evwaga', '1fuix3x', '1bnx6h5', '1id5r2a', '1p7d0l4', '12zbltn', '1lya4eo', '8u95c2', 'rrt00m', '1yerygp']);
  function otisk(t) { let x = 0x811c9dc5; for (const c of t) { x ^= c.codePointAt(0); x = Math.imul(x, 16777619) >>> 0; } return x.toString(36); }
  const CHRANENE = new Set(['password', 'secret', 'secretarea']);

  const KODY = { kdbx: 'Záložní kódy', label: 'Záložní kódy', kind: 'secretarea' };
  const UMISTENI = { kdbx: 'Umístění', label: 'Umístění', kind: 'text' };

  const VYCHOZI = [
    { id: 'web', nazev: 'Weby', ikona: 'web', pole: [{ kdbx: 'URL', label: 'Webová adresa', kind: 'url', check: 'url' }] },
    {
      id: 'email', nazev: 'E-maily', ikona: 'mail', pole: [
        { kdbx: 'Obnovovací e-mail', label: 'Obnovovací e-mail', kind: 'email', check: 'email' },
        { kdbx: 'Obnovovací telefon', label: 'Obnovovací telefon', kind: 'text', check: 'phone' },
        { kdbx: 'IMAP/SMTP server', label: 'IMAP/SMTP server', kind: 'text', check: 'host' }
      ]
    },
    {
      id: 'microsoft', nazev: 'Microsoft', ikona: 'ms', pole: [
        { kdbx: 'PIN Windows', label: 'PIN Windows', kind: 'secret', check: 'pinwin' },
        { kdbx: 'Produktové klíče', label: 'Produktové klíče a licence', kind: 'secretarea', check: 'prodkey' }
      ]
    },
    { id: 'wifi', nazev: 'Wi-Fi', ikona: 'wifi', pole: [{ kdbx: 'SSID', label: 'Název sítě (SSID)', kind: 'text', check: 'ssid', req: true }] },
    {
      id: 'hardware', nazev: 'Hardware', ikona: 'hw', pole: [
        { kdbx: 'Zařízení', label: 'Zařízení / model', kind: 'text' },
        { kdbx: 'Adresa správy', label: 'Adresa správy (IP / URL)', kind: 'url', check: 'ipurl' },
        { kdbx: 'PIN', label: 'PIN / servisní kód', kind: 'secret' },
        UMISTENI
      ]
    },
    {
      id: 'game', nazev: 'Herní klienti', ikona: 'game', pole: [
        { kdbx: 'Platforma', label: 'Platforma', kind: 'select', opts: ['Steam', 'Battle.net', 'Epic Games', 'Riot Games', 'EA app', 'Ubisoft Connect', 'GOG', 'Xbox / Microsoft', 'PlayStation Network', 'Nintendo', 'Rockstar', 'Jiná'] },
        KODY
      ]
    },
    { id: 'note', nazev: 'Poznámky', ikona: 'note', pole: [] },
    {
      id: 'card', nazev: 'Platební karty', ikona: 'card', pole: [
        { kdbx: 'Držitel', label: 'Držitel', kind: 'text', req: true },
        { kdbx: 'Číslo karty', label: 'Číslo karty', kind: 'secret', check: 'card', req: true },
        { kdbx: 'Platnost', label: 'Platnost (MM/RR)', kind: 'text', check: 'expiry', req: true },
        { kdbx: 'CVV', label: 'CVV', kind: 'secret', check: 'cvv', req: true },
        { kdbx: 'PIN', label: 'PIN', kind: 'secret', check: 'pin46' },
        { kdbx: 'Banka', label: 'Banka', kind: 'text' }
      ]
    },
    { id: 'custom', nazev: 'Vlastní', ikona: 'custom', pole: [] }
  ];

  // Kontrola vyplněného pole. Vrací null (v pořádku), { chyba } (nejde uložit) nebo { pozor } (jen upozornění).
  const RE = {
    email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
    phone: /^\+?[0-9][0-9 ()/-]{5,19}$/,
    host: /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?$/i,
    ipv4: /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(:\d{1,5})?$/,
    prodkey: /[A-Z0-9]{5}(-[A-Z0-9]{5}){4}/i
  };
  function platnaUrl(v) {
    try {
      const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : 'https://' + v);
      return !!u.hostname && (u.hostname.includes('.') || u.hostname === 'localhost' || /^\[/.test(u.hostname));
    } catch (e) { return false; }
  }
  function luhn(c) {
    let s = 0;
    for (let i = 0; i < c.length; i++) { let d = +c[c.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } s += d; }
    return s % 10 === 0;
  }
  function over(d, v) {
    v = String(v == null ? '' : v);
    const t = v.trim();
    if (!t) return d.req ? { chyba: L('Povinné pole') } : null;
    const druh = d.check || ({ email: 'email', url: 'url' })[d.kind];
    switch (druh) {
      case 'email': return RE.email.test(t) ? null : { chyba: L('Zadej e-mail ve tvaru jmeno@domena.cz') };
      case 'url': return platnaUrl(t) ? null : { chyba: L('Neplatná webová adresa') };
      case 'ipurl': return RE.ipv4.test(t) || platnaUrl(t) ? null : { chyba: L('Zadej IP adresu (192.168.1.1) nebo webovou adresu') };
      case 'phone': return RE.phone.test(t) ? null : { chyba: L('Zadej telefon, např. +420 777 123 456') };
      case 'host': return RE.host.test(t) ? null : { chyba: L('Zadej název serveru, např. imap.seznam.cz nebo smtp.gmail.com:587') };
      case 'pinwin': return /^\d{4,16}$/.test(t) ? null : { chyba: L('PIN má 4 až 16 číslic') };
      case 'pin46': return /^\d{4,6}$/.test(t) ? null : { chyba: L('PIN má 4 až 6 číslic') };
      case 'cvv': return /^\d{3,4}$/.test(t) ? null : { chyba: L('CVV má 3 nebo 4 číslice') };
      case 'ssid': return new TextEncoder().encode(t).length <= 32 ? null : { chyba: L('Název sítě má nejvýš 32 znaků') };
      case 'prodkey': {
        const spatne = t.split('\n').map((x) => x.trim()).filter(Boolean).filter((x) => !RE.prodkey.test(x));
        return spatne.length ? { chyba: L('Každý řádek musí obsahovat klíč XXXXX-XXXXX-XXXXX-XXXXX-XXXXX') } : null;
      }
      case 'card': {
        const c = t.replace(/[\s-]/g, '');
        if (!/^\d{13,19}$/.test(c)) return { chyba: L('Číslo karty má 13 až 19 číslic') };
        return luhn(c) ? null : { chyba: L('Číslo karty není platné (překlep?)') };
      }
      case 'expiry': {
        const m = t.match(/^(\d{2})\s*\/\s*(\d{2})$/);
        if (!m || +m[1] < 1 || +m[1] > 12) return { chyba: L('Zadej platnost ve tvaru MM/RR, např. 08/29') };
        const now = new Date(), konec = new Date(2000 + +m[2], +m[1], 1);
        return konec <= now ? { pozor: L('Karta je prošlá') } : null;
      }
      default:
        if (d.kind === 'number' && !/^[0-9 .,+-]+$/.test(t)) return { chyba: L('Zadej číslo') };
        return null;
    }
  }
  // úprava hodnoty před uložením (ořezání mezer, doplnění https://)
  function uprav(d, v) {
    let t = String(v == null ? '' : v);
    if (d.kind !== 'textarea' && d.kind !== 'secretarea' && d.kind !== 'password') t = t.trim();
    if (t && (d.check === 'url' || (!d.check && d.kind === 'url')) && !/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = 'https://' + t;
    if (t && d.check === 'expiry') t = t.replace(/\s+/g, '');
    return t;
  }

  const STANDARD = ['Title', 'UserName', 'Password', 'URL', 'Notes'];
  const ZAKLAD_KLICE = new Set(['Title', 'Notes', ...ZAKLAD.map((z) => z.kdbx)]);

  const kopie = (x) => JSON.parse(JSON.stringify(x));
  let seznam = kopie(VYCHOZI);

  const Kat = {
    ZAKLAD, DRUHY, CHRANENE, STANDARD, ZAKLAD_KLICE, over, uprav,
    vychozi: () => kopie(VYCHOZI),
    // nový trezor začíná s menším výběrem; ostatní kategorie zůstávají pro starší trezory
    vychoziNove: () => kopie(VYCHOZI.filter((k) => ['web', 'email', 'wifi', 'card', 'note', 'custom'].includes(k.id))),
    // Vrací true, když převedl nezměněné kategorie ze starších výchozích (2.0–2.0.4) na současné.
    nastav(s) {
      seznam = Array.isArray(s) && s.length ? kopie(s) : kopie(VYCHOZI);
      let zmena = false;
      seznam = seznam.map((k) => {
        const nova = VYCHOZI.find((v) => v.id === k.id);
        if (nova && STARE_VYCHOZI.has(otisk(JSON.stringify(k)))) { zmena = true; return kopie(nova); }
        return k;
      });
      return zmena;
    },
    seznam: () => seznam,
    existuje: (id) => seznam.some((k) => k.id === id),
    // definice kategorie; neznámá kategorie se chová jako „Vlastní“
    def(id) {
      return seznam.find((k) => k.id === id) || seznam.find((k) => k.id === 'custom') ||
        { id: id || 'custom', nazev: 'Vlastní', ikona: 'custom', pole: [] };
    },
    noveId(nazev) {
      const z = String(nazev || 'kategorie').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kategorie';
      let id = z, i = 2;
      while (seznam.some((k) => k.id === id)) id = z + '-' + i++;
      return id;
    },
    // název pole v KDBX pro nové pole kategorie (nesmí kolidovat se základními poli)
    klicPole(label, obsazene) {
      let k = String(label || 'Pole').trim().replace(/^PassSAFE\./, '') || 'Pole';
      if (STANDARD.includes(k) || ZAKLAD_KLICE.has(k)) k += ' (vlastní)';
      let x = k, i = 2;
      while (obsazene.has(x)) x = k + ' ' + i++;
      return x;
    },
    // druh pole podle KDBX klíče napříč kategoriemi (pro zobrazení)
    vsechnaPole(def) { return [...ZAKLAD, ...def.pole]; }
  };

  function hostname(url) {
    if (!url) return '';
    try { return new URL(/^[a-z]+:\/\//i.test(url) ? url : 'https://' + url).hostname; } catch (e) { return url; }
  }

  // krátký popisek položky v seznamu
  function podtitul(p) {
    const f = p.f;
    if (p.type === 'card') {
      const n = (f['Číslo karty'] || '').replace(/\D/g, '');
      return [f['Držitel'], n ? '•••• ' + n.slice(-4) : '', f['Platnost']].filter(Boolean).join(' · ');
    }
    if (p.type === 'wifi') return [f.SSID !== p.title ? f.SSID : '', f['Zabezpečení'], f['Umístění']].filter(Boolean).join(' · ');
    const casti = [f.UserName || f['E-mail'] || hostname(f.URL)];
    const def = Kat.def(p.type);
    for (const d of def.pole) {
      if (casti.filter(Boolean).length >= 2) break;
      if (CHRANENE.has(d.kind) || d.kdbx === 'URL' || !f[d.kdbx]) continue;
      casti.push(d.kind === 'url' ? hostname(f[d.kdbx]) : f[d.kdbx]);
    }
    const t = casti.filter(Boolean).join(' · ');
    return t || (p.notes || '').split('\n')[0].slice(0, 60);
  }

  window.PS_Kat = Kat;
  window.PS_TYPY = { hostname, podtitul };
})();
