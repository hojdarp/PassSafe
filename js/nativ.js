/* PassSAFE – most do nativní části mobilní aplikace (Android). Na webu nedělá nic. */
(function () {
  'use strict';
  const C = window.capacitorExports;
  if (C && C.Capacitor && C.Capacitor.isNativePlatform()) {
    window.PS_Nativ = C.registerPlugin('PassSafeNativ');
    document.documentElement.classList.add('nativni');
    // Bez viewport-fit=cover aplikace odsadí obsah od stavového řádku a spodní lišty telefonu sama.
    const vp = document.querySelector('meta[name=viewport]');
    if (vp) vp.setAttribute('content', vp.getAttribute('content').replace(/,\s*viewport-fit=cover/, ''));
  }
})();
