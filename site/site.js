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
  W.ready = fetch(BASE + 'site-config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (c) { for (var k in c) cfg[k] = c[k]; try { showVersion(cfg); } catch (e) { /* the version label is optional */ } return cfg; });

  /* header: show who is signed in */
  W.header = function () {
    var slot = el('#who'); if (!slot) return;
    /* built with DOM calls (not HTML strings) so nothing read from the page can be reinterpreted as markup */
    var link = function (text) { var a = document.createElement('a'); a.className = 'btn'; a.setAttribute('href', BASE + 'account/'); a.textContent = text; slot.textContent = ''; slot.appendChild(a); };
    var out = function () { link(cfg.serverUrl ? 'Log in / Register' : 'Account'); };
    if (!cfg.serverUrl || !token()) return out();
    api('GET', '/api/me').then(function (j) { link((j.user && (j.user.display || j.user.username)) || 'Account'); }).catch(function (e) { if (e.status === 401) setToken(''); out(); });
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
          body = '<div class="grid">' + (cs.map(function (c) { return '<button class="card person" data-user="' + esc(c.user) + '"><div class="avatar" aria-hidden="true">' + esc((c.displayName || c.user).charAt(0).toUpperCase()) + '</div><div><h3>' + esc(c.displayName) + (c.user === me ? ' <span class="tag you">You</span>' : '') + '</h3><p>@' + esc(c.user) + ' · ' + c.items + ' creation' + (c.items === 1 ? '' : 's') + '</p></div></button>'; }).join('') || '<div class="card"><p>No creators yet.</p></div>') + '</div><p class="sub" style="margin-top:12px">People appear here once they have published something.</p>';
        } else body = '<div class="grid">' + (list.map(function (x) { return card(x, me); }).join('') || '<div class="card"><p>' + (kind === 'mine' ? 'You have not published anything yet. Open the Studio and use Cloud ▸ Publish.' : 'Nothing found.') + '</p></div>') + '</div>';
        box.innerHTML = note + head + body;
        box.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { kind = b.getAttribute('data-k'); who = ''; draw(); }; });
        box.querySelectorAll('[data-user]').forEach(function (b) { b.onclick = function () { who = b.getAttribute('data-user'); kind = 'all'; draw(); window.scrollTo(0, 0); }; });
        wireRetry(); var c = box.querySelector('[data-clear]'); if (c) c.onclick = function () { who = ''; draw(); };
        var qi = box.querySelector('#q'); qi.oninput = function () { q = qi.value.trim().toLowerCase(); var pos = qi.selectionStart; draw(); var n = box.querySelector('#q'); n.focus(); n.setSelectionRange(pos, pos); };
      };
      draw();
    }).catch(function () { box.innerHTML = '<div class="card"><h3>Nothing to show right now</h3><p>The list could not be loaded. Check your connection and try again.</p><p><button class="btn small" data-retry>Try again</button></p></div>'; var r = box.querySelector('[data-retry]'); if (r) r.onclick = function () { cache = null; W.explore(box, opt); }; });
  };
  W.stats = function (done) { W.load().then(function (j) { done({ creators: (j.creators || []).length, items: (j.sites || []).length, games: (j.sites || []).filter(function (x) { return x.kind === 'game'; }).length }); }).catch(function () { done(null); }); };

  /* account page */
  W.account = function (root) {
    var next = (new URLSearchParams(location.search).get('next') || '').replace(/[^A-Za-z0-9_\-./]/g, ''), mode = 'login';
    var DEST = { 'studio/': BASE + 'studio/', 'explore/': BASE + 'explore/', './': BASE };   /* only these places – never an address from the link */
    var go = function () { location.href = Object.prototype.hasOwnProperty.call(DEST, next) ? DEST[next] : BASE + 'studio/'; };
    var signedIn = function (j) { root.innerHTML = '<div class="card" style="max-width:480px;margin:30px auto;text-align:center"><div class="ic">👋</div><h2>Hi ' + esc((j.user && (j.user.display || j.user.username)) || '') + '</h2><p>You are signed in. Open the Studio to make websites and games, then share them from the Cloud panel.</p><p><a class="btn primary" href="#" data-go="studio/">Open Studio</a> <a class="btn" href="#" data-go="explore/">Explore</a></p><p><button class="btn" id="out">Log out</button></p></div>'; goLinks(root); el('#out', root).onclick = function () { api('POST', '/api/logout').catch(function () {}).then(function () { setToken(''); location.reload(); }); }; };
    if (!cfg.serverUrl) { root.innerHTML = '<div class="card" style="max-width:520px;margin:30px auto"><h3>Accounts are not connected</h3><p>This website needs a Vextra server for accounts. Whoever runs it: set VEXTRA_SERVER_URL when building (see README → “Run the live website with accounts”). The Studio still works without an account.</p><p><a class="btn primary" href="#" data-go="studio/">Open Studio</a></p></div>'; goLinks(root); return; }
    var draw = function (note, ok, step2) {
      root.innerHTML = '<form class="box card" novalidate><div class="tabs" role="tablist"><button type="button" class="btn" role="tab" data-m="login" aria-selected="' + (mode === 'login') + '">Log in</button><button type="button" class="btn" role="tab" data-m="reg" aria-selected="' + (mode === 'reg') + '">Register</button></div>' +
        (step2 ? '<label>Code from your authenticator app<input name="code" inputmode="numeric" autocomplete="one-time-code"></label>' : '<label>Username<input name="u" autocomplete="username" autocapitalize="none" spellcheck="false"></label>' + (mode === 'reg' ? '<label>Display name (optional)<input name="d" autocomplete="nickname"></label>' : '') + '<label>Password<input name="p" type="password" autocomplete="' + (mode === 'reg' ? 'new-password' : 'current-password') + '"></label>') +
        '<div class="msg ' + (ok ? 'ok' : '') + '" role="alert">' + esc(note || '') + '</div><button class="btn primary" type="submit">' + (step2 ? 'Verify' : mode === 'reg' ? 'Create account' : 'Log in') + '</button></form>';
      root.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { mode = b.getAttribute('data-m'); draw(); }; });
      var f = el('form', root), ticket = step2 || '';
      f.onsubmit = function (e) {
        e.preventDefault(); if (f._busy) return; f._busy = true; var sb = f.querySelector('button[type=submit],button:not([type])'); if (sb) sb.disabled = true; var v = function (n) { var i = f.elements[n]; return i ? i.value.trim() : ''; };
        var req = ticket ? api('POST', '/api/login/mfa', { ticket: ticket, code: v('code') }) : mode === 'reg' ? api('POST', '/api/register', { username: v('u'), password: f.elements.p.value, displayName: v('d') }) : api('POST', '/api/login', { username: v('u'), password: f.elements.p.value });
        req.then(function (j) { if (j.mfa && j.ticket) return draw('Enter the 6-digit code.', true, j.ticket); setToken(j.token); if (next) go(); else signedIn(j); }).catch(function (er) { f._busy = false; if (sb) sb.disabled = false; draw(er.message, false, ticket); });
      };
    };
    if (token()) api('GET', '/api/me').then(signedIn).catch(function () { setToken(''); draw(); }); else draw();
  };
})();
