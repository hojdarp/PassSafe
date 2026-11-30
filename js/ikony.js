/* PassSAFE – jednotná sada čárových ikon (24×24, tah 1,8). Každá ikona je jedna cesta SVG. */
(function () {
  'use strict';

  const P = {
    // kategorie
    web: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
    ms: 'M3 4h18v12H3zM8 20h8M12 16v4M7 8h4v4H7z',
    wifi: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01',
    hw: 'M3 13h18v6H3zM7 16h.01M11 16h.01M8 13l-2-6M16 13l2-6M15 7a4 4 0 0 0-6 0',
    game: 'M6 9h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L15 14H9l-1.6 1.8A3 3 0 0 1 2 14v-1a4 4 0 0 1 4-4zM7 11v3M5.5 12.5h3M16 12h.01M18 13.5h.01',
    note: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
    card: 'M3 6h18v12H3zM3 10h18M7 15h3',
    custom: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
    srv: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
    cam: 'M3 7h13v10H3zM16 10l5-3v10l-5-3',
    phone: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
    key: 'M15 3a6 6 0 1 1-4.9 9.5L3 19.6V21h3v-2h2v-2h2l1.5-1.5A6 6 0 0 1 15 3zM16.5 7.5h.01',
    home: 'M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6',
    car: 'M5 16h14M3 16v-4l2-5h14l2 5v4M3 16v3h3v-3M18 16v3h3v-3M7 12h.01M17 12h.01',
    bank: 'M3 9l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18',
    cloud: 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z',
    shield: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z',
    user: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21a8 8 0 0 1 16 0',
    folder: 'M3 6h6l2 2h10v12H3z',
    cart: 'M3 4h2l2.5 11h11L21 7H6.5M9 20h.01M17 20h.01',
    heart: 'M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 8 3.5C20 15.4 12 20 12 20z',
    work: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
    // ovládání
    lock: 'M4 10h16v11H4zM8 10V7a4 4 0 0 1 8 0v3',
    lock_open: 'M4 10h16v11H4zM8 10V7a4 4 0 0 1 7.5-2',
    alert: 'M12 3L2 20h20zM12 10v4M12 17h.01',
    tema_auto: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 3.5v17M12 7.5h5M12 12h6.5M12 16.5h5',
    tema_light: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    tema_dark: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    copy: 'M8 8h12v12H8zM16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    plus: 'M12 5v14M5 12h14',
    back: 'M15 6l-6 6 6 6',
    next: 'M9 6l6 6-6 6',
    gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    dice: 'M4 4h16v16H4zM9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01',
    refresh: 'M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4',
    star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
    open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    check: 'M5 12l5 5L20 7',
    close: 'M6 6l12 12M18 6L6 18',
    up: 'M6 15l6-6 6 6',
    down: 'M6 9l6 6 6-6',
    move: 'M5 12h14M15 8l4 4-4 4M3 5v14',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
    sync: 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18zM12 11v5M9.5 13.5L12 11l2.5 2.5',
    syncOk: 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18zM9 13l2 2 4-4',
    syncOff: 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18zM3 3l18 18',
    syncErr: 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18zM12 10v3M12 15.5h.01',
    finger: 'M12 11v3a8 8 0 0 1-1.5 4.7M8.5 7.5A5 5 0 0 1 17 11v2a12 12 0 0 1-.8 4.3M7 11a5 5 0 0 1 .3-1.7M7 14a10 10 0 0 1-1 4M5 5.5A9 9 0 0 1 21 11v1.5M3 10a9 9 0 0 1 .7-2.5M14.5 16.5a14 14 0 0 1-1.3 4',
    download: 'M12 4v11M7 10l5 5 5-5M4 20h16',
    upload: 'M12 20V9M7 14l5-5 5 5M4 4h16',
    history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3',
    print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z',
    grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
    tag: 'M3 12V3h9l9 9-9 9zM7.5 7.5h.01',
    menu: 'M4 6h16M4 12h16M4 18h16',
    google: 'M12 3a9 9 0 1 0 8.9 10.5H12v-3h9'
  };

  // ikony, ze kterých jde vybírat u kategorie
  const PRO_KATEGORIE = ['web', 'mail', 'ms', 'wifi', 'hw', 'game', 'note', 'card', 'custom', 'srv', 'cam', 'phone',
    'key', 'home', 'car', 'bank', 'cloud', 'shield', 'user', 'folder', 'cart', 'heart', 'work', 'lock'];

  const NS = 'http://www.w3.org/2000/svg';
  function svg(jmeno, velikost, cls) {
    const s = document.createElementNS(NS, 'svg');
    const v = String(velikost || 20);
    s.setAttribute('width', v); s.setAttribute('height', v);
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'ik' + (cls ? ' ' + cls : ''));
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', P[jmeno] || P.custom);
    s.appendChild(p);
    return s;
  }

  window.PS_Ikony = { svg, P, PRO_KATEGORIE };
})();
