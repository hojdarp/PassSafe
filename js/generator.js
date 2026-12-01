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

  // Hrubý odhad síly zadaného hesla (bez slovníku): podle použitých znakových sad
  function odhad(text) {
    if (!text) return 0;
    let n = 0;
    if (/[a-z]/.test(text)) n += 26;
    if (/[A-Z]/.test(text)) n += 26;
    if (/[0-9]/.test(text)) n += 10;
    if (/[^a-zA-Z0-9]/.test(text)) n += 33;
    let b = text.length * Math.log2(n || 1);
    if (/^(.)\1+$/.test(text)) b = Math.log2(n || 1) * 2;
    return b;
  }

  function hodnoceni(bity) {
    if (bity < 40) return { txt: L('Slabé'), tr: 'slabe', proc: Math.max(8, bity / 1.28) };
    if (bity < 60) return { txt: L('Průměrné'), tr: 'prumer', proc: bity / 1.28 };
    if (bity < 80) return { txt: L('Silné'), tr: 'silne', proc: bity / 1.28 };
    return { txt: L('Velmi silné'), tr: 'vsilne', proc: Math.min(100, bity / 1.28) };
  }

  window.PS_Generator = { generuj, odhad, hodnoceni };
})();
