/* Vextra game runtime – in-game store (category "payment"). The catalogue (settings.payments, see rt-pay.js) holds one-time unlocks,
 * consumable packs ("5 gold"), and subscription tiers (monthly + yearly) with optional discounts. The STORE the game is sold in
 * (window.VXStore bridge, or RevenueCat – see rt-paywall.js) takes the payment; this file shows the window and keeps the result.
 * Game variables set by the store: tier (highest subscription level owned, 0 = none), owned_<itemId> (1 once owned), licensed (see paywall),
 * and a consumable's own variable (e.g. gold) is increased by the pack size after a confirmed purchase. */
(function () {
  'use strict';
  const V = (window.VXRT = window.VXRT || {}), PAY = window.VXPay;
  const ls = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
  const gid = (g) => String((g.settings && g.settings.id) || 'game');
  const catOf = (g) => PAY.normalize((g.settings && g.settings.payments) || {});
  const cfg = (g) => Object.assign({ provider: 'store', entitlementId: 'premium' }, (g.settings && g.settings.paywall) || {});
  const W = () => V.paywall && V.paywall.bridge;
  const load = (g) => { try { const j = JSON.parse(ls.get('vx-own:' + gid(g)) || '{}'); return j && typeof j === 'object' ? j : {}; } catch { return {}; } };
  const save = (g, o) => ls.set('vx-own:' + gid(g), JSON.stringify(o));
  const GRACE = 7 * 86400e3;
  const alive = (e) => !!e && (e.iv ? Date.now() - e.t < GRACE + (e.iv === 'year' ? 365 : 31) * 86400e3 : true);
  function refreshVars(g) {
    const c = catOf(g), o = load(g); let tier = 0;
    c.items.forEach((x) => { const own = x.kind !== 'consumable' && alive(o[x.id]); g.vars['owned_' + x.id] = own ? 1 : 0; if (own && x.kind === 'subscription') tier = Math.max(tier, x.level); });
    g.vars.tier = tier; return tier;
  }
  const owns = (g, id) => { const o = load(g)[id]; return alive(o); };
  const tierOf = (g) => refreshVars(g);
  const productFor = (it, iv) => (iv === 'year' && it.productIdYear ? it.productIdYear : it.productId);

  /** buys one way of one item through the store; resolves true when the store confirmed it */
  async function buy(g, id, iv, opt) {
    const c = catOf(g), it = c.items.find((x) => x.id === id && x.on); if (!it) throw new Error('That item is not for sale.');
    const way = PAY.ways(it).includes(iv) ? iv : PAY.ways(it)[0];
    if (opt && opt.preview) throw new Error('Preview only – nothing is bought here.');
    const p = cfg(g), B = W(); if (!B || !B.kind(p)) throw new Error('Purchases work in the version of the game installed from the store.');
    const pid = productFor(it, way); if (!pid && p.provider !== 'revenuecat') throw new Error('This item has no store product id yet.');
    const ok = p.provider === 'revenuecat' ? !!(await B.buy(p, { type: way === 'once' ? 'once' : way, productId: pid })) : !!(await window.VXStore.purchase(String(pid), way));
    if (!ok) return false;
    if (it.kind === 'consumable') { const v = it.grant.variable; g.vars[v] = (+g.vars[v] || 0) + it.grant.amount; }
    else { const o = load(g); o[it.id] = { t: Date.now(), iv: it.kind === 'subscription' ? way : '' }; save(g, o); }
    refreshVars(g); g.emit('store:bought', { item: it.id, interval: way }); return true;
  }
  /** asks the store which subscriptions / unlocks are still active (when a store is reachable) */
  async function refresh(g) {
    const c = catOf(g), p = cfg(g), S = window.VXStore; refreshVars(g);
    if (p.provider === 'revenuecat' || !S || !S.owned) return;
    const o = load(g);
    for (const x of c.items) {
      if (x.kind === 'consumable') continue;
      const ids = [x.productId, x.productIdYear].filter(Boolean); if (!ids.length) continue;
      try { const has = !!(await S.owned(ids)); if (has && !alive(o[x.id])) o[x.id] = { t: Date.now(), iv: x.kind === 'subscription' ? (x.productIdYear && (await S.owned([x.productIdYear])) ? 'year' : 'month') : '' }; else if (has && o[x.id] && o[x.id].iv) o[x.id].t = Date.now(); else if (!has && o[x.id] && o[x.id].iv) delete o[x.id]; } catch { /* offline: keep what was remembered */ }
    }
    save(g, o); refreshVars(g);
  }

  function el(tag, css, text) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; }
  /** the store window. onClose(boughtSomething). opt: { preview:true, catalog } shows the editor preview without buying */
  function open(g, onClose, opt) {
    if (g.storeEl) return;
    const c = PAY.normalize((opt && opt.catalog) || (g.settings && g.settings.payments) || {}), host = g.container || document.body, preview = !!(opt && opt.preview);
    const wrap = el('div', 'position:' + (preview ? 'fixed' : 'absolute') + ';inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(8,10,16,.82);backdrop-filter:blur(4px);padding:16px;box-sizing:border-box;overflow:auto;pointer-events:auto;touch-action:auto');
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', c.store.title || 'Store');
    ['keydown', 'keyup', 'keypress'].forEach((t) => wrap.addEventListener(t, (e) => { if (t === 'keydown' && e.key === 'Escape') close(); e.stopPropagation(); }));
    ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((t) => wrap.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
    const style = document.createElement('style'); style.textContent = PAY.css(c.store);
    const box = el('div', 'width:min(980px,100%);max-height:100%;overflow:auto'); let bought = false, iv = 'month';
    const closeBtn = el('button', 'display:block;margin:10px auto 0;background:none;border:0;color:#cfd8ff;cursor:pointer;font-size:14px;padding:8px 14px', c.store.closeText); closeBtn.type = 'button';
    function close() { g.storeEl = null; if (wrap.parentNode) wrap.parentNode.removeChild(wrap); if (g.storeHold) { g.storeHold = false; g.paused = false; g.emit('pause', false); } if (onClose) onClose(bought); }
    closeBtn.onclick = close;
    const draw = () => {
      box.innerHTML = PAY.html(c, { mode: 'game', interval: iv });
      const msg = box.querySelector('.vx-msg'), say = (t) => { if (msg) msg.textContent = t; };
      box.querySelectorAll('[data-iv-pick]').forEach((b) => { b.onclick = () => { iv = b.getAttribute('data-iv-pick'); draw(); }; });
      box.querySelectorAll('.vx-buy').forEach((b) => { b.onclick = async () => {
        b.disabled = true; say('');
        try { if (await buy(g, b.getAttribute('data-item'), b.getAttribute('data-iv'), { preview })) { bought = true; say(''); b.textContent = '✓'; } else say('The purchase was not completed.'); } catch (e) { say(String((e && e.message) || 'The purchase failed.')); }
        b.disabled = false;
      }; });
      const f = box.querySelector('.vx-store'); if (f) { const r = el('button', 'background:none;border:0;color:inherit;opacity:.8;cursor:pointer;font:inherit;font-size:13px;text-decoration:underline;margin-top:10px', 'Restore purchases'); r.type = 'button';
        r.onclick = async () => { if (preview) return say('Preview only.'); try { await refresh(g); bought = true; say('Restored what this account owns.'); } catch { say('Could not restore.'); } }; f.append(r); }
    };
    draw(); wrap.append(style, box, closeBtn); host.append(wrap); g.storeEl = wrap;
    if (!preview && !g.paused) { g.storeHold = true; g.paused = true; g.emit('pause', true); }
    const first = wrap.querySelector('button'); if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch { /* ignore */ } }
  }
  V.initStore = function (g) { g.vars.tier = 0; if (g.settings && g.settings.payments && PAY) { refreshVars(g); if (!(g.opts && (g.opts.host || g.opts.channel))) refresh(g).catch(() => {}); } };
  V.store = { open, buy, owns, tier: tierOf, refresh, catalog: catOf };
})();
