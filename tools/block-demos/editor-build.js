#!/usr/bin/env node
/* Records block demo clips in the REAL block editor: the block is picked from the palette, dropped on the canvas, its settings are typed into the
   Block settings panel, the wires are dragged between ports, and then the game is run in the Play tab. Subtitles are burned into the picture and also
   written as a .vtt file next to each clip.

     cd renderer && python3 -m http.server 8801 &            # or: node scripts/dev-server.js  (then VX_URL=http://localhost:5173/)
     node tools/block-demos/editor-build.js                  # all blocks   (or: editor-build.js keyboard timer …)

   Needs Playwright (PW=/path/to/playwright) and ffmpeg. Recipes (recipes-*.js) are shared with build.js; only the way they are shown differs. */
const { chromium } = require(process.env.PW || '/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'renderer/docs/clips'), TMP = '/tmp/clips-raw-ed', URL = process.env.VX_URL || 'http://localhost:8801/';
const VW = 1180, VH = 664, OUTW = +process.env.CLIP_W || 720;
const PLUGIN_CODE = fs.readFileSync(path.join(ROOT, 'plugins/block-extras/block-extras.js'), 'utf8');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });

const OVERLAY = () => {
  const st = document.createElement('style'); st.textContent = '#clip-sub.top{bottom:auto!important;top:5px!important;max-height:80px;overflow:hidden;padding:5px 14px!important;font-size:15px!important}#clip-sub.top small{font-size:12px!important;margin-top:0!important}#clip-sub{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483600;max-width:92%;padding:9px 18px;border-radius:10px;background:rgba(8,12,24,.92);color:#fff;font:600 19px/1.3 system-ui,sans-serif;text-align:center;box-shadow:0 4px 20px #000a;pointer-events:none}#clip-sub small{display:block;font-weight:400;font-size:14px;color:#aab8d6;margin-top:2px}#clip-cur{position:fixed;z-index:2147483601;width:22px;height:22px;pointer-events:none;left:0;top:0;transform:translate(-3px,-2px);filter:drop-shadow(0 1px 2px #000)}#clip-rip{position:fixed;z-index:2147483600;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;border:3px solid #ffd23f;pointer-events:none;animation:clipRip .45s ease-out forwards}@keyframes clipRip{from{opacity:1;transform:scale(.3)}to{opacity:0;transform:scale(1.6)}}.clip-hl{outline:3px solid #ffd23f!important;outline-offset:2px;border-radius:6px}';
  document.head.append(st);
  const sub = document.createElement('div'); sub.id = 'clip-sub'; sub.hidden = true; document.body.append(sub);
  const cur = document.createElement('div'); cur.id = 'clip-cur'; cur.innerHTML = '<svg viewBox="0 0 22 22" width="22" height="22"><path d="M3 2l14 8-6 1.5L8 18z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg>'; document.body.append(cur);
  addEventListener('mousemove', (e) => { cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px'; }, true);
  addEventListener('mousedown', (e) => { const r = document.createElement('div'); r.id = 'clip-rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.append(r); setTimeout(() => r.remove(), 500); }, true);
  window.__top = (on) => sub.classList.toggle('top', !!on); window.__sub = (t, s) => { sub.hidden = !t; sub.innerHTML = ''; if (t) { sub.append(document.createTextNode(t)); if (s) { const m = document.createElement('small'); m.textContent = s; sub.append(m); } } };
};
const vtt = (cues) => 'WEBVTT\n\n' + cues.map((c, i) => { const f = (s) => { const m = Math.floor(s / 60), x = (s - m * 60).toFixed(3).padStart(6, '0'); return '00:' + String(m).padStart(2, '0') + ':' + x; }; return (i + 1) + '\n' + f(c.a) + ' --> ' + f(c.b) + '\n' + c.t + '\n'; }).join('\n');

(async () => {
  let ids = process.argv.slice(2);
  const flags = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
  const br = await chromium.launch({ args: flags });
  const probe = await (await br.newContext({ viewport: { width: VW, height: VH } })).newPage(); await probe.goto(URL); await probe.waitForTimeout(1200);
  await probe.addScriptTag({ path: path.join(__dirname, 'core.js') }); for (const f of fs.readdirSync(__dirname).filter((x) => /^recipes-.*\.js$/.test(x)).sort()) await probe.addScriptTag({ path: path.join(__dirname, f) });
  if (!ids.length) ids = await probe.evaluate(() => Object.keys(window.__demos)); if (process.env.SHARD) { const [k, n] = process.env.SHARD.split('/').map(Number); ids = ids.filter((_, i) => i % n === k); }
  const manifestPath = path.join(OUT, 'manifest.json'), man = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {}; const fails = [], wlist = [];

  for (const id of ids) {
    if (!process.env.FORCE && man[id] && man[id].editor && man[id].kb <= 175 && fs.existsSync(path.join(OUT, id + '.vtt'))) { console.log('skip', id); continue; }
    const dir = path.join(TMP, id); fs.rmSync(dir, { recursive: true, force: true });
    const ctx = await br.newContext({ viewport: { width: VW, height: VH }, recordVideo: { dir, size: { width: VW, height: VH } }, permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write'] });
    try {
      await ctx.addInitScript(() => { window.__pad = { b: [], a: [0, 0, 0, 0] }; navigator.getGamepads = () => [{ id: 'Demo pad', index: 0, connected: true, mapping: 'standard', axes: window.__pad.a, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!window.__pad.b[i], touched: !!window.__pad.b[i], value: window.__pad.b[i] ? 1 : 0 })), timestamp: performance.now() }, null, null, null]; });
      await ctx.addInitScript(() => { const bat = { v: 87 }; const mkChar = (svc, id) => { const L = {}; const c = { writes: [], addEventListener: (t, f) => { L[t] = f; }, removeEventListener: () => {}, readValue: async () => new DataView(Uint8Array.of(id === 'battery_level' ? bat.v : 0).buffer), writeValue: async (d) => { window.__btw = Array.from(d); }, writeValueWithoutResponse: async () => {}, startNotifications: async () => { let bpm = 72; c._t = setInterval(() => { bpm += 3; if (bpm > 96) bpm = 70; L.characteristicvaluechanged && L.characteristicvaluechanged({ target: { value: new DataView(Uint8Array.of(0, bpm).buffer) } }); }, 500); return c; }, stopNotifications: async () => { clearInterval(c._t); } }; return c; }; const dev = { name: 'Demo Band', id: 'demo-1', addEventListener: () => {}, gatt: { connected: false, connect: async () => { dev.gatt.connected = true; return { connected: true, getPrimaryService: async (s) => ({ getCharacteristic: async (c) => mkChar(s, c) }) }; }, disconnect: () => { dev.gatt.connected = false; } } }; Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => dev }, configurable: true }); });
      /* sound for the clips: whatever the game sends to its speakers is also recorded (MediaRecorder) so it can be put into the video afterwards */
      await ctx.addInitScript(() => { try { if (window.top === window) return; const AN = window.AudioNode && AudioNode.prototype; if (!AN || window.__vxTap) return; window.__vxTap = { chunks: [], t0: 0, rec: null }; const orig = AN.connect;
        AN.connect = function (d) { try { const c = this.context; if (d && c && d === c.destination && !c.__tap) { c.__tap = c.createMediaStreamDestination(); const rec = new MediaRecorder(c.__tap.stream, { mimeType: 'audio/webm;codecs=opus' }); rec.ondataavailable = (e) => { if (e.data && e.data.size) window.__vxTap.chunks.push(e.data); }; window.__vxTap.t0 = Date.now(); rec.start(250); window.__vxTap.rec = rec; } if (c && c.__tap && d === c.destination) orig.call(this, c.__tap); } catch { /* sound capture is optional */ } return orig.apply(this, arguments); };
        window.__vxAudioStop = () => new Promise((res) => { const t = window.__vxTap; if (!t.rec) return res(null); t.rec.onstop = async () => { const b = new Blob(t.chunks, { type: 'audio/webm' }); const r = new FileReader(); r.onload = () => res({ t0: t.t0, size: b.size, b64: String(r.result).split(',')[1] || '' }); r.readAsDataURL(b); }; try { t.rec.stop(); } catch { res(null); } }); } catch { /* ignore */ } });
      await ctx.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ zen: 'Keep it logically awesome.' }) }));
      const pg = await ctx.newPage(); const tStart = Date.now(); await pg.goto(URL); await pg.waitForTimeout(1200);
      await pg.addScriptTag({ path: path.join(__dirname, 'core.js') }); for (const f of fs.readdirSync(__dirname).filter((x) => /^recipes-.*\.js$/.test(x)).sort()) await pg.addScriptTag({ path: path.join(__dirname, f) });
      await pg.evaluate((code) => { (window.VXHost || VXHost).plugins_.activate({ manifest: { id: 'block-extras' }, code, disposers: [], contrib: {} }); }, PLUGIN_CODE); /* the plugin blocks (Clamp, Counter, …) are real blocks too */
      /* mount the real editor with the objects already in place and an EMPTY behaviour; keep the finished graph for the script below */
      const plan = await pg.evaluate(async (id) => {
        const m = window.__mk(id), bid = Object.keys(m.project.behaviors)[0], full = JSON.parse(JSON.stringify(m.project.behaviors[bid].graph)); m.project.behaviors[bid].graph = { nodes: [], wires: [] };
        VX.app.set('tourDone', true); VX.app.settings.mode = 'advanced'; document.querySelectorAll('[class*=tour]').forEach((e) => e.remove()); await VX.threeReady();
        const ed = new VX.GameEditor(JSON.stringify(m.project), { notify() {}, onChange() {} }); const host = document.createElement('div'); host.style.cssText = 'position:fixed;inset:0;z-index:50;background:var(--bg,#111);display:flex'; host.append(ed.root); ed.root.style.cssText = 'flex:1;min-width:0'; document.body.append(host); ed.onShow && ed.onShow(); window.__ed = ed;
        ed.curBeh = bid; ed.setView('logic'); ed.logicMode = 'blocks'; ed.loadBehavior(); ed.togglePanel('left'); ed.graph.setPanel('pal', true); ed.graph.setPanel('side', true);
        const defs = {}; for (const n of full.nodes) { const d = VXRT.blocks[n.type]; if (d) defs[n.type] = { label: d.label, params: (d.params || []).map((p) => ({ key: p.key, label: p.label || p.key, type: p.type })), defaults: VXRT.paramDefaults(d) }; }
        return { full, defs, script: m.script || [], ms: m.ms, cap: m.cap, id, dim: m.project.scenes[0].dim };
      }, id);
      await pg.evaluate(OVERLAY); const tOv = (Date.now() - tStart) / 1000; await pg.waitForTimeout(500);
      const warns = []; const cues = []; let cueAt = null, cueText = ''; const t0 = () => (Date.now() - tStart) / 1000;
      const say = async (t, s, hold) => { if (cueText) cues.push({ a: cueAt, b: t0(), t: cueText }); cueAt = t0(); cueText = t || ''; await pg.evaluate(([a, b]) => window.__sub(a, b), [t, s || '']); if (hold) await pg.waitForTimeout(hold); };
      const visible = plan.full.nodes.filter((n) => !n.aux), auxN = plan.full.nodes.filter((n) => n.aux), vis = new Set(visible.map((n) => n.id));
      /* layout: fit the recipe's positions into the canvas */
      const L = await pg.evaluate(([nodes]) => { const g = window.__ed.graph, r = g.canvas.getBoundingClientRect(); const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y), W = 190, Hh = 150, minX = Math.min(...xs), minY = Math.min(...ys), bw = Math.max(...xs) - minX + W, bh = Math.max(...ys) - minY + Hh, z = Math.min(1, (r.width - 40) / bw, (r.height - 210) / bh); g.view = { x: 20 - minX * z + Math.max(0, (r.width - 40 - bw * z) / 2), y: 64 - minY * z, z }; g.applyView(); return { x: g.view.x, y: g.view.y, z, left: r.left, top: r.top }; }, [visible.length ? visible : plan.full.nodes]);
      const move = async (x, y, steps) => { await pg.mouse.move(x, y, { steps: steps || 14 }); };
      const centerOf = async (sel) => { const b = await pg.locator(sel).first().boundingBox(); if (!b) throw new Error('not found: ' + sel); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };
      await say('Block: ' + (plan.defs[id] ? plan.defs[id].label : id), 'Let’s build it in the block editor', 1800);
      const made = {}; // recipe node id → real node id
      for (const n of visible) {
        const d = plan.defs[n.type] || { label: n.type, params: [], defaults: {} };
        await say('Add the “' + d.label + '” block', 'Search the palette and click the block', 0);
        const s = await centerOf('.ge-pal input.search-input'); await move(s.x, s.y); await pg.mouse.click(s.x, s.y); await pg.keyboard.type(d.label, { delay: 70 });
        const it = await centerOf('.ge-pal .ge-item[data-block="' + n.type + '"]'); await move(it.x, it.y); await pg.waitForTimeout(250); await pg.mouse.click(it.x, it.y); await pg.waitForTimeout(350);
        if (!(await pg.evaluate((t) => window.__ed.graph.graph.nodes.some((x, i, a) => i === a.length - 1 && x.type === t), n.type))) { await pg.evaluate((t) => window.__ed.graph.addBlockCenter(t), n.type); await pg.waitForTimeout(300); warns.push('the click on “' + d.label + '” did not add the block; added it directly'); }
        const info = await pg.evaluate(() => { const g = window.__ed.graph, nodes = g.graph.nodes, n = nodes[nodes.length - 1], el = g.world.querySelector('.ge-node[data-id="' + n.id + '"] .ge-head'), b = el.getBoundingClientRect(); return { id: n.id, x: b.left + 40, y: b.top + b.height / 2 }; });
        made[n.id] = info.id;
        if (n.graph) await pg.evaluate(([nid, gr]) => { const g = window.__ed.graph, node = g.graph.nodes.find((x) => x.id === nid); node.graph = JSON.parse(JSON.stringify(gr)); }, [info.id, n.graph]); /* a bundle's inside */
        /* drag it to its place */
        const tx = L.left + L.x + n.x * L.z + 40 * L.z, ty = L.top + L.y + n.y * L.z + 14 * L.z; await move(info.x, info.y); await pg.mouse.down(); await move(tx, ty, 20); await pg.mouse.up(); await pg.waitForTimeout(250);
        await pg.evaluate(() => { const i = document.querySelector('.ge-pal input.search-input'); if (i) { i.value = ''; i.dispatchEvent(new Event('input')); } });
        /* settings */
        const changed = d.params.filter((p) => n.params && n.params[p.key] !== undefined && JSON.stringify(n.params[p.key]) !== JSON.stringify(d.defaults[p.key]));
        if (changed.length) {
          const hd = await centerOf('.ge-node[data-id="' + info.id + '"] .ge-head'); await move(hd.x, hd.y); await pg.mouse.click(hd.x, hd.y); await pg.waitForTimeout(300);
          for (const p of changed) {
            const val = n.params[p.key]; await say('Set “' + p.label + '” to ' + (typeof val === 'object' ? 'the value shown' : String(val).slice(0, 40)), d.label + ' settings', 0);
            const tag = await pg.evaluate(([label, key]) => { const side = window.__ed.graph.sideEl; document.querySelectorAll('[data-clipctl]').forEach((e) => e.removeAttribute('data-clipctl')); const want = String(label).toLowerCase(); for (const el of side.querySelectorAll('label, .field > *:first-child, .lbl, span, div')) { if (el.children.length > 1) continue; const t = (el.textContent || '').trim().toLowerCase(); if (t !== want) continue; const root = el.closest('.field') || el.parentElement; const c = root && root.querySelector('input, select, textarea, [role=switch], .sw'); if (c && !c.closest('[data-skip]')) { c.setAttribute('data-clipctl', '1'); c.scrollIntoView({ block: 'center' }); return c.tagName.toLowerCase() + ':' + (c.type || c.className); } } return ''; }, [p.label, p.key]);
            let done = false;
            if (tag) { try { const c = pg.locator('[data-clipctl]').first(), b = await c.boundingBox(); if (b) { await move(b.x + b.width / 2, b.y + b.height / 2, 12);
              if (/^select/.test(tag)) { await pg.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await c.selectOption(String(val)); done = true; }
              else if (/^(input:(number|text)|textarea)/.test(tag) && typeof val !== 'object') { await pg.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await pg.keyboard.press('Control+A'); await pg.keyboard.type(String(val), { delay: 60 }); done = true; }
              else if (/^input:color/.test(tag)) { await c.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, String(val)); done = true; }
              else if (typeof val === 'boolean') { const on = await c.evaluate((e) => e.getAttribute('aria-checked') === 'true' || e.classList.contains('on') || e.checked === true); if (on !== val) await pg.mouse.click(b.x + b.width / 2, b.y + b.height / 2); done = true; } } } catch { done = false; } }
            /* verify; fall back to setting the value directly (custom pickers) */
            const okv = await pg.evaluate(([nid, key, v]) => { const g = window.__ed.graph, node = g.graph.nodes.find((x) => x.id === nid); const cur = (node.params || {})[key]; if (String(cur) === String(v) && typeof cur === typeof v) return true; if (typeof v === 'number' && Number(cur) === v) return true; (node.params ||= {})[key] = v; g.selectNode(nid); g.render(); g.drawWires(); g.changed(false); return false; }, [info.id, p.key, val]);
            void okv; await pg.waitForTimeout(250);
          }
          await pg.evaluate((nid) => { const g = window.__ed.graph; g.selectNode(nid); }, info.id);
        }
        /* optional ports (shown only when ticked in the settings): tick every port this block's wires – or its recipe – need */
        { const need = new Set((n.show || [])); for (const w of plan.full.wires) { if (w.from === n.id && w.out && w.out !== 'out') need.add('out:' + w.out); if (w.to === n.id && w.in && w.in !== 'in') need.add('in:' + w.in); }
          for (const key of need) { const [sd, pid] = key.split(':');
            const has = await pg.evaluate(([nid, k]) => { const g = window.__ed.graph, node = g.graph.nodes.find((x) => x.id === nid); return g.ports(node)[k[0] === 'i' ? 'inputs' : 'outputs'].some((x) => x.id === k.split(':')[1]); }, [info.id, key]);
            if (has) continue; await say('Tick the “' + pid + '” port', d.label + ' settings → Ports', 0);
            const hd2 = await centerOf('.ge-node[data-id="' + info.id + '"] .ge-head'); await move(hd2.x, hd2.y); await pg.mouse.click(hd2.x, hd2.y); await pg.waitForTimeout(250);
            const found = await pg.evaluate(([pid2, side]) => { document.querySelectorAll('[data-clipctl]').forEach((e) => e.removeAttribute('data-clipctl')); const set = window.__ed.graph.sideEl.querySelector('.ge-ports-set'); if (!set) return false; const col = [...set.querySelectorAll('.ge-optcol')].find((c) => (c.querySelector('b') || {}).textContent === (side === 'in' ? 'Inputs' : 'Outputs')); for (const l of (col || set).querySelectorAll('label, div')) { if (l.querySelector('input[type=checkbox]') && (l.textContent || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '').includes(String(pid2).toLowerCase().replace(/[^a-z0-9]/g, ''))) { const c = l.querySelector('input'); c.setAttribute('data-clipctl', '1'); c.scrollIntoView({ block: 'center' }); return true; } } return false; }, [pid, sd]);
            if (found) { const b = await pg.locator('[data-clipctl]').first().boundingBox(); if (b) { await move(b.x + b.width / 2, b.y + b.height / 2, 10); await pg.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await pg.waitForTimeout(300); } }
            await pg.evaluate(([nid, k]) => { const g = window.__ed.graph, node = g.graph.nodes.find((x) => x.id === nid); if (!(node.show || []).includes(k) && !g.ports(node)[k[0] === 'i' ? 'inputs' : 'outputs'].some((x) => x.id === k.split(':')[1])) { node.show = [...(node.show || []), k]; g.render(); g.drawWires(); } }, [info.id, key]); } }
        /* wires whose both ends exist now */
        for (const w of plan.full.wires.filter((w) => vis.has(w.from) && vis.has(w.to) && made[w.from] && made[w.to] && (w.from === n.id || w.to === n.id))) {
          await say('Connect the blocks', 'Drag from an output dot to an input dot', 0);
          const a = await centerOf('.ge-node[data-id="' + made[w.from] + '"] .ge-port.out[data-port="' + (w.out || 'out') + '"] i'), b = await centerOf('.ge-node[data-id="' + made[w.to] + '"] .ge-port.in[data-port="' + (w.in || 'in') + '"] i').catch(() => null);
          if (!b) continue; await move(a.x, a.y); await pg.mouse.down(); await move(b.x, b.y, 22); await pg.mouse.up(); await pg.waitForTimeout(350);
        }
        await pg.waitForTimeout(250);
      }
      /* demo helpers (counter / burst) that make the result visible are added without clicking */
      if (auxN.length) {
        await say('Add a counter and a burst effect', 'They only make the result easy to see', 1200);
        await pg.evaluate(([aux, wires, madeMap]) => { const g = window.__ed.graph; for (const a of aux) { const n = Object.assign({}, a); delete n.aux; g.graph.nodes.push(n); madeMap[a.id] = a.id; } const ids = new Set(g.graph.nodes.map((n) => n.id)); for (const w of wires) if (ids.has(madeMap[w.from] || w.from) && ids.has(madeMap[w.to] || w.to)) g.graph.wires.push(Object.assign({}, w, { from: madeMap[w.from] || w.from, to: madeMap[w.to] || w.to })); g.render(); g.drawWires(); g.changed(true); }, [auxN, plan.full.wires.filter((w) => (auxN.some((a) => a.id === w.to || a.id === w.from)) || !(vis.has(w.from) && vis.has(w.to))), made]);
      }
      await pg.evaluate(() => { const g = window.__ed.graph; g.fit(); }); await pg.waitForTimeout(600);
      { const nodesNow = await pg.evaluate(() => window.__ed.graph.graph.nodes.map((n) => n.type)); const must = plan.full.nodes.map((n) => n.type); const lost = must.filter((t) => !nodesNow.includes(t)); if (lost.length) warns.push('blocks missing in the editor graph: ' + [...new Set(lost)].join(', ')); const dump = await pg.evaluate(() => JSON.stringify(window.__ed.graph.graph)); const eg = JSON.parse(dump); for (const fn of plan.full.nodes) { const en = eg.nodes.find((x) => x.type === fn.type && !eg.nodes.some((y) => y !== x && 0)); if (!en) continue; for (const [k, v] of Object.entries(fn.params || {})) if (String((en.params || {})[k]) !== String(v) && !(en.params || {})[k] === undefined) warns.push(fn.type + '.' + k + ' = ' + JSON.stringify((en.params || {})[k]) + ' (wanted ' + JSON.stringify(v) + ')'); } if (eg.wires.length < plan.full.wires.length) warns.push('nodes ' + eg.nodes.map((x) => x.type).join(',') + ' wires ' + eg.wires.length + '/' + plan.full.wires.length + ': ' + JSON.stringify(eg.wires.map((w) => w.from.slice(-3) + ':' + w.out + '>' + w.to.slice(-3) + ':' + w.in)));
          if (!nodesNow.includes(id) && plan.full.nodes.some((n) => n.type === id)) warns.push('the demonstrated block is not on the canvas'); }
      if (plan.full.nodes.some((n) => n.type === 'bundle')) { /* show a bundle opening: double-click it, look inside, come back */
        await say('Double-click a bundle to open it', 'Inside it is an ordinary graph of blocks', 900);
        const bc = await pg.evaluate(() => { const g = window.__ed.graph, n = g.graph.nodes.find((x) => x.type === 'bundle'); const el = n && g.world.querySelector('.ge-node[data-id="' + n.id + '"] .ge-head, .ge-node[data-id="' + n.id + '"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + Math.min(16, r.height / 2) }; });
        if (bc) { await pg.mouse.move(bc.x, bc.y, { steps: 14 }); await pg.waitForTimeout(350); await pg.mouse.dblclick(bc.x, bc.y); } else await pg.evaluate(() => { const g = window.__ed.graph; g.enter(g.graph.nodes.find((x) => x.type === 'bundle').id); });
        await pg.waitForTimeout(500); if (!(await pg.evaluate(() => window.__ed.graph.path.length))) { await pg.evaluate(() => { const g = window.__ed.graph; g.enter(g.graph.nodes.find((x) => x.type === 'bundle').id); }); await pg.waitForTimeout(400); warns.push('the double-click did not open the bundle; opened it directly'); }
        await say(plan.diagram === 'inner' ? (id === 'bundleInput' ? 'Inside: the New Input block is the “in1” socket' : 'Inside: the New Output block is the “out1” socket') : 'Inside: Input → Expression (a × 2) → Output', 'This is the bundle’s own graph', plan.diagram === 'inner' ? 3200 : 2600);
        await pg.evaluate(() => window.__ed.graph.goto(0)); await pg.waitForTimeout(700); }
      await say('Now press Play and try it', 'The game takes a moment to start', 700);
      const playTab = await centerOf('.gl-tab:has-text("Play")'); await move(playTab.x, playTab.y); await pg.mouse.click(playTab.x, playTab.y);
      await pg.evaluate(() => { const e = window.__ed; if (!e.root.classList.contains('hide-right')) e.togglePanel('right'); }); await pg.locator('.gl-vtools select').first().selectOption('actual', { timeout: 1500 }).catch(() => {}); await pg.waitForSelector('iframe', { timeout: 15000 }).catch(() => {}); await pg.waitForTimeout(plan.dim === '3d' ? 2500 : 1200);
      for (let i = 0; i < 80; i++) { const f0 = pg.frames().find((f) => f !== pg.mainFrame()); const ready = f0 && await f0.evaluate(() => !!window.__vxGame).catch(() => false); if (ready) break; await pg.waitForTimeout(500); if (i === 79) console.log('  (game frame never reported ready)'); } /* wait until the game is really running */
      const frameEl = pg.locator('.gl-play iframe, iframe').first(), fb = await frameEl.boundingBox(); await frameEl.evaluate((e) => e.focus()).catch(() => {}); /* keys must reach the game, like a player who clicked into it */ await pg.evaluate(() => window.__top(true)); await say(plan.cap.length > 120 ? plan.cap.slice(0, 117) + '…' : plan.cap, 'Watch the game below', 0); { const ov = await pg.evaluate((fy) => { const b = document.getElementById('clip-sub').getBoundingClientRect(); return b.bottom - fy; }, fb.y); if (ov > -2) warns.push('the caption overlaps the game by ' + Math.round(ov) + ' px'); } const fr = pg.frames().find((f) => f !== pg.mainFrame());
      const GX = fb ? fb.x : 0, GY = fb ? fb.y : 0, GW = fb ? fb.width : 960, GH = fb ? fb.height : 540;
      const pt = (gx, gy, css) => (css ? { x: GX + gx, y: GY + (gy < 0 ? GH + gy : gy) } : { x: GX + (gx / 960) * GW, y: GY + (gy / 540) * GH });
      try { await fr.evaluate(() => window.focus()); await frameEl.evaluate((e) => e.focus()); } catch { /* no focus */ }
      const start = Date.now();
      for (const st of plan.script) {
        const [t, op0, a, b, c, e] = st; const css = ['cclick', 'cdrag', 'cmdown', 'cmove'].includes(op0), op = css ? op0.slice(1) : op0; const wait = t - (Date.now() - start); if (wait > 0) await pg.waitForTimeout(wait);
        try {
          if (op === 'key') await pg.keyboard.press(a, { delay: b || 90 }); else if (op === 'down') await pg.keyboard.down(a); else if (op === 'up') await pg.keyboard.up(a);
          else if (op === 'move') { const q = pt(a, b, css); await pg.mouse.move(q.x, q.y, { steps: c || 8 }); }
          else if (op === 'click') { const q = pt(a, b, css); await pg.mouse.move(q.x, q.y); await pg.mouse.down(); await pg.waitForTimeout(80); await pg.mouse.up(); }
          else if (op === 'mdown') { const q = pt(a, b, css); await pg.mouse.move(q.x, q.y); await pg.mouse.down(); } else if (op === 'mup') await pg.mouse.up();
          else if (op === 'drag') { const q = pt(a, b, css), z = pt(c, e, css); await pg.mouse.move(q.x, q.y); await pg.mouse.down(); await pg.mouse.move(z.x, z.y, { steps: 12 }); await pg.mouse.up(); }
          else if (op === 'wheel') { const q = pt(480, 270); await pg.mouse.move(q.x, q.y); await pg.mouse.wheel(0, a); }
          else if (op === 'pad') await fr.evaluate(([i, v]) => { window.__pad.b[i] = v; }, [a, b]); else if (op === 'axis') await fr.evaluate(([i, v]) => { window.__pad.a[i] = v; }, [a, b]);
          else if (op === 'eval') await fr.evaluate(a); else if (op === 'text') await pg.keyboard.type(a);
        } catch { /* a step that cannot run in the frame is skipped */ }
      }
      const rest = plan.ms - (Date.now() - start); if (rest > 0) await pg.waitForTimeout(rest);
      { const hud = await fr.evaluate(() => [...document.querySelectorAll('[data-vx-label]')].map((e) => e.textContent).join(' | ')).catch(() => ''); if (/\{[\w.]+\}|undefined|null|NaN/.test(hud)) warns.push('label still shows: ' + hud.slice(0, 80)); }
      await say('', '', 0);
      let aud = null; for (const f of pg.frames()) { if (f === pg.mainFrame()) continue; const r = await f.evaluate(() => (window.__vxAudioStop ? window.__vxAudioStop() : null)).catch(() => null); if (r && r.size > 1500 && (!aud || r.size > aud.size)) aud = r; }
      const raw = await pg.video().path(); await ctx.close();
      const skip = Math.max(0, tOv - 0.2); // the page load before the overlay exists is cut away
      const out = path.join(OUT, id + '.webm'); cp.execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', skip.toFixed(2), '-i', raw, '-t', String(Math.ceil(t0() - skip + 0.6)), '-vf', 'scale=' + OUTW + ':-2,fps=10', '-c:v', 'libvpx-vp9', '-crf', '46', '-b:v', '0', '-deadline', 'good', '-cpu-used', '4', '-an', out + '.v.webm'], { stdio: 'inherit' });
      let hasAudio = false;
      if (aud) { const af = out + '.a.webm'; fs.writeFileSync(af, Buffer.from(aud.b64, 'base64')); const lead = Math.max(0, Math.round(((aud.t0 - tStart) / 1000 - skip) * 1000)); const dur = Math.ceil(t0() - skip + 0.6);
        try { cp.execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', out + '.v.webm', '-i', af, '-filter_complex', '[1:a]adelay=' + lead + '|' + lead + ',apad[a]', '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'libopus', '-b:a', '56k', '-t', String(dur), out], { stdio: 'inherit' }); hasAudio = true; } catch (e) { warns.push('could not add the sound: ' + String(e.message).slice(0, 80)); }
        fs.rmSync(af, { force: true }); }
      if (!hasAudio) fs.copyFileSync(out + '.v.webm', out); fs.rmSync(out + '.v.webm', { force: true });
      fs.writeFileSync(path.join(OUT, id + '.vtt'), vtt(cues.filter((c) => c.t).map((c) => ({ a: Math.max(0, c.a - skip), b: Math.max(0.2, c.b - skip), t: c.t }))));
      man[id] = { cap: plan.cap, kb: Math.round(fs.statSync(out).size / 1024), editor: true, audio: hasAudio || undefined, warn: warns.length ? warns : undefined }; if (warns.length) { wlist.push(id + ': ' + warns.join('; ')); } console.log('ok', id, man[id].kb + ' KB', cues.length + ' cues');
    } catch (e) { fails.push(id); console.log('FAIL', id, String(e && e.message || e).slice(0, 220)); try { await ctx.close(); } catch { /* closed */ } }
    { const fresh = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {}; if (man[id]) fresh[id] = man[id]; fs.writeFileSync(manifestPath, JSON.stringify(fresh, null, 1)); }
  }
  Object.assign(man, JSON.parse(fs.readFileSync(manifestPath, 'utf8')));
  const ids2 = Object.keys(man).sort(); fs.writeFileSync(path.join(OUT, 'manifest.js'), '/* generated by tools/block-demos – block id → caption of its demo clip */\nwindow.VX = window.VX || {};\nVX.docClips = ' + JSON.stringify(Object.fromEntries(ids2.map((k) => [k, man[k].cap]))) + ';\nVX.docClipAudio = ' + JSON.stringify(Object.fromEntries(ids2.filter((k) => man[k].audio).map((k) => [k, 1]))) + ';\n');
  await br.close(); console.log('failed:', fails.join(', ') || 'none'); console.log('warnings:\n' + (wlist.join('\n') || 'none'));
})();
