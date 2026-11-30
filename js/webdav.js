/* PassSAFE – synchronizace přes WebDAV (Synology WebDAV Server za Tailscale).
   Soubor je vždy zašifrovaný .kdbx. Kolize se hlídají přes ETag. */
(function () {
  'use strict';

  function b64(s) {
    return btoa(String.fromCharCode(...new TextEncoder().encode(s)));
  }

  function vytvor(cfg) {
    const url = cfg.url;
    const hlavicky = (dalsi) => Object.assign({ Authorization: 'Basic ' + b64(cfg.uzivatel + ':' + cfg.heslo) }, dalsi || {});

    async function pozadavek(metoda, opt) {
      let r;
      try {
        r = await fetch(url, Object.assign({ method: metoda, cache: 'no-store', credentials: 'omit' }, opt || {}));
      } catch (e) {
        throw new Error('NEDOSTUPNE');
      }
      if (r.status === 401 || r.status === 403) throw new Error('PRIHLASENI');
      return r;
    }

    const etag = (r) => r.headers.get('ETag') || r.headers.get('Last-Modified') || '';

    return {
      nazev: 'NAS',
      // { verze } nebo null, když soubor neexistuje
      async stav() {
        const r = await pozadavek('HEAD', { headers: hlavicky() });
        if (r.status === 404) return null;
        if (!r.ok) throw new Error('NAS odpověděl ' + r.status);
        return { verze: etag(r) };
      },
      async stahni() {
        const r = await pozadavek('GET', { headers: hlavicky() });
        if (r.status === 404) return null;
        if (!r.ok) throw new Error('NAS odpověděl ' + r.status);
        return { bytes: await r.arrayBuffer(), verze: etag(r) };
      },
      // verze = očekávaná verze na serveru (null = soubor nesmí existovat)
      async nahraj(bytes, verze) {
        const pred = await this.stav();
        if ((pred ? pred.verze : null) !== (verze || null)) throw new Error('KONFLIKT');
        const h = { 'Content-Type': 'application/octet-stream' };
        if (verze && /^(W\/)?"/.test(verze)) h['If-Match'] = verze;
        if (!verze) h['If-None-Match'] = '*';
        const r = await pozadavek('PUT', { headers: hlavicky(h), body: bytes });
        if (r.status === 412) throw new Error('KONFLIKT');
        if (r.status === 409) throw new Error('SLOZKA');
        if (!r.ok) throw new Error('NAS odpověděl ' + r.status);
        const po = await this.stav();
        return { verze: po ? po.verze : etag(r) };
      }
    };
  }

  window.PS_WebDav = { vytvor };
})();
