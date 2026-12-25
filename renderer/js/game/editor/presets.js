/* Vextra game editor – preset behaviour bundles (VX.behaviorPresets).
   Each preset is written in VXScript as a bundle (a block with blocks inside). They live in the block palette under
   "Behavior Bundles"; click or drag one into a behaviour and it turns into ordinary blocks you can open and edit.
   “Edit as VXScript” on the behaviour shows the same text. */
(function () {
  /** a self-starting bundle: `rules` are VXScript `when …:` rules (4 spaces per level, written without the outer indent) */
  const bun = (name, rules) => `when block bundle name="${name}":\n    inside:\n` + rules.trim().split('\n').map((l) => '        ' + l).join('\n') + '\n';
  const keyHold = (k, axis, v) => `when key ${k} held:\n    set velocity ${axis} ${v}\nwhen key ${k} released:\n    set velocity ${axis} 0\n`;
  const P = [
    { id: 'walk2d', dim: '2d', name: 'Walk (top-down 2D)', desc: 'WASD or arrow keys move the object in four directions.', src: bun('Walk (top-down 2D)',
      keyHold('a', 'x', -220) + keyHold('d', 'x', 220) + keyHold('w', 'y', -220) + keyHold('s', 'y', 220) + keyHold('arrowleft', 'x', -220) + keyHold('arrowright', 'x', 220) + keyHold('arrowup', 'y', -220) + keyHold('arrowdown', 'y', 220)) },
    { id: 'run2d', dim: '2d', name: 'Run and jump (platformer 2D)', desc: 'A / D or the arrows run, Space / W / Up jumps when standing on something. Give the object a Dynamic physics body.', src: bun('Run and jump (2D)',
      keyHold('a', 'x', -240) + keyHold('d', 'x', 240) + keyHold('arrowleft', 'x', -240) + keyHold('arrowright', 'x', 240) + 'when key space:\n    jump 520\nwhen key w:\n    jump 520\nwhen key arrowup:\n    jump 520\n') },
    { id: 'follow2d', dim: '2d', name: 'Camera follows this object (2D)', desc: 'The camera follows the object this behaviour is on.', src: bun('Camera follows (2D)', 'when start:\n    camera follow\n') },
    { id: 'walk3d', dim: '3d', name: 'Walk (3D, camera relative)', desc: 'WASD or the arrows walk in the direction the camera faces.', src: bun('Walk (3D)',
      ['w:0:-5', 'arrowup:0:-5', 's:0:5', 'arrowdown:0:5', 'a:-5:0', 'arrowleft:-5:0', 'd:5:0', 'arrowright:5:0'].map((s) => { const [k, x, z] = s.split(':'); return `when key ${k} held:\n    block velocity mode=set x=${x} z=${z} space=camera\nwhen key ${k} released:\n    block velocity mode=set x=0 z=0\n`; }).join('')) },
    { id: 'look3d', dim: '3d', name: 'Look around (mouse)', desc: 'First-person camera on this object. Click the game to capture the mouse, move it to look, Esc releases it.', src: bun('Look around (3D)',
      'when start:\n    block camera action=mode3d mode=fps\n    camera follow\nwhen block lockedMouse sensitivity=1:\n    block camera action=look sensitivity=0.15\n') },
    { id: 'jump3d', dim: '3d', name: 'Jump (3D)', desc: 'Space jumps while standing on something. Needs a Dynamic physics body.', src: bun('Jump (3D)', 'when key space:\n    jump 8\n') },
    { id: 'spin', dim: 'both', name: 'Spin forever', desc: 'Turns the object at a steady speed.', src: bun('Spin forever', 'when start:\n    block spin mode=set speed=90 axis=y\n') },
    { id: 'patrol2d', dim: '2d', name: 'Patrol left and right', desc: 'Walks one way for two seconds, then turns around, and repeats.', src: bun('Patrol (2D)', 'when start:\n    set velocity x 80\nevery 2 seconds:\n    block velocity mode=multiply x=-1\n') },
  ];
  /** several presets that belong together; the palette inserts all of them at once */
  const BUNDLES = [
    { id: 'fps', name: 'First-person player (walk + look + jump)', dim: '3d', desc: 'Everything a first-person character needs: WASD walking, mouse look and jump.', parts: ['walk3d', 'look3d', 'jump3d'] },
    { id: 'platformer', name: 'Platformer player (run + jump + camera)', dim: '2d', desc: 'Run, jump and a camera that follows.', parts: ['run2d', 'follow2d'] },
    { id: 'topdown', name: 'Top-down player (walk + camera)', dim: '2d', desc: 'Four-way walking and a camera that follows.', parts: ['walk2d', 'follow2d'] },
  ];
  const byId = (id) => P.find((p) => p.id === id);
  /** every item the palette shows: bundles of presets first, then single presets */
  const items = (dim) => [...BUNDLES.map((b) => ({ id: b.id, name: b.name, desc: b.desc, dim: b.dim, group: true })), ...P.map((p) => ({ id: p.id, name: p.name, desc: p.desc, dim: p.dim }))].filter((i) => dim === 'both' || i.dim === 'both' || i.dim === dim);
  /** the VXScript text of a preset or of a group of presets */
  function source(id) { const b = BUNDLES.find((x) => x.id === id); const list = b ? b.parts.map(byId) : [byId(id)]; return list.filter(Boolean).map((p) => p.src).join(''); }
  /** → { nodes, wires } ready to insert into a graph, or throws with the VXScript error */
  function graph(id) {
    const src = source(id); if (!src) throw new Error('Unknown preset'); const r = VX.vxs.compile(src);
    if (r.errors.length) throw new Error('Preset “' + id + '” has an error on line ' + r.errors[0].line + ': ' + r.errors[0].message);
    const nodes = [], wires = []; let y = 0; for (const b of r.behaviors) { const top = Math.min(...b.graph.nodes.map((n) => n.y || 0)); b.graph.nodes.forEach((n) => { n.y = (n.y || 0) - top + y; }); nodes.push(...b.graph.nodes); wires.push(...b.graph.wires); y = Math.max(...nodes.map((n) => n.y || 0)) + 170; }
    return { nodes, wires };
  }
  VX.behaviorPresets = { list: P, bundles: BUNDLES, items, source, graph };
})();
