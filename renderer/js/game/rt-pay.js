/* Vextra – payments catalogue (VXPay). One model for games and websites: items (one-time unlocks, consumable packs like "5 gold",
 * subscription tiers with monthly and yearly prices), discounts, and the look of the store window. Pure functions, also used in Node.
 * Vextra makes no keys and handles no money: stores / payment providers charge, this file only describes and displays the offer.
 *
 * catalogue = { currency:'USD', items:[ item… ], store:{ look… } }
 * item = { id, name, desc, icon, badge, kind:'once'|'consumable'|'subscription', level, unlocks, on,
 *          price                       (once / consumable)
 *          monthly, yearly|null, yearlyOffPct, billMonthly, billYearly   (subscription: yearly null = monthly × 12 less yearlyOffPct %)
 *          grant:{ variable, amount }  (consumable: what the player receives)
 *          productId, productIdYear    (store product ids, games)
 *          link, linkYear              (https checkout links, sites: Stripe / Lemon Squeezy)
 *          paypalPlanId, paypalPlanIdYear, kofiTier
 *          discount:{ kind:'none'|'percent'|'amount', value, label, until:'YYYY-MM-DD'|'', code } } */
(function (root) {
  'use strict';
  const KINDS = ['once', 'consumable', 'subscription'], LAYOUTS = ['cards', 'list', 'tiers'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const num = (v, lo, hi, d) => { const x = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
  const money = (x) => Math.round((+x + Number.EPSILON) * 100) / 100;
  const hex = (c, d) => (/^#[0-9a-f]{3,8}$/i.test(String(c || '').trim()) ? String(c).trim() : d);
  const https = (u) => (/^https:\/\/[^\s"'<>`\\]{1,600}$/i.test(String(u || '').trim()) ? String(u).trim() : '');
  const idOk = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  const pid = (s) => String(s || '').replace(/[^A-Za-z0-9._:\-]/g, '').slice(0, 120);

  const SYM = { USD: '$', EUR: '€', GBP: '£', JPY: '¥', CAD: 'CA$', AUD: 'A$', INR: '₹', BRL: 'R$', CHF: 'CHF ', SEK: 'kr ', MXN: 'MX$' };
  function fmt(amount, currency) {
    const c = /^[A-Z]{3}$/.test(currency) ? currency : 'USD', a = money(amount);
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: c, minimumFractionDigits: c === 'JPY' ? 0 : 2 }).format(a); } catch { return (SYM[c] || c + ' ') + a.toFixed(2); }
  }

  function item(x, i, used) {
    x = x && typeof x === 'object' ? x : {};
    const kind = KINDS.includes(x.kind) ? x.kind : 'once';
    let id = idOk(x.id) || 'item' + (i + 1); while (used.has(id)) id += 'x'; used.add(id);
    const d = x.discount && typeof x.discount === 'object' ? x.discount : {}, g = x.grant && typeof x.grant === 'object' ? x.grant : {};
    const until = /^\d{4}-\d{2}-\d{2}$/.test(String(d.until || '')) ? String(d.until) : '';
    return {
      id, name: str(x.name, 60) || 'Item ' + (i + 1), desc: str(x.desc, 200), icon: str(x.icon, 4), badge: str(x.badge, 24), kind,
      level: kind === 'subscription' ? Math.round(num(x.level, 1, 9, 1)) : Math.round(num(x.level, 0, 9, kind === 'once' ? 1 : 0)),
      unlocks: x.unlocks === undefined ? kind !== 'consumable' : !!x.unlocks, on: x.on !== false,
      price: money(num(x.price, 0, 100000, 0)), monthly: money(num(x.monthly, 0, 100000, 0)), yearly: x.yearly === null || x.yearly === undefined || x.yearly === '' ? null : money(num(x.yearly, 0, 1000000, 0)),
      yearlyOffPct: Math.round(num(x.yearlyOffPct, 0, 90, 0)), billMonthly: x.billMonthly !== false, billYearly: x.billYearly !== false,
      grant: { variable: str(g.variable, 24).replace(/[^A-Za-z0-9_]/g, '') || 'coins', amount: Math.round(num(g.amount, 1, 1e9, 1)) },
      productId: pid(x.productId), productIdYear: pid(x.productIdYear), link: https(x.link), linkYear: https(x.linkYear),
      paypalPlanId: pid(x.paypalPlanId), paypalPlanIdYear: pid(x.paypalPlanIdYear), kofiTier: str(x.kofiTier, 60),
      discount: { kind: ['percent', 'amount'].includes(d.kind) ? d.kind : 'none', value: money(num(d.value, 0, 100000, 0)), label: str(d.label, 40), until, code: str(d.code, 30).replace(/[^A-Za-z0-9_-]/g, '') }
    };
  }
  const STORE = { layout: 'cards', columns: 3, theme: 'dark', accent: '#5b8cff', bg: '', text: '', radius: 14, title: 'Store', subtitle: '', buttonText: 'Buy', showDiscounts: true, yearlyToggle: true, highlight: '', footer: '', termsUrl: '', closeText: 'Close' };
  function normalize(raw) {
    const r = raw && typeof raw === 'object' ? raw : {}, s = r.store && typeof r.store === 'object' ? r.store : {}, used = new Set();
    return {
      currency: /^[A-Z]{3}$/.test(String(r.currency || '').toUpperCase()) ? String(r.currency).toUpperCase() : 'USD',
      items: (Array.isArray(r.items) ? r.items : []).slice(0, 24).map((x, i) => item(x, i, used)),
      store: { layout: LAYOUTS.includes(s.layout) ? s.layout : STORE.layout, columns: Math.round(num(s.columns, 1, 4, STORE.columns)), theme: s.theme === 'light' ? 'light' : 'dark', accent: hex(s.accent, STORE.accent), bg: hex(s.bg, ''), text: hex(s.text, ''), radius: Math.round(num(s.radius, 0, 32, STORE.radius)),
        title: str(s.title === undefined ? STORE.title : s.title, 80), subtitle: str(s.subtitle, 200), buttonText: str(s.buttonText, 24) || STORE.buttonText, showDiscounts: s.showDiscounts !== false, yearlyToggle: s.yearlyToggle !== false, highlight: idOk(s.highlight), footer: str(s.footer, 240), termsUrl: https(s.termsUrl), closeText: str(s.closeText, 20) || STORE.closeText }
    };
  }
  const active = (d, now) => d.kind !== 'none' && d.value > 0 && (!d.until || (now || Date.now()) <= Date.parse(d.until + 'T23:59:59Z'));
  /** the price of one way of buying an item. iv: 'once' | 'month' | 'year' */
  function priceOf(it, iv, now) {
    const base = iv === 'month' ? it.monthly : iv === 'year' ? (it.yearly !== null ? it.yearly : money(it.monthly * 12 * (1 - it.yearlyOffPct / 100))) : it.price;
    const on = active(it.discount, now);
    const final = !on ? base : it.discount.kind === 'percent' ? money(base * (1 - Math.min(100, it.discount.value) / 100)) : money(Math.max(0, base - it.discount.value));
    return { iv, base: money(base), final, discounted: on && final < base, off: base > 0 ? Math.round((1 - final / base) * 100) : 0, label: on ? it.discount.label : '', code: on ? it.discount.code : '', perMonth: iv === 'year' ? money(final / 12) : null };
  }
  /** the ways an item can be bought right now */
  function ways(it) { return it.kind === 'subscription' ? [it.billMonthly && 'month', it.billYearly && 'year'].filter(Boolean) : ['once']; }
  const ivName = (iv) => (iv === 'month' ? 'month' : iv === 'year' ? 'year' : '');
  const catOf = (c) => normalize(c);

  /** CSS for .vx-store (written into the site's stylesheet, or injected into a game) */
  function css(store) {
    const s = store || STORE, light = s.theme === 'light', bg = s.bg || (light ? '#ffffff' : '#161a25'), tx = s.text || (light ? '#1a1f2b' : '#e8ecf4');
    return `.vx-store{--a:${s.accent};--bg:${bg};--tx:${tx};--r:${s.radius}px;--b:${light ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.14)'};color:var(--tx);background:var(--bg);border-radius:calc(var(--r) + 4px);padding:20px;box-sizing:border-box;font-family:system-ui,sans-serif;max-width:${s.layout === 'list' ? 560 : 980}px;margin:0 auto}` +
      '.vx-store h2{margin:0 0 4px;font-size:22px}.vx-store .sub{opacity:.8;margin:0 0 14px}.vx-store .vx-toggle{display:inline-flex;border:1px solid var(--b);border-radius:999px;overflow:hidden;margin:0 0 14px}.vx-store .vx-toggle button{background:none;border:0;color:inherit;padding:6px 14px;cursor:pointer;font:inherit}.vx-store .vx-toggle button.on{background:var(--a);color:#fff}' +
      `.vx-items{display:grid;gap:12px;grid-template-columns:repeat(${s.layout === 'list' ? 1 : s.columns},minmax(0,1fr))}.vx-card{border:1px solid var(--b);border-radius:var(--r);padding:14px;display:flex;flex-direction:column;gap:6px;position:relative;min-width:0}.vx-card.hl{border-color:var(--a);box-shadow:0 0 0 2px var(--a)}` +
      '.vx-list .vx-card{flex-direction:row;align-items:center;gap:12px}.vx-list .vx-card .vx-body{flex:1;min-width:0}.vx-card .ic{font-size:28px}.vx-card h3{margin:0;font-size:16px}.vx-card p{margin:0;opacity:.8;font-size:13px}' +
      '.vx-badge{position:absolute;top:-10px;right:12px;background:var(--a);color:#fff;border-radius:999px;padding:2px 10px;font-size:11px;font-weight:700}.vx-price{font-size:20px;font-weight:700}.vx-price s{opacity:.55;font-size:14px;font-weight:400;margin-right:6px}.vx-price small{font-weight:400;opacity:.75;font-size:12px}.vx-off{display:inline-block;background:rgba(46,160,90,.2);color:#2ea05a;border-radius:6px;padding:1px 7px;font-size:12px;font-weight:600}' +
      '.vx-buy{display:block;text-align:center;text-decoration:none;border:0;border-radius:calc(var(--r) - 2px);background:var(--a);color:#fff;padding:10px 12px;font:inherit;font-weight:600;cursor:pointer;margin-top:4px}.vx-buy[disabled]{opacity:.55;cursor:default}.vx-foot{font-size:12px;opacity:.75;margin-top:14px}.vx-foot a{color:inherit}.vx-msg{min-height:1.2em;color:#d9534f;font-size:13px;margin-top:8px}@media(max-width:620px){.vx-items{grid-template-columns:1fr!important}}';
  }
  /** the store layout as HTML. opt: { mode:'game'|'site', href(item, iv) → url (site), only:[ids], now, interval:'month'|'year' } */
  function html(cat, opt) {
    const c = normalize(cat), s = c.store, o = opt || {}, now = o.now || Date.now(), game = o.mode === 'game';
    const items = c.items.filter((x) => x.on && (!o.only || !o.only.length || o.only.includes(x.id)));
    const hasSub = items.some((x) => x.kind === 'subscription' && x.billMonthly && x.billYearly), iv = o.interval === 'year' ? 'year' : 'month';
    const cards = items.map((x) => {
      const w = ways(x); if (!w.length) return '';
      const pick = x.kind === 'subscription' ? (w.includes(iv) ? iv : w[0]) : 'once', p = priceOf(x, pick, now);
      const priceHtml = `<div class="vx-price">${s.showDiscounts && p.discounted ? `<s>${esc(fmt(p.base, c.currency))}</s>` : ''}${esc(fmt(s.showDiscounts ? p.final : p.base, c.currency))}${x.kind === 'subscription' ? ` <small>/ ${ivName(pick)}</small>` : ''}</div>` +
        (s.showDiscounts && p.discounted ? `<div><span class="vx-off">−${p.off}%${p.label ? ' · ' + esc(p.label) : ''}</span>${p.code ? ` <small>code ${esc(p.code)}</small>` : ''}</div>` : '') +
        (x.kind === 'subscription' && pick === 'year' ? `<small>${esc(fmt(p.perMonth, c.currency))} / month</small>` : '') + (x.kind === 'consumable' ? `<small>${esc(String(x.grant.amount))} ${esc(x.grant.variable)}</small>` : '');
      const lbl = esc(s.buttonText) + ' – ' + esc(x.name), buy = game ? `<button type="button" class="vx-buy" data-item="${esc(x.id)}" data-iv="${pick}">${lbl}</button>` : `<a class="vx-buy" href="${esc(o.href ? o.href(x, pick) : '#')}">${lbl}</a>`;
      return `<div class="vx-card${s.highlight === x.id ? ' hl' : ''}" data-item="${esc(x.id)}">${x.badge ? `<span class="vx-badge">${esc(x.badge)}</span>` : ''}${x.icon ? `<div class="ic" aria-hidden="true">${esc(x.icon)}</div>` : ''}<div class="vx-body"><h3>${esc(x.name)}</h3>${x.desc ? `<p>${esc(x.desc)}</p>` : ''}${priceHtml}</div>${buy}</div>`;
    }).join('');
    const toggle = s.yearlyToggle && hasSub ? `<div class="vx-toggle" role="group" aria-label="Billing period"><button type="button" data-iv-pick="month" class="${iv === 'month' ? 'on' : ''}">Monthly</button><button type="button" data-iv-pick="year" class="${iv === 'year' ? 'on' : ''}">Yearly</button></div>` : '';
    return `<div class="vx-store ${s.layout === 'list' ? 'vx-list' : ''}" data-layout="${s.layout}">${s.title ? `<h2>${esc(s.title)}</h2>` : ''}${s.subtitle ? `<p class="sub">${esc(s.subtitle)}</p>` : ''}${toggle}<div class="vx-items">${cards || '<p>Nothing is for sale yet.</p>'}</div><div class="vx-msg" role="alert"></div>${s.footer || s.termsUrl ? `<div class="vx-foot">${esc(s.footer)}${s.termsUrl ? ` <a href="${esc(s.termsUrl)}" target="_blank" rel="noopener noreferrer">Terms</a>` : ''}</div>` : ''}</div>`;
  }
  /** pre-filled catalogue templates for the editors */
  const TEMPLATES = {
    unlock: () => ({ kind: 'once', name: 'Full game', desc: 'Unlock everything, forever.', icon: '🔓', price: 9.99 }),
    coins: () => ({ kind: 'consumable', name: '5 Gold', icon: '🪙', price: 12, grant: { variable: 'gold', amount: 5 } }),
    tier: () => ({ kind: 'subscription', name: 'Basic', icon: '⭐', level: 1, monthly: 15, yearlyOffPct: 17 }),
    tierPlus: () => ({ kind: 'subscription', name: 'Advanced', icon: '💎', level: 2, monthly: 30, yearlyOffPct: 17, badge: 'Best value' })
  };
  const api = { KINDS, LAYOUTS, STORE, normalize, priceOf, ways, fmt, css, html, TEMPLATES, catOf, idOk };
  root.VXPay = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
