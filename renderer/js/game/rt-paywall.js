/* Vextra game runtime – paywall. Configured in the editor (More ▸ 💰 Paywall), stored in settings.paywall, shipped in every export.
 * Vextra makes no keys and takes no money: a purchase is made and checked by the STORE the game is sold in (Google Play, App Store,
 * Steam, Microsoft Store, Amazon …) – either through the packaged app's bridge window.VXStore, or through RevenueCat
 * (window.Purchases from the RevenueCat Capacitor plugin). Plans: one time, monthly, yearly.
 *   window.VXStore = { purchase(productId, plan) → Promise<bool>, owned(productIds[]) → Promise<bool> (an active subscription counts),
 *                      restore() → Promise<bool>, products?() → Promise<[{id, price}]> }
 * Honest scope: a game runs on the player's device, so an exported file can be edited to skip the check. This is a purchase flow, not copy
 * protection; keep content that must never leak on a server (see the website paywall). */
(function () {
  'use strict';
  const V = (window.VXRT = window.VXRT || {});
  const PLANS = { once: 'One time', month: 'Monthly', year: 'Yearly' };
  const store = {
    get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } },
    del: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } }
  };
  const cfgOf = (g) => { const c = (g && g.settings && g.settings.paywall) || null; return c && c.enabled ? c : null; };
  const gid = (g) => String((g.settings && g.settings.id) || 'game');
  const plansOf = (c) => (Array.isArray(c.plans) ? c.plans : []).filter((p) => p && p.on !== false && PLANS[p.type] && (p.productId || c.provider === 'revenuecat'));
  const platform = () => { try { return window.Capacitor && window.Capacitor.getPlatform ? window.Capacitor.getPlatform() : 'web'; } catch { return 'web'; } };

  /* ---------- the two ways to talk to a store ---------- */
  const rc = () => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Purchases) || window.Purchases || null;
  let rcReady = null;
  async function rcSetup(c) {
    const P = rc(); if (!P) return null;
    if (!rcReady) { const key = platform() === 'ios' ? c.rcKeyApple : c.rcKeyGoogle; if (!key) throw new Error('The RevenueCat key for this platform is not set.'); rcReady = Promise.resolve(P.configure ? P.configure({ apiKey: key }) : null); }
    await rcReady; return P;
  }
  const rcActive = (r, c) => { const info = (r && r.customerInfo) || r || {}; const act = (info.entitlements && info.entitlements.active) || {}; return !!act[c.entitlementId || 'premium']; };
  const pkgType = { once: ['LIFETIME'], month: ['MONTHLY'], year: ['ANNUAL'] };
  const bridge = {
    /** where can purchases happen right now? 'store' | 'revenuecat' | '' */
    kind(c) { if (c.provider === 'revenuecat') return rc() ? 'revenuecat' : ''; return window.VXStore && window.VXStore.purchase ? 'store' : ''; },
    async owned(c) {
      if (c.provider === 'revenuecat') { const P = await rcSetup(c); if (!P) throw new Error('no store'); return rcActive(await P.getCustomerInfo(), c); }
      const S = window.VXStore; if (!S || !S.owned) throw new Error('no store');
      return !!(await S.owned(plansOf(c).map((p) => String(p.productId))));
    },
    async buy(c, plan) {
      if (c.provider === 'revenuecat') {
        const P = await rcSetup(c); const o = await P.getOfferings(); const cur = (o && (o.current || (o.offerings && o.offerings.current))) || null;
        const pk = cur && (cur.availablePackages || []).find((x) => (pkgType[plan.type] || []).includes(String(x.packageType || '').toUpperCase()) || (plan.productId && x.product && x.product.identifier === plan.productId));
        if (!pk) throw new Error('That plan is not set up in RevenueCat yet.');
        return rcActive(await P.purchasePackage({ aPackage: pk }), c);
      }
      return !!(await window.VXStore.purchase(String(plan.productId), plan.type));
    },
    async restore(c) {
      if (c.provider === 'revenuecat') { const P = await rcSetup(c); return rcActive(await P.restorePurchases(), c); }
      const S = window.VXStore; if (!S || !S.restore) throw new Error('no restore'); return !!(await S.restore());
    }
  };

  const isUnlocked = (g) => !cfgOf(g) || !!(g.paywall && g.paywall.unlocked);
  function removeOverlay(g) { const o = g.paywall && g.paywall.el; if (o && o.parentNode) o.parentNode.removeChild(o); if (g.paywall) g.paywall.el = null; }
  /** remembers a confirmed purchase: lifetime for one-time buys, a short offline grace for subscriptions */
  const remember = (g, once) => store.set('vx-entitled:' + gid(g), JSON.stringify({ t: Date.now(), once: !!once }));
  const remembered = (g) => { try { const j = JSON.parse(store.get('vx-entitled:' + gid(g)) || 'null'); return !!j && (j.once || Date.now() - j.t < 7 * 86400e3); } catch { return false; } };
  function setUnlocked(g, v, once) {
    if (!g.paywall) g.paywall = {}; g.paywall.unlocked = !!v; g.vars.licensed = v ? 1 : 0;
    if (v) { remember(g, once); removeOverlay(g); if (g.paywall.holdPause) { g.paywall.holdPause = false; g.paused = false; g.emit('pause', false); } g.emit('paywall:unlock', true); }
  }
  function el(tag, css, text) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; }

  /** the purchase window. onDone(true) when unlocked. opt.preview shows it in the editor without buying anything. */
  function show(g, onDone, opt) {
    const c = (opt && opt.cfg) || cfgOf(g); if (!c) { if (onDone) onDone(true); return; }
    if (!g.paywall) g.paywall = {}; if (g.paywall.el) return;
    const host = g.container || document.body;
    const wrap = el('div', 'position:absolute;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(8,10,16,.86);backdrop-filter:blur(4px);padding:16px;box-sizing:border-box;pointer-events:auto;font-family:system-ui,sans-serif;touch-action:auto');
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', String(c.title || 'Unlock the full game'));
    ['keydown', 'keyup', 'keypress'].forEach((t) => wrap.addEventListener(t, (e) => e.stopPropagation()));
    ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((t) => wrap.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
    const card = el('div', 'width:min(420px,100%);max-height:100%;overflow:auto;background:#161a25;color:#e8ecf4;border:1px solid #2b3246;border-radius:16px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.5);box-sizing:border-box');
    card.append(el('div', 'font-size:20px;font-weight:700;margin-bottom:6px', String(c.title || 'Unlock the full game')));
    card.append(el('div', 'opacity:.85;line-height:1.5;font-size:14px;margin:6px 0 14px;white-space:pre-wrap', String(c.message || 'Choose a plan to keep playing.')));
    const err = el('div', 'color:#ff8f8f;font-size:13px;min-height:18px;margin:8px 0 0'); err.setAttribute('role', 'alert');
    const btn = 'width:100%;padding:12px 14px;border-radius:10px;border:0;font-size:15px;font-weight:600;cursor:pointer;margin-top:8px;color:#fff;background:#5b8cff;text-align:left;display:flex;justify-content:space-between;gap:10px';
    const kind = bridge.kind(c), plans = plansOf(c), busy = { v: false };
    const prices = {};
    const finish = (plan) => { setUnlocked(g, true, plan && plan.type === 'once'); if (onDone) onDone(true); };
    plans.forEach((p) => {
      const b = el('button', btn); b.type = 'button';
      const name = el('span', '', p.label || PLANS[p.type]), price = el('span', 'opacity:.9', (p.price || '') + (p.type === 'month' ? ' / month' : p.type === 'year' ? ' / year' : ''));
      b.append(name, price); prices[p.productId] = price;
      b.onclick = async () => {
        if (opt && opt.preview) { err.textContent = 'Preview only – nothing is bought here.'; return; }
        if (!kind) { err.textContent = 'Purchases work in the version of the game installed from the store.'; return; }
        if (busy.v) return; busy.v = true; err.textContent = ''; b.disabled = true;
        try { if (await bridge.buy(c, p)) { finish(p); return; } err.textContent = 'The purchase was not completed.'; } catch (e) { err.textContent = String((e && e.message) || 'The purchase failed.'); }
        busy.v = false; b.disabled = false;
      };
      card.append(b);
    });
    if (!plans.length) card.append(el('div', 'opacity:.8;font-size:13px', 'The seller has not added a plan yet.'));
    const rest = el('button', 'margin-top:12px;background:none;border:0;color:#9db1ff;cursor:pointer;font-size:14px;padding:6px 0', 'Restore purchase'); rest.type = 'button';
    rest.onclick = async () => {
      if (opt && opt.preview) { err.textContent = 'Preview only.'; return; }
      if (!kind) { err.textContent = 'Restoring works in the version installed from the store.'; return; }
      try { if (await bridge.restore(c)) finish(null); else err.textContent = 'No earlier purchase was found for this account.'; } catch (e) { err.textContent = String((e && e.message) || 'Could not restore.'); }
    };
    card.append(rest, err);
    if (opt && opt.preview) { const x = el('button', 'display:block;margin-top:6px;background:none;border:0;color:#9db1ff;cursor:pointer;font-size:13px', 'Close preview'); x.type = 'button'; x.onclick = () => removeOverlay(g); card.append(x); }
    wrap.append(card); host.append(wrap); g.paywall.el = wrap;
    if (kind === 'store' && window.VXStore.products) { /* show the store's own (localised) prices */ Promise.resolve(window.VXStore.products()).then((list) => (list || []).forEach((it) => { if (it && prices[it.id] && it.price) prices[it.id].textContent = String(it.price).slice(0, 30); })).catch(() => {}); }
    const first = wrap.querySelector('button'); if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch { /* ignore */ } }
  }

  /** called when a game starts: checks the store, then enforces the chosen mode */
  V.initPaywall = function (g) {
    const c = cfgOf(g); g.vars.licensed = c ? 0 : 1; if (!c) return;
    g.paywall = { unlocked: false, el: null };
    if (g.opts && (g.opts.host || g.opts.channel)) { g.paywall.unlocked = true; g.vars.licensed = 1; return; } /* the editor's preview is never locked (use 💰 Paywall ▸ Preview the window) */
    const mode = c.mode === 'preview' || c.mode === 'block' ? c.mode : 'whole';
    const lock = () => { if (mode === 'whole') { g.paywall.holdPause = true; g.paused = true; } show(g, null); };
    (async () => {
      let owned = null;
      try { owned = await bridge.owned(c); } catch { owned = null; }
      if (owned === true) { setUnlocked(g, true, false); return; }
      if (owned === null && remembered(g)) { setUnlocked(g, true, false); return; } /* no store reachable (offline): honour a recent confirmation */
      if (owned === false) store.del('vx-entitled:' + gid(g));
      if (mode === 'whole') lock();
      else if (mode === 'preview') {
        const secs = Math.max(5, +c.previewSeconds || 120);
        const t = setInterval(() => { if (!g.running || isUnlocked(g)) return clearInterval(t); if (g.time >= secs) { clearInterval(t); g.paywall.holdPause = true; g.paused = true; show(g, null); } }, 500);
      }
    })();
    g.on('pause', (p) => { if (!p && g.paywall && g.paywall.holdPause && !g.paywall.unlocked) g.paused = true; });
  };
  V.paywall = { show, isUnlocked, PLANS, bridge };
})();
