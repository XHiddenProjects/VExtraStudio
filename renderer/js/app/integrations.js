/* Vextra Studio – Integrations tab: install, configure and remove the optional helpers that live outside the app itself.
   · AI singer (SoulX-Singer): Python + PyTorch + models, set up by the desktop app on request (several GB).
   · Blender: find Blender, install / remove the Vextra add-on, optionally download a portable Blender, open it with the link switched on.
   Nothing here is installed together with the application: it only happens when you press a button on this tab, and Uninstall removes it again. */
(function () {
  const { h } = VX;
  const MB = (n) => (n >= 1024 ? (n / 1024).toFixed(1) + ' GB' : n + ' MB');
  const desktop = () => !!(window.native && window.native.isDesktop);
  const msgOf = (e) => String(e && e.message ? e.message : e || 'Something went wrong.');

  /** log text for an integration (desktop app keeps it in logs/<id>.log) */
  const readLog = async (id) => { try { const n = window.native && window.native.integrations; return n ? String(await n.log(id) || '') : ''; } catch { return ''; } };
  /** live log box: polls while visible; returns { el, stop } */
  function logBox(id, open) {
    const pre = h('pre', { class: 'ig-log', style: 'display:' + (open ? 'block' : 'none') }, '');
    let timer = null, stopped = false;
    const tick = async () => { if (stopped) return; const t = await readLog(id); if (stopped) return; const atEnd = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 24; pre.textContent = t || '(nothing logged yet)'; if (atEnd) pre.scrollTop = pre.scrollHeight; };
    const start = () => { if (!timer) { tick(); timer = setInterval(tick, 1000); } };
    if (open) start();
    return { el: pre, toggle() { const on = pre.style.display === 'none'; pre.style.display = on ? 'block' : 'none'; if (on) start(); else { clearInterval(timer); timer = null; } return on; }, stop() { stopped = true; clearInterval(timer); timer = null; }, refresh: tick };
  }
  /** progress window for a long job (install, update, uninstall) with a bar and a "Show log" switch.
      start(): promise; subscribe(cb): promise of an unsubscribe function; cancel(): optional; logId: which log to show */
  function progress(title, note, start, subscribe, cancel, logId) {
    return new Promise((resolve) => {
      const bar = h('div', { style: 'height:10px;border-radius:6px;background:var(--border,#333);overflow:hidden;margin:10px 0' }, h('i', { style: 'display:block;height:100%;width:1%;background:var(--accent,#5b8cff);transition:width .3s' }));
      const msg = h('div', { style: 'min-height:2.6em;opacity:.85;word-break:break-word;overflow-wrap:anywhere' }, 'Starting…');
      const lb = logId ? logBox(logId, false) : null;
      const showLog = lb ? h('button', { class: 'btn sm ghost', onclick: (e) => { e.currentTarget.textContent = lb.toggle() ? 'Hide log' : 'Show log'; } }, 'Show log') : null;
      let off = null, m = null, fin = false;
      const done = (v) => { if (fin) return; fin = true; try { if (off) off(); } catch { /* ignore */ } if (lb) lb.stop(); resolve(v); };
      m = VX.ui.modal({ title, body: h('div', {}, msg, bar, h('div', { style: 'opacity:.65;font-size:12px;margin-bottom:6px' }, note), showLog, lb ? lb.el : null), actions: cancel ? [h('button', { class: 'btn', onclick: () => cancel() }, 'Cancel')] : [] });
      subscribe((p) => { if (!p) return; bar.firstChild.style.width = Math.max(1, Math.min(100, p.pct || 0)) + '%'; msg.textContent = String(p.msg || ''); }).then((u) => { off = u; }, () => { /* no live progress */ });
      start().then(() => { bar.firstChild.style.width = '100%'; if (m) m.close(); done(true); }, async (e) => {
        if (m) m.close(); const t = msgOf(e);
        if (t !== 'cancelled') { const lg = logId ? logBox(logId, true) : null; VX.ui.modal({ title: 'That did not work', body: h('div', {}, h('p', { style: 'word-break:break-word;overflow-wrap:anywhere' }, t), h('p', { style: 'opacity:.7' }, 'Nothing is lost: press the button again to resume. Common causes: no internet, a full disk, a program still using the files, or a security program blocking them.'), lg ? h('div', {}, h('b', { style: 'font-size:12px' }, 'Log'), lg.el) : null), onClose: () => { if (lg) lg.stop(); } }); }
        done(false);
      });
    });
  }

  /** brand tiles: simple original glyphs in each product's colour (not the products' own logos) */
  const GLYPH = {
    singer: '<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><rect x="17" y="6" width="14" height="24" rx="7" fill="#fff"/><path d="M10 22v2a14 14 0 0 0 28 0v-2M24 38v5M17 43h14" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
    blender: '<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><circle cx="24" cy="26" r="11" fill="none" stroke="#fff" stroke-width="4"/><circle cx="24" cy="26" r="4" fill="#fff"/><path d="M6 30l16-14M26 12h16" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>'
  };
  const BRAND = { singer: ['SoulX-Singer', '#7c5cff'], blender: ['Blender', '#ea7600'] };
  const chip = (text, kind) => h('span', { class: 'ig-chip ' + (kind || '') }, text);
  const card = (id, sub, status, ...kids) => {
    const [name, color] = BRAND[id] || [id, '#555'];
    const icon = h('div', { class: 'ig-icon', style: 'background:' + color }); icon.innerHTML = GLYPH[id] || '';
    return h('div', { class: 'ig-card' }, h('div', { class: 'ig-head' }, icon, h('div', { class: 'ig-title' }, h('b', {}, name), h('div', { class: 'as-hint' }, sub)), status || null), ...kids);
  };
  const row = (...k) => h('div', { class: 'row g6 wrap', style: 'align-items:center' }, ...k.filter(Boolean));
  const btn = (label, fn, opt = {}) => h('button', { class: 'btn sm' + (opt.primary ? ' primary' : ''), title: opt.title || '', disabled: !!opt.disabled, onclick: fn }, label);

  /** log window (also reachable without an install running) */
  function showLog(id, name) {
    const lb = logBox(id, true);
    VX.ui.modal({ title: name + ' – log', body: h('div', {}, lb.el, h('div', { class: 'as-hint', style: 'margin-top:6px' }, 'Install, update and uninstall steps. The installer\'s own output is shown below the line of dashes.')), onClose: () => lb.stop() });
  }
  /** "Check for updates" button: looks up the newest version; when there is one it turns into "Update to …" */
  function updateBtn(id, check, apply) {
    const b = h('button', { class: 'btn sm', title: 'Look for a newer version' }, 'Check for updates');
    let found = null;
    b.onclick = async () => {
      if (found) { const u = found; found = null; b.textContent = 'Check for updates'; await apply(u); return; }
      b.disabled = true; b.textContent = 'Checking…';
      try { const u = await check(); if (u.available) { found = u; b.textContent = 'Update to ' + (u.latest || 'the newest'); b.classList.add('primary'); VX.ui.toast(u.note || 'An update is available.', 'info'); } else { b.textContent = 'Check for updates'; VX.ui.toast(u.note || 'Up to date.', u.latest || u.note ? 'ok' : 'error'); } }
      catch (e) { b.textContent = 'Check for updates'; VX.ui.toast(msgOf(e), 'error'); }
      b.disabled = false;
    };
    return b;
  }

  /* ---------------- AI singer ---------------- */
  async function singerCard(redraw) {
    const AI = VX.aiSinger, N = desktop() && window.native.singer;
    let st = null; if (N) { try { st = await N.status(); } catch { st = null; } }
    const body = []; let chipEl = null;
    if (N && st && st.supported) {
      const state = st.installed ? (st.outdated ? 'Installed – a newer bridge will be applied on the next start' : 'Installed') : st.partial ? 'Half-finished install' : 'Not installed';
      chipEl = chip(st.installed ? 'Installed' : st.partial ? 'Incomplete' : 'Not installed', st.installed ? 'ok' : st.partial ? 'warn' : '');
      body.push(h('div', { class: 'ig-meta' }, h('div', {}, state + (st.size_mb ? ' · ' + MB(st.size_mb) : '') + (st.src_rev ? ' · code ' + st.src_rev : '')), st.size_mb ? h('div', { class: 'as-hint ig-path', title: st.dir }, st.dir) : null));
      body.push(row(
        !st.installed ? btn(st.partial ? 'Resume install' : 'Install…', async () => {
          if (!(await VX.ui.confirm('Install the AI singer? It downloads about 8 GB once (Python 3.10, PyTorch, the SoulX-Singer code and its models) into Vextra Studio\'s own data folder' + (st.gpu ? '.' : '. No NVIDIA graphics card was found, so it will run on the processor, which is slow (minutes per song).') + ' You can uninstall it here any time.', 'Install', { title: 'Install the AI singer?' }))) return;
          await AI.installWithUI(); redraw();
        }, { primary: true }) : null,
        st.installed ? btn('Repair', async () => { if (await VX.ui.confirm('Run the installer again to repair the singer? Finished steps are skipped, nothing is deleted.', 'Repair')) { await AI.installWithUI(); redraw(); } }, { title: 'Re-runs the installer; finished steps are skipped' }) : null,
        st.installed ? updateBtn('singer', N.checkUpdate, async (u) => { await progress('Updating the AI singer', 'The SoulX-Singer code and libraries are refreshed. Your models and voices are kept.', () => N.update(), (cb) => N.onProgress(cb), () => N.cancel(), 'singer'); redraw(); }) : null,
        st.installed || st.partial ? btn('Uninstall', async () => {
          if (!(await VX.ui.confirm('Delete the AI singer (' + MB(st.size_mb) + ': Python, libraries, models and your own voices in its voices folder)? You can install it again later.', 'Delete it', { title: 'Uninstall the AI singer?', danger: true }))) return;
          try { await N.stop(); } catch { /* not running */ }
          if (await progress('Uninstalling the AI singer', 'Deleting its files. Programs that still use them are stopped first.', () => N.remove(), (cb) => N.onProgress(cb), null, 'singer')) VX.ui.toast('The AI singer was removed.', 'ok');
          redraw();
        }) : null,
        st.installed || st.partial ? btn('Show log', () => showLog('singer', 'AI singer')) : null,
        st.installed ? btn('Test it', async () => { try { const p = await N.start(); const i = await AI.health('http://127.0.0.1:' + p, 15000); VX.ui.toast('The singer answers (' + i.engine + ') on port ' + p + '.', 'ok'); } catch (e) { VX.ui.toast(msgOf(e), 'error'); } }) : null,
        st.installed ? btn('Voices folder', () => { window.native.reveal(st.dir + (st.dir.includes('\\') ? '\\voices' : '/voices')); }, { title: 'Drop NAME.wav + NAME.json pairs here to add singers' }) : null));
      /* configure */
      const dev = h('select', { style: 'max-width:100%' }, [['auto', 'Automatic (graphics card if there is one)'], ['cuda', 'Graphics card (NVIDIA)'], ['cpu', 'Processor (slow)']].map(([v, t]) => h('option', { value: v, selected: st.device === v }, t)));
      const port = h('input', { type: 'number', min: 1024, max: 65535, value: st.port, style: 'width:90px' });
      body.push(h('b', { style: 'font-size:12px' }, 'Configure'), row(h('label', { style: 'display:flex;flex-direction:column;gap:3px;width:100%' }, 'Run on', dev), h('label', {}, 'Port ', port), btn('Save', async () => { try { await N.setConfig(dev.value, parseInt(port.value, 10) || 8765); if (AI) AI.setUrl('http://127.0.0.1:' + (parseInt(port.value, 10) || 8765)); VX.ui.toast('Saved. The singer restarts the next time you use it.', 'ok'); } catch (e) { VX.ui.toast(msgOf(e), 'error'); } })));
      body.push(h('div', { class: 'as-hint' }, 'English lyrics for now. Extra voices: put NAME.wav and NAME.json (a short reference recording and its metadata, see the SoulX-Singer docs) in the voices folder.'));
    } else {
      body.push(h('div', { class: 'as-hint' }, desktop() ? 'This system cannot run the built-in singer.' : 'The one-click install belongs to the desktop app. In a browser, start the bridge yourself (tools/singing-bridge/bridge.py, or its --demo mode) and enter its address below.'));
    }
    if (AI) {
      const url = h('input', { type: 'text', value: AI.getUrl(), style: 'min-width:0;width:100%' });
      body.push(h('b', { style: 'font-size:12px' }, 'Singing bridge address'), row(url, btn('Save', () => { try { AI.setUrl(AI.cleanUrl(url.value)); VX.ui.toast('Saved.', 'ok'); } catch (e) { VX.ui.toast(msgOf(e), 'error'); } }), btn('Check', async () => { try { const i = await AI.health(url.value); VX.ui.toast('Connected: ' + i.engine, 'ok'); } catch (e) { VX.ui.toast(msgOf(e), 'error'); } })));
    }
    return card('singer', 'Sung solo and choir vocals for the Music studio. Open source, runs on your computer; nothing is installed until you press Install.', chipEl, ...body);
  }

  /* ---------------- Blender ---------------- */
  async function blenderCard(redraw) {
    const B = VX.blender, N = desktop() && window.native.blender;
    let st = null; if (N) { try { st = await N.status(); } catch { st = null; } }
    const body = []; let chipEl = null;
    if (N && st) {
      chipEl = chip(st.found.length ? (st.managed_installed ? 'Installed · ' + (st.managed_version || '') : st.found.length + ' found') : 'Not installed', st.found.length ? 'ok' : '');
      if (!st.found.length) body.push(h('div', { class: 'as-hint' }, 'No Blender was found on this computer.'));
      for (const f of st.found) {
        body.push(h('div', { style: 'border:1px solid var(--border,#333);border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px' },
          h('div', {}, h('b', {}, 'Blender ' + f.version), h('span', { class: 'as-hint' }, f.kind === 'managed' ? ' · downloaded by Vextra Studio' : ' · installed on this computer'), h('div', { class: 'as-hint', style: 'word-break:break-all' }, f.path)),
          row(f.addon ? h('span', { style: 'color:var(--ok,#4caf50)' }, '✔ Vextra add-on installed') : h('span', { class: 'as-hint' }, 'Vextra add-on not installed'),
            f.addon ? btn('Remove add-on', async () => { try { await N.removeAddon(f.path); VX.ui.toast('The add-on was removed from Blender ' + f.version + '.', 'ok'); } catch (e) { VX.ui.toast(msgOf(e), 'error'); } redraw(); })
              : btn('Install add-on', async () => { try { const d = await N.installAddon(f.path); VX.ui.toast('Add-on installed in ' + d, 'ok'); } catch (e) { VX.ui.toast(msgOf(e), 'error'); } redraw(); }, { primary: true }),
            btn('Open Blender', async () => { try { if (!f.addon) await N.installAddon(f.path); await N.launch(f.path); VX.ui.toast('Blender is starting with the Vextra add-on switched on. In its 3D view press N → Vextra → Start link.', 'ok'); } catch (e) { VX.ui.toast(msgOf(e), 'error'); } redraw(); }, { title: 'Installs the add-on if needed, starts Blender and switches the add-on on' }))));
      }
      body.push(row(
        st.managed_supported && !st.managed_installed ? btn('Download Blender 5.2 LTS…', async () => {
          if (!(await VX.ui.confirm('Download the newest Blender 5.2 LTS (a few hundred MB; the LTS line gets security fixes until July 2028) from download.blender.org into Vextra Studio\'s own data folder? It does not touch an existing Blender and is removed again with “Remove downloaded Blender”.', 'Download', { title: 'Download Blender?' }))) return;
          await progress('Downloading Blender', 'This happens once. Blender is free and open source (blender.org).', () => N.installPortable(), (cb) => N.onProgress(cb), () => N.cancel(), 'blender'); redraw();
        }, { primary: !st.found.length }) : null,
        st.managed_installed ? updateBtn('blender', N.checkUpdate, async () => { await progress('Updating Blender', 'Downloads the newest 5.2 LTS build and replaces the downloaded Blender. Your own Blender installs are not touched.', () => N.installPortable(), (cb) => N.onProgress(cb), () => N.cancel(), 'blender'); redraw(); }) : null,
        st.managed_installed ? btn('Remove downloaded Blender', async () => { if (await VX.ui.confirm('Delete the Blender that Vextra Studio downloaded (' + MB(st.managed_size_mb) + ')? Your own Blender installs are not touched.', 'Delete it', { danger: true, title: 'Remove downloaded Blender?' })) { if (await progress('Removing Blender', 'Deleting its files. A running Blender from this folder is closed first.', () => N.removePortable(), (cb) => N.onProgress(cb), null, 'blender')) VX.ui.toast('Removed.', 'ok'); redraw(); } }) : null,
        st.managed_installed ? btn('Show log', () => showLog('blender', 'Blender')) : null));
      if (!st.managed_supported && !st.found.length) body.push(h('div', { class: 'as-hint' }, 'Install Blender from blender.org first (a portable download is not offered on this system), then come back here.'));
    } else {
      body.push(h('div', { class: 'as-hint' }, 'The one-click add-on install belongs to the desktop app. In a browser: in Blender use Edit → Preferences → Add-ons → Install from Disk… and pick tools/blender-addon/vextra_tools.py.'));
    }
    if (B) {
      const port = h('input', { type: 'number', min: 1024, max: 65535, value: B.cfg.port, style: 'width:90px' }), key = h('input', { type: 'text', value: B.cfg.key || '', placeholder: 'pairing key from Blender', style: 'min-width:0;width:100%' });
      const auto = h('input', { type: 'checkbox', checked: B.cfg.auto !== false });
      const stat = h('span', { class: 'as-hint' }, B.state.connected ? '● connected' : '○ not connected');
      body.push(h('b', { style: 'font-size:12px' }, 'Configure the link'), row(h('label', {}, 'Port ', port), key, h('label', {}, auto, ' auto-update linked models')),
        row(btn('Save', () => { B.cfg.port = parseInt(port.value, 10) || 7788; B.cfg.key = key.value.trim(); B.cfg.auto = auto.checked; B.saveCfg(); VX.ui.toast('Saved.', 'ok'); }), btn('Test connection', async () => { B.cfg.port = parseInt(port.value, 10) || 7788; B.cfg.key = key.value.trim(); B.saveCfg(); const i = await B.ping(); stat.textContent = B.state.connected ? '● connected to Blender ' + ((i && i.version) || '') : '○ ' + (B.state.error || 'not connected'); }), stat),
        h('div', { class: 'as-hint' }, 'The link only works on this computer (127.0.0.1) and every request needs the key. Pull and push models in Assets → 3D Models → 🟠 Blender.'));
    }
    return card('blender', 'Live link with Blender and one-click .glb export. The add-on is only installed when you press the button and can be removed here.', chipEl, ...body);
  }

  /* ---------------- accounts: your own payment / store details (public identifiers only) ---------------- */
  const AKEY = 'vx-accounts';
  const accounts = {
    all() { try { return JSON.parse(localStorage.getItem(AKEY) || '{}') || {}; } catch { return {}; } },
    get(id) { const v = accounts.all()[id]; return v && typeof v === 'object' ? v : null; },
    set(id, obj) { const all = accounts.all(); all[id] = obj; try { localStorage.setItem(AKEY, JSON.stringify(all)); return true; } catch { return false; } }
  };
  const ext = async (url) => { try { if (window.native && window.native.openExternal) await window.native.openExternal(url); else window.open(url, '_blank', 'noopener,noreferrer'); } catch (e) { VX.ui.toast(String(e && e.message ? e.message : e), 'error'); } };
  const httpsOk = (v) => !v || /^https:\/\/[^\s]+$/i.test(v);
  /** the account-type integrations. Short on purpose: only what the app can actually use; products and prices live in each game / site (Store & payments). */
  const ACCOUNTS = {
    stripe: { sub: 'Take card payments on your website – one-time, monthly or yearly.', link: 'https://dashboard.stripe.com/payment-links', linkText: 'Open Stripe', fields: [],
      steps: ['In Stripe create a Payment Link for each product.', 'Paste each link into that product (Site ▸ Payments).', 'Add the webhook https://YOUR-SITE/api/pay/stripe and give its signing secret to your server as STRIPE_WEBHOOK_SECRET.'] },
    lemonsqueezy: { sub: 'Merchant of record: handles VAT and sales tax for you.', link: 'https://app.lemonsqueezy.com/products', linkText: 'Open Lemon Squeezy', fields: [],
      steps: ['In Lemon Squeezy create a product and copy its checkout link.', 'Paste the link into the product (Site ▸ Payments).', 'Add the webhook https://YOUR-SITE/api/pay/lemonsqueezy and give its signing secret to your server as LEMONSQUEEZY_WEBHOOK_SECRET.'] },
    paypal: { sub: 'PayPal checkout for one-time purchases and subscriptions – the server sets the price.', link: 'https://developer.paypal.com/dashboard/applications', linkText: 'PayPal developer dashboard', fields: [],
      steps: ['In the PayPal developer dashboard create an app and note its Client ID and Secret.', 'Give them to your server as PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET (set PAYPAL_ENV=live when you go live) – never paste them here.', 'For subscriptions create a plan in PayPal and put its id (P-…) into the product (Site ▸ Payments).'] },
    stores: { sub: 'Google Play, App Store and Microsoft Store purchases for your game.', link: 'https://play.google.com/console', linkText: 'Play Console', fields: [['prefix', 'Product id prefix (usually your package / bundle id)', 'com.yourstudio.yourgame', 'id']],
      steps: ['Create each product in the store console (one-time, pack or subscription).', 'Put its id into the matching item (More ▸ 🛒 Store & payments).', 'Your packaged app talks to the store through window.VXStore (see Docs).'] },
    steam: { sub: 'Sell extra content or items for your game on Steam.', link: 'https://partner.steamgames.com/', linkText: 'Steamworks', fields: [['appId', 'Steam App ID', '1234567', 'id']],
      steps: ['Create the items / DLC in Steamworks.', 'Put each id into the matching item (More ▸ 🛒 Store & payments).', 'A Steam build needs a wrapper that implements window.VXStore (for example steamworks.js).'] },
    revenuecat: { sub: 'One account for every store: subscriptions and purchases.', link: 'https://app.revenuecat.com/', linkText: 'Open RevenueCat', fields: [['entitlement', 'Entitlement id', 'premium', 'id'], ['keyApple', 'Public SDK key – Apple', 'appl_…', 'id'], ['keyGoogle', 'Public SDK key – Google', 'goog_…', 'id']],
      steps: ['In RevenueCat add your products and one entitlement.', 'Copy the PUBLIC SDK keys (appl_ / goog_) – never a secret key.', 'Choose RevenueCat in More ▸ 💰 Paywall; these values fill in for you.'] },
    patreon: { sub: 'Let fans support you every month. Adds a button to your sites.', link: 'https://www.patreon.com/', linkText: 'Open Patreon', fields: [['url', 'Your Patreon page', 'https://www.patreon.com/yourname', 'https']],
      steps: ['Create your Patreon page.', 'Paste its address here.', 'In the website builder press “Add my links” to put it on a page.'] },
    kofi: { sub: 'Tips and a shop with no monthly fee. Adds a support button to your sites.', link: 'https://ko-fi.com/', linkText: 'Open Ko-fi', fields: [['url', 'Your Ko-fi page', 'https://ko-fi.com/yourname', 'https']],
      steps: ['Create your Ko-fi page.', 'Paste its address here.', 'In the website builder press “Add my links” to put it on a page.'] },
    itch: { sub: 'Publish your game on itch.io and set your own price.', link: 'https://itch.io/game/new', linkText: 'New itch.io game', fields: [['url', 'Your itch.io page', 'https://yourname.itch.io/yourgame', 'https']],
      steps: ['Export your game as HTML in Vextra Studio and zip it.', 'Upload the zip on itch.io and tick “This file will be played in the browser”.', 'Paste the page address here to link it from your sites.'] },
    discord: { sub: 'A community server for players and customers.', link: 'https://discord.com/developers/docs/intro', linkText: 'Discord', fields: [['url', 'Invite link', 'https://discord.gg/…', 'https']],
      steps: ['Create a server and a permanent invite link.', 'Paste the link here.', 'In the website builder press “Add my links” to put it on a page.'] },
    github: { sub: 'Host a site for free with GitHub Pages (static pages only).', link: 'https://pages.github.com/', linkText: 'GitHub Pages', fields: [['url', 'Your GitHub Pages address', 'https://yourname.github.io/yoursite/', 'https']],
      steps: ['Export your site and upload the public/ folder to a GitHub repository.', 'In the repository settings turn on Pages.', 'Pages is static: members, forms and payments need the exported Node server instead.'] }
  };
  const G = (inner) => '<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true">' + inner + '</svg>';
  Object.assign(GLYPH, {
    stripe: G('<rect x="7" y="12" width="34" height="24" rx="4" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M7 20h34" stroke="#fff" stroke-width="4"/><path d="M13 29h9" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>'),
    lemonsqueezy: G('<ellipse cx="24" cy="26" rx="14" ry="11" fill="#fff"/><path d="M34 14c2-3 5-4 7-3-1 3-3 5-6 6" fill="#fff"/>'),
    paypal: G('<path d="M16 38l4-24h10a7 7 0 0 1 0 14h-7" fill="none" stroke="#fff" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>'),
    stores: G('<path d="M11 16h26l-2 22H13z" fill="none" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/><path d="M18 20v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#fff" stroke-width="3.5"/>'),
    steam: G('<circle cx="24" cy="24" r="6" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M24 6v8M24 34v8M6 24h8M34 24h8M11 11l6 6M31 31l6 6M37 11l-6 6M17 31l-6 6" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>'),
    revenuecat: G('<circle cx="24" cy="24" r="14" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M24 15v18M19 19h8a3.5 3.5 0 0 1 0 7h-6a3.5 3.5 0 0 0 0 7h9" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>'),
    patreon: G('<circle cx="29" cy="20" r="9" fill="#fff"/><rect x="10" y="9" width="5" height="30" fill="#fff"/>'),
    kofi: G('<path d="M9 18h24v10a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8z" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M33 20h3a4 4 0 0 1 0 8h-3" fill="none" stroke="#fff" stroke-width="3.5"/>'),
    itch: G('<path d="M10 14h28l3 8a5 5 0 0 1-9 2 5 5 0 0 1-8 0 5 5 0 0 1-8 0 5 5 0 0 1-9-2z" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/><path d="M14 28v10h20V28" fill="none" stroke="#fff" stroke-width="3.2"/>'),
    discord: G('<path d="M12 14c4-2 8-3 12-3s8 1 12 3c3 6 4 12 3 18-3 2-6 3-9 3l-2-3c-2 1-6 1-8 0l-2 3c-3 0-6-1-9-3-1-6 0-12 3-18z" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/><circle cx="19" cy="25" r="2.5" fill="#fff"/><circle cx="29" cy="25" r="2.5" fill="#fff"/>'),
    github: G('<path d="M24 8a16 16 0 0 0-5 31c1 .2 1.300-.4 1.300-.9v-3c-4.500 1-5.500-2-5.500-2-.8-2-1.800-2.500-1.800-2.500-1.500-1 .1-1 .1-1 1.600.1 2.500 1.700 2.500 1.700 1.500 2.500 3.800 1.800 4.700 1.400.2-1 .6-1.800 1-2.200-3.600-.4-7.300-1.800-7.300-8 0-1.800.6-3.200 1.600-4.300-.2-.4-.7-2 .2-4.300 0 0 1.300-.4 4.400 1.600a15 15 0 0 1 8 0c3-2 4.400-1.600 4.400-1.600.9 2.300.3 3.900.2 4.300 1 1.100 1.600 2.500 1.600 4.300 0 6.200-3.700 7.600-7.300 8 .6.500 1.100 1.500 1.100 3v4.400c0 .5.300 1.100 1.300.9A16 16 0 0 0 24 8z" fill="#fff"/>')
  });
  Object.assign(BRAND, { stripe: ['Stripe', '#635bff'], lemonsqueezy: ['Lemon Squeezy', '#c99a00'], paypal: ['PayPal', '#0070ba'], stores: ['App stores', '#2a7de1'], steam: ['Steam', '#1b2838'], revenuecat: ['RevenueCat', '#f2545b'], patreon: ['Patreon', '#f96854'], kofi: ['Ko-fi', '#29abe0'], itch: ['itch.io', '#fa5c5c'], discord: ['Discord', '#5865f2'], github: ['GitHub Pages', '#24292f'] });
  const isSet = (cur) => !!cur && (cur.on || Object.entries(cur).some(([k, v]) => k !== 'on' && v));
  function accountCard(id) {
    const D = ACCOUNTS[id], chipEl = chip(isSet(accounts.get(id)) ? 'Ready' : 'Not set up', isSet(accounts.get(id)) ? 'ok' : '');
    const refresh = () => { const on = isSet(accounts.get(id)); chipEl.textContent = on ? 'Ready' : 'Not set up'; chipEl.className = 'ig-chip ' + (on ? 'ok' : ''); setBtn.textContent = on ? 'Edit' : 'Set up'; };
    const setBtn = btn('Set up', () => setup(id, refresh), { primary: true });
    const c = card(id, D.sub, chipEl, row(setBtn, btn(D.linkText, () => ext(D.link))));
    refresh(); return c;
  }
  /** the small set-up window: the steps, and only the few values the app can use */
  function setup(id, done) {
    const D = ACCOUNTS[id], cur = accounts.get(id) || {}, inputs = {};
    const form = D.fields.map(([k, label, ph, kind]) => { const i = h('input', { type: 'text', value: cur[k] || '', placeholder: ph, spellcheck: 'false', autocomplete: 'off', style: 'width:100%;min-width:0' }); inputs[k] = [i, kind, label]; return h('label', { class: 'ig-field' }, h('span', { class: 'as-hint' }, label), i); });
    const useIt = h('input', { type: 'checkbox' }); useIt.checked = !!cur.on || (!D.fields.length && isSet(cur));
    const body = h('div', { style: 'display:flex;flex-direction:column;gap:10px;min-width:0' }, h('p', { style: 'margin:0' }, D.sub), h('ol', { style: 'margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px' }, D.steps.map((t) => h('li', {}, t))), ...form,
      D.fields.length ? null : h('label', { class: 'row g6' }, useIt, 'I use ' + (BRAND[id] || [id])[0] + ' (shows it as ready)'), h('div', { class: 'as-hint' }, 'Only public details are stored, on this computer. Secrets belong in your server’s environment variables – never here.'));
    const m = VX.ui.modal({ title: (BRAND[id] || [id])[0], body, actions: [btn(D.linkText, () => ext(D.link)), btn('Cancel', () => m.close()), btn('Save', () => {
      const o = {}; for (const k of Object.keys(inputs)) { const [i, kind, label] = inputs[k], v = i.value.trim().slice(0, 300); if (kind === 'https' && !httpsOk(v)) return VX.ui.toast(label + ' must be an https:// link.', 'error'); if (/(^|_)(sk_|rk_|whsec_)/i.test(v) || /secret/i.test(v)) return VX.ui.toast('That looks like a secret key. Only public identifiers belong here.', 'error'); o[k] = v; }
      if (!D.fields.length) o.on = useIt.checked;
      accounts.set(id, o); VX.ui.toast('Saved on this computer.', 'ok'); m.close(); done && done();
    }, { primary: true })] });
  }
  /** GitHub Pages: publish games to the user's own GitHub. The token stays in the OS keychain (desktop) – the button to publish only exists once this is set up */
  async function githubCard() {
    const ready = async () => !!((await window.native.secret.get('githubToken').catch(() => '')) && VX.app.settings.githubRepo);
    const chipEl = chip('Not set up'), pubBtn = btn('Publish a site/game…', () => VX.cloudUI && VX.cloudUI.publishGitHub(), { primary: true, disabled: true, title: 'Choose games and websites to publish to your GitHub Pages' });
    const setBtn = btn('Set up', () => setupGitHub(refresh)); const rm = btn('Remove', async () => { await window.native.secret.set('githubToken', '').catch(() => {}); VX.app.set('githubRepo', ''); VX.ui.toast('GitHub Pages removed from this computer.', 'ok'); refresh(); });
    async function refresh() { const on = await ready(); chipEl.textContent = on ? 'Ready' : 'Not set up'; chipEl.className = 'ig-chip ' + (on ? 'ok' : ''); setBtn.textContent = on ? 'Edit' : 'Set up'; pubBtn.disabled = !on; rm.hidden = !on; pubBtn.hidden = !on; }
    const c = card('github', 'Publish your games and websites to your own GitHub account and share them from GitHub Pages and the Vextra website (free, public – no server needed).', chipEl, row(pubBtn, setBtn, rm, btn('GitHub Pages', () => ext('https://pages.github.com/')))); refresh(); return c;
  }
  function setupGitHub(done) {
    const tok = h('input', { type: 'password', placeholder: 'ghp_… or github_pat_…', autocomplete: 'off', spellcheck: 'false', style: 'width:100%;min-width:0' }), repo = h('input', { type: 'text', value: VX.app.settings.githubRepo || 'vextrastudio-libs', spellcheck: 'false', style: 'width:100%;min-width:0' });
    const body = h('div', { style: 'display:flex;flex-direction:column;gap:10px;min-width:0' }, h('p', { style: 'margin:0' }, 'Vextra saves each game in a public repository on your GitHub account and turns on GitHub Pages for it. The repository is created for you if it does not exist.'),
      h('label', { class: 'ig-field' }, h('span', { class: 'as-hint' }, 'GitHub token'), tok), h('div', { class: 'as-hint' }, 'Classic token: scopes “public_repo” and “workflow”. Fine-grained token: Contents, Pages and Workflows (read and write), plus Administration to let Vextra create the repository. It is kept on this computer and only sent to github.com. Leave empty to keep the saved one.'),
      h('label', { class: 'ig-field' }, h('span', { class: 'as-hint' }, 'Repository name'), repo));
    const m = VX.ui.modal({ title: 'GitHub Pages', body, actions: [btn('Cancel', () => m.close()), btn('Save', async () => {
      const t = tok.value.trim(), r = repo.value.trim(), have = (await window.native.secret.get('githubToken').catch(() => '')) || '';
      if (!/^[A-Za-z0-9_.-]{1,100}$/.test(r)) return VX.ui.toast('The repository name can only use letters, numbers, - _ .', 'error');
      if (t && !/^(ghp_|github_pat_|gho_|ghs_)/.test(t)) return VX.ui.toast('That does not look like a GitHub token (it starts with ghp_ or github_pat_).', 'error');
      if (!t && !have) return VX.ui.toast('Paste a GitHub token.', 'error');
      if (t) await window.native.secret.set('githubToken', t).catch(() => {}); VX.app.set('githubRepo', r); VX.ui.toast('GitHub Pages is ready.', 'ok'); m.close(); done && done();
    }, { primary: true })] });
  }
  /** shown in the site builder under the provider choice */
  const accountHint = (p) => (isSet(accounts.get(p)) ? 'Marked as ready in Integrations.' : 'Tip: mark it as ready in the Integrations tab.');

  /* ---------------- the page: cards grouped by category ---------------- */
  const CATS = [
    { id: 'ai', title: 'AI & audio', sub: 'Make music and vocals', items: [['singer', singerCard]] },
    { id: 'art', title: '3D & art', sub: 'Create models and animation', items: [['blender', blenderCard]] },
    { id: 'web', title: 'Payments for websites', sub: 'Earn from sites you build', items: [['stripe', async () => accountCard('stripe')], ['lemonsqueezy', async () => accountCard('lemonsqueezy')], ['paypal', async () => accountCard('paypal')]] },
    { id: 'game', title: 'Stores & subscriptions for games', sub: 'Earn from games you make', items: [['stores', async () => accountCard('stores')], ['steam', async () => accountCard('steam')], ['revenuecat', async () => accountCard('revenuecat')]] },
    { id: 'share', title: 'Publish & share', sub: 'Put your work in front of people', items: [['itch', async () => accountCard('itch')], ['github', githubCard], ['discord', async () => accountCard('discord')]] },
    { id: 'support', title: 'Support from fans', sub: 'Memberships and tips', items: [['patreon', async () => accountCard('patreon')], ['kofi', async () => accountCard('kofi')]] }
  ];
  async function renderPage(c) {
    c.textContent = '';
    let filter = 'all'; const box = h('div', {}, h('div', { class: 'as-hint' }, 'Loading…')), chips = h('div', { class: 'ig-chips', role: 'tablist' });
    const draw = async () => {
      chips.textContent = ''; [['all', 'All']].concat(CATS.map((k) => [k.id, k.title])).forEach(([id, t]) => chips.append(h('button', { class: 'ig-filter' + (filter === id ? ' on' : ''), role: 'tab', 'aria-selected': filter === id ? 'true' : 'false', onclick: () => { filter = id; draw(); } }, t)));
      const secs = [];
      for (const k of CATS) { if (filter !== 'all' && filter !== k.id) continue; const kids = []; for (const [, f] of k.items) { try { kids.push(await f(draw)); } catch (e) { kids.push(h('div', { class: 'ig-card' }, 'Could not show this integration: ' + msgOf(e))); } } secs.push(h('section', { class: 'ig-sec' }, h('h2', {}, k.title, h('small', {}, ' – ' + k.sub)), h('div', { class: 'ig-grid' }, ...kids))); }
      box.textContent = ''; box.append(...secs);
    };
    c.append(h('div', { class: 'page ig-page' }, h('h1', {}, 'Integrations'), h('p', { class: 'lead' }, 'Helpers that make your games and websites better – and help them earn. Nothing here is installed with Vextra Studio: press Install on a card, and Uninstall removes it again. Payment and store cards only keep your public identifiers.'), chips, box));
    draw();
  }
  const open = () => VX.tabs.open({ kind: 'page', key: 'page:integrations', title: 'Integrations', icon: 'plugin', render: renderPage });
  /** the sidebar entry only points at the tab */
  function renderPanel(c) { c.textContent = ''; c.append(h('div', { style: 'padding:12px;display:flex;flex-direction:column;gap:10px' }, h('div', { class: 'as-hint' }, 'Integrations open in their own tab, as a grid.'), h('button', { class: 'btn primary', onclick: open }, 'Open Integrations'))); open(); }
  /* ---------------- integration hub: anything that wants to be usable by the AI (and by plugins) registers here ---------------- */
  const hubMap = new Map();
  const hub = {
    /** register({id, name, about, actions: { actionName: { about, args?, run: async (args) => 'text result' } }}) – returns an "unregister" function */
    register(def) {
      if (!def || !/^[a-z0-9][a-z0-9_-]{0,40}$/.test(String(def.id || ''))) throw new Error('An integration needs an id like "my-tool".');
      const actions = {}; for (const [k, a] of Object.entries(def.actions || {})) if (a && typeof a.run === 'function' && /^[a-z0-9_]{1,40}$/.test(k)) actions[k] = { about: String(a.about || '').slice(0, 300), args: String(a.args || '').slice(0, 200), run: a.run };
      hubMap.set(def.id, { id: def.id, name: String(def.name || def.id).slice(0, 60), about: String(def.about || '').slice(0, 400), actions, plugin: def.plugin || '' });
      return () => hubMap.delete(def.id);
    },
    list() { return [...hubMap.values()].map((i) => ({ id: i.id, name: i.name, about: i.about, actions: Object.entries(i.actions).map(([k, a]) => ({ name: k, about: a.about, args: a.args })) })); },
    async call(id, action, args) {
      const i = hubMap.get(String(id)); if (!i) return 'No integration called "' + id + '". Installed: ' + ([...hubMap.keys()].join(', ') || 'none') + '.';
      const a = i.actions[String(action)]; if (!a) return i.name + ' has no action "' + action + '". It has: ' + (Object.keys(i.actions).join(', ') || 'none') + '.';
      try { const r = await a.run(args && typeof args === 'object' ? args : {}); return typeof r === 'string' ? r : JSON.stringify(r == null ? 'Done.' : r); } catch (e) { return i.name + ' failed: ' + (e && e.message || e); }
    },
  };
  VX.integrations = { hub, renderPanel, renderPage, open, progress, showLog, accounts, accountHint, setup };
})();
