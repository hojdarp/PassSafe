/* PassSAFE – Klávesové zkratky a spuštění aplikace.
   Soubory js/app/*.js sdílejí jeden prostor jmen (běžné skripty, načítané v pořadí z index.html). */
'use strict';

// ------------------------------------------------------------ klávesy
document.addEventListener('keydown', (e) => {
  if (!S.trezor || document.querySelector('dialog[open]')) return;
  const vInput = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (e.key === '/' && !vInput && S.sekce === 'trezor') { e.preventDefault(); const q = $('#hledat'); if (q) q.focus(); }
  if (e.key === 'Escape' && S.vybrana) { S.vybrana = null; vykresli(); }
});

// ------------------------------------------------------------ start
async function start() {
  S.nastaveni = await U.nastaveni();
  try { S.vlastniPozadi = await U.hodnota('pozadiVlastni'); } catch (e) { S.vlastniPozadi = null; }
  if (!CFG.googleClientId && S.nastaveni.googleClientId) CFG.googleClientId = S.nastaveni.googleClientId;
  S.sync = await U.syncStav();
  if (S.sync.url || (S.sync.verze && !S.sync.zapnuto)) { S.sync = {}; await U.ulozSyncStav({}); } // staré údaje z verze 1.1
  pouzijMotiv();
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !window.PS_Nativ) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const z = await U.nactiTrezor();
  const heslo = z && await obnovRelaci();
  if (heslo) { try { await otevrenoHeslem(z, heslo); return; } catch (e) { vymazRelaci(); } }
  await obrazovkaZamceno();
}
start().catch((e) => {
  console.error(e);
  app.replaceChildren(h('main', { class: 'uvod' }, h('div', { class: 'uvod-karta' }, h('h1', null, 'PassSAFE'), h('p', { class: 'chyba-txt' }, L('Aplikaci se nepodařilo spustit: ') + e.message))));
});

window.PS_App = { S, zamkni, uloz };
