/* PassSAFE – úložiště: IndexedDB v prohlížeči (vždy) a propojený soubor na PC (volitelně).
   Ukládají se jen zašifrované bajty souboru .kdbx. */
(function () {
  'use strict';

  const DB = 'passsafe', STORE = 'kv', HISTORIE_MAX = 20;
  let dbp = null;

  function otevriDb() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }

  async function tx(mode, fn) {
    const db = await otevriDb();
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode);
      const s = t.objectStore(STORE);
      const out = fn(s);
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }

  const get = (k) => tx('readonly', (s) => s.get(k));
  const set = (k, v) => tx('readwrite', (s) => s.put(v, k));
  const del = (k) => tx('readwrite', (s) => s.delete(k));

  const Uloziste = {
    async nactiTrezor() { return get('trezor'); },

    async ulozTrezor(bytes) {
      const zaznam = { bytes, cas: Date.now() };
      await set('trezor', zaznam);
      const h = (await get('historie')) || [];
      h.unshift(zaznam);
      await set('historie', h.slice(0, HISTORIE_MAX));
      return zaznam;
    },

    async historie() { return (await get('historie')) || []; },

    async smazVse() {
      for (const k of ['trezor', 'historie', 'soubor', 'posledniZaloha', 'sync', 'bio', 'gtoken']) await del(k);
    },

    async nastaveni() {
      return Object.assign({ zamekMin: 5, zamekPriSkryti: true, schrankaS: 30, kopirovatHesla: false, motiv: 'auto', temaD: 'grafit', temaS: 'grafit', efekty: true, pozadiVolba: 'puvodni', pozadi: true }, (await get('nastaveni')) || {});
    },
    async ulozNastaveni(n) { await set('nastaveni', n); },

    async syncStav() { return (await get('sync')) || {}; },
    async ulozSyncStav(o) { await set('sync', o); },

    // obecné hodnoty jen pro toto zařízení (token Google, otisk prstu…)
    hodnota: (k) => get(k),
    nastavHodnotu: (k, v) => (v == null ? del(k) : set(k, v)),

    async posledniZaloha() { return (await get('posledniZaloha')) || 0; },
    async oznacZalohu() { await set('posledniZaloha', Date.now()); },

    // ---- propojený soubor na disku (File System Access API, Chrome na PC) ----
    umiSoubor() { return 'showSaveFilePicker' in window; },

    async propojSoubor() {
      const handle = await window.showSaveFilePicker({
        suggestedName: 'PassSAFE.kdbx',
        types: [{ description: 'Trezor KeePass', accept: { 'application/octet-stream': ['.kdbx'] } }]
      });
      await set('soubor', handle);
      return handle;
    },
    async soubor() { return get('soubor'); },
    async odpojSoubor() { await del('soubor'); },

    // vrátí 'granted' | 'prompt' | 'denied' | null (žádný soubor)
    async opravneniSouboru(pozadat) {
      const h = await get('soubor');
      if (!h) return null;
      const opt = { mode: 'readwrite' };
      let st = await h.queryPermission(opt);
      if (st === 'prompt' && pozadat) st = await h.requestPermission(opt);
      return st;
    },

    async zapisDoSouboru(bytes) {
      const h = await get('soubor');
      if (!h) return false;
      if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted') return false;
      const w = await h.createWritable();
      await w.write(bytes);
      await w.close();
      await this.oznacZalohu();
      return true;
    }
  };

  window.PS_Uloziste = Uloziste;
})();
