/* PassSAFE – vrstva trezoru: KDBX4 soubor, šifrování a převod položek.
   Používá kdbxweb (formát KeePass) a Argon2id z hash-wasm (WebAssembly). */
(function () {
  'use strict';

  const K = window.kdbxweb;
  const Kat = window.PS_Kat;
  const { CHRANENE, STANDARD, ZAKLAD, ZAKLAD_KLICE } = Kat;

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
  const META_ODKAZY = 'PassSAFE.Propojení';
  const META_KAT = 'PassSAFE.kategorie';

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
      Kat.nastav(Kat.vychoziNove());
      t.nastavData(META_KAT, { seznam: Kat.seznam() });
      for (const k of Kat.seznam()) t.skupina(k.id);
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

    // vlastní data aplikace uložená šifrovaně v trezoru (synchronizují se s ním)
    data(klic) {
      const v = this.db.meta.customData && this.db.meta.customData.get(klic);
      try { return v && v.value ? JSON.parse(v.value) : null; } catch (e) { return null; }
    }
    nastavData(klic, o) {
      if (!this.db.meta.customData) this.db.meta.customData = new Map();
      if (o != null) this.db.meta.customData.set(klic, { value: JSON.stringify(o), lastModified: new Date() });
      else this.db.meta.customData.delete(klic);
    }

    // kategorie: seznam definic v trezoru, nebo výchozí
    nactiKategorie() {
      const d = this.data(META_KAT);
      // nezměněné kategorie ze starších verzí převeď na nové výchozí (uloží se s další změnou)
      if (Kat.nastav(d && d.seznam)) this.nastavData(META_KAT, Object.assign({}, d, { seznam: Kat.seznam() }));
      // staré údaje synchronizace přes NAS (verze 1.1) už nejsou potřeba
      if (this.data('PassSAFE.sync')) this.nastavData('PassSAFE.sync', null);
      return Kat.seznam();
    }
    ulozKategorie(seznam) {
      const stare = new Map(Kat.seznam().map((k) => [k.id, k.nazev]));
      Kat.nastav(seznam);
      // přejmenované kategorie = přejmenovat i skupinu v KDBX
      for (const k of Kat.seznam()) {
        const puv = stare.get(k.id);
        if (puv && puv !== k.nazev) {
          const g = this.najdiSkupinu(puv);
          if (g && !this.najdiSkupinu(k.nazev)) { g.name = k.nazev; g.times.update(); }
        }
        this.skupina(k.id);
      }
      this.nastavData(META_KAT, { verze: 1, seznam: Kat.seznam() });
    }
    pocetVKategorii(id, sKosem) {
      let n = 0;
      for (const e of this.zaznamy(false)) if (typZaznamu(e) === id) n++;
      if (sKosem) for (const e of this.zaznamy(true)) if (typZaznamu(e) === id) n++;
      return n;
    }
    smazKategorii(id) {
      if (this.pocetVKategorii(id, false)) throw new Error('NENI_PRAZDNA');
      const def = Kat.def(id);
      const g = this.najdiSkupinu(def.nazev);
      if (g && !g.entries.length && !g.groups.length) this.db.remove(g);
      this.ulozKategorie(Kat.seznam().filter((k) => k.id !== id));
    }
    presun(id, novyTyp) {
      const e = this.najdi(id);
      if (!e) return;
      const p = zaznamNaPolozku(e);
      p.type = novyTyp;
      e.pushHistory();
      polozkaDoZaznamu(p, e);
      this.db.move(e, this.skupina(novyTyp));
      e.times.update();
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

    najdiSkupinu(jmeno) {
      return this.db.getDefaultGroup().groups.find((x) => x.name === jmeno) || null;
    }

    skupina(typ) {
      const jmeno = Kat.def(typ).nazev;
      return this.najdiSkupinu(jmeno) || this.db.createGroup(this.db.getDefaultGroup(), jmeno);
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

    veKosi(e) {
      const kos = this.kos();
      for (let g = e.parentGroup; g; g = g.parentGroup) if (kos && g === kos) return true;
      return false;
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
      // změněná kategorie = přesunout i do její skupiny (mimo koš)
      const cil = this.skupina(p.type);
      if (e.parentGroup !== cil && !this.veKosi(e)) this.db.move(e, cil);
      e.times.update();
      return e.uuid.id;
    }

    // obsah přílohy položky (Uint8Array) nebo null
    priloha(id, jmeno) {
      const e = this.najdi(id);
      const b = e && e.binaries.get(jmeno);
      return b ? binBajty(b) : null;
    }

    // nastaví přílohy položky: [{ name, data? (nový soubor), zdroj? (id položky, ze které se převezme) }]
    async nastavPrilohy(id, seznam) {
      const e = this.najdi(id);
      if (!e) return;
      const nove = new Map();
      for (const x of seznam) {
        if (x.data) nove.set(x.name, await this.db.createBinary(K.ProtectedValue.fromBinary(x.data)));
        else {
          const z = this.najdi(x.zdroj || id);
          const b = z && z.binaries.get(x.puvodni || x.name);
          if (b) nove.set(x.name, b);
        }
      }
      e.binaries = nove;
    }

    // předchozí hesla položky z historie KDBX (nejnovější první, bez opakování a bez současného)
    historieHesel(id) {
      const e = this.najdi(id);
      if (!e) return [];
      const ted = txt(e.fields.get('Password')), vidane = new Set([ted]), out = [];
      for (let i = e.history.length - 1; i >= 0; i--) {
        const h = e.history[i], heslo = txt(h.fields.get('Password'));
        if (!heslo || vidane.has(heslo)) continue;
        vidane.add(heslo);
        const t = h.times.lastModTime; out.push({ heslo, cas: t ? new Date(t).getTime() : 0 });
      }
      return out;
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
    // podle skupiny (KeePass soubory z jiných aplikací)
    const g = e.parentGroup && e.parentGroup.name;
    const podleSkupiny = g && Kat.seznam().find((k) => k.nazev === g);
    if (podleSkupiny) return podleSkupiny.id;
    if (ma('SSID') && Kat.existuje('wifi')) return 'wifi';
    if (ma('Platforma') && Kat.existuje('game')) return 'game';
    if (ma('Číslo karty') && Kat.existuje('card')) return 'card';
    if ((ma('UserName') || ma('Password') || ma('URL')) && Kat.existuje('web')) return 'web';
    if (!ma('UserName') && !ma('Password') && Kat.existuje('note')) {
      let jine = false;
      for (const k of f.keys()) if (!STANDARD.includes(k) && !k.startsWith('PassSAFE.')) jine = true;
      if (!jine) return 'note';
    }
    return Kat.existuje('custom') ? 'custom' : Kat.seznam()[0].id;
  }

  function typZaznamu(e) {
    const t = txt(e.fields.get(META_TYP));
    return t && Kat.existuje(t) ? t : odhadniTyp(e);
  }

  function zaznamNaPolozku(e) {
    const type = typZaznamu(e);
    const def = Kat.def(type);
    const f = {};
    const pouzite = new Set(['Title', 'Notes', META_TYP, META_FAV]);
    for (const pole of Kat.vsechnaPole(def)) {
      f[pole.kdbx] = txt(e.fields.get(pole.kdbx));
      pouzite.add(pole.kdbx);
    }
    const custom = [];
    for (const [k, v] of e.fields) {
      if (pouzite.has(k) || k.startsWith('PassSAFE.')) continue;
      const hodnota = txt(v);
      if (hodnota === '') continue;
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
      historyCount: e.history.length,
      // přílohy (nativní KDBX binaries): jen název a velikost, data se čtou až při stažení
      // propojené položky (UUID odkazovaných položek)
      odkazy: txt(e.fields.get(META_ODKAZY)).split(',').filter(Boolean),
      prilohy: Array.from(e.binaries, ([name, b]) => ({ name, size: binBajty(b).byteLength, zdroj: e.uuid.id }))
    };
  }

  // obsah přílohy jako Uint8Array (ProtectedValue i obyčejná data)
  function binBajty(b) {
    const v = b && typeof b === 'object' && 'value' in b && !(b instanceof K.ProtectedValue) ? b.value : b;
    if (v instanceof K.ProtectedValue) return v.getBinary();
    return v instanceof ArrayBuffer ? new Uint8Array(v) : v instanceof Uint8Array ? v : new Uint8Array(0);
  }

  function polozkaDoZaznamu(p, e) {
    const def = Kat.def(p.type);
    const pole = new Map();
    let title = (p.title || '').trim();
    if (!title && p.f) title = String(p.f.SSID || p.f.UserName || p.f['E-mail'] || '').trim();
    pole.set('Title', title || 'Bez názvu');
    pole.set('UserName', '');
    pole.set('Password', PV(''));
    pole.set('URL', '');
    pole.set('Notes', p.notes || '');
    for (const d of Kat.vsechnaPole(def)) {
      const v = p.f[d.kdbx] == null ? '' : String(p.f[d.kdbx]);
      if (v === '' && !STANDARD.includes(d.kdbx)) continue;
      pole.set(d.kdbx, CHRANENE.has(d.kind) ? PV(v) : v);
    }
    // vyplněná pole, která nová kategorie nemá, se nezahodí (zůstanou jako vlastní pole)
    if (p.f) {
      for (const [k, v] of Object.entries(p.f)) {
        if ((pole.has(k) && txt(pole.get(k)) !== '') || v == null || String(v) === '') continue;
        if (!(p.custom || []).some((c) => c.name === k)) (p.custom = p.custom || []).push({ name: k, value: String(v), hidden: e.fields.get(k) instanceof K.ProtectedValue });
      }
    }
    for (const c of p.custom || []) {
      const n = (c.name || '').trim();
      if (!n || n === 'Title' || n === 'Notes' || n.startsWith('PassSAFE.')) continue;
      if (pole.has(n) && !(STANDARD.includes(n) && txt(pole.get(n)) === '')) continue;
      pole.set(n, c.hidden || n === 'Password' ? PV(c.value) : String(c.value || ''));
    }
    pole.set(META_TYP, p.type);
    if (p.fav) pole.set(META_FAV, '1');
    if (p.odkazy && p.odkazy.length) pole.set(META_ODKAZY, p.odkazy.join(','));
    e.fields = pole;
    e.tags = Array.from(new Set((p.tags || []).map((t) => t.trim()).filter(Boolean)));
  }

  window.PS_Trezor = Trezor;
})();
