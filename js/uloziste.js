/* PassSAFE – úložiště: IndexedDB v prohlížeči (vždy) a propojený soubor na PC (volitelně).
   Ukládají se jen zašifrované bajty souboru .kdbx. */
(function () {
  'use strict';

  const DB = 'passsafe', STORE = 'kv', HISTORIE_MAX = 20, HISTORIE_BAJTU = 30 * 1024 * 1024;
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

    // jen jedno okno PassSAFE v jednu chvíli čte a zapisuje společný trezor (uvnitř fn znovu nevolat)
    zamek: (fn) => (navigator.locks ? navigator.locks.request('passsafe-uloziste', fn) : fn()),

    // jenHistorie: současný trezor nechat být a verzi jen odložit do historie (hned za současnou)
    async ulozTrezor(bytes, jenHistorie) {
      const zaznam = { bytes, cas: Date.now() };
      if (!jenHistorie) await set('trezor', zaznam);
      const h = (await get('historie')) || [];
      h.splice(jenHistorie ? 1 : 0, 0, zaznam);
      // nejvýš 20 verzí a dohromady 30 MB (velké přílohy), dvě poslední se nechají vždy
      let soucet = 0;
      await set('historie', h.filter((z, i) => { soucet += z.bytes.byteLength; return i < 2 || (i < HISTORIE_MAX && soucet <= HISTORIE_BAJTU); }));
      return zaznam;
    },

    async historie() { return (await get('historie')) || []; },

    // nechá jen současnou verzi (starší jdou otevřít starým hlavním heslem)
    async smazStarsiVerze() { await set('historie', ((await get('historie')) || []).slice(0, 1)); },

    async smazVse() {
      for (const k of ['trezor', 'historie', 'soubor', 'posledniZaloha', 'sync', 'bio', 'gtoken', 'synclog', 'relaceKlic']) await del(k);
    },

    async nastaveni() {
      return Object.assign({ zamekMin: 5, zamykatHned: false, schrankaS: 30, kopirovatHesla: false, motiv: 'auto', temaD: 'grafit', temaS: 'grafit', efekty: true, pozadiVolba: 'puvodni', pozadi: true }, (await get('nastaveni')) || {});
    },
    async ulozNastaveni(n) { await set('nastaveni', n); },

    async syncStav() { return (await get('sync')) || {}; },
    // zachovatCekani: nesmazat značku neodeslaných změn, kterou zapsalo jiné okno
    async ulozSyncStav(o, zachovatCekani) {
      await tx('readwrite', (s) => {
        if (!zachovatCekani) return s.put(o, 'sync');
        const r = s.get('sync');
        r.onsuccess = () => s.put(r.result && r.result.spinavy ? Object.assign({}, o, { spinavy: true }) : o, 'sync');
      });
    },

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
