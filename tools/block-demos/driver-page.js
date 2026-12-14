/* Runs INSIDE the Vextra editor page (injected by driver.js). Overlay (cursor + subtitle bar), compact layout, view fitting, small DOM helpers.
   Nothing here edits the graph on its own – all building is done with real mouse / keyboard input from driver.js; the few programmatic helpers are used for fallbacks only. */
(function () {
  const D = (window.__drv = { bounds: null });

  /* ---------- overlay: cursor, click ripple, highlight ring, subtitle bar ---------- */
  D.init = () => {
    if (document.getElementById('__drv-style')) return;
    const st = document.createElement('style'); st.id = '__drv-style';
    st.textContent = `
#__cap{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);max-width:1120px;min-width:240px;box-sizing:border-box;padding:10px 24px;background:rgba(6,9,20,.93);color:#fff;font:600 23px/1.32 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;border-radius:12px;border:2px solid #ffd23f;z-index:2147483646;pointer-events:none;display:none;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-shadow:0 1px 2px #000}
#__cap.on{display:-webkit-box}
#__cur{position:fixed;left:0;top:0;width:28px;height:28px;z-index:2147483647;pointer-events:none;will-change:transform;filter:drop-shadow(0 1px 2px rgba(0,0,0,.7))}
#__rip{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #ffd23f;z-index:2147483646;pointer-events:none;opacity:0}
#__rip.go{animation:__rip .42s ease-out}
@keyframes __rip{0%{opacity:.95;transform:scale(.3)}100%{opacity:0;transform:scale(1.5)}}
#__hl{position:fixed;z-index:2147483645;pointer-events:none;border:3px solid #ffd23f;border-radius:7px;box-shadow:0 0 0 4px rgba(255,210,63,.25);display:none}`;
    document.head.append(st);
    const mk = (id, html) => { const e = document.createElement('div'); e.id = id; if (html) e.innerHTML = html; document.body.append(e); return e; };
    mk('__cur', '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M5 3 L5 22 L10 17.5 L13.5 25 L17 23.5 L13.6 16.2 L20.5 16 Z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>');
    mk('__rip'); mk('__cap'); mk('__hl');
    D.cur(-50, -50);
  };
  D.cur = (x, y) => { const c = document.getElementById('__cur'); if (c) c.style.transform = `translate(${x - 5}px,${y - 3}px)`; const r = document.getElementById('__rip'); if (r) { r.style.left = x + 'px'; r.style.top = y + 'px'; } };
  D.click = () => { const r = document.getElementById('__rip'); if (!r) return; r.classList.remove('go'); void r.offsetWidth; r.classList.add('go'); };
  D.cap = (t) => { const c = document.getElementById('__cap'); if (!c) return; if (!t) { c.classList.remove('on'); return; } c.textContent = t; c.classList.add('on'); };
  D.hl = (x, y, w, h, ms) => { const e = document.getElementById('__hl'); if (!e) return; Object.assign(e.style, { left: x - 4 + 'px', top: y - 4 + 'px', width: w + 8 + 'px', height: h + 8 + 'px', display: 'block' }); clearTimeout(D._ht); D._ht = setTimeout(() => { e.style.display = 'none'; }, ms || 700); };

  /* ---------- helpers ---------- */
  D.ed = () => VX.tabs.active().ctl;
  D.ge = () => D.ed().graph;
  D.center = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width && !r.height) return null; return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, l: r.left, t: r.top }; };

  /* ---------- layout: compact columns, real node heights ---------- */
  D.layout = (nodes, wires) => {
    const tmp = new VX.GraphEditor({});
    const g = { nodes: nodes.map((n) => { const d = VXRT.blocks[n.type]; return { id: n.id, type: n.type, label: n.label, show: n.show, params: Object.assign({}, d ? VXRT.paramDefaults(d) : {}, n.params || {}), graph: n.type === 'bundle' ? { nodes: n.graph ? n.graph.nodes.map(() => ({})) : [], wires: [] } : undefined }; }), wires: wires.slice() };
    tmp.root = g; tmp.path = [];
    const NW = 196, GAPX = 84, GAPY = 30, pos = {};
    const xs = [...new Set(nodes.map((n) => Math.round((n.x || 0) / 10)))].sort((a, b) => a - b);
    let maxY = 0;
    xs.forEach((cx, i) => {
      let y = 0; nodes.filter((n) => Math.round((n.x || 0) / 10) === cx).sort((a, b) => (a.y || 0) - (b.y || 0)).forEach((n) => {
        const h = tmp.nodeHeight(g.nodes.find((q) => q.id === n.id));
        pos[n.id] = { x: i * (NW + GAPX), y: Math.round(y / 8) * 8, h }; y += h + GAPY; maxY = Math.max(maxY, y);
      });
    });
    tmp.dispose && tmp.dispose();
    let minX = 1e9, minY = 1e9, maxX = -1e9, mxY = -1e9; for (const id in pos) { const p = pos[id]; minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x + NW); mxY = Math.max(mxY, p.y + p.h); }
    D.bounds = { minX, minY, maxX, maxY: mxY };
    return pos;
  };
  D.setBounds = (b) => { D.bounds = b; };
  /** view that shows the whole target layout, leaving room for the tool buttons (top) and the subtitle bar (bottom) */
  D.fitView = (ge) => {
    const b = D.bounds; if (!b) return; const W = ge.canvas.clientWidth || 800, H = ge.canvas.clientHeight || 500, top = 56, bottom = 100, side = 30;
    const bw = b.maxX - b.minX, bh = b.maxY - b.minY, aw = W - 2 * side, ah = H - top - bottom;
    const z = Math.max(0.3, Math.min(1, aw / bw, ah / bh)); ge.view = { z, x: side + (aw - bw * z) / 2 - b.minX * z, y: top + Math.max(0, (ah - bh * z) / 2) - b.minY * z }; ge.applyView();
  };
  D.patchFit = (ge) => { ge.fit = function () { this._moved = false; requestAnimationFrame(() => D.fitView(this)); }; };
  D.fitNow = () => D.fitView(D.ge());
  /** screen position (viewport px) of a world point of the current graph */
  D.toScreen = (wx, wy) => { const ge = D.ge(), r = ge.canvas.getBoundingClientRect(); return { x: r.left + ge.view.x + wx * ge.view.z, y: r.top + ge.view.y + wy * ge.view.z }; };

  D.panels = () => { const r = D.ge().root_; return { pal: !r.classList.contains('pal-hidden'), side: !r.classList.contains('side-hidden') }; };
  D.nodeEl = (id) => document.querySelector(`.ge-node[data-id="${id}"]`);
  D.portPt = (id, side, port) => {
    const n = D.nodeEl(id); if (!n) return null; const p = [...n.querySelectorAll('.ge-port.' + side)].find((e) => e.dataset.port === port); const el = p || (n.classList.contains('collapsed') ? n : null); if (!el) return null;
    const dot = p && p.querySelector('i'); const r = (dot || el).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  D.findField = (label) => { const f = [...document.querySelectorAll('.ge-side .field')].find((e) => { const l = e.querySelector(':scope > label'); return l && l.textContent.trim() === label; }); if (!f) return null; const ctl = f.querySelector('input,select,textarea,button.switch'); const r = (ctl || f).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, tag: ctl ? ctl.tagName.toLowerCase() : '', type: ctl ? ctl.type || '' : '', isSwitch: !!(ctl && ctl.classList && ctl.classList.contains('switch')), on: !!(ctl && ctl.classList && ctl.classList.contains('on')), nSel: f.querySelectorAll('select').length, nInp: f.querySelectorAll('input').length }; };

  /** set a field control directly (used only for select / colour, which have no typing gesture) and fire the same events a user would */
  D.setField = (label, value, which) => {
    const f = [...document.querySelectorAll('.ge-side .field')].find((e) => { const l = e.querySelector(':scope > label'); return l && l.textContent.trim() === label; }); if (!f) return false;
    const ctl = which === 'text' ? f.querySelector('input[type=text],input:not([type]),textarea') : f.querySelector(which === 'select' ? 'select' : 'input,select,textarea'); if (!ctl) return false;
    if (ctl.tagName === 'SELECT') { if (![...ctl.options].some((o) => o.value === String(value))) return false; ctl.value = String(value); ctl.dispatchEvent(new Event('change', { bubbles: true })); return true; }
    ctl.value = String(value); ctl.dispatchEvent(new Event('input', { bubbles: true })); ctl.dispatchEvent(new Event('change', { bubbles: true })); return true;
  };
  D.fieldText = (label) => { const f = [...document.querySelectorAll('.ge-side .field')].find((e) => { const l = e.querySelector(':scope > label'); return l && l.textContent.trim() === label; }); if (!f) return null; const s = f.querySelector('select'); if (s && (s.value !== '__custom' || !f.querySelector('input[type=text],input:not([type])'))) return s.value; const i = f.querySelector('input,textarea'); return i ? i.value : null; };

  /** the optional-port checkboxes of the selected block */
  D.optPort = (label) => { const l = [...document.querySelectorAll('.ge-side .ge-optport')].find((e) => e.textContent.trim() === label); if (!l) return null; const cb = l.querySelector('input'); const r = cb.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, checked: cb.checked, disabled: cb.disabled }; };

  /** current graph (top level or inside a bundle) in plain form, with the stable ids of the ones the driver created */
  D.dump = () => { const ge = D.ge(); return JSON.parse(JSON.stringify(ge.graph)); };
  D.rootGraph = () => JSON.parse(JSON.stringify(D.ge().root));
})();
