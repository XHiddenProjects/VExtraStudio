/* Vextra main website: accounts + explore against a Vextra server (site-config.json → serverUrl). Plain JS, no dependencies.
   The sign-in token is kept under the same key as the Studio uses, so signing in here also signs you in to the Studio. */
(function () {
  'use strict';
  var cfg = { serverUrl: '', requireLogin: false, name: 'Vextra' };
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
  W.ready = fetch('site-config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (c) { for (var k in c) cfg[k] = c[k]; return cfg; });

  /* header: show who is signed in */
  W.header = function () {
    var slot = el('#who'); if (!slot) return;
    var out = function () { slot.innerHTML = '<a class="btn" href="account.html">' + (cfg.serverUrl ? 'Log in / Register' : 'Account') + '</a>'; };
    if (!cfg.serverUrl || !token()) return out();
    api('GET', '/api/me').then(function (j) { slot.innerHTML = '<a class="btn" href="account.html">' + esc((j.user && (j.user.display || j.user.username)) || 'Account') + '</a>'; }).catch(function (e) { if (e.status === 401) setToken(''); out(); });
  };

  /* explore: everything people published, who made it, and what is yours */
  var cache = null;
  W.load = function () { if (!cfg.serverUrl) return Promise.reject(new Error('This website is not connected to a Vextra server yet.')); return cache || (cache = api('GET', '/api/explore').catch(function (e) { cache = null; throw e; })); };
  var card = function (x, me) {
    var u = /^https:\/\//i.test(x.url || '') || /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(x.url || '') ? x.url : '#', mine = me && x.user === me;
    return '<a class="card item" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer"><div class="thumb ' + (x.kind === 'game' ? 'g' : 's') + '" aria-hidden="true">' + (x.kind === 'game' ? '🎮' : '🌐') + '</div><div><h3>' + esc(x.title || x.slug) + '</h3><p>by ' + esc(x.displayName || x.user) + (mine ? ' <span class="tag you">You</span>' : '') + '</p><p class="meta">' + (x.kind === 'game' ? 'Game' : 'Website') + (x.source === 'github' ? ' · hosted on GitHub' : '') + (x.updated ? ' · ' + new Date(x.updated).toLocaleDateString() : '') + '</p></div></a>';
  };
  W.explore = function (box, opt) {
    opt = opt || {}; box.innerHTML = '<p class="sub">Loading…</p>';
    W.load().then(function (j) {
      var all = j.sites || [], me = j.me, kind = 'all', who = opt.user || '', q = '';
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
        box.innerHTML = head + body;
        box.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { kind = b.getAttribute('data-k'); who = ''; draw(); }; });
        box.querySelectorAll('[data-user]').forEach(function (b) { b.onclick = function () { who = b.getAttribute('data-user'); kind = 'all'; draw(); window.scrollTo(0, 0); }; });
        var c = box.querySelector('[data-clear]'); if (c) c.onclick = function () { who = ''; draw(); };
        var qi = box.querySelector('#q'); qi.oninput = function () { q = qi.value.trim().toLowerCase(); var pos = qi.selectionStart; draw(); var n = box.querySelector('#q'); n.focus(); n.setSelectionRange(pos, pos); };
      };
      draw();
    }).catch(function (e) { box.innerHTML = '<div class="card"><h3>' + (cfg.serverUrl ? 'Could not load' : 'Nothing to show yet') + '</h3><p>' + esc(cfg.serverUrl ? 'The server may be starting up – try again in a minute.' : e.message) + '</p></div>'; });
  };
  W.stats = function (done) { W.load().then(function (j) { done({ creators: (j.creators || []).length, items: (j.sites || []).length, games: (j.sites || []).filter(function (x) { return x.kind === 'game'; }).length }); }).catch(function () { done(null); }); };

  /* account page */
  W.account = function (root) {
    var next = (new URLSearchParams(location.search).get('next') || '').replace(/[^A-Za-z0-9_\-./]/g, ''), mode = 'login';
    var DEST = { 'studio/': 'studio/', 'explore.html': 'explore.html', 'index.html': './' };   /* only these places – never an address from the link */
    var go = function () { location.href = Object.prototype.hasOwnProperty.call(DEST, next) ? DEST[next] : 'studio/'; };
    var signedIn = function (j) { root.innerHTML = '<div class="card" style="max-width:480px;margin:30px auto;text-align:center"><div class="ic">👋</div><h2>Hi ' + esc((j.user && (j.user.display || j.user.username)) || '') + '</h2><p>You are signed in. Open the Studio to make websites and games, then share them from the Cloud panel.</p><p><a class="btn primary" href="studio/">Open Studio</a> <a class="btn" href="explore.html">Explore</a></p><p><button class="btn" id="out">Log out</button></p></div>'; el('#out', root).onclick = function () { api('POST', '/api/logout').catch(function () {}).then(function () { setToken(''); location.reload(); }); }; };
    if (!cfg.serverUrl) { root.innerHTML = '<div class="card" style="max-width:520px;margin:30px auto"><h3>Accounts are not connected</h3><p>This website needs a Vextra server for accounts. Whoever runs it: set VEXTRA_SERVER_URL when building (see README → “Run the live website with accounts”). The Studio still works without an account.</p><p><a class="btn primary" href="studio/">Open Studio</a></p></div>'; return; }
    var draw = function (note, ok, step2) {
      root.innerHTML = '<form class="box card" novalidate><div class="tabs" role="tablist"><button type="button" class="btn" role="tab" data-m="login" aria-selected="' + (mode === 'login') + '">Log in</button><button type="button" class="btn" role="tab" data-m="reg" aria-selected="' + (mode === 'reg') + '">Register</button></div>' +
        (step2 ? '<label>Code from your authenticator app<input name="code" inputmode="numeric" autocomplete="one-time-code"></label>' : '<label>Username<input name="u" autocomplete="username" autocapitalize="none" spellcheck="false"></label>' + (mode === 'reg' ? '<label>Display name (optional)<input name="d" autocomplete="nickname"></label>' : '') + '<label>Password<input name="p" type="password" autocomplete="' + (mode === 'reg' ? 'new-password' : 'current-password') + '"></label>') +
        '<div class="msg ' + (ok ? 'ok' : '') + '" role="alert">' + esc(note || '') + '</div><button class="btn primary" type="submit">' + (step2 ? 'Verify' : mode === 'reg' ? 'Create account' : 'Log in') + '</button></form>';
      root.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { mode = b.getAttribute('data-m'); draw(); }; });
      var f = el('form', root), ticket = step2 || '';
      f.onsubmit = function (e) {
        e.preventDefault(); var v = function (n) { var i = f.elements[n]; return i ? i.value.trim() : ''; };
        var req = ticket ? api('POST', '/api/login/mfa', { ticket: ticket, code: v('code') }) : mode === 'reg' ? api('POST', '/api/register', { username: v('u'), password: f.elements.p.value, displayName: v('d') }) : api('POST', '/api/login', { username: v('u'), password: f.elements.p.value });
        req.then(function (j) { if (j.mfa && j.ticket) return draw('Enter the 6-digit code.', true, j.ticket); setToken(j.token); if (next) go(); else signedIn(j); }).catch(function (er) { draw(er.message, false, ticket); });
      };
    };
    if (token()) api('GET', '/api/me').then(signedIn).catch(function () { setToken(''); draw(); }); else draw();
  };
})();
