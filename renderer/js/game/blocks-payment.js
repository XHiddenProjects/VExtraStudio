/* Vextra blocks – Payment (store window, buy, ownership checks). Catalogue and look are set in More ▸ 🛒 Store & payments. */
(function () {
  const VXRT = window.VXRT, B = VXRT.registerBlock, P = VXRT.P;
  const S = () => VXRT.store;
  const items = (g) => { try { return S().catalog(g).items.filter((x) => x.on); } catch { return []; } };
  B({ id: 'store', cat: 'payment', label: 'Store', desc: 'Opens your store window (set up in More ▸ 🛒 Store & payments): one-time unlocks, packs like "5 gold" and subscription tiers with discounts. "bought" fires when the player buys something, "closed" when the window is closed. The game is paused while it is open.',
    inputs: ['open'], outputs: ['bought', 'closed'], params: [],
    init(n, g) { n.cleanups.push(g.on('store:bought', () => g.send(n, 'bought', 1))); },
    onInput(n, port, v, g) { if (!S()) return g.send(n, 'closed', 1); S().open(g, () => g.send(n, 'closed', 1), { preview: !!(g.opts && (g.opts.host || g.opts.channel)) }); } });
  B({ id: 'buyItem', cat: 'payment', label: 'Buy Item', desc: 'Starts the store purchase of one item without opening the window (for example a "Buy 20 gold" button). Item = the id from the store editor. Interval (month / year) is only for subscriptions. "done" = bought, "failed" = cancelled or not possible (the text is sent on "error").',
    inputs: ['buy'], outputs: ['done', 'failed', 'error'], params: [P.text('item', 'Item id (see Store & payments)', ''), P.sel('interval', 'Subscription billing', [['month', 'Monthly'], ['year', 'Yearly']], 'month')],
    onInput(n, port, v, g) { if (!S()) return g.send(n, 'failed', 1); const id = n.p.item || String(v || ''); S().buy(g, id, n.p.interval, { preview: !!(g.opts && (g.opts.host || g.opts.channel)) }).then((ok) => g.send(n, ok ? 'done' : 'failed', 1), (e) => { g.send(n, 'error', String((e && e.message) || 'failed')); g.send(n, 'failed', 1); }); } });
  B({ id: 'ownsItem', cat: 'payment', label: 'Owns Item / Tier', desc: 'Checks what the player owns. Item id: a one-time unlock or subscription. Minimum tier: also yes when a subscription of at least that level is active (0 = ignore). "yes" / "no" fire on every check; the variable tier always holds the player\'s current level.',
    inputs: ['check'], outputs: ['yes', 'no', 'tier'], params: [P.text('item', 'Item id (empty = use the tier only)', ''), P.num('tier', 'Minimum tier (0 = ignore)', 0, { min: 0, max: 9, step: 1 })],
    onInput(n, port, v, g) { const s = S(); if (!s) return g.send(n, 'no', 1); const t = s.tier(g); g.send(n, 'tier', t); const ok = (n.p.item && s.owns(g, n.p.item)) || (+n.p.tier > 0 && t >= +n.p.tier); g.send(n, ok ? 'yes' : 'no', 1); } });
  void items;
})();
