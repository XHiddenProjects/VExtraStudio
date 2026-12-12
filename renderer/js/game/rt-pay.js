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


  /* ---------- icons: emoji, built-in line icons (by name) or the owner's own SVG (cleaned) ---------- */
  const ICONS = {
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    gem: '<path d="M6 3h12l4 6-10 13L2 9z"/><path d="M11 3 8 9l4 13 4-13-3-6M2 9h20"/>',
    crown: '<path d="M2 6l5 4 5-7 5 7 5-4-2 13H4z"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5h4a1.8 1.8 0 0 1 0 3.5h-3a1.8 1.8 0 0 0 0 3.5h4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3M16 7l3 3M14 9l2 2"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    gift: '<path d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>',
    bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    rocket: '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1zM12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2zM9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1.1 1.2C7.8 18.8 7 20.2 7 22M14 14.7V17c0 .6.5 1 1.1 1.2 1.1.6 1.9 2 1.9 3.8M18 2H6v7a6 6 0 0 0 12 0V2z"/>',
    cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.4 1-3 0 1.4 1 2.5 2.5 2.5z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    gamepad: '<path d="M6 12h4M8 10v4M15 13h.01M18 11h.01M17.3 5H6.7a4 4 0 0 0-3.9 3.2L2 17a2.5 2.5 0 0 0 4.3 1.6L8 16.5h8l1.7 2.1A2.5 2.5 0 0 0 22 17l-.8-8.8A4 4 0 0 0 17.3 5z"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M4.9 4.9l14.2 14.2"/>'
  };
  const SVG_TAGS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'lineargradient', 'radialgradient', 'stop', 'title']);
  const SVG_ATTR = new Set(['viewbox', 'width', 'height', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'points', 'transform', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'clip-rule', 'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'id', 'xmlns', 'preserveaspectratio']);
  const CAMEL = { viewbox: 'viewBox', lineargradient: 'linearGradient', radialgradient: 'radialGradient', gradientunits: 'gradientUnits', gradienttransform: 'gradientTransform', preserveaspectratio: 'preserveAspectRatio' };
  /** keeps only plain drawing shapes: no scripts, no event handlers, no external images or links. Returns '' when nothing usable is left. */
  function cleanSvg(src) {
    let t = String(src == null ? '' : src).trim();
    /* a leading <?xml …?>, <!DOCTYPE …> or <!-- … --> (files saved from drawing programs) is skipped by position; anything of that kind later on is refused */
    for (let n = 0; n < 8 && t[0] === '<' && (t[1] === '?' || t[1] === '!'); n++) { const end = t.startsWith('<!--') ? t.indexOf('-->') + 2 : t.indexOf('>'); if (end < 2) return ''; t = t.slice(end + 1).trim(); }
    if (t.length > 6000 || t.indexOf('<!') !== -1 || t.indexOf('<?') !== -1 || !/^<svg[\s>]/i.test(t)) return '';
    let out = '', depth = 0, sawSvg = false; const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^<>]*?)?)(\/?)>/g; let m; const rawTagCount = (t.match(/</g) || []).length, tagCount = (t.match(/<\/?[a-zA-Z]/g) || []).length; if (rawTagCount !== tagCount) return '';
    while ((m = re.exec(t))) {
      const closing = !!m[1], name = m[2].toLowerCase(), self = !!m[4]; if (!SVG_TAGS.has(name)) return '';
      if (closing) { out += '</' + (CAMEL[name] || name) + '>'; depth--; continue; }
      let attrs = ''; const ar = /([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g; let a; const body = m[3] || '';
      while ((a = ar.exec(body))) {
        const k = a[1].toLowerCase(), v = a[3] !== undefined ? a[3] : a[4]; if (!SVG_ATTR.has(k)) continue; if (/[<>]/.test(v) || /javascript:|data:|&#|expression\s*\(/i.test(v)) continue; if (/url\s*\(/i.test(v) && !/^\s*url\(\s*#[\w-]+\s*\)\s*$/i.test(v)) continue;
        if (k === 'xmlns' && v !== 'http://www.w3.org/2000/svg') continue; attrs += ' ' + (CAMEL[k] || k) + '="' + v.replace(/"/g, '&quot;') + '"';
      }
      if (name === 'svg') { sawSvg = true; if (depth > 0) return ''; }
      out += '<' + (CAMEL[name] || name) + attrs + (self ? '/>' : '>'); if (!self) depth++;
    }
    if (!sawSvg || depth !== 0) return ''; return /^<svg[\s>]/.test(out) ? out : '';
  }
  /** the icon field: a built-in icon name, an <svg>…</svg>, or a few emoji / characters */
  function cleanIcon(v) {
    const t = String(v == null ? '' : v).trim(); if (!t) return ''; if (t[0] === '<') return cleanSvg(t); if (/^[a-z]{2,12}$/.test(t) && ICONS[t]) return t; return str(t, 12);
  }
  /** the icon as a real DOM element (for editors): built node by node from the cleaned markup, no HTML parsing */
  function iconNode(v, doc) {
    doc = doc || document; const t = iconHtml(v); if (!t) return null; if (t[0] !== '<') return doc.createTextNode(t);
    const NS = 'http://www.w3.org/2000/svg', re = /<(\/?)([a-zA-Z]+)((?:\s+[^<>]*?)?)(\/?)>/g; let m, root = null, cur = null;
    while ((m = re.exec(t))) {
      if (m[1]) { cur = cur && cur.parentNode && cur.parentNode.nodeType === 1 ? cur.parentNode : null; continue; }
      const e = doc.createElementNS(NS, m[2]), ar = /([a-zA-Z:-]+)="([^"]*)"/g; let a; while ((a = ar.exec(m[3] || ''))) e.setAttribute(a[1], a[2].split('&quot;').join('"'));
      if (cur) cur.appendChild(e); else if (!root) root = e; else return root; if (!m[4]) cur = e;
    }
    return root;
  }
  function iconHtml(v) {
    const t = cleanIcon(v); if (!t) return ''; if (t[0] === '<') return t.replace(/^<svg/, '<svg class="vx-svg" focusable="false"'); if (ICONS[t]) return '<svg class="vx-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + ICONS[t] + '</svg>'; return esc(t);
  }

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
      id, name: str(x.name, 60) || 'Item ' + (i + 1), desc: str(x.desc, 200), icon: cleanIcon(x.icon), badge: str(x.badge, 24), kind,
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
    const s = store || STORE, light = s.theme === 'light', bg = s.bg || (light ? '#ffffff' : '#161a25'), tx = s.text || (light ? '#1a1f2b' : '#e8ecf4'), cols = Math.max(1, Math.min(6, +s.columns || 3));
    /* container queries: the layout follows the width of the store window itself (a phone, a narrow editor panel or a wide page), not the whole screen */
    return `.vx-store{--a:${s.accent};--bg:${bg};--tx:${tx};--r:${s.radius}px;--b:${light ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.14)'};color:var(--tx);background:var(--bg);border-radius:calc(var(--r) + 4px);padding:22px;box-sizing:border-box;width:100%;font-family:system-ui,sans-serif;max-width:${s.layout === 'list' ? 600 : 1000}px;margin:0 auto;container-type:inline-size;line-height:1.4}` +
      '.vx-store *{box-sizing:border-box}.vx-store h2{margin:0 0 4px;font-size:clamp(20px,5cqi,26px);line-height:1.2}.vx-store .sub{opacity:.8;margin:0 0 16px}' +
      '.vx-store .vx-toggle{display:flex;width:max-content;max-width:100%;border:1px solid var(--b);border-radius:999px;padding:3px;margin:6px auto 22px;gap:2px}.vx-store .vx-toggle button{background:none;border:0;border-radius:999px;color:inherit;padding:7px 18px;cursor:pointer;font:inherit;font-weight:600;opacity:.75;transition:background .15s,opacity .15s}.vx-store .vx-toggle button.on{background:var(--a);color:#fff;opacity:1}' +
      `.vx-items{display:grid;gap:18px 14px;padding-top:10px;grid-template-columns:repeat(${s.layout === 'list' ? 1 : cols},minmax(0,1fr));align-items:stretch}` +
      '.vx-card{border:1px solid var(--b);border-radius:var(--r);padding:18px 16px 16px;display:flex;flex-direction:column;gap:12px;position:relative;min-width:0;background:rgba(127,127,127,.06)}.vx-card.hl{border-color:var(--a);box-shadow:0 0 0 2px var(--a)}' +
      '.vx-card .vx-body{display:flex;flex-direction:column;gap:6px;flex:1 1 auto;min-width:0}.vx-card .ic{font-size:30px;line-height:1;display:flex;align-items:center;color:var(--a)}.vx-card .ic .vx-svg{width:1.1em;height:1.1em;flex:none}.vx-card h3{margin:0;font-size:17px;line-height:1.25;overflow-wrap:anywhere}.vx-card p{margin:0;opacity:.8;font-size:13.5px;overflow-wrap:anywhere}' +
      '.vx-badge{position:absolute;top:0;right:14px;transform:translateY(-50%);background:var(--a);color:#fff;border-radius:999px;padding:3px 11px;font-size:11px;font-weight:700;line-height:1.3;white-space:nowrap;max-width:calc(100% - 28px);overflow:hidden;text-overflow:ellipsis}' +
      '.vx-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 6px;font-size:22px;font-weight:700;margin-top:2px}.vx-price s{opacity:.55;font-size:14px;font-weight:400}.vx-price small,.vx-body>small{font-weight:400;opacity:.75;font-size:12.5px}.vx-off{display:inline-block;background:rgba(46,160,90,.2);color:#2ea05a;border-radius:6px;padding:1px 7px;font-size:12px;font-weight:600}' +
      '.vx-buy{display:block;text-align:center;text-decoration:none;border:0;border-radius:calc(var(--r) - 2px);background:var(--a);color:#fff;padding:11px 16px;font:inherit;font-weight:600;cursor:pointer;margin-top:auto;width:100%;overflow-wrap:anywhere}.vx-buy:hover{filter:brightness(1.08)}.vx-buy:focus-visible{outline:2px solid var(--tx);outline-offset:2px}.vx-buy[disabled]{opacity:.55;cursor:default}' +
      '.vx-list .vx-card{flex-direction:row;align-items:center;gap:14px}.vx-list .vx-card .vx-body{flex:1 1 0}.vx-list .vx-buy{width:auto;flex:none;margin:0;white-space:nowrap;padding:11px 20px}' +
      '.vx-foot{font-size:12px;opacity:.75;margin-top:18px}.vx-foot a{color:inherit}.vx-msg{min-height:1.2em;color:#d9534f;font-size:13px;margin-top:10px}' +
      '@container (max-width:720px){.vx-items{grid-template-columns:repeat(2,minmax(0,1fr))}}@container (max-width:460px){.vx-items{grid-template-columns:minmax(0,1fr)}.vx-list .vx-card{flex-wrap:wrap}.vx-list .vx-buy{width:100%;white-space:normal}}' +
      '@media(max-width:620px){.vx-items{grid-template-columns:minmax(0,1fr)}}';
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
      return `<div class="vx-card${s.highlight === x.id ? ' hl' : ''}" data-item="${esc(x.id)}">${x.badge ? `<span class="vx-badge">${esc(x.badge)}</span>` : ''}${x.icon ? `<div class="ic" aria-hidden="true">${iconHtml(x.icon)}</div>` : ''}<div class="vx-body"><h3>${esc(x.name)}</h3>${x.desc ? `<p>${esc(x.desc)}</p>` : ''}${priceHtml}</div>${buy}</div>`;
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
  const api = { iconNode, ICONS, cleanSvg, cleanIcon, iconHtml, KINDS, LAYOUTS, STORE, normalize, priceOf, ways, fmt, css, html, TEMPLATES, catOf, idOk };
  root.VXPay = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
