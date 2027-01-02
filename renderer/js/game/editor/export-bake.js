/* Vextra Studio – bakes 3D objects that have no ready-made file (voxel builds, primitive-group builds, OBJ models, plugin object types) into .glb files
 * so the Godot / Unity / Unreal exports contain the real geometry and colours instead of a grey placeholder box.
 *   VX.glbBake.toGlb(T, root)                   three.js Object3D → Uint8Array (binary glTF 2.0: positions, normals, UVs, vertex colours, PBR colours)
 *   VX.glbBake.prepare(project) → Promise<project>  returns a copy where every such object became a "model" object that points at a generated .glb asset
 *   VX.glbBake.glbBounds(bytes)                 POSITION min/max of a .glb (used to normalise imported models the way the game does) */
(function () {
  const pad4 = (n) => (n + 3) & ~3;

  function toGlb(T, root) {
    root.updateMatrixWorld(true); const inv = new T.Matrix4().copy(root.matrixWorld).invert();
    const bins = [], views = [], accs = [], meshes = [], mats = [], nodes = [], matIndex = new Map(); let binLen = 0;
    const addBuf = (typed, target) => { const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength), off = pad4(binLen); bins.push({ off, bytes }); binLen = off + bytes.length; views.push({ buffer: 0, byteOffset: off, byteLength: bytes.length, ...(target ? { target } : {}) }); return views.length - 1; };
    const addAcc = (typed, type, comp, count, target, minmax) => { const a = { bufferView: addBuf(typed, target), componentType: comp, count, type }; if (minmax) { a.min = minmax[0]; a.max = minmax[1]; } accs.push(a); return accs.length - 1; };
    const material = (m) => {
      if (!m) return undefined; const key = m.uuid; if (matIndex.has(key)) return matIndex.get(key);
      const c = m.color || { r: 0.8, g: 0.8, b: 0.8 }, op = m.opacity == null ? 1 : m.opacity, e = m.emissive || { r: 0, g: 0, b: 0 };
      const gm = { name: m.name || 'material', pbrMetallicRoughness: { baseColorFactor: [c.r, c.g, c.b, op], metallicFactor: Math.min(1, Math.max(0, m.metalness == null ? 0 : m.metalness)), roughnessFactor: Math.min(1, Math.max(0, m.roughness == null ? 0.8 : m.roughness)) } };
      if (e.r + e.g + e.b > 0) gm.emissiveFactor = [e.r * (m.emissiveIntensity == null ? 1 : m.emissiveIntensity), e.g * (m.emissiveIntensity == null ? 1 : m.emissiveIntensity), e.b * (m.emissiveIntensity == null ? 1 : m.emissiveIntensity)].map((v) => Math.min(1, v));
      if (op < 1 || m.transparent) gm.alphaMode = 'BLEND'; if (m.side === T.DoubleSide) gm.doubleSided = true;
      mats.push(gm); matIndex.set(key, mats.length - 1); return mats.length - 1;
    };
    const attr = (a, size) => { const out = new Float32Array(a.count * size); for (let i = 0; i < a.count; i++) { out[i * size] = a.getX(i); if (size > 1) out[i * size + 1] = a.getY(i); if (size > 2) out[i * size + 2] = a.getZ(i); if (size > 3) out[i * size + 3] = a.itemSize > 3 ? a.getW(i) : 1; } return out; };
    const children = [];
    root.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || o.visible === false) return;
      const g = o.geometry; if (!g.attributes.normal) g.computeVertexNormals();
      const P = g.attributes.position, pos = attr(P, 3), prim = { attributes: {} }; const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30];
      for (let i = 0; i < P.count; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i * 3 + k]); mx[k] = Math.max(mx[k], pos[i * 3 + k]); }
      prim.attributes.POSITION = addAcc(pos, 'VEC3', 5126, P.count, 34962, [mn, mx]); prim.attributes.NORMAL = addAcc(attr(g.attributes.normal, 3), 'VEC3', 5126, P.count, 34962);
      if (g.attributes.uv) prim.attributes.TEXCOORD_0 = addAcc(attr(g.attributes.uv, 2), 'VEC2', 5126, P.count, 34962);
      const vc = g.attributes.color; if (vc && (!o.material || o.material.vertexColors !== false)) { const n = vc.itemSize > 3 ? 4 : 3; prim.attributes.COLOR_0 = addAcc(attr(vc, n), n === 4 ? 'VEC4' : 'VEC3', 5126, P.count, 34962); }
      if (g.index) { const ix = g.index, arr = new Uint32Array(ix.count); for (let i = 0; i < ix.count; i++) arr[i] = ix.getX(i); prim.indices = addAcc(arr, 'SCALAR', 5125, ix.count, 34963); }
      const m = Array.isArray(o.material) ? o.material[0] : o.material; const mi = material(m); if (mi !== undefined) prim.material = mi;
      meshes.push({ name: o.name || 'mesh', primitives: [prim] });
      const mat = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld); nodes.push({ name: o.name || 'mesh' + meshes.length, mesh: meshes.length - 1, matrix: mat.elements.map((v) => (Math.abs(v) < 1e-9 ? 0 : v)) }); children.push(nodes.length - 1);
    });
    if (!meshes.length) return null;
    nodes.push({ name: 'Root', children }); const json = { asset: { version: '2.0', generator: 'Vextra Studio' }, scene: 0, scenes: [{ nodes: [nodes.length - 1] }], nodes, meshes, materials: mats, accessors: accs, bufferViews: views, buffers: [{ byteLength: pad4(binLen) }] };
    if (!mats.length) delete json.materials;
    const js = new TextEncoder().encode(JSON.stringify(json)), jl = pad4(js.length), bl = pad4(binLen), total = 12 + 8 + jl + 8 + bl, out = new Uint8Array(total), dv = new DataView(out.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true); dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true); out.set(js, 20); out.fill(0x20, 20 + js.length, 20 + jl);
    const b0 = 20 + jl; dv.setUint32(b0, bl, true); dv.setUint32(b0 + 4, 0x004e4942, true); for (const b of bins) out.set(b.bytes, b0 + 8 + b.off); return out;
  }

  /** POSITION bounds of a .glb (all meshes, node transforms ignored) – enough to reproduce "fit into a unit cube" */
  /** names of the animation clips stored inside a .glb */
  function glbClips(bytes) {
    try { const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (dv.getUint32(0, true) !== 0x46546c67) return []; const jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl))); return (json.animations || []).map((a, i) => String(a.name || 'clip ' + (i + 1))); } catch (e) { return []; }
  }
  function glbBounds(bytes) {
    try {
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (dv.getUint32(0, true) !== 0x46546c67) return null; const jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl)));
      const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30]; let any = false;
      for (const m of json.meshes || []) for (const p of m.primitives || []) { const a = json.accessors && json.accessors[p.attributes && p.attributes.POSITION]; if (!a || !a.min || !a.max) continue; any = true; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], a.min[k]); mx[k] = Math.max(mx[k], a.max[k]); } }
      return any ? { min: mn, max: mx } : null;
    } catch (e) { return null; }
  }

  const toDataUrl = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return 'data:model/gltf-binary;base64,' + btoa(s); };
  const SIMPLE = new Set(['cube', 'sphere', 'cylinder', 'cone', 'plane', 'torus', 'capsule', 'pyramid', 'ramp', 'light', 'camera', 'empty', 'text', 'particles']);
  async function ensureThree() {
    if (window.THREE) return window.THREE;
    const url = new URL('vendor/three/three.module.min.js', document.baseURI).href; window.THREE = await import(url); return window.THREE;
  }

  /** Godot cannot read Draco / Meshopt-compressed .glb files: list what a model needs so it can be decoded (static pose) and re-saved */
  function needsDecode(as) {
    try { const d = String(as.data || ''), i = d.indexOf(','), bin = atob(d.slice(i + 1, i + 1 + 12000)), bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0)), jl = new DataView(bytes.buffer).getUint32(12, true); const txt = bin.slice(20, 20 + Math.min(jl, bin.length - 20)); return /KHR_draco_mesh_compression|EXT_meshopt_compression/.test(txt); } catch (e) { return false; }
  }
  /** the loaded (decoded) scene of a model asset, fitted into a unit cube like the game does */
  async function decodedRoot(T, as, fallback) {
    const ent = window.VXRT.glbLoad && window.VXRT.glbLoad(as); if (!ent) return fallback; if (ent.promise) await ent.promise.catch(() => {}); if (!ent.ready || !ent.scene) return fallback;
    const K = window.VXGLTF, clone = K && K.SkeletonUtils ? K.SkeletonUtils.clone(ent.scene) : ent.scene.clone(true); clone.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(clone), sz = new T.Vector3(), ct = new T.Vector3(); box.getSize(sz); box.getCenter(ct); const k = 1 / Math.max(sz.x, sz.y, sz.z, 1e-6), holder = new T.Group(), wrap = new T.Group();
    clone.position.sub(ct); holder.add(clone); holder.scale.setScalar(k); wrap.add(holder); return wrap;
  }

  /** re-saves a decoded model WITH its skeleton and animation clips (three's own glTF exporter); null when the exporter is not available */
  function skinnedGlb(root, clips) {
    const K = window.VXGLTF; if (!K || !K.GLTFExporter) return Promise.resolve(null);
    return new Promise((res) => { try { new K.GLTFExporter().parse(root, (buf) => res(buf instanceof ArrayBuffer ? new Uint8Array(buf) : null), () => res(null), { binary: true, animations: clips, onlyVisible: false, trs: true }); } catch (e) { res(null); } });
  }

  async function prepare(project) {
    const out = VX.clone(project), VXRT = window.VXRT; out._bake = { baked: 0, skipped: [] };
    if (!VXRT || !VXRT.build3D) return out;
    const has3d = (out.scenes || []).some((s) => s.dim === '3d'); if (!has3d) return out;
    let T; try { T = await ensureThree(); } catch (e) { out._bake.skipped.push('three.js could not be loaded: ' + e.message); return out; }
    const A = out.assets = out.assets || {}; A.models = A.models || {}; const cache = new Map(), env = { assets: A, data: { assets: A }, tex3d: new Map(), onImageLoad() {} };
    for (const sc of out.scenes) {
      if (sc.dim !== '3d') continue;
      for (const o of sc.objects || []) {
        const p = o.props || {}, as = o.type === 'model' ? (A.models[p.model] || null) : null;
        const custom = !SIMPLE.has(o.type) && o.type !== 'model' && VXRT.objectTypes && VXRT.objectTypes[o.type] && VXRT.objectTypes[o.type].build;
        const draco = o.type === 'model' && as && (as.kind === 'glb') && needsDecode(as);
        const needs = (o.type === 'model' && as && as.kind !== 'glb' && as.kind !== 'gltf') || custom || draco; if (!needs) continue;
        try {
          const probe = Object.assign({}, o, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, w: 1, h: 1, d: 1 }), key = JSON.stringify([o.type, p, o.color, o.alpha, o.material, o.matAsset, as && as.name, as && (as.kind + ':' + ((as.voxels || as.parts || []).length) + ':' + (as.text || '').length)]);
          let id = cache.get(key);
          if (!id) {
            let root = VXRT.build3D(T, probe, env), clips = null; if (draco) { const ent = window.VXRT.glbLoad && window.VXRT.glbLoad(as); root = await decodedRoot(T, as, root); clips = ent && ent.animations && ent.animations.length ? ent.animations : null; }
            let glb = null; if (draco && clips) glb = await skinnedGlb(root, clips); if (!glb) glb = toGlb(T, root); if (!glb) { out._bake.skipped.push((o.name || o.type) + ': nothing to draw'); continue; }
            id = '_bake_' + (cache.size + 1); cache.set(key, id); A.models[id] = { kind: 'glb', name: (o.name || (as && as.name) || o.type) + '', data: toDataUrl(glb), baked: true }; out._bake.baked++;
          }
          if (as && draco) (out._bake.drop = out._bake.drop || new Set()).add(p.model);
          o.type = 'model'; o.props = Object.assign({}, p, { model: id, baked: true });
        } catch (e) { out._bake.skipped.push((o.name || o.type) + ': ' + e.message); }
      }
    }
    if (out._bake.drop) { const still = new Set(); for (const sc of out.scenes) for (const o of sc.objects || []) if (o.type === 'model' && o.props && o.props.model) still.add(o.props.model); for (const id of out._bake.drop) if (!still.has(id)) delete A.models[id]; delete out._bake.drop; }
    return out;
  }

  window.VX = window.VX || {}; VX.glbBake = { toGlb, prepare, glbBounds, glbClips };
  if (typeof module !== 'undefined' && module.exports) module.exports = VX.glbBake;
})();
