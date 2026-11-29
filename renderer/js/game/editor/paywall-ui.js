/* Vextra game editor – Paywall settings, signing keys and license keys (stored in project.settings.paywall; the runtime is js/game/rt-paywall.js).
   The PUBLIC key lives in the project (and ships in the game). The PRIVATE key stays in this app's storage on this computer – it is never
   saved into the project file or an export. Back it up: without it no new license keys can be made for the game. */
(function () {
  const { h } = VX;
  const P = (VX.paywallUI = {});
  const privName = (project) => 'vx-paywall-priv:' + String((project.settings && project.settings.id) || 'game');
  const getPriv = (project) => { try { const t = localStorage.getItem(privName(project)); return t ? JSON.parse(t) : null; } catch { return null; } };
  const setPriv = (project, jwk) => { try { localStorage.setItem(privName(project), JSON.stringify(jwk)); return true; } catch { return false; } };
  const defaults = () => ({ enabled: false, mode: 'whole', previewSeconds: 120, provider: 'link', buyUrl: '', productId: '', title: 'Unlock the full game', message: 'Buy once to keep playing. After your purchase you receive a license key – paste it below.', price: '', buyText: 'Buy now', allowKey: false, publicKey: null });
  const W = () => window.VXRT && VXRT.paywall;
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); VX.ui.toast('Copied.', 'ok'); } catch { VX.ui.toast('Select the text and copy it.', 'warn'); } };

  P.open = function (project, onSave) {
    const cur = Object.assign(defaults(), (project.settings || {}).paywall || {});
    const lab = (t, el, hint) => h('label', { style: 'display:flex;flex-direction:column;gap:3px;margin:8px 0;font-size:13px' }, h('span', { style: 'color:var(--muted)' }, t), el, hint ? h('span', { style: 'color:var(--muted);font-size:12px' }, hint) : null);
    const txt = (v, ph) => h('input', { type: 'text', value: v ?? '', placeholder: ph || '' });
    const sel = (v, opts) => { const s = h('select', {}, opts.map(([a, l]) => h('option', { value: a }, l))); s.value = v; return s; };
    const en = h('input', { type: 'checkbox' }); en.checked = !!cur.enabled;
    const mode = sel(cur.mode, [['whole', 'Lock the whole game until it is bought'], ['preview', 'Free preview, then ask (time limit below)'], ['block', 'Only where I use a Paywall block (e.g. extra levels)']]);
    const secs = h('input', { type: 'number', min: 5, value: cur.previewSeconds });
    const prov = sel(cur.provider, [['link', 'Payment link (Stripe, PayPal, Gumroad, Lemon Squeezy, itch.io …) + license key'], ['store', 'In-app purchase (Google Play / App Store build)']]);
    const url = txt(cur.buyUrl, 'https://…'), pid = txt(cur.productId, 'com.you.game.full'), title = txt(cur.title), price = txt(cur.price, '$4.99'), buyText = txt(cur.buyText);
    const msg = h('textarea', { rows: 3 }); msg.value = cur.message;
    const allow = h('input', { type: 'checkbox' }); allow.checked = !!cur.allowKey;
    let pub = cur.publicKey;
    /* ----- keys ----- */
    const keyState = h('div', { style: 'font-size:13px;margin:6px 0' });
    const drawKeys = () => { keyState.textContent = (pub ? '✔ Signing key set up.' : '✖ No signing key yet.') + ' ' + (getPriv(project) ? 'The private key is on this computer.' : (pub ? 'The private key is NOT on this computer – import your backup to make keys.' : '')); };
    const mk = async () => {
      if (pub && !(await VX.ui.confirm('Make a NEW signing key? Every license key you already sold stops working in games exported afterwards.', 'Make a new key', { danger: true, title: 'Replace the signing key?' }))) return;
      try { const p = await W().makePair(); pub = p.publicKey; if (!setPriv(project, p.privateKey)) VX.ui.toast('Could not store the private key here – download the backup now.', 'warn'); VX.download('paywall-private-key-' + (project.settings.title || 'game').replace(/[^\w.-]+/g, '_') + '.json', JSON.stringify(p.privateKey), 'application/json'); VX.ui.toast('Signing key made. A backup file was downloaded – keep it private and safe.', 'ok'); } catch (e) { VX.ui.toast(e.message, 'error'); }
      drawKeys();
    };
    const backup = () => { const k = getPriv(project); if (!k) return VX.ui.toast('There is no private key on this computer.', 'warn'); VX.download('paywall-private-key.json', JSON.stringify(k), 'application/json'); };
    const importIn = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
    importIn.onchange = async () => { const f = importIn.files[0]; importIn.value = ''; if (!f) return; try { const j = JSON.parse(await f.text()); if (!j || j.kty !== 'EC' || !j.d) throw new Error('That is not a paywall private key file.'); if (pub && (j.x !== pub.x || j.y !== pub.y)) throw new Error('That key does not belong to this game’s signing key.'); setPriv(project, j); if (!pub) pub = { kty: 'EC', crv: j.crv, x: j.x, y: j.y, ext: true, key_ops: ['verify'] }; VX.ui.toast('Private key imported.', 'ok'); drawKeys(); } catch (e) { VX.ui.toast(e.message, 'error'); } };
    const buyer = txt('', 'Buyer name or e-mail (kept inside the key)'), days = h('input', { type: 'number', min: 0, value: 0, style: 'width:90px' }), count = h('input', { type: 'number', min: 1, max: 1000, value: 25, style: 'width:90px' });
    const out = h('textarea', { rows: 3, readonly: true, placeholder: 'The new license key appears here', style: 'font:12px ui-monospace,Consolas,monospace' });
    const payload = (n) => { const o = { g: String(project.settings.id || 'game'), n: String(n || '').slice(0, 80), t: Date.now() }; if (+days.value > 0) o.e = Date.now() + (+days.value) * 86400000; return o; };
    const need = () => { if (!pub) { VX.ui.toast('Make the signing key first.', 'warn'); return null; } const k = getPriv(project); if (!k) { VX.ui.toast('The private key is not on this computer – import your backup.', 'warn'); return null; } return k; };
    const one = async () => { const k = need(); if (!k) return; try { out.value = await W().sign(k, payload(buyer.value || 'buyer')); } catch (e) { VX.ui.toast(e.message, 'error'); } };
    const many = async () => { const k = need(); if (!k) return; try { const n = Math.max(1, Math.min(1000, +count.value | 0)), list = []; for (let i = 1; i <= n; i++) list.push(await W().sign(k, Object.assign(payload('batch-' + i), { r: Math.random().toString(36).slice(2, 8) }))); VX.download('license-keys.txt', list.join('\n') + '\n', 'text/plain'); VX.ui.toast(n + ' keys saved – upload them to your shop (e.g. as Gumroad / Lemon Squeezy license keys) or send one per buyer.', 'ok'); } catch (e) { VX.ui.toast(e.message, 'error'); } };
    const testKey = txt('', 'Paste a key to test it');
    const test = async () => { if (!pub) return VX.ui.toast('Make the signing key first.', 'warn'); const r = await W().verify(testKey.value, pub, String(project.settings.id || 'game')); VX.ui.toast(r.ok ? 'Valid key' + (r.payload.n ? ' for ' + r.payload.n : '') + '.' : r.reason, r.ok ? 'ok' : 'error'); };
    const preview = () => { const g = { settings: project.settings, container: document.body, vars: {}, emit() {}, paywall: {}, paused: false }; const c = collect(); c.publicKey = pub; W().show(g, null, { cfg: Object.assign({}, c, { enabled: true }), preview: true }); const o = g.paywall.el; if (o) { o.style.position = 'fixed'; } };
    const collect = () => ({ enabled: en.checked, mode: mode.value, previewSeconds: Math.max(5, +secs.value || 120), provider: prov.value, buyUrl: url.value.trim(), productId: pid.value.trim(), title: title.value.trim() || 'Unlock the full game', message: msg.value, price: price.value.trim(), buyText: buyText.value.trim() || 'Buy now', allowKey: allow.checked, publicKey: pub || null });
    const body = h('div', {},
      h('p', { style: 'margin-top:0;color:var(--muted);font-size:13px' }, 'Sell your game: players pay, you hand them a license key, the game unlocks. The key is signed by a private key only you hold, so nobody can invent keys. Everything is part of every export (HTML, publish and the Google Play / App Store packages). A game runs on the player’s device, so this deters casual sharing – it is not copy protection.'),
      h('label', { style: 'display:flex;gap:8px;align-items:center;font-weight:600' }, en, 'Turn the paywall on for exported games'),
      lab('When is the game locked?', mode), lab('Free preview length (seconds of game time)', secs, 'Only for “Free preview”.'),
      h('h4', {}, 'How players pay'), lab('Method', prov),
      lab('Purchase link', url, 'Your checkout page. Only http(s) links work. After paying, the buyer must receive a license key (see Keys below).'),
      lab('Store product id (in-app purchase)', pid, 'The store build must provide window.VXStore.purchase(id) / restore(id) (for example through cordova-plugin-purchase). Without it the window says that purchases work in the store version. Apple requires in-app purchase for digital content in App Store builds.'),
      h('label', { style: 'display:flex;gap:8px;align-items:center;margin:6px 0' }, allow, 'Also accept license keys in store builds'),
      h('h4', {}, 'What players see'), lab('Title', title), lab('Price (shown as a badge)', price), lab('Message', msg), lab('Buy button text', buyText),
      h('div', { class: 'row g6' }, h('button', { class: 'btn sm', onclick: preview }, 'Preview the window')),
      h('h4', {}, 'Keys'), keyState,
      h('div', { class: 'row g6 wrap' }, h('button', { class: 'btn sm', onclick: mk }, 'Make signing key'), h('button', { class: 'btn sm', onclick: backup }, 'Back up private key'), h('button', { class: 'btn sm', onclick: () => importIn.click() }, 'Import private key'), importIn),
      h('div', { style: 'color:var(--muted);font-size:12px;margin:4px 0 8px' }, 'The private key is kept on this computer only and is never put into the project or an export. Back it up; without it you cannot make new keys.'),
      lab('Make one license key', buyer), h('div', { class: 'row g6 wrap', style: 'align-items:center' }, h('label', {}, 'Valid for days (0 = forever) ', days), h('button', { class: 'btn sm primary', onclick: one }, 'Make key'), h('button', { class: 'btn sm', onclick: () => out.value && copy(out.value) }, 'Copy')), out,
      h('div', { class: 'row g6 wrap', style: 'align-items:center;margin-top:8px' }, h('label', {}, 'Make a batch of ', count, ' keys'), h('button', { class: 'btn sm', onclick: many }, 'Save as .txt')),
      lab('Check a key', testKey), h('div', { class: 'row g6' }, h('button', { class: 'btn sm', onclick: test }, 'Test key')));
    drawKeys();
    const m = VX.ui.modal({ title: '💰 Paywall', wide: true, body, actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => {
      const c = collect(); if (c.enabled && c.provider === 'link' && c.buyUrl && !W().safeUrl(c.buyUrl)) return VX.ui.toast('The purchase link must start with https://', 'error');
      if (c.enabled && !c.publicKey) return VX.ui.toast('Make the signing key first (Keys ▸ Make signing key).', 'error');
      project.settings.paywall = c; m.close(); VX.ui.toast(c.enabled ? 'Paywall saved – it is part of the next export.' : 'Paywall saved (off).', 'ok'); onSave && onSave(c);
    } }, 'Save')] });
    return m;
  };
})();
