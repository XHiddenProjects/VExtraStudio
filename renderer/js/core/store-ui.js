/* Vextra – store & payments editor, shared by the game editor (More ▸ 🛒 Store & payments) and the website builder (Site ▸ Payments).
 * VX.storeUI.editor(catalog, { mode:'game'|'site' }) → { el, get() }   |   VX.storeUI.openGame(project, onSave) */
(function () {
  const { h } = VX, PAY = () => window.VXPay;
  const U = (VX.storeUI = {});
  const lab = (t, el, hint) => h('label', { style: 'display:flex;flex-direction:column;gap:3px;margin:6px 0;font-size:13px;flex:1 1 150px;min-width:0' }, h('span', { style: 'color:var(--muted)' }, t), el, hint ? h('span', { style: 'color:var(--muted);font-size:12px' }, hint) : null);
  const inp = (v, ph, type) => h('input', { type: type || 'text', value: v == null ? '' : v, placeholder: ph || '', step: type === 'number' ? 'any' : null });
  const sel = (v, opts) => { const s = h('select', {}, opts.map(([a, l]) => h('option', { value: a }, l))); s.value = v; return s; };
  const KIND = [['once', 'One-time unlock'], ['consumable', 'Pack / currency (e.g. 5 gold)'], ['subscription', 'Subscription tier (monthly / yearly)']];

  /* icon choice: emoji, one of the built-in line icons, or your own SVG (typed, pasted or loaded from a file) */
  const EMOJI = ['🔓','🔒','⭐','💎','👑','🪙','💰','🎁','🛒','⚡','🔥','🚀','🏆','🛡️','⚔️','❤️','🎮','🎵','🎨','🧩','🌟','✨','🍀','🎯','🧪','🗝️','📦','🎟️'];
  U.iconPicker = function (input, onPick) {
    const wrap = h('div', { style: 'position:relative;display:flex;gap:6px;align-items:stretch' }), pop = h('div', { style: 'display:none;position:absolute;z-index:30;top:100%;left:0;margin-top:4px;width:min(320px,86vw);max-height:300px;overflow:auto;background:var(--bg2,#161a25);border:1px solid var(--border,#2b3246);border-radius:10px;padding:8px;box-shadow:0 10px 30px rgba(0,0,0,.45)' });
    const set = (v) => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); onPick && onPick(); prev(); pop.style.display = 'none'; };
    const cell = (inner, title, v) => { const b = h('button', { type: 'button', class: 'btn sm', title, style: 'width:38px;height:38px;padding:0;display:inline-flex;align-items:center;justify-content:center;font-size:20px' }); if (inner[0] === '<') { const d = new DOMParser().parseFromString(inner, 'image/svg+xml').documentElement; if (d && d.nodeName === 'svg') { d.setAttribute('width', '22'); d.setAttribute('height', '22'); b.appendChild(document.importNode(d, true)); } } else b.textContent = inner; b.addEventListener('click', () => set(v)); return b; };
    const grid = (t, items) => h('div', {}, h('div', { style: 'font-size:12px;color:var(--muted);margin:6px 0 4px' }, t), h('div', { style: 'display:flex;flex-wrap:wrap;gap:4px' }, items));
    const names = Object.keys((PAY().ICONS) || {});
    pop.append(
      grid('Icons', names.map((n) => cell(PAY().iconHtml(n), n, n))), grid('Emoji', EMOJI.map((e) => cell(e, e, e))),
      h('div', { style: 'margin-top:8px;display:flex;gap:6px;flex-wrap:wrap' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => { const f = h('input', { type: 'file', accept: '.svg,image/svg+xml' }); f.onchange = async () => { const fl = f.files && f.files[0]; if (!fl) return; const t = await fl.text(); if (!PAY().cleanSvg(t)) { VX.ui.toast('That file is not a usable SVG (scripts and images inside it are not allowed).', 'error'); return; } set(t); }; f.click(); } }, 'Load an SVG file…'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => set('') }, 'No icon')),
      h('div', { style: 'font-size:11.5px;color:var(--muted);margin-top:6px' }, 'You can also paste SVG code straight into the box. Scripts and external images are removed.'));
    const shown = h('span', { style: 'display:inline-flex;align-items:center;justify-content:center;min-width:34px;font-size:20px' });
    const prev = () => {   /* the cleaned icon is parsed as an image document and its element inserted, never written as HTML text */
      shown.textContent = ''; const v = PAY().iconHtml(PAY().cleanIcon(input.value)); if (!v) return;
      if (v[0] !== '<') { shown.textContent = v; return; }
      const doc = new DOMParser().parseFromString(v, 'image/svg+xml'), sv = doc.documentElement; if (!sv || sv.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) return;
      sv.setAttribute('width', '22'); sv.setAttribute('height', '22'); shown.appendChild(document.importNode(sv, true));
    };
    input.style.flex = '1 1 auto'; input.style.minWidth = '0'; input.addEventListener('input', prev); prev();
    const open = h('button', { type: 'button', class: 'btn sm', title: 'Pick an icon', 'aria-haspopup': 'true', onclick: (e) => { e.stopPropagation(); pop.style.display = pop.style.display === 'none' ? 'block' : 'none'; } }, 'Pick ▾');
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) pop.style.display = 'none'; });
    wrap.append(shown, input, open, pop); return wrap;
  };

  U.editor = function (catalog, opt) {
    const site = opt && opt.mode === 'site', cat = PAY().normalize(catalog || {}), items = cat.items.map((x) => JSON.parse(JSON.stringify(x)));
    const root = h('div', {}), list = h('div', {}), pv = h('div', { style: 'margin-top:8px;border:1px solid var(--border,#2b3246);border-radius:10px;padding:10px;overflow:auto;max-height:420px;background:#0b0e14' });
    const cur = sel(cat.currency, ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'INR', 'BRL', 'CHF', 'SEK', 'MXN'].map((c) => [c, c]));
    const st = cat.store, S = {
      layout: sel(st.layout, [['cards', 'Cards (grid)'], ['list', 'List'], ['tiers', 'Tiers (side by side)']]), columns: inp(st.columns, '', 'number'), theme: sel(st.theme, [['dark', 'Dark'], ['light', 'Light']]),
      accent: inp(st.accent, '#5b8cff', 'color'), bg: inp(st.bg, 'background (empty = theme)'), text: inp(st.text, 'text colour (empty = theme)'), radius: inp(st.radius, '', 'number'), title: inp(st.title), subtitle: inp(st.subtitle), buttonText: inp(st.buttonText, 'Buy'), closeText: inp(st.closeText, 'Close'),
      showDiscounts: h('input', { type: 'checkbox' }), yearlyToggle: h('input', { type: 'checkbox' }), highlight: inp(st.highlight, 'item id to highlight'), footer: inp(st.footer), termsUrl: inp(st.termsUrl, 'https://…/terms')
    };
    S.showDiscounts.checked = st.showDiscounts; S.yearlyToggle.checked = st.yearlyToggle;
    const gather = () => PAY().normalize({ currency: cur.value, items, store: { layout: S.layout.value, columns: +S.columns.value, theme: S.theme.value, accent: S.accent.value, bg: S.bg.value.trim(), text: S.text.value.trim(), radius: +S.radius.value, title: S.title.value, subtitle: S.subtitle.value, buttonText: S.buttonText.value, closeText: S.closeText.value, showDiscounts: S.showDiscounts.checked, yearlyToggle: S.yearlyToggle.checked, highlight: S.highlight.value.trim(), footer: S.footer.value, termsUrl: S.termsUrl.value.trim() } });
    let pvIv = 'month';   /* which billing period the preview shows; kept between redraws so the Monthly / Yearly pill works both ways */
    const refresh = () => {
      opt && opt.onChange && opt.onChange(gather()); const c = gather();
      pv.replaceChildren(...new DOMParser().parseFromString('<style>' + PAY().css(c.store) + '</style>' + PAY().html(c, { mode: 'game', href: () => '#', interval: pvIv }), 'text/html').body.childNodes);
      pv.querySelectorAll('button,a').forEach((b) => { b.onclick = (e) => { e.preventDefault(); const t = b.getAttribute('data-iv-pick'); if (t) { pvIv = t; refresh(); } }; });
    };
    const bind = (el, f) => { ['input', 'change'].forEach((e) => el.addEventListener(e, () => { f && f(); refresh(); })); return el; };
    const card = (x, i) => {
      const f = {
        kind: sel(x.kind, KIND), name: inp(x.name), icon: inp(x.icon, '🪙'), badge: inp(x.badge, 'Best value'), desc: inp(x.desc), price: inp(x.price, '9.99', 'number'), monthly: inp(x.monthly, '15', 'number'), yearly: inp(x.yearly, 'empty = monthly × 12 − discount %', 'number'), off: inp(x.yearlyOffPct, '17', 'number'),
        level: inp(x.level, '1', 'number'), gv: inp(x.grant.variable, 'gold'), ga: inp(x.grant.amount, '5', 'number'), unlocks: h('input', { type: 'checkbox' }),
        bm: h('input', { type: 'checkbox' }), by: h('input', { type: 'checkbox' }), on: h('input', { type: 'checkbox' }),
        pid: inp(x.productId, 'store product id'), pidY: inp(x.productIdYear, 'store product id – yearly'), link: inp(x.link, 'https://… checkout link'), linkY: inp(x.linkYear, 'https://… yearly checkout link'), pp: inp(x.paypalPlanId, 'P-… PayPal plan id (monthly)'), ppY: inp(x.paypalPlanIdYear, 'P-… PayPal plan id (yearly)'),
        dk: sel(x.discount.kind, [['none', 'No discount'], ['percent', 'Percent off'], ['amount', 'Amount off']]), dv: inp(x.discount.value, '10', 'number'), dl: inp(x.discount.label, 'Launch sale'), du: inp(x.discount.until, 'YYYY-MM-DD (empty = no end)'), dc: inp(x.discount.code, 'optional code')
      };
      f.unlocks.checked = x.unlocks; f.bm.checked = x.billMonthly; f.by.checked = x.billYearly; f.on.checked = x.on;
      const sync = () => {
        x.kind = f.kind.value; x.name = f.name.value; x.icon = f.icon.value; x.badge = f.badge.value; x.desc = f.desc.value; x.price = +f.price.value || 0; x.monthly = +f.monthly.value || 0; x.yearly = f.yearly.value === '' ? null : +f.yearly.value; x.yearlyOffPct = +f.off.value || 0; x.level = +f.level.value || 1;
        x.grant = { variable: f.gv.value, amount: +f.ga.value || 1 }; x.unlocks = f.unlocks.checked; x.billMonthly = f.bm.checked; x.billYearly = f.by.checked; x.on = f.on.checked; x.productId = f.pid.value; x.productIdYear = f.pidY.value; x.link = f.link.value; x.linkYear = f.linkY.value; x.paypalPlanId = f.pp.value; x.paypalPlanIdYear = f.ppY.value;
        x.discount = { kind: f.dk.value, value: +f.dv.value || 0, label: f.dl.value, until: f.du.value.trim(), code: f.dc.value };
      };
      const iconBox = U.iconPicker(f.icon, () => { sync(); refresh(); });
      const row = (...c) => h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, ...c), body = h('div', {});
      const show = () => {
        const k = f.kind.value, sub = k === 'subscription', con = k === 'consumable';
        body.replaceChildren(...[
          row(lab('Name', f.name), lab('Icon', iconBox), lab('Badge', f.badge)), lab('Description', f.desc),
          sub ? row(lab('Monthly price', f.monthly), lab('Yearly price', f.yearly, 'Leave empty to convert automatically'), lab('Yearly discount %', f.off, 'Used when the yearly price is empty'), lab('Tier level (1–9)', f.level)) : row(lab('Price', f.price)),
          sub ? row(h('label', { class: 'row g6' }, f.bm, 'Offer monthly'), h('label', { class: 'row g6' }, f.by, 'Offer yearly')) : null,
          con ? row(lab('Player receives', f.ga), lab('Into game variable', f.gv, 'e.g. gold – the Store block adds the amount to it')) : h('label', { class: 'row g6' }, f.unlocks, 'Counts as "unlocked" (variable licensed / owned_' + x.id + ')'),
          h('div', { class: 'row g6 wrap' }, lab('Discount', f.dk), lab('Value', f.dv), lab('Label', f.dl), lab('Ends on', f.du), lab('Code', f.dc)),
          site ? h('div', {}, row(lab('Checkout link (Stripe / Lemon Squeezy)', f.link), sub ? lab('Yearly checkout link', f.linkY) : null), sub ? row(lab('PayPal plan id', f.pp), lab('PayPal yearly plan id', f.ppY)) : null)
            : row(lab('Store product id', f.pid, 'The id you created in Google Play / App Store / Steam / RevenueCat'), sub ? lab('Yearly product id', f.pidY) : null)].filter(Boolean));
      };
      Object.values(f).forEach((e) => ['input', 'change'].forEach((ev) => e.addEventListener(ev, () => { sync(); refresh(); })));
      /* the fields are built once and only re-arranged when the kind of item changes; re-building them on every key press took the cursor out of the box after one letter */
      f.kind.addEventListener('change', show);
      show();
      const del = h('button', { class: 'btn sm', onclick: () => { items.splice(i, 1); draw(); refresh(); } }, 'Remove'), up = h('button', { class: 'btn sm', onclick: () => { if (i) { items.splice(i - 1, 0, items.splice(i, 1)[0]); draw(); refresh(); } } }, '↑');
      return h('div', { style: 'display:block;border:1px solid var(--border);border-radius:12px;padding:10px;margin:10px 0;background:var(--bg3)' }, h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, h('label', { class: 'row g6', style: 'font-weight:600;flex:1' }, f.on, 'On'), h('span', { style: 'color:var(--muted);font-size:12px' }, 'id: ' + x.id), f.kind, up, del), body);
    };
    const draw = () => { list.replaceChildren(...items.map(card), ...(items.length ? [] : [h('p', { style: 'color:var(--muted)' }, 'Nothing for sale yet – add an item below.')])); };
    const add = (key) => { const t = PAY().TEMPLATES[key](); const n = PAY().normalize({ items: items.concat([t]) }).items; items.length = 0; n.forEach((i) => items.push(JSON.parse(JSON.stringify(i)))); draw(); refresh(); };
    const adds = h('div', { class: 'row g6 wrap' }, ...[['unlock', '+ One-time unlock'], ['coins', '+ Currency pack'], ['tier', '+ Subscription tier'], ['tierPlus', '+ Higher tier']].map(([k, t]) => h('button', { class: 'btn sm', onclick: () => add(k) }, t)));
    Object.values(S).concat([cur]).forEach((e) => bind(e));
    root.append(
      h('h4', {}, site ? 'What you sell on this site' : 'What you sell in the game'), lab('Currency', cur), list, adds,
      h('div', { style: 'color:var(--muted);font-size:12px;margin:6px 0' }, site ? 'Each item needs a checkout link from your payment provider (Stripe, Lemon Squeezy, PayPal, Ko-fi). Prices here are what visitors see; the provider charges the real amount.' : 'Each item needs the product id you created in the store. The prices here are a label – the store charges the real price and may show its own.'),
      h('h4', {}, 'How the store looks'),
      h('div', { class: 'row g6 wrap' }, lab('Layout', S.layout), lab('Columns', S.columns), lab('Theme', S.theme), lab('Accent colour', S.accent), lab('Corner radius', S.radius)),
      h('div', { class: 'row g6 wrap' }, lab('Background (css colour)', S.bg), lab('Text colour', S.text)),
      h('div', { class: 'row g6 wrap' }, lab('Title', S.title), lab('Subtitle', S.subtitle)), h('div', { class: 'row g6 wrap' }, lab('Buy button text', S.buttonText), lab('Close button text', S.closeText), lab('Highlight item id', S.highlight)),
      h('div', { class: 'row g6 wrap' }, h('label', { class: 'row g6' }, S.showDiscounts, 'Show discounts'), h('label', { class: 'row g6' }, S.yearlyToggle, 'Monthly / yearly switch')),
      lab('Footer text', S.footer), lab('Terms link', S.termsUrl),
      h('h4', {}, 'Preview'), pv);
    draw(); refresh();
    return { el: root, get: gather };
  };

  U.openGame = function (project, onSave) {
    const ed = U.editor((project.settings || {}).payments, { mode: 'game' });
    const m = VX.ui.modal({ title: '🛒 Store & payments', wide: true, body: h('div', {}, h('p', { style: 'margin-top:0;color:var(--muted);font-size:13px' }, 'Design what players can buy: one-time unlocks, packs like “5 gold → $12.00”, and subscription tiers with monthly and yearly prices, plus discounts. Open it in the game with the Store block (category Payment). The app store takes the payment; Vextra makes no keys. How purchases are processed (store or RevenueCat) is set in More ▸ 💰 Paywall.'), ed.el),
      actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn', onclick: () => { if (window.VXRT && VXRT.store) VXRT.store.open({ settings: project.settings, container: document.body, vars: {}, emit() {}, paused: true, on() { return () => {}; } }, null, { preview: true, catalog: ed.get() }); } }, 'Preview window'),
        h('button', { class: 'btn primary', onclick: () => { const c = ed.get(); const bad = c.items.find((x) => x.on && x.kind === 'consumable' && !x.grant.variable); if (bad) return VX.ui.toast('Give “' + bad.name + '” a variable to add to.', 'error'); project.settings.payments = c; m.close(); VX.ui.toast('Store saved – open it with the Store block.', 'ok'); onSave && onSave(c); } }, 'Save')] });
    return m;
  };
})();
