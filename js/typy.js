/* PassSAFE – kategorie položek.
   Každá položka má pevná základní pole (název, uživatelské jméno, e-mail, heslo, poznámka).
   Kategorie k nim přidává svá pole navíc. Seznam kategorií je uložený šifrovaně v trezoru
   (a synchronizuje se s ním); tady jsou jen výchozí kategorie a pomocné funkce. */
(function () {
  'use strict';

  // základní pole každé položky (klíč = název pole v KDBX)
  const ZAKLAD = [
    { kdbx: 'UserName', label: 'Uživatelské jméno', kind: 'text', autocomplete: 'username' },
    { kdbx: 'E-mail', label: 'E-mail', kind: 'email' },
    { kdbx: 'Password', label: 'Heslo', kind: 'password' }
  ];

  // druhy polí, ze kterých jde skládat kategorii
  const DRUHY = [
    ['text', 'Text'],
    ['secret', 'Skryté (heslo, PIN, kód)'],
    ['url', 'Webová adresa'],
    ['email', 'E-mail'],
    ['number', 'Číslo'],
    ['date', 'Datum'],
    ['textarea', 'Víceřádkový text'],
    ['secretarea', 'Skrytý víceřádkový text'],
    ['select', 'Výběr ze seznamu']
  ];

  // druhy polí, které se v KDBX ukládají jako chráněné (šifrované i v paměti)
  const CHRANENE = new Set(['password', 'secret', 'secretarea']);

  const OTP = { kdbx: 'otp', label: '2FA – tajný klíč nebo otpauth:// adresa', kind: 'secret' };
  const KODY = { kdbx: 'Záložní kódy', label: 'Záložní kódy', kind: 'secretarea' };
  const UMISTENI = { kdbx: 'Umístění', label: 'Umístění', kind: 'text' };

  const VYCHOZI = [
    { id: 'web', nazev: 'Weby', ikona: 'web', pole: [{ kdbx: 'URL', label: 'Webová adresa', kind: 'url' }, OTP] },
    {
      id: 'email', nazev: 'Google a e-mail', ikona: 'mail', pole: [
        { kdbx: 'Poskytovatel', label: 'Poskytovatel', kind: 'select', opts: ['Gmail', 'Seznam', 'Outlook', 'iCloud', 'Centrum', 'Jiný'] },
        OTP, KODY,
        { kdbx: 'Obnovovací e-mail', label: 'Obnovovací e-mail', kind: 'email' },
        { kdbx: 'Obnovovací telefon', label: 'Obnovovací telefon', kind: 'text' },
        { kdbx: 'IMAP/SMTP server', label: 'IMAP/SMTP server', kind: 'text' }
      ]
    },
    {
      id: 'microsoft', nazev: 'Microsoft', ikona: 'ms', pole: [
        { kdbx: 'PIN Windows', label: 'PIN Windows', kind: 'secret' },
        OTP,
        { kdbx: 'Obnovovací kód', label: 'Obnovovací kód', kind: 'secret' },
        { kdbx: 'Produktové klíče', label: 'Produktové klíče a licence', kind: 'secretarea' }
      ]
    },
    {
      id: 'wifi', nazev: 'Wi-Fi', ikona: 'wifi', pole: [
        { kdbx: 'SSID', label: 'Název sítě (SSID)', kind: 'text' },
        { kdbx: 'Zabezpečení', label: 'Zabezpečení', kind: 'select', opts: ['WPA2', 'WPA3', 'WPA2/WPA3', 'WPA', 'WEP', 'Otevřená'] },
        { kdbx: 'Skrytá síť', label: 'Skrytá síť', kind: 'select', opts: ['Ne', 'Ano'] },
        UMISTENI
      ]
    },
    {
      id: 'hardware', nazev: 'Hardware', ikona: 'hw', pole: [
        { kdbx: 'Zařízení', label: 'Zařízení / model', kind: 'text' },
        { kdbx: 'Adresa správy', label: 'Adresa správy (IP / URL)', kind: 'url' },
        { kdbx: 'PIN', label: 'PIN / servisní kód', kind: 'secret' },
        { kdbx: 'MAC adresa', label: 'MAC adresa', kind: 'text' },
        { kdbx: 'Sériové číslo', label: 'Sériové číslo', kind: 'text' },
        UMISTENI
      ]
    },
    {
      id: 'game', nazev: 'Hry', ikona: 'game', pole: [
        { kdbx: 'Platforma', label: 'Platforma', kind: 'select', opts: ['Steam', 'Battle.net', 'Epic Games', 'Riot Games', 'EA app', 'Ubisoft Connect', 'GOG', 'Xbox / Microsoft', 'PlayStation Network', 'Nintendo', 'Rockstar', 'Jiná'] },
        OTP, KODY
      ]
    },
    { id: 'note', nazev: 'Poznámky', ikona: 'note', pole: [] },
    {
      id: 'card', nazev: 'Platební karty', ikona: 'card', pole: [
        { kdbx: 'Držitel', label: 'Držitel', kind: 'text' },
        { kdbx: 'Číslo karty', label: 'Číslo karty', kind: 'secret' },
        { kdbx: 'Platnost', label: 'Platnost (MM/RR)', kind: 'text' },
        { kdbx: 'CVV', label: 'CVV', kind: 'secret' },
        { kdbx: 'PIN', label: 'PIN', kind: 'secret' },
        { kdbx: 'Banka', label: 'Banka', kind: 'text' }
      ]
    },
    { id: 'custom', nazev: 'Vlastní', ikona: 'custom', pole: [] }
  ];

  const STANDARD = ['Title', 'UserName', 'Password', 'URL', 'Notes'];
  const ZAKLAD_KLICE = new Set(['Title', 'Notes', ...ZAKLAD.map((z) => z.kdbx)]);

  const kopie = (x) => JSON.parse(JSON.stringify(x));
  let seznam = kopie(VYCHOZI);

  const Kat = {
    ZAKLAD, DRUHY, CHRANENE, STANDARD, ZAKLAD_KLICE,
    vychozi: () => kopie(VYCHOZI),
    nastav(s) { seznam = Array.isArray(s) && s.length ? kopie(s) : kopie(VYCHOZI); },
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
