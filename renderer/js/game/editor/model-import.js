/* Vextra – model importer for other tools. Reads FBX (Mixamo, Maya, 3ds Max, Cinema 4D, Blender…), Collada (.dae), STL, PLY and 3MF with three.js' loaders
 * and converts the result to a game-ready .glb (skeleton, skin, animations and embedded textures are kept). The readers live in vendor/three/import-kit.min.js
 * and are loaded only when you import such a file – they are never part of an exported game. */
(function () {
  const EXTS = ['fbx', 'dae', 'stl', 'ply', '3mf'];
  const IMG = /\.(png|jpe?g|webp|gif|bmp|tga|tiff?)$/i, base = (n) => String(n || '').replace(/\\/g, '/').split('/').pop().toLowerCase();
  let kitPromise = null;
  const kit = () => window.VXIMPORT ? Promise.resolve(window.VXIMPORT) : (kitPromise ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/three/import-kit.min.js'; s.onload = () => (window.VXIMPORT ? res(window.VXIMPORT) : rej(new Error('import kit missing'))); s.onerror = () => rej(new Error('Could not load the model importer (vendor/three/import-kit.min.js) – run "npm run vendor"')); document.head.append(s); }));
  const toDataURL = (buf) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(new Blob([buf], { type: 'model/gltf-binary' })); });
  const ext = (name) => (/\.([a-z0-9]+)$/i.exec(name) || [])[1]?.toLowerCase() || '';

  /** Reads a file of another 3D format and returns { name, glb: ArrayBuffer, data: 'data:…' (data URL), info: { meshes, bones, clips } }. */
  async function convert(file) {
    const T = window.THREE, K = await kit(), e = ext(file.name); if (!EXTS.includes(e)) throw new Error('unsupported 3D format .' + e);
    let obj, animations = [];
    if (e === 'fbx') { obj = new K.FBXLoader().parse(await file.arrayBuffer(), ''); animations = obj.animations || []; }
    else if (e === 'dae') { const r = new K.ColladaLoader().parse(await file.text(), ''); obj = r.scene; animations = r.animations || []; }
    else if (e === '3mf') { obj = new K.ThreeMFLoader().parse(await file.arrayBuffer()); animations = obj.animations || []; }
    else {
      const geo = e === 'stl' ? new K.STLLoader().parse(await file.arrayBuffer()) : new K.PLYLoader().parse(await file.arrayBuffer());
      if (!geo.getAttribute('normal')) geo.computeVertexNormals();
      const hasColor = !!geo.getAttribute('color'), mat = new T.MeshStandardMaterial({ color: hasColor ? 0xffffff : 0xb8c4d9, vertexColors: hasColor, roughness: 0.6, metalness: 0.1 });
      obj = new T.Group(); obj.add(geo.index || geo.getAttribute('position').count >= 3 ? new T.Mesh(geo, mat) : new T.Points(geo, new T.PointsMaterial({ size: 0.02 })));
    }
    if (!obj) throw new Error('the file contains no model');
    let meshes = 0, bones = 0; obj.traverse((c) => { if (c.isMesh || c.isSkinnedMesh) meshes++; if (c.isBone) bones++; });
    if (!meshes) throw new Error('the file contains no meshes');
    /* textures that point to files next to the original (not embedded) cannot be read – drop them instead of failing, the material keeps its colour */
    let dropped = 0; obj.traverse((c) => { for (const m of [].concat(c.material || [])) for (const k of Object.keys(m)) { const tx = m[k]; if (tx && tx.isTexture) { const im = tx.image, ok = im && (im.width || im.videoWidth || im.naturalWidth) > 0 && im.complete !== false; if (!ok) { m[k] = null; m.needsUpdate = true; dropped++; } } } });
    animations = animations.filter((a) => a.duration > 0);
    const glb = await new K.GLTFExporter().parseAsync(obj, { binary: true, animations, onlyVisible: false, maxTextureSize: 1024 });
    if (!(glb instanceof ArrayBuffer)) throw new Error('conversion failed');
    return { name: file.name.replace(/\.[^.]+$/, ''), glb, data: await toDataURL(glb), info: { meshes, bones, clips: animations.length, droppedTextures: dropped } };
  }

  /** Minimal zip reader (stored + deflate) → [{ name, blob }] – for a .zip holding an .obj with its .mtl and textures. Limits keep a bad archive harmless. */
  async function unzip(file) {
    if (typeof DecompressionStream === 'undefined') throw new Error('this browser cannot open .zip files – select the .obj, .mtl and texture files together instead');
    const buf = await file.arrayBuffer(), u = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder(), out = []; let p = 0, total = 0;
    while (p + 30 < u.length && dv.getUint32(p, true) === 0x04034b50) {
      const fl = dv.getUint16(p + 6, true), method = dv.getUint16(p + 8, true), csz = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), el = dv.getUint16(p + 28, true), name = dec.decode(u.subarray(p + 30, p + 30 + nl)), ds = p + 30 + nl + el;
      if (fl & 8) throw new Error('this zip layout is not supported – select the files directly instead');
      const raw = u.subarray(ds, ds + csz); p = ds + csz; if (/\/$/.test(name) || !/\.(obj|mtl|png|jpe?g|webp|gif|bmp)$/i.test(name)) continue;
      let data = raw; if (method === 8) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); else if (method !== 0) continue;
      total += data.length; if (total > 200e6 || out.length > 300) throw new Error('that zip is too large'); out.push({ name, blob: new Blob([data]) });
    }
    return out;
  }
  const wrap = (blob, name) => { const f = blob instanceof File ? blob : new File([blob], name); return f; };

  /** OBJ with its .mtl and texture images → glb with materials and embedded textures. `side` = files picked next to it (.mtl, images). */
  async function convertObj(file, side) {
    const T = window.THREE, K = await kit(), text = await file.text(), maps = new Map(); let mtlText = '';
    const mm = /^\s*mtllib\s+(.+?)\s*$/m.exec(text), want = mm ? base(mm[1]) : '';
    const mtlFile = side.find((f) => base(f.name) === want) || side.find((f) => /\.mtl$/i.test(f.name));
    if (mtlFile) mtlText = await mtlFile.text();
    const urls = []; for (const f of side) if (IMG.test(f.name)) { const u = URL.createObjectURL(f); urls.push(u); maps.set(base(f.name), u); }
    try {
      const mgr = new T.LoadingManager(); let started = 0, finished = 0, wake = null; mgr.setURLModifier((u) => maps.get(base(decodeURIComponent(String(u).split('?')[0]))) || u);
      mgr.onStart = () => { started++; }; mgr.onLoad = () => { finished++; if (wake) wake(); };
      let mats = null; if (mtlText) { mats = new K.MTLLoader(mgr).parse(mtlText, ''); mats.preload(); }
      const obj = new K.OBJLoader(mgr); if (mats) obj.setMaterials(mats); const g = obj.parse(text);
      if (started && !finished) await new Promise((res) => { wake = res; setTimeout(res, 20000); });
      await new Promise((r) => setTimeout(r, 50));
      const sRGB = T.SRGBColorSpace; g.traverse((c) => { for (const m of [].concat(c.material || [])) { if (m.map && sRGB) m.map.colorSpace = sRGB; if (m.emissiveMap && sRGB) m.emissiveMap.colorSpace = sRGB; m.side = T.DoubleSide; if (c.geometry && !c.geometry.getAttribute('normal')) c.geometry.computeVertexNormals(); } });
      return await finish(g, [], file, { usedMtl: !!mtlFile, wanted: mm ? mm[1] : '' });
    } finally { for (const u of urls) URL.revokeObjectURL(u); }
  }
  async function finish(obj, animations, file, extra) {
    const K = await kit(); let meshes = 0, bones = 0; obj.traverse((c) => { if (c.isMesh || c.isSkinnedMesh) meshes++; if (c.isBone) bones++; }); if (!meshes) throw new Error('the file contains no meshes');
    let dropped = 0, textured = 0; obj.traverse((c) => { for (const m of [].concat(c.material || [])) for (const k of Object.keys(m)) { const tx = m[k]; if (tx && tx.isTexture) { const im = tx.image, ok = im && (im.width || im.videoWidth || im.naturalWidth) > 0 && im.complete !== false; if (!ok) { m[k] = null; m.needsUpdate = true; dropped++; } else textured++; } } });
    const glb = await new K.GLTFExporter().parseAsync(obj, { binary: true, animations, onlyVisible: false, maxTextureSize: 1024 });
    if (!(glb instanceof ArrayBuffer)) throw new Error('conversion failed');
    return { name: file.name.replace(/\.[^.]+$/, ''), glb, data: await toDataURL(glb), info: Object.assign({ meshes, bones, clips: animations.length, droppedTextures: dropped, textures: textured }, extra || {}) };
  }
  /** Turns a three.js object (a voxel / OBJ model of the project, say) into a .glb ArrayBuffer – used to send those models to Blender. */
  async function toGLB(obj, animations) {
    const K = await kit(), glb = await new K.GLTFExporter().parseAsync(obj, { binary: true, animations: animations || [], onlyVisible: false, maxTextureSize: 1024 });
    if (!(glb instanceof ArrayBuffer)) throw new Error('conversion failed'); return glb;
  }
  VX.modelImport = { exts: EXTS, convert, convertObj, unzip, toGLB, isImage: (n) => IMG.test(n) };
})();
