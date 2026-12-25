/* Vextra game editor – the “More bundles” library: a window with Popular, Recent and My Bundles tabs.
   Popular = the ready-made bundles that ship with Vextra (js/game/editor/presets.js, written in VXScript).
   My Bundles = bundles you saved from a graph or imported from a manifest.json (stored in the app settings).
   manifest.json format (all text is plain data – nothing in it is ever run as code except the blocks it describes):
     { "name": "Double jump", "icon": "🦘", "description": "Markdown text…", "version": "1.0.0", "author": "You",
       "tags": ["player"], "dim": "2d" | "3d" | "both",
       "vxscript": "when block bundle name=\"…\":\n    inside:\n …"   // either VXScript text …
       "graph": { "nodes": [], "wires": [] } }                         // … or a block graph (this is what “Save to My Bundles” writes) */
(function () {
  const { h } = VX;
  const MAX_RECENT = 12;
  const S = () => (VX.app && VX.app.settings) || {};
  const save = () => VX.app && VX.app.saveSettings && VX.app.saveSettings();
  const clean = (s, n) => String(s == null ? '' : s).slice(0, n);
  const cleanTags = (t) => (Array.isArray(t) ? t : String(t || '').split(',')).map((x) => clean(x, 24).trim()).filter(Boolean).slice(0, 8);
  const noImg = (md) => String(md || '').replace(/!\[/g, '[');           // pictures from the web are not loaded by a description

  /** a manifest, made safe: only known fields, limited length, graph checked */
  function normalize(m) {
    if (!m || typeof m !== 'object') throw new Error('The file is not a bundle manifest.');
    const o = { id: clean(m.id, 40) || VX.uid('mb'), name: clean(m.name, 60).trim(), icon: clean(m.icon, 4) || '📦', description: clean(m.description, 8000), version: clean(m.version, 20) || '1.0.0', author: clean(m.author, 60), tags: cleanTags(m.tags), dim: ['2d', '3d', 'both'].includes(m.dim) ? m.dim : 'both' };
    if (!o.name) throw new Error('The manifest needs a “name”.');
    if (typeof m.vxscript === 'string' && m.vxscript.trim()) { if (m.vxscript.length > 200000) throw new Error('The VXScript is too long.'); o.vxscript = m.vxscript; }
    else if (m.graph && Array.isArray(m.graph.nodes) && Array.isArray(m.graph.wires)) o.graph = JSON.parse(JSON.stringify({ nodes: m.graph.nodes, wires: m.graph.wires }));
    else throw new Error('The manifest needs either “vxscript” or a “graph”.');
    return o;
  }
  /** → { nodes, wires } for a my-bundle manifest */
  function graphOf(m) {
    if (m.graph) return JSON.parse(JSON.stringify(m.graph));
    const r = VX.vxs.compile(m.vxscript); if (r.errors.length) throw new Error('“' + m.name + '” has a VXScript error on line ' + r.errors[0].line + ': ' + r.errors[0].message);
    return { nodes: r.behaviors.flatMap((b) => b.graph.nodes), wires: r.behaviors.flatMap((b) => b.graph.wires) };
  }
  const mine = () => (S().myBundles || []).filter((x) => x && x.name);
  const recent = () => (S().bundleRecent || []).filter((x) => x && x.id);
  function touch(id) { const s = S(); s.bundleRecent = [{ id, at: Date.now() }, ...recent().filter((x) => x.id !== id)].slice(0, MAX_RECENT); save(); }

  /** list entries for a tab: { key, name, icon, description, version, author, tags, dim, mine, build() } */
  function popular(dim) {
    const PR = VX.behaviorPresets; if (!PR) return [];
    return PR.items(dim).map((p) => ({ key: 'preset:' + p.id, name: p.name, icon: p.group ? '📦' : '🧩', description: p.desc + (p.group ? '\n\nThis is a set: several bundles that belong together are added at once.' : ''), version: '', author: 'Vextra', tags: [p.group ? 'set' : 'single'], dim: p.dim, build: () => PR.graph(p.id) }));
  }
  const mineEntries = () => mine().map((m) => ({ key: 'my:' + m.id, name: m.name, icon: m.icon, description: m.description, version: m.version, author: m.author, tags: m.tags, dim: m.dim, mine: m, build: () => graphOf(m) }));
  function find(key) { return popular('both').concat(mineEntries()).find((e) => e.key === key); }

  /** form to create / edit the manifest of a my-bundle; resolves with the manifest or null */
  function editManifest(m) {
    return new Promise((resolve) => {
      let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
      const f = { name: h('input', { value: m.name || '', maxlength: 60, placeholder: 'Double jump' }), icon: h('input', { value: m.icon || '📦', maxlength: 4, style: 'width:64px;text-align:center;font-size:18px' }), version: h('input', { value: m.version || '1.0.0', maxlength: 20, style: 'width:90px' }), author: h('input', { value: m.author || '', maxlength: 60 }), tags: h('input', { value: (m.tags || []).join(', '), placeholder: 'player, movement' }), dim: h('select', {}, ['both', '2d', '3d'].map((d) => h('option', { value: d, selected: (m.dim || 'both') === d }, d === 'both' ? '2D and 3D' : d.toUpperCase()))), description: h('textarea', { rows: 8, maxlength: 8000, placeholder: 'What does this bundle do? **Markdown** works: lists, `code`, [links](https://…).' }, m.description || '') };
      const row = (l, el) => h('label', { class: 'row', style: 'display:flex;gap:10px;align-items:center;margin:6px 0' }, h('span', { style: 'min-width:90px' }, l), el);
      const body = h('div', {}, row('Name', f.name), h('div', { style: 'display:flex;gap:14px;flex-wrap:wrap' }, row('Icon', f.icon), row('Version', f.version)), row('Author', f.author), row('Tags', f.tags), row('Works in', f.dim), h('label', { style: 'display:block;margin-top:8px' }, h('div', {}, 'Description (Markdown)'), f.description));
      const mm = VX.ui.modal({ title: 'Bundle details (manifest)', body, size: 'small', onClose: () => fin(null), actions: [h('button', { class: 'btn', onclick: () => mm.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { if (!f.name.value.trim()) { VX.ui.toast('Give the bundle a name', 'warn'); return; } fin(Object.assign({}, m, { name: f.name.value.trim(), icon: f.icon.value.trim() || '📦', version: f.version.value.trim() || '1.0.0', author: f.author.value.trim(), tags: cleanTags(f.tags.value), dim: f.dim.value, description: f.description.value })); mm.close(); } }, 'Save')] });
      setTimeout(() => f.name.focus(), 30);
    });
  }
  /** saves a bundle node (with its inside) as a my-bundle after asking for the details */
  async function saveNode(node, ed) {
    const clone = JSON.parse(JSON.stringify({ nodes: [node], wires: [] }));
    const m = await editManifest({ name: (node.params && node.params.name) || 'My bundle', icon: '📦', dim: (ed && ed.ctx && ed.ctx.dim && ed.ctx.dim()) || 'both' }); if (!m) return;
    let o; try { o = normalize(Object.assign({}, m, { graph: clone })); } catch (e) { return VX.ui.toast(e.message, 'error'); }
    S().myBundles = [...mine(), o]; save(); VX.ui.toast('Saved “' + o.name + '” to My Bundles', 'ok');
  }
  const download = (name, text) => { try { if (window.native && native.saveAs) native.saveAs(name, text); else VX.download(name, text, 'application/json'); } catch (e) { VX.ui.toast('Could not save the file', 'error'); } };
  function exportManifest(m) { const { id, ...rest } = m; void id; download(String(m.name).replace(/[^\w.-]+/g, '_') + '.manifest.json', JSON.stringify(Object.assign({ $schema: 'vextra-bundle-manifest' }, rest), null, 2)); }
  function importManifest() {
    return new Promise((resolve) => {
      const inp = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' }); document.body.append(inp);
      inp.onchange = async () => { const f = inp.files[0]; inp.remove(); if (!f) return resolve(null); try { if (f.size > 2e6) throw new Error('That file is too big for a bundle manifest.'); const m = normalize(JSON.parse(await f.text())); m.id = VX.uid('mb'); graphOf(m); S().myBundles = [...mine(), m]; save(); VX.ui.toast('Imported “' + m.name + '”', 'ok'); resolve(m); } catch (e) { VX.ui.toast(e instanceof SyntaxError ? 'That file is not valid JSON.' : e.message, 'error'); resolve(null); } };
      inp.click();
    });
  }

  /** the window. `ed` is the GraphEditor the chosen bundle is added to */
  function open(ed) {
    const dim = (ed && ed.ctx && ed.ctx.dim && ed.ctx.dim()) || 'both'; let tab = 'popular', q = '', cur = null;
    const list = h('div', { class: 'bl-list', role: 'listbox', 'aria-label': 'Bundles' }), detail = h('div', { class: 'bl-detail' }), tabs = h('div', { class: 'bl-tabs', role: 'tablist' });
    const search = h('input', { class: 'search-input', placeholder: 'Search bundles…', 'aria-label': 'Search bundles' }); search.addEventListener('input', () => { q = search.value.toLowerCase(); drawList(); });
    const entries = () => {
      const e = tab === 'popular' ? popular(dim) : tab === 'mine' ? mineEntries() : recent().map((r) => find(r.id)).filter(Boolean);
      return e.filter((x) => !q || (x.name + ' ' + x.description + ' ' + x.tags.join(' ')).toLowerCase().includes(q));
    };
    const drawTabs = () => { tabs.textContent = ''; for (const [id, label] of [['popular', 'Popular'], ['recent', 'Recent'], ['mine', 'My Bundles']]) tabs.append(h('button', { class: 'bl-tab' + (tab === id ? ' on' : ''), role: 'tab', 'aria-selected': String(tab === id), onclick: () => { tab = id; cur = null; drawTabs(); drawList(); } }, label)); };
    function drawList() {
      list.textContent = ''; const es = entries();
      if (tab === 'mine') list.append(h('div', { class: 'bl-tools' }, h('button', { class: 'btn sm', title: 'Add a bundle from a manifest.json file', onclick: async () => { if (await importManifest()) drawList(); } }, 'Import manifest.json…')));
      if (!es.length) list.append(h('div', { class: 'bl-empty' }, tab === 'recent' ? 'Bundles you add show up here.' : tab === 'mine' ? 'No saved bundles yet. Right-click a bundle in a graph and choose “Save to My Bundles…”, or import a manifest.json.' : 'Nothing matches your search.'));
      if (!cur || !es.some((x) => x.key === cur.key)) cur = es[0] || null;
      for (const e of es) list.append(h('button', { class: 'bl-item' + (cur && cur.key === e.key ? ' on' : ''), role: 'option', 'aria-selected': String(!!cur && cur.key === e.key), onclick: () => { cur = e; drawList(); } }, h('span', { class: 'bl-ic' }, e.icon), h('span', { class: 'bl-nm' }, e.name), e.dim !== 'both' ? h('small', {}, e.dim.toUpperCase()) : null));
      drawDetail();
    }
    function add(e) { try { ed.addGraph(e.build(), e.name); touch(e.key); m.close(); } catch (err) { VX.ui.toast(err.message, 'error'); } }
    function drawDetail() {
      detail.textContent = ''; if (!cur) return; const e = cur;
      detail.append(h('div', { class: 'bl-head' }, h('span', { class: 'bl-big' }, e.icon), h('div', {}, h('h3', {}, e.name), h('div', { class: 'bl-meta' }, [e.version && 'v' + e.version, e.author && 'by ' + e.author, e.dim === 'both' ? '2D and 3D' : e.dim.toUpperCase()].filter(Boolean).join('  ·  ')))));
      if (e.tags.length) detail.append(h('div', { class: 'bl-tags' }, e.tags.map((t) => h('span', { class: 'bl-tag' }, t))));
      detail.append(h('div', { class: 'md bl-desc', html: VX.markdown.render(noImg(e.description) || '*No description.*') }));
      const bar = h('div', { class: 'bl-actions' }, h('button', { class: 'btn primary', disabled: !!(ed && ed.readOnly), onclick: () => add(e) }, 'Add to graph'));
      if (e.mine) bar.append(h('button', { class: 'btn', onclick: async () => { const n = await editManifest(e.mine); if (n) { Object.assign(e.mine, normalize(Object.assign({}, e.mine, n))); save(); drawList(); } } }, 'Edit details…'), h('button', { class: 'btn', onclick: () => exportManifest(e.mine) }, 'Export manifest.json'), h('button', { class: 'btn danger', onclick: async () => { if (await VX.ui.confirm('Delete “' + e.name + '” from My Bundles?', 'Delete', { danger: true })) { S().myBundles = mine().filter((x) => x.id !== e.mine.id); save(); cur = null; drawList(); } } }, 'Delete'));
      detail.append(bar);
    }
    const body = h('div', { class: 'bl' }, h('div', { class: 'bl-side' }, tabs, search, list), detail);
    const m = VX.ui.modal({ title: 'More bundles', body, wide: true, className: 'bl-modal' }); drawTabs(); drawList(); setTimeout(() => search.focus(), 30);
    return m;
  }
  VX.bundleLibrary = { open, saveNode, normalize, touch, importManifest, mine, popular };
})();
