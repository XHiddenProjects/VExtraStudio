/* Vextra Studio – account, sharing and publishing UI (sidebar panel + dialogs). */
(function () {
  const { h } = VX;
  const S = VX.app.S;
  const U = (VX.cloudUI = {});
  const err = (e) => VX.ui.toast(e.message || String(e), 'error');
  const copy = (t) => { navigator.clipboard && navigator.clipboard.writeText(t); VX.ui.toast('Copied', 'ok'); };
  const openUrl = (u) => { if (window.native && window.native.openExternal) return window.native.openExternal(u).catch((e) => VX.ui.toast((e && e.message) || 'Could not open the link.', 'error')); window.open(u, '_blank', 'noopener,noreferrer'); };

  U.testConnection = async () => { try { const r = await VX.cloud.request('GET', '/api/health', null, false); VX.ui.toast(`Connected to ${VX.cloud.label()} (v${r.version}${r.register ? '' : ', sign-ups closed'})`, 'ok'); } catch (e) { err(e); } };

  let authMode = 'login';
  /** Second step of sign-in: ask for an authenticator code, a recovery code or a security key. */
  VX.cloud.mfaPrompt = (ch, note) => new Promise((resolve) => {
    const code = h('input', { placeholder: '6-digit code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 24, style: 'font-size:18px;letter-spacing:3px;text-align:center' }); const msg = h('div', { class: 'form-error' + ((note || ch.__msg) ? '' : ' hidden') }, note || ch.__msg || ''); let done = false, mode = 'code';
    const fin = (v) => { if (!done) { done = true; m.close(); resolve(v); } };
    const submit = () => { const v = code.value.trim(); if (!v) return; fin(mode === 'recovery' ? { recovery: v } : { code: v }); };
    code.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
    const toggle = h('button', { class: 'btn sm ghost', onclick: () => { mode = mode === 'code' ? 'recovery' : 'code'; code.placeholder = mode === 'code' ? '6-digit code' : 'recovery code (xxxxx-xxxxx)'; toggle.textContent = mode === 'code' ? 'Use a recovery code' : 'Use the authenticator code'; code.focus(); } }, 'Use a recovery code');
    const hasCode = (ch.methods || []).includes('totp');
    const m = VX.ui.modal({ title: 'Two-step sign-in', size: 'small', dismissable: false, body: h('div', {}, h('p', { style: 'color:var(--muted);margin-top:0' }, hasCode ? 'Enter the code from your authenticator app.' : 'This account is protected with a security key.'), msg, hasCode ? code : null, hasCode ? h('div', { style: 'margin-top:6px' }, toggle) : null,
      (ch.methods || []).includes('key') ? h('div', { style: 'margin-top:10px' }, h('button', { class: 'btn', onclick: () => fin({ key: true }) }, '🔑 Use a security key')) : null), actions: [h('button', { class: 'btn', onclick: () => fin(null) }, 'Cancel'), hasCode ? h('button', { class: 'btn primary', onclick: submit }, 'Verify') : null] });
    setTimeout(() => code.focus(), 50);
  });
  /** Sign in / create account as a popup (resolves true when the visitor ends up signed in). Checks are done here with clear messages instead of the browser's own bubbles. */
  U.authDialog = function (mode = 'login') {
    return new Promise(async (resolve) => {
      const C = VX.cloud; if (C.user) return resolve(true); if (U._authOpen) return resolve(false); U._authOpen = true;
      await C.health(); let m = mode; const body = h('div'); let dlg;
      const draw = () => {
        body.textContent = ''; const reg = m === 'register', min = C.minPassword || 8;
        const user = h('input', { style: 'width:100%;box-sizing:border-box', placeholder: 'Username', autocomplete: 'username', 'aria-label': 'Username' }), pass = h('input', { style: 'width:100%;box-sizing:border-box', type: 'password', placeholder: 'Password (min ' + min + ' characters)', autocomplete: reg ? 'new-password' : 'current-password', 'aria-label': 'Password' }), disp = h('input', { style: 'width:100%;box-sizing:border-box', placeholder: 'Display name (optional)', 'aria-label': 'Display name' }), msg = h('div', { class: 'form-error hidden', role: 'alert' });
        const fail = (t, el) => { msg.textContent = t; msg.classList.remove('hidden'); el && el.focus(); };
        const go = async () => {
          msg.classList.add('hidden'); const un = user.value.trim();
          if (!un) return fail('Type your username.', user);
          if (reg && !/^[A-Za-z0-9][A-Za-z0-9_-]{1,30}$/.test(un)) return fail('Username: 2–31 characters, letters, numbers, - and _.', user);
          if (!pass.value) return fail('Type your password.', pass);
          if (reg && pass.value.length < min) return fail('Password needs at least ' + min + ' characters (you typed ' + pass.value.length + ').', pass);
          btn.disabled = true;
          try { if (reg) await C.register(un, pass.value, disp.value || undefined); else await C.login(un, pass.value); dlg.close(); VX.ui.toast('Signed in as ' + C.user.username, 'ok'); const body2 = document.getElementById('side-body'); if (body2 && body2.querySelector('.vx-cloud-auth')) { body2.textContent = ''; U.renderPanel(body2); } }
          catch (e) { fail(e.message); btn.disabled = false; }
        };
        const btn = h('button', { class: 'btn primary block', onclick: go }, reg ? 'Create account' : 'Sign in');
        [user, pass, disp].forEach((i) => i.addEventListener('keydown', (e) => e.key === 'Enter' && go()));
        body.append(VX.ui.segmented([['login', 'Sign in'], ['register', 'Create account']], m, (v) => { m = v; draw(); }), h('div', { style: 'height:10px' }), user, h('div', { style: 'height:6px' }), pass, ...(reg ? [h('div', { style: 'height:6px' }), disp] : []), msg, h('div', { style: 'height:8px' }), btn);
        setTimeout(() => user.focus(), 30);
      };
      draw(); dlg = VX.ui.modal({ title: 'Vextra Cloud', size: 'small', body, onClose: () => { U._authOpen = false; resolve(!!C.user); } });
    });
  };
  U.renderPanel = function (c) {
    const C = VX.cloud;
    const redraw = () => { const body = document.getElementById('side-body'); if (body && c.isConnected) { body.textContent = ''; U.renderPanel(body); } };
    const stat = h('div', { class: 'tag ' + (C.status === 'online' ? 'ok' : C.status === 'offline' ? 'err' : '') , style: 'margin:6px 4px;display:inline-block' }, C.status === 'online' ? 'Connected to ' + C.label() : C.status === 'offline' ? 'Cannot reach ' + C.label() : 'Checking server…');
    c.append(stat, h('button', { class: 'btn sm ghost', title: 'Change server address', onclick: () => VX.app.openSettings() }, VX.icon('settings', 13)));
    if (C.status === 'offline') { const sm = h('div', { class: 'form-error hidden', style: 'margin-top:6px' }); const local = C.isLocal(); const tauri = !!window.__TAURI__;
      c.append(h('div', { class: 'card' }, h('p', {}, local ? (tauri ? 'No Vextra server is running on this computer. Start one with a click – it only accepts connections from this computer and keeps its data in the app folder.' : 'No Vextra server is running on this computer. Start it in a terminal with “npm run server” (in the Vextra folder), then press Retry. The desktop app can start it with one click.') : C.managed() ? 'Cannot reach the server right now. It may be starting up – try again in a minute.' : 'Cannot reach ' + C.base() + '. Check the address in Settings, or start a server on this computer.'),
      h('div', { class: 'row', style: 'display:flex;gap:6px;flex-wrap:wrap' }, local && tauri ? h('button', { class: 'btn sm primary', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Starting…'; try { await C.startLocalServer(); redraw(); return; } catch (er) { sm.textContent = er.message; sm.classList.remove('hidden'); } b.disabled = false; b.textContent = '▶ Start local server'; } }, '▶ Start local server') : null, h('button', { class: 'btn sm', onclick: async () => { await C.init(); redraw(); } }, 'Retry')), sm,
      local && tauri ? h('label', { class: 'cfgp-check', style: 'display:flex;gap:8px;align-items:center;margin-top:8px;font-size:12px' }, (() => { const i = h('input', { type: 'checkbox' }); i.checked = !!VX.app.settings.autoServer; i.onchange = () => { VX.app.set('autoServer', i.checked); }; return i; })(), 'Start it automatically when Vextra opens') : null)); }
    if (!C.user) {
      c.append(h('div', { class: 'card vx-cloud-auth' }, h('h4', {}, 'Sign in to Vextra Cloud'),
        h('p', { style: 'color:var(--muted);margin-top:0' }, 'An account lets you publish sites and games to a public link, collaborate on projects and keep cloud saves and leaderboards.'),
        h('div', { class: 'row', style: 'display:flex;gap:8px;flex-wrap:wrap' }, h('button', { class: 'btn primary', onclick: () => U.authDialog('login') }, 'Sign in…'), h('button', { class: 'btn', onclick: () => U.authDialog('register') }, 'Create account…'))));
      if (C.status === 'online' && !U._autoAsked) { U._autoAsked = true; setTimeout(() => { if (!VX.cloud.user && document.querySelector('.vx-cloud-auth')) U.authDialog('login'); }, 150); } /* opens once per session, the first time the Cloud tab is shown */
      return;
    }
    const u = C.user;
    c.append(h('div', { class: 'card' }, h('div', { style: 'display:flex;gap:12px;align-items:center' }, U.avatarEl(u, 'lg'), h('div', { style: 'flex:1;min-width:0' }, h('b', {}, u.displayName), h('div', { style: 'color:var(--muted)' }, '@' + u.username))),
      h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn sm', onclick: () => account() }, 'Manage account'), h('button', { class: 'btn sm', title: 'Change your profile picture – it is shown in the app, on the website and in Explore', onclick: () => U.pictureDialog().then(redraw) }, 'Profile picture…'), h('button', { class: 'btn sm', title: 'Open the Vextra website already signed in as you', onclick: () => U.openWebsite() }, 'Open website'), h('button', { class: 'btn sm', onclick: async () => { await C.logout(); redraw(); } }, 'Sign out'))));

    
    /* publishing */
    c.append(h('div', { class: 'group-title' }, 'Published'));
    const sites = h('div', {}, h('div', { class: 'empty' }, 'Loading…')); c.append(sites);
    C.sites().then((list) => {
      sites.textContent = ''; if (!list.length) sites.append(h('div', { class: 'empty left', style: 'font-size:12px' }, 'Nothing published yet.'));
      for (const s of list) sites.append(h('div', { class: 'card' }, h('h4', {}, s.title, h('span', { class: 'tag acc' }, s.kind)), h('div', { class: 'url-box' }, h('input', { readonly: true, value: s.url }), h('button', { class: 'btn sm', title: 'Copy link', onclick: () => copy(s.url) }, VX.icon('link', 13)), h('button', { class: 'btn sm', title: 'Open', onclick: () => openUrl(s.url) }, VX.icon('globe', 13))),
        h('div', { class: 'row', style: 'margin-top:8px' }, h('small', { style: 'color:var(--muted)' }, new Date(s.updated).toLocaleString()), h('span', { class: 'spacer' }), h('button', { class: 'btn sm danger', onclick: () => U.unpublish(s).then((ok) => ok && redraw()) }, 'Unpublish'))));
    }).catch((e) => { sites.textContent = ''; sites.append(h('div', { class: 'empty' }, e.message)); });
    c.append(h('button', { class: 'btn primary block', style: 'margin-top:8px', onclick: () => U.publish().then(redraw) }, VX.icon('globe', 14), 'Publish current project…'));

    /* collaboration */
    c.append(h('div', { class: 'group-title' }, 'Collaboration'));
    if (C.link) {
      const box = h('div', { class: 'card' }, h('h4', {}, C.link.name, h('span', { class: 'tag ok' }, C.role || 'synced')), h('p', {}, C.error ? '⚠ ' + C.error : C.lastSync ? 'Last synced ' + new Date(C.lastSync).toLocaleTimeString() : 'Syncing…'));
      box.append(h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: () => C.syncNow().then(redraw) }, VX.icon('refresh', 13), 'Sync now'), h('button', { class: 'btn sm', onclick: () => U.share() }, VX.icon('share', 13), 'Invite / members'), h('button', { class: 'btn sm danger', onclick: async () => { if (await VX.ui.confirm('Stop syncing this folder? Your files stay as they are.', 'Stop sharing')) { await C.unlink(); redraw(); } } }, 'Unlink')));
      if (C.online.length) box.append(h('div', { style: 'margin-top:8px;color:var(--muted);font-size:12px' }, 'Online now: ', C.online.map((o) => h('span', { class: 'tag ok', style: 'margin-right:4px' }, o.user + (o.file ? ' · ' + o.file.split('/').pop() : '')))));
      c.append(box);
    } else {
      c.append(h('div', { class: 'empty left', style: 'font-size:12px' }, 'Work on the same project with other people. Changes sync every few seconds.'), h('button', { class: 'btn block', style: 'margin:4px 0', disabled: !S.root, onclick: () => U.share() }, VX.icon('share', 14), S.root ? 'Share this project…' : 'Open a folder to share'), h('button', { class: 'btn block', style: 'margin:4px 0', onclick: () => U.join() }, VX.icon('plus', 14), 'Join with invite code…'));
    }
  };
  VX.on('cloud', () => { const sb = document.querySelector('#side-title'); if (sb && VX.sidebar.current === 'cloud') { const body = document.getElementById('side-body'); body.textContent = ''; U.renderPanel(body); } });

  async function account() {
    const C = VX.cloud, u = C.user; if (!u) return;
    const dn = h('input', { value: u.displayName });
    const body = h('div', {}, h('div', { style: 'display:flex;gap:14px;align-items:center;margin-bottom:14px' }, h('div', { class: 'avatar lg' }, u.username[0].toUpperCase()), h('div', {}, h('b', {}, '@' + u.username), h('div', { style: 'color:var(--muted)' }, 'Member since ' + new Date(u.created).toLocaleDateString()))),
      VX.ui.field('Display name', dn), h('div', { class: 'row', style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' },
        h('button', { class: 'btn', onclick: async () => { try { await C.updateProfile(dn.value.trim() || u.username); VX.ui.toast('Profile updated', 'ok'); } catch (e) { err(e); } } }, 'Save profile'),
        h('button', { class: 'btn', onclick: async () => { const v = await VX.ui.form({ title: 'Change password', fields: [{ key: 'old', label: 'Current password', type: 'password', required: true }, { key: 'n1', label: 'New password', type: 'password', required: true, hint: 'At least 8 characters' }, { key: 'n2', label: 'Repeat new password', type: 'password', required: true }], validate: (x) => (x.n1 !== x.n2 ? 'The new passwords do not match' : x.n1.length < 8 ? 'Use at least 8 characters' : null), submit: 'Change password' }); if (!v) return; try { await C.changePassword(v.old, v.n1); VX.ui.toast('Password changed', 'ok'); } catch (e) { err(e); } } }, 'Change password…'),
        h('button', { class: 'btn', onclick: async () => { try { await C.logoutOthers(); VX.ui.toast('Signed out of all other devices', 'ok'); } catch (e) { err(e); } } }, 'Sign out other devices')),
      h('div', { class: 'group-title' }, 'Danger zone'), h('button', { class: 'btn danger', onclick: async () => { const v = await VX.ui.form({ title: 'Delete account', danger: true, submit: 'Delete my account', intro: 'This permanently deletes your account, your cloud projects, published sites and cloud saves. Local files on this computer are not affected.', fields: [{ key: 'pw', label: 'Enter your password to confirm', type: 'password', required: true }] }); if (!v) return; try { await C.deleteAccount(v.pw); VX.ui.toast('Account deleted', 'ok'); } catch (e) { err(e); } } }, VX.icon('trash', 14), 'Delete account…'));
    for (const sec of VX.accountSections || []) { try { const box = h('div', { class: 'acc-sec' }); body.insertBefore(box, body.querySelector('.group-title')); sec.render(box, { user: u }); } catch (e) { console.warn('account section', e); } }
    VX.ui.modal({ title: 'Your account', size: 'small', body });
  }

  /* ---------- publish ---------- */
  /* the details shown on the website's play page (sent as manifest.json): Markdown description, tags, version */
  const metaFields = (withDesc = true, d = {}) => [].concat(withDesc ? [{ key: 'description', label: 'Description (Markdown)', type: 'markdown', rows: 5, value: d.description || '' }] : [], [{ key: 'tags', label: 'Tags (optional)', value: (d.tags || []).join(', '), hint: 'Separate with commas, up to 8 – for example: platformer, puzzle' }, { key: 'version', label: 'Version', value: d.version || '1.0.0', hint: 'Shown on the play page, like 1.0.0. Raise it when you publish a change.' }]);
  const metaOut = (v) => ({ description: String(v.description || '').trim().slice(0, 8000), tags: String(v.tags || '').split(/[,#]+/).map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z0-9][a-z0-9 _-]{0,23}$/.test(x)).filter((x, i, l) => l.indexOf(x) === i).slice(0, 8), version: String(v.version || '').trim().slice(0, 20) });
  /* who is publishing: the Vextra account's name and a small picture, so the website shows the account and not a web address */
  const accountCard = async () => {
    const C = VX.cloud, u = C.user || {}; let avatar = '';
    if (u.avatar) { try { const r = await fetch(C.base() + '/api/avatar/' + encodeURIComponent(u.username) + '?v=' + encodeURIComponent(u.avatar)); if (r.ok) { const bmp = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = c.height = 96; c.getContext('2d').drawImage(bmp, 0, 0, 96, 96); if (bmp.close) bmp.close(); avatar = c.toDataURL('image/webp', 0.8); if (!/^data:image\/webp/.test(avatar)) avatar = c.toDataURL('image/jpeg', 0.8); if (avatar.length > 38000) avatar = ''; } } catch { avatar = ''; } }
    return { username: String(u.username || '').trim(), displayName: String(u.displayName || u.username || '').trim(), avatar };
  };
  U.publish = async function () {
    const C = VX.cloud;
    /* a server on this computer (127.0.0.1 / localhost) can only be opened from this computer – offer the public route instead: the person's GitHub Pages, shown on the Vextra website */
    if (C.isLocal()) {
      const ready = !!((await window.native.secret.get('githubToken').catch(() => '')) && VX.app.settings.githubRepo);
      const pick = await new Promise((resolve) => {
        let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
        const b = (label, v, primary) => h('button', { class: 'btn' + (primary ? ' primary' : ''), onclick: () => { fin(v); m.close(); } }, label);
        const m = VX.ui.modal({ title: 'Publish', size: 'small', onClose: () => fin(null), body: h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
          h('p', { style: 'margin:0' }, 'Your server runs on this computer, so a link to it (127.0.0.1) only works here and only while the app is open.'),
          h('p', { style: 'margin:0' }, ready ? 'Publish to your GitHub Pages instead: anyone can open it on the Vextra website at any time, even when your computer is off.' : 'To let anyone open it, set up GitHub Pages once (free). Then it also shows on the Vextra website, even when your computer is off.')),
          actions: [b('Cancel', null), b('This computer only', 'local'), ready ? b('Publish to GitHub Pages', 'github', true) : b('Set up GitHub Pages', 'setup', true)] });
      });
      if (!pick) return; if (pick === 'github') return U.publishGitHub();
      if (pick === 'setup') { VX.integrations && VX.integrations.open && VX.integrations.open(); return; }
    }
    if (!C.user) { U.authDialog('login'); return; }
    const t = VX.tabs.active(); const isGame = t && t.kind === 'game' && t.ctl;
    if (!isGame && !S.root) return VX.ui.toast('Open a project folder (or a game) to publish', 'warn');
    const title0 = isGame ? t.ctl.project.settings.title : VX.path.base(S.root); const slug0 = (isGame ? t.ctl.project.settings.title : VX.path.base(S.root)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'my-site';
    let was = null; try { was = await C.request('GET', '/api/play/' + encodeURIComponent(C.user.username) + '/' + encodeURIComponent(slug0)); } catch { was = null; } /* already published here: bring its details back */
    const v = await VX.ui.form({ title: isGame ? 'Publish game' : 'Publish website', submit: 'Publish', intro: (was && was.title ? 'Already published at this address – publishing again updates it. Its description, tags and version were filled in; raise the version when you change something. ' : '') + (isGame ? 'Your game is exported as one HTML page and hosted at a public link.' : 'Every file in the project folder is uploaded and hosted at a public link. index.html is the home page.'), fields: [{ key: 'title', label: 'Title', value: title0, required: true }, { key: 'slug', label: 'Address name', value: slug0, required: true, hint: `Your link will be ${C.base()}/p/${C.user.username}/<name>/` }].concat(metaFields(true, was && was.title ? { description: was.description, tags: was.tags, version: was.version } : {})), validate: (x) => (/^[a-z0-9][a-z0-9._-]{0,48}$/.test(String(x.slug).trim()) ? null : 'Address: lowercase letters, numbers, - _ . only') });
    if (!v) return; v.title = String(v.title).trim(); v.slug = String(v.slug).trim();
    const shared = VX.hostUI && VX.hostUI.ensureShared ? await VX.hostUI.ensureShared() : null; /* port forward / tunnel, so other people can open the link */
    const note = VX.ui.toast('Publishing…'); try {
      let files, kind = 'site', gameId;
      if (isGame) { files = { 'index.html': await VX.gameExport.toHTML(t.ctl.project, { cloudUrl: shared && shared.on ? shared.url : C.base() }) }; kind = 'game'; gameId = t.ctl.project.settings.id; }
      else { if (t.dirty) await VX.tabs.saveAll(); files = await C.collect(S.root); if (!files['index.html']) { const html = Object.keys(files).find((f) => /\.html?$/i.test(f)); if (!html) throw new Error('No index.html found in this folder.'); } }
      const r = await C.publish(v.slug, { kind, title: v.title, files, gameId, meta: metaOut(v) }); note.remove();
      VX.ui.modal({ title: '🎉 Published', size: 'small', body: h('div', {}, h('p', {}, 'Your ' + (isGame ? 'game' : 'site') + ' is live:'), h('div', { class: 'url-box' }, h('input', { readonly: true, value: r.url }), h('button', { class: 'btn', onclick: () => copy(r.url) }, 'Copy')), h('p', { style: 'color:var(--muted);font-size:12px' }, 'Anyone with this link can see it. Publish again to update it, or unpublish it from the cloud panel.')), actions: [h('button', { class: 'btn primary', onclick: () => openUrl(r.url) }, 'Open')] });
    } catch (e) { note.remove(); err(e); }
  };


  /* ---------- unpublish: a game kept on the user's GitHub is deleted from their repository too ---------- */
  U.unpublish = async function (s) {
    const C = VX.cloud, gh = s.source === 'github' && s.external ? VXGitHub.parseUrl(s.external) : null;
    if (!gh) {
      if (!(await VX.ui.confirm(`Unpublish “${s.title}”? The link will stop working.`, 'Unpublish', { danger: true }))) return false;
      try { await C.unpublish(s.slug); return true; } catch (e) { err(e); return false; }
    }
    const saved = (await window.native.secret.get('githubToken').catch(() => '')) || '';
    const v = await VX.ui.form({ title: 'Unpublish “' + s.title + '”', submit: 'Delete from GitHub and Explore', intro: 'This game is stored in github.com/' + gh.owner + '/' + gh.repo + '. Unpublishing deletes the folder games/' + gh.slug + ' from that repository and removes it from Explore. GitHub then rebuilds the site without it.',
      fields: [{ key: 'token', label: 'GitHub token', type: 'password', value: saved, required: true, hint: 'A classic token (public_repo + workflow) or a fine-grained token with Contents (read and write) for this repository.' }],
      validate: (x) => (VXGitHub.tokenKind(x.token) === 'unknown' ? 'That does not look like a GitHub token (it starts with ghp_ or github_pat_).' : '') });
    if (!v) return false;
    const log = h('ul', { style: 'margin:0;padding-left:18px' }), m = VX.ui.modal({ title: 'Unpublishing', size: 'small', body: log, actions: [] });
    try {
      await VXGitHub.remove({ token: v.token, owner: gh.owner, repo: gh.repo, slug: gh.slug }, { fetch: (u, o) => fetch(u, o), onStep: (t) => log.append(h('li', {}, t)) });
      await window.native.secret.set('githubToken', v.token.trim()).catch(() => {});
      await C.unpublish(s.slug); m.close(); VX.ui.toast('Unpublished and deleted from GitHub', 'ok'); return true;
    } catch (e) {
      m.close();
      if (await VX.ui.confirm('Could not delete it from GitHub: ' + e.message + '\n\nRemove it from Explore only? The files stay in your repository until you delete the folder games/' + gh.slug + '.', 'Remove from Explore only', { danger: true })) { try { await C.unpublish(s.slug); return true; } catch (e2) { err(e2); } }
      return false;
    }
  };


  /* ---------- profile picture + "open the website as me" ---------- */
  const SITE = 'https://xhiddenprojects.github.io/VExtraStudio/';
  /** the round picture (or the first letter) for an account; `u` is { username, displayName, avatar } as the server sends it */
  U.avatarEl = function (u, size) {
    const box = h('div', { class: 'avatar ' + (size || '') }, String((u.displayName || u.username || '?')[0] || '?').toUpperCase());
    if (u.avatar) { const im = new Image(); im.alt = ''; im.decoding = 'async'; im.onload = () => { box.textContent = ''; box.append(im); box.style.padding = '0'; box.style.overflow = 'hidden'; im.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:50%;display:block'; }; im.src = VX.cloud.base() + '/api/avatar/' + encodeURIComponent(u.username) + '?v=' + encodeURIComponent(u.avatar); }
    return box;
  };
  /** any picture → a 192×192 centred crop, WebP/JPEG under 140 KB */
  async function shrink(file) {
    const bmp = await createImageBitmap(file), S = 192, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), k = Math.min(bmp.width, bmp.height);
    g.drawImage(bmp, (bmp.width - k) / 2, (bmp.height - k) / 2, k, k, 0, 0, S, S); if (bmp.close) bmp.close();
    for (const type of ['image/webp', 'image/jpeg']) for (const q of [0.9, 0.8, 0.65, 0.5, 0.35]) { const url = c.toDataURL(type, q); if (url.startsWith('data:' + type) && url.length < 140 * 1024 * 1.33 - 100) return url; }
    throw new Error('That picture could not be made small enough.');
  }
  U.pictureDialog = async function () {
    const C = VX.cloud; if (!C.user) { U.authDialog('login'); return; }
    const prev = h('div', { style: 'display:flex;justify-content:center;margin:8px 0' }, U.avatarEl(C.user, 'lg')), msg = h('div', { class: 'form-error hidden' });
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
    const done = () => { m.close(); };
    const upload = async (f) => { try { msg.classList.add('hidden'); const image = await shrink(f), r = await C.request('PUT', '/api/me/avatar', { image }); C.user = r.user; prev.textContent = ''; prev.append(U.avatarEl(C.user, 'lg')); VX.ui.toast('Profile picture updated – the website shows it too.', 'success'); } catch (e) { msg.textContent = e.message || 'Could not upload the picture.'; msg.classList.remove('hidden'); } };
    file.onchange = () => { if (file.files[0]) upload(file.files[0]); };
    const m = VX.ui.modal({ title: 'Profile picture', size: 'small', body: h('div', {}, prev, h('p', { style: 'color:var(--muted);text-align:center;margin:0' }, 'Shown next to your name in the app, on the website and in Explore. It is cropped to a square.'), msg, file),
      actions: [h('button', { class: 'btn danger', onclick: async () => { try { const r = await C.request('DELETE', '/api/me/avatar'); C.user = r.user; prev.textContent = ''; prev.append(U.avatarEl(C.user, 'lg')); } catch (e) { msg.textContent = e.message; msg.classList.remove('hidden'); } } }, 'Remove'), h('button', { class: 'btn primary', onclick: () => file.click() }, 'Choose a picture…'), h('button', { class: 'btn', onclick: done }, 'Done')] });
    await new Promise((res) => { const t = setInterval(() => { if (!document.body.contains(prev)) { clearInterval(t); res(); } }, 300); });
  };
  /** opens the website signed in as the current account (one-time ticket in the #fragment – never sent to a server) */
  U.openWebsite = async function () {
    const C = VX.cloud; if (!C.user) { U.authDialog('login'); return; }
    try { const r = await C.request('POST', '/api/sync/ticket'); const site = (VX.app.settings.siteUrl && /^https:\/\//.test(VX.app.settings.siteUrl)) ? VX.app.settings.siteUrl.replace(/\/*$/, '/') : SITE; openUrl(site + '#sync=' + encodeURIComponent(r.ticket) + '&server=' + encodeURIComponent(C.base())); }
    catch (e) { VX.ui.toast(e.message || 'Could not open the website.', 'error'); }
  };

  /* ---------- publish to the user's own GitHub (storage + hosting on GitHub Pages) ---------- */
  U.publishGitHub = async function () {
    const C = VX.cloud; /* no Vextra account or running server needed: the page lives on the person's own GitHub Pages and the website reads it from there */
    const saved = (await window.native.secret.get('githubToken').catch(() => '')) || '', repoSaved = VX.app.settings.githubRepo || '';
    if (!saved || !repoSaved) { VX.ui.toast('Set up GitHub Pages in the Integrations tab first.', 'warn'); VX.integrations && VX.integrations.open && VX.integrations.open(); return; }
    /* what can be published: every open game, plus the project folder as a website */
    const cur = VX.tabs.lastGame(), choices = [];
    for (const t of VX.tabs.list()) if (t.kind === 'game' && t.ctl) choices.push({ key: 'game:' + t.id, kind: 'game', tab: t, title: t.ctl.project.settings.title || 'My game', on: !!cur && cur.id === t.id });
    if (S.root) choices.push({ key: 'site', kind: 'site', title: VX.path.base(S.root), on: !choices.length });
    if (!choices.length) return VX.ui.toast('Nothing to publish yet – open a game, or open a website project folder.', 'warn');
    const rows = choices.map((c) => {
      c.box = h('input', { type: 'checkbox', checked: c.on, 'aria-label': 'Publish ' + c.title });
      c.titleIn = h('input', { type: 'text', value: c.title, 'aria-label': 'Title' }); c.slugIn = h('input', { type: 'text', value: VXGitHub.slugOf(c.title), spellcheck: 'false', 'aria-label': 'Address name' });
      c.descIn = VX.markdown.editor({ rows: 4, label: 'Description (Markdown)' }); c.tagsIn = h('input', { type: 'text', placeholder: 'Tags: puzzle, fun' }); c.verIn = h('input', { type: 'text', value: '1.0.0', 'aria-label': 'Version' });
      c.note = h('div', { class: 'as-hint', role: 'status' }); c.dirty = {}; c.descIn.addEventListener('input', () => { c.dirty.d = 1; }); c.tagsIn.addEventListener('input', () => { c.dirty.t = 1; }); c.verIn.addEventListener('input', () => { c.dirty.v = 1; });
      c.slugIn.addEventListener('change', () => { c.slugIn.value = VXGitHub.slugOf(c.slugIn.value); prefill([c]); });
      const body = h('div', { class: 'gh-fields' }, h('label', {}, 'Title', c.titleIn), h('label', {}, 'Address name', c.slugIn), c.note, h('details', {}, h('summary', {}, 'Description, tags and version'), c.descIn, h('div', { style: 'display:flex;gap:6px;margin-top:6px' }, c.tagsIn, c.verIn)));
      const sync = () => { body.style.display = c.box.checked ? '' : 'none'; }; c.box.onchange = sync; sync();
      return h('div', { class: 'gh-row', style: 'border:1px solid var(--border);border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px' },
        h('label', { style: 'display:flex;gap:8px;align-items:center;font-weight:600;cursor:pointer' }, c.box, h('span', {}, (c.kind === 'site' ? '🌐 ' : '🎮 ') + c.title), h('span', { style: 'font-weight:400;opacity:.6;font-size:12px' }, c.kind === 'site' ? 'Website · project folder' : 'Game')), body);
    });
    const all = h('button', { class: 'btn sm', type: 'button', onclick: () => { const on = choices.some((c) => !c.box.checked); choices.forEach((c) => { c.box.checked = on; c.box.onchange(); }); all.textContent = on ? 'Select none' : 'Select all'; } }, choices.every((c) => c.on) ? 'Select none' : 'Select all');
    /* already published? bring its description, tags and version back so a re-publish keeps (and can change) them */
    const prefill = async (list) => {
      try {
        const r = await VXGitHub.published({ token: saved, repo: repoSaved, migrateLegacy: true, slugs: list.map((c) => String(c.slugIn.value).trim()) }, { fetch: (u, o) => fetch(u, o) });
        for (const c of list) { const x = r.items[VXGitHub.slugOf(c.slugIn.value)]; c.note.textContent = x ? 'Already published – this updates it. Description, tags and version were loaded; raise the version when you change something.' : ''; if (!x) continue; if (!c.dirty.d) c.descIn.value = x.description; if (!c.dirty.t) c.tagsIn.value = x.tags.join(', '); if (!c.dirty.v && x.version) c.verIn.value = x.version; }
      } catch { /* offline: the fields keep their defaults */ }
    };
    prefill(choices);
    const picked = await new Promise((resolve) => {
      let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
      const body = h('div', { style: 'display:flex;flex-direction:column;gap:8px;min-width:0' }, h('p', { style: 'margin:0' }, 'Choose what to publish to the public repository “' + repoSaved + '” on your GitHub account. You can pick several. They go live on GitHub Pages and show up in Explore.'), all, ...rows,
        h('p', { class: 'as-hint', style: 'margin:0' }, 'Websites: use relative links (images/a.png, not /images/a.png), because each one lives in its own folder. Only web file types are uploaded; anything else is skipped and listed.'));
      const m = VX.ui.modal({ title: 'Publish a site/game to GitHub Pages', size: 'medium', body, onClose: () => fin(null), actions: [h('button', { class: 'btn', onclick: () => { fin(null); m.close(); } }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => {
        const sel = choices.filter((c) => c.box.checked); if (!sel.length) return VX.ui.toast('Tick at least one game or site.', 'warn');
        const slugs = sel.map((c) => VXGitHub.slugOf(String(c.slugIn.value).trim())); if (new Set(slugs).size !== slugs.length) return VX.ui.toast('Two items have the same address name – change one.', 'warn');
        sel.forEach((c) => { c.titleIn.value = c.titleIn.value.trim(); }); if (sel.some((c) => !c.titleIn.value)) return VX.ui.toast('Every item needs a title.', 'warn');
        sel.forEach((c, k) => { c.slug = slugs[k]; }); fin(sel); m.close(); } }, 'Publish')] });
    });
    if (!picked) return;
    const log = h('ul', { style: 'margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px' }), m = VX.ui.modal({ title: 'Publishing to GitHub', size: 'small', body: log, actions: [] });
    const say = (t2) => { log.append(h('li', {}, t2)); };
    try {
      const shared = VX.hostUI && VX.hostUI.ensureShared ? await VX.hostUI.ensureShared() : null; const items = [], skipped = [], account = await accountCard();
      for (const c of picked) {
        const meta = metaOut({ description: c.descIn.value, tags: c.tagsIn.value, version: c.verIn.value }), base = { slug: c.slug, title: c.titleIn.value.trim(), description: meta.description, tags: meta.tags, pubVersion: meta.version, kind: c.kind, c };
        if (c.kind === 'game') { say('Exporting “' + base.title + '”…'); items.push(Object.assign(base, { html: await VX.gameExport.toHTML(c.tab.ctl.project, { cloudUrl: shared && shared.on ? shared.url : C.base() }) })); }
        else { say('Reading the files of “' + base.title + '”…'); const t = VX.tabs.active(); if (t && t.dirty) await VX.tabs.saveAll(); const sf = VXGitHub.siteFiles(await C.collect(S.root)); if (!sf.files['index.html']) throw new Error('“' + base.title + '” has no index.html in the project folder.'); skipped.push(...sf.skipped.map((x) => x.path + ' – ' + x.why)); items.push(Object.assign(base, { files: sf.files })); }
      }
      const buildScript = await (await fetch('js/cloud/ghbuild.js')).text();
      const r = await VXGitHub.publishMany({ token: saved, repo: repoSaved, migrateLegacy: true, items, vextraUser: C.user ? C.user.username : '', account, version: VX.app.version || '' }, { fetch: (u, o) => fetch(u, o), onStep: say, buildScript });
      if (r.repo && r.repo !== repoSaved) VX.app.set('githubRepo', r.repo); /* remember the repository that was really used */
      const failed = [], online = !!C.user && C.status === 'online'; if (online) say('Adding ' + (r.results.length > 1 ? 'them' : 'it') + ' to your server’s Explore list…');
      for (const res of online ? r.results : []) {
        const it = items.find((x) => x.slug === res.slug), c = it.c, meta = metaOut({ description: c.descIn.value, tags: c.tagsIn.value, version: c.verIn.value }); let last = null;
        for (let i = 0; i < 6; i++) { try { last = await C.request('PUT', '/api/publish/' + encodeURIComponent(res.slug), { external: res.url, kind: res.kind, title: it.title, gameId: c.kind === 'game' ? c.tab.ctl.project.settings.id : undefined, meta }); break; } catch (e) { last = e; if (!/does not say it belongs/.test(String(e.message))) break; await new Promise((rs) => setTimeout(rs, 8000)); } }
        if (last instanceof Error) failed.push(res.slug + ': ' + last.message);
      }
      m.close();
      const web = (res) => SITE + 'play/?g=' + res.share;
      const list = h('div', {}, ...r.results.map((res) => h('div', { style: 'margin-bottom:10px' }, h('div', { style: 'font-weight:600' }, (res.kind === 'site' ? '🌐 ' : '🎮 ') + res.meta.title),
        h('div', { class: 'as-hint' }, 'Link to share this ' + (res.kind === 'site' ? 'site' : 'game') + ' (Vextra website)'), h('div', { class: 'url-box' }, h('input', { readonly: true, value: web(res) }), h('button', { class: 'btn', onclick: () => copy(web(res)) }, 'Copy'), h('button', { class: 'btn', onclick: () => openUrl(web(res)) }, 'Open')),
        h('div', { class: 'as-hint' }, 'Direct page of the ' + (res.kind === 'site' ? 'site' : 'game')), h('div', { class: 'url-box' }, h('input', { readonly: true, value: res.url }), h('button', { class: 'btn', onclick: () => copy(res.url) }, 'Copy')))));
      VX.ui.modal({ title: '🎉 Published on GitHub', size: 'small', body: h('div', {}, h('p', {}, r.results.length > 1 ? 'Everything is live on GitHub Pages and works without your computer running:' : 'It is live on GitHub Pages and works without your computer running:'), list,
        failed.length ? h('p', { style: 'color:var(--warn,#c80);font-size:12px' }, 'Live, but not added to Explore: ' + failed.join(' · ')) : null,
        skipped.length ? h('details', {}, h('summary', {}, skipped.length + ' file(s) were not uploaded'), h('div', { style: 'font-size:12px;opacity:.8;max-height:140px;overflow:auto' }, skipped.slice(0, 80).join('\n'))) : null,
        h('p', { style: 'color:var(--muted);font-size:12px' }, 'It is stored in github.com/' + r.owner + '/' + r.repo + ' – publish again to update it, or delete its folder there (games/ for a game, sites/ for a site) to remove it.')) });
    } catch (e) { m.close(); err(e); }
  };

  /* ---------- share / collaborate ---------- */
  U.share = async function () {
    const C = VX.cloud; if (!C.user) { U.authDialog('login'); return; } if (!S.root) return VX.ui.toast('Open the project folder you want to share', 'warn');
    if (!C.link) { if (!(await VX.ui.confirm(`Upload “${VX.path.base(S.root)}” to ${C.label()} so others can join? Everything in the folder (except node_modules and build folders) is synced.`, 'Upload & share'))) return; try { await C.uploadProject(VX.path.base(S.root)); } catch (e) { return err(e); } }
    let proj; try { proj = (await C.request('GET', '/api/projects/' + C.link.id)).project; } catch (e) { return err(e); }
    const shared = VX.hostUI && VX.hostUI.ensureShared ? await VX.hostUI.ensureShared() : null;
    const body = h('div', {});
    const draw = () => {
      body.textContent = ''; const owner = proj.role === 'owner';
      if (owner && C.isLocal()) body.append(shared && shared.on ? h('div', {}, h('div', { class: 'group-title' }, 'Server address for your collaborators'), h('div', { class: 'url-box' }, h('input', { readonly: true, value: shared.url }), h('button', { class: 'btn', onclick: () => copy(shared.url) }, 'Copy')), h('p', { style: 'color:var(--muted);font-size:12px;margin:4px 0 10px' }, 'They enter this under Settings → Server address' + (shared.config && shared.config.invite ? ', then create an account with the server invite code ' : '') + (shared.config && shared.config.invite ? shared.config.invite : '') + ', then join with the project invite code below.')) : h('p', { style: 'color:var(--muted);font-size:12px' }, 'The server is private, so only this computer can join. Turn on sharing in Settings → Hosting & collaboration (port forward or ghost tunnel) to invite other people.'));
      body.append(owner ? h('div', {}, h('div', { class: 'group-title' }, 'Invite code'), h('div', { class: 'url-box' }, h('input', { readonly: true, value: proj.invite, style: 'font-size:16px;letter-spacing:.12em' }), h('button', { class: 'btn', onclick: () => copy(proj.invite) }, 'Copy'), h('button', { class: 'btn', title: 'Invalidate the old code', onclick: async () => { proj = (await C.request('PATCH', '/api/projects/' + proj.id, { newInvite: true })).project; draw(); } }, 'New code')), h('p', { style: 'color:var(--muted);font-size:12px' }, 'Send this code to a friend. In their Vextra: cloud panel → Join with invite code. They become an editor.')) : h('p', {}, 'You are an ' + proj.role + ' of this project.'));
      body.append(h('div', { class: 'group-title' }, 'Members'));
      const list = h('div', { class: 'members' });
      for (const m of proj.members) list.append(h('div', { class: 'tree-row' }, h('div', { class: 'avatar', style: 'width:24px;height:24px;font-size:12px' }, m.username[0].toUpperCase()), h('span', { class: 'name' }, m.username), m.role === 'owner' || !owner ? h('span', { class: 'tag' }, m.role) : [(() => { const s = h('select', {}, h('option', { value: 'editor' }, 'Editor'), h('option', { value: 'viewer' }, 'Viewer')); s.value = m.role; s.onchange = async () => { proj = (await C.request('POST', `/api/projects/${proj.id}/members`, { username: m.username, role: s.value })).project; draw(); }; return s; })(), h('button', { class: 'iconbtn', title: 'Remove', onclick: async () => { proj = (await C.request('DELETE', `/api/projects/${proj.id}/members`, { username: m.username })).project; draw(); } }, VX.icon('x', 13))]));
      body.append(list);
      if (owner) { const un = h('input', { placeholder: 'username' }); body.append(h('div', { class: 'url-box', style: 'margin-top:8px' }, un, h('button', { class: 'btn', onclick: async () => { try { proj = (await C.request('POST', `/api/projects/${proj.id}/members`, { username: un.value.trim(), role: 'editor' })).project; draw(); } catch (e) { err(e); } } }, 'Add editor'))); }
    };
    draw(); VX.ui.modal({ title: 'Share “' + proj.name + '”', body });
  };
  U.join = async function () {
    const C = VX.cloud; if (!C.user) { U.authDialog('login'); return; }
    const v = await VX.ui.form({ title: 'Join a project', fields: [{ key: 'code', label: 'Invite code', required: true, placeholder: 'ABCDE12345' }], submit: 'Join' }); if (!v) return;
    let parent = window.native.isDesktop ? await window.native.openFolder() : '/projects'; if (!parent) return;
    try { const p = await C.joinProject(v.code, parent); VX.ui.toast('Joined ' + p.name + ' – downloading files…', 'ok'); C.startSync(); } catch (e) { err(e); }
  };
})();
