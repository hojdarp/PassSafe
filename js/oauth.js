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
  // záložní cesta (např. Android, kde se přihlášení otevře v jiném okně)
  try { localStorage.setItem('passsafe-oauth', JSON.stringify(data)); setTimeout(() => localStorage.removeItem('passsafe-oauth'), 15000); } catch (e) { /* nic */ }
  document.getElementById('zprava').textContent = data.error
    ? 'Přihlášení se nepovedlo (' + data.error + '). Okno můžeš zavřít.'
    : 'Hotovo. Pokud se okno samo nezavře, vrať se do aplikace PassSAFE.';
  setTimeout(() => window.close(), 400);
})();
