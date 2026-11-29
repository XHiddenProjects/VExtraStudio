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
  const ext = (url) => { try { if (window.native && window.native.openExternal) window.native.openExternal(url); else window.open(url, '_blank', 'noopener,noreferrer'); } catch { /* ignore */ } };
  const httpsOk = (v) => !v || /^https:\/\/[^\s]+$/i.test(v);
  /** the descriptions of the account-type integrations. kind 'https' fields must be https links. */
  const ACCOUNTS = {
    stripe: { sub: 'Take payments on your website: one-time, monthly or yearly. Your Stripe Payment Links; members unlock paid pages automatically.', color: '#635bff', link: 'https://dashboard.stripe.com/payment-links', linkText: 'Open Stripe',
      fields: [['once', 'Payment Link – one time', 'https://buy.stripe.com/…', 'https'], ['month', 'Payment Link – monthly', 'https://buy.stripe.com/…', 'https'], ['year', 'Payment Link – yearly', 'https://buy.stripe.com/…', 'https']],
      note: 'Site ▸ Paywall can fill its plans from these links. In Stripe add the webhook https://YOUR-SITE/api/pay/stripe and give the signing secret to your server as STRIPE_WEBHOOK_SECRET – never enter secrets here.' },
    lemonsqueezy: { sub: 'Merchant of record that handles VAT and sales tax for you. One-time, monthly or yearly checkout links for your site.', color: '#e0b100', link: 'https://app.lemonsqueezy.com/products', linkText: 'Open Lemon Squeezy',
      fields: [['once', 'Checkout link – one time', 'https://YOUR-STORE.lemonsqueezy.com/checkout/buy/…', 'https'], ['month', 'Checkout link – monthly', 'https://…', 'https'], ['year', 'Checkout link – yearly', 'https://…', 'https']],
      note: 'In Lemon Squeezy add the webhook https://YOUR-SITE/api/pay/lemonsqueezy and give its signing secret to your server as LEMONSQUEEZY_WEBHOOK_SECRET – never enter secrets here.' },
    stores: { sub: 'Google Play, App Store and Microsoft Store in-app purchases for your game. Saves your product-id prefix so the Paywall can suggest ids.', color: '#2a7de1', link: 'https://play.google.com/console', linkText: 'Play Console',
      fields: [['prefix', 'Product id prefix (usually your package / bundle id)', 'com.yourstudio.yourgame', 'id']],
      note: 'Create the products (one-time, monthly, yearly) in each store console with matching ids. Your packaged app talks to the store through window.VXStore (see Docs ▸ Paywall).' },
    steam: { sub: 'Sell your game or in-game items on Steam. Saves your App ID and item ids for the game Paywall.', color: '#1b2838', link: 'https://partner.steamgames.com/', linkText: 'Steamworks',
      fields: [['appId', 'Steam App ID', '1234567', 'id'], ['once', 'Item / DLC id – one time', '', 'id'], ['month', 'Item id – monthly', '', 'id'], ['year', 'Item id – yearly', '', 'id']],
      note: 'A Steam build needs a wrapper that implements window.VXStore with Steamworks (for example via Greenworks / steamworks.js). Steam sells the game itself on its store page; use these ids for extra content or subscriptions.' },
    revenuecat: { sub: 'One account for every store: subscriptions and purchases across Apple, Google and more. Use its public SDK keys in the game Paywall.', color: '#f2545b', link: 'https://app.revenuecat.com/', linkText: 'Open RevenueCat',
      fields: [['entitlement', 'Entitlement id', 'premium', 'id'], ['keyApple', 'Public SDK key – Apple', 'appl_…', 'id'], ['keyGoogle', 'Public SDK key – Google', 'goog_…', 'id']],
      note: 'Public SDK keys only (they start with appl_ / goog_). Never paste a secret API key – anything in a game can be read by players.' }
  };
  Object.assign(GLYPH, {
    stripe: '<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><rect x="7" y="12" width="34" height="24" rx="4" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M7 20h34" stroke="#fff" stroke-width="4"/><path d="M13 29h9" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>',
    lemonsqueezy: '<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><ellipse cx="24" cy="26" rx="14" ry="11" fill="#fff"/><path d="M34 14c2-3 5-4 7-3-1 3-3 5-6 6" fill="#fff"/></svg>',
    stores: '<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><path d="M11 16h26l-2 22H13z" fill="none" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/><path d="M18 20v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#fff" stroke-width="3.5"/></svg>',
    steam: '<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><circle cx="24" cy="24" r="6" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M24 6v8M24 34v8M6 24h8M34 24h8M11 11l6 6M31 31l6 6M37 11l-6 6M17 31l-6 6" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>',
    revenuecat: '<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><circle cx="24" cy="24" r="14" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M24 15v18M19 19h8a3.5 3.5 0 0 1 0 7h-6a3.5 3.5 0 0 0 0 7h9" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>'
  });
  Object.assign(BRAND, { stripe: ['Stripe', '#635bff'], lemonsqueezy: ['Lemon Squeezy', '#c99a00'], stores: ['App stores', '#2a7de1'], steam: ['Steam', '#1b2838'], revenuecat: ['RevenueCat', '#f2545b'] });
  function accountCard(id) {
    const D = ACCOUNTS[id], cur = accounts.get(id) || {}, inputs = {};
    const form = D.fields.map(([k, label, ph, kind]) => { const i = h('input', { type: 'text', value: cur[k] || '', placeholder: ph, spellcheck: 'false', autocomplete: 'off', style: 'width:100%;min-width:0' }); inputs[k] = [i, kind, label]; return h('label', { class: 'ig-field' }, h('span', { class: 'as-hint' }, label), i); });
    const chipEl = chip(Object.values(cur).some(Boolean) ? 'Saved' : 'Not set up', Object.values(cur).some(Boolean) ? 'ok' : '');
    const save = btn('Save', () => {
      const o = {}; for (const k of Object.keys(inputs)) { const [i, kind, label] = inputs[k], v = i.value.trim().slice(0, 300); if (kind === 'https' && !httpsOk(v)) return VX.ui.toast(label + ' must be an https:// link.', 'error'); if (/(^|_)(sk_|rk_|whsec_)/i.test(v) || /secret/i.test(v)) return VX.ui.toast('That looks like a secret key. Only public identifiers belong here.', 'error'); o[k] = v; }
      VX.ui.toast(accounts.set(id, o) ? 'Saved on this computer.' : 'Could not save here.', 'ok'); chipEl.textContent = Object.values(o).some(Boolean) ? 'Saved' : 'Not set up'; chipEl.className = 'ig-chip ' + (Object.values(o).some(Boolean) ? 'ok' : '');
    }, { primary: true });
    return card(id, D.sub, chipEl, ...form, row(save, btn(D.linkText, () => ext(D.link))), h('div', { class: 'as-hint' }, D.note), h('div', { class: 'as-hint' }, 'Only public identifiers are stored, on this computer, outside your projects.'));
  }
  /** shown in the site builder under the provider choice */
  const accountHint = (p) => { const a = accounts.get(p === 'lemonsqueezy' ? 'lemonsqueezy' : 'stripe'); return a && (a.once || a.month || a.year) ? 'Your saved links can fill the plans below (Integrations tab).' : 'Tip: save your checkout links once in the Integrations tab.'; };

  /* ---------------- the page: cards grouped by category ---------------- */
  const CATS = [
    { id: 'ai', title: 'AI & audio', sub: 'Make music and vocals', items: [['singer', singerCard]] },
    { id: 'art', title: '3D & art', sub: 'Create models and animation', items: [['blender', blenderCard]] },
    { id: 'web', title: 'Payments for websites', sub: 'Earn from sites you build', items: [['stripe', async () => accountCard('stripe')], ['lemonsqueezy', async () => accountCard('lemonsqueezy')]] },
    { id: 'game', title: 'Stores & subscriptions for games', sub: 'Earn from games you make', items: [['stores', async () => accountCard('stores')], ['steam', async () => accountCard('steam')], ['revenuecat', async () => accountCard('revenuecat')]] }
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
  VX.integrations = { renderPanel, renderPage, open, progress, showLog, accounts, accountHint };
})();
