/* Vextra game editor – Paywall settings (stored in project.settings.paywall; runtime: js/game/rt-paywall.js).
   Games are sold through the STORES (Google Play, App Store, Steam, Microsoft Store …). Vextra makes no keys and handles no money:
   the packaged app's store bridge (window.VXStore) or RevenueCat does the purchase and tells the game who owns it.
   Plans: one time, monthly, yearly – each with the product id you created in your store. */
(function () {
  const { h } = VX;
  const P = (VX.paywallUI = {});
  const defaults = () => ({ enabled: false, mode: 'whole', previewSeconds: 120, provider: 'store', title: 'Unlock the full game', message: 'Choose a plan to keep playing.', entitlementId: 'premium', rcKeyApple: '', rcKeyGoogle: '',
    plans: [{ type: 'once', label: 'Full game', price: '', productId: '', on: true }, { type: 'month', label: 'Monthly', price: '', productId: '', on: false }, { type: 'year', label: 'Yearly', price: '', productId: '', on: false }] });
  const W = () => window.VXRT && VXRT.paywall;

  P.open = function (project, onSave) {
    const base = defaults(), saved = (project.settings || {}).paywall || {};
    const cur = Object.assign(base, saved);
    cur.plans = base.plans.map((d) => { const s = (saved.plans || []).find((x) => x && x.type === d.type); return s ? Object.assign({}, d, s, { on: s.on !== false }) : d; });
    const lab = (t, el, hint) => h('label', { style: 'display:flex;flex-direction:column;gap:3px;margin:8px 0;font-size:13px' }, h('span', { style: 'color:var(--muted)' }, t), el, hint ? h('span', { style: 'color:var(--muted);font-size:12px' }, hint) : null);
    const txt = (v, ph) => h('input', { type: 'text', value: v ?? '', placeholder: ph || '' });
    const sel = (v, opts) => { const s = h('select', {}, opts.map(([a, l]) => h('option', { value: a }, l))); s.value = v; return s; };
    const en = h('input', { type: 'checkbox' }); en.checked = !!cur.enabled;
    const mode = sel(cur.mode, [['whole', 'Lock the whole game until it is bought'], ['preview', 'Free preview, then ask (time limit below)'], ['block', 'Only where I use a Paywall block (e.g. extra levels)']]);
    const secs = h('input', { type: 'number', min: 5, value: cur.previewSeconds });
    const prov = sel(cur.provider, [['store', 'The store’s own purchases (Google Play, App Store, Steam, Microsoft Store …)'], ['revenuecat', 'RevenueCat (one account for every store, handles subscriptions)']]);
    const title = txt(cur.title), msg = h('textarea', { rows: 2 }); msg.value = cur.message;
    const ent = txt(cur.entitlementId, 'premium'), kA = txt(cur.rcKeyApple, 'appl_…'), kG = txt(cur.rcKeyGoogle, 'goog_…');
    const rows = cur.plans.map((p) => { const on = h('input', { type: 'checkbox' }); on.checked = !!p.on; return { p, on, label: txt(p.label), price: txt(p.price, '$4.99'), pid: txt(p.productId, p.type === 'once' ? 'com.you.game.full' : 'com.you.game.' + p.type) }; });
    const fill = () => {
      const A = VX.integrations && VX.integrations.accounts; if (!A) return VX.ui.toast('Open the Integrations tab first.', 'warn');
      const st = A.get('stores') || {}, r = A.get('revenuecat') || {}; let n = 0;
      if (st.prefix) rows.forEach((x) => { if (!x.pid.value) { x.pid.value = st.prefix + '.' + ({ once: 'full', month: 'monthly', year: 'yearly' })[x.p.type]; n++; } });
      if (r.entitlement) { ent.value = r.entitlement; n++; } if (r.keyApple) { kA.value = r.keyApple; n++; } if (r.keyGoogle) { kG.value = r.keyGoogle; n++; }
      VX.ui.toast(n ? 'Filled from your Integrations accounts.' : 'Nothing saved yet – add your store / RevenueCat details in Integrations.', n ? 'ok' : 'warn');
    };
    const collect = () => ({ enabled: en.checked, mode: mode.value, previewSeconds: Math.max(5, +secs.value || 120), provider: prov.value, title: title.value.trim() || 'Unlock the full game', message: msg.value, entitlementId: ent.value.trim() || 'premium', rcKeyApple: kA.value.trim(), rcKeyGoogle: kG.value.trim(),
      plans: rows.map((x) => ({ type: x.p.type, on: x.on.checked, label: x.label.value.trim().slice(0, 40), price: x.price.value.trim().slice(0, 30), productId: x.pid.value.trim().slice(0, 120) })) });
    const preview = () => { const c = collect(); const g = { settings: project.settings, container: document.body, vars: {}, emit() {}, paywall: {}, paused: false }; W().show(g, null, { cfg: Object.assign({}, c, { enabled: true, plans: c.plans.filter((x) => x.on) }), preview: true }); if (g.paywall.el) g.paywall.el.style.position = 'fixed'; };
    const planBox = (x) => h('div', { class: 'sb-pg', style: 'display:grid;gap:4px;padding:8px;margin:6px 0' }, h('label', { style: 'display:flex;gap:8px;align-items:center;font-weight:600' }, x.on, { once: 'One-time purchase', month: 'Monthly subscription', year: 'Yearly subscription' }[x.p.type]), h('div', { class: 'row g6' }, x.label, x.price), x.pid);
    const body = h('div', {},
      h('p', { style: 'margin-top:0;color:var(--muted);font-size:13px' }, 'Sell your game in the app stores of your choice. The store takes the payment and tells the game who owns it – Vextra Studio makes no keys and never sees any money. Everything here is part of every export (HTML, publish and the store packages). A game runs on the player’s device, so this is a purchase flow, not copy protection.'),
      h('label', { style: 'display:flex;gap:8px;align-items:center;font-weight:600' }, en, 'Turn the paywall on for exported games'),
      lab('When is the game locked?', mode), lab('Free preview length (seconds of game time)', secs),
      h('h4', {}, 'How the purchase is made'), lab('Method', prov),
      h('div', { style: 'color:var(--muted);font-size:12px' }, 'Store: the packaged app must provide window.VXStore { purchase(productId, plan), owned(productIds), restore(), products?() } – a thin wrapper over the store’s billing (Google Play Billing, StoreKit, Steamworks, Microsoft Store …). RevenueCat: the app uses the RevenueCat Capacitor plugin with the public SDK keys below.'),
      h('h4', {}, 'Plans (choose any)'), ...rows.map(planBox),
      h('div', { style: 'color:var(--muted);font-size:12px' }, 'The product id is the one you created in the store console (Play Console, App Store Connect, Steamworks …). Price text is only a label; the store’s own price is shown when it provides one.'),
      h('h4', {}, 'RevenueCat (only for that method)'), lab('Entitlement id', ent), lab('Public SDK key – Apple', kA), lab('Public SDK key – Google', kG), h('div', { style: 'color:var(--muted);font-size:12px' }, 'Use the public SDK keys only – never a secret key. Anything in a game can be read by players.'),
      h('div', { class: 'row g6 wrap', style: 'margin-top:8px' }, h('button', { class: 'btn sm', onclick: fill }, 'Fill from my Integrations accounts')),
      h('h4', {}, 'What players see'), lab('Title', title), lab('Message', msg),
      h('div', { class: 'row g6' }, h('button', { class: 'btn sm', onclick: preview }, 'Preview the window')));
    const m = VX.ui.modal({ title: '💰 Paywall', wide: true, body, actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => {
      const c = collect(); const act = c.plans.filter((x) => x.on);
      if (c.enabled && !act.length) return VX.ui.toast('Turn on at least one plan.', 'error');
      if (c.enabled && c.provider === 'store' && act.some((x) => !x.productId)) return VX.ui.toast('Every plan you turned on needs its store product id.', 'error');
      if (c.enabled && c.provider === 'revenuecat' && !(c.rcKeyApple || c.rcKeyGoogle)) return VX.ui.toast('Add at least one RevenueCat public SDK key.', 'error');
      project.settings.paywall = c; m.close(); VX.ui.toast(c.enabled ? 'Paywall saved – it is part of the next export.' : 'Paywall saved (off).', 'ok'); onSave && onSave(c);
    } }, 'Save')] });
    return m;
  };
})();
