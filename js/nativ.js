/* PassSAFE – most do nativní části mobilní aplikace (Android). Na webu nedělá nic. */
(function () {
  'use strict';
  const C = window.capacitorExports;
  if (C && C.Capacitor && C.Capacitor.isNativePlatform()) {
    window.PS_Nativ = C.registerPlugin('PassSafeNativ');
    document.documentElement.classList.add('nativni');
  }
})();
