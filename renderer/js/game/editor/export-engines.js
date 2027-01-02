/* Vextra game editor – export to other engines and desktop bundles (VX.engineExport).
   Godot 4 (real .tscn scenes + .gd scripts), Unity (scene YAML + C# scripts), Unreal Engine (level JSON + a Python importer you run inside the editor),
   and Windows / Linux / macOS "play" bundles (the game page plus a launcher – NOT a compiled native program).
   What is carried over: scenes, objects (position, size, rotation, colour, text, sprites, sounds, models' placement, lights, cameras) and a full copy of the project (data/vextra-game.json).
   What is NOT: block logic. Behaviours become commented script stubs listing their blocks; there is no automatic translation of blocks to GDScript / C# / Blueprints. */
(function () {
  /* ---------- tiny ZIP writer (stored, no compression) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u) => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const enc = new TextEncoder();
  function zip(files) { // files: [{ path, data: string|Uint8Array, mode? }]. Explicit directory entries are written first (Godot's "Install Project" and some other extractors do not create missing parent folders).
    const parts = [], central = []; let off = 0, count = 0;
    const u16 = (v) => [v & 255, (v >> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    const clean = (p) => String(p).replace(/\\/g, '/').split('/').filter((s) => s && s !== '.' && s !== '..').join('/');
    const entries = [], dirs = new Set();
    for (const f of files) {
      const path = clean(f.path); if (!path) continue;
      const bits = path.split('/'); bits.pop(); let acc = '';
      for (const b of bits) { acc += b + '/'; if (!dirs.has(acc)) { dirs.add(acc); entries.push({ path: acc, dir: true }); } }
      entries.push({ path, data: f.data, mode: f.mode });
    }
    for (const f of entries) {
      const name = enc.encode(f.path), d = f.dir ? new Uint8Array(0) : typeof f.data === 'string' ? enc.encode(f.data) : f.data, c = crc32(d), mode = f.mode || (f.dir ? 0o755 : 0o644), ext = f.dir ? ((0o040000 | mode) << 16 | 0x10) >>> 0 : ((0o100000 | mode) << 16) >>> 0;
      const head = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(name.length), 0, 0]);
      parts.push(head, name, d);
      central.push(new Uint8Array([0x50, 0x4b, 1, 2, 0x14, 3, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(name.length), 0, 0, 0, 0, 0, 0, 0, 0, ...u32(ext), ...u32(off)]), name);
      off += head.length + name.length + d.length; count++;
    }
    let cs = 0; for (const c of central) cs += c.length;
    const end = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(count), ...u16(count), ...u32(cs), ...u32(off), 0, 0]);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }
  const dataBytes = (url) => { const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(url || ''); if (!m) return null; const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return { mime: m[1] || '', bytes: u }; };
  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'model/gltf-binary': 'glb', 'application/octet-stream': 'bin' };

  /* ---------- shared helpers ---------- */
  const safe = (s, d) => (String(s == null ? '' : s).replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || d || 'item').slice(0, 48);
  const uniq = (set, base) => { let n = safe(base), i = 2; while (set.has(n)) n = safe(base) + '_' + i++; set.add(n); return n; };
  const num = (v, d) => (Number.isFinite(+v) ? +v : d || 0), f = (v) => String(+(+v).toFixed(4));
  const rgba = (hex, a) => { let h = String(hex || '#ffffff').replace('#', ''); if (h.length === 3) h = h.replace(/./g, (c) => c + c); const n = parseInt(h.slice(0, 6), 16); if (!/^[0-9a-f]{6}/i.test(h)) return [1, 1, 1, a == null ? 1 : a]; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a == null ? 1 : a]; };
  const titleOf = (p) => (p.settings && p.settings.title) || 'My game';
  const stripAssets = (p) => p;
  function extractAssets(project, base) { // → { files:[{path,data}], sprite:{id→relpath}, sound:{id→relpath}, model:{id→relpath} }
    const files = [], out = { files, sprite: {}, sound: {}, model: {} }, used = new Set(), A = project.assets || {};
    const put = (kind, id, a, url, dflt) => { const d = dataBytes(url); if (!d) return; const ext = EXT[d.mime] || dflt, rel = kind + 's/' + uniq(used, (a.name || id) + '_' + kind) + '.' + ext; files.push({ path: base + rel, data: d.bytes }); out[kind][id] = rel; };
    for (const [id, a] of Object.entries(A.sprites || {})) put('sprite', id, a, (a.frames || [])[0], 'png');
    for (const [id, a] of Object.entries(A.sounds || {})) put('sound', id, a, a.data, 'wav');
    for (const [id, a] of Object.entries(A.models || {})) put('model', id, a, a.data || a.glb || a.url, 'glb');
    return out;
  }
  const stubText = (project, lang) => { const lines = []; for (const [id, b] of Object.entries(project.behaviors || {})) { const nodes = (b.graph && b.graph.nodes) || []; lines.push([safe(b.name || id), nodes.map((n) => n.type).filter((v, i, a) => a.indexOf(v) === i)]); } return lines; };
  const BEHAV_NOTE = 'Block logic is not translated automatically. The blocks each behaviour uses are listed here so you can re-create them; the full graph is in data/vextra-game.json.';
  const objBehaviors = (o, sc, project) => { const ids = [].concat(o.behaviors || [], o.behavior ? [o.behavior] : []); return ids.map((id) => (project.behaviors && project.behaviors[id] && project.behaviors[id].name) || id); };
  const behIds = (o) => [].concat(o.behaviors || [], o.behavior ? [o.behavior] : []).filter((id) => id != null && id !== '');

  /** physics of an object: its own setting, overridden by the first Physics block (also inside nested bundles) that applies on start */
  const physOf = (o, project) => {
    const p = Object.assign({ body: 'none', shape: 'box', gravityScale: 1, kgravity: false, sensor: false }, o.physics || {});
    const walk = (g) => { for (const n of (g && g.nodes) || []) { const q = n.params || {}; if (n.type === 'physics' && (!q.target || q.target === 'self') && q.applyOnStart !== false) Object.assign(p, { body: q.body || 'dynamic', kgravity: !!q.kgravity, gravityScale: num(q.gravityScale, 1), sensor: !!q.sensor, shape: q.shape || p.shape }); if (n.graph) walk(n.graph); } };
    for (const bid of behIds(o)) { const b = project.behaviors && project.behaviors[bid]; if (b) walk(b.graph); }
    return p;
  };
  const SOLID3 = (o) => !['light', 'camera', 'text', 'empty', 'light2d'].includes(o.type);
  /** animations that are data rather than code: keyframe clips, sprite animations, and the clip names stored inside .glb models */
  function animationsJson(project) {
    const A = project.assets || {}, out = { keyframeClips: {}, spriteAnimations: {}, modelClips: {} };
    for (const [id, c] of Object.entries(A.animations || {})) out.keyframeClips[id] = c;
    for (const [id, s] of Object.entries(A.sprites || {})) if (s && s.anims && Object.keys(s.anims).length) out.spriteAnimations[s.name || id] = { fps: s.fps, frameCount: (s.frames || []).length, animations: s.anims };
    for (const [id, m] of Object.entries(A.models || {})) { const d = dataBytes(m && (m.data || m.glb || m.url)); const names = d ? VX.glbBake && VX.glbBake.glbClips ? VX.glbBake.glbClips(d.bytes) : [] : []; if (names.length) out.modelClips[m.name || id] = names; }
    return { path: 'animations.json', data: JSON.stringify(out, null, 1) };
  }
  /** find the extracted file of a sound/sprite/model referenced by asset id or by name */
  const assetRel = (ass, project, kind, ref) => { if (ref == null || ref === '') return ''; if (ass[kind][ref]) return ass[kind][ref]; const group = (project.assets || {})[kind + 's'] || {}; for (const [id, a] of Object.entries(group)) if (a && a.name === ref && ass[kind][id]) return ass[kind][id]; return ''; };
  /** imported .glb models are fitted into a unit cube by the game; this reproduces that so sizes match (baked models are already unit-sized) */
  const modelNorm = (project, id) => { const a = (project.assets || {}).models && project.assets.models[id]; if (!a || a.baked || !VX.glbBake) return null; const d = dataBytes(a.data || a.glb || a.url); if (!d) return null; const b = VX.glbBake.glbBounds(d.bytes); if (!b) return null; const sz = [0, 1, 2].map((i) => b.max[i] - b.min[i]), k = 1 / Math.max(sz[0], sz[1], sz[2], 1e-6); return { k, c: [0, 1, 2].map((i) => (b.max[i] + b.min[i]) / 2) }; };
  const translate = (project, lang, soundPath) => (VX.blockExport ? VX.blockExport.translate(project, lang, { soundPath }) : { scripts: [], coverage: { nodes: 0, translated: 0 } });
  const reportOf = (res) => (VX.blockExport ? VX.blockExport.report(res) : '');
  const hash32 = (str) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0'); };
  const guidOf = (str) => hash32('a' + str) + hash32('b' + str);
  const is3 = (sc) => sc.dim === '3d';
  const SHAPE3 = { cube: 'cube', sphere: 'sphere', cylinder: 'cylinder', cone: 'cone', plane: 'plane', torus: 'torus', capsule: 'capsule', pyramid: 'pyramid', ramp: 'ramp' };
  const jsonFile = (project) => ({ path: 'data/vextra-game.json', data: JSON.stringify(project) });

  /* ---------- Godot 4 ---------- */
  function godot(project) {
    const root = '', ass = extractAssets(project, root), files = ass.files.slice(), title = titleOf(project), W = num(project.settings.width, 960), H = num(project.settings.height, 540);
    const scenes = project.scenes || [], sceneFiles = [], used = new Set();
    const tr = translate(project, 'gd', (id) => { const r = assetRel(ass, project, 'sound', id); return r ? 'res://' + r : ''; }), clsOf = {}; for (const sc2 of tr.scripts) { clsOf[sc2.id] = sc2.cls; files.push(...sc2.files); }
    for (const sc of scenes) {
      const name = uniq(used, sc.name || 'scene'), L = [], ext = [], sub = [], nodes = [], names = new Set(); let extId = 1, subId = 1; const ids = {};
      const extRes = (type, path) => { const k = type + path; if (!ids[k]) { ids[k] = extId++; ext.push(`[ext_resource type="${type}" path="res://${path}" id="${ids[k]}"]`); } return ids[k]; };
      const c = (a) => `Color(${f(a[0])}, ${f(a[1])}, ${f(a[2])}, ${f(a[3])})`;
      const d3 = is3(sc), rootType = d3 ? 'Node3D' : 'Node2D', omap = []; let hasCam = false, hasCurrent = 0, rigPending = '';
      nodes.push(`[node name="${safe(sc.name, 'Scene')}" type="${rootType}"]`);
      if (d3) {
        const en = sc.env || {}, e = sub.length + 1; let envText = `[sub_resource type="Environment" id="env${e}"]\n`;
        if (en.skyMode === 'gradient') { const sid = 'sky' + (e + 1), mid2 = 'skymat' + (e + 2); sub.push(`[sub_resource type="ProceduralSkyMaterial" id="${mid2}"]\nsky_top_color = ${c(rgba(en.skyTop || '#3a6bd8', 1))}\nsky_horizon_color = ${c(rgba(en.skyBottom || '#cfe8ff', 1))}\nground_horizon_color = ${c(rgba(en.skyBottom || '#cfe8ff', 1))}\nground_bottom_color = ${c(rgba(en.skyBottom || '#cfe8ff', 1))}\nsky_curve = 0.5`); sub.push(`[sub_resource type="Sky" id="${sid}"]\nsky_material = SubResource("${mid2}")`); envText += `background_mode = 2\nsky = SubResource("${sid}")\n`; }
        else envText += `background_mode = 1\nbackground_color = ${c(rgba(en.sky || sc.bg, 1))}\n`;
        if (en.ambient !== false) envText += `ambient_light_source = 2\nambient_light_color = ${c(rgba(en.ambientColor || '#ffffff', 1))}\nambient_light_energy = ${f(num(en.ambientIntensity, 0.45) * 2)}\n`;
        if (en.fog) envText += `fog_enabled = true\nfog_mode = 1\nfog_light_color = ${c(rgba(en.fogColor || en.sky || '#1a2233', 1))}\nfog_depth_begin = ${f(num(en.fogNear, 20))}\nfog_depth_end = ${f(num(en.fogFar, 120))}\n`;
        sub.splice(sub.length, 0, envText.trimEnd()); nodes.push(`[node name="WorldEnvironment" type="WorldEnvironment" parent="."]\nenvironment = SubResource("env${e}")`);
      }
      else nodes.push(`[node name="Background" type="ColorRect" parent="."]\nz_index = -4096\noffset_left = -4000.0\noffset_top = -4000.0\noffset_right = 8000.0\noffset_bottom = 8000.0\ncolor = ${c(rgba(sc.bg, 1))}`);
      for (const o of sc.objects || []) {
        const nm = uniq(names, o.name || o.type); omap.push([o, nm]); const col = rgba(o.color, num(o.alpha, 1)), notes = objBehaviors(o, sc, project), meta = notes.length ? `\nmetadata/vextra_behaviors = ${JSON.stringify(notes.join(', '))}` : '';
        const vis = o.visible === false ? '\nvisible = false' : '';
        if (d3) {
          const px = num(o.x), py = num(o.y), pz = num(o.z), w = num(o.w, 1), h = num(o.h, 1), dd = num(o.d, 1), tr = `Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, ${f(px)}, ${f(py)}, ${f(pz)})`;
          const rot = `\nrotation_degrees = Vector3(${f(num(o.rx))}, ${f(num(o.ry))}, ${f(num(o.rz))})`;
          if (o.type === 'light') { const k = (o.props && o.props.kind) || 'point', t = k === 'spot' ? 'SpotLight3D' : k === 'sun' || k === 'directional' ? 'DirectionalLight3D' : 'OmniLight3D'; const len = Math.hypot(px, py, pz) || 1, dx = -px / len, dy = -py / len, dz = -pz / len, aim = t === 'OmniLight3D' ? rot : `\nrotation_degrees = Vector3(${f((Math.asin(Math.max(-1, Math.min(1, dy))) * 180) / Math.PI)}, ${f((Math.atan2(-dx, -dz) * 180) / Math.PI)}, 0.0)`, inten = num(o.props && o.props.intensity, 1), shadow = (o.props && o.props.shadows) === false ? '' : (t === 'OmniLight3D' && !(o.props && o.props.shadows) ? '' : '\nshadow_enabled = true'); // the game's sun and spot lights always look at the scene centre
            nodes.push(`[node name="${nm}" type="${t}" parent="."]\nposition = Vector3(${f(px)}, ${f(py)}, ${f(pz)})${aim}\nlight_color = ${c(col)}\nlight_energy = ${f(t === 'DirectionalLight3D' ? inten * 2 : t === 'SpotLight3D' ? inten * 4 : inten * 2)}${t === 'OmniLight3D' ? `\nomni_range = ${f(num(o.props && o.props.range, 0) || 40)}` : ''}${t === 'SpotLight3D' ? `\nspot_angle = ${f(num(o.props && o.props.angle, 40))}\nspot_range = 60.0` : ''}${shadow}${vis}${meta}`); continue; }
          if (o.type === 'camera') { hasCam = true; nodes.push(`[node name="${nm}" type="Camera3D" parent="."]\nposition = Vector3(${f(px)}, ${f(py)}, ${f(pz)})${rot}\nfov = ${f(num(o.props && o.props.fov, 60))}${hasCurrent++ ? '' : '\ncurrent = true'}${vis}${meta}`); continue; }
          if (o.type === 'model' && o.props && ass.model[o.props.model]) { const id = extRes('PackedScene', ass.model[o.props.model]), nr = modelNorm(project, o.props.model), wrap = `position = Vector3(${f(px)}, ${f(py)}, ${f(pz)})${rot}\nscale = Vector3(${f(w)}, ${f(h)}, ${f(dd)})${vis}${meta}`;
            if (nr) { nodes.push(`[node name="${nm}" type="Node3D" parent="."]\n${wrap}`); nodes.push(`[node name="Model" parent="${nm}" instance=ExtResource("${id}")]\nposition = Vector3(${f(-nr.c[0] * nr.k)}, ${f(-nr.c[1] * nr.k)}, ${f(-nr.c[2] * nr.k)})\nscale = Vector3(${f(nr.k)}, ${f(nr.k)}, ${f(nr.k)})`); }
            else nodes.push(`[node name="${nm}" parent="." instance=ExtResource("${id}")]\n${wrap}`); continue; }
          const sid = 'mesh' + (sub.length + 1), mid = 'mat' + (sub.length + 2); const kind = SHAPE3[o.type] || 'cube';
          const mesh = { cube: ['BoxMesh', `size = Vector3(${f(w)}, ${f(h)}, ${f(dd)})`], sphere: ['SphereMesh', `radius = ${f(w / 2)}\nheight = ${f(h)}`], cylinder: ['CylinderMesh', `top_radius = ${f(w / 2)}\nbottom_radius = ${f(w / 2)}\nheight = ${f(h)}`], cone: ['CylinderMesh', `top_radius = 0.0\nbottom_radius = ${f(w / 2)}\nheight = ${f(h)}`], plane: ['PlaneMesh', `size = Vector2(${f(w)}, ${f(dd)})`], torus: ['TorusMesh', `inner_radius = ${f(w / 4)}\nouter_radius = ${f(w / 2)}`], capsule: ['CapsuleMesh', `radius = ${f(w / 2)}\nheight = ${f(Math.max(h, w))}`], pyramid: ['PrismMesh', `size = Vector3(${f(w)}, ${f(h)}, ${f(dd)})`], ramp: ['PrismMesh', `size = Vector3(${f(w)}, ${f(h)}, ${f(dd)})`] }[kind];
          const ma = (project.assets && project.assets.materials && (project.assets.materials[o.matAsset] || project.assets.materials[o.props && o.props.material])) || {}, mm = Object.assign({}, o.material || {}, ma), em = mm.emissive && mm.emissive !== '#000000' ? `\nemission_enabled = true\nemission = ${c(rgba(mm.emissive, 1))}\nemission_energy_multiplier = ${f(num(mm.emissiveIntensity, 1))}` : '';
          sub.push(`[sub_resource type="StandardMaterial3D" id="${mid}"]\nalbedo_color = ${c(ma.color ? rgba(ma.color, col[3]) : col)}\nmetallic = ${f(num(mm.metalness, 0.1))}\nroughness = ${f(num(mm.roughness, 0.7))}${em}${col[3] < 1 ? '\ntransparency = 1' : ''}`); sub.push(`[sub_resource type="${mesh[0]}" id="${sid}"]\n${mesh[1]}\nmaterial = SubResource("${mid}")`);
          nodes.push(`[node name="${nm}" type="MeshInstance3D" parent="."]\ntransform = ${tr}${rot}\nmesh = SubResource("${sid}")${vis}${meta}`);
        } else {
          const x = num(o.x), y = num(o.y), w = num(o.w, 80), h = num(o.h, 80), base = `position = Vector2(${f(x)}, ${f(y)})\nrotation_degrees = ${f(num(o.rot))}\nz_index = ${Math.round(num(o.order))}\nmodulate = ${c([1, 1, 1, num(o.alpha, 1)])}${vis}${meta}`;
          if (o.type === 'text') { nodes.push(`[node name="${nm}" type="Label" parent="."]\noffset_left = ${f(x - w / 2)}\noffset_top = ${f(y - h / 2)}\noffset_right = ${f(x + w / 2)}\noffset_bottom = ${f(y + h / 2)}\nrotation_degrees = ${f(num(o.rot))}\ntext = ${JSON.stringify(String((o.props && o.props.text) || ''))}\nhorizontal_alignment = 1\nvertical_alignment = 1\nself_modulate = ${c(col)}${vis}${meta}`); continue; }
          if (o.type === 'light2d') { nodes.push(`[node name="${nm}" type="PointLight2D" parent="."]\n${base}\ncolor = ${c(col)}\nenergy = ${f(num(o.props && o.props.intensity, 1))}`); continue; }
          if (o.type === 'sprite' && o.props && ass.sprite[o.props.sprite]) { const id = extRes('Texture2D', ass.sprite[o.props.sprite]); nodes.push(`[node name="${nm}" type="Sprite2D" parent="."]\n${base}\ntexture = ExtResource("${id}")`); continue; }
          if (o.type === 'empty' || o.type === 'camera') { nodes.push(`[node name="${nm}" type="Node2D" parent="."]\n${base}`); continue; }
          let poly; const hw = w / 2, hh = h / 2;
          if (o.type === 'ellipse') { const pts = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; pts.push(f(Math.cos(a) * hw), f(Math.sin(a) * hh)); } poly = pts; } else if (o.type === 'triangle') poly = [0, -hh, hw, hh, -hw, hh].map(f); else poly = [-hw, -hh, hw, -hh, hw, hh, -hw, hh].map(f);
          const pa = []; for (let i = 0; i < poly.length; i += 2) pa.push(poly[i] + ', ' + poly[i + 1]);
          nodes.push(`[node name="${nm}" type="Polygon2D" parent="."]\n${base}\ncolor = ${c(col)}\npolygon = PackedVector2Array(${pa.join(', ')})`);
        }
      }
      const SCRIPT_BODY = () => extRes('Script', 'scripts/VxBody.gd'), SCRIPT_CAM = () => extRes('Script', 'scripts/VxCamera.gd');
      for (const [o, nm] of omap) {
        const idx = nodes.findIndex((t) => t.startsWith(`[node name="${nm}" `) && / parent="\."/.test(t.split('\n')[0]));
        if (idx < 0) continue;
        const tags = (o.tags || []).map((t) => safe(t, '')).filter(Boolean);
        if (tags.length) { const nl = nodes[idx].indexOf('\n'), hd = nl < 0 ? nodes[idx] : nodes[idx].slice(0, nl), rest = nl < 0 ? '' : nodes[idx].slice(nl); nodes[idx] = hd.slice(0, hd.lastIndexOf(']')) + ` groups=[${tags.map((t) => JSON.stringify(t)).join(', ')}]]` + rest; }
        if (!d3 || !SOLID3(o)) continue;
        const w = num(o.w, 1), h = num(o.h, 1), dd = num(o.d, 1), ph = physOf(o, project), solid = ['static', 'dynamic', 'kinematic'].includes(ph.body) && !ph.sensor, grav = ph.body === 'dynamic' || (ph.body === 'kinematic' && ph.kgravity);
        nodes[idx] += `\nmetadata/vx_size = Vector3(${f(w)}, ${f(h)}, ${f(dd)})` + (grav ? `\nmetadata/vx_gravity = ${f(num(ph.gravityScale, 1))}` : '');
        if (solid) {
          const sid = 'col' + (sub.length + 1), isModel = o.type === 'model', round = o.type === 'sphere' || ph.shape === 'circle';
          if (round) sub.push(`[sub_resource type="SphereShape3D" id="${sid}"]\nradius = ${f(isModel ? 0.5 : w / 2)}`); else sub.push(`[sub_resource type="BoxShape3D" id="${sid}"]\nsize = ${isModel ? 'Vector3(1, 1, 1)' : o.type === 'plane' ? `Vector3(${f(w)}, 0.1, ${f(dd)})` : `Vector3(${f(w)}, ${f(h)}, ${f(dd)})`}`);
          nodes.push(`[node name="VxCollider" type="StaticBody3D" parent="${nm}"]`, `[node name="Shape" type="CollisionShape3D" parent="${nm}/VxCollider"]\nshape = SubResource("${sid}")`);
        }
        if (grav) nodes.push(`[node name="VxBody" type="Node" parent="${nm}"]\nscript = ExtResource("${SCRIPT_BODY()}")`);
      }
      { // camera rig: first-person / follow / orbit / mouse look, driven by the game's camera settings and the Camera block
        const c3 = sc.camera3d || {}, fol = c3.follow, fo2 = fol ? omap.find(([oo]) => oo.id === fol || oo.name === fol) : null;
        if (d3) {
          const camNm = omap.find(([oo]) => oo.type === 'camera');
          const props = `mode = ${JSON.stringify(['fixed', 'fps', 'follow', 'orbit'].includes(c3.mode) ? c3.mode : 'fixed')}\ndistance = ${f(num(c3.distance, 8))}\nheight = ${f(num(c3.height, 3))}\neye = ${f(num(c3.eye, 1.6))}\nsmooth = ${f(num(c3.lerp, 0.1))}\nyaw = ${f(num(c3.yaw, 0))}\npitch = ${f(num(c3.pitch, 0))}${fo2 ? `\nfollow_name = ${JSON.stringify(fo2[1])}` : ''}`;
          if (camNm) nodes.push(`[node name="VxCamera" type="Node" parent="${camNm[1]}"]\nscript = ExtResource("${SCRIPT_CAM()}")\n${props}`);
          else { const tg = c3.target || { x: 0, y: 1, z: 0 }; rigPending = `script = ExtResource("${SCRIPT_CAM()}")\n${props}\nuse_target = true\ntarget = Vector3(${f(tg.x)}, ${f(tg.y)}, ${f(tg.z)})`; }
        } else { nodes.push(`[node name="Camera" type="Camera2D" parent="."]\nanchor_mode = 0`, `[node name="VxCamera" type="Node" parent="Camera"]\nscript = ExtResource("${SCRIPT_CAM()}")`); }
      }
      if (d3 && !hasCam) { const c3 = sc.camera3d || {}, ps = c3.pos || { x: 8, y: 6, z: 10 }, tg = c3.target || { x: 0, y: 1, z: 0 }, dx = tg.x - ps.x, dy = tg.y - ps.y, dz = tg.z - ps.z, yaw = (Math.atan2(-dx, -dz) * 180) / Math.PI, pitch = (Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI; nodes.push(`[node name="Camera" type="Camera3D" parent="."]\nposition = Vector3(${f(ps.x)}, ${f(ps.y)}, ${f(ps.z)})\nrotation_degrees = Vector3(${f(pitch)}, ${f(yaw)}, 0.0)\nfov = ${f(num(c3.fov, 60))}\ncurrent = true`); if (rigPending) nodes.push(`[node name="VxCamera" type="Node" parent="Camera"]\n${rigPending}`); }
      for (const [o, nm] of omap) for (const bid of behIds(o)) if (clsOf[bid]) { const sid = extRes('Script', 'scripts/' + clsOf[bid] + '.gd'); nodes.push(`[node name="Behaviour_${clsOf[bid]}" type="Node" parent="${nm}"]\nscript = ExtResource("${sid}")`); }
      const head = `[gd_scene load_steps=${ext.length + sub.length + 1} format=3]\n`;
      sceneFiles.push({ path: 'scenes/' + name + '.tscn', data: head + '\n' + ext.join('\n') + (ext.length ? '\n\n' : '') + sub.join('\n\n') + (sub.length ? '\n\n' : '') + nodes.join('\n\n') + '\n', name });
    }
    files.push(...sceneFiles.map((s) => ({ path: s.path, data: s.data })));
    files.push(...(VX.engineRuntime ? VX.engineRuntime.gd(project) : []), animationsJson(project));
    const start = sceneFiles[Math.min(sceneFiles.length - 1, Math.max(0, num(project.settings.startScene)))];
    files.push({ path: 'scripts/behaviors.gd', data: '# Vextra Studio behaviours → GDScript report (this file only lists what was done).\n# Each behaviour became its own script in this folder and is attached to its objects as a child node.\n' + reportOf(tr).split('\n').map((l) => '# ' + l).join('\n') + '\n' });
    files.push({ path: 'scripts/main.gd', data: 'extends Node\n# Generated by Vextra Studio. Loads the first scene of "' + title.replace(/[\r\n"]/g, ' ') + '".\n\nfunc _ready() -> void:\n\tprint("Vextra Studio export – open scenes/ in the editor.")\n' });
    files.push({ path: 'project.godot', data: `; Engine configuration file – generated by Vextra Studio.\nconfig_version=5\n\n[application]\nconfig/name=${JSON.stringify(title)}\nrun/main_scene="res://${start ? start.path : 'scenes/scene.tscn'}"\nconfig/features=PackedStringArray("4.8")\n\n[display]\nwindow/size/viewport_width=${W}\nwindow/size/viewport_height=${H}\n` });
    files.push({ path: 'icon.svg', data: '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" rx="24" fill="#6c8cff"/><text x="64" y="84" font-size="64" text-anchor="middle" fill="#fff" font-family="sans-serif">V</text></svg>' });
    files.push(jsonFile(project), { path: 'README.txt', data: readme('Godot 4.8', 'Open Godot 4.8 or newer → Import → pick project.godot. Each Vextra scene is a .tscn in scenes/. 2D positions are in pixels (y grows downward, like Vextra). Sprites, sounds and models were extracted to sprites/, sounds/ and models/. Voxel builds, primitive-group builds, OBJ models and plugin object types are exported as .glb files in models/ (Draco-compressed models are decoded and saved in their static pose, because Godot cannot read Draco). Sky, fog, ambient light, lights and cameras follow the game scene. Behaviours are real GDScript (scripts/*.gd), attached to each object as a child node – see scripts/behaviors.gd for what could and could not be translated. Nested bundles (walk / look / jump presets …) are flattened into the script. Movement, gravity, jumping, wall and ground checks run in scripts/VxBody.gd (objects with a physics body get collision shapes), and scripts/VxCamera.gd drives the camera like Vextra does (fixed, first person, follow, orbit, mouse look; Esc frees the mouse). 3D model animations (.glb clips, also from Draco models) are kept and played by the Animation blocks; keyframe and sprite animations are saved as data in animations.json.\n\n' + reportOf(tr)) });
    return { files, name: safe(title) + '-godot.zip' };
  }
  const readme = (target, how) => `${target} export from Vextra Studio\n\n${how}\n\nWhat is included: scenes, objects (position, size, rotation, colour, text, sprites, sound/model files, lights, cameras) and a complete copy of your project in data/vextra-game.json.\nWhat is not: block logic. ${BEHAV_NOTE}\nThis is a starting skeleton – expect to adjust materials, physics and scripting in the target engine.\n`;

  /* ---------- Unity ---------- */
  const U_GUID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  function unity(project) {
    const ass = extractAssets(project, 'Assets/Resources/Vextra/'), files = ass.files.slice(), title = titleOf(project), used = new Set(), sceneNames = [];
    const tr = translate(project, 'cs', (id) => { const r = assetRel(ass, project, 'sound', id); return r ? 'Vextra/' + r.replace(/\.[^.\/]+$/, '') : ''; }), clsOf = {}; for (const sc2 of tr.scripts) { clsOf[sc2.id] = sc2.cls; files.push(...sc2.files); files.push({ path: 'Assets/Vextra/Behaviours/' + sc2.cls + '.cs.meta', data: `fileFormatVersion: 2\nguid: ${guidOf(sc2.cls)}\nMonoImporter:\n  serializedVersion: 2\n  defaultReferences: []\n  executionOrder: 0\n` }); }
    const mesh = { cube: 10202, cylinder: 10206, sphere: 10207, capsule: 10208, plane: 10209, quad: 10210 };
    for (const sc of project.scenes || []) {
      const name = uniq(used, sc.name || 'scene'); sceneNames.push(name); let id = 100, out = '%YAML 1.1\n%TAG !u! tag:unity3d.com,2011:\n'; const roots = [], d3 = is3(sc);
      const q = (r) => { r = d3 ? [-r[0], -r[1], r[2]] : r; const e = [num(r[0]), num(r[1]), num(r[2])].map((v) => v * Math.PI / 360), [sx, sy, sz] = e.map(Math.sin), [cx, cy, cz] = e.map(Math.cos); return [sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz].map(f); };
      const col = (a) => `{r: ${f(a[0])}, g: ${f(a[1])}, b: ${f(a[2])}, a: ${f(a[3])}}`;
      const comps = (cid) => cid;
      const P3 = (x, y, z) => [num(x), num(y), -num(z)]; // Vextra is right-handed (−Z forward), Unity is left-handed
      const lookQ = (from, to) => { const dx = to[0] - from[0], dy = to[1] - from[1], dz = -(to[2] - from[2]), yaw = Math.atan2(dx, dz) * 180 / Math.PI, pit = -Math.asin(dy / (Math.hypot(dx, dy, dz) || 1)) * 180 / Math.PI; return q([-pit, -yaw, 0]); };
      const behC = (o) => behIds(o).filter((b) => clsOf[b]).map((b) => (cid, go) => `--- !u!114 &${cid}\nMonoBehaviour:\n  m_ObjectHideFlags: 0\n  m_GameObject: {fileID: ${go}}\n  m_Enabled: 1\n  m_EditorHideFlags: 0\n  m_Script: {fileID: 11500000, guid: ${guidOf(clsOf[b])}, type: 3}\n  m_Name: \n  m_EditorClassIdentifier: \n  is2D: ${d3 ? 0 : 1}\n`);
      const add = (nm, comp, trans, extra) => { const go = id++, tr = id++, cs = []; let body = ''; for (const c of comp.concat(extra && extra.o ? behC(extra.o) : [])) { const cidv = id++; cs.push(cidv); body += c(cidv, go); }
        out += `--- !u!1 &${go}\nGameObject:\n  m_ObjectHideFlags: 0\n  serializedVersion: 6\n  m_Component:\n    - component: {fileID: ${tr}}\n${cs.map((x) => `    - component: {fileID: ${x}}\n`).join('')}  m_Layer: 0\n  m_Name: ${JSON.stringify(nm)}\n  m_IsActive: ${extra && extra.hidden ? 0 : 1}\n`;
        out += `--- !u!4 &${tr}\nTransform:\n  m_GameObject: {fileID: ${go}}\n  m_LocalRotation: {x: ${trans.q[0]}, y: ${trans.q[1]}, z: ${trans.q[2]}, w: ${trans.q[3]}}\n  m_LocalPosition: {x: ${f(trans.p[0])}, y: ${f(trans.p[1])}, z: ${f(trans.p[2])}}\n  m_LocalScale: {x: ${f(trans.s[0])}, y: ${f(trans.s[1])}, z: ${f(trans.s[2])}}\n  m_Children: []\n  m_Father: {fileID: 0}\n` + body; roots.push(tr); };
      const meshC = (mid) => (cid, go) => `--- !u!33 &${cid}\nMeshFilter:\n  m_GameObject: {fileID: ${go}}\n  m_Mesh: {fileID: ${mid}, guid: 0000000000000000e000000000000000, type: 0}\n`;
      const rendC = () => (cid, go) => `--- !u!23 &${cid}\nMeshRenderer:\n  m_GameObject: {fileID: ${go}}\n  m_Enabled: 1\n  m_Materials:\n    - {fileID: 10303, guid: 0000000000000000f000000000000000, type: 0}\n`;
      const colC = (o, ph) => (cid, go) => (o.type === 'sphere' || ph.shape === 'circle') ? `--- !u!135 &${cid}\nSphereCollider:\n  m_GameObject: {fileID: ${go}}\n  m_Enabled: 1\n  m_Radius: 0.5\n  m_Center: {x: 0, y: 0, z: 0}\n` : `--- !u!65 &${cid}\nBoxCollider:\n  m_GameObject: {fileID: ${go}}\n  m_Enabled: 1\n  serializedVersion: 3\n  m_Size: ${o.type === 'plane' ? '{x: 10, y: 0.02, z: 10}' : '{x: 1, y: 1, z: 1}'}\n  m_Center: {x: 0, y: 0, z: 0}\n`;
      const bodyC = (o, ph) => (cid, go) => `--- !u!114 &${cid}\nMonoBehaviour:\n  m_GameObject: {fileID: ${go}}\n  m_Enabled: 1\n  m_Script: {fileID: 11500000, guid: ${guidOf('VxBody')}, type: 3}\n  is2D: 0\n  gravityOn: ${(ph.body === 'dynamic' || (ph.body === 'kinematic' && ph.kgravity)) ? 1 : 0}\n  gscale: ${f(num(ph.gravityScale, 1))}\n  size: {x: ${f(num(o.w, 1))}, y: ${f(num(o.h, 1))}, z: ${f(num(o.d, 1))}}\n`;
      const c3 = sc.camera3d || {}, folO = c3.follow ? (sc.objects || []).find((x) => x.id === c3.follow || x.name === c3.follow) : null;
      const rigC = (tg) => (cid, go) => `--- !u!114 &${cid}\nMonoBehaviour:\n  m_GameObject: {fileID: ${go}}\n  m_Enabled: 1\n  m_Script: {fileID: 11500000, guid: ${guidOf('VxCamera')}, type: 3}\n  mode: ${['fixed', 'fps', 'follow', 'orbit'].includes(c3.mode) ? c3.mode : 'fixed'}\n  followName: ${JSON.stringify(folO ? (folO.name || folO.type) : '')}\n  distance: ${f(num(c3.distance, 8))}\n  height: ${f(num(c3.height, 3))}\n  eye: ${f(num(c3.eye, 1.6))}\n  smooth: ${f(num(c3.lerp, 0.1))}\n  yaw: ${f(num(c3.yaw, 0))}\n  pitch: ${f(num(c3.pitch, 0))}\n  useTarget: ${tg ? 1 : 0}\n  target: {x: ${f(tg ? tg[0] : 0)}, y: ${f(tg ? tg[1] : 1)}, z: ${f(tg ? tg[2] : 0)}}\n`;
      const audioC = () => (cid, go) => `--- !u!81 &${cid}\nAudioListener:\n  m_GameObject: {fileID: ${go}}\n  m_Enabled: 1\n`;
      const vxC = (o, notes, modelRel) => (cid, go) => `--- !u!114 &${cid}\nMonoBehaviour:\n  m_GameObject: {fileID: ${go}}\n  m_Enabled: 1\n  m_Script: {fileID: 11500000, guid: ${U_GUID}, type: 3}\n  vextraType: ${JSON.stringify(o.type)}\n  tint: ${col(rgba(o.color, num(o.alpha, 1)))}\n  label: ${JSON.stringify(o.type === 'text' ? String((o.props && o.props.text) || '') : '')}\n  behaviours: ${JSON.stringify(notes.join(', '))}\n  modelFile: ${JSON.stringify(modelRel || '')}\n  tags: ${JSON.stringify((o.tags || []).map(String))}\n`;
      const lightC = (o) => (cid, go) => { const k = (o.props && o.props.kind) || 'point'; return `--- !u!108 &${cid}\nLight:\n  m_GameObject: {fileID: ${go}}\n  m_Type: ${k === 'spot' ? 0 : k === 'sun' || k === 'directional' ? 1 : 2}\n  m_Color: ${col(rgba(o.color, 1))}\n  m_Intensity: ${f(num(o.props && o.props.intensity, 1))}\n`; };
      const camC = (o) => (cid, go) => `--- !u!20 &${cid}\nCamera:\n  m_GameObject: {fileID: ${go}}\n  m_Enabled: 1\n  m_ClearFlags: 2\n  m_BackGroundColor: ${col(rgba(sc.bg, 1))}\n  near clip plane: 0.1\n  far clip plane: 2000\n  field of view: ${f(num(o.props && o.props.fov, 60))}\n`;
      const names = new Set();
      const hasCamObj = (sc.objects || []).some((x) => x.type === 'camera'); let firstCam = true;
      if (!hasCamObj) { const cp = c3.pos || { x: 0, y: 2, z: 10 }, tg = c3.target || { x: 0, y: 1, z: 0 }; add('Main Camera', d3 ? [camC({ props: { fov: num(c3.fov, 60) } }), audioC(), rigC([num(tg.x), num(tg.y), num(tg.z)])] : [camC({ props: { fov: 60 } }), audioC(), rigC(null)], { p: d3 ? P3(cp.x, cp.y, cp.z) : [num(project.settings.width, 960) / 2, -num(project.settings.height, 540) / 2, -10], q: d3 ? lookQ([num(cp.x), num(cp.y), num(cp.z)], [num(tg.x), num(tg.y), num(tg.z)]) : q([0, 0, 0]), s: [1, 1, 1] }); }
      for (const o of sc.objects || []) {
        const nm = uniq(names, o.name || o.type), notes = objBehaviors(o, sc, project), hidden = o.visible === false, w = num(o.w, d3 ? 1 : 80), h = num(o.h, d3 ? 1 : 80), dd = num(o.d, 1);
        if (o.type === 'light') { const lp = [num(o.x), num(o.y), num(o.z)]; add(nm, [lightC(o)], { p: d3 ? P3(...lp) : lp, q: d3 ? lookQ(lp, [0, 0, 0]) : q([num(o.rx), num(o.ry), num(o.rz)]), s: [1, 1, 1] }, { hidden, o }); continue; }
        if (o.type === 'camera') { const first = firstCam; firstCam = false; add(nm, [camC(o), ...(first ? [audioC(), rigC(null)] : [])], { p: d3 ? P3(o.x, o.y, o.z) : [num(o.x), num(o.y), num(o.z)], q: q([num(o.rx), num(o.ry), num(o.rz)]), s: [1, 1, 1] }, { hidden, o }); continue; }
        if (d3) {
          const ph = physOf(o, project), solid = ['static', 'dynamic', 'kinematic'].includes(ph.body) && !ph.sensor && SOLID3(o), grav = ph.body === 'dynamic' || (ph.body === 'kinematic' && ph.kgravity);
          const extra = [...(solid ? [colC(o, ph)] : []), ...(grav || behIds(o).length ? [bodyC(o, ph)] : [])], trn = { p: P3(o.x, o.y, o.z), q: q([num(o.rx), num(o.ry), num(o.rz)]), s: [w, h, dd] };
          if (o.type === 'model') { const rel = assetRel(ass, project, 'model', o.props && o.props.model); add(nm, [vxC(o, notes, rel ? 'Vextra/' + rel.replace(/\.[^.\/]+$/, '') : ''), ...extra], trn, { hidden, o }); }
          else { const k = SHAPE3[o.type]; const mid = mesh[k] || mesh.cube; if (o.type === 'plane') trn.s = [w / 10, 1, dd / 10]; add(nm, [meshC(mid), rendC(), vxC(o, notes), ...extra], trn, { hidden, o }); }
        }
        else add(nm, o.type === 'empty' ? [vxC(o, notes)] : [meshC(mesh.quad), rendC(), vxC(o, notes)], { p: [num(o.x), -num(o.y), num(o.order)], q: q([0, 0, -num(o.rot)]), s: [w, h, 1] }, { hidden, o }); // Unity y is up: 2D y is flipped, 1 px = 1 unit
      }
      out += `--- !u!29 &1\nOcclusionCullingSettings:\n  m_ObjectHideFlags: 0\n  serializedVersion: 2\n--- !u!104 &2\nRenderSettings:\n  m_ObjectHideFlags: 0\n  serializedVersion: 9\n  m_AmbientMode: 3\n  m_AmbientLight: ${col(rgba(sc.bg, 1))}\n--- !u!1660057539 &9223372036854775807\nSceneRoots:\n  m_ObjectHideFlags: 0\n  m_Roots:\n${roots.map((r) => `    - {fileID: ${r}}\n`).join('')}`;
      files.push({ path: 'Assets/Scenes/' + name + '.unity', data: out }); }
    const VO = `using UnityEngine;

/// <summary>Data carried over from Vextra Studio. Applies the colour, loads the 3D model (.glb through the glTFast package) and keeps the object's tags.</summary>
public class VextraObject : MonoBehaviour
{
    public string vextraType;
    public Color tint = Color.white;
    public string label;
    [TextArea] public string behaviours; // the translated C# scripts are attached next to this component
    public string modelFile;             // Resources path of a .glb model, without extension
    public string[] tags = new string[0];

    void Start()
    {
        var r = GetComponent<Renderer>();
        if (r != null) { r.material = new Material(Shader.Find("Standard")); r.material.color = tint; }
        if (!string.IsNullOrEmpty(modelFile)) LoadModel();
        if (!string.IsNullOrEmpty(label)) { var tm = gameObject.AddComponent<TextMesh>(); tm.text = label; tm.anchor = TextAnchor.MiddleCenter; tm.color = tint; }
    }

    void LoadModel()
    {
        var prefab = Resources.Load<GameObject>(modelFile);
        if (prefab == null) { Debug.LogWarning("Vextra: model '" + modelFile + "' could not be loaded – wait until the glTFast package has imported it."); return; }
        var inst = Instantiate(prefab, transform);
        inst.transform.localPosition = Vector3.zero; inst.transform.localRotation = Quaternion.identity; inst.transform.localScale = Vector3.one;
        var rs = inst.GetComponentsInChildren<Renderer>(); if (rs.Length == 0) return;
        var b = rs[0].bounds; foreach (var rr in rs) b.Encapsulate(rr.bounds);
        var ps = transform.lossyScale; var ls = new Vector3(b.size.x / Mathf.Max(ps.x, 1e-6f), b.size.y / Mathf.Max(ps.y, 1e-6f), b.size.z / Mathf.Max(ps.z, 1e-6f));
        float k = 1f / Mathf.Max(ls.x, ls.y, ls.z, 1e-6f);                 // fit into a unit cube like Vextra does
        var ctr = transform.InverseTransformPoint(b.center);
        inst.transform.localScale = Vector3.one * k; inst.transform.localPosition = -ctr * k;
    }
}
`;
    files.push({ path: 'Assets/Vextra/Scripts/VextraObject.cs', data: VO }, ...(VX.engineRuntime ? VX.engineRuntime.cs(project) : []), animationsJson(project));
    for (const c of ['VxBody', 'VxCamera']) files.push({ path: 'Assets/Vextra/Runtime/' + c + '.cs.meta', data: `fileFormatVersion: 2\nguid: ${guidOf(c)}\nMonoImporter:\n  serializedVersion: 2\n  defaultReferences: []\n  executionOrder: 0\n` });
    files.push({ path: 'Assets/Vextra/Scripts/VextraObject.cs.meta', data: `fileFormatVersion: 2\nguid: ${U_GUID}\nMonoImporter:\n  serializedVersion: 2\n  defaultReferences: []\n  executionOrder: 0\n` });
    files.push({ path: 'Assets/Vextra/Behaviours/Report.txt', data: 'Vextra Studio behaviours → C# report. Each behaviour is a MonoBehaviour in this folder, already attached to its objects in the scenes.\n\n' + reportOf(tr) + '\n' });
    files.push({ path: 'ProjectSettings/ProjectVersion.txt', data: 'm_EditorVersion: 6000.3.0f1\n' }, { path: 'Packages/manifest.json', data: '{\n  "dependencies": {\n    "com.unity.inputsystem": "1.14.0",\n    "com.unity.cloud.gltfast": "6.7.1"\n  }\n}\n' }, { path: 'Assets/Vextra/data/vextra-game.json', data: JSON.stringify(project) });
    files.push({ path: 'README.txt', data: readme('Unity 6', 'Create an empty project in Unity 6.3 LTS (6000.3) or newer, close it, copy the Assets folder (and Packages/manifest.json if you want the Input System package) from this zip over the project, then open Assets/Scenes. Behaviours are real C# scripts in Assets/Vextra/Behaviours, already attached to their objects; they use the Input System package when it is active and the old Input Manager otherwise. 2D objects become flat quads (1 pixel = 1 unit, y flipped). Colours are applied by VextraObject.cs when you press Play. 3D models – including voxel builds, group builds and OBJ models – are exported as .glb in Assets/Resources/Vextra/models; the glTFast package (com.unity.cloud.gltfast, added to Packages/manifest.json) imports them and VextraObject.cs places them fitted to their box. Vextra is right-handed and Unity left-handed, so z is mirrored and x / y rotations are negated on export. VxBody.cs (movement, gravity, jumping, wall and ground checks; objects with a physics body get colliders) and VxCamera.cs (fixed, first person, follow, orbit, mouse look) are shared by all behaviours. Nested bundles are flattened. Animation clips inside .glb models play through the Animation blocks; keyframe and sprite animations are saved in animations.json. Scene files were written by hand and are untested in Unity itself – if one will not open, tell us the editor message.\n\n' + reportOf(tr)) });
    return { files, name: safe(title) + '-unity.zip' };
  }

  /* ---------- Unreal Engine ---------- */
  function unreal(project) {
    const title = titleOf(project), used = new Set(), levels = [], files = [], ass0 = extractAssets(project, 'Vextra/assets/');
    const tr = translate(project, 'cpp', (id) => { const r = assetRel(ass0, project, 'sound', id); if (!r) return ''; const st = r.replace(/^.*\//, '').replace(/\.[^.]+$/, ''); return '/Game/Vextra/Sounds/' + st + '.' + st; }), clsOf = {}; for (const sc2 of tr.scripts) { clsOf[sc2.id] = 'U' + sc2.cls; files.push(...sc2.files); }
    for (const sc of project.scenes || []) {
      const name = uniq(used, sc.name || 'scene'), d3 = is3(sc), names = new Set(), actors = [];
      for (const o of sc.objects || []) {
        const nm = uniq(names, o.name || o.type), notes = objBehaviors(o, sc, project), k = d3 ? (SHAPE3[o.type] || null) : (o.type === 'empty' ? null : 'plane');
        const a = { name: nm, vextraType: o.type, visible: o.visible !== false, color: rgba(o.color, num(o.alpha, 1)), behaviours: notes, components: behIds(o).filter((b) => clsOf[b]).map((b) => clsOf[b]), tags: (o.tags || []).map(String) };
        if (o.type === 'light' || o.type === 'light2d') { a.kind = 'light'; a.light = (o.props && o.props.kind) || 'point'; a.intensity = num(o.props && o.props.intensity, 1); } else if (o.type === 'camera') { a.kind = 'camera'; a.fov = num(o.props && o.props.fov, 60); } else if (o.type === 'text') { a.kind = 'text'; a.text = String((o.props && o.props.text) || ''); } else if (d3 && o.type === 'model') { const rel = assetRel(ass0, project, 'model', o.props && o.props.model); a.kind = rel ? 'model' : 'empty'; a.file = rel ? 'assets/' + rel : ''; } else if (k) { a.kind = 'mesh'; a.mesh = k; } else a.kind = 'empty';
        if (d3 && SOLID3(o)) { const ph = physOf(o, project), grav = ph.body === 'dynamic' || (ph.body === 'kinematic' && ph.kgravity); a.size = [num(o.w, 1), num(o.h, 1), num(o.d, 1)]; a.solid = ['static', 'dynamic', 'kinematic'].includes(ph.body) && !ph.sensor; if (grav || a.components.length) a.body = { gravity: grav, gscale: num(ph.gravityScale, 1), size: a.size }; }
        // Unreal: centimetres, X forward, Y right, Z up. 3D: Vextra (x,y,z) y-up → (x, z, y) ×100. 2D: pixel (x,y) → side view (x, 0, -y)
        if (d3) { a.location = [num(o.x) * 100, num(o.z) * 100, num(o.y) * 100]; a.rotation = [num(o.rx), -num(o.ry), -num(o.rz)]; a.scale = [num(o.w, 1), num(o.d, 1), num(o.h, 1)]; if (a.kind === 'light' && a.light !== 'point') { const dx = -a.location[0], dy = -a.location[1], dz = -a.location[2]; a.rotation = [Math.atan2(dz, Math.hypot(dx, dy)) * 180 / Math.PI, Math.atan2(dy, dx) * 180 / Math.PI, 0]; } } else { a.location = [num(o.x), num(o.order), -num(o.y)]; a.rotation = [0, 0, -num(o.rot)]; a.scale = [num(o.w, 80) / 100, 0.05, num(o.h, 80) / 100]; }
        actors.push(a);
      }
      const lv = { name, dimension: sc.dim || '2d', background: rgba(sc.bg, 1), actors };
      if (d3) {
        const c3 = sc.camera3d || {}, cp = c3.pos || { x: 0, y: 2, z: 10 }, tg = c3.target || { x: 0, y: 1, z: 0 }, camObj = (sc.objects || []).find((x) => x.type === 'camera'), camA = camObj ? actors[(sc.objects || []).indexOf(camObj)] : null, folO = c3.follow ? (sc.objects || []).find((x) => x.id === c3.follow || x.name === c3.follow) : null, folA = folO ? actors[(sc.objects || []).indexOf(folO)] : null;
        lv.camera = { actor: camA ? camA.name : '', location: [num(cp.x) * 100, num(cp.z) * 100, num(cp.y) * 100], fov: num(c3.fov, 60), mode: ['fixed', 'fps', 'follow', 'orbit'].includes(c3.mode) ? c3.mode : 'fixed', distance: num(c3.distance, 8), height: num(c3.height, 3), eye: num(c3.eye, 1.6), lerp: num(c3.lerp, 0.1), yaw: num(c3.yaw, 0), pitch: num(c3.pitch, 0), follow: folA ? folA.name : '', useTarget: !camA, target: [num(tg.x), num(tg.y), num(tg.z)] };
      }
      levels.push(lv);
    }
    files.push({ path: 'Vextra/levels.json', data: JSON.stringify({ game: title, levels }, null, 1) });
    files.push({ path: 'Vextra/import_vextra.py', data: `# Run inside the Unreal Editor: Tools > Execute Python Script… (enable the "Python Editor Script Plugin").\n# Spawns every Vextra object into a new level per scene using engine basic shapes.\nimport json, os, unreal\n\nHERE = os.path.dirname(os.path.abspath(__file__))\nDATA = json.load(open(os.path.join(HERE, "levels.json"), encoding="utf-8"))\nSHAPES = {"cube": "Cube", "sphere": "Sphere", "cylinder": "Cylinder", "cone": "Cone", "plane": "Plane", "torus": "Sphere", "capsule": "Cylinder", "pyramid": "Cone", "ramp": "Cube"}\nles = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)\n\ndef import_model(rel):\n    task = unreal.AssetImportTask()\n    task.set_editor_property("filename", os.path.join(HERE, rel)); task.set_editor_property("destination_path", "/Game/Vextra/Models")\n    task.set_editor_property("automated", True); task.set_editor_property("save", True); task.set_editor_property("replace_existing", True)\n    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])\n    for p in task.get_editor_property("imported_object_paths"):\n        obj = unreal.load_asset(p)\n        if isinstance(obj, (unreal.StaticMesh, unreal.SkeletalMesh)): return obj\n    return None\n\ndef spawn_model(a, loc, rot):\n    mesh = import_model(a["file"]) if a.get("file") else None\n    if mesh is None: return eas.spawn_actor_from_class(unreal.Actor, loc, rot)\n    ext = mesh.get_bounds().box_extent; m = max(ext.x, ext.y, ext.z) * 2.0 or 1.0\n    sk = isinstance(mesh, unreal.SkeletalMesh)\n    actor = eas.spawn_actor_from_class(unreal.SkeletalMeshActor if sk else unreal.StaticMeshActor, loc, rot)\n    if sk: actor.skeletal_mesh_component.set_skeletal_mesh_asset(mesh)\n    else: actor.static_mesh_component.set_static_mesh(mesh)\n    k = [v * 100.0 / m for v in a["scale"]]\n    actor.set_actor_scale3d(unreal.Vector(*k))\n    o = mesh.get_bounds().origin\n    actor.set_actor_location(unreal.Vector(loc.x - o.x * k[0], loc.y - o.y * k[1], loc.z - o.z * k[2]), False, False)\n    return actor\neas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)\n\nfor lv in DATA["levels"]:\n    les.new_level("/Game/Vextra/" + lv["name"])\n    for a in lv["actors"]:\n        loc = unreal.Vector(*a["location"]); rot = unreal.Rotator(roll=a["rotation"][2], pitch=a["rotation"][0], yaw=a["rotation"][1])\n        kind = a["kind"]\n        if kind == "model":\n            actor = spawn_model(a, loc, rot)\n        elif kind == "mesh":\n            actor = eas.spawn_actor_from_class(unreal.StaticMeshActor, loc, rot)\n            comp = actor.static_mesh_component\n            comp.set_static_mesh(unreal.load_asset("/Engine/BasicShapes/" + SHAPES.get(a["mesh"], "Cube")))\n            actor.set_actor_scale3d(unreal.Vector(*a["scale"]))\n        elif kind == "light":\n            actor = eas.spawn_actor_from_class(unreal.PointLight, loc, rot)\n        elif kind == "camera":\n            actor = eas.spawn_actor_from_class(unreal.CameraActor, loc, rot)\n        elif kind == "text":\n            actor = eas.spawn_actor_from_class(unreal.TextRenderActor, loc, rot)\n            actor.text_render.set_editor_property("text", a["text"])\n        else:\n            actor = eas.spawn_actor_from_class(unreal.Actor, loc, rot)\n        actor.set_actor_label(a["name"])\n        actor.set_actor_hidden_in_game(not a["visible"])\n        actor.tags = [unreal.Name("vextra:" + a["vextraType"]), unreal.Name("vx:" + a["name"])] + [unreal.Name(t) for t in a.get("tags", [])]\n    les.save_current_level()\nprint("Vextra import finished: %d level(s)" % len(DATA["levels"]))\n` });
    files.push({ path: 'Vextra/data/vextra-game.json', data: JSON.stringify(project) });
    files.push(...(VX.engineRuntime ? VX.engineRuntime.cpp(project) : []), animationsJson(project), ...ass0.files); files.push({ path: 'Vextra/Source/Behaviours.txt', data: 'Vextra Studio behaviours → C++ report. Each behaviour is a UActorComponent (header + source). Copy this Source folder into your C++ project module, compile, then add the components to the actors listed in levels.json ("components").\n\n' + reportOf(tr) + '\n' });
    files.push({ path: 'README.txt', data: readme('Unreal Engine 5.9', 'Unreal cannot read hand-written .uasset/.umap files, so this export is a level description (Vextra/levels.json) plus a Python importer. Steps: create a project, enable Plugins > "Python Editor Script Plugin", copy the Vextra folder somewhere on disk, then Tools > Execute Python Script… and choose Vextra/import_vextra.py. It builds one level per scene under /Game/Vextra/. Extracted sprites/sounds/models are in Vextra/assets/ – import them with the content browser. Units: 3D metres ×100 = cm; 2D pixels = cm in a side-on (X/Z) layout. Colours are in levels.json; assign materials yourself. 3D models are exported as .glb in Vextra/assets/models – drag them into the Content Browser (Interchange imports glTF). Behaviours are C++ UActorComponent classes in Vextra/Source. To play the game: (1) copy Vextra/Source into the module of your C++ project and add "Json" to PublicDependencyModuleNames in its .Build.cs, then compile; (2) copy levels.json into <Project>/Content/Vextra/ (and add that folder to Project Settings > Packaging > Additional Non-Asset Directories to Copy); (3) run import_vextra.py. When a level starts, the UVxWorld subsystem attaches the translated behaviours, the physics body (gravity, ground and wall checks) and the camera rig (first person / follow / orbit + mouse look) to the actors by itself. Model animations: the glTF importer creates the clips; the Animation block plays them by name (they must be loaded). Sounds are looked up at /Game/Vextra/Sounds. Written for 5.9 against the engine API, NOT compiled by Vextra Studio.\n\n' + reportOf(tr)) });
    return { files, name: safe(title) + '-unreal.zip' };
  }

  /* ---------- desktop play bundles ---------- */
  async function desktop(project, os) {
    const html = await VX.gameExport.toHTML(project), title = titleOf(project), id = safe(title, 'game'), files = [];
    const note = 'This is a play bundle, not a compiled native program: it opens your game in a Chromium-based browser window without the address bar (Edge, Chrome, Chromium or Brave), or in your default browser if none is found. To ship a true native app, wrap game.html with Tauri or Electron.\n';
    if (os === 'windows') {
      files.push({ path: id + '/game.html', data: html }, { path: id + '/Play ' + id + '.bat', data: `@echo off\r\nsetlocal DisableDelayedExpansion\r\nset "F=%~dp0game.html"\r\nset "U=file:///%F:\\=/%"\r\nset "D=%LocalAppData%\\Vextra\\${id}"\r\ncall :try "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" && exit /b 0\r\ncall :try "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" && exit /b 0\r\ncall :try "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" && exit /b 0\r\ncall :try "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" && exit /b 0\r\ncall :try "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" && exit /b 0\r\ncall :try "%ProgramFiles%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe" && exit /b 0\r\nstart "" "%F%"\r\nexit /b 0\r\n\r\n:try\r\nif not exist "%~1" exit /b 1\r\nstart "" "%~1" --app="%U%" --user-data-dir="%D%"\r\nexit /b 0\r\n` }, { path: id + '/README.txt', data: note + '\nDouble-click "Play ' + id + '.bat".\n' });
    } else if (os === 'linux') {
      files.push({ path: id + '/game.html', data: html }, { path: id + '/play.sh', mode: 0o755, data: `#!/bin/sh\nDIR="$(cd "$(dirname "$0")" && pwd)"\nU="file://$DIR/game.html"\nfor b in microsoft-edge google-chrome google-chrome-stable chromium chromium-browser brave-browser; do\n  if command -v "$b" >/dev/null 2>&1; then exec "$b" --app="$U" --user-data-dir="$HOME/.config/vextra-${id}"; fi\ndone\nexec xdg-open "$DIR/game.html"\n` }, { path: id + '/' + id + '.desktop', mode: 0o755, data: `[Desktop Entry]\nType=Application\nName=${title.replace(/[\r\n]/g, ' ')}\nExec=sh -c 'cd "$(dirname "%k")" && ./play.sh'\nTerminal=false\nCategories=Game;\n` }, { path: id + '/README.txt', data: note + '\nRun ./play.sh (chmod +x play.sh if your unzip tool dropped the permission).\n' });
    } else {
      const app = id + '.app/Contents/';
      files.push({ path: app + 'Resources/game.html', data: html }, { path: app + 'MacOS/' + id, mode: 0o755, data: `#!/bin/sh\nDIR="$(cd "$(dirname "$0")/../Resources" && pwd)"\nU="file://$DIR/game.html"\nfor app in "Microsoft Edge" "Google Chrome" "Chromium" "Brave Browser"; do\n  P="/Applications/$app.app/Contents/MacOS/$app"\n  if [ -x "$P" ]; then exec "$P" --app="$U" --user-data-dir="$HOME/Library/Application Support/Vextra/${id}"; fi\ndone\nexec open "$DIR/game.html"\n` }, { path: app + 'Info.plist', data: `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>CFBundleName</key><string>${esc(title)}</string><key>CFBundleExecutable</key><string>${id}</string><key>CFBundleIdentifier</key><string>studio.vextra.game.${id.toLowerCase().replace(/_/g, '-')}</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1.0</string></dict></plist>\n` }, { path: 'README.txt', data: note + '\nUnzip, then right-click the .app → Open the first time (it is not signed or notarized).\n' });
    }
    return { files, name: id + '-' + os + '.zip' };
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const TARGETS = [
    { id: 'godot', label: 'Godot 4.8', icon: '🤖', about: 'A real Godot 4.8 project: one .tscn scene per Vextra scene (2D polygons, labels, sprites; 3D meshes, lights, cameras), extracted assets, and your blocks translated to GDScript.', make: godot },
    { id: 'unity', label: 'Unity 6', icon: '🎲', about: 'Unity 6 scene files (.unity YAML) with GameObjects, your blocks translated to C# MonoBehaviours, and extracted assets. Copy into a Unity project.', make: unity },
    { id: 'unreal', label: 'Unreal Engine 5.9', icon: '🎮', about: 'A level description (JSON) with a Python importer for the Unreal Editor, plus your blocks translated to C++ actor components. (Unreal cannot load hand-made .uasset files.)', make: unreal },
    { id: 'windows', label: 'Windows', icon: '🪟', about: 'A play bundle: game.html + a .bat launcher that opens it as an app window. Not a compiled .exe.', make: (p) => desktop(p, 'windows') },
    { id: 'linux', label: 'Linux', icon: '🐧', about: 'A play bundle: game.html + play.sh + .desktop launcher. Not a compiled binary.', make: (p) => desktop(p, 'linux') },
    { id: 'macos', label: 'macOS', icon: '🍎', about: 'A play bundle shaped like a .app (unsigned): opens the game as an app window. Not a compiled binary.', make: (p) => desktop(p, 'macos') }
  ];
  async function build(id, project) { const t = TARGETS.find((x) => x.id === id); if (!t) throw new Error('Unknown export target.'); const prepared = VX.glbBake ? await VX.glbBake.prepare(project) : VX.clone(project), r = await t.make(prepared); return { blob: zip(r.files), name: r.name, count: r.files.length }; }
  /** the Export window (tabs: one per target) */
  function open(project) {
    const { h } = VX; const body = h('div', { class: 'xp' }), sel = { id: TARGETS[0].id };
    const status = h('div', { class: 'ask-hint', role: 'status' }, '');
    const draw = () => {
      body.textContent = '';
      const tabs = h('div', { class: 'xp-tabs', role: 'tablist' }, TARGETS.map((t) => h('button', { type: 'button', role: 'tab', class: 'btn sm' + (sel.id === t.id ? ' on' : ''), 'aria-selected': String(sel.id === t.id), onclick: () => { sel.id = t.id; status.textContent = ''; draw(); } }, (VX.engineLogos && VX.engineLogos.logo(t.id, 16)) || t.icon, ' ' + t.label)));
      const t = TARGETS.find((x) => x.id === sel.id);
      const go = h('button', { type: 'button', class: 'btn primary', onclick: async () => { go.disabled = true; status.textContent = 'Building…'; try { await new Promise((r) => setTimeout(r, 20)); const r = await build(t.id, project); const where = await VX.saveFile(r.name, r.blob, { label: 'ZIP archive' }); status.textContent = where ? 'Saved ' + r.name + ' (' + r.count + ' files).' : ''; } catch (e) { status.textContent = 'Could not export: ' + (e && e.message || 'error'); } go.disabled = false; } }, 'Export for ' + t.label + ' (.zip)');
      body.append(tabs, h('p', { style: 'margin:12px 0' }, t.about), go, status);
    };
    draw(); VX.ui.modal({ title: 'Export', size: 'medium', body });
  }
  VX.engineExport = { TARGETS, build, open, _zip: zip, _crc32: crc32 };
})();
