/* PassSAFE – návrat z přihlášení Google: předá token oknu aplikace a zavře se. */
(function () {
  'use strict';
  const p = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
  history.replaceState(null, '', location.pathname);
  const data = {
    typ: 'passsafe-oauth', state: p.get('state'), access_token: p.get('access_token'),
    expires_in: p.get('expires_in'), scope: p.get('scope'), error: p.get('error'), cas: Date.now()
  };
  try { if ('BroadcastChannel' in window) { const k = new BroadcastChannel('passsafe-oauth'); k.postMessage(data); k.close(); } } catch (e) { /* nic */ }
  try { if (window.opener) window.opener.postMessage(data, location.origin); } catch (e) { /* nic */ }
  // záložní cesta (např. Android, kde se přihlášení otevře v jiném okně): data nese událost „storage“,
  // v úložišti token nezůstane
  try { localStorage.setItem('passsafe-oauth', JSON.stringify(data)); localStorage.removeItem('passsafe-oauth'); } catch (e) { /* nic */ }
  // tiché ověření (state začíná „t“): Google chce něco potvrdit, aplikace v tomto okně otevře přihlášení
  if (data.error && /^t/.test(data.state || '') && ['interaction_required', 'login_required', 'consent_required', 'account_selection_required'].includes(data.error)) {
    document.getElementById('zprava').textContent = 'Pokračuji k přihlášení Google…';
    return;
  }
  document.getElementById('zprava').textContent = data.error
    ? 'Přihlášení se nepovedlo (' + data.error + '). Okno můžeš zavřít.'
    : 'Hotovo. Pokud se okno samo nezavře, vrať se do aplikace PassSAFE.';
  setTimeout(() => window.close(), 400);
})();
