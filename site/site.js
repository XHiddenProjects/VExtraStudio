/* Vextra main website: accounts + explore against a Vextra server (site-config.json → serverUrl). Plain JS, no dependencies.
   The sign-in token is kept under the same key as the Studio uses, so signing in here also signs you in to the Studio. */
(function () {
  'use strict';
  var cfg = { serverUrl: '', requireLogin: false, name: 'Vextra' };
  /* folder of this script = site root, so pages in /explore/ and /account/ find the config and the other pages */
  var BASE = (function () { try { var u = document.currentScript && document.currentScript.src; return u && /^https?:/i.test(u) ? u.replace(/[^\/]*(\?.*)?$/, '') : ''; } catch (e) { return ''; } })();
  /* links to other pages are filled in with setAttribute, never written into HTML text */
  /* the website has its own version (WEBSITE_VERSION at build time, shown in the footer) */
  function showVersion(cfg) { var v = cfg && cfg.siteVersion; if (!v || !/^[0-9][0-9A-Za-z.\-]{0,20}$/.test(String(v))) return; Array.prototype.forEach.call(document.querySelectorAll('footer .wrap'), function (w) { var s = document.createElement('span'); s.className = 'ver'; s.textContent = 'Website ' + v; w.appendChild(s); }); }
  function goLinks(el) { Array.prototype.forEach.call(el.querySelectorAll('[data-go]'), function (a) { a.setAttribute('href', BASE + a.getAttribute('data-go')); }); }
  var el = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var base = function () { return String(cfg.serverUrl || '').replace(/\/+$/, ''); };
  var tkey = function () { return 'vx-secret-cloudToken:' + base(); };
  var token = function () { try { return localStorage.getItem(tkey()) || ''; } catch (e) { return ''; } };
  var setToken = function (t) { try { if (t) localStorage.setItem(tkey(), t); else localStorage.removeItem(tkey()); } catch (e) { /* storage blocked */ } };
  function api(method, path, body) {
    var h = { 'Content-Type': 'application/json' }, t = token(); if (t) h.Authorization = 'Bearer ' + t;
    return fetch(base() + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || j.message || 'Something went wrong (' + r.status + ')'); e.status = r.status; throw e; } return j; }); });
  }
  var W = (window.VXWeb = { cfg: cfg, api: api, token: token, setToken: setToken });
  /* The app opens the website as  …/#sync=TICKET&server=ADDRESS  : the ticket (single use, 2 minutes) is swapped for this browser's own session. The fragment is never sent to a server. */
  var okServer = function (u) { return /^https:\/\/[^\s\/]+(:\d+)?$/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(u); };
  /* Nothing signs this browser in by itself: a ticket from the app only offers to sign in, and the visitor has to press the button. */
  var syncFromApp = function () {
    var m = /[#&]sync=([A-Za-z0-9_-]{8,80})/.exec(location.hash || ''), sv = /[#&]server=([^&]+)/.exec(location.hash || ''); if (!m) return Promise.resolve();
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    var server = ''; try { server = sv ? decodeURIComponent(sv[1]).replace(/\/+$/, '') : ''; } catch (e) { server = ''; }
    if (!cfg._fixed && okServer(server) && cfg.serverUrl !== server) { cfg.serverUrl = server; try { localStorage.setItem('vx-site-server', server); } catch (e) { /* storage blocked */ } }
    if (!cfg.serverUrl) return Promise.resolve();
    var ticket = m[1];
    return new Promise(function (done) {
      var bar = document.createElement('div'); bar.setAttribute('role', 'dialog'); bar.setAttribute('aria-label', 'Sign in from the app');
      bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;padding:12px 16px;background:#161a24;color:#e8ebf5;border-bottom:1px solid #2a3042;font:14px system-ui,sans-serif';
      var msg = document.createElement('span'); msg.textContent = 'The Vextra Studio app asked to sign you in on this website. Sign in with the account from the app?';
      var yes = document.createElement('button'), no = document.createElement('button'); yes.type = no.type = 'button'; yes.textContent = 'Sign in'; no.textContent = 'No thanks';
      [yes, no].forEach(function (b) { b.style.cssText = 'padding:6px 14px;border-radius:8px;border:1px solid #3a4258;background:' + (b === yes ? '#6c8cff' : 'transparent') + ';color:' + (b === yes ? '#0b0d12' : '#e8ebf5') + ';font:inherit;cursor:pointer'; });
      var close = function () { if (bar.parentNode) bar.parentNode.removeChild(bar); done(); };
      no.onclick = close;
      yes.onclick = function () { yes.disabled = true; yes.textContent = 'Signing in…'; api('POST', '/api/sync/redeem', { ticket: ticket }).then(function (j) { if (!j || !j.token) throw new Error('No session came back.'); setToken(j.token); close(); try { location.reload(); } catch (e) { /* ignore */ } }).catch(function (e) { yes.disabled = false; yes.textContent = 'Try again'; msg.textContent = 'Could not sign in: ' + ((e && e.message) || 'the app\u2019s server did not answer') + '. In the app press Open website again (the link works for 2 minutes and only once).'; }); };
      bar.appendChild(msg); bar.appendChild(yes); bar.appendChild(no); (document.body || document.documentElement).appendChild(bar);
      /* the page must not wait for an answer: it renders signed out until the visitor decides */
      done();
    });
  };
  W.ready = fetch(BASE + 'site-config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (c) { for (var k in c) cfg[k] = c[k]; cfg._fixed = !!cfg.serverUrl; if (!cfg.serverUrl) { try { var rs = localStorage.getItem('vx-site-server'); if (rs && okServer(rs)) cfg.serverUrl = rs; } catch (e) { /* storage blocked */ } } try { showVersion(cfg); } catch (e) { /* the version label is optional */ } return cfg; }).then(function (c) { return syncFromApp().then(function () { return c; }); });

  /* a round picture for an account (DOM calls only); falls back to the first letter */
  /* fetched (CORS) and shown from a blob, so it works even where the browser refuses a plain <img> from a local/other-origin server */
  var loadAvatar = function (d, user, v) {
    var show = function (src, blob) { var im = new Image(); im.alt = ''; im.onload = function () { d.textContent = ''; d.appendChild(im); }; im.onerror = function () { if (blob) URL.revokeObjectURL(src); }; im.src = src; };
    fetch(base() + '/api/avatar/' + encodeURIComponent(user) + '?v=' + encodeURIComponent(v)).then(function (r) { if (!r.ok) throw new Error('none'); return r.blob(); }).then(function (b) { show(URL.createObjectURL(b), true); }).catch(function () { show(base() + '/api/avatar/' + encodeURIComponent(user) + '?v=' + encodeURIComponent(v), false); });
  };
  var avatarNode = function (user, hasPic, label, cls) {
    var d = document.createElement('span'); d.className = 'avatar ' + (cls || ''); d.setAttribute('aria-hidden', 'true'); d.textContent = String(label || user || '?').charAt(0).toUpperCase();
    if (hasPic && cfg.serverUrl) loadAvatar(d, user, String(hasPic));
    return d;
  };
  /* header: the person signed in to the app (no log-in / register button – accounts are made in the app); otherwise a Download button */
  W.me = null;
  W.header = function () {
    var slot = el('#who'); if (!slot) return;
    var dl = function () { var a = document.createElement('a'); a.className = 'btn'; a.setAttribute('href', BASE + '#download'); a.textContent = 'Download'; slot.textContent = ''; slot.appendChild(a); };
    if (!cfg.serverUrl || !token()) return dl();
    api('GET', '/api/me').then(function (j) {
      var u = j.user || {}; W.me = u; var a = document.createElement('a'); a.className = 'who'; a.setAttribute('href', BASE + 'account/'); a.setAttribute('title', 'Signed in as @' + (u.username || ''));
      a.appendChild(avatarNode(u.username, u.avatar, u.displayName || u.username, 'sm')); var n = document.createElement('span'); n.textContent = u.displayName || u.username || 'Account'; a.appendChild(n); slot.textContent = ''; slot.appendChild(a);
    }).catch(function (e) { if (e.status === 401) setToken(''); dl(); });
  };

  /* download: picks the right build for this device; everything else is one click away */
  var REL = 'https://github.com/xhiddenprojects/VExtraStudio/releases/latest', RELS = 'https://api.github.com/repos/xhiddenprojects/VExtraStudio/releases?per_page=12';
  var OSES = [
    { id: 'windows', name: 'Windows', re: /\.(exe|msi)$/i, hint: 'Installer (.exe or .msi)' },
    { id: 'macos', name: 'macOS', re: /\.dmg$/i, hint: 'Disk image (.dmg)' },
    { id: 'linux', name: 'Linux', re: /\.(AppImage|deb|rpm)$/i, hint: 'AppImage, .deb or .rpm' },
    { id: 'android', name: 'Android', re: /\.apk$/i, hint: 'Android app (.apk)' },
    { id: 'ios', name: 'iPhone / iPad', re: /\.ipa$/i, hint: 'Unsigned .ipa (sideload with your own certificate)' }
  ];
  W.detectOS = function () {
    var ua = navigator.userAgent || '', pf = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(pf) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android'; if (/Win/i.test(pf) || /Windows/i.test(ua)) return 'windows'; if (/Mac/i.test(pf) || /Macintosh/i.test(ua)) return 'macos'; if (/Linux|X11|CrOS/i.test(pf + ua)) return 'linux'; return 'windows';
  };
  var SV = 'http://www.w3.org/2000/svg';
  var GLYPH = {
    windows: '<path d="M2 4.6 10.4 3.4v7.6H2zM11.4 3.3 22 1.8v9.2H11.4zM2 12.1h8.4v7.5L2 18.4zM11.4 12.1H22v9.1l-10.6-1.5z"/>',
    macos: '<path d="M16.4 12.6c0-2.2 1.800-3.200 1.900-3.300-1-1.500-2.600-1.700-3.200-1.700-1.300-.1-2.600.8-3.300.8s-1.700-.8-2.800-.8c-1.400 0-2.800.9-3.500 2.100-1.500 2.600-.4 6.500 1.100 8.600.7 1 1.600 2.200 2.700 2.100 1.100 0 1.500-.7 2.800-.7s1.700.7 2.800.7c1.200 0 1.900-1 2.600-2.100.8-1.200 1.100-2.300 1.200-2.400-.1 0-2.300-.9-2.300-3.300zM14.300 6.200c.6-.7 1-1.700.9-2.700-.9 0-1.900.6-2.500 1.300-.5.600-1 1.600-.9 2.600 1 .1 1.900-.5 2.500-1.200z"/>',
    linux: '<path d="M12 2c-2.300 0-3.400 2-3.400 4.300 0 1.300-.4 2.200-1.100 3.400C6.600 11.200 5.600 13 5.600 15c0 1.200.4 2 .9 2.600-.5.600-1.300 1-2 1.300-.6.300-.4 1 .2 1.100 1 .2 2.200.2 3.200-.2.600-.2 1-.6 1.400-1 .8.300 1.800.5 2.700.5s1.900-.2 2.700-.5c.4.400.8.800 1.400 1 1 .4 2.200.4 3.200.2.600-.1.800-.8.200-1.100-.7-.3-1.500-.7-2-1.300.5-.6.900-1.400.9-2.600 0-2-1-3.800-1.900-5.300-.7-1.200-1.100-2.100-1.100-3.400C15.400 4 14.300 2 12 2z"/><ellipse cx="12" cy="15.200" rx="2.800" ry="3.700" fill="#fff" fill-opacity=".92"/><circle cx="10.600" cy="6.800" r=".9" fill="#fff"/><circle cx="13.400" cy="6.800" r=".9" fill="#fff"/><path d="M10.600 8.500h2.800l-1.400 1.400z" fill="#f5a623"/>',
    android: '<path d="M6.400 9.600h11.200v8.200c0 .8-.6 1.400-1.400 1.400h-.9v2.400c0 .7-.5 1.200-1.200 1.200s-1.200-.5-1.200-1.200v-2.400h-1.800v2.400c0 .7-.5 1.200-1.200 1.200s-1.200-.5-1.200-1.200v-2.400h-.9c-.8 0-1.400-.6-1.400-1.400zM3.200 9.800c.7 0 1.200.5 1.200 1.200v5.200c0 .7-.5 1.200-1.200 1.200S2 16.900 2 16.200V11c0-.7.5-1.200 1.200-1.200zm17.600 0c.7 0 1.200.5 1.200 1.200v5.200c0 .7-.5 1.200-1.200 1.200s-1.200-.5-1.200-1.200V11c0-.7.5-1.200 1.200-1.200zM6.600 8.400c0-3 2.300-5.300 5.400-5.300s5.400 2.300 5.400 5.300zM16.100 1.300l-1.100 1.600M7.900 1.300 9 2.900" stroke="currentColor" stroke-width="1" stroke-linecap="round"/><circle cx="9.600" cy="6" r=".8" fill="#fff"/><circle cx="14.400" cy="6" r=".8" fill="#fff"/>',
    ios: '<path d="M7 2h10a2.200 2.200 0 0 1 2.200 2.200v15.600A2.200 2.200 0 0 1 17 22H7a2.200 2.200 0 0 1-2.200-2.200V4.200A2.200 2.200 0 0 1 7 2zm0 1.500a.7.7 0 0 0-.7.700v15.600a.7.700 0 0 0 .7.700h10a.7.7 0 0 0 .7-.7V4.200a.7.700 0 0 0-.7-.7h-1.200v.2c0 .6-.5 1.100-1.100 1.100h-3.400c-.6 0-1.100-.5-1.100-1.100v-.2zM12 19.300a.9.900 0 1 0 0-1.800.9.9 0 0 0 0 1.800z" fill-rule="evenodd"/>'
  };
  var osLogo = function (id) { var s = document.createElementNS(SV, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('fill', 'currentColor'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'dl-logo'); s.innerHTML = GLYPH[id] || ''; return s; };
  W.download = function (box) {
    var mine = W.detectOS(), found = {}, loaded = false, failed = false;
    var draw = function () {
      box.textContent = '';
      var pick = OSES.filter(function (o) { return o.id === mine; })[0], others = OSES.filter(function (o) { return o.id !== mine; });
      var mk = function (o, big) {
        var f = found[o.id], a = document.createElement('a'); a.className = big ? 'btn primary big' : 'btn';
        if (f) { a.setAttribute('href', f.url); a.setAttribute('download', f.name); a.setAttribute('rel', 'noopener'); } else { a.setAttribute('href', REL); a.setAttribute('rel', 'noopener'); }
        a.appendChild(osLogo(o.id));
        a.appendChild(document.createTextNode(' ' + (big ? 'Download for ' : '') + o.name + (f && f.ver ? ' (v' + f.ver + ')' : (big && !loaded ? ' …' : ''))));
        if (f) a.title = f.name; return a;
      };
      var main = document.createElement('div'); main.className = 'card dl-main'; var h3 = document.createElement('h3'); h3.textContent = 'We found your device: ' + pick.name; var p = document.createElement('p'); p.textContent = pick.hint + '. Free, no account needed to start.'; if (loaded && !found[pick.id]) p.textContent = 'No ' + pick.name + ' file has been published yet – the downloads page lists everything that exists.';
      main.appendChild(h3); main.appendChild(p); main.appendChild(mk(pick, true)); box.appendChild(main);
      var ph = document.createElement('p'); ph.className = 'sub'; ph.textContent = 'Not your device? Pick another:'; box.appendChild(ph);
      var row = document.createElement('div'); row.className = 'dl-others'; others.forEach(function (o) { row.appendChild(mk(o, false)); }); box.appendChild(row);
      var lead = el('#dl-lead'); if (lead) lead.textContent = 'Free for ' + OSES.map(function (o) { return o.name; }).join(', ') + '.';
    };
    /* newest release first; each device gets the newest file that exists for it, so a device whose build is not out yet keeps the last compiled version */
    var scan = function (rels) {
      (rels || []).forEach(function (r) {
        if (!r || r.draft) return; var v = String(r.tag_name || '').replace(/^v/i, '').replace(/[^0-9A-Za-z.\-]/g, '').slice(0, 20);
        OSES.forEach(function (o) { if (found[o.id]) return; var list = (r.assets || []).filter(function (a) { return o.re.test(String(a.name || '')) && /^https:\/\/github\.com\//.test(String(a.browser_download_url || '')); });
          list.sort(function (x, y) { return (/\.exe$/i.test(y.name) ? 1 : 0) - (/\.exe$/i.test(x.name) ? 1 : 0) || (/unsigned/i.test(x.name) ? 1 : 0) - (/unsigned/i.test(y.name) ? 1 : 0); });
          if (list[0]) found[o.id] = { name: String(list[0].name), url: String(list[0].browser_download_url), ver: v }; });
      });
    };
    var cached = lsGet('vx-dl-cache'); if (cached && cached.found) { found = cached.found; }
    draw();
    getJSON(RELS, 7000).then(function (rels) { found = {}; scan(rels); loaded = true; lsSet('vx-dl-cache', { t: Date.now(), found: found }); draw(); }).catch(function () { failed = true; loaded = true; draw(); });
  };

  /* explore: everything people published, who made it, and what is yours */
  var cache = null, CK = 'vx-explore-cache';
  var timeout = function (ms) { return new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, ms); }); };
  var getJSON = function (url, ms) { return Promise.race([fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }), timeout(ms || 8000)]); };
  var lsGet = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };
  /* games that live on people's own GitHub: found through the "vextra-games" topic, read from each repository's published games.json. No Vextra server is needed. */
  var fromGitHub = function () {
    var c = lsGet('vx-gh-cache'); if (c && c.t > Date.now() - 10 * 60e3 && c.sites) return Promise.resolve(c.sites);
    return getJSON('https://api.github.com/search/repositories?q=topic:vextra-games&sort=updated&per_page=30', 8000).then(function (r) {
      return Promise.all((r.items || []).slice(0, 30).map(function (repo) {
        var own = String((repo.owner && repo.owner.login) || ''), name = String(repo.name || '');
        if (!/^[A-Za-z0-9-]{1,39}$/.test(own) || !/^[A-Za-z0-9._-]{1,100}$/.test(name)) return [];
        var root = 'https://' + own.toLowerCase() + '.github.io/' + (name.toLowerCase() === own.toLowerCase() + '.github.io' ? '' : name + '/');
        return getJSON(root + 'games.json', 6000).then(function (j) {
          return (Array.isArray(j.games) ? j.games : []).filter(function (g) { return g && /^[a-z0-9][a-z0-9._-]{0,48}$/.test(String(g.slug || '')); }).map(function (g) {
            var by = /^[A-Za-z0-9_.-]{1,40}$/.test(String(g.vextraUser || '')) ? String(g.vextraUser) : own;
            return { user: by.toLowerCase(), displayName: by, slug: g.slug, kind: 'game', title: String(g.title || g.slug).slice(0, 80), url: root + g.slug + '/', updated: Number(g.updated) || 0, source: 'github' };
          });
        }).catch(function () { return []; });
      }));
    }).then(function (lists) { var all = [].concat.apply([], lists).sort(function (a, b) { return b.updated - a.updated; }); lsSet('vx-gh-cache', { t: Date.now(), sites: all }); return all; });
  };
  var withCreators = function (sites) {
    var m = {}; sites.forEach(function (x) { var c = m[x.user] || (m[x.user] = { user: x.user, displayName: x.displayName || x.user, items: 0 }); c.items++; });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.count - a.count; });
  };
  var serverUsable = function () {
    if (!cfg.serverUrl) return false;
    /* a secure page (GitHub Pages) cannot call a plain-http server – except http://localhost, which browsers allow (it is the visitor's own computer) */
    if (location.protocol === 'https:' && !/^https:/i.test(cfg.serverUrl) && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(cfg.serverUrl)) return false;
    return true;
  };
  /* Always answers. Order: the server (fresh) → what the server said last time → games found on GitHub. j.note says which one you are looking at. */
  W.load = function () {
    if (cache) return cache;
    var gh = function (note) { return fromGitHub().then(function (sites) { return { sites: sites, creators: withCreators(sites), me: '', offline: true, note: note }; }).catch(function () { return null; }); };
    var viaServer = serverUsable() ? Promise.race([api('GET', '/api/explore'), timeout(10000)]).then(function (j) { lsSet(CK, { t: Date.now(), sites: j.sites || [], creators: j.creators || [] }); return j; }) : Promise.reject(new Error('no server'));
    cache = viaServer.catch(function (e) {
      if (e && e.status === 401) { setToken(''); }
      var old = lsGet(CK);
      return gh('Showing games found on GitHub.').then(function (g) {
        var have = (old && old.sites) || [];
        if (g && g.sites.length) { var seen = {}; have.forEach(function (x) { seen[x.url] = 1; }); g.sites.forEach(function (x) { if (!seen[x.url]) have.push(x); }); }
        if (have.length) return { sites: have, creators: withCreators(have), me: '', offline: true, note: cfg.serverUrl ? 'Showing the latest list we could load. Sign-in and live updates are paused – try again in a moment.' : 'Showing games found on GitHub.' };
        return { sites: [], creators: [], me: '', offline: true, empty: true, note: '' };
      });
    });
    return cache;
  };
  var card = function (x, me) {
    var u = /^https:\/\//i.test(x.url || '') || /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(x.url || '') ? x.url : '#', mine = me && x.user === me;
    return '<a class="card item" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer"><div class="thumb ' + (x.kind === 'game' ? 'g' : 's') + '" aria-hidden="true">' + (x.kind === 'game' ? '🎮' : '🌐') + '</div><div><h3>' + esc(x.title || x.slug) + '</h3><p>by ' + esc(x.displayName || x.user) + (mine ? ' <span class="tag you">You</span>' : '') + '</p><p class="meta">' + (x.kind === 'game' ? 'Game' : 'Website') + (x.source === 'github' ? ' · hosted on GitHub' : '') + (x.updated ? ' · ' + new Date(x.updated).toLocaleDateString() : '') + '</p></div></a>';
  };
  W.explore = function (box, opt) {
    opt = opt || {}; box.innerHTML = '<p class="sub">Loading…</p>';
    W.load().then(function (j) {
      var all = j.sites || [], me = j.me, kind = 'all', who = opt.user || '', q = '';
      var note = j.note ? '<p class="sub" role="status">' + esc(j.note) + ' <button class="btn small" data-retry>Refresh</button></p>' : '';
      var wireRetry = function () { var r = box.querySelector('[data-retry]'); if (r) r.onclick = function () { cache = null; W.explore(box, opt); }; };
      if (opt.limit) { box.innerHTML = '<div class="grid">' + (all.slice(0, opt.limit).map(function (x) { return card(x, me); }).join('') || '<div class="card"><p>Nothing here yet – be the first to share something from the Studio.</p></div>') + '</div>'; return; }
      var chips = [['all', 'Everything'], ['game', 'Games'], ['site', 'Websites']].concat(me ? [['mine', 'My creations']] : []).concat([['people', 'People']]);
      var draw = function () {
        var list = all.filter(function (x) { return (kind === 'all' || kind === 'people' || (kind === 'mine' ? x.user === me : x.kind === kind)) && (!who || x.user === who) && (!q || (x.title + ' ' + x.user + ' ' + (x.displayName || '')).toLowerCase().indexOf(q) >= 0); });
        var head = '<div class="toolbar"><div class="chips" role="group" aria-label="Show">' + chips.map(function (k) { return '<button class="btn" aria-pressed="' + (kind === k[0]) + '" data-k="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div><input type="search" id="q" placeholder="Search" aria-label="Search" value="' + esc(q) + '"></div>' +
          (who ? '<p class="sub">Showing creations by <b>' + esc(who) + '</b> · <button class="btn" data-clear>Show everyone</button></p>' : '');
        var body;
        if (kind === 'people') {
          var cs = (j.creators || []).filter(function (c) { return !q || (c.user + ' ' + c.displayName).toLowerCase().indexOf(q) >= 0; });
          body = '<div class="grid">' + (cs.map(function (c) { return '<button class="card person" data-user="' + esc(c.user) + '"><div class="avatar" aria-hidden="true" data-pic="' + (c.avatar ? '1' : '') + '" data-u="' + esc(c.user) + '">' + esc((c.displayName || c.user).charAt(0).toUpperCase()) + '</div><div><h3>' + esc(c.displayName) + (c.user === me ? ' <span class="tag you">You</span>' : '') + '</h3><p>@' + esc(c.user) + ' · ' + c.items + ' creation' + (c.items === 1 ? '' : 's') + '</p></div></button>'; }).join('') || '<div class="card"><p>No creators yet.</p></div>') + '</div><p class="sub" style="margin-top:12px">People appear here once they have published something.</p>';
        } else body = '<div class="grid">' + (list.map(function (x) { return card(x, me); }).join('') || '<div class="card"><p>' + (kind === 'mine' ? 'You have not published anything yet. Open the Studio and use Cloud ▸ Publish.' : 'Nothing found.') + '</p></div>') + '</div>';
        box.innerHTML = note + head + body;
        box.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { kind = b.getAttribute('data-k'); who = ''; draw(); }; });
        box.querySelectorAll('[data-user]').forEach(function (b) { b.onclick = function () { who = b.getAttribute('data-user'); kind = 'all'; draw(); window.scrollTo(0, 0); }; });
        box.querySelectorAll('.avatar[data-pic="1"]').forEach(function (d) { loadAvatar(d, d.getAttribute('data-u'), '1'); });
        wireRetry(); var c = box.querySelector('[data-clear]'); if (c) c.onclick = function () { who = ''; draw(); };
        var qi = box.querySelector('#q'); qi.oninput = function () { q = qi.value.trim().toLowerCase(); var pos = qi.selectionStart; draw(); var n = box.querySelector('#q'); n.focus(); n.setSelectionRange(pos, pos); };
      };
      draw();
    }).catch(function () { box.innerHTML = '<div class="card"><h3>Nothing to show right now</h3><p>The list could not be loaded. Check your connection and try again.</p><p><button class="btn small" data-retry>Try again</button></p></div>'; var r = box.querySelector('[data-retry]'); if (r) r.onclick = function () { cache = null; W.explore(box, opt); }; });
  };
  W.stats = function (done) { W.load().then(function (j) { done({ creators: (j.creators || []).length, items: (j.sites || []).length, games: (j.sites || []).filter(function (x) { return x.kind === 'game'; }).length }); }).catch(function () { done(null); }); };

  /* account page: your profile as the app has it (read-only here). Accounts are created and edited in the app; names are unique across Vextra. */
  W.account = function (root) {
    root.textContent = '';
    var card = function (nodes) { var c = document.createElement('div'); c.className = 'card'; c.style.cssText = 'max-width:520px;margin:30px auto;text-align:center'; nodes.forEach(function (n) { c.appendChild(n); }); root.appendChild(c); return c; };
    var t = function (tag, text, cls) { var n = document.createElement(tag); if (cls) n.className = cls; n.textContent = text; return n; };
    var linkBtn = function (text, href, primary) { var a = document.createElement('a'); a.className = 'btn' + (primary ? ' primary' : ''); a.setAttribute('href', href); a.textContent = text; return a; };
    var signedOut = function (note) { card([t('h2', 'Sign in from the app'), t('p', note || 'Accounts are made in the Vextra Studio app. Every username is unique across Vextra, so nobody can take yours. Open this website from the app (Cloud → Open website) and you are signed in here with the same name and picture.'), linkBtn('Get the app', BASE + '#download', true)]); };
    if (!cfg.serverUrl) return signedOut('This website is not connected to a Vextra server yet. Open it from the app (Cloud → Open website) to sync your account.');
    if (!token()) return signedOut();
    api('GET', '/api/me').then(function (j) {
      var u = j.user || {}; var av = avatarNode(u.username, u.avatar, u.displayName || u.username, 'lg'); av.style.margin = '0 auto 10px';
      var out = document.createElement('button'); out.type = 'button'; out.className = 'btn'; out.textContent = 'Sign out of this browser'; out.onclick = function () { api('POST', '/api/logout').catch(function () {}).then(function () { setToken(''); location.href = BASE; }); };
      card([av, t('h2', u.displayName || u.username || 'Account'), t('p', '@' + (u.username || ''), 'sub'), t('p', 'Synced from the app. Change your name or picture there and it updates here.'), linkBtn('Explore', BASE + 'explore/', true), document.createTextNode(' '), out]);
    }).catch(function (e) { if (e && e.status === 401) { setToken(''); signedOut('Your session ended. Open the website from the app again.'); } else signedOut('The account server could not be reached. Try again in a moment.'); });
  };
})();
