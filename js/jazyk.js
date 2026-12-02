/* PassSAFE – jazyk rozhraní.
   Zdrojové texty jsou česky přímo v kódu: L('Text') vrátí překlad podle zvoleného jazyka, nebo původní text.
   Další jazyk = nový soubor js/jazyky/<kód>.js (window.PS_JAZYKY.<kód> = { 'Český text': 'Překlad' })
   + záznam v DOSTUPNE níže + <script> v index.html. */
(function () {
  'use strict';
  const DOSTUPNE = [['cs', 'Čeština'], ['en', 'English']];
  const KLIC = 'ps-jazyk';
  let volba = 'auto';
  try { volba = localStorage.getItem(KLIC) || 'auto'; } catch (e) { /* bez úložiště */ }
  const zeSystemu = () => {
    const pref = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'cs']).map((l) => String(l).toLowerCase());
    for (const l of pref) {
      if (l.startsWith('cs') || l.startsWith('sk')) return 'cs';
      const k = l.slice(0, 2);
      if (DOSTUPNE.some(([d]) => d === k)) return k;
    }
    return 'en';
  };
  const jazyk = volba !== 'auto' && DOSTUPNE.some(([d]) => d === volba) ? volba : zeSystemu();
  document.documentElement.lang = jazyk;
  window.PS_JAZYKY = window.PS_JAZYKY || {};

  // L('Smazat {0}?', nazev) – {0}, {1}… se nahradí argumenty
  function L(text, ...arg) {
    const slovnik = window.PS_JAZYKY[jazyk];
    let s = (slovnik && Object.prototype.hasOwnProperty.call(slovnik, text)) ? slovnik[text] : text;
    if (arg.length) s = s.replace(/\{(\d+)\}/g, (m, i) => (arg[+i] == null ? '' : String(arg[+i])));
    return s;
  }
  // počet s tvarem: Lpocet(n, ['položka', 'položky', 'položek']) – angličtina má tvary v slovníku pod klíčem tvarů
  function Lpocet(n, tvary) {
    if (jazyk === 'cs') return n + ' ' + (n === 1 ? tvary[0] : n >= 2 && n <= 4 ? tvary[1] : tvary[2]);
    const slovnik = window.PS_JAZYKY[jazyk] || {};
    const en = slovnik[tvary.join('|')];
    if (en) { const [jedno, vice] = en.split('|'); return n + ' ' + (n === 1 ? jedno : vice); }
    return n + ' ' + (n === 1 ? tvary[0] : tvary[2]);
  }
  function nastav(v) {
    try { if (v === 'auto') localStorage.removeItem(KLIC); else localStorage.setItem(KLIC, v); } catch (e) { /* nic */ }
  }
  window.L = L;
  window.Lpocet = Lpocet;
  window.PS_Jazyk = { jazyk, volba, DOSTUPNE, nastav, locale: jazyk === 'cs' ? 'cs-CZ' : jazyk === 'en' ? 'en-GB' : jazyk };
})();

// Když se aplikace kvůli chybě vůbec nespustí, ukáže chybu místo bílé stránky.
window.addEventListener('error', (e) => {
  const app = document.getElementById('app');
  if (!app || app.childElementCount) return;
  const p = document.createElement('p');
  p.style.cssText = 'margin:24px;font:15px/1.5 system-ui,sans-serif;color:#e5484d';
  p.textContent = 'PassSAFE se nespustil: ' + (e.message || 'neznámá chyba') + (e.filename ? ' (' + e.filename.split('/').slice(-2).join('/') + ':' + e.lineno + ')' : '');
  app.append(p);
});
