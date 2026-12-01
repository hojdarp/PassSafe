# PassSAFE na Google Play – postup

Co je potřeba udělat před vydáním. U každého kroku je napsané, kdo ho dělá.

## 0. Účet vývojáře Google Play (dělá Pavel)
- Registrace na play.google.com/console, jednorázový poplatek 25 USD, ověření totožnosti.
- U nového osobního účtu chce Google před zveřejněním **uzavřený test: aspoň 12 testerů po dobu 14 dní**. Testeři si aplikaci nainstalují přes odkaz z Google Play (rodina, kamarádi). Až potom jde požádat o zveřejnění.

## 1. Android OAuth klient – Google Disk v aplikaci (dělá Pavel, trvá 5 minut)
1. console.cloud.google.com → projekt **PassSAFE** → APIs & Services → Credentials.
2. Create credentials → OAuth client ID → typ **Android**.
3. Package name: `cz.hojdar.passsafe`
4. SHA-1: `1A:2E:EC:4C:C8:97:61:BC:33:51:FF:35:C9:9B:53:AE:FF:DE:AB:9C` (testovací podpis, platí pro APK, které teď instaluješ ručně).
5. Uložit. Nic dalšího nevkládáš do aplikace, Google pozná aplikaci podle balíčku a podpisu.
6. Po nahrání do Google Play přidáš druhého Android klienta se SHA-1 z Play Console (Nastavení → Integrita aplikace → Podpis aplikace), protože Google Play aplikaci podepisuje vlastním klíčem.

## 2. Ostrý podpisový klíč (dělá Claude, Pavel uschová zálohu)
- Google Play používá „Podepisování aplikací ve službě Play“: konečný klíč drží Google, my potřebujeme jen **klíč pro nahrávání**.
- Claude klíč vytvoří a uloží ho jako tajný údaj do GitHubu (není v repozitáři), sestavení pak vytvoří balíček .aab pro Google Play.
- Pavel si uschová zálohu klíče a hesla (třeba přímo v PassSAFE jako položku). Když se klíč pro nahrávání ztratí, jde ho u Googlu vyměnit, aplikace se tím neztratí.

## 3. Zásady ochrany soukromí na veřejné adrese
- Text už je hotový v `soukromi.html`. Google Play potřebuje odkaz, který otevře kdokoli z internetu (adresa přes Tailscale nestačí).
- Nejjednodušší: zapnout GitHub Pages jen pro tuto stránku (repozitář je veřejný), adresa bude https://hojdarp.github.io/PassSafe/soukromi.html.

## 4. Formulář „Bezpečnost dat“ v Play Console (vyplní Pavel podle tohoto, Claude pomůže)
- Sbírá aplikace data? **Ne.** Všechna data jsou šifrovaná v zařízení, vývojář k nim nemá přístup.
- Sdílí data s třetími stranami? **Ne.**
- Šifrování při přenosu: **Ano** (HTTPS, trezor je navíc šifrovaný hlavním heslem).
- Lze požádat o smazání dat: **Ano**, Nastavení → O trezoru → Smazat trezor z tohoto zařízení; soubor na Google Disku smaže uživatel sám.
- Poznámka: Google Disk používá účet uživatele a oprávnění jen k souborům, které aplikace vytvořila (drive.file). Kontrola úniků posílá jen prvních 5 znaků otisku hesla (k-anonymita).

## 5. Do obchodu
- Název: PassSAFE – trezor hesel. Krátký a dlouhý popis česky i anglicky (připraví Claude).
- Ikona 512 × 512, obrázek 1024 × 500 a aspoň 2 snímky obrazovky telefonu (připraví Claude z aplikace s ukázkovými daty).
- Kategorie: Nástroje. Hodnocení obsahu: dotazník v Play Console (bez násilí, reklam a nákupů).
- FLAG_SECURE: ve vydané verzi zapnout zákaz snímků obrazovky (teď je vypnutý kvůli testování).
