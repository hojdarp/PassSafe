/* PassSAFE – odemykání otiskem prstu (WebAuthn s rozšířením PRF).
   Otisk se nikdy nepřenáší: čtečka v zařízení vrátí tajnou hodnotu (PRF), ze které se odvodí klíč.
   Tím klíčem je zašifrované hlavní heslo uložené jen v tomto zařízení. */
(function () {
  'use strict';

  const U = window.PS_Uloziste;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const nahodne = (n) => crypto.getRandomValues(new Uint8Array(n));
  const b64 = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8)));
  const zb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function podporovano() {
    try {
      return !!(window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable &&
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
    } catch (e) { return false; }
  }

  async function klic(prf, sul) {
    const z = await crypto.subtle.importKey('raw', prf, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: sul, info: enc.encode('PassSAFE otisk v1') },
      z, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function prfZiskej(credId, sul) {
    const a = await navigator.credentials.get({
      publicKey: {
        challenge: nahodne(32), rpId: location.hostname, userVerification: 'required', timeout: 60000,
        allowCredentials: [{ type: 'public-key', id: credId, transports: ['internal', 'hybrid'] }],
        extensions: { prf: { eval: { first: sul } } }
      }
    });
    const r = a.getClientExtensionResults().prf;
    if (!r || !r.results || !r.results.first) throw new Error('PRF_NEPODPOROVANO');
    return r.results.first;
  }

  // ověření otiskem bez PRF (jen potvrzení uživatele)
  async function overOtisk(credId) {
    await navigator.credentials.get({
      publicKey: {
        challenge: nahodne(32), rpId: location.hostname, userVerification: 'required', timeout: 60000,
        allowCredentials: [{ type: 'public-key', id: credId, transports: ['internal', 'hybrid'] }]
      }
    });
  }

  // zapne otisk: vytvoří přístupový klíč v zařízení a zašifruje jím hlavní heslo.
  // zalozni=true: když zařízení neumí PRF, heslo se zašifruje klíčem uloženým jen v tomto prohlížeči
  // (nejde z něj vyexportovat) a k jeho použití aplikace vyžaduje otisk. Méně bezpečné než PRF.
  let posledni = null; // credential z nepovedeného pokusu – při záložním režimu se nevytváří znovu
  async function zapni(heslo, nazev, zalozni) {
    let credId, sul, prf = null;
    if (zalozni && posledni) ({ credId, sul } = posledni);
    else {
      sul = nahodne(32);
      const c = await navigator.credentials.create({
        publicKey: {
          rp: { name: 'PassSAFE', id: location.hostname },
          user: { id: nahodne(16), name: 'PassSAFE', displayName: nazev || 'PassSAFE – odemknutí trezoru' },
          challenge: nahodne(32),
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'required', requireResidentKey: true },
          timeout: 60000,
          extensions: { prf: { eval: { first: sul } } }
        }
      });
      credId = new Uint8Array(c.rawId);
      const ext = c.getClientExtensionResults().prf;
      if (ext && ext.results && ext.results.first) prf = ext.results.first;
      else if (ext && ext.enabled !== false) { try { prf = await prfZiskej(credId, sul); } catch (e) { if (e.message !== 'PRF_NEPODPOROVANO') throw e; } }
      posledni = { credId, sul };
    }
    const iv = nahodne(12);
    if (prf) {
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await klic(prf, sul), enc.encode(heslo));
      await U.nastavHodnotu('bio', { credId: b64(credId), sul: b64(sul), iv: b64(iv), ct: b64(ct), cas: Date.now() });
    } else if (zalozni) {
      await overOtisk(credId);
      const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(heslo));
      await U.nastavHodnotu('bio', { rezim: 'zarizeni', klic: k, credId: b64(credId), iv: b64(iv), ct: b64(ct), cas: Date.now() });
    } else throw new Error('PRF_NEPODPOROVANO');
    posledni = null;
  }

  async function rezim() { const z = await U.hodnota('bio'); return z ? (z.rezim || 'prf') : null; }

  async function zapnuto() { return !!(await U.hodnota('bio')); }
  async function vypni() { await U.nastavHodnotu('bio', null); }

  // vrátí hlavní heslo po přiložení prstu
  async function odemkni() {
    const z = await U.hodnota('bio');
    if (!z) throw new Error('NENI_ZAPNUTO');
    if (z.rezim === 'zarizeni') {
      await overOtisk(zb64(z.credId));
      return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: zb64(z.iv) }, z.klic, zb64(z.ct)));
    }
    const sul = zb64(z.sul);
    const prf = await prfZiskej(zb64(z.credId), sul);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: zb64(z.iv) }, await klic(prf, sul), zb64(z.ct));
    return dec.decode(pt);
  }

  // Mobilní aplikace (Android): otisk přes Android Keystore – klíč jde použít jen po ověření otiskem.
  const N = window.PS_Nativ;
  if (N) {
    window.PS_Bio = {
      podporovano: async () => { try { return (await N.otiskDostupny()).dostupny; } catch (e) { return false; } },
      async zapni(heslo) {
        const r = await N.otiskUloz({ heslo });
        await U.nastavHodnotu('bio', { rezim: 'nativni', iv: r.iv, ct: r.ct, cas: Date.now() });
      },
      zapnuto, rezim,
      async vypni() { await N.otiskSmaz().catch(() => {}); await U.nastavHodnotu('bio', null); },
      async odemkni() {
        const z = await U.hodnota('bio');
        if (!z) throw new Error('NENI_ZAPNUTO');
        try { return (await N.otiskNacti({ iv: z.iv, ct: z.ct })).heslo; }
        catch (e) {
          if (e.code === 'OTISK_ZNEPLATNEN') { await U.nastavHodnotu('bio', null); throw new Error(L('Otisky v telefonu se změnily. Odemkni heslem a otisk zapni znovu.')); }
          throw new Error(e.code === 'ZRUSENO' ? L('Zrušeno') : (e.message || L('Otisk se nepodařilo ověřit')));
        }
      }
    };
  } else window.PS_Bio = { podporovano, zapni, zapnuto, vypni, odemkni, rezim };
})();
