/* Vextra game editor – preset behaviours (VX.behaviorPresets). Ready-made code behaviours: pick one in the Logic tab
   (＋ ▾ Presets) or the object inspector; it is added as a normal behaviour you can read and change. */
(function () {
  const keys = `const down = (...k) => k.some((x) => input.isDown(x));`;
  const P = [
    { id: 'walk2d', dim: '2d', name: 'Player – walk (top-down 2D)', desc: 'WASD / arrow keys move in four directions; speed is a setting at the top.', code:
`const SPEED = 220; // units per second
${keys}
every(0.016, () => {
  const x = (down('d', 'arrowright') ? 1 : 0) - (down('a', 'arrowleft') ? 1 : 0);
  const y = (down('s', 'arrowdown') ? 1 : 0) - (down('w', 'arrowup') ? 1 : 0);
  const l = Math.hypot(x, y) || 1;
  self.vx = (x / l) * SPEED; self.vy = (y / l) * SPEED;
});` },
    { id: 'platformer2d', dim: '2d', name: 'Player – run & jump (platformer 2D)', desc: 'A/D or arrows run, Space / W / Up jumps when standing on something. Give the object a Dynamic physics body.', code:
`const SPEED = 240, JUMP = 520;
${keys}
every(0.016, () => {
  self.vx = ((down('d', 'arrowright') ? 1 : 0) - (down('a', 'arrowleft') ? 1 : 0)) * SPEED;
});
on('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'w' || e.key === 'arrowup') && self.grounded) self.vy = JUMP;
});` },
    { id: 'walk3d', dim: '3d', name: 'Player – walk (3D, camera relative)', desc: 'WASD / arrows walk in the direction the camera faces, Shift runs.', code:
`const WALK = 5, RUN = 9; // units per second
${keys}
every(0.016, () => {
  const f = (down('w', 'arrowup') ? 1 : 0) - (down('s', 'arrowdown') ? 1 : 0);
  const r = (down('d', 'arrowright') ? 1 : 0) - (down('a', 'arrowleft') ? 1 : 0);
  const l = Math.hypot(f, r) || 1, sp = down('shift') ? RUN : WALK, yaw = game.cam3d.yaw * Math.PI / 180;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  self.vx = ((fx * f + rx * r) / l) * sp; self.vz = ((fz * f + rz * r) / l) * sp;
});` },
    { id: 'look3d', dim: '3d', name: 'Player – look around (mouse / touch)', desc: 'Click the game to capture the mouse, then move it to turn the camera. Touch: drag. Esc releases.', code:
`const SENS = 0.15, FIRST_PERSON = true;
const cam = game.cam3d;
if (FIRST_PERSON) { cam.mode = 'fps'; cam.follow = self; }
self.cleanups.push(game.input.on('mousedown', () => game.input.lock(true)));
self.cleanups.push(game.input.on('lockedmove', (m) => {
  cam.yaw -= m.dx * SENS;
  cam.pitch = Math.max(-85, Math.min(85, cam.pitch - m.dy * SENS));
  if (FIRST_PERSON) self.ry = cam.yaw;
}));` },
    { id: 'jump3d', dim: '3d', name: 'Player – jump (3D)', desc: 'Space jumps while standing on something. Needs a Dynamic or Kinematic (gravity) body.', code:
`const JUMP = 8;
on('keydown', (e) => { if (e.key === ' ' && self.grounded) self.vy = JUMP; });` },
    { id: 'follow2d', dim: '2d', name: 'Camera – follow this object', desc: 'The camera smoothly follows the object it is attached to.', code:
`game.camera2d.follow = self; game.camera2d.lerp = 0.1;` },
    { id: 'spin', dim: 'both', name: 'Spin forever', desc: 'Turns the object around at a steady speed.', code: `self.spin = 90; // degrees per second` },
    { id: 'patrol2d', dim: '2d', name: 'Patrol left and right', desc: 'Walks back and forth around its start position.', code:
`const RANGE = 120, SPEED = 80; const x0 = self.x; let dir = 1;
every(0.016, () => { if (self.x > x0 + RANGE) dir = -1; if (self.x < x0 - RANGE) dir = 1; self.vx = dir * SPEED; });` },
  ];
  /** bundles of several presets that belong together */
  const BUNDLES = [
    { id: 'fps', name: 'First-person player (walk + look + jump)', dim: '3d', parts: ['walk3d', 'look3d', 'jump3d'] },
    { id: 'plat', name: 'Platformer player (run + jump + camera)', dim: '2d', parts: ['platformer2d', 'follow2d'] },
    { id: 'topdown', name: 'Top-down player (walk + camera)', dim: '2d', parts: ['walk2d', 'follow2d'] },
  ];
  const byId = (id) => P.find((p) => p.id === id);
  /** adds the preset(s) to the project's behaviours; returns the new behaviour ids */
  function install(project, id) {
    const bun = BUNDLES.find((b) => b.id === id); const list = bun ? bun.parts.map(byId) : [byId(id)]; const out = [];
    for (const p of list) if (p) { const bid = 'b_' + p.id + '_' + Math.random().toString(36).slice(2, 6); project.behaviors[bid] = { id: bid, name: p.name, mode: 'code', graph: { nodes: [], wires: [] }, code: p.code }; out.push(bid); }
    return out;
  }
  VX.behaviorPresets = { list: P, bundles: BUNDLES, install };
})();
