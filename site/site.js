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
  var syncFromApp = function () {
    var m = /[#&]sync=([A-Za-z0-9_-]{8,80})/.exec(location.hash || ''), sv = /[#&]server=([^&]+)/.exec(location.hash || ''); if (!m) return Promise.resolve();
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    var server = ''; try { server = sv ? decodeURIComponent(sv[1]).replace(/\/+$/, '') : ''; } catch (e) { server = ''; }
    if (!cfg.serverUrl && okServer(server)) { cfg.serverUrl = server; try { localStorage.setItem('vx-site-server', server); } catch (e) { /* storage blocked */ } }
    if (!cfg.serverUrl) return Promise.resolve();
    return api('POST', '/api/sync/redeem', { ticket: m[1] }).then(function (j) { if (j && j.token) setToken(j.token); }).catch(function () { /* expired or used: the visitor simply stays signed out */ });
  };
  W.ready = fetch(BASE + 'site-config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (c) { for (var k in c) cfg[k] = c[k]; if (!cfg.serverUrl) { try { var rs = localStorage.getItem('vx-site-server'); if (rs && okServer(rs)) cfg.serverUrl = rs; } catch (e) { /* storage blocked */ } } try { showVersion(cfg); } catch (e) { /* the version label is optional */ } return cfg; }).then(function (c) { return syncFromApp().then(function () { return c; }); });

  /* a round picture for an account (DOM calls only); falls back to the first letter */
  var avatarNode = function (user, hasPic, label, cls) {
    var d = document.createElement('span'); d.className = 'avatar ' + (cls || ''); d.setAttribute('aria-hidden', 'true'); d.textContent = String(label || user || '?').charAt(0).toUpperCase();
    if (hasPic && cfg.serverUrl) { var im = new Image(); im.alt = ''; im.onload = function () { d.textContent = ''; d.appendChild(im); }; im.src = base() + '/api/avatar/' + encodeURIComponent(user) + '?v=' + encodeURIComponent(String(hasPic)); }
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
  var REL = 'https://github.com/xhiddenprojects/VExtraStudio/releases/latest', API = 'https://api.github.com/repos/xhiddenprojects/VExtraStudio/releases/latest';
  var OSES = [
    { id: 'windows', name: 'Windows', icon: '🪟', re: /\.(exe|msi)$/i, hint: 'Installer (.exe or .msi)' },
    { id: 'macos', name: 'macOS', icon: '🍎', re: /\.dmg$/i, hint: 'Disk image (.dmg)' },
    { id: 'linux', name: 'Linux', icon: '🐧', re: /\.(AppImage|deb|rpm)$/i, hint: 'AppImage, .deb or .rpm' },
    { id: 'android', name: 'Android', icon: '🤖', re: /\.apk$/i, hint: 'Android app (.apk)' },
    { id: 'ios', name: 'iPhone / iPad', icon: '📱', re: /\.ipa$/i, hint: 'Unsigned .ipa (sideload with your own certificate)' }
  ];
  W.detectOS = function () {
    var ua = navigator.userAgent || '', pf = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(pf) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android'; if (/Win/i.test(pf) || /Windows/i.test(ua)) return 'windows'; if (/Mac/i.test(pf) || /Macintosh/i.test(ua)) return 'macos'; if (/Linux|X11|CrOS/i.test(pf + ua)) return 'linux'; return 'windows';
  };
  W.download = function (box) {
    var mine = W.detectOS(), assets = [], ver = '', draw = function () {
      box.textContent = '';
      var pick = OSES.filter(function (o) { return o.id === mine; })[0], others = OSES.filter(function (o) { return o.id !== mine; });
      var linkFor = function (o) { var a = assets.filter(function (x) { return o.re.test(x.name); })[0]; return a && /^https:\/\/github\.com\//.test(a.url) ? a.url : REL; };
      var mk = function (o, big) {
        var a = document.createElement('a'); a.className = big ? 'btn primary big' : 'btn'; a.setAttribute('href', linkFor(o)); a.setAttribute('rel', 'noopener');
        a.appendChild(document.createTextNode(o.icon + ' ' + (big ? 'Download for ' : '') + o.name + (big && ver ? ' (v' + ver + ')' : ''))); return a;
      };
      var main = document.createElement('div'); main.className = 'card dl-main'; var h3 = document.createElement('h3'); h3.textContent = 'We found your device: ' + pick.name; var p = document.createElement('p'); p.textContent = pick.hint + '. Free, no account needed to start.';
      main.appendChild(h3); main.appendChild(p); main.appendChild(mk(pick, true)); box.appendChild(main);
      var ph = document.createElement('p'); ph.className = 'sub'; ph.textContent = 'Not your device? Pick another:'; box.appendChild(ph);
      var row = document.createElement('div'); row.className = 'dl-others'; others.forEach(function (o) { row.appendChild(mk(o, false)); }); box.appendChild(row);
      var lead = el('#dl-lead'); if (lead) lead.textContent = 'Free for ' + OSES.map(function (o) { return o.name; }).join(', ') + '.';
    };
    draw();
    getJSON(API, 6000).then(function (r) { ver = String(r.tag_name || '').replace(/^v/i, '').replace(/[^0-9A-Za-z.\-]/g, '').slice(0, 20); assets = (r.assets || []).map(function (a) { return { name: String(a.name || ''), url: String(a.browser_download_url || '') }; }); draw(); }).catch(function () { /* the release page link already works */ });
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
        box.querySelectorAll('.avatar[data-pic="1"]').forEach(function (d) { var im = new Image(); im.alt = ''; im.onload = function () { d.textContent = ''; d.appendChild(im); }; im.src = base() + '/api/avatar/' + encodeURIComponent(d.getAttribute('data-u')); });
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
