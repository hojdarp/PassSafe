/* PassSAFE – vrstva trezoru: KDBX4 soubor, šifrování a převod položek.
   Používá kdbxweb (formát KeePass) a Argon2id z hash-wasm (WebAssembly). */
(function () {
  'use strict';

  const K = window.kdbxweb;
  const { TYPY, CHRANENE } = window.PS_TYPY;

  // Argon2 pro kdbxweb (paměť přichází v KiB)
  K.CryptoEngine.setArgon2Impl((password, salt, memory, iterations, length, parallelism, type) => {
    const fn = type === 2 ? 'argon2id' : type === 1 ? 'argon2i' : 'argon2d';
    return window.hashwasm[fn]({
      password: new Uint8Array(password), salt: new Uint8Array(salt), parallelism, iterations,
      memorySize: memory, hashLength: length, outputType: 'binary'
    }).then((r) => r.buffer.slice(r.byteOffset, r.byteOffset + r.byteLength));
  });

  // Parametry odvození klíče: Argon2id, 64 MiB, 3 průchody, paralelismus 2
  const KDF = { memory: 64 * 1024 * 1024, iterations: 3, parallelism: 2 };
  const META_TYP = 'PassSAFE.Typ';
  const META_FAV = 'PassSAFE.Oblíbené';
  const STANDARD = ['Title', 'UserName', 'Password', 'URL', 'Notes'];

  const PV = (s) => K.ProtectedValue.fromString(s == null ? '' : String(s));
  const txt = (v) => (v == null ? '' : v instanceof K.ProtectedValue ? v.getText() : String(v));

  function nastavKdf(db) {
    db.setKdf(K.Consts.KdfId.Argon2id);
    const p = db.header.kdfParameters;
    const VT = K.VarDictionary.ValueType;
    p.set('M', VT.UInt64, K.Int64.from(KDF.memory));
    p.set('I', VT.UInt64, K.Int64.from(KDF.iterations));
    p.set('P', VT.UInt32, KDF.parallelism);
  }

  class Trezor {
    constructor(db) { this.db = db; }

    static async vytvor(heslo, nazev) {
      const cred = new K.Credentials(PV(heslo));
      const db = K.Kdbx.create(cred, nazev || 'PassSAFE');
      nastavKdf(db);
      db.meta.recycleBinEnabled = true;
      db.createRecycleBin();
      db.meta.historyMaxItems = 10;
      const t = new Trezor(db);
      const kos = t.kos();
      if (kos) kos.name = 'Koš';
      for (const typ of window.PS_TYPY.PORADI) t.skupina(typ);
      return t;
    }

    static async otevri(data, heslo) {
      const cred = new K.Credentials(PV(heslo));
      try {
        const db = await K.Kdbx.load(data, cred);
        return new Trezor(db);
      } catch (e) {
        if (e && e.code === K.Consts.ErrorCodes.InvalidKey) throw new Error('SPATNE_HESLO');
        if (e && e.code === K.Consts.ErrorCodes.BadSignature) throw new Error('NENI_KDBX');
        throw e;
      }
    }

    async uloz() { return this.db.save(); }

    // údaje pro synchronizaci (adresa a přihlášení k NAS) – uložené šifrovaně uvnitř trezoru
    syncUdaje() {
      const v = this.db.meta.customData && this.db.meta.customData.get('PassSAFE.sync');
      try { return v && v.value ? JSON.parse(v.value) : null; } catch (e) { return null; }
    }
    nastavSyncUdaje(o) {
      if (!this.db.meta.customData) this.db.meta.customData = new Map();
      if (o) this.db.meta.customData.set('PassSAFE.sync', { value: JSON.stringify(o), lastModified: new Date() });
      else this.db.meta.customData.delete('PassSAFE.sync');
    }

    // sloučí vzdálenou verzi souboru do tohoto trezoru; heslo jen když je na serveru jiné
    async slouc(bytes, heslo) {
      const cred = heslo != null ? new K.Credentials(PV(heslo)) : this.db.credentials;
      let remote;
      try {
        remote = await K.Kdbx.load(bytes, cred);
      } catch (e) {
        if (e && e.code === K.Consts.ErrorCodes.InvalidKey) throw new Error('SPATNE_HESLO');
        throw e;
      }
      try {
        this.db.merge(remote);
      } catch (e) {
        if (e && e.code === K.Consts.ErrorCodes.MergeError) throw new Error('JINY_TREZOR');
        throw e;
      }
      if (heslo != null) { this.db.credentials = cred; nastavKdf(this.db); }
    }

    async zmenHeslo(noveHeslo) {
      await this.db.credentials.setPassword(PV(noveHeslo));
      nastavKdf(this.db);
    }

    get nazev() { return this.db.meta.name || 'PassSAFE'; }

    kos() {
      const u = this.db.meta.recycleBinUuid;
      return u && !u.empty ? this.db.getGroup(u) : null;
    }

    skupina(typ) {
      const root = this.db.getDefaultGroup();
      const jmeno = TYPY[typ].skupina;
      let g = root.groups.find((x) => x.name === jmeno);
      if (!g) g = this.db.createGroup(root, jmeno);
      return g;
    }

    *zaznamy(veKosi) {
      const kos = this.kos();
      const root = this.db.getDefaultGroup();
      const vKosi = (e) => {
        for (let g = e.parentGroup; g; g = g.parentGroup) if (kos && g === kos) return true;
        return false;
      };
      for (const e of root.allEntries()) {
        if (vKosi(e) === !!veKosi) yield e;
      }
    }

    najdi(id) {
      for (const e of this.db.getDefaultGroup().allEntries()) if (e.uuid.id === id) return e;
      return null;
    }

    polozky(veKosi) { return Array.from(this.zaznamy(veKosi), (e) => zaznamNaPolozku(e)); }

    polozka(id) { const e = this.najdi(id); return e ? zaznamNaPolozku(e) : null; }

    ulozPolozku(p) {
      let e = p.id ? this.najdi(p.id) : null;
      if (e) {
        e.pushHistory();
      } else {
        e = this.db.createEntry(this.skupina(p.type));
      }
      polozkaDoZaznamu(p, e);
      e.times.update();
      return e.uuid.id;
    }

    smaz(id) { const e = this.najdi(id); if (e) this.db.remove(e); }

    obnov(id) {
      const e = this.najdi(id);
      if (!e) return;
      const p = zaznamNaPolozku(e);
      this.db.move(e, this.skupina(p.type));
      e.times.update();
    }

    smazTrvale(id) { const e = this.najdi(id); if (e) this.db.move(e, null); }

    vysypKos() { for (const e of Array.from(this.zaznamy(true))) this.db.move(e, null); }

    stitky() {
      const s = new Map();
      for (const e of this.zaznamy(false)) for (const t of e.tags) s.set(t, (s.get(t) || 0) + 1);
      return Array.from(s.entries()).sort((a, b) => a[0].localeCompare(b[0], 'cs'));
    }
  }

  function odhadniTyp(e) {
    const f = e.fields;
    const ma = (k) => txt(f.get(k)).trim() !== '';
    if (ma('SSID')) return 'wifi';
    if (ma('Platforma')) return 'game';
    if (ma('Číslo karty')) return 'card';
    if (ma('UserName') || ma('Password') || ma('URL')) return 'web';
    for (const k of f.keys()) if (!STANDARD.includes(k) && !k.startsWith('PassSAFE.')) return 'custom';
    return 'note';
  }

  function zaznamNaPolozku(e) {
    let type = txt(e.fields.get(META_TYP));
    if (!TYPY[type]) type = odhadniTyp(e);
    const def = TYPY[type];
    const f = {};
    const pouzite = new Set(['Title', 'Notes', META_TYP, META_FAV]);
    for (const pole of def.pole) {
      f[pole.k] = txt(e.fields.get(pole.kdbx));
      pouzite.add(pole.kdbx);
    }
    const custom = [];
    for (const [k, v] of e.fields) {
      if (pouzite.has(k) || k.startsWith('PassSAFE.')) continue;
      const hodnota = txt(v);
      if (STANDARD.includes(k) && hodnota === '') continue;
      custom.push({ name: k, value: hodnota, hidden: v instanceof K.ProtectedValue });
    }
    return {
      id: e.uuid.id,
      type,
      title: txt(e.fields.get('Title')),
      f,
      notes: txt(e.fields.get('Notes')),
      tags: e.tags.slice(),
      fav: txt(e.fields.get(META_FAV)) === '1',
      custom,
      created: e.times.creationTime ? e.times.creationTime.getTime() : 0,
      modified: e.times.lastModTime || 0,
      historyCount: e.history.length
    };
  }

  function polozkaDoZaznamu(p, e) {
    const def = TYPY[p.type];
    const pole = new Map();
    let title = (p.title || '').trim();
    if (!title && p.type === 'wifi') title = (p.f.ssid || '').trim();
    pole.set('Title', title || 'Bez názvu');
    pole.set('UserName', '');
    pole.set('Password', PV(''));
    pole.set('URL', '');
    pole.set('Notes', p.notes || '');
    for (const d of def.pole) {
      const v = p.f[d.k] == null ? '' : String(p.f[d.k]);
      if (v === '' && !STANDARD.includes(d.kdbx)) continue;
      pole.set(d.kdbx, CHRANENE.has(d.kind) ? PV(v) : v);
    }
    for (const c of p.custom || []) {
      const n = (c.name || '').trim();
      if (!n || pole.has(n) && !STANDARD.includes(n)) continue;
      if (STANDARD.includes(n) && n !== 'Notes' && n !== 'Title') {
        // standardní pole KeePassu, které daný typ nepoužívá
        pole.set(n, n === 'Password' || c.hidden ? PV(c.value) : c.value);
        continue;
      }
      if (n === 'Notes' || n === 'Title') continue;
      pole.set(n, c.hidden ? PV(c.value) : String(c.value || ''));
    }
    pole.set(META_TYP, p.type);
    if (p.fav) pole.set(META_FAV, '1');
    e.fields = pole;
    e.tags = Array.from(new Set((p.tags || []).map((t) => t.trim()).filter(Boolean)));
  }

  window.PS_Trezor = Trezor;
})();
