/* PassSAFE – generátor hesel a frází. Náhoda z crypto.getRandomValues bez zkreslení. */
(function () {
  'use strict';

  const SADY = {
    male: 'abcdefghijklmnopqrstuvwxyz',
    velke: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    cisla: '0123456789',
    symboly: '!#$%&*+-=?@^_~.,:;()[]{}'
  };
  const ZAMENITELNE = /[O0oIl1|]/g;

  function nahodne(max) {
    // rovnoměrné číslo 0..max-1 (odmítací vzorkování)
    const lim = Math.floor(0x100000000 / max) * max;
    const buf = new Uint32Array(1);
    for (;;) {
      crypto.getRandomValues(buf);
      if (buf[0] < lim) return buf[0] % max;
    }
  }

  function heslo(o) {
    const sady = [];
    for (const k of ['male', 'velke', 'cisla', 'symboly']) {
      if (o[k]) sady.push(o.bezZamenitelnych ? SADY[k].replace(ZAMENITELNE, '') : SADY[k]);
    }
    if (!sady.length) sady.push(SADY.male);
    const vse = sady.join('');
    const delka = Math.max(4, Math.min(128, o.delka | 0));
    for (let pokus = 0; pokus < 100; pokus++) {
      const z = [];
      for (let i = 0; i < delka; i++) z.push(vse[nahodne(vse.length)]);
      // každá zvolená sada musí být zastoupena
      if (delka < sady.length || sady.every((s) => z.some((c) => s.includes(c)))) {
        return { text: z.join(''), bity: delka * Math.log2(vse.length) };
      }
    }
    return { text: '', bity: 0 };
  }

  function fraze(o) {
    const slova = (window.PS_Jazyk && PS_Jazyk.jazyk !== 'cs' && window.PS_SLOVA_EN) || window.PS_SLOVA;
    const pocet = Math.max(3, Math.min(12, o.slov | 0));
    const out = [];
    for (let i = 0; i < pocet; i++) {
      let w = slova[nahodne(slova.length)];
      if (o.velkaPismena) w = w[0].toUpperCase() + w.slice(1);
      out.push(w);
    }
    let bity = pocet * Math.log2(slova.length);
    if (o.cislo) { out[nahodne(pocet)] += String(nahodne(10)); bity += Math.log2(10 * pocet); }
    return { text: out.join(o.oddelovac == null ? '-' : o.oddelovac), bity };
  }

  function generuj(o) { return o.rezim === 'fraze' ? fraze(o) : heslo(o); }

  // ---- odhad síly zadaného hesla: hledá nejlevnější složení z běžných slov, řad znaků, letopočtů a náhodných znaků
  const BEZNA = ('heslo heslicko password passwort pass admin administrator root user guest login welcome vitej ahoj nazdar tajne tajneheslo secret letmein ' +
    'master dragon monkey football fotbal hokej baseball princess sunshine shadow superman batman pokemon starwars computer internet server router default changeme ' +
    'iloveyou miluju milacek laska lasko slunicko kocka kocicka pejsek pes maminka tatinek babicka rodina zlato zlaticko broucek motylek kytka hvezda andel ' +
    'praha brno ostrava plzen olomouc liberec budejovice pardubice hradec sparta slavia banik cesko czech morava slovensko bratislava skoda skodovka octavia fabia ' +
    'google facebook seznam microsoft windows android samsung apple iphone email mail wifi domov home test testtest pokus qwerty qwertz asdf abcd ' +
    'pavel petr honza jan jana jirka jiri tomas martin martina lucie lenka katka katerina eva anna hana marie josef karel milan michal michaela david daniel jakub ' +
    'ondra ondrej filip adam matej vojta lukas marek radek roman zdenek vaclav veronika tereza barbora barca nikola kristyna petra monika alena vera ivana jitka zuzana ' +
    'leden unor brezen duben kveten cerven cervenec srpen zari rijen listopad prosinec jaro leto podzim zima pondeli utery streda ctvrtek patek sobota nedele ' +
    'summer winter spring autumn january february march april june july august september october november december monday friday sunday').split(' ');
  const RADY = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertzuiop', 'qwertyuiop', 'asdfghjkl', 'yxcvbnm', 'zxcvbnm'];
  const VSECHNY_RADY = RADY.concat(RADY.map((r) => Array.from(r).reverse().join('')));
  const LEET = { 4: 'a', '@': 'a', 3: 'e', 1: 'i', '!': 'i', 0: 'o', $: 's', 5: 's', 7: 't' };
  let slovnik = null;
  const bezHacku = (c) => c.normalize('NFD')[0].toLowerCase();
  function slova() {
    if (slovnik) return slovnik;
    slovnik = new Map();
    for (const s of [window.PS_SLOVA || [], window.PS_SLOVA_EN || []]) for (const w of s) if (w.length > 3) slovnik.set(Array.from(w, bezHacku).join(''), 11);
    for (const w of BEZNA) slovnik.set(w, 7);
    return slovnik;
  }

  function odhad(text) {
    if (!text) return 0;
    const z = Array.from(text), n = z.length;
    if (n > 64) return n * 4; // dlouhé klíče nemá smysl rozebírat
    let sada = 0;
    if (/[a-z]/.test(text)) sada += 26;
    if (/[A-Z]/.test(text)) sada += 26;
    if (/[0-9]/.test(text)) sada += 10;
    if (/[^a-zA-Z0-9]/.test(text)) sada += 33;
    const znak = Math.log2(sada);
    const male = z.map(bezHacku), leet = male.map((c) => LEET[c] || c);
    const S = slova();
    const cena = [0];
    for (let i = 1; i <= n; i++) {
      // jeden znak navíc; oddělovač, který se opakuje, skoro nic nepřidá
      const c = z[i - 1], opakuje = /[^\p{L}\p{N}]/u.test(c) && z.indexOf(c) < i - 1;
      let min = cena[i - 1] + (opakuje ? 1 : znak);
      for (let j = Math.max(0, i - 24); j <= i - 3; j++) {
        const usek = male.slice(j, i).join(''), delka = i - j;
        let bity = Infinity;
        if (delka >= 4 || S.get(usek) === 7) {
          let b = S.get(usek);
          if (!b) { b = S.get(leet.slice(j, i).join('')); if (b) b += 1.5; }
          if (b) {
            const velka = z.slice(j, i).filter((x) => x !== x.toLowerCase()).length;
            bity = b + (!velka ? 0 : velka === delka || (velka === 1 && z[j] !== z[j].toLowerCase()) ? 1 : 3);
          }
        }
        if (/^(.)\1+$/.test(usek)) bity = Math.min(bity, znak + Math.log2(delka));
        if (VSECHNY_RADY.some((r) => r.includes(usek))) bity = Math.min(bity, 4 + Math.log2(delka));
        if (/^(19|20)\d\d$/.test(usek)) bity = Math.min(bity, 6);
        if (/^(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])(19|20)\d\d$/.test(usek)) bity = Math.min(bity, 15);
        if (cena[j] + bity < min) min = cena[j] + bity;
      }
      cena.push(min);
    }
    return cena[n];
  }

  function hodnoceni(bity) {
    if (bity < 40) return { txt: L('Slabé'), tr: 'slabe', proc: Math.max(8, bity / 1.28) };
    if (bity < 60) return { txt: L('Průměrné'), tr: 'prumer', proc: bity / 1.28 };
    if (bity < 80) return { txt: L('Silné'), tr: 'silne', proc: bity / 1.28 };
    return { txt: L('Velmi silné'), tr: 'vsilne', proc: Math.min(100, bity / 1.28) };
  }

  window.PS_Generator = { generuj, odhad, hodnoceni };
})();
