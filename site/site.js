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
  /* the list of everything a repository published (games and websites): catalog.json, or games.json in repositories that were not published again yet → array */
  var getCatalog = function (root, ms) { return getJSON(root + 'catalog.json', ms).catch(function () { return getJSON(root + 'games.json', ms); }).then(function (j) { return Array.isArray(j.items) ? j.items : Array.isArray(j.games) ? j.games : []; }); };
  var lsGet = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };
  /* games that live on people's own GitHub: found through the "vextra-games" topic, read from each repository's published catalog.json. No Vextra server is needed. */
  var fromGitHub = function () {
    var c = lsGet('vx-gh-cache'); if (c && c.t > Date.now() - 10 * 60e3 && c.sites) return Promise.resolve(c.sites);
    return getJSON('https://api.github.com/search/repositories?q=topic:vextra-games&sort=updated&per_page=30', 8000).then(function (r) {
      return Promise.all((r.items || []).slice(0, 30).map(function (repo) {
        var own = String((repo.owner && repo.owner.login) || ''), name = String(repo.name || '');
        if (!/^[A-Za-z0-9-]{1,39}$/.test(own) || !/^[A-Za-z0-9._-]{1,100}$/.test(name)) return [];
        var root = 'https://' + own.toLowerCase() + '.github.io/' + (name.toLowerCase() === own.toLowerCase() + '.github.io' ? '' : name + '/');
        return getCatalog(root, 6000).then(function (list) {
          return list.filter(function (g) { return g && /^[a-z0-9][a-z0-9._-]{0,48}$/.test(String(g.slug || '')); }).map(function (g) {
            var by = /^[A-Za-z0-9_.-]{1,40}$/.test(String(g.vextraUser || '')) ? String(g.vextraUser) : own;
            var gid = /^[a-z0-9]{8,16}$/.test(String(g.id || '')) ? String(g.id) : '', dn = String(g.authorName || '').trim().slice(0, 40);
            return { user: by.toLowerCase(), displayName: dn || by, slug: g.slug, kind: g.kind === 'site' ? 'site' : 'game', title: String(g.title || g.slug).trim().slice(0, 80), url: root + g.slug + '/', updated: Number(g.updated) || 0, source: 'github', tags: (Array.isArray(g.tags) ? g.tags : []).map(function (t) { return String(t).toLowerCase(); }).filter(function (t) { return /^[a-z0-9][a-z0-9 _-]{0,23}$/.test(t); }).slice(0, 8), share: gid ? own.toLowerCase() + '/' + (name === 'vextrastudio-libs' || name === 'vextra-games' ? '' : name + '/') + gid : '' };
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
    var viaServer = serverUsable() ? Promise.race([api('GET', '/api/explore'), timeout(10000)]).then(function (j) { return addShares(j.sites || []).then(function (sites) { j.sites = sites; lsSet(CK, { t: Date.now(), sites: j.sites || [], creators: j.creators || [] }); return j; }); }) : Promise.reject(new Error('no server'));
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
  /* Items the Vextra server lists as "hosted on GitHub" only know the page address. Their short id lives in the catalog.json of the repository, so it is read from there (once per repository) and the card links to ?g=owner/id. Never fails: a card without an id keeps the long link. */
  var addShares = function (sites) {
    var roots = {}; (sites || []).forEach(function (x) { if (x && x.source === 'github' && !x.share && /^https:\/\//i.test(x.url || '')) { var m = /^(https:\/\/([a-z0-9-]+)\.github\.io\/(?:([A-Za-z0-9._-]+)\/)?)([A-Za-z0-9._-]+)\/?$/i.exec(x.url); if (m) { var k = m[1]; (roots[k] = roots[k] || { root: k, owner: m[2].toLowerCase(), repo: m[3] || '', items: [] }).items.push({ x: x, slug: m[4] }); } } });
    return Promise.all(Object.keys(roots).slice(0, 12).map(function (k) {
      var r = roots[k]; if (!r.repo) return null;
      return getCatalog(r.root, 6000).then(function (list) { var by = {}; list.forEach(function (g) { if (g && /^[a-z0-9]{8,16}$/.test(String(g.id || ''))) by[g.slug] = g.id; }); r.items.forEach(function (it) { var id = by[it.slug]; if (id) it.x.share = r.owner + '/' + (r.repo === 'vextrastudio-libs' || r.repo === 'vextra-games' ? '' : r.repo + '/') + id; }); }).catch(function () {});
    })).then(function () { return sites; }, function () { return sites; });
  };
  var card = function (x, me) {
    var ext = x.source === 'github' && /^https:\/\//i.test(x.url || ''), onSite = ext || (x.source !== 'github' && serverUsable() && x.slug), u = ext ? (x.share ? BASE + 'play/?g=' + x.share : BASE + 'play/?src=' + encodeURIComponent(x.url)) : onSite ? playHref(x) : (/^https:\/\//i.test(x.url || '') || /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(x.url || '') ? x.url : '#'), mine = me && x.user === me;
    return '<a class="card item" href="' + esc(u) + '"' + (onSite ? '' : ' target="_blank" rel="noopener noreferrer"') + '><div class="thumb ' + (x.kind === 'game' ? 'g' : 's') + '" aria-hidden="true">' + (x.kind === 'game' ? '🎮' : '🌐') + '</div><div><h3>' + esc(x.title || x.slug) + '</h3><p>by ' + esc(x.displayName || x.user) + (mine ? ' <span class="tag you">You</span>' : '') + '</p><p class="meta">' + (x.kind === 'game' ? 'Game' : 'Website') + (x.source === 'github' ? ' · hosted on GitHub' : '') + (x.updated ? ' · ' + new Date(x.updated).toLocaleDateString() : '') + (x.likes ? ' · 👍 ' + x.likes : '') + (x.plays ? ' · ' + x.plays + ' plays' : '') + '</p>' + ((x.tags || []).length ? '<p class="meta">' + x.tags.slice(0, 4).map(function (g) { return '#' + esc(g); }).join(' ') + '</p>' : '') + '</div></a>';
  };
  W.explore = function (box, opt) {
    opt = opt || {}; box.innerHTML = '<p class="sub">Loading…</p>';
    W.load().then(function (j) {
      var qs = new URLSearchParams(location.search), all = j.sites || [], me = j.me, kind = 'all', who = opt.user || (/^[a-z0-9_.-]{1,40}$/i.test(qs.get('user') || '') ? qs.get('user').toLowerCase() : ''), tag = (qs.get('tag') || '').toLowerCase().slice(0, 24), q = '';
      var note = j.note ? '<p class="sub" role="status">' + esc(j.note) + ' <button class="btn small" data-retry>Refresh</button></p>' : '';
      var wireRetry = function () { var r = box.querySelector('[data-retry]'); if (r) r.onclick = function () { cache = null; W.explore(box, opt); }; };
      if (opt.limit) { box.innerHTML = '<div class="grid">' + (all.filter(function (x) { return !opt.user || x.user === String(opt.user).toLowerCase(); }).slice(0, opt.limit).map(function (x) { return card(x, me); }).join('') || '<div class="card"><p>Nothing here yet – be the first to share something from the Studio.</p></div>') + '</div>'; return; }
      var chips = [['all', 'Everything'], ['game', 'Games'], ['site', 'Websites']].concat(me ? [['mine', 'My creations']] : []).concat([['people', 'People']]);
      var draw = function () {
        var list = all.filter(function (x) { return (kind === 'all' || kind === 'people' || (kind === 'mine' ? x.user === me : x.kind === kind)) && (!who || x.user === who) && (!tag || (x.tags || []).indexOf(tag) >= 0) && (!q || (x.title + ' ' + x.user + ' ' + (x.displayName || '')).toLowerCase().indexOf(q) >= 0); });
        var head = '<div class="toolbar"><div class="chips" role="group" aria-label="Show">' + chips.map(function (k) { return '<button class="btn" aria-pressed="' + (kind === k[0]) + '" data-k="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div><input type="search" id="q" placeholder="Search" aria-label="Search" value="' + esc(q) + '"></div>' +
          (who ? '<p class="sub">Showing creations by <b>' + esc(who) + '</b> · <button class="btn" data-clear>Show everyone</button></p>' : '') + (tag ? '<p class="sub">Tagged <b>#' + esc(tag) + '</b> · <button class="btn" data-cleartag>Clear tag</button></p>' : '');
        var body;
        if (kind === 'people') {
          var cs = (j.creators || []).filter(function (c) { return !q || (c.user + ' ' + c.displayName).toLowerCase().indexOf(q) >= 0; });
          body = '<div class="grid">' + (cs.map(function (c) { return '<button class="card person" data-user="' + esc(c.user) + '"><div class="avatar" aria-hidden="true" data-pic="' + (c.avatar ? '1' : '') + '" data-u="' + esc(c.user) + '">' + esc((c.displayName || c.user).charAt(0).toUpperCase()) + '</div><div><h3>' + esc(c.displayName) + (c.user === me ? ' <span class="tag you">You</span>' : '') + '</h3><p>@' + esc(c.user) + ' · ' + c.items + ' creation' + (c.items === 1 ? '' : 's') + '</p></div></button>'; }).join('') || '<div class="card"><p>No creators yet.</p></div>') + '</div><p class="sub" style="margin-top:12px">People appear here once they have published something.</p>';
        } else body = '<div class="grid">' + (list.map(function (x) { return card(x, me); }).join('') || '<div class="card"><p>' + (kind === 'mine' ? 'You have not published anything yet. Open the Studio and use Cloud ▸ Publish.' : 'Nothing found.') + '</p></div>') + '</div>';
        box.innerHTML = note + head + body + '<form class="card" id="openlink" style="margin-top:18px"><h3>Open a published link</h3><p class="sub">Paste the address of a game or site hosted anywhere (for example on GitHub Pages) to play it here.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><input type="url" id="olurl" placeholder="https://you.github.io/vextrastudio-libs/my-game/" aria-label="Address of a published game or site" style="flex:1;min-width:220px" required><button class="btn primary" type="submit">Open</button></div></form>';
        var olf = box.querySelector('#openlink'); if (olf) olf.onsubmit = function (e) { e.preventDefault(); var v = box.querySelector('#olurl').value.trim(); if (/^https:\/\//i.test(v)) location.href = BASE + 'play/?src=' + encodeURIComponent(v); else box.querySelector('#olurl').setCustomValidity('Use an https:// address'); };
        box.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { kind = b.getAttribute('data-k'); who = ''; draw(); }; });
        box.querySelectorAll('[data-user]').forEach(function (b) { b.onclick = function () { who = b.getAttribute('data-user'); kind = 'all'; draw(); window.scrollTo(0, 0); }; });
        box.querySelectorAll('.avatar[data-pic="1"]').forEach(function (d) { loadAvatar(d, d.getAttribute('data-u'), '1'); });
        wireRetry(); var c = box.querySelector('[data-clear]'); if (c) c.onclick = function () { who = ''; draw(); }; var ct = box.querySelector('[data-cleartag]'); if (ct) ct.onclick = function () { tag = ''; draw(); };
        var qi = box.querySelector('#q'); qi.oninput = function () { q = qi.value.trim().toLowerCase(); var pos = qi.selectionStart; draw(); var n = box.querySelector('#q'); n.focus(); n.setSelectionRange(pos, pos); };
      };
      draw();
    }).catch(function () { box.innerHTML = '<div class="card"><h3>Nothing to show right now</h3><p>The list could not be loaded. Check your connection and try again.</p><p><button class="btn small" data-retry>Try again</button></p></div>'; var r = box.querySelector('[data-retry]'); if (r) r.onclick = function () { cache = null; W.explore(box, opt); }; });
  };
  W.stats = function (done) { W.load().then(function (j) { done({ creators: (j.creators || []).length, items: (j.sites || []).length, games: (j.sites || []).filter(function (x) { return x.kind === 'game'; }).length }); }).catch(function () { done(null); }); };

    /* ---------- play page: the game in a frame on this site + everything its manifest.json says (description, tags, version, updated) and the social bits ---------- */
  /* tiny Markdown → HTML. Everything is escaped first; only these shapes come back: headings, **bold**, *italic*, `code`, fenced code blocks, tables, links (http/https/mailto only), lists, quotes, rules, paragraphs. No pictures, no raw HTML. */
  var EMOJI = {}; 'smile 😄|grin 😁|joy 😂|laughing 😆|wink 😉|blush 😊|heart_eyes 😍|sunglasses 😎|thinking 🤔|neutral_face 😐|cry 😢|sob 😭|angry 😠|scream 😱|sleeping 😴|tada 🎉|confetti_ball 🎊|party 🥳|+1 👍|thumbsup 👍|-1 👎|thumbsdown 👎|clap 👏|wave 👋|pray 🙏|muscle 💪|ok_hand 👌|point_right 👉|eyes 👀|heart ❤️|broken_heart 💔|star ⭐|sparkles ✨|fire 🔥|zap ⚡|boom 💥|rocket 🚀|bulb 💡|warning ⚠️|x ❌|white_check_mark ✅|heavy_check_mark ✔️|question ❓|exclamation ❗|info ℹ️|lock 🔒|key 🔑|bell 🔔|bug 🐛|gear ⚙️|wrench 🔧|hammer 🔨|package 📦|memo 📝|book 📖|books 📚|bookmark 🔖|link 🔗|paperclip 📎|pushpin 📌|calendar 📅|clock 🕒|hourglass ⏳|mag 🔍|chart_with_upwards_trend 📈|computer 💻|iphone 📱|video_game 🎮|joystick 🕹️|game_die 🎲|trophy 🏆|medal 🏅|crown 👑|gem 💎|art 🎨|musical_note 🎵|notes 🎶|microphone 🎤|headphones 🎧|guitar 🎸|camera 📷|movie_camera 🎥|globe_with_meridians 🌐|earth_africa 🌍|sunny ☀️|cloud ☁️|rainbow 🌈|snowflake ❄️|droplet 💧|seedling 🌱|tree 🌳|cat 🐱|dog 🐶|fox 🦊|unicorn 🦄|robot 🤖|ghost 👻|skull 💀|alien 👾|pizza 🍕|coffee ☕|cake 🍰|apple 🍎|sword ⚔️|shield 🛡️|bomb 💣|dart 🎯|flag 🏁|checkered_flag 🏁|house 🏠|car 🚗|airplane ✈️|ship 🚢|arrow_right ➡️|arrow_left ⬅️|arrow_up ⬆️|arrow_down ⬇️|100 💯|hundred 💯|poop 💩|zzz 💤'.split('|').forEach(function (p) { var k = p.indexOf(' '); EMOJI[p.slice(0, k)] = p.slice(k + 1); });
  var textOnly = function (t, fn) { return t.split(/(<[^>]+>)/).map(function (x, k, a) { return k % 2 || (/^https?:/.test(x) && /^<a /.test(a[k - 1] || '')) ? x : fn(x); }).join(''); };
  var cleanId = function (x) { return String(x).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, ''); };
  var md = function (src) {
    var fn = { defs: {}, order: [] }, P = 'user-content-';
    var inline = function (t) {
      var codes = []; t = String(t).replace(/`([^`]+)`/g, function (m, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
      t = esc(t);
      t = t.replace(/\[\^([^\]\s]+)\]/g, function (m, k) { if (!Object.prototype.hasOwnProperty.call(fn.defs, k)) return m; var n = fn.order.indexOf(k) + 1; if (!n) n = fn.order.push(k); var id = cleanId(k) || String(n); return '<sup class="fnref"><a href="#' + P + 'fn-' + id + '" id="' + P + 'fnref-' + id + '">' + n + '</a></sup>'; });
      t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/~~([^~]+)~~/g, '<s>$1</s>');
      t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, a, u) { u = u.replace(/&amp;/g, '&'); if (/^#[A-Za-z][\w-]*$/.test(u)) return '<a href="#' + P + esc(u.slice(1)) + '">' + a + '</a>'; return /^(https?:\/\/|mailto:)/i.test(u) ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer nofollow">' + a + '</a>' : a; });
      t = textOnly(t, function (x) {
        return x.replace(/==([^=\s](?:[^=]*[^=\s])?)==/g, '<mark>$1</mark>').replace(/(^|[^~])~([^~\s/]+)~(?!~)/g, '$1<sub>$2</sub>').replace(/\^([^^\s]+)\^/g, '<sup>$1</sup>')
          .replace(/:([a-z0-9_+-]+):/g, function (m, n) { return Object.prototype.hasOwnProperty.call(EMOJI, n) ? EMOJI[n] : m; });
      });
      return t.replace(/\u0000(\d+)\u0000/g, function (m, i) { return '<code>' + esc(codes[+i]) + '</code>'; });
    };
    var out = [], list = null, para = [], seen = {}, flush = function () { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } }, closeList = function () { if (list) { out.push('</' + list + '>'); list = null; } };
    var raw = String(src || '').replace(/\r/g, '').split('\n'), lines = [], fence = false;
    for (var q = 0; q < raw.length; q++) { /* [^note]: text – collected first (indented lines continue it) */
      if (/^\s{0,3}(```|~~~)/.test(raw[q])) fence = !fence;
      var d = !fence && /^\[\^([^\]\s]+)\]:\s*(.*)$/.exec(raw[q]);
      if (d) { var text = d[2]; while (q + 1 < raw.length && /^( {2,}|\t)\S/.test(raw[q + 1])) text += ' ' + raw[++q].trim(); fn.defs[d[1]] = text; } else lines.push(raw[q]);
    }
    var fenceOn = false, codeBuf = [], tbl = null, skip = false, SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/;
    var cells = function (l) { return l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); }); };
    var endTable = function () { if (!tbl) return; out.push('<div class="tbl"><table><thead><tr>' + tbl.head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + tbl.rows.map(function (r) { return '<tr>' + tbl.head.map(function (x, k) { return '<td>' + inline(r[k] || '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>'); tbl = null; };
    lines.forEach(function (line, idx) {
      var m;
      if (skip) { skip = false; return; }
      if (/^\s{0,3}(```|~~~)/.test(line)) { /* fenced code: shown as it is (escaped), never interpreted */
        if (!fenceOn) { flush(); closeList(); endTable(); fenceOn = true; codeBuf = []; } else { out.push('<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>'); fenceOn = false; }
        return;
      }
      if (fenceOn) { codeBuf.push(line); return; }
      if (tbl) { if (line.indexOf('|') >= 0 && line.trim()) { tbl.rows.push(cells(line)); return; } endTable(); }
      if (line.indexOf('|') >= 0 && SEP.test(lines[idx + 1] || '')) { flush(); closeList(); tbl = { head: cells(line), rows: [] }; skip = true; return; }
      if (!line.trim()) { flush(); closeList(); return; }
      if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) {
        flush(); closeList(); var n = Math.min(6, m[1].length + 2), txt = m[2].replace(/\s*#+\s*$/, ''), cm = /\s*\{#([A-Za-z][A-Za-z0-9_-]*)\}$/.exec(txt), id = '';
        if (cm) { txt = txt.slice(0, cm.index); id = cm[1]; if (seen[id]) id = ''; else seen[id] = 1; }
        out.push('<h' + n + (id ? ' id="' + P + id + '"' : '') + '>' + inline(txt) + '</h' + n + '>'); return;
      }
      if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) { flush(); closeList(); out.push('<hr>'); return; }
      if ((m = /^ {0,3}:\s+(.*)$/.exec(line)) && (para.length || list === 'dl')) { /* definition list: Term, then ": meaning" */
        if (para.length) { var term = para.pop(); flush(); if (list !== 'dl') { closeList(); out.push('<dl>'); list = 'dl'; } out.push('<dt>' + inline(term) + '</dt>'); }
        out.push('<dd>' + inline(m[1]) + '</dd>'); return;
      }
      if ((m = /^\s*[-*+]\s+(.*)$/.exec(line))) { flush(); if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inline(m[1]) + '</li>'); return; }
      if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) { flush(); if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inline(m[1]) + '</li>'); return; }
      if ((m = /^>\s?(.*)$/.exec(line))) { flush(); closeList(); out.push('<blockquote>' + inline(m[1]) + '</blockquote>'); return; }
      if (list !== 'dl') closeList(); para.push(line.trim());
    });
    if (fenceOn) out.push('<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>');
    flush(); closeList(); endTable();
    if (fn.order.length) {
      var items = fn.order.map(function (k) { var id = cleanId(k) || String(fn.order.indexOf(k) + 1); return '<li id="' + P + 'fn-' + id + '">' + inline(fn.defs[k]) + ' <a href="#' + P + 'fnref-' + id + '" class="fn-back" aria-label="Back to the text">↩</a></li>'; });
      out.push('<section class="footnotes"><hr><ol>' + items.join('') + '</ol></section>');
    }
    return out.join('\n');
  };
  W.markdown = md;
  var ago = function (t) {
    var s = Math.max(0, (Date.now() - t) / 1000); if (s < 90) return 'just now'; var m = s / 60; if (m < 90) return Math.round(m) + ' minutes ago'; var h = m / 60; if (h < 36) return Math.round(h) + ' hours ago'; var d = h / 24; if (d < 45) return Math.round(d) + ' days ago'; var mo = d / 30; if (mo < 18) return Math.round(mo) + ' months ago'; return Math.round(d / 365) + ' years ago';
  };
  /* game / site wording, so a message about a site never says "game" (and the other way round). "" = not known yet. */
  var noun = function (k) { return k === 'site' ? 'site' : k === 'game' ? 'game' : 'game or site'; };
  var label = function (k) { return k === 'site' ? 'Website' : k === 'game' ? 'Game' : 'Page'; };
  var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
  /* ids made by Vextra Studio 4.9.22+ have 11 characters and start with g (game) or s (site); older ids have 10 and say nothing about what they open */
  var idKind = function (code) { var m = /\/([a-z0-9]{8,16})$/.exec(String(code || '')), id = m ? m[1] : ''; return id.length === 11 && id.charAt(0) === 's' ? 'site' : id.length === 11 && id.charAt(0) === 'g' ? 'game' : ''; };
  var safeFrame = function (u) { return /^https:\/\//i.test(u || '') || /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(u || ''); };
  var playHref = function (x) { return BASE + 'play/?u=' + encodeURIComponent(x.user) + '&s=' + encodeURIComponent(x.slug); };
  var tagLink = function (tg) { return '<a class="tag" href="' + esc(BASE + 'explore/?tag=' + encodeURIComponent(tg)) + '">#' + esc(tg) + '</a>'; };
  /* a short link  owner/id  (or owner/repo/id)  →  the page's address, through the catalog.json that GitHub publishing keeps in the repository. Nothing is stored on this website, and an id never repeats inside one owner. */
  var resolveId = function (code) {
    var m = /^([A-Za-z0-9-]{1,39})\/(?:([A-Za-z0-9._-]{1,100})\/)?([a-z0-9]{8,16})$/.exec(String(code || '').trim()); if (!m) return Promise.reject({ status: 400 });
    var owner = m[1].toLowerCase(), repos = m[2] ? [m[2]] : ['vextrastudio-libs', 'vextra-games'], id = m[3], i = 0;
    var next = function () {
      if (i >= repos.length) return Promise.reject({ status: 404 });
      var root = 'https://' + owner + '.github.io/' + repos[i++] + '/';
      return getCatalog(root, 6000).then(function (list) {
        var hit = list.filter(function (x) { return x && x.id === id && /^[a-z0-9][a-z0-9._-]{0,48}$/.test(String(x.slug || '')); })[0];
        if (!hit) throw new Error('no match'); return { url: root + hit.slug + '/', kind: hit.kind === 'site' ? 'site' : hit.kind === 'game' ? 'game' : '' };
      }).catch(next);
    };
    return next();
  };
  /* a page that is not on a Vextra server: its own manifest.json (or the vextra.json GitHub publishing writes) tells the story. Everything read from it is untrusted: trimmed, pattern-checked, escaped later. */
  var loadExternal = function (src, knownKind) {
    var u; try { u = new URL(src); } catch (e) { return Promise.reject({ status: 400 }); }
    if (u.protocol !== 'https:' || u.username || u.password || (u.origin === location.origin && (u.pathname + '/').indexOf(new URL(BASE, location.href).pathname) === 0)) return Promise.reject({ status: 400 }); /* never the website's own pages (this site's folder); other folders on the same host, like your own vextra-games repository, are fine */
    var base = u.origin + u.pathname.replace(/[^/]*$/, ''), parent = base.replace(/[^/]+\/$/, ''), segs = base.replace(u.origin, '').split('/').filter(Boolean), host = u.hostname;
    var ghOwner = /^([a-z0-9-]+)\.github\.io$/i.exec(host), when = function (v) { var t = typeof v === 'number' ? v : Date.parse(String(v || '')); return isFinite(t) && t > 0 ? t : 0; };
    var is404 = function (e) { return !!e && /^http 404$/.test(e.message || ''); }, miss = 0;
    return getJSON(base + 'manifest.json', 6000).then(function (m) { if (!m || m.format !== 'vextra-manifest') throw new Error('not ours'); return m; })
      .catch(function (e) { if (is404(e)) miss++; return getJSON(base + 'vextra.json', 6000); }).catch(function (e) { if (is404(e)) miss++; return {}; }).then(function (m) {
        m = m && typeof m === 'object' ? m : {};
        var by = String(m.vextraUser || m.author || (ghOwner ? ghOwner[1] : host)).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40) || host;
        var nm = String(m.authorName || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 40), pic = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(String(m.authorAvatar || '')) && String(m.authorAvatar).length <= 40000 ? String(m.authorAvatar) : '';
        var tags = (Array.isArray(m.tags) ? m.tags : []).map(function (t) { return String(t).toLowerCase(); }).filter(function (t) { return /^[a-z0-9][a-z0-9 _-]{0,23}$/.test(t); }).slice(0, 8);
        var x = { external: true, source: ghOwner ? 'github' : 'web', url: u.href, host: host, user: by.toLowerCase(), slug: segs[segs.length - 1] || host, kind: m.kind === 'site' ? 'site' : m.kind === 'game' ? 'game' : (knownKind || ''), title: String(m.title || segs[segs.length - 1] || host).trim().slice(0, 80), description: String(m.description || '').trim().slice(0, 8000), tags: tags,
          version: /^[0-9A-Za-z.+-]{1,20}$/.test(String(m.version || '')) ? String(m.version) : '', updated: when(m.updated) || when(m.created), creator: { displayName: nm || by, avatarData: pic }, account: !!m.vextraUser, missing: !!ghOwner && miss >= 2, gid: '', share: '', more: [] };
        var rid = String(m.id || ''); if (ghOwner && /^[a-z0-9]{8,16}$/.test(rid) && segs.length === 2) x.share = ghOwner[1].toLowerCase() + '/' + (segs[0] === 'vextrastudio-libs' || segs[0] === 'vextra-games' ? '' : segs[0] + '/') + rid;
        if (!segs.length) return x;
        /* the catalogue next to it (GitHub publishing writes catalog.json) gives "More from this creator" without any server */
        return getCatalog(parent, 6000).then(function (list) {
          x.more = list.filter(function (g) { return g && /^[a-z0-9][a-z0-9._-]{0,48}$/.test(String(g.slug || '')) && g.slug !== segs[segs.length - 1]; }).slice(0, 12).map(function (g) { return { title: String(g.title || g.slug).slice(0, 80), kind: g.kind === 'site' ? 'site' : 'game', src: parent + g.slug + '/' }; });
          return x;
        }).catch(function () { return x; });
      });
  };
  W.play = function (box) {
    var q = new URLSearchParams(location.search), user = (q.get('u') || '').toLowerCase(), slug = (q.get('s') || '').toLowerCase(), src = q.get('src') || '', g = (q.get('g') || '').trim();
    var msg = function (title, text) { box.innerHTML = '<div class="card" style="max-width:560px;margin:30px auto;text-align:center"><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p><p><a class="btn primary" href="' + esc(BASE + 'explore/') + '">Explore games/sites</a></p></div>'; };
    var go = function (x) { return x.missing ? notFound(x) : draw(x); };
    var notFound = function (x) {
      document.title = 'Not found – Vextra Studio'; var n = noun(x.kind);
      box.innerHTML = '<div class="card" style="max-width:560px;margin:30px auto;text-align:center"><div style="font-size:48px" aria-hidden="true">' + (x.kind === 'site' ? '🌐' : x.kind === 'game' ? '🎮' : '🧭') + '</div><h2>This ' + esc(n) + ' is not published here</h2><p>It may have been unpublished or renamed, or it was published just now and GitHub is still building it (about a minute).</p><p><button class="btn primary" id="again">Check again</button> <a class="btn" href="' + esc(BASE + 'explore/') + '">Explore games/sites</a></p><p class="sub">' + esc(x.host + new URL(x.url).pathname) + '</p></div>';
      var b = box.querySelector('#again'); if (b) b.onclick = function () { location.reload(); };
    };
    if (g) {
      box.innerHTML = '<p class="sub">Loading…</p>';
      var hk = idKind(g), hn = noun(hk);
      return resolveId(g).then(function (found) { return loadExternal(found.url, found.kind || hk).then(function (x) { x.gid = g; return x; }); }).then(go, function (e) { if (e && e.status === 404) msg(hk ? cap(hn) + ' not found' : 'Link not found', 'This ' + hn + ' was unpublished, or the link is wrong. It may also have been published a moment ago – GitHub takes about a minute.'); else msg('Cannot open that link', 'The link is not valid, or GitHub could not be reached. Try again in a moment.'); });
    }
    if (src) { box.innerHTML = '<p class="sub">Loading…</p>'; return loadExternal(src).then(go, function () { msg('Cannot open that link', 'Use the full https:// address of a published game or site.'); }); }
    if (!/^[a-z0-9_.-]{1,40}$/.test(user) || !/^[a-z0-9][a-z0-9._-]{0,48}$/.test(slug)) return msg('Pick a game or site', 'Open a game or a site from Explore.');
    if (!serverUsable()) return msg('Not connected', 'This website is not connected to a Vextra server, so the page cannot be loaded.');
    box.innerHTML = '<p class="sub">Loading…</p>';
    api('GET', '/api/play/' + encodeURIComponent(user) + '/' + encodeURIComponent(slug)).then(draw).catch(function (e) { if (e && e.status === 404) msg('Not found', 'This game or site was unpublished, or the link is wrong.'); else msg('Could not load', 'The page could not be loaded. Check your connection and try again.'); });
    function draw(x) {
      document.title = (x.title || x.slug) + ' – Vextra Studio';
      var ex = !!x.external, c = x.creator || {}, me = x.me, mine = !ex && !!me && me === x.user, reaction = x.mine || 0, likes = x.likes || 0, dislikes = x.dislikes || 0, following = !!c.following, followers = c.followers || 0;
      var frameOk = safeFrame(x.url);
      box.innerHTML =
        '<div class="play-grid"><div class="play-main">' +
        '<div class="play-frame" id="pf">' + (frameOk ? '<iframe id="pframe" title="' + esc(x.title) + '" loading="lazy" referrerpolicy="no-referrer" allow="fullscreen; gamepad; autoplay; clipboard-write; accelerometer; gyroscope" allowfullscreen sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups allow-modals allow-downloads allow-orientation-lock allow-presentation"></iframe>' : '<div class="card"><p>This ' + esc(noun(x.kind)) + ' cannot be shown inside this page.</p></div>') + '</div>' +
        '<div class="play-bar"><button class="btn" id="pfs">⛶ Fullscreen</button><a class="btn" id="pnew" target="_blank" rel="noopener noreferrer">Open in a new tab</a><span class="sp"></span>' +
        (ex ? '' : '<button class="btn" id="plike" aria-pressed="false" title="Like"></button><button class="btn" id="pdis" aria-pressed="false" title="Dislike"></button>') +
        '<button class="btn" id="pcopy">🔗 Copy link</button><button class="btn" id="pshare" hidden>Share…</button></div>' +
        '<h1 class="play-title">' + esc(x.title || slug) + '</h1>' +
        '<p class="play-meta">' + esc(label(x.kind)) + (x.version ? ' · v' + esc(x.version) : '') + (x.updated ? ' · updated <time datetime="' + esc(new Date(x.updated).toISOString()) + '" title="' + esc(new Date(x.updated).toLocaleString()) + '">' + esc(ago(x.updated)) + '</time>' : '') + (ex ? ' · hosted on ' + esc(x.host) : ' · ' + (x.plays || 0) + ' play' + (x.plays === 1 ? '' : 's')) + '</p>' +
        ((x.tags || []).length ? '<p class="play-tags">' + x.tags.map(tagLink).join(' ') + '</p>' : '') +
        '<div class="play-desc">' + (x.description ? md(x.description) : '<p class="sub">The creator has not written a description for this ' + esc(noun(x.kind)) + ' yet.</p>') + '</div>' +
        '<p class="sub" id="pstatus" role="status"></p></div>' +
        '<aside class="play-side"><div class="card play-creator"><div id="pav"></div><div><h3>' + esc(c.displayName || x.user) + '</h3><p class="sub">' + (ex ? (x.account ? '@' + esc(x.user) : esc(x.host)) : '@' + esc(x.user) + ' · <span id="pfol">' + followers + '</span> follower' + (followers === 1 ? '' : 's')) + '</p></div></div>' +
        '<p>' + (ex ? '<span class="sub">Hosted by its creator, not by Vextra. Likes and follows need a Vextra server.</span>' : mine ? '<span class="sub">This is your ' + esc(noun(x.kind)) + '.</span>' : '<button class="btn primary" id="pfollow"></button>') + (ex && x.source !== 'github' ? '' : ' <a class="btn" href="' + esc(BASE + 'explore/?user=' + encodeURIComponent(x.user)) + '">All by ' + esc(c.displayName || x.user) + '</a>') + '</p>' +
        '<h3 class="play-h">More from ' + esc(c.displayName || x.user) + '</h3><div class="play-more" id="pmore"></div></aside></div>';
      var $ = function (s) { return box.querySelector(s); }, st = function (t) { $('#pstatus').textContent = t || ''; };
      var fr = $('#pframe'); if (fr) fr.setAttribute('src', x.url); var nw = $('#pnew'); if (safeFrame(x.url)) nw.setAttribute('href', x.url); else nw.hidden = true;
      var av = avatarNode(x.user, c.avatar, c.displayName || x.user, 'lg'); $('#pav').appendChild(av);
      if (c.avatarData) { var pim = new Image(); pim.alt = ''; pim.onload = function () { av.textContent = ''; av.appendChild(pim); }; pim.src = c.avatarData; }
      var drawReact = function () {
        if (ex) return; var l = $('#plike'), d = $('#pdis'); l.textContent = '👍 ' + likes; d.textContent = '👎 ' + dislikes; l.setAttribute('aria-pressed', String(reaction > 0)); d.setAttribute('aria-pressed', String(reaction < 0)); l.classList.toggle('on', reaction > 0); d.classList.toggle('on', reaction < 0);
      };
      var drawFollow = function () { if (ex) return; var f = $('#pfollow'); if (f) { f.textContent = following ? 'Following ✓' : 'Follow'; f.setAttribute('aria-pressed', String(following)); } $('#pfol').textContent = followers; };
      var needLogin = function () { st(token() ? 'Could not do that – try again in a moment.' : 'Sign in from the Vextra Studio app (Cloud ▸ Open website) to like games and follow people.'); };
      var react = function (v) {
        var nv = reaction === v ? 0 : v; api('POST', '/api/play/' + encodeURIComponent(x.user) + '/' + encodeURIComponent(x.slug) + '/react', { value: nv }).then(function (j) { reaction = j.mine || 0; likes = j.likes || 0; dislikes = j.dislikes || 0; drawReact(); st(''); }).catch(function (e) { if (e && e.status === 401) setToken(''); needLogin(); });
      };
      if (!ex) { $('#plike').onclick = function () { react(1); }; $('#pdis').onclick = function () { react(-1); }; }
      var fb = $('#pfollow'); if (fb) fb.onclick = function () { api('POST', '/api/follow/' + encodeURIComponent(x.user), { on: !following }).then(function (j) { following = !!j.following; followers = j.followers || 0; drawFollow(); st(''); }).catch(function (e) { if (e && e.status === 401) setToken(''); needLogin(); }); };
      drawReact(); drawFollow();
      var link = location.origin + location.pathname + (ex ? (x.gid || x.share ? '?g=' + (x.gid || x.share) : '?src=' + encodeURIComponent(x.url)) : '?u=' + encodeURIComponent(x.user) + '&s=' + encodeURIComponent(x.slug));
      $('#pcopy').onclick = function () { var done = function () { st('Link copied.'); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { st(link); }); else st(link); };
      if (navigator.share) { var sb = $('#pshare'); sb.hidden = false; sb.onclick = function () { navigator.share({ title: x.title, text: (x.kind === 'site' ? 'Visit ' : x.kind === 'game' ? 'Play ' : 'Open ') + x.title + ' on Vextra', url: link }).catch(function () {}); }; }
      /* Full screen: the Full Screen API (with the webkit name), and where the browser has none (iPhone) or refuses, the frame simply fills the screen ("pseudo full screen", with a ✕ to leave) */
      var pf = $('#pf'), fsBtn = $('#pfs'), fsX = null;
      var fsIs = function () { return !!(document.fullscreenElement || document.webkitFullscreenElement) && (document.fullscreenElement === pf || document.webkitFullscreenElement === pf) || pf.classList.contains('pseudo-fs'); };
      var fsDraw = function () { var on = fsIs(); fsBtn.textContent = on ? '⛶ Exit fullscreen' : '⛶ Fullscreen'; fsBtn.setAttribute('aria-pressed', String(on)); var fr2 = $('#pframe'); if (fr2) try { fr2.contentWindow.postMessage({ vx: 'fsstate', on: on }, '*'); } catch (e) { /* not loaded yet */ } };
      var pseudoFs = function (on) {
        if (on === pf.classList.contains('pseudo-fs')) return;
        pf.classList.toggle('pseudo-fs', on); document.documentElement.classList.toggle('fs-lock', on);
        if (on && !fsX) { fsX = document.createElement('button'); fsX.type = 'button'; fsX.className = 'fs-x'; fsX.textContent = '✕'; fsX.setAttribute('aria-label', 'Exit fullscreen'); fsX.onclick = function () { setFs(false); }; pf.appendChild(fsX); }
        if (fsX) fsX.hidden = !on;
        fsDraw();
      };
      var setFs = function (on) {
        if (on) {
          var rq = pf.requestFullscreen || pf.webkitRequestFullscreen;
          if (rq) { try { var r = rq.call(pf); if (r && r.then) r.then(fsDraw, function () { pseudoFs(true); }); else setTimeout(function () { if (!fsIs()) pseudoFs(true); }, 120); return; } catch (e) { /* use the fallback */ } }
          pseudoFs(true);
        } else {
          pseudoFs(false); var ex = document.exitFullscreen || document.webkitExitFullscreen; if (ex && (document.fullscreenElement || document.webkitFullscreenElement)) { try { ex.call(document); } catch (e) { /* ignore */ } }
          fsDraw();
        }
      };
      fsBtn.onclick = function () { setFs(!fsIs()); };
      document.addEventListener('fullscreenchange', fsDraw); document.addEventListener('webkitfullscreenchange', fsDraw);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pf.classList.contains('pseudo-fs')) setFs(false); });
      /* the game inside the frame can ask for the same things (its menu's Full screen button, the Full Screen and Exit Game blocks) */
      var leave = function () { setFs(false); if (history.length > 1) history.back(); else location.href = BASE + 'explore/'; };
      window.addEventListener('message', function (e) {
        var f = $('#pframe'); if (!f || e.source !== f.contentWindow || !e.data || typeof e.data !== 'object') return;
        if (e.data.vx === 'fullscreen') setFs(!!e.data.on);
        else if (e.data.vx === 'quit') leave();
      });
      if (fr) fr.addEventListener('load', fsDraw);
      var more = $('#pmore'); more.innerHTML = (x.more || []).map(function (m) { return '<a class="card item" href="' + esc(m.src ? BASE + 'play/?src=' + encodeURIComponent(m.src) : playHref(m)) + '"><div class="thumb ' + (m.kind === 'game' ? 'g' : 's') + '" aria-hidden="true">' + (m.kind === 'game' ? '🎮' : '🌐') + '</div><div><h3>' + esc(m.title || m.slug) + '</h3><p class="sub">' + (m.src ? label(m.kind) : (m.likes || 0) + ' likes · ' + (m.plays || 0) + ' plays') + '</p></div></a>'; }).join('') || '<p class="sub">Nothing else yet.</p>';
      /* count this visit once (the server also limits repeats) */
      if (!x.external) api('POST', '/api/play/' + encodeURIComponent(x.user) + '/' + encodeURIComponent(x.slug) + '/view').catch(function () {});
    }
  };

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
      var stats = t('p', '', 'sub'), acts = document.createElement('div'); acts.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:16px';
      var mine = linkBtn('My public page', BASE + 'explore/?user=' + encodeURIComponent(u.username || ''), true); acts.appendChild(mine); acts.appendChild(linkBtn('Explore', BASE + 'explore/')); acts.appendChild(out);
      var note = t('p', 'Synced from the app. Change your name or picture there and it updates here.'); note.style.margin = '10px 0';
      card([av, t('h2', u.displayName || u.username || 'Account'), t('p', '@' + (u.username || ''), 'sub'), stats, note, acts]);
      /* what this account has published: on the Vextra server and on its own GitHub Pages */
      var shelf = document.createElement('section'); shelf.style.cssText = 'max-width:980px;margin:26px auto'; var hd = t('h2', 'Your games and sites', 'shelf-title'); var list = document.createElement('div'); shelf.appendChild(hd); shelf.appendChild(list); root.appendChild(shelf);
      W.load().then(function (j) {
        var mineList = (j.sites || []).filter(function (x) { return x.user === String(u.username || '').toLowerCase(); }), g = mineList.filter(function (x) { return x.kind === 'game'; }).length;
        stats.textContent = mineList.length ? g + ' game' + (g === 1 ? '' : 's') + ' · ' + (mineList.length - g) + ' site' + (mineList.length - g === 1 ? '' : 's') + ' published' : 'Nothing published yet';
        if (!mineList.length) { hd.textContent = 'Nothing published yet'; list.innerHTML = '<p class="sub">Publish a game or a site from the app (Cloud ▸ Publish, or Publish a site/game… in Integrations). It shows up here and in Explore.</p>'; return; }
        W.explore(list, { user: u.username, limit: 24 });
      }).catch(function () { shelf.hidden = true; });
    }).catch(function (e) { if (e && e.status === 401) { setToken(''); signedOut('Your session ended. Open the website from the app again.'); } else signedOut('The account server could not be reached. Try again in a moment.'); });
  };
  /* ---------- add-ons: plugins and themes (catalogue = addons/index.json, built from the plugins/ and themes/ folders by scripts/build-addons.js) ---------- */
  W.addons = function (box) {
    var cat = null, rel = null, st = { tab: 'plugin', q: '', sort: 'name', tag: '' }, bumped = {}, CK = 'vx-addon-counts';
    var mk = function (tag, a, kids) { var e = document.createElement(tag); a = a || {}; for (var k in a) { if (a[k] == null || a[k] === false) continue; if (k === 'text') e.textContent = a[k]; else if (k === 'class') e.className = a[k]; else e.setAttribute(k, a[k]); } (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }); return e; };
    var fmtDate = function (d) { var t = Date.parse(d + 'T00:00:00Z'); return isNaN(t) ? '' : new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    var mediaUrl = function (p) { return /^media\/(plugin|theme)-[a-z0-9-]+\/[A-Za-z0-9._-]+$/.test(p || '') ? BASE + 'addons/' + p : ''; };
    var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
    var kindName = function (k, many) { return k === 'theme' ? (many ? 'themes' : 'theme') : (many ? 'plugins' : 'plugin'); };
    var repoOk = function () { return cat && /^[\w.-]+\/[\w.-]+$/.test(cat.repo || '') && /^[\w.-]+$/.test(cat.tag || ''); };
    var fileOk = function (f) { return /^[a-z0-9-]+-[0-9][0-9A-Za-z.+_-]*\.(js|json)$/.test(f || ''); };

    /* downloads = GitHub's own counter for the files of the "addons" release (all versions of an add-on added together); nothing is stored here */
    function loadCounts() {
      if (!repoOk()) return Promise.resolve(null);
      try { var c = JSON.parse(sessionStorage.getItem(CK) || 'null'); if (c && c.repo === cat.repo && Date.now() - c.t < 600000 && c.m) return Promise.resolve(c.m); } catch (e) { /* no storage */ }
      return Promise.race([fetch('https://api.github.com/repos/' + cat.repo + '/releases/tags/' + cat.tag, { headers: { Accept: 'application/vnd.github+json' } }), timeout(8000)])
        .then(function (r) { if (r.status === 404) return { assets: [] }; if (!r.ok) throw new Error('http'); return r.json(); })
        .then(function (j) { var m = {}; (j.assets || []).forEach(function (a) { if (a && typeof a.name === 'string' && typeof a.download_count === 'number') m[a.name] = a.download_count; }); try { sessionStorage.setItem(CK, JSON.stringify({ t: Date.now(), repo: cat.repo, m: m })); } catch (e) { /* no storage */ } return m; })
        .catch(function () { return null; });
    }
    var counted = function (it) { return !!(rel && Object.prototype.hasOwnProperty.call(rel, it.file)); };
    var total = function (it) {
      if (!rel) return -1; var re = new RegExp('^' + it.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-[0-9][0-9A-Za-z.+_-]*\\.' + (it.kind === 'theme' ? 'json' : 'js') + '$'), n = 0;
      Object.keys(rel).forEach(function (k) { if (re.test(k)) n += rel[k]; }); return n + (bumped[it.file] || 0);
    };
    var dlText = function (it) { var n = total(it); return n < 0 ? 'Downloads: not available right now' : plural(n, 'download'); };
    var dlHref = function (it) { return counted(it) && repoOk() && fileOk(it.file) ? 'https://github.com/' + cat.repo + '/releases/download/' + cat.tag + '/' + it.file : BASE + 'addons/files/' + it.file; };
    function refreshCounts() { Array.prototype.forEach.call(box.querySelectorAll('[data-dl]'), function (s) { var it = byKey(s.getAttribute('data-dl')); if (it) s.textContent = '⬇ ' + dlText(it); }); }
    var byKey = function (k) { var p = String(k).split(':'); return (cat.items || []).filter(function (i) { return i.kind === p[0] && i.id === p[1]; })[0]; };
    function downloadBtn(it, big) {
      var a = mk('a', { class: 'btn small primary' + (big ? ' big' : ''), href: dlHref(it), rel: 'noopener', download: it.file, text: 'Download ' + it.file.replace(/^.*\./, '.') + ' file', 'aria-label': 'Download ' + it.name });
      a.onclick = function () { if (counted(it)) { bumped[it.file] = (bumped[it.file] || 0) + 1; setTimeout(refreshCounts, 50); } };
      return a;
    }
    function img(p, cls, alt, w, h) { var u = mediaUrl(p); return u ? mk('img', { class: cls, src: u, alt: alt || '', loading: 'lazy', width: w, height: h }) : null; }
    function tagChip(t) { return mk('span', { class: 'tag', text: '#' + t }); }

    function card(it) {
      var go = '#' + it.kind + '/' + it.id, pv = img((it.previews || [])[0], 'px-prev', 'Preview of ' + it.name, 640, 400);
      var link = mk('a', { href: go, text: it.name }), head = mk('div', { class: 'px-head' }, [img(it.icon, 'px-icon', '', 56, 56), mk('div', {}, [mk('h3', {}, [link]), mk('div', { class: 'meta', text: 'v' + it.version + ' · by ' + it.author })])]);
      var c = mk('article', { class: 'card px-item' }, [head, pv ? mk('a', { href: go, tabindex: '-1', 'aria-hidden': 'true' }, [pv]) : null, mk('p', { class: 'px-desc', text: it.description || 'No description yet.' }), (it.tags || []).length ? mk('div', { class: 'px-tags' }, it.tags.slice(0, 4).map(tagChip)) : null,
        mk('div', { class: 'px-foot' }, [mk('div', {}, [mk('span', { 'data-dl': it.kind + ':' + it.id, text: '⬇ ' + dlText(it) }), mk('span', { class: 'sub', text: fmtDate(it.updated) ? 'Updated ' + fmtDate(it.updated) : '' })]), downloadBtn(it)])]);
      return c;
    }

    function list() {
      document.title = 'Add-ons – Vextra Studio';
      var items = cat.items.filter(function (i) { return i.kind === st.tab; }), n = { plugin: 0, theme: 0 }; cat.items.forEach(function (i) { n[i.kind]++; });
      var tags = {}; items.forEach(function (i) { (i.tags || []).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; }); });
      var q = st.q.toLowerCase(), shown = items.filter(function (i) { return (!st.tag || (i.tags || []).indexOf(st.tag) >= 0) && (!q || (i.name + ' ' + i.description + ' ' + i.author + ' ' + (i.tags || []).join(' ')).toLowerCase().indexOf(q) >= 0); });
      shown.sort(function (a, b) { if (st.sort === 'updated') return String(b.updated).localeCompare(String(a.updated)) || a.name.localeCompare(b.name); if (st.sort === 'downloads') return total(b) - total(a) || a.name.localeCompare(b.name); return a.name.localeCompare(b.name); });
      box.textContent = '';
      var tabs = mk('div', { class: 'chips', role: 'group', 'aria-label': 'Kind' }, ['plugin', 'theme'].map(function (k) { var b = mk('button', { type: 'button', class: 'btn', 'aria-pressed': st.tab === k ? 'true' : 'false', text: (k === 'plugin' ? 'Plugins' : 'Themes') + ' (' + n[k] + ')' }); b.onclick = function () { st.tab = k; st.tag = ''; st.q = ''; try { history.replaceState(null, '', k === 'theme' ? '#themes' : '#plugins'); } catch (e) { /* ignore */ } list(); }; return b; }));
      var search = mk('input', { type: 'search', placeholder: 'Search ' + kindName(st.tab, true), 'aria-label': 'Search ' + kindName(st.tab, true), value: st.q }); search.value = st.q;
      search.oninput = function () { st.q = search.value.trim(); var pos = search.selectionStart; list(); var s2 = box.querySelector('input[type=search]'); if (s2) { s2.focus(); try { s2.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } } };
      var sort = mk('select', { 'aria-label': 'Sort by' }, [['name', 'Name'], ['updated', 'Recently updated'], ['downloads', 'Most downloaded']].map(function (o) { return mk('option', { value: o[0], text: o[1] }); })); sort.value = st.sort; sort.onchange = function () { st.sort = sort.value; list(); };
      box.appendChild(mk('div', { class: 'toolbar' }, [tabs, mk('div', { class: 'px-tools' }, [search, sort])]));
      var tk = Object.keys(tags).sort(); if (tk.length > 1) box.appendChild(mk('div', { class: 'chips px-tagbar', role: 'group', 'aria-label': 'Filter by tag' }, [(function () { var b = mk('button', { type: 'button', class: 'btn', 'aria-pressed': st.tag ? 'false' : 'true', text: 'All' }); b.onclick = function () { st.tag = ''; list(); }; return b; })()].concat(tk.map(function (t) { var b = mk('button', { type: 'button', class: 'btn', 'aria-pressed': st.tag === t ? 'true' : 'false', text: '#' + t }); b.onclick = function () { st.tag = st.tag === t ? '' : t; list(); }; return b; }))));
      if (!rel && cat.items.length) box.appendChild(mk('p', { class: 'sub px-note', text: 'Download counts could not be loaded right now. The downloads still work.' }));
      var grid = mk('div', { class: 'grid px-grid', 'data-g': '1' }, shown.map(card)); if (!shown.length) grid.appendChild(mk('div', { class: 'card' }, [mk('p', { text: items.length ? 'Nothing matches your search.' : 'No ' + kindName(st.tab, true) + ' yet.' })]));
      box.appendChild(grid);
      /* some ad blockers hide elements by their layout or class names: if the list ended up with no height, show a plain list with no classes instead */
      setTimeout(function () { try { var g = box.querySelector('[data-g]'), live = g && g.isConnected; var hidden = live && shown.length && (g.getBoundingClientRect().height < 5 || getComputedStyle(g).display === 'none' || getComputedStyle(g).visibility === 'hidden'); if (!live || !hidden || box.querySelector('[data-fb]')) return;
        var fb = document.createElement('div'); fb.setAttribute('data-fb', '1'); var p = document.createElement('p'); p.textContent = 'Your browser or an ad blocker is hiding the add-on cards, so here is a plain list:'; fb.appendChild(p); var ul = document.createElement('ul');
        shown.forEach(function (it) { var li = document.createElement('li'), a = document.createElement('a'), d = document.createElement('a'); a.href = '#' + it.kind + '/' + it.id; a.textContent = it.name; d.href = dlHref(it); d.setAttribute('download', it.file); d.textContent = 'Download ' + it.file; li.appendChild(a); li.appendChild(document.createTextNode(' v' + it.version + ' – ' + (it.description || '') + ' ')); li.appendChild(d); ul.appendChild(li); }); fb.appendChild(ul); grid.parentNode.insertBefore(fb, grid.nextSibling); } catch (e) { /* ignore */ } }, 500);
      box.appendChild(mk('p', { class: 'sub px-howto' }, ['Want to add your own? Put a folder with your file in the ', mk('code', { text: st.tab === 'theme' ? 'themes/' : 'plugins/' }), ' folder of the ', mk('a', { href: 'https://github.com/' + (repoOk() ? cat.repo : 'xhiddenprojects/VExtraStudio') + '/tree/HEAD/' + (st.tab === 'theme' ? 'themes' : 'plugins'), rel: 'noopener', text: 'source code' }), ' and read the README there – it shows up here by itself.']));
    }

    function detail(it) {
      document.title = it.name + ' – Add-ons – Vextra Studio'; box.textContent = '';
      var back = mk('a', { class: 'px-back', href: it.kind === 'theme' ? '#themes' : '#plugins', text: '← All ' + kindName(it.kind, true) });
      var meta = mk('div', { class: 'px-meta' }, [
        mk('span', {}, [mk('b', { text: 'Version ' }), 'v' + it.version]),
        mk('span', {}, [mk('b', { text: 'Author ' }), it.authorUrl ? mk('a', { href: it.authorUrl, rel: 'noopener nofollow', text: it.author }) : it.author]),
        fmtDate(it.updated) ? mk('span', {}, [mk('b', { text: 'Updated ' }), fmtDate(it.updated)]) : null, it.license ? mk('span', {}, [mk('b', { text: 'License ' }), it.license]) : null,
        it.requires ? mk('span', {}, [mk('b', { text: 'Needs Studio ' }), it.requires + ' or newer']) : null, it.type ? mk('span', {}, [mk('b', { text: 'Style ' }), it.type === 'light' ? 'Light' : 'Dark']) : null]);
      var acts = mk('div', { class: 'px-acts' }, [downloadBtn(it, true), it.homepage ? mk('a', { class: 'btn small', href: it.homepage, rel: 'noopener nofollow', text: 'Homepage' }) : null, repoOk() ? mk('a', { class: 'btn small', href: 'https://github.com/' + cat.repo + '/blob/HEAD/' + it.source, rel: 'noopener', text: 'View source' }) : null]);
      box.appendChild(back);
      box.appendChild(mk('div', { class: 'card px-hero' }, [img(it.icon, 'px-icon big', '', 88, 88), mk('div', { class: 'px-hero-body' }, [mk('h2', { text: it.name }), mk('p', { class: 'lead', text: it.description }), meta, (it.tags || []).length ? mk('div', { class: 'px-tags' }, it.tags.map(tagChip)) : null, mk('p', { class: 'px-count' }, [mk('span', { 'data-dl': it.kind + ':' + it.id, text: '⬇ ' + dlText(it) })]), acts])]));
      var pv = (it.previews || []).filter(mediaUrl);
      if (pv.length) {
        var main = img(pv[0], 'px-shot', 'Preview of ' + it.name + ' (1 of ' + pv.length + ')', 960, 600), thumbs = mk('div', { class: 'px-thumbs' });
        pv.forEach(function (p, k) { if (pv.length < 2) return; var b = mk('button', { type: 'button', class: 'px-th', 'aria-label': 'Show preview ' + (k + 1), 'aria-pressed': k ? 'false' : 'true' }, [img(p, '', '', 120, 75)]); b.onclick = function () { main.src = mediaUrl(p); main.alt = 'Preview of ' + it.name + ' (' + (k + 1) + ' of ' + pv.length + ')'; Array.prototype.forEach.call(thumbs.children, function (x) { x.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true'); }; thumbs.appendChild(b); });
        box.appendChild(mk('div', { class: 'px-gallery' }, [main, pv.length > 1 ? thumbs : null]));
      }
      var how = it.kind === 'theme' ? 'Download the file. In Vextra Studio open the Themes panel and press Import theme (.json), choose the file, then click the theme in the list.' : 'Download the file. In Vextra Studio open the Plugins panel, press Open plugins folder and put the file in it (or restart the Studio after copying it). The plugin appears in the Plugins panel; turn it on there.';
      box.appendChild(mk('div', { class: 'card px-how' }, [mk('h3', { text: 'How to install' }), mk('p', { text: how })]));
      var bodyEl = mk('div', { class: 'card px-body' }); if (it.body) bodyEl.innerHTML = md(it.body); else bodyEl.appendChild(mk('p', { class: 'sub', text: 'The author has not written details for this ' + kindName(it.kind) + ' yet.' }));
      box.appendChild(bodyEl);
      box.appendChild(mk('details', { class: 'card px-file' }, [mk('summary', { text: 'File details' }), mk('p', { class: 'sub' }, [it.file + ' · ' + (it.size < 1024 ? it.size + ' bytes' : (it.size / 1024).toFixed(1) + ' KB')]), mk('p', { class: 'sub' }, ['SHA-256: ', mk('code', { text: /^[0-9a-f]{64}$/.test(it.sha256 || '') ? it.sha256 : '' })])]));
      window.scrollTo(0, 0);
    }

    function route() {
      if (!cat) return; var m = /^#(plugin|theme)\/([a-z0-9-]+)$/.exec(location.hash || '');
      if (m) { var it = byKey(m[1] + ':' + m[2]); if (it) return detail(it); box.textContent = ''; box.appendChild(mk('div', { class: 'card', style: 'max-width:560px;margin:30px auto;text-align:center' }, [mk('h2', { text: 'Not found' }), mk('p', { text: 'There is no ' + kindName(m[1]) + ' with that name.' }), mk('p', {}, [mk('a', { class: 'btn', href: '#' + m[1] + 's', text: 'See all ' + kindName(m[1], true) })])])); return; }
      st.tab = location.hash === '#themes' ? 'theme' : 'plugin'; list();
    }

    box.textContent = 'Loading…';
    fetch(BASE + 'addons/index.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }).then(function (j) {
      if (!j || !Array.isArray(j.items)) throw new Error('shape');
      cat = { repo: String(j.repo || ''), tag: String(j.tag || 'addons'), items: j.items.filter(function (i) { return i && (i.kind === 'plugin' || i.kind === 'theme') && /^[a-z0-9-]+$/.test(i.id || '') && fileOk(i.file); }).map(function (i) { return Object.assign({ name: i.id, version: '1.0.0', author: 'Unknown', description: '', tags: [], previews: [], body: '', updated: '', license: '', homepage: '', authorUrl: '', requires: '', type: '', size: 0, sha256: '', source: '' }, i); }) };
      route(); window.addEventListener('hashchange', route);
      return loadCounts().then(function (m) { rel = m; if (location.hash && /^#(plugin|theme)\//.test(location.hash)) refreshCounts(); else route(); });
    }).catch(function () { box.textContent = ''; box.appendChild(mk('div', { class: 'card' }, [mk('h3', { text: 'The add-ons list could not be loaded' }), mk('p', { text: 'Check your connection and try again.' }), mk('p', {}, [(function () { var b = mk('button', { type: 'button', class: 'btn small', text: 'Try again' }); b.onclick = function () { W.addons(box); }; return b; })()])])); });
  };
})();
