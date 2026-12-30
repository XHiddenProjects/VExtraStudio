/** @vx-plugin {"id":"particle-editor","name":"Particle Editor","version":"1.1.1","description":"Professional particle designer for 2D and 3D games: live preview, preset gallery, colour ramp, easing curves, emitter shapes, undo / redo, and a Particles object that plays in your game."} */
/** @vx-docs
 * ## Particle Editor
 * Open it from the **Particles** view in the side bar, or run **Particles: Open the editor** in the Command Palette (that one opens a large window).
 *
 * ### The workspace
 * - **Left: the stage.** Live preview with *Play / Pause*, *Restart*, a **speed** control (¼× – 2×), a **background** (dark, light, black, checker), a **grid**, and a counter that shows how many particles are alive and the frame rate. In 2D the mouse wheel zooms; in 3D drag to look around and scroll to zoom.
 * - **Right: four tabs.** **Library** (preset gallery with pictures, your own presets, Randomize, Copy / Paste JSON), **Emitter** (how particles are born), **Motion** (how they move) and **Look** (size, opacity, colour).
 * - **Undo / Redo** (buttons, or Ctrl+Z / Ctrl+Y while the editor has focus) go back through every change. A **↺** next to a setting puts it back to its default; it is dimmed when the value is already the default.
 *
 * ### Putting it in a game
 * **Add to scene** adds a *Particles* object to the open game. **Update selected** copies the settings onto the selected Particles object; **Load from selected** reads them back for editing.
 * The *Particles 2D* and *Particles 3D* objects (Plugins category, also editable in Properties) play by themselves while the game runs, move with the object, can be shown / hidden with the usual blocks and are included in exported games.
 * In the editor they show a still picture with a small marker so you can find and select them.
 *
 * ### Settings
 * - **Emitter** – *Rate* (stream) or *Burst* (that many at once, again after *Pause*; untick *Repeat* to play once), *Life*, *Start area* with a shape (**circle, ring, line**), *Seed*.
 * - **Motion** – *Speed*, *Direction* / *Aim*, *Spread*, *Gravity* (+ falls, − rises), *Drag*, *Wind*, *Spin*.
 * - **Look** – *Shape* (dot, square, star, streak, ring, emoji; 3D: dot, soft glow, square, ring), *Size* and *Opacity* from start to end with an **easing curve** (linear, ease in, ease out, smooth), *Fade in*, a **colour ramp** of two or three stops (or a random mix per particle) and *Glow*.
 *
 * ### Limits
 * At most 800 particles per object (600 in 3D) are drawn, so several effects at once stay smooth on phones.
 *
 * ### Developers
 * The two object types are made with `vx.game.registerObjectType`. Their `draw` / `build` functions are stateless: every particle is worked out from the time, so there is nothing to save or sync. `draw` returns the number of particles it drew.
 */

/* ------------------------------------------------------------------------------------------------------------------ */
/* Settings (shared by the object inspector and the editor)                                                             */
/* ------------------------------------------------------------------------------------------------------------------ */
const F = (key, label, min, max, step, grp) => ({ key, label, type: 'number', min, max, step, grp });
const SEL = (key, label, options, grp) => ({ key, label, type: 'select', options, grp });
const COL = (key, label, grp) => ({ key, label, type: 'color', grp });
const SHAPES2 = [['dot', 'Dot'], ['square', 'Square'], ['star', 'Star'], ['spark', 'Streak'], ['ring', 'Ring']];
const SHAPES3 = [['dot', 'Dot'], ['soft', 'Soft glow'], ['square', 'Square'], ['ring', 'Ring']];
const CURVES = [['linear', 'Linear'], ['in', 'Ease in (slow start)'], ['out', 'Ease out (slow end)'], ['smooth', 'Smooth']];
const AREAS = [['circle', 'Filled circle'], ['ring', 'Ring (edge only)'], ['line', 'Line (left – right)']];
const STOPS = [['2', 'Two colours (start → end)'], ['3', 'Three colours (start → middle → end)']];

const COMMON_TAIL = [
  F('size', 'Size at start', 0, 0, 0, 'Look'), F('sizeEnd', 'Size at end', 0, 0, 0, 'Look'), SEL('sizeCurve', 'Size curve', CURVES, 'Look'),
  F('alpha', 'Opacity at start', 0, 1, 0.05, 'Look'), F('alphaEnd', 'Opacity at end', 0, 1, 0.05, 'Look'), SEL('alphaCurve', 'Opacity curve', CURVES, 'Look'), F('fadeIn', 'Fade in (share of life)', 0, 0.5, 0.01, 'Look'),
  SEL('colorMode', 'Colour change', [['age', 'Over each particle\'s life'], ['random', 'Random mix per particle']], 'Look'), SEL('colorStops', 'Colour ramp', STOPS, 'Look'), COL('colorMid', 'Colour in the middle', 'Look'), COL('colorEnd', 'Colour at end', 'Look'),
  F('glow', 'Glow (0 = off, 1 = on)', 0, 1, 1, 'Look'),
];
const withRange = (arr, sMax, step) => arr.map((f) => (f.key === 'size' || f.key === 'sizeEnd' ? Object.assign({}, f, { min: f.key === 'size' ? (sMax > 10 ? 1 : 0.01) : 0, max: sMax, step }) : f));

const SCHEMA2 = [
  F('rate', 'Rate (particles per second)', 0, 400, 1, 'Emitter'), F('burst', 'Burst (0 = stream)', 0, 800, 1, 'Emitter'), F('pause', 'Pause between bursts (s)', 0, 10, 0.1, 'Emitter'), F('loop', 'Repeat bursts (0 = once, 1 = on)', 0, 1, 1, 'Emitter'),
  F('life', 'Life (s)', 0.1, 10, 0.1, 'Emitter'), F('lifeVar', 'Life variation (0 – 1)', 0, 1, 0.05, 'Emitter'), SEL('areaShape', 'Start area shape', AREAS, 'Emitter'), F('area', 'Start area size', 0, 600, 1, 'Emitter'), F('offY', 'Start height offset (+ above the object)', -600, 600, 5, 'Emitter'), F('seed', 'Seed (another random look)', 0, 999, 1, 'Emitter'),
  F('speed', 'Speed', 0, 800, 5, 'Motion'), F('speedVar', 'Speed variation (0 – 1)', 0, 1, 0.05, 'Motion'), F('angle', 'Direction (° – 90 = up)', -180, 180, 1, 'Motion'), F('spread', 'Spread (°)', 0, 360, 1, 'Motion'),
  F('gravity', 'Gravity (+ falls, − rises)', -800, 800, 5, 'Motion'), F('drag', 'Drag (slows down)', 0, 8, 0.1, 'Motion'), F('wind', 'Wind (sideways push)', -400, 400, 5, 'Motion'), F('spin', 'Spin (° per second)', -720, 720, 10, 'Motion'),
  SEL('shape', 'Shape', SHAPES2, 'Look'), { key: 'emoji', label: 'Emoji instead of a shape', type: 'text', grp: 'Look' },
].concat(withRange(COMMON_TAIL, 200, 1));
const SCHEMA3 = [
  F('rate', 'Rate (particles per second)', 0, 300, 1, 'Emitter'), F('burst', 'Burst (0 = stream)', 0, 600, 1, 'Emitter'), F('pause', 'Pause between bursts (s)', 0, 10, 0.1, 'Emitter'), F('loop', 'Repeat bursts (0 = once, 1 = on)', 0, 1, 1, 'Emitter'),
  F('life', 'Life (s)', 0.1, 10, 0.1, 'Emitter'), F('lifeVar', 'Life variation (0 – 1)', 0, 1, 0.05, 'Emitter'), SEL('areaShape', 'Start area shape', AREAS, 'Emitter'), F('area', 'Start area size', 0, 20, 0.05, 'Emitter'), F('offY', 'Start height offset (+ above the object)', -20, 20, 0.1, 'Emitter'), F('seed', 'Seed (another random look)', 0, 999, 1, 'Emitter'),
  F('speed', 'Speed', 0, 30, 0.1, 'Motion'), F('speedVar', 'Speed variation (0 – 1)', 0, 1, 0.05, 'Motion'), SEL('aim', 'Aim', [['up', 'Up'], ['down', 'Down'], ['out', 'Sideways (+X)']], 'Motion'), F('spread', 'Spread (° – cone)', 0, 360, 1, 'Motion'),
  F('gravity', 'Gravity (+ falls, − rises)', -30, 30, 0.1, 'Motion'), F('drag', 'Drag (slows down)', 0, 8, 0.1, 'Motion'), F('wind', 'Wind (sideways push)', -10, 10, 0.1, 'Motion'),
  SEL('shape', 'Shape', SHAPES3, 'Look'),
].concat(withRange(COMMON_TAIL, 3, 0.01));
const STRIP = (a) => a.map((f) => { const { grp, ...r } = f; return r; }); // the game inspector has no groups

const TAIL_DEF = { sizeCurve: 'linear', alphaCurve: 'linear', fadeIn: 0, offY: 0, colorStops: '2', colorMid: '#ff9a2a', areaShape: 'circle' };
const DEF2 = Object.assign({ rate: 60, burst: 0, pause: 0.6, loop: 1, life: 1, lifeVar: 0.4, speed: 90, speedVar: 0.4, angle: -90, spread: 40, gravity: -30, drag: 0, wind: 0, area: 6, shape: 'dot', emoji: '', size: 10, sizeEnd: 0, alpha: 1, alphaEnd: 0, colorEnd: '#ff3300', colorMode: 'age', glow: 1, spin: 0, seed: 1 }, TAIL_DEF);
const DEF3 = Object.assign({ rate: 60, burst: 0, pause: 0.6, loop: 1, life: 1.2, lifeVar: 0.4, speed: 2.5, speedVar: 0.4, aim: 'up', spread: 40, gravity: 0, drag: 0, wind: 0, area: 0.1, shape: 'soft', size: 0.14, sizeEnd: 0, alpha: 1, alphaEnd: 0, colorEnd: '#ff3300', colorMode: 'age', glow: 1, seed: 1 }, TAIL_DEF);
const DEFAULT_COLOR = '#ffc23a';

/* Presets are written for 2D; to3d() converts them (pixels → world units). */
const PRESETS = [
  { name: 'Fire', c: '#ffe08a', p: { rate: 80, life: 0.9, speed: 70, spread: 30, gravity: -120, size: 14, sizeEnd: 2, colorStops: '3', colorMid: '#ff8a1f', colorEnd: '#d81d00', area: 10, sizeCurve: 'out', fadeIn: 0.06 } },
  { name: 'Smoke', c: '#9aa0ab', p: { rate: 25, life: 2.5, speed: 30, spread: 25, gravity: -25, drag: 0.3, size: 14, sizeEnd: 50, alpha: 0.5, colorEnd: '#3a3d44', glow: 0, area: 8, fadeIn: 0.15, alphaCurve: 'in' } },
  { name: 'Sparks', c: '#fff2a8', p: { rate: 50, life: 0.7, speed: 220, spread: 60, gravity: 380, drag: 0.5, size: 4, sizeEnd: 1, shape: 'spark', colorEnd: '#ff7a1a' } },
  { name: 'Snow', c: '#ffffff', p: { rate: 40, life: 6, speed: 25, angle: 90, spread: 40, gravity: 10, wind: 10, area: 260, areaShape: 'line', offY: 215, size: 5, sizeEnd: 5, alpha: 0.9, alphaEnd: 0.5, colorEnd: '#dbe8ff', glow: 0, fadeIn: 0.1 } },
  { name: 'Rain', c: '#8cc8ff', p: { rate: 200, life: 1.3, speed: 420, angle: 100, spread: 4, gravity: 300, area: 260, areaShape: 'line', offY: 215, size: 3, sizeEnd: 3, shape: 'spark', alpha: 0.8, alphaEnd: 0.3, colorEnd: '#5aa0e0', glow: 0 } },
  { name: 'Explosion', c: '#fff1a0', p: { burst: 60, pause: 0.8, life: 0.9, speed: 260, spread: 360, drag: 2.2, gravity: 80, size: 12, sizeEnd: 2, colorStops: '3', colorMid: '#ff9a2a', colorEnd: '#a81200', area: 4, sizeCurve: 'out' } },
  { name: 'Magic', c: '#c9a2ff', p: { rate: 45, life: 1.6, speed: 40, spread: 360, gravity: -15, size: 8, sizeEnd: 0, shape: 'star', colorStops: '3', colorMid: '#ffffff', colorEnd: '#4de2ff', spin: 120, area: 24, areaShape: 'ring', fadeIn: 0.12 } },
  { name: 'Confetti', c: '#ff4d8d', p: { burst: 80, pause: 1.2, life: 2.2, speed: 300, spread: 70, gravity: 420, drag: 0.8, size: 8, sizeEnd: 8, shape: 'square', alphaEnd: 1, colorEnd: '#38d6ff', colorMode: 'random', spin: 360, glow: 0 } },
  { name: 'Fountain', c: '#7fd4ff', p: { rate: 90, life: 1.8, speed: 260, spread: 14, gravity: 420, size: 5, sizeEnd: 4, alphaEnd: 0.2, colorEnd: '#2a7bff', glow: 0, area: 3 } },
  { name: 'Sparkle', c: '#fff6b0', p: { burst: 18, pause: 0.8, life: 0.6, speed: 140, spread: 360, drag: 1.5, size: 7, sizeEnd: 0, shape: 'star', colorEnd: '#ffc83d' } },
  { name: 'Bubbles', c: '#9fe6ff', p: { rate: 12, life: 4, speed: 25, spread: 30, gravity: -20, area: 30, size: 12, sizeEnd: 18, shape: 'ring', alpha: 0.8, colorEnd: '#e9fbff', glow: 0, fadeIn: 0.1 } },
  { name: 'Dust', c: '#c2a77a', p: { rate: 20, life: 1.4, speed: 24, spread: 360, gravity: -4, size: 6, sizeEnd: 14, alpha: 0.4, colorEnd: '#8a7650', glow: 0, area: 12, fadeIn: 0.2 } },
];

function to3d(p2) {
  const q = Object.assign({}, DEF3), a = p2.angle == null ? -90 : p2.angle;
  for (const k of ['rate', 'burst', 'pause', 'loop', 'life', 'lifeVar', 'speedVar', 'spread', 'drag', 'alpha', 'alphaEnd', 'colorEnd', 'colorMode', 'glow', 'seed', 'sizeCurve', 'alphaCurve', 'fadeIn', 'colorStops', 'colorMid', 'areaShape']) if (p2[k] != null) q[k] = p2[k];
  if (p2.speed != null) q.speed = +(p2.speed * 0.025).toFixed(2);
  if (p2.gravity != null) q.gravity = +(p2.gravity * 0.025).toFixed(2);
  if (p2.wind != null) q.wind = +(p2.wind * 0.025).toFixed(2);
  if (p2.area != null) q.area = +(p2.area * 0.02).toFixed(2);
  if (p2.offY != null) q.offY = +(p2.offY * 0.02).toFixed(2);
  if (p2.size != null) q.size = +(p2.size * 0.012).toFixed(3);
  if (p2.sizeEnd != null) q.sizeEnd = +(p2.sizeEnd * 0.012).toFixed(3);
  q.aim = Math.abs(a - 90) < 45 ? 'down' : Math.abs(a + 90) < 45 ? 'up' : 'out';
  const sh = p2.shape || 'dot'; q.shape = sh === 'square' ? 'square' : sh === 'ring' ? 'ring' : sh === 'dot' && p2.glow === 0 ? 'dot' : 'soft';
  return q;
}
const defaults = (dim) => (dim === '3d' ? DEF3 : DEF2);
const presetOf = (pr, dim) => ({ color: pr.c, props: dim === '3d' ? to3d(Object.assign({}, DEF2, pr.p)) : Object.assign({}, DEF2, pr.p) });

/* ------------------------------------------------------------------------------------------------------------------ */
/* The object types. draw() and build() are copied into exported games as text, so each is fully self-contained.        */
/* Every particle is worked out from the time alone (no stored state), so they are the same in the editor and in play.  */
/* ------------------------------------------------------------------------------------------------------------------ */
function draw2D(ctx, o, env) {
  const p = o.props || {}, num = (v, d) => { v = parseFloat(v); return Number.isFinite(v) ? v : d; };
  const rate = Math.max(0, num(p.rate, 60)), burst = Math.min(800, Math.max(0, Math.round(num(p.burst, 0)))), life = Math.max(0.05, num(p.life, 1)), lv = Math.min(1, Math.max(0, num(p.lifeVar, 0.4)));
  const maxLife = life * (1 + lv), pause = Math.max(0, num(p.pause, 0.6)), loop = num(p.loop, 1) !== 0;
  const live = !!(env && env.time > 0 && (env.__live || typeof env.running === 'boolean')), cycle = maxLife + pause; // only a running game (or this plugin's own preview) animates; the editor view stays still
  let t = live ? env.time : (burst ? life * 0.4 : maxLife * 1.5);
  if (burst) { if (!loop && t > maxLife) return 0; t = t % cycle; }
  const hx = (s) => { s = String(s || '#ffffff').replace('#', ''); if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2]; const n = parseInt(s, 16); return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 255, 255]; };
  const c0 = hx(o.color), c1 = hx(p.colorEnd), cm = hx(p.colorMid), three = String(p.colorStops) === '3', seed = num(p.seed, 1);
  const R = (k, s) => { const x = Math.sin(k * 127.1 + s * 311.7 + seed * 74.7) * 43758.5453; return x - Math.floor(x); };
  const E = (c, x) => (c === 'in' ? x * x : c === 'out' ? 1 - (1 - x) * (1 - x) : c === 'smooth' ? x * x * (3 - 2 * x) : x);
  let k0 = 0, k1 = -1;
  if (burst) { k1 = burst - 1; } else if (rate > 0) { k1 = Math.floor(t * rate); k0 = Math.max(0, Math.floor((t - maxLife) * rate), k1 - 800); }
  const speed = num(p.speed, 90), sv = Math.min(1, Math.max(0, num(p.speedVar, 0.4))), ang0 = num(p.angle, -90), spread = num(p.spread, 40), grav = num(p.gravity, 0), drag = Math.max(0, num(p.drag, 0)), wind = num(p.wind, 0), area = Math.max(0, num(p.area, 0)), ash = String(p.areaShape || 'circle'), offY = num(p.offY, 0);
  const s0 = Math.max(0, num(p.size, 10)), s1 = Math.max(0, num(p.sizeEnd, 0)), a0 = num(p.alpha, 1), a1 = num(p.alphaEnd, 0), spin = num(p.spin, 0), shape = String(p.shape || 'dot'), emoji = String(p.emoji || ''), rnd = p.colorMode === 'random';
  const fi = Math.min(0.5, Math.max(0, num(p.fadeIn, 0))), sc = String(p.sizeCurve || 'linear'), ac = String(p.alphaCurve || 'linear');
  ctx.save(); if (p.glow) ctx.globalCompositeOperation = 'lighter';
  if (emoji) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; }
  let drawn = 0; const stride = live ? 1 : Math.max(1, Math.ceil((k1 - k0 + 1) / 200)); // the still editor picture uses at most ~200 particles so redraws stay cheap
  for (let k = k0; k <= k1; k += stride) {
    const age = t - (burst ? 0 : k / rate); if (age < 0) continue;
    const lk = life * (1 + (R(k, 1) * 2 - 1) * lv); if (age >= lk) continue;
    const u = age / lk, ang = ((ang0 + (R(k, 2) - 0.5) * spread) * Math.PI) / 180, sp = speed * (1 + (R(k, 3) * 2 - 1) * sv);
    const f = drag > 0 ? (1 - Math.exp(-drag * age)) / drag : age, aa = R(k, 4) * Math.PI * 2;
    let ox, oy; if (ash === 'line') { ox = (R(k, 5) * 2 - 1) * area; oy = 0; } else if (ash === 'ring') { ox = Math.cos(aa) * area; oy = Math.sin(aa) * area; } else { const rr = area * Math.sqrt(R(k, 5)); ox = Math.cos(aa) * rr; oy = Math.sin(aa) * rr; }
    const x = Math.cos(ang) * sp * f + 0.5 * wind * age * age + ox, y = Math.sin(ang) * sp * f + 0.5 * grav * age * age + oy - offY;
    let r, g, b; const mix = (A, B, m) => { r = Math.round(A[0] + (B[0] - A[0]) * m); g = Math.round(A[1] + (B[1] - A[1]) * m); b = Math.round(A[2] + (B[2] - A[2]) * m); };
    if (rnd) mix(c0, c1, R(k, 7)); else if (three) { if (u < 0.5) mix(c0, cm, u * 2); else mix(cm, c1, (u - 0.5) * 2); } else mix(c0, c1, u);
    const al = Math.max(0, Math.min(1, (a0 + (a1 - a0) * E(ac, u)) * (fi > 0 ? Math.min(1, u / fi) : 1) * (o.alpha == null ? 1 : o.alpha))), sz = (s0 + (s1 - s0) * E(sc, u)) * (0.75 + R(k, 6) * 0.5); if (al <= 0.004 || sz <= 0.05) continue;
    drawn++; ctx.globalAlpha = al; const col = 'rgb(' + r + ',' + g + ',' + b + ')'; ctx.fillStyle = col; ctx.strokeStyle = col;
    const rot = ((spin * age + R(k, 8) * 360) * Math.PI) / 180;
    if (emoji) { ctx.font = Math.round(sz * 2) + 'px serif'; ctx.fillText(emoji, x, y); continue; }
    if (shape === 'dot') { ctx.beginPath(); ctx.arc(x, y, sz / 2, 0, 6.2832); ctx.fill(); continue; }
    ctx.save(); ctx.translate(x, y);
    if (shape === 'spark') { const dd = Math.exp(-drag * age); ctx.rotate(Math.atan2(Math.sin(ang) * sp * dd + grav * age, Math.cos(ang) * sp * dd + wind * age)); ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, sz / 3); ctx.beginPath(); ctx.moveTo(-sz * 1.4, 0); ctx.lineTo(sz * 1.4, 0); ctx.stroke(); }
    else { ctx.rotate(rot); if (shape === 'square') ctx.fillRect(-sz / 2, -sz / 2, sz, sz); else if (shape === 'ring') { ctx.lineWidth = Math.max(1, sz / 8); ctx.beginPath(); ctx.arc(0, 0, sz / 2, 0, 6.2832); ctx.stroke(); } else { ctx.beginPath(); for (let i = 0; i < 10; i++) { const q = (i * Math.PI) / 5 - Math.PI / 2, d = i % 2 ? sz * 0.22 : sz * 0.55; ctx.lineTo(Math.cos(q) * d, Math.sin(q) * d); } ctx.closePath(); ctx.fill(); } }
    ctx.restore();
  }
  ctx.restore();
  if (!live) { ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.2832); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.moveTo(0, -14); ctx.lineTo(0, 14); ctx.stroke(); ctx.restore(); }
  return drawn;
}

function build3D(THREE, o, env) {
  const p = o.props || {}, num = (v, d) => { v = parseFloat(v); return Number.isFinite(v) ? v : d; };
  const rate = Math.max(0, num(p.rate, 60)), burst = Math.min(600, Math.max(0, Math.round(num(p.burst, 0)))), life = Math.max(0.05, num(p.life, 1.2)), lv = Math.min(1, Math.max(0, num(p.lifeVar, 0.4)));
  const maxLife = life * (1 + lv), pause = Math.max(0, num(p.pause, 0.6)), loop = num(p.loop, 1) !== 0, cycle = maxLife + pause, MAX = 600;
  const c0 = new THREE.Color(o.color || '#ffb23a'), c1 = new THREE.Color(p.colorEnd || '#ff3300'), cm = new THREE.Color(p.colorMid || '#ff9a2a'), three = String(p.colorStops) === '3', seed = num(p.seed, 1), rnd = p.colorMode === 'random';
  const R = (k, s) => { const x = Math.sin(k * 127.1 + s * 311.7 + seed * 74.7) * 43758.5453; return x - Math.floor(x); };
  const E = (c, x) => (c === 'in' ? x * x : c === 'out' ? 1 - (1 - x) * (1 - x) : c === 'smooth' ? x * x * (3 - 2 * x) : x);
  const speed = num(p.speed, 2.5), sv = Math.min(1, Math.max(0, num(p.speedVar, 0.4))), spread = (Math.min(360, Math.max(0, num(p.spread, 40))) * Math.PI) / 360, grav = num(p.gravity, 0), drag = Math.max(0, num(p.drag, 0)), wind = num(p.wind, 0), area = Math.max(0, num(p.area, 0)), ash = String(p.areaShape || 'circle'), offY = num(p.offY, 0);
  const s0 = Math.max(0, num(p.size, 0.14)), s1 = Math.max(0, num(p.sizeEnd, 0)), a0 = num(p.alpha, 1), a1 = num(p.alphaEnd, 0), aim = String(p.aim || 'up');
  const fi = Math.min(0.5, Math.max(0, num(p.fadeIn, 0))), sc = String(p.sizeCurve || 'linear'), ac = String(p.alphaCurve || 'linear');
  const shapeId = { dot: 0, soft: 1, square: 2, ring: 3 }[String(p.shape || 'soft')] || 0;
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), siz = new Float32Array(MAX);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('acol', new THREE.BufferAttribute(col, 4)); geo.setAttribute('size', new THREE.BufferAttribute(siz, 1)); geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: p.glow ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { scale: { value: 600 }, shape: { value: shapeId } },
    vertexShader: 'attribute float size;attribute vec4 acol;varying vec4 vc;uniform float scale;void main(){vc=acol;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=max(1.0,size*scale/max(0.001,-mv.z));gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'varying vec4 vc;uniform float shape;void main(){vec2 c=gl_PointCoord-0.5;float d=length(c);float a=1.0;if(shape<0.5){if(d>0.5)discard;}else if(shape<1.5){if(d>0.5)discard;a=pow(1.0-2.0*d,1.5);}else if(shape>2.5){if(d>0.5||d<0.36)discard;}gl_FragColor=vec4(vc.rgb,vc.a*a);}',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; const t0 = performance.now(), tmp = new THREE.Color(), g = new THREE.Group();
  const playing = !!env && (typeof env.__pt === 'function' || typeof env.running === 'boolean'); // a running game or this plugin's preview; the scene editor view stays still
  const frozenT = burst ? life * 0.4 : maxLife * 1.5; let painted = false;
  const clock = env && typeof env.__pt === 'function' ? env.__pt : playing ? () => (performance.now() - t0) / 1000 : () => frozenT; // the preview supplies its own clock (pause / speed)
  g.userData.count = 0;
  pts.onBeforeRender = function (renderer, scene, camera) {
    if (!playing) { if (painted) return; painted = true; } // editor: work out the still picture once, then do nothing per frame
    let t = clock();
    if (burst) { if (!loop && t > maxLife) { geo.setDrawRange(0, 0); g.userData.count = 0; return; } t = t % cycle; }
    let k0 = 0, k1 = -1; if (burst) k1 = burst - 1; else if (rate > 0) { k1 = Math.floor(t * rate); k0 = Math.max(0, Math.floor((t - maxLife) * rate), k1 - MAX + 1); }
    try { const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y, fov = camera.fov ? (camera.fov * Math.PI) / 180 : 1; mat.uniforms.scale.value = h / (2 * Math.tan(fov / 2)); } catch (e) { /* keep the last scale */ }
    let n = 0;
    for (let k = k0; k <= k1 && n < MAX; k++) {
      const age = t - (burst ? 0 : k / rate); if (age < 0) continue;
      const lk = life * (1 + (R(k, 1) * 2 - 1) * lv); if (age >= lk) continue;
      const u = age / lk, th = spread * Math.sqrt(R(k, 2)), ph = R(k, 9) * Math.PI * 2, sp = speed * (1 + (R(k, 3) * 2 - 1) * sv);
      let dx, dy, dz; const st = Math.sin(th), ct = Math.cos(th);
      if (aim === 'out') { dx = ct; dy = st * Math.cos(ph); dz = st * Math.sin(ph); } else { dx = st * Math.cos(ph); dy = (aim === 'down' ? -1 : 1) * ct; dz = st * Math.sin(ph); }
      const f = drag > 0 ? (1 - Math.exp(-drag * age)) / drag : age, aa = R(k, 4) * Math.PI * 2;
      let ox, oz; if (ash === 'line') { ox = (R(k, 5) * 2 - 1) * area; oz = 0; } else if (ash === 'ring') { ox = Math.cos(aa) * area; oz = Math.sin(aa) * area; } else { const rr = area * Math.sqrt(R(k, 5)); ox = Math.cos(aa) * rr; oz = Math.sin(aa) * rr; }
      pos[n * 3] = dx * sp * f + 0.5 * wind * age * age + ox; pos[n * 3 + 1] = dy * sp * f - 0.5 * grav * age * age + offY; pos[n * 3 + 2] = dz * sp * f + oz;
      if (rnd) tmp.copy(c0).lerp(c1, R(k, 7)); else if (three) { if (u < 0.5) tmp.copy(c0).lerp(cm, u * 2); else tmp.copy(cm).lerp(c1, (u - 0.5) * 2); } else tmp.copy(c0).lerp(c1, u);
      const al = Math.max(0, Math.min(1, (a0 + (a1 - a0) * E(ac, u)) * (fi > 0 ? Math.min(1, u / fi) : 1) * (o.alpha == null ? 1 : o.alpha)));
      col[n * 4] = tmp.r; col[n * 4 + 1] = tmp.g; col[n * 4 + 2] = tmp.b; col[n * 4 + 3] = al; siz[n] = (s0 + (s1 - s0) * E(sc, u)) * (0.75 + R(k, 6) * 0.5); n++;
    }
    g.userData.count = n; geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; geo.attributes.acol.needsUpdate = true; geo.attributes.size.needsUpdate = true;
  };
  g.add(pts); return g;
}

vx.game.registerObjectType({
  type: 'particles2d', label: 'Particles 2D', icon: '✨', dim: '2d', category: 'Plugins', w: 40, h: 40, color: '#ffe08a',
  props: Object.assign({}, presetOf(PRESETS[0], '2d').props), schema: STRIP(SCHEMA2), draw: draw2D,
});
vx.game.registerObjectType({
  type: 'particles3d', label: 'Particles 3D', icon: '🎇', dim: '3d', category: 'Plugins', w: 1, h: 1, d: 1, color: '#ffe08a',
  props: Object.assign({}, presetOf(PRESETS[0], '3d').props), schema: STRIP(SCHEMA3), build: build3D,
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* The editor                                                                                                           */
/* ------------------------------------------------------------------------------------------------------------------ */
const CSS = `
.pe-wrap{container-type:inline-size;min-width:0}
.pe{display:grid;grid-template-columns:minmax(300px,1.25fr) minmax(300px,1fr);gap:16px;align-items:start;color:var(--text,#d9dde6);font-size:12.5px}
@container (max-width:720px){.pe{grid-template-columns:minmax(0,1fr)}.pe-stage{position:static!important}}
.pe *{box-sizing:border-box}
.pe-stage{display:flex;flex-direction:column;gap:8px;position:sticky;top:0;min-width:0}
.pe-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.pe-bar .sp{flex:1}
.pe-seg{display:inline-flex;border:1px solid var(--border,#2c3445);border-radius:8px;overflow:hidden;background:var(--bg2,#151921)}
.pe-seg button{border:0;background:transparent;color:inherit;padding:5px 12px;cursor:pointer;font:inherit;font-weight:600}
.pe-seg button:hover{background:var(--hover,#ffffff10)}.pe-seg button.on{background:var(--accent,#6c8cff);color:#fff}
.pe-ic{border:1px solid var(--border,#2c3445);background:var(--bg2,#151921);color:inherit;border-radius:8px;padding:5px 10px;cursor:pointer;font:inherit}
.pe-ic:hover:not(:disabled){border-color:var(--accent,#6c8cff)}.pe-ic:disabled{opacity:.4;cursor:default}.pe-ic.on{border-color:var(--accent,#6c8cff);color:var(--accent,#6c8cff)}
.pe select,.pe input[type=text],.pe input[type=number]{background:var(--bg3,#1c212b);color:var(--text,#d9dde6);border:1px solid var(--border,#2c3445);border-radius:7px;padding:4px 7px;font:inherit;color-scheme:inherit;min-width:0}
.pe select option{background:var(--bg2,#151921);color:var(--text,#d9dde6)}
.pe-view{position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--border,#2c3445);background:#0b0e14;line-height:0}
.pe-view canvas{display:block;width:100%;aspect-ratio:520/320;touch-action:none;cursor:grab}
.pe-hud{position:absolute;left:8px;bottom:8px;font:11px/1.3 ui-monospace,Consolas,monospace;background:rgba(8,10,15,.7);color:#cfe3ff;padding:3px 9px;border-radius:6px;pointer-events:none}
.pe-hint{position:absolute;right:8px;bottom:8px;font:11px/1.3 system-ui;background:rgba(8,10,15,.55);color:#aab6cc;padding:3px 9px;border-radius:6px;pointer-events:none}
.pe-act{display:flex;flex-wrap:wrap;gap:6px}.pe-act .btn{flex:1;min-width:110px}
.pe-side{display:flex;flex-direction:column;gap:10px;min-width:0}
.pe-tabs{display:flex;border-bottom:1px solid var(--border,#2c3445);gap:2px}
.pe-tabs button{border:0;background:transparent;color:var(--muted,#97a0b2);padding:8px 14px;cursor:pointer;font:inherit;font-weight:600;border-bottom:2px solid transparent;margin-bottom:-1px}
.pe-tabs button:hover{color:var(--text,#d9dde6)}.pe-tabs button.on{color:var(--text,#d9dde6);border-bottom-color:var(--accent,#6c8cff)}
.pe-pane{display:flex;flex-direction:column;gap:7px;min-width:0}
.pe-row{display:grid;grid-template-columns:minmax(90px,38%) minmax(0,1fr) 24px;gap:8px;align-items:center}
.pe-row>span:first-child{color:var(--muted,#97a0b2);line-height:1.25}
.pe-row .ctl{display:flex;gap:6px;align-items:center;min-width:0}.pe-row .ctl input[type=range]{flex:1;min-width:0;accent-color:var(--accent,#6c8cff)}.pe-row .ctl input[type=number]{width:66px}
.pe-row .ctl select,.pe-row .ctl input[type=text]{flex:1}
.pe-row input[type=color],.pe-sw{width:34px;height:26px;padding:0;border:1px solid var(--border,#2c3445);border-radius:6px;background:none;cursor:pointer;flex:none}
.pe-reset{border:0;background:transparent;color:var(--accent,#6c8cff);cursor:pointer;font-size:14px;padding:0;opacity:.9}.pe-reset:disabled{opacity:.18;cursor:default}
.pe-h{font-size:11px;font-weight:700;color:var(--muted,#97a0b2);margin:8px 0 0;letter-spacing:.02em}
.pe-ramp{height:16px;border-radius:8px;border:1px solid var(--border,#2c3445)}
.pe-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px}
.pe-card{position:relative;border:1px solid var(--border,#2c3445);border-radius:10px;background:var(--bg2,#151921);cursor:pointer;overflow:hidden;text-align:center;padding:0;color:inherit;font:inherit}
.pe-card:hover,.pe-card:focus-visible{border-color:var(--accent,#6c8cff);outline:none}
.pe-card canvas{display:block;width:100%;aspect-ratio:1;background:#0b0e14}.pe-card b{display:block;padding:5px 4px;font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pe-card .ph{display:grid;place-items:center;aspect-ratio:1;background:#0b0e14;font-size:26px}
.pe-card .x{position:absolute;top:3px;right:3px;width:20px;height:20px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;cursor:pointer;line-height:1;font-size:13px;padding:0}
.pe-empty{color:var(--muted,#97a0b2);padding:4px 2px}
`;
function injectCss() { if (document.getElementById('pe-css')) return; const s = document.createElement('style'); s.id = 'pe-css'; s.textContent = CSS; document.head.append(s); }

const clone = (x) => JSON.parse(JSON.stringify(x));
const isHex = (s) => /^#[0-9a-f]{6}$/i.test(String(s));
const TYPE_OF = { '2d': 'particles2d', '3d': 'particles3d' };
const BGS = { dark: ['Dark', '#10131a', '#10131a'], light: ['Light', '#e6eaf2', '#d9dee8'], black: ['Black', '#000000', '#000000'], checker: ['Checker', '#2a2f3a', '#2a2f3a'] };
const userPresets = () => { try { const a = vx.settings.get('presets', []); return Array.isArray(a) ? a.filter((x) => x && typeof x.name === 'string' && x.props && typeof x.props === 'object' && (x.dim === '2d' || x.dim === '3d')) : []; } catch { return []; } };
const gameCtl = () => { try { return vx.game.editor(); } catch { return null; } };
const hsl = (h, s, l) => { const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return '#' + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join(''); };

function randomLook() {
  const rr = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)], hue = Math.random() * 360, burst = Math.random() < 0.25;
  const p = Object.assign({}, DEF2, { rate: burst ? 0 : Math.round(rr(20, 120)), burst: burst ? Math.round(rr(20, 100)) : 0, life: +rr(0.5, 3).toFixed(1), speed: Math.round(rr(30, 300)), spread: Math.round(rr(10, 360)), gravity: Math.round(rr(-150, 300)), drag: +rr(0, 2).toFixed(1), size: Math.round(rr(4, 24)), sizeEnd: Math.round(rr(0, 14)), shape: pick(['dot', 'star', 'spark', 'ring', 'square']), glow: Math.random() < 0.6 ? 1 : 0, spin: Math.round(rr(-240, 240)), seed: Math.round(rr(1, 999)), area: Math.round(rr(0, 30)), sizeCurve: pick(['linear', 'in', 'out', 'smooth']), colorEnd: hsl((hue + rr(30, 160)) % 360, 0.9, 0.5), fadeIn: pick([0, 0.05, 0.1]) });
  return { color: hsl(hue, 0.95, 0.65), props: p };
}

function buildEditor() {
  injectCss();
  const h = VX.h, ctl0 = gameCtl();
  const st = { dim: ctl0 && ctl0.scene && ctl0.scene.dim === '3d' ? '3d' : '2d', color: PRESETS[0].c, props: {}, bg: 'dark', grid: true, paused: false, speed: 1, zoom: 1, tab: 'library' };
  st.props = clone(presetOf(PRESETS[0], st.dim).props);
  const snap = () => JSON.stringify({ d: st.dim, c: st.color, p: st.props });
  let hist = [snap()], hi = 0;

  /* ---- stage ---------------------------------------------------------------------------------------------------- */
  const holder = h('div', { class: 'pe-view' }), hud = h('div', { class: 'pe-hud' }, ' '), hint = h('div', { class: 'pe-hint' }, ' ');
  let cv = null, kind = '', three = null, ctx2 = null, clock = 0.001, last = performance.now(), alive = true, seen = false, yaw = 0.6, pitch = 0.3, dist = 6, drag = null, fps = 0, fpsN = 0, fpsT = last, count = 0;
  const obj = () => ({ type: TYPE_OF[st.dim], props: st.props, color: st.color, alpha: 1, w: 40, h: 40, d: 1 });
  const env3 = { __pt: () => clock };
  function rebuild3() {
    if (!three) return; if (three.node) three.scene.remove(three.node); three.node = null;
    try { three.node = build3D(window.THREE, obj(), env3); three.scene.add(three.node); } catch (e) { vx.log('3D preview', e && e.message); }
  }
  function newCanvas() {
    if (three) { try { three.r.dispose(); } catch { /* gone */ } three = null; } ctx2 = null;
    cv = h('canvas', { width: 780, height: 480 });
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; cv.style.cursor = 'grabbing'; try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ } });
    cv.addEventListener('pointermove', (e) => { if (!drag) return; if (kind === '3d') { yaw -= (e.clientX - drag.x) * 0.01; pitch = Math.max(-0.2, Math.min(1.3, pitch + (e.clientY - drag.y) * 0.01)); } drag = { x: e.clientX, y: e.clientY }; });
    const up = () => { drag = null; cv.style.cursor = ''; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const k = 1 + Math.sign(e.deltaY) * 0.1; if (kind === '3d') dist = Math.max(2, Math.min(20, dist * k)); else st.zoom = Math.max(0.4, Math.min(4, st.zoom / k)); }, { passive: false });
    holder.textContent = ''; holder.append(cv, hud, hint);
  }
  function setKind(k) {
    if (k === kind) return; kind = k; newCanvas();
    if (k === '3d') {
      try {
        const T = window.THREE, r = new T.WebGLRenderer({ canvas: cv, antialias: true }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(780, 480, false);
        const scene = new T.Scene(), grid = new T.GridHelper(10, 20, 0x3a4458, 0x232a38); scene.add(grid); three = { T, r, scene, grid, cam: new T.PerspectiveCamera(50, 780 / 480, 0.1, 100), node: null }; rebuild3();
      } catch (e) { three = null; kind = 'fallback'; newCanvas(); }
    }
    if (!three) { try { ctx2 = cv.getContext('2d'); } catch { ctx2 = null; } }
    hint.textContent = kind === '3d' ? 'Drag to look around · scroll to zoom' : 'Scroll to zoom';
  }
  function paint2D() {
    const W = cv.width, H = cv.height, bg = BGS[st.bg];
    ctx2.setTransform(1, 0, 0, 1, 0, 0);
    if (st.bg === 'checker') { for (let y = 0; y < H; y += 24) for (let x = 0; x < W; x += 24) { ctx2.fillStyle = ((x + y) / 24) % 2 ? '#2b303c' : '#232833'; ctx2.fillRect(x, y, 24, 24); } } else { ctx2.fillStyle = bg[1]; ctx2.fillRect(0, 0, W, H); }
    ctx2.save(); ctx2.translate(W / 2, H * 0.64); ctx2.scale(st.zoom * 1.5, st.zoom * 1.5);
    if (st.grid) { ctx2.strokeStyle = st.bg === 'light' ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.07)'; ctx2.lineWidth = 1 / (st.zoom * 1.5); ctx2.beginPath(); for (let x = -1200; x <= 1200; x += 40) { ctx2.moveTo(x, -900); ctx2.lineTo(x, 900); } for (let y = -900; y <= 900; y += 40) { ctx2.moveTo(-1200, y); ctx2.lineTo(1200, y); } ctx2.stroke(); ctx2.strokeStyle = 'rgba(108,140,255,.55)'; ctx2.beginPath(); ctx2.moveTo(-10, 0); ctx2.lineTo(10, 0); ctx2.moveTo(0, -10); ctx2.lineTo(0, 10); ctx2.stroke(); }
    const o = obj(); if (st.dim === '3d') { o.props = Object.assign({}, DEF2); o.type = 'particles2d'; }
    try { count = draw2D(ctx2, o, { time: Math.max(0.001, clock), __live: true }) || 0; } catch (e) { count = 0; /* a bad value while typing */ }
    ctx2.restore();
    if (st.dim === '3d') { ctx2.fillStyle = '#fff'; ctx2.font = '15px system-ui'; ctx2.fillText('3D preview needs WebGL – showing a 2D sample', 14, 24); }
  }
  function frame(now) {
    if (!alive) return; if (cv && cv.isConnected) seen = true; else if (seen) { alive = false; if (three) { try { three.r.dispose(); } catch { /* gone */ } } return; }
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; if (!st.paused) clock += dt * st.speed;
    fpsN++; if (now - fpsT >= 500) { fps = Math.round((fpsN * 1000) / (now - fpsT)); fpsN = 0; fpsT = now; }
    if (st.dim === '3d' && window.THREE) setKind('3d'); else if (kind !== '2d' && kind !== 'fallback') setKind('2d');
    if (three) {
      const { r, scene, cam, T, grid } = three; cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + 1.2, Math.cos(yaw) * Math.cos(pitch) * dist); cam.lookAt(0, 1.2, 0); if (!drag && !st.paused) yaw += 0.003 * st.speed;
      scene.background = new T.Color(BGS[st.bg][2]); grid.visible = st.grid; r.render(scene, cam); count = three.node ? three.node.userData.count | 0 : 0;
    } else if (ctx2) paint2D();
    hud.textContent = count + ' particles · ' + fps + ' fps · ' + (st.paused ? 'paused' : st.speed + '×');
  }

  /* ---- history -------------------------------------------------------------------------------------------------- */
  const undoB = h('button', { type: 'button', class: 'pe-ic', title: 'Undo (Ctrl+Z)', onclick: () => step(-1) }, '↶'), redoB = h('button', { type: 'button', class: 'pe-ic', title: 'Redo (Ctrl+Y)', onclick: () => step(1) }, '↷');
  const updHist = () => { undoB.disabled = hi <= 0; redoB.disabled = hi >= hist.length - 1; };
  function commit() { const s = snap(); if (s === hist[hi]) return; hist.length = hi + 1; hist.push(s); if (hist.length > 100) hist.shift(); hi = hist.length - 1; updHist(); }
  function step(d) { const n = hi + d; if (n < 0 || n >= hist.length) return; hi = n; const j = JSON.parse(hist[hi]); st.dim = j.d; st.color = j.c; st.props = j.p; if (three) rebuild3(); fillDim(); render(); updHist(); }

  /* ---- fields --------------------------------------------------------------------------------------------------- */
  const live = () => { if (three) rebuild3(); };
  function reset(f) { const d = defaults(st.dim)[f.key]; if (d !== undefined) st.props[f.key] = d; live(); commit(); render(); }
  function numCtl(f, v, set) {
    const r = h('input', { type: 'range', min: f.min, max: f.max, step: f.step }); r.value = v;
    const n = h('input', { type: 'number', min: f.min, max: f.max, step: f.step }); n.value = v;
    r.addEventListener('input', () => { n.value = r.value; set(+r.value); }); r.addEventListener('change', commit);
    n.addEventListener('change', () => { const x = Math.min(f.max, Math.max(f.min, parseFloat(n.value))); if (Number.isFinite(x)) { n.value = x; r.value = x; set(x); commit(); } else n.value = r.value; });
    return [r, n];
  }
  function colorCtl(val, set, done) {
    const c = h('input', { type: 'color' }); c.value = isHex(val) ? val : '#ffffff'; const t = h('input', { type: 'text', maxlength: 7, style: 'width:78px;flex:none', spellcheck: 'false' }); t.value = c.value;
    c.addEventListener('input', () => { t.value = c.value; set(c.value); }); c.addEventListener('change', done);
    t.addEventListener('change', () => { let x = t.value.trim(); if (/^[0-9a-f]{6}$/i.test(x)) x = '#' + x; if (isHex(x)) { c.value = x; t.value = x.toLowerCase(); set(c.value); done(); } else t.value = c.value; });
    return [c, t];
  }
  function row(label, controls, resetBtn, title) { return h('div', { class: 'pe-row', title: title || '' }, h('span', {}, label), h('div', { class: 'ctl' }, ...controls), resetBtn || h('span', {})); }
  function field(f) {
    const key = f.key, d = defaults(st.dim)[key], v = st.props[key] == null ? d : st.props[key]; let ctls;
    const set = (val) => { st.props[key] = val; live(); };
    if (f.type === 'number') ctls = numCtl(f, v, set);
    else if (f.type === 'color') ctls = colorCtl(v, set, commit);
    else if (f.type === 'select') { const c = h('select', {}, f.options.map(([val, lab]) => h('option', { value: val }, lab))); c.value = f.options.some((o) => o[0] === String(v)) ? String(v) : f.options[0][0]; c.addEventListener('change', () => { set(c.value); commit(); if (key === 'colorStops') render(); }); ctls = [c]; }
    else { const c = h('input', { type: 'text', maxlength: 4, placeholder: 'e.g. ⭐' }); c.value = v == null ? '' : v; c.addEventListener('input', () => set(c.value)); c.addEventListener('change', commit); ctls = [c]; }
    const same = String(v) === String(d), rb = h('button', { type: 'button', class: 'pe-reset', title: same ? 'Already the default' : 'Back to the default (' + d + ')', onclick: () => reset(f) }, '↺'); rb.disabled = same;
    return row(f.label, ctls, rb);
  }
  const ramp = () => { const m = String(st.props.colorStops) === '3' && st.props.colorMode !== 'random'; const a = [st.color, m ? st.props.colorMid : null, st.props.colorEnd].filter(Boolean); return h('div', { class: 'pe-ramp', title: 'Colour over a particle\'s life', style: 'background:linear-gradient(90deg,' + a.map((x) => (isHex(x) ? x : '#fff')).join(',') + ')' }); };

  /* ---- panes ---------------------------------------------------------------------------------------------------- */
  const pane = h('div', { class: 'pe-pane' }), tabs = h('div', { class: 'pe-tabs' });
  const TABS = [['library', 'Library'], ['Emitter', 'Emitter'], ['Motion', 'Motion'], ['Look', 'Look']];
  function thumb(p2d, color) {
    const c = h('canvas', { width: 96, height: 96 }); try {
      const x = c.getContext('2d'); x.fillStyle = '#0b0e14'; x.fillRect(0, 0, 96, 96); const pr = Object.assign({}, DEF2, p2d), life = pr.life || 1, mx = life * (1 + (pr.lifeVar == null ? 0.4 : pr.lifeVar));
      const ext = Math.max(40, Math.min(220, (pr.speed || 60) * life * 0.9)); const sc = Math.min(1, 40 / ext * 1.5); x.translate(48, 66); x.scale(sc, sc);
      draw2D(x, { props: pr, color: color, alpha: 1 }, { time: pr.burst ? life * 0.45 : mx * 1.4 });
    } catch { /* blank thumbnail */ } return c;
  }
  function card(name, p2d, color, onload, ondel) {
    const b = h('button', { type: 'button', class: 'pe-card', title: 'Load "' + name + '"', onclick: onload }, p2d ? thumb(p2d, color) : h('div', { class: 'ph' }, '🎇'), h('b', {}, name));
    if (ondel) { const x = h('button', { type: 'button', class: 'x', title: 'Delete this preset', onclick: (e) => { e.stopPropagation(); ondel(); } }, '×'); const w = h('div', { style: 'position:relative' }, b, x); return w; } return b;
  }
  function act(fn) { return async () => { try { await fn(); } catch (e) { vx.ui.toast((e && e.message) || 'That did not work', 'error'); } }; }
  function load(pr, label) { clock = 0.001; st.color = isHex(pr.color) ? pr.color : st.color; st.props = Object.assign(clone(defaults(st.dim)), clone(pr.props)); live(); commit(); render(); if (label) vx.ui.toast('Loaded ' + label); }
  function library() {
    const g = h('div', { class: 'pe-gal' }); for (const p of PRESETS) g.append(card(p.name, p.p && Object.assign({}, p.p), p.c, () => load(presetOf(p, st.dim), p.name)));
    const mine = userPresets().filter((x) => x.dim === st.dim), mg = h('div', { class: 'pe-gal' });
    for (const m of mine) mg.append(card(m.name, m.dim === '2d' ? m.props : null, m.color, () => load(m, m.name), act(async () => { if (!(await vx.ui.confirm('Delete the preset "' + m.name + '"?', 'Delete'))) return; await vx.settings.set('presets', userPresets().filter((x) => !(x.name === m.name && x.dim === m.dim))); render(); })));
    pane.append(h('div', { class: 'pe-h' }, 'Presets'), g, h('div', { class: 'pe-h' }, 'My presets (' + st.dim.toUpperCase() + ')'), mine.length ? mg : h('div', { class: 'pe-empty' }, 'Nothing saved yet. Design a look, then press Save preset.'),
      h('div', { class: 'pe-h' }, 'Tools'),
      h('div', { class: 'pe-act' },
        h('button', { type: 'button', class: 'btn sm', onclick: act(async () => { const name = ((await vx.ui.prompt('Name for this preset', '')) || '').trim().slice(0, 40); if (!name) return; const all = userPresets().filter((x) => !(x.name === name && x.dim === st.dim)); all.push({ name, dim: st.dim, color: st.color, props: clone(st.props) }); await vx.settings.set('presets', all); render(); vx.ui.toast('Preset saved'); }) }, '💾 Save preset'),
        h('button', { type: 'button', class: 'btn sm', title: 'A random new look', onclick: () => { const r = randomLook(); load(st.dim === '3d' ? { color: r.color, props: to3d(r.props) } : r); } }, '🎲 Randomize'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => { st.color = DEFAULT_COLOR; st.props = clone(defaults(st.dim)); live(); commit(); render(); } }, 'Reset all')),
      h('div', { class: 'pe-act' },
        h('button', { type: 'button', class: 'btn sm', onclick: act(async () => { const t = JSON.stringify({ vextraParticles: 1, dim: st.dim, color: st.color, props: st.props }); try { await navigator.clipboard.writeText(t); vx.ui.toast('Copied'); } catch { await vx.ui.prompt('Copy this text', t); } }) }, 'Copy JSON'),
        h('button', { type: 'button', class: 'btn sm', onclick: act(pasteJson) }, 'Paste JSON')));
  }
  async function pasteJson() {
    const t = await vx.ui.prompt('Paste the particle JSON', ''); if (!t) return; let j; try { j = JSON.parse(t); } catch { throw new Error('That is not valid JSON.'); }
    if (!j || j.vextraParticles !== 1 || !j.props || typeof j.props !== 'object') throw new Error('This is not a Vextra particle effect.');
    st.dim = j.dim === '3d' ? '3d' : '2d'; const clean = {};
    for (const f of st.dim === '3d' ? SCHEMA3 : SCHEMA2) { const x = j.props[f.key]; if (f.type === 'number' && Number.isFinite(+x) && x !== null && x !== '') clean[f.key] = Math.min(f.max, Math.max(f.min, +x)); else if (f.type === 'color' && isHex(x)) clean[f.key] = x; else if (f.type === 'select' && f.options.some((o) => o[0] === x)) clean[f.key] = x; else if (f.type === 'text' && typeof x === 'string') clean[f.key] = x.slice(0, 4); }
    fillDim(); load({ color: j.color, props: clean });
  }
  function render() {
    tabs.textContent = ''; for (const [id, lab] of TABS) tabs.append(h('button', { type: 'button', class: st.tab === id ? 'on' : '', onclick: () => { st.tab = id; render(); } }, lab));
    pane.textContent = ''; if (st.tab === 'library') return library();
    const sch = (st.dim === '3d' ? SCHEMA3 : SCHEMA2).filter((f) => f.grp === st.tab && !(f.key === 'colorMid' && String(st.props.colorStops) !== '3'));
    if (st.tab === 'Look') {
      pane.append(h('div', { class: 'pe-h' }, 'Colour'), ramp(), row('Colour at start', colorCtl(st.color, (c) => { st.color = c; live(); }, commit)));
      const colors = sch.filter((f) => ['colorMode', 'colorStops', 'colorMid', 'colorEnd'].includes(f.key)), shape = sch.filter((f) => ['shape', 'emoji', 'glow'].includes(f.key)), over = sch.filter((f) => !colors.includes(f) && !shape.includes(f));
      for (const f of colors) pane.append(field(f)); pane.append(h('div', { class: 'pe-h' }, 'Shape'));
      for (const f of shape) pane.append(field(f)); pane.append(h('div', { class: 'pe-h' }, 'Over each particle\'s life'));
      for (const f of over) pane.append(field(f)); return;
    }
    for (const f of sch) pane.append(field(f));
  }

  /* ---- stage controls ------------------------------------------------------------------------------------------- */
  const dimBtns = ['2d', '3d'].map((d) => h('button', { type: 'button', onclick: () => setDim(d) }, d === '2d' ? '2D' : '3D'));
  const fillDim = () => dimBtns.forEach((b, i) => b.classList.toggle('on', (i ? '3d' : '2d') === st.dim));
  function setDim(d) { if (d === st.dim) return; const keep = st.color; st.dim = d; st.props = clone(defaults(d)); st.color = keep; if (kind === '3d' && d === '2d') kind = ''; fillDim(); live(); commit(); render(); }
  const playB = h('button', { type: 'button', class: 'pe-ic', title: 'Pause / play the preview', onclick: () => { st.paused = !st.paused; playB.textContent = st.paused ? '▶ Play' : '❚❚ Pause'; } }, '❚❚ Pause');
  const speedSel = h('select', { title: 'Preview speed' }, [0.25, 0.5, 1, 2].map((x) => h('option', { value: x }, x + '×'))); speedSel.value = '1'; speedSel.addEventListener('change', () => { st.speed = +speedSel.value; });
  const bgSel = h('select', { title: 'Preview background' }, Object.entries(BGS).map(([k, v]) => h('option', { value: k }, v[0]))); bgSel.addEventListener('change', () => { st.bg = bgSel.value; });
  const gridB = h('button', { type: 'button', class: 'pe-ic on', title: 'Show / hide the grid', onclick: () => { st.grid = !st.grid; gridB.classList.toggle('on', st.grid); } }, '▦');
  const bar = h('div', { class: 'pe-bar' }, h('div', { class: 'pe-seg' }, ...dimBtns), playB, h('button', { type: 'button', class: 'pe-ic', title: 'Play the effect from the start', onclick: () => { clock = 0.001; } }, '↺'), speedSel, bgSel, gridB, h('span', { class: 'sp' }), undoB, redoB);

  const selected = () => { const c = gameCtl(); if (!c || !c.scene) return null; const id = (c.sel || [])[0]; return (c.scene.objects || []).find((o) => o.id === id && (o.type === 'particles2d' || o.type === 'particles3d')) || null; };
  const actions = h('div', { class: 'pe-act' },
    h('button', { type: 'button', class: 'btn primary', title: 'Put a Particles object into the open game', onclick: act(async () => {
      const c = gameCtl(); if (!c) throw new Error('Open a game first (File ▸ New game), then press Add to scene.');
      if (c.scene.dim !== st.dim) throw new Error('The open scene is ' + c.scene.dim.toUpperCase() + '. Switch the editor to ' + c.scene.dim.toUpperCase() + ' (buttons above the preview) or open a ' + st.dim.toUpperCase() + ' scene.');
      const o = c.addObject(TYPE_OF[st.dim]); if (!o) throw new Error('Could not add the object'); o.props = clone(st.props); o.color = st.color; c.commit && c.commit(); c.refreshView && c.refreshView(); vx.ui.toast('Particles added to the scene');
    }) }, '＋ Add to scene'),
    h('button', { type: 'button', class: 'btn', title: 'Copy these settings to the selected Particles object', onclick: act(async () => {
      const o = selected(); if (!o) throw new Error('Select a Particles object in the scene first.'); if (o.type !== TYPE_OF[st.dim]) throw new Error('The selected object is ' + (o.type === 'particles3d' ? '3D' : '2D') + ' – switch the editor to match.');
      o.props = clone(st.props); o.color = st.color; const c = gameCtl(); c.commit && c.commit(); c.refreshView && c.refreshView(); vx.ui.toast('Selected object updated');
    }) }, 'Update selected'),
    h('button', { type: 'button', class: 'btn', title: 'Read the settings of the selected Particles object', onclick: act(async () => {
      const o = selected(); if (!o) throw new Error('Select a Particles object in the scene first.'); st.dim = o.type === 'particles3d' ? '3d' : '2d'; fillDim(); load({ color: o.color, props: o.props || {} });
    }) }, 'Load from selected'));

  const root = h('div', { class: 'pe-wrap' }, h('div', { class: 'pe', tabindex: '0' }, h('div', { class: 'pe-stage' }, bar, holder, actions), h('div', { class: 'pe-side' }, tabs, pane)));
  root.firstChild.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') && e.target.type === 'text') return;
    const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : -1); } else if (k === 'y') { e.preventDefault(); step(1); }
  });
  fillDim(); updHist(); render(); requestAnimationFrame(frame);
  return root;
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Where it shows up                                                                                                    */
/* ------------------------------------------------------------------------------------------------------------------ */
vx.panels.register({ id: 'editor', title: 'Particles', icon: 'sparkles', render(container) { container.textContent = ''; container.append(buildEditor()); } });
vx.commands.register({ id: 'open', title: 'Particles: Open the editor', run: () => vx.ui.modal({ title: 'Particle Editor', body: buildEditor(), wide: true }) });
vx.docs.register({ id: 'guide', title: 'Particle Editor', markdown: '# Particle Editor\n\nOpen **Particles** in the side bar (or run **Particles: Open the editor** for a large window).\n\n- **Library** – preset gallery with pictures, your own presets, Randomize, Copy / Paste JSON.\n- **Emitter**, **Motion**, **Look** – every setting, with a ↺ to go back to the default.\n- **Undo / Redo** go back through every change (Ctrl+Z / Ctrl+Y).\n\nPress **Add to scene** to put the effect in the open game. The *Particles 2D* and *Particles 3D* objects are also in the object palette under **Plugins** and play while the game runs, including in exported games.' });
