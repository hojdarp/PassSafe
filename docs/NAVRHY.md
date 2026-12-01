# Návrhy na další verzi PassSAFE (po 2.6.7)

Prošel jsem všechny obrazovky (mobil i PC) a porovnal je s tím, jak to dělají Bitwarden, KeePassDX a 1Password.
U každého bodu: náročnost (malá / střední / velká) a doporučení. Nic z toho zatím není hotové.

## A. Přidat
1. **Automatické vyplňování v Androidu** (jako Bitwarden a KeePassDX): při přihlášení v jiné aplikaci nebo v Chrome nabídne klávesnice jméno a heslo z PassSAFE. Největší rozdíl proti ostatním správcům. Náročnost: velká (nativní služba Androidu). Doporučuji, ale až po vydání na Google Play.
2. **Duplikovat položku** (1Password, Bitwarden): kopie položky jedním klepnutím, hodí se pro podobné účty. Malá. Doporučuji.
3. **Wi‑Fi jako QR kód**: v detailu Wi‑Fi ukázat QR kód, návštěva se připojí naskenováním. Malá. Doporučuji.
4. **Historie generátoru** (Bitwarden): posledních pár vygenerovaných hesel, kdyby se heslo vygenerovalo, ale neuložilo. Malá.
5. **Barevné avatary s písmenem** místo stejné ikony u všech webů (bez stahování favikon, kvůli soukromí). Malá. Doporučuji.
6. **Klávesové zkratky na PC**: Ctrl+F hledat, Ctrl+N nová položka, Ctrl+L zamknout, Esc zpět. Malá.
7. **Přílohy k položce** (KeePass i Bitwarden to umí): malé soubory, třeba sken karty nebo klíč. Střední, zvětšuje trezor a synchronizaci.
8. **Datum vypršení u položky** (KeePass „Expires“): upozornění na Přehledu, když heslo nebo doklad brzy vyprší. Střední.
9. **Fráze z anglických slov** v generátoru, když je zapnutá angličtina. Malá.
10. **Automatická kontrola úniků jednou týdně** místo ručního tlačítka. Malá.

## B. Změnit nebo zjednodušit
11. **Dolní menu**: na místo Generátoru dát Oblíbené (čeká na tvoje rozhodnutí z minula).
12. **Zamknout je na 3 místech** (Přehled, hlavička seznamu, horní řádek): nechat jen ikonu zámku v horním řádku, který je vidět všude.
13. **Výzva „Připojit Google Disk“** je na Přehledu i v seznamu Trezor: nechat jen na Přehledu.
14. **Počet položek** je v horním řádku, na Přehledu i nad seznamem: nad seznamem nechat jen počet nalezených při hledání nebo filtru.
15. **ID klienta Google** v Nastavení je technické: když je ID zabudované v aplikaci, schovat ho do „Pokročilé“.
16. **Hledání přímo na Přehledu** (pole nahoře, jako 1Password): rychlejší než přepínat na Trezor.
17. **Odemykání**: na mobilu s otiskem rovnou spustit čtečku po otevření aplikace (zjistit, jestli už to tak funguje všude).

## C. Zvážit odebrání (je to navíc nebo skoro k ničemu)
18. **Soubor na PC (automaticky)**: od zavedení Google Disku je to další záloha navíc a funguje jen v Chrome na PC. Navrhuji odebrat.
19. **Zůstat odemčený po obnovení stránky**: má smysl jen na webu; v aplikaci z Google Play je skryté, na webu ho nechat.
20. **Kategorie Microsoft a Herní klienti** jsou hodně specifické; nové trezory by mohly začínat s menším počtem kategorií (Weby, E-maily, Wi‑Fi, Karty, Poznámky, Vlastní). Tvoje současné kategorie by zůstaly.
21. **Počet vzhledů** (10 témat, 13 pozadí, živý vzhled): nic neodebírat, jen zvážit, jestli už stačí.

## D. Příprava na Google Play (nutné před vydáním)
22. Android OAuth klient v Google Cloud (balíček a otisk podpisu), jinak v APK nejde Google Disk.
23. Ostrý podpisový klíč (místo testovacího) a jeho bezpečná záloha.
24. Zásady ochrany soukromí na veřejné adrese (Google Play ji vyžaduje).
25. Formulář „Bezpečnost dat“ v Google Play a snímky obrazovky do obchodu.
