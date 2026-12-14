/* Runs in the editor page after core.js + recipes-*.js.  window.__plan(id) turns a recipe into a "plan": the empty project to open in the editor
   plus the graph the driver has to build (nodes, properties that differ from the defaults, wires, readable port names) – the recipes stay the single source of truth. */
(function () {
  const clip = (s, n) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const disp = (pr, v) => {
    if (pr.type === 'bool') return v ? 'on' : 'off';
    if (pr.type === 'code') return 'your code';
    if (pr.type === 'multiline') return '“' + clip(v, 22) + '”';
    if (pr.type === 'select') { const o = (pr.options || []).map((x) => (Array.isArray(x) ? x : [x, x])).find((x) => String(x[0]) === String(v)); return clip(o ? o[1] : v, 24).replace(/^\W+\s*/, '') || String(v); }
    if (pr.type === 'target') return clip(v, 24);
    return clip(v, 24) || '(empty)';
  };
  const conv = (g) => {
    const byId = new Map(); const nodes = g.nodes.map((n) => {
      const d = VXRT.blocks[n.type], dp = d ? VXRT.paramDefaults(d) : {}, ps = n.params || {}, changes = [], known = new Set();
      for (const pr of (d && d.params) || []) { known.add(pr.key); const v = ps[pr.key]; if (v === undefined || JSON.stringify(v) === JSON.stringify(dp[pr.key])) continue; changes.push({ key: pr.key, label: pr.label, type: pr.type, value: v, disp: disp(pr, v) }); }
      const full = d ? VXRT.ports(d, Object.assign({}, dp, ps), n) : { inputs: [], outputs: [] }, pm = { in: {}, out: {} };
      for (const x of full.inputs) pm.in[x.id] = { label: x.label || x.id, opt: !!x.opt }; for (const x of full.outputs) pm.out[x.id] = { label: x.label || x.id, opt: !!x.opt };
      const o = { id: n.id, type: n.type, title: n.label || (d ? d.label : n.type), blockLabel: d ? d.label : n.type, cat: d ? d.cat : '', catLabel: d ? ((VXRT.CATEGORIES.find((c) => c.id === d.cat) || {}).label || d.cat) : '', params: JSON.parse(JSON.stringify(ps)), label: n.label, x: n.x || 0, y: n.y || 0, aux: !!n.aux, changes, extra: Object.keys(ps).filter((k) => !known.has(k)), ports: pm };
      if (n.graph) o.graph = conv(n.graph); byId.set(n.id, o); return o;
    });
    const wires = g.wires.map((w) => { const A = byId.get(w.from), B = byId.get(w.to); const out = w.out || 'out', inn = w.in || 'in'; return { from: w.from, out, to: w.to, in: inn, outLabel: (A && A.ports.out[out] && A.ports.out[out].label) || out, inLabel: (B && B.ports.in[inn] && B.ports.in[inn].label) || inn, outOpt: !!(A && A.ports.out[out] && A.ports.out[out].opt), inOpt: !!(B && B.ports.in[inn] && B.ports.in[inn].opt) }; });
    return { nodes, wires };
  };
  window.__plan = (id) => {
    const m = window.__mk(id), p = m.project, sc = p.scenes[0];
    const bid = Object.keys(p.behaviors).find((k) => p.behaviors[k].name === 'Demo') || Object.keys(p.behaviors)[0], beh = p.behaviors[bid];
    const box = sc.objects.find((o) => o.name === 'Box'); const holder = box && (box.behaviors || []).includes(bid) ? { kind: 'obj', name: 'Box' } : { kind: 'scene', name: sc.name };
    const graph = conv(JSON.parse(JSON.stringify(beh.graph))); beh.graph = { nodes: [], wires: [] };
    const d = VXRT.blocks[id] || {};
    return { id, title: d.label || id, catLabel: d.cat ? (VXRT.CATEGORIES.find((c) => c.id === d.cat) || {}).label || d.cat : '', cap: m.cap, ms: m.ms, script: m.script || [], dim: sc.dim, bid, behName: beh.name, holder, graph, project: p };
  };
})();
