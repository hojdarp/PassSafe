// Zkopíruje soubory aplikace do www/ pro mobilní aplikaci (Capacitor). Web na NAS ji nepotřebuje.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), CIL = path.join(ROOT, 'www');
const POLOZKY = ['index.html', 'CHANGELOG.md', 'oauth.html', 'soukromi.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'lib', 'img', 'icons'];
fs.rmSync(CIL, { recursive: true, force: true });
for (const p of POLOZKY) fs.cpSync(path.join(ROOT, p), path.join(CIL, p), { recursive: true });
console.log('www/ připraveno');
