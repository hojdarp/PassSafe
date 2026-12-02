# PassSAFE – trezor hesel

Osobní šifrovaný správce hesel jako PWA (instalovatelná webová aplikace) pro Chrome na PC a Androidu.
Trezor je jeden soubor ve formátu **KeePass KDBX4**, takže ho kdykoli otevřeš i v KeePassXC nebo KeePassDX.

## Jak to funguje (verze 2.0)
- **Mobil:** nainstalovaná aplikace, odemknutí hlavním heslem nebo otiskem prstu.
- **PC:** webová stránka z NAS (`https://nas-8tb.tailec3d0d.ts.net/passsafe/`).
- **Google Disk:** obě zařízení synchronizují jeden zašifrovaný soubor `PassSAFE/PassSAFE.kdbx` na tvém Google Disku. Každá změna se hned odešle, změny ze dvou zařízení se slučují (novější úprava vyhrává, starší jde do historie položky).
- Přihlášení Google platí asi hodinu. Pak tlačítko synchronizace ukáže „Klepni pro připojení Google Disku“ a jedno klepnutí to obnoví. Změny mezitím čekají v zařízení.
- Oprávnění `drive.file`: aplikace vidí jen soubory, které sama vytvořila.

## Nastavení Google Cloud (jednou)
1. console.cloud.google.com → nový projekt **PassSAFE**.
2. APIs & Services → Library → **Google Drive API** → Enable.
3. OAuth consent screen → External, název PassSAFE, do Test users přidej svůj Gmail.
4. Credentials → Create credentials → OAuth client ID → **Web application**:
   - Authorized JavaScript origins: `https://nas-8tb.tailec3d0d.ts.net`
   - Authorized redirect URIs: `https://nas-8tb.tailec3d0d.ts.net/passsafe/oauth.html`
5. Client ID vlož do `js/config.js` (nebo ho aplikace sama vyžádá při prvním připojení Disku).

## Vzhled
Černošedý vzhled Grafit, 6 barevných schémat (Nastavení → Vzhled), světlý/tmavý režim podle zařízení, jednotné čárové ikony.
Pozadí: fotka na přihlášení, kresba TOP SECRET v seznamu, jemná fotka jinde (lze vypnout).

## Kategorie
Weby, Google a e-mail, Microsoft, Wi-Fi, Hardware, Hry, Poznámky, Platební karty, Vlastní.
Každá položka má název, uživatelské jméno, e-mail, heslo a poznámku; kategorie přidává svá pole.
Kategorie jdou v Nastavení přidávat, přejmenovat, řadit, měnit jim ikonu a pole. Smazat jde jen prázdnou.
Položky jde přesouvat mezi kategoriemi (údaje navíc zůstanou jako vlastní pole).

## Google Play
Aplikace je připravená jako PWA bez cizích serverů (manifest, ikony, `soukromi.html`). Zabalit do Google Play jde později přes TWA (Bubblewrap).

## Spuštění na PC (lokálně, pro vývoj)
1. Dvojklik na `spustit.bat` – otevře se `http://localhost:8080`.

## Co dál umí
- Trezor KDBX4: Argon2id (64 MiB, 3 průchody) + AES-256, kontrola integrity HMAC-SHA256.
- Oblíbené, štítky, hledání bez ohledu na diakritiku, koš s obnovou, historie položek a 20 verzí trezoru.
- Generátor hesel a frází z 2048 českých slov, kopírování s automatickým smazáním schránky.
- Automatický zámek, zálohy .kdbx, propojený soubor na PC, záchranný list. Funguje offline.

## Struktura
| Soubor | Účel |
| --- | --- |
| `js/config.js` | ID klienta Google |
| `js/ikony.js` | čárové ikony |
| `js/typy.js` | kategorie a jejich pole |
| `js/trezor.js` | KDBX4, šifrování, položky, kategorie, slučování |
| `js/uloziste.js` | IndexedDB, historie verzí, propojený soubor |
| `js/disk.js`, `oauth.html` | přihlášení Google a Google Disk |
| `js/bio.js` | odemykání otiskem (WebAuthn PRF) |
| `js/generator.js` | generátor hesel |
| `js/app/*.js`, `css/app.css` | rozhraní a vzhled (jádro, synchronizace, úvod, hlavní obrazovka, položka, nastavení, start) |
| `lib/` | kdbxweb 2.1.1 (MIT), hash-wasm 4.13 Argon2 (MIT) |

## Bezpečnost
- Hlavní heslo se nikam neodesílá. Zapomenuté heslo = ztracená data → vytiskni si záchranný list.
- Žádný server, analytika ani externí skripty (CSP to blokuje). Spojení jen na www.googleapis.com.
- Otisk prstu: hlavní heslo je v zařízení zašifrované klíčem z čtečky (WebAuthn PRF), otisk se nikam nepřenáší.
