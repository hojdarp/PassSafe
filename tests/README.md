# Automatické testy PassSAFE

Testy jedou proti napodobenému Google Disku (`server.js`), skutečný účet ani síť nepotřebují.

```
npm i -D playwright        # jednou, včetně prohlížeče: npx playwright install chromium
node tests/server.js &     # aplikace + falešný Disk na http://localhost:8765
node tests/e2e.js          # testy PC i mobilu, snímky do tests/vystup/
node tests/sync.js         # změny se neztratí a stav nelže (server si spouští sám)
node tests/audit.js        # opravy z auditu 2.7.14 (na čerstvě spuštěném serveru)
```

Jiný port nastaví proměnná PORT (pro server i testy). Falešný Disk si pamatuje stav, před každým během ho proto spusť znovu.

Výsledek: řádky `OK …` a případné `FAIL …`. Hlášky 401 v konzoli jsou očekávané (test vypršení přihlášení).
