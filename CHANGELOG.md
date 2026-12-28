# Seznam změn PassSAFE

Každá verze má svůj záznam. Mobilní aplikace (APK) nese stejné číslo verze jako web.

## 2.7.18 (28. 12. 2026)
- Přehled: upozornění jsou přímo v kartě Bezpečnost hesel, pole s počty jsou menší.
- Mobil: když poslední kategorie na Přehledu zbude na řádku sama, je uprostřed.
- PC: kategorie už nejsou na Přehledu podruhé, stačí levý panel.
- PC: Poznámky jsou v levém panelu hned pod Přehledem.

## 2.7.17 (27. 12. 2026)
Spolehlivější odesílání změn na Google Disk.
- Změna udělaná během běžící synchronizace nebo týdenní zálohy se odešle hned po ní, nečeká na další pokus.
- „Synchronizováno“ se ukáže, jen když je opravdu všechno odeslané. Jinak je vidět „Změny čekají na odeslání“.
- Když se aplikace zavře těsně po změně, změna se odešle při příštím otevření.
- PassSAFE otevřený ve dvou oknech: změny z obou oken se sloučí, jedno už nepřepíše druhé.

## 2.7.16 (27. 12. 2026)
- Nastavení → Vzhled → Sada ikon: vedle výchozích ikon jde zvolit barevnou sadu z ChatGPT nebo futuristickou sadu z Blenderu.
- Na výrazných barevných tlačítkách zůstávají jednobarevné ikony, aby byly dobře vidět.

## 2.7.15 (24. 12. 2026)
Opravy z auditu aplikace.
- Zabezpečení mobilní aplikace: hlavní heslo se už nezapisuje do systémového záznamu telefonu, APK je ostré sestavení (ne ladicí), Android nezálohuje data aplikace a v přehledu spuštěných aplikací není vidět obsah trezoru (Android 13+).
- Síla hesla se počítá realisticky: pozná běžná slova, jména, letopočty a řady znaků. U slabého hlavního hesla se PassSAFE zeptá, jestli ho opravdu chceš.
- Po změně hlavního hesla nabídne smazání starších kopií, které jdou otevřít starým heslem (v zařízení i na Google Disku).
- Obnovení starší verze a otevření starší zálohy vydrží i synchronizaci s Google Diskem. Později přidané položky se přesunou do koše, hlavní heslo zůstává současné.
- Mobil: záloha, přílohy a export CSV se ukládají přes systémové okno „Uložit jako“. Zásady soukromí se otevřou v okně aplikace.
- Smazané přílohy už nezabírají místo v trezoru. Historie verzí v zařízení má nejvýš 30 MB.
- „Starší než rok“ se počítá od poslední změny hesla, ne od jakékoli úpravy položky.
- Kliknutí na Vše nebo kategorii zruší filtr slabých, opakovaných a starých hesel.
- Web se při pomalém spojení s NAS otevře z uložené kopie do 3 sekund.
- Přihlášení ke Googlu nezůstává v úložišti prohlížeče.
- Mobil: název v detailu přes celou šířku, větší plochy pro prst, kulaté + i na Přehledu. Nastavení bez opakovaných nadpisů, klidnější pozadí seznamu ve světlých tématech, jednotné velikosti písma a zaoblení.

## 2.7.14 (23. 12. 2026)
- Nová 3D ikona aplikace: štít jako zámek. Stejná na webu i v mobilu, včetně úvodní obrazovky při spuštění.

## 2.7.13 (23. 12. 2026)
- Mobil: Přehled se neotevírá zvětšený a posunutý. Dlouhý název nebo jméno u položky roztáhl stránku přes okraj displeje, teď se zkrátí třemi tečkami. Spodní lišta je zase celá vidět.
- Mobil: vypnuté zvětšování dvěma prsty.

## 2.7.12 (22. 12. 2026)
- Mobilní aplikace: přihlášení ke Google Disku (platí hodinu) se obnoví samo po odemčení, po návratu do aplikace a chvíli před vypršením. Dřív čekalo na klepnutí na štít synchronizace, a proto se změny z webu do mobilu nedostaly.
- Synchronizace po spuštění i po každé změně dat si vypršelé přihlášení obnoví sama (mobil i web), teprve když to nejde, ukáže „Klepni pro připojení“.

## 2.7.11 (22. 12. 2026)
- Web: Google Disk se připojí hned po odemčení i bez klepnutí (např. po odemčení otiskem nebo po obnovení stránky), při návratu do okna a chvíli před vypršením přihlášení. Prohlížeč to dovolí, když má PassSAFE povolená vyskakovací okna. Jinak se Disk připojí při prvním klepnutí v aplikaci a PassSAFE jednou ukáže tip, jak okna povolit.

## 2.7.10 (22. 12. 2026)
- Přehled: u položek v Oblíbených a Naposledy upravených jsou vpravo stejné ikonky propojení a příloh jako v seznamu.
- Přehled: upozornění „Změny čekají na odeslání na Google Disk“ zmizí hned po synchronizaci (dřív zůstalo, dokud se Přehled znovu neotevřel).

## 2.7.9 (22. 12. 2026)
- Seznam položek: vpravo u položky ikonka řetízku, když má propojené položky (i když na ni odkazuje jiná), a sponka, když má přílohu.

## 2.7.8 (22. 12. 2026)
- Web: oprava samostatného připojení ke Google Disku. Když přihlášení obnoví jiné okno PassSAFE, převezme ho i tohle okno a hned synchronizuje. Ve stavu „Klepni pro připojení“ se přihlášení zkusí samo při nejbližším klepnutí kamkoli v aplikaci.
- Po obnovení přihlášení se hned nahrají i čekající změny.

## 2.7.7 (21. 12. 2026)
- Web: připojení ke Google Disku se obnovuje samo. Když přihlášení Google (platí hodinu) brzy vyprší, při nejbližším klepnutí v aplikaci (třeba na Odemknout) se krátce otevře okno a hned samo zavře, bez potvrzování. Jen když Google opravdu něco potřebuje (např. odhlášení z Googlu), pokračuje ve stejném okně běžné přihlášení.

## 2.7.6 (21. 12. 2026)
- Přílohy u položek: v editoru „Přidat soubor“ (do 1 MB, např. klíč nebo certifikát), soubor se uloží zašifrovaně přímo v trezoru (KDBX, kompatibilní s KeePass). V detailu „Stáhnout“ vrátí přesně stejný soubor se stejným jménem a příponou.
- Webová adresa v detailu položky je odkaz, klepnutím se web otevře v novém okně.
- Propojené položky: v editoru „Propojit položku“ (např. jiný přístup ke stejnému webu nebo aplikaci), v detailu se klepnutím přejde na propojenou položku. Propojení se ukáže u obou položek.

## 2.7.5 (19. 12. 2026)
- Tlačítko Generovat je pod polem hesla přes celou šířku, pole hesla má celý řádek.

## 2.7.4 (9. 12. 2026)
- Nové ikony: sada Remix Icon, barevně podle významu (kategorie, akce, zabezpečení, synchronizace). Ve světlých tématech tmavší odstíny, na plných tlačítkách barva textu.
- Oblíbená položka má plnou žlutou hvězdičku.
- Ilustrace u odemčení podle tématu (Grafit zůstává bez obrázku), nové téma Kryo (tmavé i světlé).

## 2.7.3 (1. 12. 2026)
- Tablet na výšku: Přehled ve dvou sloupcích, seznam a detail položky vedle sebe, Nastavení ve dvou sloupcích.
- Tablet na šířku: levý panel jen s ikonami (název se ukáže jako nápověda), seznam a detail mají víc místa. Na PC beze změny.

## 2.7.2 (1. 12. 2026) – APK test 11
- Přehled v pořadí: hledání, Oblíbené, Naposledy upravené, stav synchronizace, pak ostatní (mobil i PC; na PC Oblíbené a Naposledy upravené vedle sebe).
- Štít u loga ukazuje stav synchronizace: zelený = synchronizováno, oranžový = čeká, červený = chyba nebo data starší než den.

## 2.7.1 (1. 12. 2026) – APK test 10
- Synchronizace proběhne sama hned po odemčení. Když na webu vypršelo přihlášení Google (po hodině), otevře se přihlášení rovnou při odemčení.
- Opravena zaseknutá synchronizace po zamčení a odemčení („Synchronizace už probíhá…“, nic se nedělo).
- Synchronizovat teď funguje napoprvé: když už synchronizace běží, počká na ni a proběhne znovu.
- O trezoru: nová část „Kompatibilní s KeePass“ (KeePassXC, KeePassDX, Strongbox, šifrování).
- Smazání trezoru: kromě hlavního hesla je potřeba napsat SMAZAT, s varováním, když trezor není na Google Disku.
- Tlačítka všude souměrně přes celou šířku (1 celé, 2 napůl, 3 = 2 + 1, 4 = 2×2), na mobilu i PC. V detailu položky páry Smazat + Upravit a Přesunout + Duplikovat.
- Oblíbené se synchronizují mezi zařízeními (ověřeno testem oběma směry).
- Pod názvem PassSAFE vedle loga je malé číslo verze (na PC i v mobilu).
- Na PC jsou na Přehledu Oblíbené a Naposledy upravené úplně nahoře.

## 2.7.0 (1. 12. 2026)
- Dolní menu na mobilu: Přehled, Trezor, Oblíbené, Nastavení.
- Zamknout je jen v horním řádku (na mobilu), na PC v levém panelu.
- Hledání přímo na Přehledu.
- Barevné kroužky s počátečním písmenem u položek.
- Duplikovat položku (otevře kopii v editoru).
- Wi‑Fi jako QR kód: návštěva se připojí naskenováním.
- Historie generátoru (zkopírovaná a použitá hesla, jen do zamknutí).
- Fráze v generátoru podle jazyka aplikace: česky česká slova, jinak anglická.
- Čtečka otisku se spustí sama i po zamčení na pozadí, jakmile se aplikace ukáže.
- Výzva k připojení Google Disku jen na Přehledu, počet položek nad seznamem jen při hledání nebo filtru.
- ID klienta Google je v „Pokročilé“ a v mobilní aplikaci se neukazuje.
- Nový trezor začíná s kategoriemi Weby, E-maily, Wi‑Fi, Platební karty, Poznámky a Vlastní (stávající trezory se nemění).

## 2.6.7 (1. 12. 2026)
- Anglické rozhraní: jazyk se vybere sám podle systému, ručně jde zvolit v Nastavení → Vzhled (Automaticky / Čeština / English).
- Texty aplikace jsou v samostatných jazykových souborech, další jazyk jde snadno přidat.
- „O trezoru“ zmizelo z horní lišty Nastavení (zůstává v hlavní nabídce Nastavení).
- Seznam změn je vidět v Nastavení → O trezoru.

## 2.6.6 (1. 12. 2026)
- Jednotný vzhled v celé aplikaci: zaškrtávátka, posuvník, odkazy, rozbalovací části, tlačítko Zpět.
- Seznam kategorií na mobilu na dva řádky (celý název, ovládání pod ním vpravo).
- Rozbalovací seznamy (select) nahrazené okny ve stylu aplikace.

## 2.6.5 (1. 12. 2026) – APK test 8
- Editor kategorie: jen jeden řádek ikon, „Další ikony“ po rozkliknutí.
- Generátor se nabízí přímo u hesla při přidání a úpravě položky, z dolního menu zmizel.
- Synchronizace a zálohy jsou v Nastavení spolu.
- Ukončení aplikace až po dvojím stisku Zpět.
- Text „po přepnutí do jiné aplikace“ v mobilní aplikaci.

## 2.6.3 (1. 12. 2026)
- Opravena zaseknutá synchronizace („Synchronizace už probíhá…“).
- Synchronizovat teď vždy ukáže průběh a výsledek, chybějící přihlášení vyvolá.
- Nahoru a Zpět dole jen u dlouhých stránek.

## 2.6.0 – 2.6.2 (1. 12. 2026)
- Mobilní aplikace pro Android (APK): nativní otisk prstu a přihlášení ke Google Disku.
- Horní řádek s názvem, verzí a počtem položek, kompaktní mobilní rozložení.
- Obsah odsazený od stavového řádku telefonu.

## 2.5.x (30. 11. 2026)
- Historie hesel u položky s možností vrátit.
- Kódy 2FA (TOTP) přímo v detailu položky.
- Hromadné úpravy: výběr více položek, přesun, oblíbené, koš.
- Export do CSV (s varováním a ověřením hesla).
- Animace odemčení, zamčení, kopírování a generátoru.

## 2.4.x (30. 11. 2026)
- Kontrola uniklých hesel (Have I Been Pwned, odchází jen začátek otisku).
- Týdenní zálohy na Google Disk (drží se 8).
- Relace přežije obnovení stránky do konce nečinnosti (vypínatelné).
- Nastavení rozdělené na oblasti, tlačítka Zpět a Nahoru.
- Otisk prstu přes passkey (PRF) a záložní režim.
- Zamykání po nečinnosti, volitelně hned po přepnutí okna.
- 10 nových obrázků na pozadí.

## 2.1 – 2.3 (30. 11. 2026)
- Přehled jako úvodní obrazovka: bezpečnost hesel, upozornění, oblíbené, kategorie.
- Živý vzhled a vlastní obrázek na pozadí.
- Import z CSV s výběrem sloupců (aWallet, Chrome, Bitwarden…).
- Přepínače ZAP / VYP.

## 2.0.x (30. 11. 2026)
- Synchronizace přes Google Disk, odemykání otiskem prstu, upravitelné kategorie.
- 5 tmavých a 5 světlých barevných témat.
- Kopírování hesel do schránky jen po povolení, se smazáním schránky.
- Povinná pole a kontrola formátu (karta, PIN, e-mail…).

## 1.x (30. 11. 2026)
- První verze: trezor hesel ve formátu KeePass (KDBX4, Argon2id) jako webová aplikace.
- Synchronizace přes NAS (WebDAV), později nahrazená Google Diskem.
