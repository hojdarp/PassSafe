/* PassSAFE – definice typů položek (šablony).
   Každé pole: k = klíč v aplikaci, label = popisek, kind = druh pole,
   kdbx = název pole v KDBX souboru, req = povinné, opts = volby výběru. */
(function () {
  'use strict';

  const PLATFORMY = ['Steam', 'Battle.net', 'Epic Games', 'Riot Games', 'EA app', 'Ubisoft Connect',
    'GOG', 'Xbox / Microsoft', 'PlayStation Network', 'Nintendo', 'Rockstar', 'Jiná'];

  const TYPY = {
    web: {
      nazev: 'Web / aplikace', mnozne: 'Weby', skupina: 'Weby', ikona: '🌐', barva: 'web',
      titulek: 'Název',
      pole: [
        { k: 'username', label: 'Uživatel / e-mail', kind: 'text', kdbx: 'UserName', autocomplete: 'username' },
        { k: 'password', label: 'Heslo', kind: 'password', kdbx: 'Password', req: true },
        { k: 'url', label: 'Webová adresa', kind: 'url', kdbx: 'URL' },
        { k: 'otp', label: '2FA – tajný klíč nebo otpauth:// adresa', kind: 'secret', kdbx: 'otp' }
      ],
      podtitul: (i) => i.f.username || hostname(i.f.url)
    },
    wifi: {
      nazev: 'Wi-Fi síť', mnozne: 'Wi-Fi', skupina: 'Wi-Fi', ikona: '📶', barva: 'wifi',
      titulek: 'Název (jinak se použije SSID)',
      pole: [
        { k: 'ssid', label: 'Název sítě (SSID)', kind: 'text', kdbx: 'SSID', req: true },
        { k: 'password', label: 'Heslo', kind: 'password', kdbx: 'Password' },
        { k: 'security', label: 'Zabezpečení', kind: 'select', kdbx: 'Zabezpečení', opts: ['WPA2', 'WPA3', 'WPA2/WPA3', 'WPA', 'WEP', 'Otevřená'], def: 'WPA2' },
        { k: 'hidden', label: 'Skrytá síť', kind: 'select', kdbx: 'Skrytá síť', opts: ['Ne', 'Ano'], def: 'Ne' },
        { k: 'location', label: 'Umístění', kind: 'text', kdbx: 'Umístění' }
      ],
      podtitul: (i) => [i.f.ssid !== i.title ? i.f.ssid : '', i.f.security, i.f.location].filter(Boolean).join(' · ')
    },
    game: {
      nazev: 'Herní účet', mnozne: 'Hry', skupina: 'Hry', ikona: '🎮', barva: 'game',
      titulek: 'Název (např. Steam – hlavní účet)',
      pole: [
        { k: 'platform', label: 'Platforma', kind: 'select', kdbx: 'Platforma', opts: PLATFORMY, def: 'Steam', req: true },
        { k: 'username', label: 'Uživatel', kind: 'text', kdbx: 'UserName', req: true, autocomplete: 'username' },
        { k: 'password', label: 'Heslo', kind: 'password', kdbx: 'Password', req: true },
        { k: 'email', label: 'E-mail účtu', kind: 'text', kdbx: 'E-mail' },
        { k: 'otp', label: '2FA – tajný klíč nebo otpauth:// adresa', kind: 'secret', kdbx: 'otp' },
        { k: 'codes', label: 'Záložní kódy', kind: 'secretarea', kdbx: 'Záložní kódy' }
      ],
      podtitul: (i) => [i.f.platform, i.f.username].filter(Boolean).join(' · ')
    },
    note: {
      nazev: 'Poznámka', mnozne: 'Poznámky', skupina: 'Poznámky', ikona: '📝', barva: 'note',
      titulek: 'Název',
      pole: [],
      podtitul: (i) => (i.notes || '').split('\n')[0].slice(0, 60)
    },
    card: {
      nazev: 'Platební karta', mnozne: 'Karty', skupina: 'Karty', ikona: '💳', barva: 'card',
      titulek: 'Název (např. Debetní karta ČSOB)',
      pole: [
        { k: 'holder', label: 'Držitel', kind: 'text', kdbx: 'Držitel' },
        { k: 'number', label: 'Číslo karty', kind: 'secret', kdbx: 'Číslo karty', req: true, inputmode: 'numeric' },
        { k: 'expiry', label: 'Platnost (MM/RR)', kind: 'text', kdbx: 'Platnost', placeholder: '12/29' },
        { k: 'cvv', label: 'CVV', kind: 'secret', kdbx: 'CVV', inputmode: 'numeric' },
        { k: 'pin', label: 'PIN', kind: 'secret', kdbx: 'PIN', inputmode: 'numeric' }
      ],
      podtitul: (i) => {
        const n = (i.f.number || '').replace(/\D/g, '');
        return [i.f.holder, n ? '•••• ' + n.slice(-4) : '', i.f.expiry].filter(Boolean).join(' · ');
      }
    },
    custom: {
      nazev: 'Vlastní', mnozne: 'Vlastní', skupina: 'Vlastní', ikona: '🗂️', barva: 'custom',
      titulek: 'Název',
      pole: [],
      podtitul: (i) => i.custom.map((c) => c.name).slice(0, 3).join(', ')
    }
  };

  const PORADI = ['web', 'wifi', 'game', 'note', 'card', 'custom'];

  // druhy polí, která jsou v KDBX chráněná (šifrovaná i v paměti)
  const CHRANENE = new Set(['password', 'secret', 'secretarea']);

  function hostname(url) {
    if (!url) return '';
    try { return new URL(/^[a-z]+:\/\//i.test(url) ? url : 'https://' + url).hostname; } catch (e) { return url; }
  }

  window.PS_TYPY = { TYPY, PORADI, CHRANENE, PLATFORMY, hostname };
})();
