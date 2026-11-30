# PassSAFE – trezor hesel

Osobní šifrovaný správce hesel jako PWA (instalovatelná webová aplikace) pro Chrome na PC a Androidu.
Trezor je jeden soubor ve formátu **KeePass KDBX4**, takže ho kdykoli otevřeš i v KeePassXC nebo KeePassDX.

## Spuštění na PC (lokálně)
1. Dvojklik na `spustit.bat` – otevře se `http://localhost:8080`.
2. V Chromu klikni v adresním řádku na ikonu „Nainstalovat“ → PassSAFE se objeví jako aplikace.

Na Android a pro synchronizaci přes Google Disk je potřeba HTTPS adresa (GitHub Pages, fáze 2).

## Co umí (fáze 1)
- Trezor KDBX4: Argon2id (64 MiB, 3 průchody) + AES-256, kontrola integrity HMAC-SHA256.
- 6 typů položek: web/aplikace, Wi-Fi, herní účet, poznámka, platební karta, vlastní. Ke každé vlastní pole.
- Oblíbené, štítky, hledání (bez ohledu na diakritiku), filtry podle typu, koš s obnovou.
- Historie změn každé položky (uvnitř KDBX) a historie posledních 20 verzí celého trezoru.
- Generátor hesel (znaky) a frází z 2048 českých slov.
- Kopírování jedním klepnutím, schránka se po 30 s smaže.
- Automatický zámek po nečinnosti a při skrytí aplikace.
- Zálohy: stažení .kdbx, automatický zápis do propojeného souboru na PC, obnova z historie, import .kdbx.
- Tisk záchranného listu. Režim podle systému (světlý/tmavý), tyrkysový akcent. Funguje offline.

## Synchronizace (fáze 2)
Zašifrovaný trezor se synchronizuje přes NAS (WebDAV za Tailscale). Synology Cloud Sync ho zrcadlí na Google Disk.
Změny ze dvou zařízení se slučují (KDBX merge: novější úprava vyhrává, starší jde do historie položky, mazání se přenáší).
Bez spojení se změny ukládají v zařízení a odešlou se později. Údaje k NAS jsou uložené šifrovaně uvnitř trezoru.

## Struktura
| Soubor | Účel |
| --- | --- |
| `index.html` | vstup aplikace |
| `js/typy.js` | šablony typů položek a jejich polí |
| `js/trezor.js` | KDBX4 soubor, šifrování, převod položek |
| `js/uloziste.js` | IndexedDB, historie verzí, propojený soubor |
| `js/webdav.js` | synchronizace se souborem na NAS (WebDAV, ETag) |
| `js/generator.js` | generátor hesel a frází |
| `js/app.js` | uživatelské rozhraní |
| `css/app.css` | vzhled |
| `sw.js`, `manifest.webmanifest` | offline režim a instalace |
| `lib/` | kdbxweb 2.1.1 (MIT), hash-wasm 4.13 Argon2 (MIT) |

## Bezpečnost
- Hlavní heslo se nikam neukládá. Zapomenuté heslo = ztracená data → vytiskni si záchranný list.
- Aplikace nemá server, analytiku ani externí skripty (CSP to blokuje).
- Data v prohlížeči jsou jen zašifrovaný soubor .kdbx.
