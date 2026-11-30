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

  // zapne otisk: vytvoří přístupový klíč v zařízení a zašifruje jím hlavní heslo
  async function zapni(heslo, nazev) {
    const sul = nahodne(32);
    const c = await navigator.credentials.create({
      publicKey: {
        rp: { name: 'PassSAFE', id: location.hostname },
        user: { id: nahodne(16), name: 'PassSAFE', displayName: nazev || 'PassSAFE – odemknutí trezoru' },
        challenge: nahodne(32),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60000,
        extensions: { prf: { eval: { first: sul } } }
      }
    });
    const ext = c.getClientExtensionResults().prf;
    if (!ext || ext.enabled === false) throw new Error('PRF_NEPODPOROVANO');
    const credId = new Uint8Array(c.rawId);
    const prf = ext.results && ext.results.first ? ext.results.first : await prfZiskej(credId, sul);
    const iv = nahodne(12);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await klic(prf, sul), enc.encode(heslo));
    await U.nastavHodnotu('bio', { credId: b64(credId), sul: b64(sul), iv: b64(iv), ct: b64(ct), cas: Date.now() });
  }

  async function zapnuto() { return !!(await U.hodnota('bio')); }
  async function vypni() { await U.nastavHodnotu('bio', null); }

  // vrátí hlavní heslo po přiložení prstu
  async function odemkni() {
    const z = await U.hodnota('bio');
    if (!z) throw new Error('NENI_ZAPNUTO');
    const sul = zb64(z.sul);
    const prf = await prfZiskej(zb64(z.credId), sul);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: zb64(z.iv) }, await klic(prf, sul), zb64(z.ct));
    return dec.decode(pt);
  }

  window.PS_Bio = { podporovano, zapni, zapnuto, vypni, odemkni };
})();
