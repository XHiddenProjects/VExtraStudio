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
  /* ---- the bundle picture: green block + blue blocks. Packaged (published) bundles show it with a green “up” arrow; bundles that are not packaged show the same picture without the arrow.
     A published bundle can have its own uploaded picture instead. ---- */
  const svgIcon = (arrow) => {
    const blocks = [[44, 8], [70, 8], [44, 34], [70, 34], [44, 60], [70, 60]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="22" height="22" rx="5" fill="${i % 3 === 0 ? '#9bb6d4' : '#6f90b8'}" stroke="#1e2b3d" stroke-width="2"/>`).join('');
    const arr = arrow ? '<g transform="translate(56 58)"><rect x="0" y="0" width="38" height="38" rx="8" fill="#16a34a" stroke="#0b3d1c" stroke-width="2.5"/><path d="M19 8 L31 21 H23 V31 H15 V21 H7 Z" fill="#eafff0"/></g>' : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="6" y="8" width="26" height="76" rx="6" fill="#3ddc4f" stroke="#12521c" stroke-width="2.5"/>${blocks}${arr}</svg>`;
  };
  const iconUrl = (arrow) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgIcon(arrow));
  const SAFE_IMG = /^(data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]{20,300000}|https?:\/\/[^\s"'<>]{4,300})$/;
  /** an <img> for a bundle: its own uploaded picture, else the default picture (with the arrow when packaged) */
  const iconEl = (published, custom, cls) => { const im = new Image(); im.alt = ''; im.className = cls || 'bl-img'; im.draggable = false; im.src = custom && SAFE_IMG.test(custom) ? custom : iconUrl(!!published); return im; };

  const S = () => (VX.app && VX.app.settings) || {};
  const save = () => VX.app && VX.app.saveSettings && VX.app.saveSettings();
  const clean = (s, n) => String(s == null ? '' : s).slice(0, n);
  const cleanTags = (t) => (Array.isArray(t) ? t : String(t || '').split(',')).map((x) => clean(x, 24).trim()).filter(Boolean).slice(0, 8);
  const noImg = (md) => String(md || '').replace(/!\[/g, '[');           // pictures from the web are not loaded by a description

  /** a manifest, made safe: only known fields, limited length, graph checked */
  function normalize(m) {
    if (!m || typeof m !== 'object') throw new Error('The file is not a bundle manifest.');
    const o = { id: clean(m.id, 40) || VX.uid('mb'), name: clean(m.name, 60).trim(), icon: SAFE_IMG.test(String(m.icon || '')) ? String(m.icon) : clean(m.icon, 4) || '', published: m.published && typeof m.published === 'object' ? { user: clean(m.published.user, 40), slug: clean(m.published.slug, 49), version: clean(m.published.version, 20) } : undefined, description: clean(m.description, 8000), version: clean(m.version, 20) || '1.0.0', author: clean(m.author, 60), tags: cleanTags(m.tags), dim: ['2d', '3d', 'both'].includes(m.dim) ? m.dim : 'both' };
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

  /** emoji icons from older manifests still work; otherwise the picture */
  const entryIcon = (e, cls) => (e.emoji ? h('span', { class: 'bl-emoji' }, e.emoji) : iconEl(e.packaged, e.iconUrl, cls));
  /** list entries for a tab: { key, name, icon, description, version, author, tags, dim, mine, build() } */
  function popular(dim) {
    const PR = VX.behaviorPresets; if (!PR) return [];
    return PR.items(dim).map((p) => ({ key: 'preset:' + p.id, name: p.name, packaged: true, icon: '', description: p.desc + (p.group ? '\n\nThis is a set: several bundles that belong together are added at once.' : ''), version: '', author: 'Vextra', tags: [p.group ? 'set' : 'single'], dim: p.dim, build: () => PR.graph(p.id) }));
  }
  const mineEntries = () => mine().map((m) => ({ key: 'my:' + m.id, name: m.name, packaged: !!m.published, iconUrl: m.icon && SAFE_IMG.test(m.icon) ? m.icon : '', emoji: m.icon && !SAFE_IMG.test(m.icon) && m.icon !== '📦' ? m.icon : '', description: m.description, version: m.version, author: m.author, tags: m.tags, dim: m.dim, mine: m, build: () => graphOf(m) }));
  function find(key) { return popular('both').concat(mineEntries()).find((e) => e.key === key); }

  /** a picture chooser: upload PNG/JPEG/WebP/GIF, shrunk to 128 × 128 PNG; "Default" goes back to the bundle picture. get() → data URL or '' */
  function iconPicker(initial, packaged) {
    let val = SAFE_IMG.test(String(initial || '')) && /^data:/.test(initial) ? initial : ''; const box = h('div', { class: 'bl-iconpick' }), prev = h('span', { class: 'bl-iconprev' });
    const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', style: 'display:none', 'aria-label': 'Bundle icon file' });
    const draw = () => { prev.textContent = ''; prev.append(iconEl(packaged, val, 'bl-img big')); reset.disabled = !val; };
    input.onchange = async () => {
      const f = input.files && input.files[0]; input.value = ''; if (!f) return;
      if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) return VX.ui.toast('Use a PNG, JPEG, WebP or GIF picture', 'warn'); if (f.size > 4e6) return VX.ui.toast('That picture is too big (4 MB max)', 'warn');
      try { const bmp = await createImageBitmap(f), c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), k = Math.min(bmp.width, bmp.height); x.drawImage(bmp, (bmp.width - k) / 2, (bmp.height - k) / 2, k, k, 0, 0, 128, 128); val = c.toDataURL('image/png'); draw(); } catch { VX.ui.toast('Could not read that picture', 'error'); }
    };
    const reset = h('button', { class: 'btn sm', type: 'button', onclick: () => { val = ''; draw(); } }, 'Use default');
    box.append(prev, h('div', { class: 'bl-iconbtns' }, h('button', { class: 'btn sm', type: 'button', onclick: () => input.click() }, 'Upload picture…'), reset, h('small', {}, packaged ? 'Default: the bundle picture with the “packaged” arrow' : 'Default: the bundle picture')), input); draw();
    return { el: box, get: () => val };
  }

  /** form to create / edit the manifest of a my-bundle; resolves with the manifest or null. opts.publish = the same form, for publishing */
  function editManifest(m, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
      const pick = iconPicker(m.icon, !!opts.publish || !!m.published);
      const f = { name: h('input', { value: m.name || '', maxlength: 60, placeholder: 'Double jump' }), version: h('input', { value: m.version || '1.0.0', maxlength: 20, style: 'width:100px', 'aria-describedby': 'bl-ver-hint' }), author: h('input', { value: m.author || '', maxlength: 60 }), tags: h('input', { value: (m.tags || []).join(', '), placeholder: 'player, movement' }), dim: h('select', {}, ['both', '2d', '3d'].map((d) => h('option', { value: d, selected: (m.dim || 'both') === d }, d === 'both' ? '2D and 3D' : d.toUpperCase()))), description: h('textarea', { rows: 7, maxlength: 8000, placeholder: 'What does this bundle do? **Markdown** works: lists, `code`, [links](https://…).' }, m.description || '') };
      const prevBox = h('div', { class: 'md bl-desc bl-prev', hidden: true });
      const prevBtn = h('button', { class: 'btn sm', type: 'button', onclick: () => { prevBox.hidden = !prevBox.hidden; f.description.hidden = !prevBox.hidden; prevBtn.textContent = prevBox.hidden ? 'Preview' : 'Edit'; if (!prevBox.hidden) prevBox.replaceChildren(VX.markdown.node(noImg(f.description.value) || '*Nothing to preview yet.*')); } }, 'Preview');
      const row = (l, el) => h('label', { class: 'row', style: 'display:flex;gap:10px;align-items:center;margin:6px 0' }, h('span', { style: 'min-width:90px' }, l), el);
      const body = h('div', {}, opts.intro ? h('p', { class: 'sub' }, opts.intro) : null, row('Bundle name', f.name), h('div', { style: 'margin:8px 0' }, h('div', { style: 'margin-bottom:4px' }, 'Bundle icon'), pick.el), row('Version', f.version), h('small', { id: 'bl-ver-hint', class: 'sub' }, 'Numbers like 1.0.0. Raise it when you publish a change.'), row('Author', f.author), row('Tags', f.tags), row('Works in', f.dim), h('div', { style: 'margin-top:8px' }, h('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:4px' }, h('span', {}, 'Bundle description (Markdown)'), prevBtn), f.description, prevBox));
      const mm = VX.ui.modal({ title: opts.title || 'Bundle details (manifest)', body, size: 'small', onClose: () => fin(null), actions: [h('button', { class: 'btn', onclick: () => mm.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { if (!f.name.value.trim()) { VX.ui.toast('Give the bundle a name', 'warn'); return; } if (!/^\d{1,4}(\.\d{1,4}){0,2}(-[0-9A-Za-z.-]{1,16})?$/.test(f.version.value.trim())) { VX.ui.toast('Version should look like 1.0.0', 'warn'); return; } fin(Object.assign({}, m, { name: f.name.value.trim(), icon: pick.get(), version: f.version.value.trim() || '1.0.0', author: f.author.value.trim(), tags: cleanTags(f.tags.value), dim: f.dim.value, description: f.description.value })); mm.close(); } }, opts.submit || 'Save')] });
      setTimeout(() => f.name.focus(), 30);
    });
  }
  /** saves a bundle node (with its inside) as a my-bundle after asking for the details */
  async function saveNode(node, ed) {
    const clone = JSON.parse(JSON.stringify({ nodes: [node], wires: [] }));
    const m = await editManifest({ name: (node.params && node.params.name) || 'My bundle', icon: (node.pub && node.pub.icon) || '', published: node.pub, version: node.pub && node.pub.version, dim: (ed && ed.ctx && ed.ctx.dim && ed.ctx.dim()) || 'both' }); if (!m) return;
    let o; try { o = normalize(Object.assign({}, m, { graph: clone })); } catch (e) { return VX.ui.toast(e.message, 'error'); }
    S().myBundles = [...mine(), o]; save(); VX.ui.toast('Saved “' + o.name + '” to My Bundles', 'ok');
  }
  const slugOf = (name) => String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'bundle';
  /** the Publish window: name, description (Markdown), icon upload and version; sends the bundle to your Vextra server so others can use it */
  async function publish(graphOrNode, ed, hooks) {
    const C = VX.cloud; if (!C) return VX.ui.toast('Publishing needs the Cloud panel', 'warn');
    if (!C.user) { VX.ui.toast('Sign in (Cloud tab) to publish bundles', 'warn'); try { VX.cloudUI && VX.cloudUI.authDialog('login'); } catch { /* ignore */ } return; }
    const node = graphOrNode, prev = node.pub || {};
    const m = await editManifest({ name: prev.name || (node.params && node.params.name) || 'My bundle', icon: prev.icon || '', published: prev.slug ? prev : undefined, version: prev.version ? bump(prev.version) : '1.0.0', author: C.user.displayName || C.user.username, description: prev.description || '', tags: prev.tags || [], dim: prev.dim || (ed && ed.ctx && ed.ctx.dim && ed.ctx.dim()) || 'both' }, { publish: true, title: 'Publish bundle', submit: 'Publish', intro: 'Your bundle is uploaded to your Vextra server. Anyone who can reach that server can find it under More bundles. Publish again with a higher version to update it.' });
    if (!m) return;
    const slug = prev.slug || slugOf(m.name), body = JSON.parse(JSON.stringify(node)); delete body.pub;
    const note = VX.ui.toast('Publishing…');
    try {
      const r = await C.publishBundle(slug, { name: m.name, description: m.description, version: m.version, tags: m.tags, dim: m.dim, icon: m.icon || null, graph: { nodes: [body], wires: [] } }); note.remove();
      const pub = { user: C.user.username, slug, version: m.version, name: m.name, icon: m.icon || '', description: m.description, tags: m.tags, dim: m.dim }; node.pub = pub;
      if (hooks && hooks.done) hooks.done(pub);
      const o = normalize(Object.assign({}, m, { published: pub, graph: { nodes: [body], wires: [] }, id: undefined })); const rest = mine().filter((x) => !(x.published && x.published.slug === slug && x.published.user === pub.user)); S().myBundles = [...rest, o]; save();
      VX.ui.toast('Published “' + m.name + '” v' + m.version, 'ok'); return r;
    } catch (e) { note.remove(); VX.ui.toast((e && e.message) || 'Could not publish', 'error'); }
  }
  const bump = (v) => { const p = String(v).split('-')[0].split('.').map((x) => parseInt(x, 10) || 0); while (p.length < 3) p.push(0); p[2]++; return p.join('.'); };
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
    const dim = (ed && ed.ctx && ed.ctx.dim && ed.ctx.dim()) || 'both'; let tab = 'popular', q = '', cur = null, web = [];
    const webEntries = () => web.filter((b) => dim === 'both' || b.dim === 'both' || b.dim === dim).map((b) => ({ key: 'web:' + b.user + '/' + b.slug, web: true, name: b.name, packaged: true, iconUrl: b.icon ? VX.cloud.bundleIconUrl(b) : '', description: b.description, version: b.version, author: b.displayName || b.user, tags: b.tags || [], dim: b.dim || 'both', build: async () => { const r = await VX.cloud.bundle(b.user, b.slug); if (r.graph) return r.graph; const c = VX.vxs.compile(r.vxscript || ''); if (c.errors.length) throw new Error('This bundle has an error on line ' + c.errors[0].line); return { nodes: c.behaviors.flatMap((x) => x.graph.nodes), wires: c.behaviors.flatMap((x) => x.graph.wires) }; } }));
    const list = h('div', { class: 'bl-list', role: 'listbox', 'aria-label': 'Bundles' }), detail = h('div', { class: 'bl-detail' }), tabs = h('div', { class: 'bl-tabs', role: 'tablist' });
    const search = h('input', { class: 'search-input', placeholder: 'Search bundles…', 'aria-label': 'Search bundles' }); search.addEventListener('input', () => { q = search.value.toLowerCase(); drawList(); });
    const entries = () => {
      const e = tab === 'popular' ? popular(dim).concat(webEntries()) : tab === 'mine' ? mineEntries() : recent().map((r) => find(r.id)).filter(Boolean);
      return e.filter((x) => !q || (x.name + ' ' + x.description + ' ' + x.tags.join(' ')).toLowerCase().includes(q));
    };
    const drawTabs = () => { tabs.textContent = ''; for (const [id, label] of [['popular', 'Popular'], ['recent', 'Recent'], ['mine', 'My Bundles']]) tabs.append(h('button', { class: 'bl-tab' + (tab === id ? ' on' : ''), role: 'tab', 'aria-selected': String(tab === id), onclick: () => { tab = id; cur = null; drawTabs(); drawList(); } }, label)); };
    function drawList() {
      list.textContent = ''; const es = entries();
      if (tab === 'mine') list.append(h('div', { class: 'bl-tools' }, h('button', { class: 'btn sm', title: 'Add a bundle from a manifest.json file', onclick: async () => { if (await importManifest()) drawList(); } }, 'Import manifest.json…')));
      if (!es.length) list.append(h('div', { class: 'bl-empty' }, tab === 'recent' ? 'Bundles you add show up here.' : tab === 'mine' ? 'No saved bundles yet. Right-click a bundle in a graph and choose “Save to My Bundles…”, or import a manifest.json.' : 'Nothing matches your search.'));
      if (!cur || !es.some((x) => x.key === cur.key)) cur = es[0] || null;
      let sepDone = false;
      for (const e of es) { if (e.web && !sepDone) { sepDone = true; list.append(h('div', { class: 'bl-sep' }, 'Published by people on your server')); } list.append(h('button', { class: 'bl-item' + (cur && cur.key === e.key ? ' on' : ''), role: 'option', 'aria-selected': String(!!cur && cur.key === e.key), onclick: () => { cur = e; drawList(); } }, h('span', { class: 'bl-ic' }, entryIcon(e, 'bl-img')), h('span', { class: 'bl-nm' }, e.name), e.dim !== 'both' ? h('small', {}, e.dim.toUpperCase()) : null)); }
      drawDetail();
    }
    async function add(e) { try { const g = await e.build(); ed.addGraph(g, e.name); touch(e.key); m.close(); } catch (err) { VX.ui.toast(err.message || 'Could not add the bundle', 'error'); } }
    function drawDetail() {
      detail.textContent = ''; if (!cur) return; const e = cur;
      detail.append(h('div', { class: 'bl-head' }, h('span', { class: 'bl-big' }, entryIcon(e, 'bl-img big')), h('div', {}, h('h3', {}, e.name), h('div', { class: 'bl-meta' }, [e.version && 'v' + e.version, e.author && 'by ' + e.author, e.dim === 'both' ? '2D and 3D' : e.dim.toUpperCase()].filter(Boolean).join('  ·  ')))));
      if (e.mine && e.mine.published && e.mine.published.slug) detail.append(h('div', { class: 'bl-pubnote' }, '📦 Published as ' + e.mine.published.user + '/' + e.mine.published.slug + ' · v' + e.mine.published.version));
      if (e.tags.length) detail.append(h('div', { class: 'bl-tags' }, e.tags.map((t) => h('span', { class: 'bl-tag' }, t))));
      { const dd = h('div', { class: 'md bl-desc' }); dd.append(VX.markdown.node(noImg(e.description) || '*No description.*')); detail.append(dd); }
      const bar = h('div', { class: 'bl-actions' }, h('button', { class: 'btn primary', disabled: !!(ed && ed.readOnly), onclick: () => add(e) }, 'Add to graph'));
      if (e.mine) bar.append(h('button', { class: 'btn', onclick: async () => { const n = await editManifest(e.mine); if (n) { Object.assign(e.mine, normalize(Object.assign({}, e.mine, n))); save(); drawList(); } } }, 'Edit details…'), h('button', { class: 'btn', title: 'Upload this bundle to your Vextra server', onclick: async () => { const node = e.mine.graph && e.mine.graph.nodes && e.mine.graph.nodes[0]; if (!node) return VX.ui.toast('Only bundles made of blocks can be published', 'warn'); node.pub = e.mine.published; await publish(node, ed, { done: () => drawList() }); drawList(); } }, e.mine.published ? 'Publish update…' : 'Publish…'), h('button', { class: 'btn', onclick: () => exportManifest(e.mine) }, 'Export manifest.json'), h('button', { class: 'btn danger', onclick: async () => { if (await VX.ui.confirm('Delete “' + e.name + '” from My Bundles?', 'Delete', { danger: true })) { S().myBundles = mine().filter((x) => x.id !== e.mine.id); save(); cur = null; drawList(); } } }, 'Delete'));
      detail.append(bar);
    }
    const body = h('div', { class: 'bl' }, h('div', { class: 'bl-side' }, tabs, search, list), detail);
    const m = VX.ui.modal({ title: 'More bundles', body, wide: true, className: 'bl-modal' }); drawTabs(); drawList(); setTimeout(() => search.focus(), 30);
    /* bundles other people published on the connected server (silently skipped when it is offline) */
    try { if (VX.cloud && VX.cloud.status === 'online') VX.cloud.bundles().then((l) => { web = Array.isArray(l) ? l : []; if (tab === 'popular') drawList(); }).catch(() => {}); } catch { /* offline */ }
    return m;
  }
  VX.bundleLibrary = { open, saveNode, publish, normalize, touch, importManifest, mine, popular, iconUrl, iconEl, SAFE_IMG };
})();
