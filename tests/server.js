// Testovací server: statická aplikace + falešné přihlášení Google + falešné Google Drive API
const http = require('http'), fs = require('fs'), path = require('path'), url = require('url');
const ROOT = require('path').resolve(__dirname, '..');
const PORT = +process.env.PORT || 8765;
const TYPY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
let pomalu = 0; // zdržení statických souborů v ms (pomalý NAS)
let tokeny = {};            // token -> účet
let ticheChyba = ''; // co Google vrátí na prompt=none (prázdné = token bez otázek)
let ucetVyber = 'a@test.cz'; // co „vybere“ uživatel při prompt=select_account
const disky = {};           // účet -> { soubory: {id: {...}} }
let citac = 1;
const disk = (u) => (disky[u] = disky[u] || { soubory: {} });
const log = [];

function telo(req) { return new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c))); }); }
function json(res, kod, o) { res.writeHead(kod, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(o)); }
function meta(f, pole) { return { id: f.id, name: f.name, version: String(f.version), modifiedTime: new Date(f.mod).toISOString(), trashed: false, size: f.data ? String(f.data.length) : undefined, mimeType: f.mimeType }; }

http.createServer(async (req, res) => {
  const u = url.parse(req.url, true);
  const p = u.pathname;
  // --- test ovládání
  if (p === '/test/ucet') { ucetVyber = u.query.u; return json(res, 200, { ok: 1 }); }
  if (p === '/test/tiche') { ticheChyba = u.query.chyba || ''; return json(res, 200, { ok: 1 }); }
  if (p === '/test/pomalu') { pomalu = +u.query.ms || 0; return json(res, 200, { ok: 1 }); }
  if (p === '/test/expire') { tokeny = {}; return json(res, 200, { ok: 1 }); }
  if (p === '/test/stav') { const o = {}; for (const [k, d] of Object.entries(disky)) o[k] = Object.values(d.soubory).filter((f) => !f.trashed).map((f) => ({ name: f.name, version: f.version, size: f.data ? f.data.length : 0, parents: f.parents })); return json(res, 200, { disky: o, log }); }
  if (p === '/test/soubor') { const d = disk(u.query.u); const f = Object.values(d.soubory).find((x) => x.name === 'PassSAFE.kdbx'); if (!f) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return res.end(f.data); }
  // --- přihlášení
  if (p === '/gauth') {
    const q = u.query;
    if (!q.client_id || q.response_type !== 'token' || q.scope !== SCOPE) { res.writeHead(400); return res.end('bad auth request ' + JSON.stringify(q)); }
    if (q.prompt === 'none' && ticheChyba) {
      log.push('auth none ' + ticheChyba);
      res.writeHead(302, { Location: q.redirect_uri + '#' + new URLSearchParams({ error: ticheChyba, state: q.state }).toString() });
      return res.end();
    }
    const ucet = q.prompt === 'select_account' ? ucetVyber : (q.login_hint || ucetVyber);
    const tok = 'tok-' + (citac++) + '-' + ucet;
    tokeny[tok] = ucet;
    log.push('auth ' + ucet + (q.prompt ? ' ' + q.prompt : '') + (q.login_hint ? ' hint=' + q.login_hint : ''));
    const h = new URLSearchParams({ access_token: tok, token_type: 'Bearer', expires_in: '3599', scope: SCOPE, state: q.state }).toString();
    res.writeHead(302, { Location: q.redirect_uri + '#' + h });
    return res.end();
  }
  // --- Drive API
  if (p.startsWith('/gapi/')) {
    const tok = (req.headers.authorization || '').replace('Bearer ', '');
    const ucet = tokeny[tok];
    if (!ucet) return json(res, 401, { error: { code: 401, message: 'Invalid Credentials' } });
    const d = disk(ucet);
    const m = p.match(/^\/gapi\/drive\/v3\/files\/([^/]+)$/);
    const um = p.match(/^\/gapi\/upload\/drive\/v3\/files\/([^/]+)$/);
    if (p === '/gapi/drive/v3/about') return json(res, 200, { user: { emailAddress: ucet, displayName: ucet } });
    if (p === '/gapi/drive/v3/files' && req.method === 'GET') {
      const q = u.query.q || '';
      let v = Object.values(d.soubory).filter((f) => !f.trashed);
      const jm = q.match(/name='([^']+)'/); if (jm) v = v.filter((f) => f.name === jm[1]);
      if (q.includes("mimeType='application/vnd.google-apps.folder'")) v = v.filter((f) => f.mimeType === 'application/vnd.google-apps.folder');
      const pm = q.match(/'([^']+)' in parents/); if (pm) v = v.filter((f) => (f.parents || []).includes(pm[1]));
      v.sort((a, b) => b.mod - a.mod);
      return json(res, 200, { files: v.map(meta) });
    }
    if (p === '/gapi/drive/v3/files' && req.method === 'POST') {
      const b = JSON.parse((await telo(req)).toString());
      const id = 'f' + (citac++);
      d.soubory[id] = { id, name: b.name, mimeType: b.mimeType, parents: b.parents || [], version: 1, mod: Date.now() };
      log.push('mkdir ' + ucet + ' ' + b.name);
      return json(res, 200, { id });
    }
    if (m && req.method === 'GET') {
      const f = d.soubory[m[1]];
      if (!f || f.trashed) return json(res, 404, { error: { code: 404, message: 'File not found' } });
      if (u.query.alt === 'media') { res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return res.end(f.data); }
      return json(res, 200, meta(f));
    }
    if (m && req.method === 'DELETE') {
      const f = d.soubory[m[1]]; if (!f) return json(res, 404, { error: { code: 404, message: 'File not found' } });
      delete d.soubory[m[1]]; log.push('delete ' + ucet + ' ' + f.name); res.writeHead(204, { 'Access-Control-Allow-Origin': '*' }); return res.end();
    }
    const rm = p.match(/^\/gapi\/drive\/v3\/files\/([^/]+)\/revisions(?:\/([^/]+))?$/);
    if (rm) {
      const f = d.soubory[rm[1]]; if (!f) return json(res, 404, { error: { code: 404, message: 'File not found' } });
      f.revize = f.revize || Array.from({ length: f.version }, (_, i) => String(i + 1));
      if (req.method === 'DELETE') { f.revize = f.revize.filter((x) => x !== rm[2]); log.push('delete-revize ' + ucet + ' ' + rm[2]); res.writeHead(204); return res.end(); }
      return json(res, 200, { revisions: f.revize.map((id) => ({ id })) });
    }
    if (m && req.method === 'PATCH') {
      const f = d.soubory[m[1]]; if (!f) return json(res, 404, { error: { code: 404, message: 'File not found' } });
      const b = JSON.parse((await telo(req)).toString() || '{}'); if (b.trashed) { f.trashed = true; log.push('trash ' + ucet + ' ' + f.name); }
      return json(res, 200, meta(f));
    }
    if (um && req.method === 'PATCH') {
      const f = d.soubory[um[1]];
      if (!f) return json(res, 404, { error: { code: 404, message: 'File not found' } });
      f.data = await telo(req); f.version++; f.mod = Date.now();
      log.push('upload ' + ucet + ' v' + f.version + ' ' + f.data.length + 'B');
      return json(res, 200, meta(f));
    }
    if (p === '/gapi/upload/drive/v3/files' && req.method === 'POST' && u.query.uploadType === 'multipart') {
      const ct = req.headers['content-type']; const hr = ct.match(/boundary=(.+)$/)[1];
      const b = await telo(req);
      const sep = Buffer.from('--' + hr);
      const casti = []; let i = b.indexOf(sep);
      while (i >= 0) { const j = b.indexOf(sep, i + sep.length); if (j < 0) break; casti.push(b.slice(i + sep.length, j)); i = j; }
      const rozloz = (c) => { const k = c.indexOf('\r\n\r\n'); return { hl: c.slice(0, k).toString(), data: c.slice(k + 4, c.length - 2) }; };
      const [mj, data] = casti.map(rozloz);
      const md = JSON.parse(mj.data.toString());
      const id = 'f' + (citac++);
      d.soubory[id] = { id, name: md.name, mimeType: md.mimeType, parents: md.parents || [], version: 1, mod: Date.now(), data: data.data };
      log.push('create ' + ucet + ' ' + md.name + ' ' + data.data.length + 'B');
      return json(res, 200, meta(d.soubory[id]));
    }
    return json(res, 400, { error: { code: 400, message: 'neznámé ' + req.method + ' ' + p } });
  }
  // --- statické soubory
  if (pomalu) await new Promise((r) => setTimeout(r, pomalu));
  if (p === '/js/config.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' });
    return res.end(`window.PS_CONFIG = { googleClientId: '', googleAuthUrl: 'http://localhost:${PORT}/gauth', googleApi: 'http://localhost:${PORT}/gapi' };`);
  }
  let f = path.join(ROOT, decodeURIComponent(p === '/' ? '/index.html' : p));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': TYPY[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('server ' + PORT));
