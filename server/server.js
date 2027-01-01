#!/usr/bin/env node
/* Vextra server – accounts, project sync/collaboration, public hosting, leaderboards and cloud saves.
   Zero dependencies (Node 18+).  Usage:  node server/server.js [--port 8787] [--data ./server/data] [--public-url https://example.com]
   Environment: PORT, DATA_DIR, PUBLIC_URL, MAX_BODY_MB, ALLOW_REGISTER=0 to close sign-ups, MIN_PASSWORD (6–64, default 8), ADMIN_USERS (comma-separated usernames that may point an app at a different server). */
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { URL } = require('url');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : d; };
const PORT = +(arg('port', process.env.PORT || 8787));
/* Where accounts and published things are kept. Never inside the program's own folder: a new download (a new version unzipped somewhere else) would
 * start with an empty folder and every account would be gone. Without --data / DATA_DIR the data lives in the per-user folder that the desktop app uses
 * too (so the app and `npm run server` share one set of accounts). A hosted server sets DATA_DIR (Dockerfile, systemd, compose do). */
function defaultData() {
  const home = os.homedir(), id = 'studio.vextra.app';
  if (!home) return path.join(__dirname, 'data');
  const base = process.platform === 'win32' ? (process.env.APPDATA || path.join(home, 'AppData', 'Roaming')) : process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support') : (process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'));
  return path.join(base, id, 'server-data');
}
const DATA = path.resolve(arg('data', process.env.DATA_DIR || defaultData()));
/* one-time move: data kept next to the program by older versions (server/data) is copied into the stable folder when that folder has no accounts yet */
(function migrate() {
  try {
    if (arg('data', process.env.DATA_DIR)) return;
    const old = path.join(__dirname, 'data');
    if (path.resolve(old) === DATA || !fs.existsSync(path.join(old, 'users.json')) || fs.existsSync(path.join(DATA, 'users.json'))) return;
    fs.mkdirSync(DATA, { recursive: true }); fs.cpSync(old, DATA, { recursive: true });
    console.log('Moved your accounts and published items from ' + old + ' to ' + DATA + ' (the old copy is left in place).');
  } catch (e) { console.log('Could not move the old data folder: ' + e.message); }
})();
const PUBLIC_URL = (arg('public-url', process.env.PUBLIC_URL || '')).replace(/\/$/, '');
const MAX_BODY = (+process.env.MAX_BODY_MB || 40) * 1024 * 1024;
const ALLOW_REGISTER = process.env.ALLOW_REGISTER !== '0';
const MIN_PASSWORD = Math.min(64, Math.max(6, parseInt(process.env.MIN_PASSWORD, 10) || 8)); /* shown to the sign-up form through /api/health */
const MAX_PROJECT_BYTES = 120 * 1024 * 1024;

fs.mkdirSync(DATA, { recursive: true });
const HOST_ = require('./host')({ DATA, PORT, handler: (req, res) => handle(req, res) });
const F = (n) => path.join(DATA, n);

/* ------------------------------------------------------------------ tiny JSON store */
const store = {};
function load(name, def) { try { return JSON.parse(fs.readFileSync(F(name + '.json'), 'utf8')); } catch { return def; } }
function save(name) { const tmp = F(name + '.json.tmp'); fs.writeFileSync(tmp, JSON.stringify(store[name])); fs.renameSync(tmp, F(name + '.json')); }
store.users = load('users', {});          // username -> {id, username, display, salt, hash, created}
store.sessions = load('sessions', {});    // sha256(token) -> {user, created, ua}
store.projects = load('projects', {});    // id -> {id, name, owner, members:{user:role}, invite, rev, created, files:{path:{rev, by, at, size, deleted}}}
store.published = load('published', {});  // user/slug -> {user, slug, kind, title, updated, files:int}
store.boards = load('boards', {});        // gameId -> board -> [{name, score, user, at}]
store.anticheat = load('anticheat', { events: [], bans: {} }); // events: [{game, player, check, detail, strikes, action, at, ip}], bans: 'game|player' -> {until, at}
store.bundles = load('bundles', {});      // user/slug -> {user, slug, name, version, description, tags, dim, updated, downloads, icon:'png'|…, vxscript|graph}
store.social = load('social', { likes: {}, follows: {}, plays: {} }); // likes: 'user/slug' -> {username: 1|-1}; follows: follower -> [creators]; plays: 'user/slug' -> n
store.saves = load('saves', {});          // user/gameId/slot -> {data, at}
const flushers = {}; const dirty = (n) => { clearTimeout(flushers[n]); flushers[n] = setTimeout(() => save(n), 150); };
process.on('SIGINT', () => { for (const n of Object.keys(store)) save(n); process.exit(0); });
process.on('SIGTERM', () => { for (const n of Object.keys(store)) save(n); process.exit(0); });

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const rid = (n = 9) => crypto.randomBytes(n).toString('hex');
const safeName = (s) => /^[a-z0-9][a-z0-9_-]{1,30}$/.test(s);
/* One person, one account. Names that only differ in capitals, in - or _ , or in look-alike characters (0/o, 1/l/i) count as the same name, so "Anna", "anna", "an-na" and "4nna"-style copies cannot be registered next to an existing account. */
const canon = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s_.-]+/g, '').replace(/0/g, 'o').replace(/[1il|]/g, 'l');
const nameTaken = (name, except) => { const c = canon(name); return Object.values(store.users).some((u) => u.username !== except && (canon(u.username) === c || canon(u.display) === c)); };
const cleanDisplay = (s, fallback) => { const t = String(s == null ? '' : s).normalize('NFKC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); return t || fallback; };
const safeSlug = (s) => /^[a-z0-9][a-z0-9._-]{0,48}$/.test(s);
function safePath(p) { p = String(p || '').replace(/\\/g, '/').replace(/^\/+/, ''); if (!p || p.length > 300 || p.split('/').some((s) => s === '..' || s === '' || s === '.')) return null; if (/[\0:*?"<>|]/.test(p)) return null; return p; }
const projDir = (id) => path.join(DATA, 'projects', id);
const pubDir = (u, s) => path.join(DATA, 'published', u, s);

/* ------------------------------------------------------------------ http helpers */
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'Access-Control-Max-Age': '600', 'Access-Control-Allow-Private-Network': 'true' };
function send(res, code, body, headers = {}) { const isObj = body !== null && typeof body === 'object' && !Buffer.isBuffer(body); const data = isObj ? JSON.stringify(body) : body ?? ''; res.writeHead(code, { ...CORS, 'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...headers }); res.end(data); }
const fail = (res, code, msg) => send(res, code, { error: msg });
function readBody(req) { return new Promise((resolve, reject) => { let size = 0; const chunks = []; req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Request too large'), { status: 413 })); req.destroy(); } else chunks.push(c); }); req.on('end', () => resolve(Buffer.concat(chunks))); req.on('error', reject); }); }
async function readJson(req) { const b = await readBody(req); if (!b.length) return {}; try { return JSON.parse(b.toString('utf8')); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); } }
const MIME = { html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', wasm: 'application/wasm', mp4: 'video/mp4', webm: 'video/webm' };

/* ------------------------------------------------------------------ rate limiting */
const hits = new Map();
function limited(ip, key, max, windowMs) { const k = ip + '|' + key, now = Date.now(); const a = (hits.get(k) || []).filter((t) => now - t < windowMs); a.push(now); hits.set(k, a); return a.length > max; }
setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (!a.some((t) => now - t < 3600e3)) hits.delete(k); }, 600e3).unref();

/* ------------------------------------------------------------------ auth */
function hashPw(pw, salt) { return crypto.scryptSync(pw, salt, 64).toString('hex'); }
function newSession(user, ua) { const token = rid(32); store.sessions[sha(token)] = { user, created: Date.now(), ua: String(ua || '').slice(0, 120) }; dirty('sessions'); return token; }
function authUser(req) { const h = req.headers.authorization || ''; const m = /^Bearer\s+(\S+)/.exec(h); if (!m) return null; const s = store.sessions[sha(m[1])]; if (!s) return null; const u = store.users[s.user]; return u ? u : null; }
const ADMINS = new Set(String(process.env.ADMIN_USERS || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean));   /* who may change which server an app uses */
const pub = (u) => ({ admin: ADMINS.has(u.username), id: u.id, username: u.username, displayName: u.display || u.username, created: u.created, mfa: !!(u.mfa && u.mfa.enabled), keys: (u.keys || []).length, avatar: u.avatar ? String(u.avatarAt || 1) : '' });
const MFA = require('./mfa');
const syncTickets = new Map(); // one-time "open the website as me" tickets: id -> { user, exp }
const AVATAR_RE = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+\/=]+)$/;
const tickets = new Map(); // two-step sign-in tickets: id -> { user, exp, tries, challenge }
const regChallenges = new Map(); // security-key registration challenges: user -> { challenge, exp }
setInterval(() => { const now = Date.now(); for (const [k, t] of tickets) if (t.exp < now) tickets.delete(k); for (const [k, t] of regChallenges) if (t.exp < now) regChallenges.delete(k); }, 60e3).unref();
const needsStep2 = (u) => !!((u.mfa && u.mfa.enabled) || (u.keys && u.keys.length));
const pwOk = (u, pw) => crypto.timingSafeEqual(Buffer.from(hashPw(String(pw || ''), u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
/* --- games hosted on the user's own GitHub (Pages): the page must prove it belongs to this account --- */
function ghPageUrl(v) {
  let u; try { u = new URL(String(v || '')); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !/^[a-z0-9][a-z0-9-]{0,38}\.github\.io$/i.test(u.hostname) || u.search || u.hash) return null;
  if (!/^\/[A-Za-z0-9_.\-\/]{0,200}$/.test(u.pathname) || u.pathname.includes('..') || u.pathname.includes('//')) return null;
  if (!u.pathname.endsWith('/')) u.pathname += '/'; return u;
}
/** reads <page>/vextra.json (https only, no redirects, 64 KB, 8 s) – it must name this Vextra account */
function ghProof(u, username) {
  return new Promise((resolve) => {
    const req = https.get({ hostname: u.hostname, path: u.pathname + 'vextra.json', headers: { 'User-Agent': 'vextra-server', Accept: 'application/json' }, timeout: 8000 }, (r) => {
      if (r.statusCode !== 200) { r.resume(); return resolve(false); }
      let n = 0; const parts = []; r.on('data', (c) => { n += c.length; if (n > 65536) { r.destroy(); resolve(false); } else parts.push(c); });
      r.on('end', () => { try { const j = JSON.parse(Buffer.concat(parts).toString('utf8')); resolve(String(j.vextraUser || '').toLowerCase() === username); } catch { resolve(false); } });
      r.on('error', () => resolve(false));
    });
    req.on('timeout', () => { req.destroy(); resolve(false); }); req.on('error', () => resolve(false));
  });
}
function need(req, res) { const u = authUser(req); if (!u) { fail(res, 401, 'Please sign in'); return null; } return u; }
function role(p, user) { return p.owner === user ? 'owner' : p.members[user] || null; }

/* ------------------------------------------------------------------ project file storage */
function writeProjFile(pid, rel, buf) { const full = path.join(projDir(pid), rel); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, buf); }
function readProjFile(pid, rel) { try { return fs.readFileSync(path.join(projDir(pid), rel)); } catch { return null; } }
const decode = (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : v && typeof v.b64 === 'string' ? Buffer.from(v.b64, 'base64') : null);
const encode = (buf) => { if (!buf.includes(0)) { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { /* binary */ } } return { b64: buf.toString('base64') }; };
function projSize(p) { return Object.values(p.files).reduce((a, f) => a + (f.deleted ? 0 : f.size || 0), 0); }
function projectView(p, user) { return { id: p.id, name: p.name, owner: p.owner, role: role(p, user), members: Object.entries(p.members).map(([u, r]) => ({ username: u, role: r })).concat([{ username: p.owner, role: 'owner' }]), invite: role(p, user) === 'owner' ? p.invite : undefined, rev: p.rev, created: p.created, files: Object.keys(p.files).filter((k) => !p.files[k].deleted).length }; }
const presence = {}; // pid -> user -> {file, at}

/* ------------------------------------------------------------------ routes */
async function api(req, res, url, ip) {
  const m = req.method, p = url.pathname, seg = p.split('/').filter(Boolean); // ['api', ...]
  if (p === '/api/health') return send(res, 200, { ok: true, name: 'vextra-server', version: '4.10.1', time: Date.now(), register: ALLOW_REGISTER, minPassword: MIN_PASSWORD, invite: HOST_.requireInvite(req) });

  /* --- hosting (this computer only) --- */
  if (p.startsWith('/api/host')) {
    if (!HOST_.isAdmin(req)) return fail(res, 403, 'Hosting can only be changed from the Vextra app on the computer that runs this server');
    if (p === '/api/host' && m === 'GET') return send(res, 200, { ...HOST_.status(), version: '4.10.1' });
    if (m !== 'POST') return fail(res, 405, 'Use POST');
    const b = await readJson(req);
    try {
      if (p === '/api/host/config') return send(res, 200, HOST_.config(b));
      if (p === '/api/host/start') { await HOST_.start(b.mode); return send(res, 200, HOST_.status()); }
      if (p === '/api/host/stop') return send(res, 200, HOST_.stop());
      if (p === '/api/host/cert') { HOST_.makeCert(); return send(res, 200, HOST_.status()); }
      if (p === '/api/host/ip') return send(res, 200, { ip: await HOST_.detectPublicIp() });
      if (p === '/api/host/cert/delete') return send(res, 200, HOST_.removeCert());
      if (p === '/api/host/cloudflared') { await HOST_.downloadCloudflared(); return send(res, 200, HOST_.status()); }
    } catch (e) { return fail(res, e.code === 'NO_CLOUDFLARED' ? 409 : 400, e.message); }
    return fail(res, 404, 'Unknown hosting action');
  }

  /* --- accounts --- */
  if (p === '/api/register' && m === 'POST') {
    if (!ALLOW_REGISTER) return fail(res, 403, 'Registration is closed on this server'); if (limited(ip, 'reg', +process.env.REGISTER_PER_HOUR || 8, 3600e3)) return fail(res, 429, 'Too many sign-ups from your network, try later');
    const b = await readJson(req); const un = String(b.username || '').toLowerCase().trim(); const pw = String(b.password || '');
    if (HOST_.requireInvite(req) && !HOST_.checkInvite(b.invite)) return fail(res, 403, 'This server is shared publicly: ask the host for the invite code');
    if (!safeName(un)) return fail(res, 400, 'Username: 2–31 characters, letters, numbers, - and _ (start with a letter or number)'); if (pw.length < MIN_PASSWORD || pw.length > 200) return fail(res, 400, 'Password must be ' + MIN_PASSWORD + '–200 characters');
    if (store.users[un] || nameTaken(un)) return fail(res, 409, 'That username is taken (names that only differ in capitals, - / _ or look-alike characters count as the same)');
    const dn = cleanDisplay(b.displayName, un); if (nameTaken(dn)) return fail(res, 409, 'That display name is already used by another member');
    const salt = rid(16); store.users[un] = { id: rid(6), username: un, display: dn, salt, hash: hashPw(pw, salt), created: Date.now() }; dirty('users');
    return send(res, 201, { token: newSession(un, req.headers['user-agent']), user: pub(store.users[un]) });
  }
  if (p === '/api/login' && m === 'POST') {
    if (limited(ip, 'login', 20, 600e3)) return fail(res, 429, 'Too many attempts, wait a few minutes');
    const b = await readJson(req); const u = store.users[String(b.username || '').toLowerCase().trim()]; const pw = String(b.password || '');
    const ok = u && crypto.timingSafeEqual(Buffer.from(hashPw(pw, u.salt), 'hex'), Buffer.from(u.hash, 'hex')); if (!ok) return fail(res, 401, 'Wrong username or password');
    if (needsStep2(u)) { const id = rid(24), challenge = crypto.randomBytes(32).toString('base64url'); tickets.set(id, { user: u.username, exp: Date.now() + 5 * 60e3, tries: 0, challenge }); return send(res, 200, { mfa: true, ticket: id, methods: [...(u.mfa && u.mfa.enabled ? ['totp', 'recovery'] : []), ...((u.keys || []).length ? ['key'] : [])], keys: (u.keys || []).map((k) => ({ id: k.id, rpId: k.rpId })), challenge }); }
    return send(res, 200, { token: newSession(u.username, req.headers['user-agent']), user: pub(u) });
  }
  if (p === '/api/login/mfa' && m === 'POST') {
    if (limited(ip, 'mfa', 30, 600e3)) return fail(res, 429, 'Too many attempts, wait a few minutes'); const b = await readJson(req); const t = tickets.get(String(b.ticket || '')); if (!t || t.exp < Date.now()) return fail(res, 401, 'This sign-in expired – start again');
    if (++t.tries > 6) { tickets.delete(b.ticket); return fail(res, 429, 'Too many wrong codes – sign in again'); } const u = store.users[t.user]; if (!u) return fail(res, 401, 'Sign in again'); let ok = false;
    if (b.code && u.mfa && u.mfa.enabled) { const st = MFA.checkTotp(u.mfa.secret, b.code, u.mfa.last ?? -1); if (st >= 0) { u.mfa.last = st; ok = true; dirty('users'); } }
    else if (b.recovery && u.mfa && u.mfa.enabled) { const h = MFA.sha(String(b.recovery).trim().toLowerCase()); const i = (u.mfa.recovery || []).indexOf(h); if (i >= 0) { u.mfa.recovery.splice(i, 1); ok = true; dirty('users'); } }
    else if (b.assertion) { const a = b.assertion, k = (u.keys || []).find((x) => x.id === a.id); try { if (!k) throw new Error('Unknown key'); k.counter = MFA.verifyAssertion(a, k, { challenge: t.challenge, origin: k.origin, rpId: k.rpId }); dirty('users'); ok = true; } catch (e) { return fail(res, 401, 'Security key rejected: ' + e.message); } }
    if (!ok) return fail(res, 401, 'That code is not valid'); tickets.delete(b.ticket); return send(res, 200, { token: newSession(u.username, req.headers['user-agent']), user: pub(u) });
  }
  if (p.startsWith('/api/me/mfa') || p.startsWith('/api/me/keys') || p === '/api/me/security') {
    const u = need(req, res); if (!u) return; const b = m === 'GET' ? {} : await readJson(req); u.mfa = u.mfa || { enabled: false, recovery: [] }; u.keys = u.keys || [];
    if (p === '/api/me/security' && m === 'GET') return send(res, 200, { mfa: !!u.mfa.enabled, recoveryLeft: (u.mfa.recovery || []).length, keys: u.keys.map((k) => ({ id: k.id, name: k.name, created: k.created })) });
    if (limited(ip, 'sec', 30, 600e3)) return fail(res, 429, 'Too many attempts, wait a few minutes'); if (!pwOk(u, b.password)) return fail(res, 403, 'Password is incorrect');
    if (p === '/api/me/mfa/setup' && m === 'POST') { if (u.mfa.enabled) return fail(res, 409, 'Two-step sign-in is already on'); u.mfa.pending = MFA.newSecret(); dirty('users'); return send(res, 200, { secret: u.mfa.pending, uri: MFA.otpUri(u.username, u.mfa.pending) }); }
    if (p === '/api/me/mfa/enable' && m === 'POST') { if (!u.mfa.pending) return fail(res, 400, 'Start setup first'); const st = MFA.checkTotp(u.mfa.pending, b.code); if (st < 0) return fail(res, 400, 'That code is not right – check the clock on your phone'); const rec = MFA.newRecovery(); u.mfa = { enabled: true, secret: u.mfa.pending, last: st, recovery: rec.map((r) => MFA.sha(r)) }; dirty('users'); return send(res, 200, { ok: true, recovery: rec }); }
    if (p === '/api/me/mfa/disable' && m === 'POST') { u.mfa = { enabled: false, recovery: [] }; dirty('users'); return send(res, 200, { ok: true }); }
    if (p === '/api/me/mfa/recovery' && m === 'POST') { if (!u.mfa.enabled) return fail(res, 400, 'Two-step sign-in is off'); const rec = MFA.newRecovery(); u.mfa.recovery = rec.map((r) => MFA.sha(r)); dirty('users'); return send(res, 200, { recovery: rec }); }
    if (p === '/api/me/keys/options' && m === 'POST') { const challenge = crypto.randomBytes(32).toString('base64url'); regChallenges.set(u.username, { challenge, exp: Date.now() + 5 * 60e3 }); return send(res, 200, { challenge, user: { id: Buffer.from(u.id).toString('base64url'), name: u.username, displayName: u.display || u.username }, exclude: u.keys.map((k) => k.id) }); }
    if (p === '/api/me/keys/register' && m === 'POST') { const c = regChallenges.get(u.username); if (!c || c.exp < Date.now()) return fail(res, 400, 'Start again'); regChallenges.delete(u.username); if (u.keys.length >= 8) return fail(res, 400, 'At most 8 security keys per account'); const origin = String(b.origin || ''), rpId = String(b.rpId || ''); if (!origin || !rpId) return fail(res, 400, 'Missing origin');
      try { const k = MFA.verifyRegistration(b, { challenge: c.challenge, origin, rpId }); if (u.keys.some((x) => x.id === k.id)) return fail(res, 409, 'That key is already added'); u.keys.push({ id: k.id, pub: k.pub, counter: k.counter, rpId, origin, name: String(b.name || 'Security key').slice(0, 40), created: Date.now() }); dirty('users'); return send(res, 200, { ok: true }); } catch (e) { return fail(res, 400, 'Could not add the key: ' + e.message); } }
    if (p === '/api/me/keys/remove' && m === 'POST') { u.keys = u.keys.filter((k) => k.id !== b.id); dirty('users'); return send(res, 200, { ok: true }); }
  }
  /* --- profile picture: stored in the account, shown in the app, on the website and in Explore --- */
  if (p === '/api/me/avatar' && (m === 'PUT' || m === 'DELETE')) {
    const u = need(req, res); if (!u) return; if (limited(ip, 'avatar', 30, 600e3)) return fail(res, 429, 'Too many changes, wait a few minutes');
    if (m === 'DELETE') { delete u.avatar; delete u.avatarAt; dirty('users'); return send(res, 200, { ok: true, user: pub(u) }); }
    const b = await readJson(req), mt = AVATAR_RE.exec(String(b.image || '')); if (!mt) return fail(res, 400, 'Use a PNG, JPEG or WebP picture');
    const bytes = Buffer.from(mt[2], 'base64'); if (bytes.length < 50 || bytes.length > 150 * 1024) return fail(res, 413, 'The picture is too big (150 KB max – the app shrinks it for you)');
    const png = bytes.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), jpg = bytes[0] === 0xff && bytes[1] === 0xd8, webp = bytes.slice(0, 4).toString() === 'RIFF' && bytes.slice(8, 12).toString() === 'WEBP';
    if (!((mt[1] === 'png' && png) || (mt[1] === 'jpeg' && jpg) || (mt[1] === 'webp' && webp))) return fail(res, 400, 'That file is not really a ' + mt[1].toUpperCase() + ' picture');
    u.avatar = b.image; u.avatarAt = Date.now(); dirty('users'); return send(res, 200, { ok: true, user: pub(u) });
  }
  if (seg[1] === 'avatar' && seg[2] && m === 'GET') {   /* public */
    const u = store.users[String(seg[2]).toLowerCase()], mt = u && u.avatar && AVATAR_RE.exec(u.avatar); if (!mt) return fail(res, 404, 'No picture');
    res.writeHead(200, { ...CORS, 'Content-Type': 'image/' + mt[1], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=300', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cross-Origin-Resource-Policy': 'cross-origin' }); return res.end(Buffer.from(mt[2], 'base64'));
  }
  /* --- "open the website as me": the app asks for a one-time ticket, the website swaps it for its own session. The ticket travels in the URL fragment (#sync=…), which is never sent to any server. --- */
  if (p === '/api/sync/ticket' && m === 'POST') {
    const u = need(req, res); if (!u) return; if (limited(ip, 'syncT', 20, 600e3)) return fail(res, 429, 'Too many requests, wait a few minutes');
    for (const [k, v] of syncTickets) if (v.exp < Date.now()) syncTickets.delete(k); const id = rid(24); syncTickets.set(id, { user: u.username, exp: Date.now() + 120e3 }); return send(res, 200, { ticket: id, expiresIn: 120 });
  }
  if (p === '/api/sync/redeem' && m === 'POST') {
    if (limited(ip, 'syncR', 30, 600e3)) return fail(res, 429, 'Too many attempts, wait a few minutes'); const b = await readJson(req), id = String(b.ticket || ''), t = syncTickets.get(id); syncTickets.delete(id);
    if (!t || t.exp < Date.now() || !store.users[t.user]) return fail(res, 401, 'This link has expired – open the website from the app again'); return send(res, 200, { token: newSession(t.user, 'website'), user: pub(store.users[t.user]) });
  }
  if (p === '/api/logout' && m === 'POST') { const h = /^Bearer\s+(\S+)/.exec(req.headers.authorization || ''); if (h) { delete store.sessions[sha(h[1])]; dirty('sessions'); } return send(res, 200, { ok: true }); }
  if (p === '/api/me') {
    const u = need(req, res); if (!u) return;
    if (m === 'GET') { const sess = Object.values(store.sessions).filter((s) => s.user === u.username).length; return send(res, 200, { user: pub(u), sessions: sess }); }
    if (m === 'PATCH') { const b = await readJson(req); if (b.displayName !== undefined) { const dn = cleanDisplay(b.displayName, u.username); if (nameTaken(dn, u.username)) return fail(res, 409, 'That display name is already used by another member'); u.display = dn; } dirty('users'); return send(res, 200, { user: pub(u) }); }
    if (m === 'DELETE') {
      const b = await readJson(req); if (!crypto.timingSafeEqual(Buffer.from(hashPw(String(b.password || ''), u.salt), 'hex'), Buffer.from(u.hash, 'hex'))) return fail(res, 403, 'Password is incorrect');
      for (const [k, s] of Object.entries(store.sessions)) if (s.user === u.username) delete store.sessions[k];
      for (const [id, pr] of Object.entries(store.projects)) { if (pr.owner === u.username) { fs.rmSync(projDir(id), { recursive: true, force: true }); delete store.projects[id]; } else delete pr.members[u.username]; }
      for (const [k, v] of Object.entries(store.published)) if (v.user === u.username) delete store.published[k]; fs.rmSync(path.join(DATA, 'published', u.username), { recursive: true, force: true });
      for (const k of Object.keys(store.saves)) if (k.startsWith(u.username + '/')) delete store.saves[k];
      for (const k of Object.keys(store.bundles)) if (k.startsWith(u.username + '/')) delete store.bundles[k]; fs.rmSync(path.join(DATA, 'bundles', u.username), { recursive: true, force: true });
      for (const k of Object.keys(store.social.likes)) { if (k.startsWith(u.username + '/')) delete store.social.likes[k]; else if (store.social.likes[k]) delete store.social.likes[k][u.username]; }
      for (const k of Object.keys(store.social.plays)) if (k.startsWith(u.username + '/')) delete store.social.plays[k];
      delete store.social.follows[u.username]; for (const k of Object.keys(store.social.follows)) store.social.follows[k] = store.social.follows[k].filter((x) => x !== u.username);
      delete store.users[u.username]; for (const n of ['users', 'sessions', 'projects', 'published', 'saves', 'bundles', 'social']) dirty(n); return send(res, 200, { ok: true });
    }
  }
  if (p === '/api/me/password' && m === 'POST') {
    const u = need(req, res); if (!u) return; const b = await readJson(req); if (!crypto.timingSafeEqual(Buffer.from(hashPw(String(b.old || ''), u.salt), 'hex'), Buffer.from(u.hash, 'hex'))) return fail(res, 403, 'Current password is incorrect');
    const np = String(b.new || ''); if (np.length < MIN_PASSWORD || np.length > 200) return fail(res, 400, 'New password must be ' + MIN_PASSWORD + '–200 characters'); u.salt = rid(16); u.hash = hashPw(np, u.salt); dirty('users'); return send(res, 200, { ok: true });
  }
  if (p === '/api/me/logout-all' && m === 'POST') { const u = need(req, res); if (!u) return; const cur = sha((/^Bearer\s+(\S+)/.exec(req.headers.authorization) || [])[1] || ''); for (const [k, s] of Object.entries(store.sessions)) if (s.user === u.username && k !== cur) delete store.sessions[k]; dirty('sessions'); return send(res, 200, { ok: true }); }

  /* --- projects (sync / collaboration) --- */
  if (p === '/api/projects' && m === 'GET') { const u = need(req, res); if (!u) return; return send(res, 200, { projects: Object.values(store.projects).filter((x) => role(x, u.username)).map((x) => projectView(x, u.username)) }); }
  if (p === '/api/projects' && m === 'POST') {
    const u = need(req, res); if (!u) return; const b = await readJson(req); const name = String(b.name || '').trim().slice(0, 60); if (!name) return fail(res, 400, 'Project name required');
    if (Object.values(store.projects).filter((x) => x.owner === u.username).length >= 50) return fail(res, 403, 'Project limit reached');
    const id = rid(6); const pr = { id, name, owner: u.username, members: {}, invite: rid(5).toUpperCase(), rev: 0, created: Date.now(), files: {} }; store.projects[id] = pr; dirty('projects'); return send(res, 201, { project: projectView(pr, u.username) });
  }
  if (p === '/api/projects/join' && m === 'POST') {
    const u = need(req, res); if (!u) return; if (limited(ip, 'join', 20, 600e3)) return fail(res, 429, 'Too many tries'); const b = await readJson(req); const code = String(b.code || '').trim().toUpperCase();
    const pr = Object.values(store.projects).find((x) => x.invite === code); if (!pr) return fail(res, 404, 'Invite code not found'); if (pr.owner !== u.username && !pr.members[u.username]) { pr.members[u.username] = 'editor'; dirty('projects'); } return send(res, 200, { project: projectView(pr, u.username) });
  }
  if (seg[1] === 'projects' && seg[2]) {
    const u = need(req, res); if (!u) return; const pr = store.projects[seg[2]]; if (!pr) return fail(res, 404, 'Project not found'); const r = role(pr, u.username); if (!r) return fail(res, 403, 'You are not a member of this project');
    if (seg.length === 3) {
      if (m === 'GET') return send(res, 200, { project: projectView(pr, u.username) });
      if (m === 'PATCH') { if (r !== 'owner') return fail(res, 403, 'Only the owner can do that'); const b = await readJson(req); if (b.name) pr.name = String(b.name).slice(0, 60); if (b.newInvite) pr.invite = rid(5).toUpperCase(); dirty('projects'); return send(res, 200, { project: projectView(pr, u.username) }); }
      if (m === 'DELETE') { if (r !== 'owner') { delete pr.members[u.username]; dirty('projects'); return send(res, 200, { ok: true, left: true }); } fs.rmSync(projDir(pr.id), { recursive: true, force: true }); delete store.projects[pr.id]; dirty('projects'); return send(res, 200, { ok: true }); }
    }
    if (seg[3] === 'changes' && m === 'GET') {
      const since = +url.searchParams.get('since') || 0; const out = []; const withContent = url.searchParams.get('content') !== '0';
      for (const [rel, f] of Object.entries(pr.files)) if (f.rev > since) { const o = { path: rel, rev: f.rev, by: f.by, at: f.at, deleted: !!f.deleted, size: f.size }; if (!f.deleted && withContent) { const buf = readProjFile(pr.id, rel); if (buf) o.content = encode(buf); } out.push(o); }
      const pres = presence[pr.id] || {}; const now = Date.now(); const online = Object.entries(pres).filter(([, v]) => now - v.at < 20000).map(([user, v]) => ({ user, file: v.file }));
      (presence[pr.id] ||= {})[u.username] = { file: (presence[pr.id][u.username] || {}).file, at: now };
      return send(res, 200, { rev: pr.rev, changes: out, online, role: r });
    }
    if (seg[3] === 'files' && m === 'PUT') {
      if (r === 'viewer') return fail(res, 403, 'You have view-only access'); const b = await readJson(req); const batch = Array.isArray(b.files) ? b.files : [b]; const results = [];
      for (const it of batch) {
        const rel = safePath(it.path); if (!rel) { results.push({ path: it.path, error: 'bad path' }); continue; } const cur = pr.files[rel];
        if (cur && !cur.deleted && it.baseRev !== undefined && it.baseRev !== null && cur.rev > it.baseRev && cur.by !== u.username) { const buf = readProjFile(pr.id, rel); results.push({ path: rel, conflict: true, rev: cur.rev, by: cur.by, content: buf ? encode(buf) : '' }); continue; }
        if (it.deleted) { if (cur) { cur.deleted = true; cur.rev = ++pr.rev; cur.by = u.username; cur.at = Date.now(); try { fs.rmSync(path.join(projDir(pr.id), rel)); } catch { /* ok */ } } results.push({ path: rel, rev: pr.rev, deleted: true }); continue; }
        const buf = decode(it.content); if (!buf) { results.push({ path: rel, error: 'bad content' }); continue; }
        if (projSize(pr) - ((cur && cur.size) || 0) + buf.length > MAX_PROJECT_BYTES) { results.push({ path: rel, error: 'Project size limit reached' }); continue; }
        writeProjFile(pr.id, rel, buf); pr.files[rel] = { rev: ++pr.rev, by: u.username, at: Date.now(), size: buf.length }; results.push({ path: rel, rev: pr.rev });
      }
      dirty('projects'); return send(res, 200, { rev: pr.rev, results });
    }
    if (seg[3] === 'presence' && m === 'POST') { const b = await readJson(req); (presence[pr.id] ||= {})[u.username] = { file: String(b.file || '').slice(0, 200), at: Date.now() }; return send(res, 200, { ok: true }); }
    if (seg[3] === 'members') {
      if (r !== 'owner') return fail(res, 403, 'Only the owner can manage members'); const b = await readJson(req);
      if (m === 'POST') { const un = String(b.username || '').toLowerCase(); if (!store.users[un]) return fail(res, 404, 'No such user'); if (!['editor', 'viewer'].includes(b.role)) return fail(res, 400, 'Role must be editor or viewer'); pr.members[un] = b.role; dirty('projects'); return send(res, 200, { project: projectView(pr, u.username) }); }
      if (m === 'DELETE') { delete pr.members[String(b.username || '').toLowerCase()]; dirty('projects'); return send(res, 200, { project: projectView(pr, u.username) }); }
    }
  }

  /* --- publishing --- */
  if (p === '/api/publish' && m === 'GET') { const u = need(req, res); if (!u) return; return send(res, 200, { sites: Object.values(store.published).filter((x) => x.user === u.username).map((x) => ({ ...x, url: siteUrl(req, x.user, x.slug) })) }); }
  if (seg[1] === 'publish' && seg[2]) {
    const u = need(req, res); if (!u) return; const slug = seg[2].toLowerCase(); if (!safeSlug(slug)) return fail(res, 400, 'Site name: letters, numbers, - _ . (max 49)'); const key = u.username + '/' + slug;
    if (m === 'PUT') {
      const b = await readJson(req);
      if (b.external) {   /* a game or site that lives on the owner's own GitHub Pages: we keep only the link */
        const eu = ghPageUrl(b.external); if (!eu) return fail(res, 400, 'The address must be a GitHub Pages address (https://NAME.github.io/…)');
        if (Object.values(store.published).filter((x) => x.user === u.username).length >= 30 && !store.published[key]) return fail(res, 403, 'Site limit reached');
        if (!(await ghProof(eu, u.username))) return fail(res, 400, 'That page does not say it belongs to you yet (vextra.json with your username). GitHub Pages can take a minute or two after publishing – try again.');
        store.published[key] = { user: u.username, slug, kind: b.kind === 'site' ? 'site' : 'game', title: String(b.title || slug).slice(0, 80), updated: Date.now(), files: 0, bytes: 0, external: eu.href, source: 'github', gameId: b.gameId ? String(b.gameId).slice(0, 80) : undefined, ...metaOf(b) }; dirty('published');
        fs.rmSync(pubDir(u.username, slug), { recursive: true, force: true });
        return send(res, 200, { url: eu.href, site: store.published[key] });
      }
      const files = b.files || {}; const names = Object.keys(files); if (!names.length) return fail(res, 400, 'Nothing to publish');
      if (names.length > 2000) return fail(res, 413, 'Too many files'); let total = 0; const bufs = {};
      for (const n of names) { const rel = safePath(n); if (!rel) return fail(res, 400, 'Invalid file name: ' + n); const buf = decode(files[n]); if (!buf) return fail(res, 400, 'Invalid content for ' + n); total += buf.length; bufs[rel] = buf; }
      if (total > 80 * 1024 * 1024) return fail(res, 413, 'Site is larger than 80 MB'); if (Object.values(store.published).filter((x) => x.user === u.username).length >= 30 && !store.published[key]) return fail(res, 403, 'Site limit reached');
      const meta = metaOf(b), dir = pubDir(u.username, slug), tmp = dir + '.tmp-' + rid(3); fs.mkdirSync(tmp, { recursive: true }); for (const [rel, buf] of Object.entries(bufs)) { const full = path.join(tmp, rel); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, buf); }
      /* manifest.json: what this game says about itself (written by the server from the publish form). A site that already ships its own manifest.json (e.g. a web-app manifest) keeps it untouched. */
      if (!fs.existsSync(path.join(tmp, 'manifest.json'))) fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify({ format: 'vextra-manifest', title: String(b.title || slug).slice(0, 80), author: u.username, kind: b.kind === 'game' ? 'game' : 'site', ...meta, updated: new Date().toISOString() }, null, 2));
      fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.dirname(dir), { recursive: true }); fs.renameSync(tmp, dir);
      store.published[key] = { user: u.username, slug, kind: b.kind === 'game' ? 'game' : 'site', title: String(b.title || slug).slice(0, 80), updated: Date.now(), files: names.length, bytes: total, gameId: b.gameId ? String(b.gameId).slice(0, 80) : undefined, ...meta }; dirty('published');
      return send(res, 200, { url: siteUrl(req, u.username, slug), site: store.published[key] });
    }
    if (m === 'DELETE') { delete store.published[key]; delete store.social.likes[key]; delete store.social.plays[key]; dirty('social'); fs.rmSync(pubDir(u.username, slug), { recursive: true, force: true }); dirty('published'); return send(res, 200, { ok: true }); }
  }

  /* --- game services: leaderboards & cloud saves --- */
  if (seg[1] === 'games' && seg[2] && seg[3] === 'leaderboard' && seg[4]) {
    const gid = seg[2].slice(0, 80), board = seg[4].slice(0, 40); const arr = ((store.boards[gid] ||= {})[board] ||= []);
    if (m === 'GET') { const top = [...arr].sort((a, b) => b.score - a.score).slice(0, Math.min(100, +url.searchParams.get('limit') || 10)); return send(res, 200, { list: top.map(({ name, score, at }) => ({ name, score, at })) }); }
    if (m === 'POST') { if (limited(ip, 'score', 60, 60e3)) return fail(res, 429, 'Slow down'); const b = await readJson(req); const score = Number(b.score); if (!Number.isFinite(score)) return fail(res, 400, 'Score must be a number'); const u = authUser(req); const name = String((u ? u.display || u.username : b.name) || 'Player').slice(0, 24).replace(/[<>]/g, ''); arr.push({ name, score, user: u && u.username, at: Date.now() }); arr.sort((a, b2) => b2.score - a.score); if (arr.length > 500) arr.length = 500; dirty('boards'); return send(res, 200, { rank: arr.findIndex((e) => e.score === score && e.name === name) + 1 }); }
  }
  /* --- anti-cheat: players send reports and ask if they are banned (public, rate-limited); reading reports and banning is admin-only (this computer's app) --- */
  if (seg[1] === 'anticheat') {
    const AC = store.anticheat, ban = (g, pl) => AC.bans[g + '|' + pl];
    if (seg[2] === 'report' && m === 'POST') {
      if (limited(ip, 'acreport', 30, 60e3)) return fail(res, 429, 'Slow down'); const b = await readJson(req); const str = (v, n) => String(v ?? '').slice(0, n);
      AC.events.push({ game: str(b.game, 80), player: str(b.player, 60), check: str(b.check, 20), detail: str(b.detail, 200), strikes: Math.min(999, +b.strikes || 0), action: str(b.action, 12), at: Date.now(), ip: HOST_.clientIp(req) });
      if (AC.events.length > 5000) AC.events.splice(0, AC.events.length - 5000);
      if (b.action === 'ban') AC.bans[str(b.game, 80) + '|' + str(b.player, 60)] = { until: 0, at: Date.now() }; dirty('anticheat'); return send(res, 200, { ok: true });
    }
    if (seg[2] === 'ban' && m === 'GET') { const bn = ban(String(url.searchParams.get('game') || '').slice(0, 80), String(url.searchParams.get('player') || '').slice(0, 60)); const on = !!bn && (!bn.until || bn.until > Date.now()); return send(res, 200, { banned: on, until: on ? bn.until || 0 : 0 }); }
    if (!HOST_.isAdmin(req)) return fail(res, 403, 'Anti-cheat reports can only be managed from the Vextra app on the computer that runs this server');
    if (seg[2] === 'events' && m === 'GET') { const g = url.searchParams.get('game'); return send(res, 200, { events: AC.events.filter((e) => !g || e.game === g).slice(-300).reverse(), bans: Object.entries(AC.bans).filter(([k]) => !g || k.startsWith(g + '|')).map(([k, v]) => ({ game: k.split('|')[0], player: k.split('|').slice(1).join('|'), until: v.until, at: v.at })) }); }
    if (seg[2] === 'ban' && m === 'POST') { const b = await readJson(req); const minutes = Math.max(0, +b.minutes || 0); AC.bans[String(b.game).slice(0, 80) + '|' + String(b.player).slice(0, 60)] = { until: minutes ? Date.now() + minutes * 60000 : 0, at: Date.now() }; dirty('anticheat'); return send(res, 200, { ok: true }); }
    if (seg[2] === 'unban' && m === 'POST') { const b = await readJson(req); delete AC.bans[String(b.game).slice(0, 80) + '|' + String(b.player).slice(0, 60)]; dirty('anticheat'); return send(res, 200, { ok: true }); }
    if (seg[2] === 'clear' && m === 'POST') { const b = await readJson(req); AC.events = AC.events.filter((e) => b.game && e.game !== b.game); dirty('anticheat'); return send(res, 200, { ok: true }); }
    return fail(res, 404, 'Not found');
  }
  if (seg[1] === 'saves' && seg[2] && seg[3]) {
    const u = need(req, res); if (!u) return; const key = `${u.username}/${seg[2].slice(0, 80)}/${seg[3].slice(0, 40)}`;
    if (m === 'GET') return send(res, 200, store.saves[key] || { data: null });
    if (m === 'PUT') { const b = await readJson(req); const s = JSON.stringify(b.data ?? null); if (s.length > 2e6) return fail(res, 413, 'Save is too large'); store.saves[key] = { data: b.data, at: Date.now() }; dirty('saves'); return send(res, 200, { ok: true }); }
    if (m === 'DELETE') { delete store.saves[key]; dirty('saves'); return send(res, 200, { ok: true }); }
  }
  /* auth for games hosted on this server: players sign in against the same account store */
  /* --- the play page of the website: details, views, like / dislike, follow --- */
  if (seg[1] === 'play' && seg[2] && seg[3]) {
    const user = String(seg[2]).toLowerCase(), slug = String(seg[3]).toLowerCase(), key = user + '/' + slug, x = store.published[key]; if (!x) return fail(res, 404, 'Not found');
    const me = authUser(req);
    if (!seg[4] && m === 'GET') {
      const mine = Object.values(store.published).filter((y) => y.user === user && y.slug !== slug).sort((a, b) => b.updated - a.updated).slice(0, 12).map((y) => siteBrief(req, y));
      return send(res, 200, { ...siteBrief(req, x), description: x.description || '', ...likeCounts(key, me), creator: creatorCard(user, me), more: mine, me: me ? me.username : null });
    }
    if (seg[4] === 'view' && m === 'POST') { if (!limited(ip, 'view:' + key, 1, 10 * 60e3)) { store.social.plays[key] = (store.social.plays[key] || 0) + 1; dirty('social'); } return send(res, 200, { plays: store.social.plays[key] || 0 }); }
    if (seg[4] === 'react' && m === 'POST') {
      const u = need(req, res); if (!u) return; if (limited(ip, 'react', 60, 60e3)) return fail(res, 429, 'Slow down'); const b = await readJson(req), v = Math.sign(Number(b.value) || 0);
      const l = (store.social.likes[key] ||= {}); if (v) l[u.username] = v; else delete l[u.username]; dirty('social'); return send(res, 200, likeCounts(key, u));
    }
  }
  if (seg[1] === 'creator' && seg[2] && m === 'GET') { const user = String(seg[2]).toLowerCase(); if (!store.users[user]) return fail(res, 404, 'Not found'); const me = authUser(req); return send(res, 200, { creator: creatorCard(user, me), sites: Object.values(store.published).filter((y) => y.user === user).sort((a, b) => b.updated - a.updated).slice(0, 60).map((y) => siteBrief(req, y)), bundles: Object.values(store.bundles).filter((y) => y.user === user).map(bundleBrief) }); }
  if (seg[1] === 'follow' && seg[2] && m === 'POST') {
    const u = need(req, res); if (!u) return; const user = String(seg[2]).toLowerCase(); if (!store.users[user]) return fail(res, 404, 'Not found'); if (user === u.username) return fail(res, 400, 'You cannot follow yourself');
    if (limited(ip, 'follow', 60, 60e3)) return fail(res, 429, 'Slow down'); const b = await readJson(req), list = (store.social.follows[u.username] ||= []).filter((x) => x !== user);
    if (b.on !== false) { if (list.length >= 500) return fail(res, 403, 'You follow too many people'); list.push(user); } store.social.follows[u.username] = list; dirty('social'); return send(res, 200, creatorCard(user, u));
  }
  /* --- published bundles (Vextra Studio ▸ block editor ▸ More bundles) --- */
  if (seg[1] === 'bundles') {
    if (!seg[2] && m === 'GET') { const q = String(url.searchParams.get('q') || '').toLowerCase().slice(0, 60); const list = Object.values(store.bundles).filter((x) => !q || (x.name + ' ' + x.description + ' ' + x.tags.join(' ') + ' ' + x.user).toLowerCase().includes(q)).sort((a, b) => (b.downloads || 0) - (a.downloads || 0) || b.updated - a.updated).slice(0, 100); return send(res, 200, { bundles: list.map(bundleBrief) }); }
    if (seg[2] && !seg[3] && m === 'PUT') {
      const u = need(req, res); if (!u) return; const slug = seg[2].toLowerCase(); if (!safeSlug(slug)) return fail(res, 400, 'Bundle address: letters, numbers, - _ . (max 49)'); const key = u.username + '/' + slug;
      if (limited(ip, 'bundlepub', 30, 600e3)) return fail(res, 429, 'Too many publishes, wait a few minutes'); const b = await readJson(req);
      if (Object.values(store.bundles).filter((x) => x.user === u.username).length >= 50 && !store.bundles[key]) return fail(res, 403, 'Bundle limit reached (50)');
      const name = cleanText(b.name, 60).trim(); if (!name) return fail(res, 400, 'Give the bundle a name');
      const o = { user: u.username, slug, name, version: cleanVersion(b.version), description: cleanText(b.description, 8000), tags: cleanTags(b.tags), dim: ['2d', '3d', 'both'].includes(b.dim) ? b.dim : 'both', updated: Date.now(), downloads: (store.bundles[key] || {}).downloads || 0 };
      if (typeof b.vxscript === 'string' && b.vxscript.trim()) { if (b.vxscript.length > 200000) return fail(res, 413, 'The bundle is too large'); o.vxscript = b.vxscript; }
      else if (b.graph && Array.isArray(b.graph.nodes) && Array.isArray(b.graph.wires)) { const js = JSON.stringify({ nodes: b.graph.nodes, wires: b.graph.wires }); if (js.length > 1.5e6) return fail(res, 413, 'The bundle is too large'); o.graph = JSON.parse(js); }
      else return fail(res, 400, 'The bundle has no blocks');
      let ic = null; if (b.icon) { ic = iconBytes(b.icon); if (ic.err) return fail(res, 400, ic.err); }
      const ip_ = bundleIconPath(u.username, slug);
      if (ic) { fs.mkdirSync(path.dirname(ip_), { recursive: true }); fs.writeFileSync(ip_, ic.bytes); o.icon = ic.ext; } else if (b.icon === null && !b.keepIcon) { try { fs.rmSync(ip_, { force: true }); } catch { /* none */ } } else if (store.bundles[key] && store.bundles[key].icon) o.icon = store.bundles[key].icon;
      store.bundles[key] = o; dirty('bundles'); return send(res, 200, { ok: true, bundle: bundleBrief(o) });
    }
    if (seg[2] && seg[3] && !seg[4] && m === 'GET') { const key = String(seg[2]).toLowerCase() + '/' + String(seg[3]).toLowerCase(), x = store.bundles[key]; if (!x) return fail(res, 404, 'Not found'); if (url.searchParams.get('use') === '1' && !limited(ip, 'dl:' + key, 1, 600e3)) { x.downloads = (x.downloads || 0) + 1; dirty('bundles'); } return send(res, 200, { ...bundleBrief(x), vxscript: x.vxscript, graph: x.graph }); }
    if (seg[2] && seg[3] && seg[4] === 'icon' && m === 'GET') { const key = String(seg[2]).toLowerCase() + '/' + String(seg[3]).toLowerCase(), x = store.bundles[key]; if (!x || !x.icon) return fail(res, 404, 'No icon'); let buf; try { buf = fs.readFileSync(bundleIconPath(x.user, x.slug)); } catch { return fail(res, 404, 'No icon'); } res.writeHead(200, { ...CORS, 'Content-Type': 'image/' + x.icon, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=300', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cross-Origin-Resource-Policy': 'cross-origin' }); return res.end(buf); }
    if (seg[2] && seg[3] && !seg[4] && m === 'DELETE') { const u = need(req, res); if (!u) return; if (String(seg[2]).toLowerCase() !== u.username) return fail(res, 403, 'That is not your bundle'); const key = u.username + '/' + String(seg[3]).toLowerCase(); delete store.bundles[key]; try { fs.rmSync(bundleIconPath(u.username, String(seg[3]).toLowerCase()), { force: true }); } catch { /* none */ } dirty('bundles'); return send(res, 200, { ok: true }); }
    return fail(res, 404, 'Not found');
  }
  if (p === '/api/explore' && m === 'GET') {   /* public: everything that was published, and who made it */
    const all = Object.values(store.published).sort((a, b) => b.updated - a.updated), me = authUser(req), who = new Map();
    for (const x of all) { const c = who.get(x.user) || { user: x.user, displayName: (store.users[x.user] && store.users[x.user].display) || x.user, avatar: !!(store.users[x.user] && store.users[x.user].avatar), items: 0, updated: 0 }; c.items++; c.updated = Math.max(c.updated, x.updated); who.set(x.user, c); }
    return send(res, 200, { me: me ? me.username : null, creators: [...who.values()].sort((a, b) => b.updated - a.updated).slice(0, 200), sites: all.slice(0, 200).map((x) => siteBrief(req, x)) });
  }
  return fail(res, 404, 'Not found');
}
/* ------------------------------------------------------------------ manifest (what a published game says about itself) & bundles */
const cleanText = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').slice(0, n).trim();
const cleanTags = (t) => (Array.isArray(t) ? t : String(t || '').split(',')).map((x) => cleanText(x, 24).trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '')).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 8);
const cleanVersion = (v) => (/^\d{1,4}(\.\d{1,4}){0,2}(-[0-9A-Za-z.-]{1,16})?$/.test(String(v || '').trim()) ? String(v).trim() : '1.0.0');
/** the public part of a published game's manifest.json */
function metaOf(b) { const m = (b && typeof b.meta === 'object' && b.meta) || {}; return { description: cleanText(m.description, 8000), tags: cleanTags(m.tags), version: cleanVersion(m.version) }; }
const ICON_RE = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/;
function iconBytes(dataUrl) {
  const mt = ICON_RE.exec(String(dataUrl || '')); if (!mt) return { err: 'Use a PNG, JPEG, WebP or GIF picture for the icon' };
  const bytes = Buffer.from(mt[2], 'base64'); if (bytes.length < 50 || bytes.length > 200 * 1024) return { err: 'The icon is too big (200 KB max – the app shrinks it for you)' };
  const png = bytes.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), jpg = bytes[0] === 0xff && bytes[1] === 0xd8, webp = bytes.slice(0, 4).toString() === 'RIFF' && bytes.slice(8, 12).toString() === 'WEBP', gif = bytes.slice(0, 3).toString() === 'GIF';
  if (!((mt[1] === 'png' && png) || (mt[1] === 'jpeg' && jpg) || (mt[1] === 'webp' && webp) || (mt[1] === 'gif' && gif))) return { err: 'That file is not really a ' + mt[1].toUpperCase() + ' picture' };
  return { ext: mt[1], bytes };
}
const bundleIconPath = (u, s) => path.join(DATA, 'bundles', u, s + '.icon');
const likeCounts = (key, me) => { const l = store.social.likes[key] || {}; let up = 0, down = 0; for (const v of Object.values(l)) { if (v > 0) up++; else if (v < 0) down++; } return { likes: up, dislikes: down, mine: me ? l[me.username] || 0 : 0 }; };
const followerCount = (user) => Object.values(store.social.follows).filter((a) => a.includes(user)).length;
const creatorCard = (user, me) => { const u = store.users[user]; return { user, displayName: (u && u.display) || user, avatar: u && u.avatar ? String(u.avatarAt || 1) : '', followers: followerCount(user), following: !!(me && (store.social.follows[me.username] || []).includes(user)), items: Object.values(store.published).filter((x) => x.user === user).length, bundles: Object.values(store.bundles).filter((x) => x.user === user).length }; };
const siteBrief = (req, x) => ({ user: x.user, displayName: (store.users[x.user] && store.users[x.user].display) || x.user, slug: x.slug, title: x.title, kind: x.kind, updated: x.updated, source: x.source || 'vextra', url: siteUrl(req, x.user, x.slug), version: x.version || '', tags: x.tags || [], likes: likeCounts(x.user + '/' + x.slug).likes, plays: store.social.plays[x.user + '/' + x.slug] || 0 });
const bundleBrief = (x) => ({ user: x.user, slug: x.slug, name: x.name, version: x.version, description: x.description, tags: x.tags, dim: x.dim, updated: x.updated, downloads: x.downloads || 0, icon: x.icon ? String(x.updated) : '', displayName: (store.users[x.user] && store.users[x.user].display) || x.user });
function siteUrl(req, user, slug) { const ex = store.published[user + '/' + slug]; if (ex && ex.external) return ex.external; const hs = HOST_.status(); const base = PUBLIC_URL || (hs.on && hs.url ? String(hs.url).replace(/\/$/, '') : '') || `http://${req.headers.host}`; return `${base}/p/${user}/${slug}/`; }

/* ------------------------------------------------------------------ public hosting */
function serveSite(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return ''; } }); const [, user, slug, ...rest] = parts; // p/user/slug/...
  if (!user || !slug || !store.published[user + '/' + slug]) return send(res, 404, 'Site not found');
  if (!rest.length && !url.pathname.endsWith('/')) { res.writeHead(301, { ...CORS, Location: url.pathname + '/' }); return res.end(); }
  const rel = safePath(rest.join('/')) || 'index.html'; const root = pubDir(user, slug); let full = path.join(root, rel);
  if (!full.startsWith(root + path.sep) && full !== root) return send(res, 403, 'Forbidden');
  try { if (fs.statSync(full).isDirectory()) full = path.join(full, 'index.html'); } catch { /* handled below */ }
  fs.readFile(full, (err, buf) => { if (err) { fs.readFile(path.join(root, '404.html'), (e2, b2) => (e2 ? send(res, 404, 'Not found') : send(res, 404, b2, { 'Content-Type': MIME.html }))); return; } const ext = path.extname(full).slice(1).toLowerCase(); send(res, 200, buf, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=30', 'Content-Security-Policy': 'frame-ancestors https: http://localhost:* http://127.0.0.1:*' }); });
}
function explorePage(req, res) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const items = Object.values(store.published).sort((a, b) => b.updated - a.updated).slice(0, 60);
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vextra – Explore</title><style>body{font:16px system-ui;background:#0f1218;color:#e6e9ef;margin:0}main{max-width:900px;margin:0 auto;padding:40px 20px}h1{margin:0 0 4px}p{color:#8993a6}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;margin-top:20px}a.c{display:block;background:#151921;border:1px solid #272d3a;border-radius:14px;padding:16px;color:inherit;text-decoration:none}a.c:hover{border-color:#6c8cff}small{color:#8993a6}.k{font-size:11px;background:#6c8cff22;color:#6c8cff;border-radius:99px;padding:1px 8px}</style><main><h1>Vextra Explore</h1><p>Games and sites published on this server.</p><div class="g">${items.map((x) => `<a class="c" href="/p/${esc(x.user)}/${esc(x.slug)}/"><b>${esc(x.title)}</b><br><small>by ${esc(x.user)}</small> <span class="k">${x.kind}</span></a>`).join('') || '<p>Nothing published yet.</p>'}</div></main>`;
  send(res, 200, html, { 'Content-Type': MIME.html });
}

/* ------------------------------------------------------------------ server */
async function handle(req, res) {
  const ip = HOST_.clientIp(req);
  try {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
    if (url.pathname.startsWith('/api/')) return await api(req, res, url, ip);
    if (url.pathname.startsWith('/p/')) return serveSite(req, res, url);
    if (url.pathname === '/' || url.pathname === '/explore') return explorePage(req, res);
    return send(res, 404, 'Not found');
  } catch (e) { if (!res.headersSent) fail(res, e.status || 500, e.status ? e.message : 'Server error'); if (!e.status) console.error('[error]', e); }
}
const server = http.createServer(handle);
const HOST = process.env.HOST || undefined; // the desktop app starts it with HOST=127.0.0.1 so only this computer can reach it
server.listen(PORT, HOST, () => { try { const g = {}; for (const u of Object.values(store.users || {})) (g[canon(u.username)] = g[canon(u.username)] || []).push(u.username); const d = Object.values(g).filter((x) => x.length > 1); if (d.length) console.log('Note: these accounts have names that now count as the same name (made before duplicates were blocked): ' + d.map((x) => x.join(' / ')).join('; ') + '. They keep working; no new account can copy them.'); } catch { /* informational only */ } console.log(`Vextra server listening on http://${HOST || 'localhost'}:${PORT}\n  data: ${DATA}\n  sign-ups: ${ALLOW_REGISTER ? 'open' : 'closed'}`); });
/* Started by the desktop app? Then leave when the app is gone (closed, crashed, being updated) so this file is never locked and no server is left behind. */
if (process.env.VEXTRA_PARENT_PID) {
  const parent = +process.env.VEXTRA_PARENT_PID;
  const gone = () => { try { process.kill(parent, 0); return false; } catch (e) { return e.code !== 'EPERM'; } };
  setInterval(() => { if (gone()) { try { for (const n of Object.keys(store)) save(n); } catch { /* ignore */ } process.exit(0); } }, 2000);
}
module.exports = { server };
