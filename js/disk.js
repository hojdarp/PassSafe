/* PassSAFE – Google Disk: přihlášení (OAuth 2 bez cizích skriptů) a práce se souborem trezoru.
   Oprávnění drive.file: aplikace vidí jen soubory, které sama vytvořila, nic jiného na Disku. */
(function () {
  'use strict';

  const C = window.PS_CONFIG || {};
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const AUTH = C.googleAuthUrl || 'https://accounts.google.com/o/oauth2/v2/auth';
  const API = (C.googleApi || 'https://www.googleapis.com') + '/drive/v3';
  const UPLOAD = (C.googleApi || 'https://www.googleapis.com') + '/upload/drive/v3/files';
  const SLOZKA = 'PassSAFE';
  const SOUBOR = 'PassSAFE.kdbx';
  const KANAL = 'passsafe-oauth';
  const U = window.PS_Uloziste;

  // starší verze tu nechávaly token z přihlášení
  try { localStorage.removeItem(KANAL); } catch (e) { /* nic */ }

  let token = null; // { access, exp }

  const redirectUri = () => new URL('oauth.html', location.href).href.split('#')[0].split('?')[0];
  const clientId = async () => C.googleClientId || ((await U.nastaveni()).googleClientId || '');

  // Token se čte i z úložiště (sdílené mezi okny): když ho obnovilo jiné okno PassSAFE, platí i tady.
  async function nactiToken() {
    if (token && token.exp > Date.now() + 60000) return token;
    const t = await U.hodnota('gtoken');
    if (t && t.exp > Date.now() + 60000) token = t;
    return token;
  }
  // Krátký záznam o přihlašování a synchronizaci (jen v zařízení, bez tokenů) – pro hledání chyb.
  let zaznamy = null;
  async function zaznam(text) {
    try {
      if (!zaznamy) zaznamy = (await U.hodnota('synclog')) || [];
      zaznamy.push(new Date().toLocaleString('cs-CZ') + ' ' + text);
      if (zaznamy.length > 40) zaznamy = zaznamy.slice(-40);
      await U.nastavHodnotu('synclog', zaznamy);
    } catch (e) { /* nic */ }
  }
  async function maToken() { const t = await nactiToken(); return !!(t && t.exp > Date.now() + 60000); }
  async function odhlas() { token = null; await U.nastavHodnotu('gtoken', null); }

  function nahodne() {
    const b = new Uint8Array(16); crypto.getRandomValues(b);
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  }

  // Musí se volat přímo z kliknutí uživatele (jinak prohlížeč zablokuje okno).
  // o.vybratUcet = nabídnout výběr účtu, o.hint = e-mail účtu, který se má použít,
  // o.tichy = nejdřív bez otázek (prompt=none): u známého účtu se okno samo zavře; když Google něco
  // potřebuje potvrdit, stejné okno pokračuje běžným přihlášením.
  let probiha = null;
  function prihlas(o) {
    if (probiha) return probiha;
    o = o || {};
    zaznam('přihlášení Google start' + (o.tichy ? ' (tiše)' : '') + (o.vybratUcet ? ' (výběr účtu)' : ''));
    probiha = prihlasOkno(o);
    const konec = () => { probiha = null; };
    probiha.then(() => { zaznam('přihlášení Google OK'); konec(); }, (e) => { zaznam('přihlášení Google chyba: ' + (e && e.message)); konec(); });
    return probiha;
  }
  const TICHE_CHYBY = ['interaction_required', 'login_required', 'consent_required', 'account_selection_required'];
  function prihlasOkno(o) {
    if (window.PS_Nativ) return prihlasNativne(o);
    const tichy = !!(o.tichy && o.hint && !o.vybratUcet);
    const state = (tichy ? 't' : 'v') + nahodne();
    const okno = window.open('about:blank', 'passsafe-google', 'width=500,height=650');
    if (!okno) return Promise.reject(new Error('OKNO_ZABLOKOVANO'));
    return clientId().then((cid) => {
      if (!cid) { okno.close(); throw new Error('CHYBI_CLIENT_ID'); }
      const par = { client_id: cid, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPE, include_granted_scopes: 'true', state };
      if (o.vybratUcet) par.prompt = 'select_account';
      else if (o.hint) par.login_hint = o.hint;
      const adresa = (p) => AUTH + '?' + new URLSearchParams(p).toString();
      okno.location.href = adresa(tichy ? Object.assign({ prompt: 'none' }, par) : par);
      let ticheKolo = tichy, odbytaChyba = 0;
      return new Promise((res, rej) => {
        const kanal = 'BroadcastChannel' in window ? new BroadcastChannel(KANAL) : null;
        let hotovo = false;
        const konec = (fn, v) => {
          if (hotovo) return; hotovo = true;
          clearInterval(hlidac); clearTimeout(limit);
          if (kanal) kanal.close();
          window.removeEventListener('message', naZpravu);
          window.removeEventListener('storage', naUlozeni);
          fn(v);
        };
        const zpracuj = async (d) => {
          if (!d || d.typ !== 'passsafe-oauth' || d.state !== state) return;
          if (d.cas && d.cas === odbytaChyba) return; // stejná zpráva přišla víc cestami (okno, kanál, úložiště)
          if (d.error && ticheKolo && TICHE_CHYBY.includes(d.error)) {
            odbytaChyba = d.cas;
            zaznam('tiché přihlášení: ' + d.error + ' → běžné');
            ticheKolo = false; // Google chce něco potvrdit → běžné přihlášení ve stejném okně
            try { okno.location.href = adresa(par); } catch (e) { return konec(rej, new Error('OKNO_ZAVRENO')); }
            return;
          }
          if (d.error) return konec(rej, new Error(d.error === 'access_denied' ? 'ZAMITNUTO' : d.error));
          if ((d.scope || '').indexOf(SCOPE) === -1) return konec(rej, new Error('CHYBI_OPRAVNENI'));
          token = { access: d.access_token, exp: Date.now() + (Number(d.expires_in) || 3600) * 1000 };
          await U.nastavHodnotu('gtoken', token);
          konec(res, true);
        };
        const naZpravu = (e) => { if (e.origin === location.origin) zpracuj(e.data); };
        const naUlozeni = (e) => { if (e.key === KANAL && e.newValue) { try { zpracuj(JSON.parse(e.newValue)); } catch (x) { /* nic */ } } };
        window.addEventListener('message', naZpravu);
        window.addEventListener('storage', naUlozeni);
        if (kanal) kanal.onmessage = (e) => zpracuj(e.data);
        let zavreno = 0;
        const hlidac = setInterval(() => {
          try {
            if (okno.closed && !zavreno) zavreno = setTimeout(() => konec(rej, new Error('OKNO_ZAVRENO')), 1500);
          } catch (e) { /* jiný původ */ }
        }, 700);
        const limit = setTimeout(() => konec(rej, new Error('VYPRSELO')), 5 * 60000);
      });
    });
  }

  // Mobilní aplikace: token přes Google účet v telefonu (Google nepovoluje přihlášení ve vložené stránce).
  async function prihlasNativne(o) {
    try {
      const r = await Promise.race([
        window.PS_Nativ.googleToken({ ucet: o.vybratUcet ? '' : (o.hint || '') }),
        new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('VYPRSELO'), { code: 'VYPRSELO' })), 120000))
      ]);
      token = { access: r.token, exp: Date.now() + 55 * 60000 };
      await U.nastavHodnotu('gtoken', token);
      return true;
    } catch (e) {
      throw new Error(['ZAMITNUTO', 'CHYBI_OPRAVNENI', 'VYPRSELO'].includes(e.code) ? e.code : L('Google přihlášení selhalo: ') + (e.message || e.code || L('neznámá chyba')));
    }
  }

  async function api(url, opt) {
    if (!(await maToken())) throw new Error('PRIHLASENI');
    opt = opt || {};
    let r;
    try {
      // bez odpovědi do 60 s = nedostupné (jinak by synchronizace mohla viset donekonečna)
      r = await fetch(url, Object.assign({ cache: 'no-store', signal: AbortSignal.timeout(60000) }, opt, {
        headers: Object.assign({ Authorization: 'Bearer ' + token.access }, opt.headers || {})
      }));
    } catch (e) {
      throw new Error('NEDOSTUPNE');
    }
    if (r.status === 401) { await odhlas(); throw new Error('PRIHLASENI'); }
    if (r.status === 404) return null;
    if (!r.ok) {
      let t = ''; try { t = (await r.json()).error.message; } catch (e) { /* nic */ }
      throw new Error('Google Disk ' + r.status + (t ? ': ' + t : ''));
    }
    return r;
  }

  const POLE = 'id,name,version,modifiedTime,trashed,size';
  const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  async function najdi(dotaz, pocet) {
    const r = await api(API + '/files?' + new URLSearchParams({ q: dotaz, spaces: 'drive', fields: 'files(' + POLE + ')', orderBy: 'modifiedTime desc', pageSize: String(pocet || 10) }));
    return r ? ((await r.json()).files || []) : [];
  }

  async function slozka(vytvorit) {
    const f = await najdi(`name='${q(SLOZKA)}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    if (f.length) return f[0].id;
    if (!vytvorit) return null;
    const r = await api(API + '/files?fields=id', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: SLOZKA, mimeType: 'application/vnd.google-apps.folder' })
    });
    return (await r.json()).id;
  }

  async function najdiSoubor() {
    const s = await slozka(false);
    if (!s) return null;
    const f = await najdi(`name='${q(SOUBOR)}' and '${s}' in parents and trashed=false`);
    return f[0] || null;
  }

  async function meta(id) {
    const r = await api(API + '/files/' + encodeURIComponent(id) + '?fields=' + POLE);
    if (!r) return null;
    const m = await r.json();
    return m.trashed ? null : m;
  }

  async function stahniId(id) {
    const r = await api(API + '/files/' + encodeURIComponent(id) + '?alt=media');
    if (!r) return null;
    return r.arrayBuffer();
  }

  async function prepis(id, bytes) {
    const r = await api(UPLOAD + '/' + encodeURIComponent(id) + '?uploadType=media&fields=' + POLE, {
      method: 'PATCH', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes
    });
    if (!r) throw new Error('SOUBOR_ZMIZEL');
    return r.json();
  }

  async function vytvor(bytes, jmeno, popis) {
    const s = await slozka(true);
    const hranice = 'passsafe' + nahodne();
    const metaJson = JSON.stringify({ name: jmeno || SOUBOR, parents: [s], mimeType: 'application/octet-stream', description: popis || 'Zašifrovaný trezor PassSAFE (KeePass KDBX4)' });
    const telo = new Blob([
      `--${hranice}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaJson}\r\n--${hranice}\r\nContent-Type: application/octet-stream\r\n\r\n`,
      bytes, `\r\n--${hranice}--`
    ]);
    const r = await api(UPLOAD + '?uploadType=multipart&fields=' + POLE, {
      method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + hranice }, body: telo
    });
    return r.json();
  }

  // týdenní zálohy ve složce PassSAFE: PassSAFE-zaloha-RRRR-MM-DD.kdbx, drží se posledních `drzet`
  const ZALOHA = 'PassSAFE-zaloha-';
  async function zalohuj(bytes, drzet) {
    const d = new Date(), dva = (n) => String(n).padStart(2, '0');
    const jmeno = `${ZALOHA}${d.getFullYear()}-${dva(d.getMonth() + 1)}-${dva(d.getDate())}.kdbx`;
    await vytvor(bytes, jmeno, 'Týdenní záloha trezoru PassSAFE (zašifrovaná, otevře ji i KeePass)');
    const s = await slozka(false);
    const vse = s ? await najdi(`'${s}' in parents and trashed=false`).catch(() => []) : [];
    const zalohy = vse.filter((f) => f.name.startsWith(ZALOHA)).sort((a, b) => b.name.localeCompare(a.name) || Date.parse(b.modifiedTime) - Date.parse(a.modifiedTime));
    for (const f of zalohy.slice(drzet || 8)) {
      await api(API + '/files/' + encodeURIComponent(f.id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }).catch(() => {});
    }
    return jmeno;
  }

  // po změně hlavního hesla: natrvalo smaže zálohy i starší verze souboru na Disku (jdou otevřít starým heslem)
  // a hned vytvoří novou zálohu. Vrátí počet kopií, které se smazat nepodařilo.
  async function smazStareKopie(bytes, id) {
    const s = await slozka(false);
    const stare = s ? (await najdi(`'${s}' in parents and trashed=false`, 100)).filter((f) => f.name.startsWith(ZALOHA)) : [];
    await zalohuj(bytes, 1000);
    let chyby = 0;
    const smaz = async (cesta) => { try { await api(API + '/files/' + cesta, { method: 'DELETE' }); } catch (e) { chyby++; } };
    for (const f of stare) await smaz(encodeURIComponent(f.id));
    const r = await api(API + '/files/' + encodeURIComponent(id) + '/revisions?' + new URLSearchParams({ fields: 'revisions(id)', pageSize: '200' }));
    const verze = r ? ((await r.json()).revisions || []) : [];
    for (const v of verze.slice(0, -1)) await smaz(encodeURIComponent(id) + '/revisions/' + encodeURIComponent(v.id));
    return chyby;
  }

  async function ucet() {
    try {
      const r = await api(API + '/about?fields=user(emailAddress,displayName)');
      const j = r ? await r.json() : null;
      return j && j.user ? j.user.emailAddress || j.user.displayName || '' : '';
    } catch (e) { return ''; }
  }

  // Úložiště pro synchronizaci. id souboru si pamatuje jen toto zařízení (getId/setId).
  function backend(getId, setId) {
    async function soubor() {
      let id = await getId();
      if (id) {
        const m = await meta(id);
        if (m) return m;
      }
      const f = await najdiSoubor();
      if (f && f.id !== id) await setId(f.id);
      return f;
    }
    return {
      nazev: 'Google Disk',
      async stav() { const m = await soubor(); return m ? { verze: String(m.version) } : null; },
      async stahni() {
        const m = await soubor();
        if (!m) return null;
        const bytes = await stahniId(m.id);
        if (!bytes) return null;
        const po = await meta(m.id);
        // když se soubor mezitím změnil, verze nesedí a synchronizace proběhne znovu
        return { bytes, verze: String(po ? po.version : m.version) };
      },
      async nahraj(bytes, verze) {
        const m = await soubor();
        if ((m ? String(m.version) : null) !== (verze || null)) throw new Error('KONFLIKT');
        const r = m ? await prepis(m.id, bytes) : await vytvor(bytes);
        if (!m) await setId(r.id);
        return { verze: String(r.version) };
      }
    };
  }

  // synchronní kontrola tokenu v paměti (kvůli otevření přihlašovacího okna přímo z kliknutí)
  // rezerva = kolik ms má token ještě platit
  const tokenTed = (rezerva) => !!(token && token.exp > Date.now() + (rezerva || 60000));
  const prihlasuje = () => !!probiha;
  const cekej = () => (probiha || Promise.resolve()).catch(() => {});
  nactiToken().catch(() => {}); // token z minula do paměti (kvůli tokenTed hned po startu)
  window.PS_Disk = { zalohuj, smazStareKopie, prihlas, prihlasuje, cekej, zaznam, odhlas, maToken, tokenTed, najdiSoubor, stahniId, meta, ucet, backend, clientId, redirectUri, SOUBOR, SLOZKA };
})();
