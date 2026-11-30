// A stand-in for Supabase, for testing only: no real account, no real data.
// Serves a copy of index.html pointed at a fake Supabase (auth, the user_data table with its row-level security, the app-images bucket),
// with an optional fake "today" (sessionStorage.fakeNow). Run on its own: node tests/mock-server.js [webPort] [apiPort]
const http = require('http'), fs = require('fs'), crypto = require('crypto'), path = require('path');
const ANON = 'test-anon-key';
const FAKE = `<script>(function(){var f=sessionStorage.getItem('fakeNow');if(!f)return;var R=Date,off=new R(f).getTime()-R.now();
function D(){var a=[].slice.call(arguments);return a.length?new (Function.prototype.bind.apply(R,[null].concat(a)))():new R(R.now()+off)}
D.prototype=R.prototype;D.now=function(){return R.now()+off};D.UTC=R.UTC;D.parse=R.parse;window.Date=D})()</script>`;
function start(opts = {}) {
const SRC = opts.src || path.join(__dirname, '..', 'index.html'), WEB = opts.web || 5500, API = opts.api || 5555;
const page = () => fs.readFileSync(SRC, 'utf8')
  .replace(/const SUPABASE_URL='[^']*';/, "const SUPABASE_URL='http://localhost:" + API + "';")
  .replace(/const SUPABASE_ANON_KEY='[^']*';/, "const SUPABASE_ANON_KEY='" + ANON + "';")
  .replace('<head>', '<head>' + FAKE);

const users = {}, tokens = {}, rows = {}, files = {}, log = [];
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const userObj = u => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {}, identities: [], created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' });
function session(u) {
  const exp = Math.floor(Date.now() / 1000) + 10 * 365 * 86400; // far future so a fake client clock never sees it expired
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp, iat: exp - 3600, session_id: crypto.randomUUID() }) + '.sig' + crypto.randomBytes(6).toString('hex');
  const rt = crypto.randomBytes(12).toString('hex'); tokens[at] = u.id; tokens['r:' + rt] = u.id;
  return { access_token: at, token_type: 'bearer', expires_in: 315360000, expires_at: exp, refresh_token: rt, user: userObj(u) };
}
const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'Access-Control-Expose-Headers': '*' };
function send(res, code, body, extra) { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json' }, H, extra || {})); res.end(body === undefined ? '' : JSON.stringify(body)); }
const bearerUser = req => tokens[(req.headers.authorization || '').replace(/^Bearer /, '')] || null;
// PostgREST-style filters: user_id=eq.X, period=eq.Y | period=in.(a,b)
function match(r, q) {
  for (const [k, v] of q) {
    if (k === 'select' || k === 'on_conflict' || k === 'columns') continue;
    const val = String(r[k]);
    if (v.startsWith('eq.') && val !== v.slice(3)) return false;
    if (v.startsWith('in.')) { const set = v.slice(4, -1).split(',').map(s => s.replace(/^"|"$/g, '')); if (!set.includes(val)) return false; }
  }
  return true;
}

const web = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/' || u.pathname === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(page()); }
  // other pages that sit next to index.html (e.g. manifesto.html) and the icons
  if (/^\/[\w-]+\.(html|svg|png)$/.test(u.pathname)) { const f = path.join(path.dirname(SRC), u.pathname.slice(1)); if (fs.existsSync(f)) { const ext = u.pathname.split('.').pop(); res.writeHead(200, { 'Content-Type': ext === 'html' ? 'text/html; charset=utf-8' : ext === 'svg' ? 'image/svg+xml' : 'image/png', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(f)); } }
  if (u.pathname === '/__hang') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); res.write(' '); return; }
  if (u.pathname === '/version.json') { const f = require('path').join(require('path').dirname(SRC), 'version.json'); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(f)); }
  if (u.pathname === '/__seed' && req.method === 'POST') { // create a user with an old single 'all' row
    let b = ''; req.on('data', c => b += c); req.on('end', () => { const j = JSON.parse(b); const usr = users[j.email] = { id: crypto.randomUUID(), email: j.email, password: j.password };
      rows[usr.id + '|all'] = { user_id: usr.id, period: 'all', data: j.data, updated_at: j.updated_at || '2026-12-01T00:00:00Z' };
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ id: usr.id })); }); return;
  }
  if (u.pathname === '/__rows') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(Object.values(rows).map(r => ({ period: r.period, user: r.user_id, updated_at: r.updated_at, bytes: JSON.stringify(r.data).length, data: u.searchParams.get('data') ? r.data : undefined })))); }
  if (u.pathname === '/__log') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(log)); }
  if (u.pathname === '/__files') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(Object.fromEntries(Object.entries(files).map(([k, f]) => [k, { type: f.type, size: f.size }])))); }
  res.writeHead(404); res.end();
});

const api = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204);
  const chunks = []; req.on('data', c => chunks.push(c));
  req.on('end', async () => {
    const raw = Buffer.concat(chunks), body = raw.toString('utf8'), u = new URL(req.url, 'http://x'), p = u.pathname;
    let j = {}; try { j = body ? JSON.parse(body) : {}; } catch (e) {}
    const uid = bearerUser(req);
    const entry = { t: Date.now(), m: req.method, p: decodeURIComponent(p + u.search), auth: uid ? 'user' : 'anon', bytes: body.length };
    if (p === '/rest/v1/user_data' && req.method === 'POST') entry.periods = (Array.isArray(j) ? j : [j]).map(r => r.period);
    log.push(entry);
    if (req.headers.apikey !== ANON) return send(res, 401, { message: 'No API key found in request' });
    // ---- auth ----
    if (p === '/auth/v1/signup') { if (users[j.email]) return send(res, 422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' }); const usr = users[j.email] = { id: crypto.randomUUID(), email: j.email, password: j.password }; return send(res, 200, session(usr)); }
    if (p === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') { const usr = users[j.email]; if (!usr || usr.password !== j.password) return send(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); return send(res, 200, session(usr)); }
    if (p === '/auth/v1/token' && u.searchParams.get('grant_type') === 'refresh_token') { const id = tokens['r:' + j.refresh_token], usr = Object.values(users).find(x => x.id === id); return usr ? send(res, 200, session(usr)) : send(res, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); }
    if (p === '/auth/v1/user') { const usr = Object.values(users).find(x => x.id === uid); return usr ? send(res, 200, userObj(usr)) : send(res, 401, { code: 401, msg: 'invalid JWT' }); }
    if (p === '/auth/v1/logout') { delete tokens[(req.headers.authorization || '').replace(/^Bearer /, '')]; return send(res, 204); }
    if (p === '/auth/v1/otp') return send(res, 200, {});
    // ---- user_data: primary key (user_id, period), RLS auth.uid() = user_id ----
    if (p === '/rest/v1/user_data') {
      const q = [...u.searchParams], mine = () => Object.values(rows).filter(r => r.user_id === uid && match(r, q));
      if (req.method === 'GET') {
        const cols = (u.searchParams.get('select') || '*').split(',');
        const list = mine().map(r => cols[0] === '*' ? r : Object.fromEntries(cols.map(c => [c, r[c]])));
        if ((req.headers.accept || '').includes('vnd.pgrst.object')) return list.length === 1 ? send(res, 200, list[0]) : send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
        return send(res, 200, list);
      }
      if (req.method === 'POST') {
        if (u.searchParams.get('on_conflict') !== 'user_id,period') return send(res, 400, { code: '42P10', message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' });
        const items = Array.isArray(j) ? j : [j];
        for (const it of items) if (!uid || it.user_id !== uid || !it.period) return send(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "user_data"' });
        for (const it of items) rows[it.user_id + '|' + it.period] = { user_id: it.user_id, period: it.period, data: it.data, updated_at: it.updated_at || new Date().toISOString() };
        return send(res, 201);
      }
      if (req.method === 'PATCH') {
        const hit = mine();
        for (const r of hit) { const np = j.period || r.period; if (np !== r.period && rows[r.user_id + '|' + np]) return send(res, 409, { code: '23505', message: 'duplicate key value violates unique constraint "user_data_pkey"' }); }
        for (const r of hit) { delete rows[r.user_id + '|' + r.period]; Object.assign(r, j); rows[r.user_id + '|' + r.period] = r; }
        return send(res, 204);
      }
      if (req.method === 'DELETE') { for (const r of mine()) delete rows[r.user_id + '|' + r.period]; return send(res, 204); }
    }
    // ---- storage: private bucket app-images, first folder must equal auth.uid() ----
    const SP = '/storage/v1/object/';
    if (p.startsWith(SP)) {
      const rest = decodeURIComponent(p.slice(SP.length)), own = path => uid && path.split('/')[0] === uid;
      if (rest.startsWith('list/app-images') && req.method === 'POST') {
        if (!uid || j.prefix !== uid) return send(res, 200, []);
        const list = Object.entries(files).filter(([k]) => k.startsWith(uid + '/')).map(([k, f]) => ({ name: k.slice(uid.length + 1), id: k, created_at: f.created, metadata: { size: f.size, mimetype: f.type } }));
        return send(res, 200, list.slice(j.offset || 0, (j.offset || 0) + (j.limit || 100)));
      }
      if (rest === 'app-images' && req.method === 'DELETE') { const del = (j.prefixes || []).filter(own); del.forEach(k => delete files[k]); return send(res, 200, del.map(k => ({ name: k }))); }
      const path = rest.replace(/^authenticated\//, '').replace(/^app-images\//, '');
      if (req.method === 'POST') {
        if (!own(path)) return send(res, 400, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
        if (files[path] && req.headers['x-upsert'] !== 'true') return send(res, 400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
        let buf = raw, type = req.headers['content-type'];
        if ((type || '').startsWith('multipart/form-data')) { const fd = await new Request('http://x', { method: 'POST', headers: { 'content-type': type }, body: raw }).formData(); const f = [...fd.values()].find(v => typeof v !== 'string'); buf = Buffer.from(await f.arrayBuffer()); type = f.type; }
        files[path] = { buf, type, size: buf.length, created: new Date().toISOString() }; return send(res, 200, { Key: 'app-images/' + path, Id: path });
      }
      if (req.method === 'GET') { if (!own(path) || !files[path]) return send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' }); res.writeHead(200, Object.assign({ 'Content-Type': files[path].type }, H)); return res.end(files[path].buf); }
    }
    send(res, 404, { message: 'not mocked: ' + req.method + ' ' + p });
  });
});

return new Promise(res => { let n = 0; const up = () => { if (++n === 2) res({ web: WEB, api: API, close: () => Promise.all([web, api].map(s => new Promise(r => { s.closeAllConnections && s.closeAllConnections(); s.close(r) }))) }) };
  web.listen(WEB, up); api.listen(API, up); });
}
module.exports = { start };
if (require.main === module) start({ web: +process.argv[2] || 5500, api: +process.argv[3] || 5555 }).then(s => console.log('app http://localhost:' + s.web + ' · fake Supabase http://localhost:' + s.api));
