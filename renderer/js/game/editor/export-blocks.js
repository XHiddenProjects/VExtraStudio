/* Vextra Studio – block graph → real source code for the engine exports.
 *   VX.blockExport.translate(project, 'gd' | 'cs' | 'cpp')  → { scripts:[{ id, name, cls, files:[{path,data}], used, unsupported:[{type,why}] }], coverage }
 * GDScript (Godot 4.8), C# (Unity 6) and C++ (Unreal Engine 5.9 UActorComponent) are produced from the SAME node emitters through a small language adapter,
 * so a block means the same thing in all three. Each node becomes one function; every wire becomes a call; triggers hook into the engine's start / per-frame callbacks.
 * Blocks that need Vextra's own runtime (microphone, payments, Bluetooth, custom JavaScript …) are NOT translated: they are listed in the file header
 * and kept as a comment, never silently dropped. Signal values are numbers (strings travel only inside Text / Label blocks). */
(function () {
  const LANGS = {
    gd: { ext: 'gd', name: 'GDScript', nan: 'NAN', f: (n) => { const s = String(+(+n).toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; }, str: (s) => JSON.stringify(String(s)), and: '&&', or: '||' },
    cs: { ext: 'cs', name: 'C#', nan: 'float.NaN', f: (n) => String(+(+n).toFixed(5)) + 'f', str: (s) => JSON.stringify(String(s)), and: '&&', or: '||' },
    cpp: { ext: 'cpp', name: 'C++', nan: 'NAN', f: (n) => { const s = String(+(+n).toFixed(5)); return (/[.e]/.test(s) ? s : s + '.0') + 'f'; }, str: (s) => 'TEXT(' + JSON.stringify(String(s)) + ')', and: '&&', or: '||' }
  };
  const ident = (s, d) => { let v = String(s == null ? '' : s).replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, ''); if (!v) v = d || 'Behaviour'; if (/^\d/.test(v)) v = '_' + v; return v; };
  const isNum = (v) => v !== '' && v != null && Number.isFinite(+v);
  const cmt = (L, t) => (L === 'gd' ? '# ' : '// ') + String(t).replace(/[\r\n]+/g, ' ');

  /* key names: Vextra (lower-case DOM names) → per engine */
  const KEYS = (() => {
    const m = {}; const add = (k, gd, isy, leg, ue) => { m[k] = { gd, is: isy, leg, ue }; };
    for (const c of 'abcdefghijklmnopqrstuvwxyz') add(c, 'KEY_' + c.toUpperCase(), c.toUpperCase(), c.toUpperCase(), c.toUpperCase());
    ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'].forEach((w, i) => add(String(i), 'KEY_' + i, 'Digit' + i, 'Alpha' + i, w));
    add('space', 'KEY_SPACE', 'Space', 'Space', 'SpaceBar'); add('enter', 'KEY_ENTER', 'Enter', 'Return', 'Enter'); add('escape', 'KEY_ESCAPE', 'Escape', 'Escape', 'Escape'); add('tab', 'KEY_TAB', 'Tab', 'Tab', 'Tab');
    add('shift', 'KEY_SHIFT', 'LeftShift', 'LeftShift', 'LeftShift'); add('control', 'KEY_CTRL', 'LeftCtrl', 'LeftControl', 'LeftControl'); add('alt', 'KEY_ALT', 'LeftAlt', 'LeftAlt', 'LeftAlt');
    add('arrowleft', 'KEY_LEFT', 'LeftArrow', 'LeftArrow', 'Left'); add('arrowright', 'KEY_RIGHT', 'RightArrow', 'RightArrow', 'Right'); add('arrowup', 'KEY_UP', 'UpArrow', 'UpArrow', 'Up'); add('arrowdown', 'KEY_DOWN', 'DownArrow', 'DownArrow', 'Down');
    add('backspace', 'KEY_BACKSPACE', 'Backspace', 'Backspace', 'BackSpace');
    return m;
  })();
  const keyOf = (k) => { k = String(k || '').toLowerCase(); if (k === ' ') k = 'space'; if (k === 'ctrl') k = 'control'; if (k === 'esc') k = 'escape'; if (k === 'left') k = 'arrowleft'; if (k === 'right') k = 'arrowright'; if (k === 'up') k = 'arrowup'; if (k === 'down') k = 'arrowdown'; return KEYS[k] || null; };

  /* expression → target language (arithmetic only; anything else is refused so nothing is mistranslated) */
  const FN = { gd: { sin: 'sin', cos: 'cos', tan: 'tan', abs: 'abs', min: 'min', max: 'max', floor: 'floor', ceil: 'ceil', round: 'round', sqrt: 'sqrt', pow: 'pow', clamp: 'clamp' }, cs: { sin: 'Mathf.Sin', cos: 'Mathf.Cos', tan: 'Mathf.Tan', abs: 'Mathf.Abs', min: 'Mathf.Min', max: 'Mathf.Max', floor: 'Mathf.Floor', ceil: 'Mathf.Ceil', round: 'Mathf.Round', sqrt: 'Mathf.Sqrt', pow: 'Mathf.Pow', clamp: 'Mathf.Clamp' }, cpp: { sin: 'FMath::Sin', cos: 'FMath::Cos', tan: 'FMath::Tan', abs: 'FMath::Abs', min: 'FMath::Min', max: 'FMath::Max', floor: 'FMath::FloorToFloat', ceil: 'FMath::CeilToFloat', round: 'FMath::RoundToFloat', sqrt: 'FMath::Sqrt', pow: 'FMath::Pow', clamp: 'FMath::Clamp' } };
  function expr(L, src, vars) {
    const s = String(src == null ? '' : src).trim(); if (!s) return { err: 'empty expression' };
    if (/[^\w\s+\-*/%().,<>=!&|]/.test(s)) return { err: 'uses operators this export cannot translate (^, ?:, strings …)' };
    if (L === 'gd' && /\bpow\b/.test(s) === false && /\*\*/.test(s)) return { err: '**' };
    if (L !== 'cs' && /%/.test(s)) return { err: 'the % (modulo) operator on decimals only exists in C#' };
    let bad = null;
    const out = s.replace(/\d+\.?\d*(?:e[+-]?\d+)?|[A-Za-z_]\w*/gi, (t) => {
      if (/^\d/.test(t)) return L === 'gd' ? (/[.e]/i.test(t) ? t : t + '.0') : L === 'cs' ? t + 'f' : (/[.e]/i.test(t) ? t : t + '.0') + 'f';
      if (vars.includes(t)) return 'x_' + t; if (FN[L][t]) return FN[L][t]; if (t === 'pi') return L === 'gd' ? 'PI' : L === 'cs' ? 'Mathf.PI' : 'PI'; bad = t; return t;
    });
    return bad ? { err: 'uses “' + bad + '”, which has no equivalent here' } : { code: out };
  }

  /* ---------- the block emitters. C = per-node context (see nodeCtx). Each returns nothing; they push lines through C. ---------- */
  const EM = {
    always(C) { C.tick(C.send('out', 'dt')); },
    once(C) { const d = C.num('delay', 0); if (d > 0) { C.field('float', 'timer', C.F(0)); C.field('bool', 'done', 'false'); C.tick(C.if('!' + C.fld('done'), [C.fld('timer') + ' += dt', ...C.if(C.fld('timer') + ' >= ' + C.F(d), [C.fld('done') + ' = true', ...C.send('out', C.fld('timer'))])])); } else C.start(C.send('out', C.F(0))); },
    timer(C) {
      const iv = Math.max(0.005, C.num('interval', 1)), dl = C.num('delay', 0);
      C.field('float', 'timer', C.F(-dl)); C.field('bool', 'run', C.p('autoStart') === false ? 'false' : 'true'); C.field('int', 'count', '0');
      C.tick(C.if(C.fld('run'), [C.fld('timer') + ' += dt', ...C.while(C.fld('timer') + ' >= ' + C.F(iv), [C.fld('timer') + ' -= ' + C.F(iv), C.fld('count') + ' += 1', ...C.send('tick', C.fld('count')), ...(C.p('repeat') === false ? [C.fld('run') + ' = false', 'break'] : [])])]));
      C.fn([...C.if(C.eq('port', 'start'), [C.fld('run') + ' = true']), ...C.if(C.eq('port', 'stop'), [C.fld('run') + ' = false']), ...C.if(C.eq('port', 'reset'), [C.fld('timer') + ' = ' + C.F(-dl), C.fld('count') + ' = 0'])]);
    },
    keyboard(C) {
      const k = keyOf(C.p('key')), mode = ['down', 'up', 'held'].includes(C.p('mode')) ? C.p('mode') : 'down';
      if (!k) return C.unsupported('key “' + C.p('key') + '” (use a letter, digit, space, enter, shift, arrows …)');
      C.tick(C.if(C.key(k, mode), C.send('out', mode === 'held' ? 'dt' : C.F(1))));
    },
    number(C) {
      let v = C.num('value', 1); const r = C.p('rounding'), dec = Math.max(0, Math.min(10, C.num('decimals', 0)));
      let e = C.F(v); if (r === 'round') e = C.call('Round', e, String(dec)); else if (r === 'floor') e = C.call('Floor', e, String(dec)); else if (r === 'ceil') e = C.call('Ceil', e, String(dec));
      C.fn(C.send('out', e)); if (C.p('onStart')) C.start(C.send('out', e));
    },
    expression(C) {
      const vars = ['a', 'b', 'c', 'd', 'e', 'f', 'value']; for (const v of vars) C.field('float', 'x_' + v, '0');
      const r = expr(C.L, C.p('expr') || 'a * 2 + 1', vars); if (r.err) return C.unsupported('expression “' + C.p('expr') + '”: ' + r.err);
      const body = [];
      for (const v of ['a', 'b', 'c', 'd', 'e', 'f']) body.push(...C.if(C.eq('port', v), [C.fld('x_' + v) + ' = v', 'return']));
      body.push(C.fld('x_value') + ' = v'); body.push(C.let('res', r.code.replace(/\bx_(\w+)\b/g, (m, n) => C.fld('x_' + n)))); body.push(...C.send('out', 'res')); C.fn(body);
    },
    random(C) {
      const lo = C.num('min', 0), hi = C.num('max', 1);
      if (C.p('mode') === 'chance') { C.fn([C.let('hit', C.call('Rand01') + ' < ' + C.F(C.num('chance', 0.5))), ...C.if('hit', [...C.send('yes', C.F(1)), ...C.send('out', C.F(1))], [...C.send('no', C.F(1)), ...C.send('out', C.F(0))])]); return; }
      C.fn([C.let('res', C.p('integer') ? C.call('RandInt', String(Math.ceil(lo)), String(Math.floor(hi))) : C.call('RandRange', C.F(lo), C.F(hi))), ...C.send('out', 'res')]);
    },
    switch(C) { C.field('bool', 'on', C.p('state') === 'off' ? 'false' : 'true'); C.fn([...C.if(C.eq('port', 'on'), [C.fld('on') + ' = true']), ...C.if(C.eq('port', 'off'), [C.fld('on') + ' = false']), ...C.if(C.eq('port', 'in') + ' ' + C.L_and + ' ' + C.fld('on'), C.send('out', 'v'))]); },
    filter(C) {
      const op = C.p('op') || '>', val = C.num('value', 0), v2 = C.num('value2', 1), pass = C.send('pass', 'v'), fail = C.send('fail', 'v');
      if (['>', '<', '>=', '<=', '==', '!='].includes(op)) return C.fn(C.if('v ' + op + ' ' + C.F(val), pass, fail));
      if (op === 'between') return C.fn(C.if('v >= ' + C.F(Math.min(val, v2)) + ' ' + C.L_and + ' v <= ' + C.F(Math.max(val, v2)), pass, fail));
      if (op === 'truthy') return C.fn(C.if('v != ' + C.F(0), pass, fail));
      if (op === 'changed') { C.field('float', 'last', C.nan); return C.fn([C.let('same', 'v == ' + C.fld('last')), C.fld('last') + ' = v', ...C.if('!same', pass, fail)]); }
      if (op === 'once') { C.field('bool', 'seen', 'false'); return C.fn([C.let('first', '!' + C.fld('seen')), C.fld('seen') + ' = true', ...C.if('first', pass, fail)]); }
      if (op === 'every') { C.field('int', 'n', '0'); return C.fn([C.fld('n') + ' += 1', ...C.if(C.call('Every', C.fld('n'), String(Math.max(1, Math.round(v2)))), pass, fail)]); }
      C.unsupported('filter test “' + op + '”');
    },
    repeater(C) { const cnt = Math.max(1, Math.min(1000, Math.round(C.num('count', 3)))); C.fn([...C.forN('i', String(cnt), C.send('out', 'i')), ...C.send('done', String(cnt))]); },
    position(C) { const src = C.p('source') || 'params', a = (k, sig) => (src === sig ? 'v' : isNum(C.p(k)) ? C.F(+C.p(k)) : C.nan); C.fn([C.call('Pos', C.tgt(), C.str(C.p('mode') === 'add' ? 'add' : 'set'), a('x', 'signalX'), a('y', 'signalY'), a('z', 'signalZ')), ...C.send('out', C.F(1))]); },
    rotation(C) { const ang = C.p('source') === 'signal' ? 'v' : C.F(C.num('angle', 90)); C.fn([C.call('Rot', C.tgt(), C.str(C.p('mode') === 'add' ? 'add' : 'set'), C.str(['x', 'y', 'z'].includes(C.p('axis')) ? C.p('axis') : 'y'), ang), ...C.send('out', ang)]); },
    alpha(C) { const val = C.p('source') === 'signal' ? 'v' : C.F(C.num('value', 0.5)); C.fn([C.call('Alpha', C.tgt(), C.str(['set', 'add', 'multiply'].includes(C.p('mode')) ? C.p('mode') : 'set'), val), ...C.send('out', val)]); if (C.num('duration', 0) > 0) C.note('fade duration is applied instantly'); },
    size(C) { const g = (k) => (isNum(C.p(k)) ? C.F(+C.p(k)) : C.nan); C.fn([C.call('Scale', C.tgt(), C.str(['set', 'add', 'multiply'].includes(C.p('mode')) ? C.p('mode') : 'set'), g('w'), g('h'), g('d')), ...C.send('out', C.F(1))]); C.note('size values are applied as scale factors of the exported object'); },
    enabled(C) { const m = { enable: '1', disable: '0', toggle: '2' }, st = C.p('state'); C.fn([...(m[st] ? [C.call('Enable', C.tgt(), m[st])] : C.if('v != ' + C.F(0), [C.call('Enable', C.tgt(), '1')], [C.call('Enable', C.tgt(), '0')])), ...C.send('out', C.F(1))]); },
    velocity(C) {
      if (C.p('target') && C.p('target') !== 'self') return C.unsupported('velocity on another object');
      const src = C.p('source') || 'params', g = (k, sig) => (src === sig ? 'v' : isNum(C.p(k)) ? C.F(+C.p(k)) : C.nan);
      C.fn([C.call('Vel', C.str(['set', 'add', 'multiply', 'stop'].includes(C.p('mode')) ? C.p('mode') : 'set'), g('x', 'signalX'), g('y', 'signalY'), g('z', 'signalZ')), ...C.send('out', C.F(1))]); C.useVel();
    },
    fly(C) { C.unsupported('fly (needs Vextra’s physics runtime)'); },
    sneak(C) { C.unsupported('sneak (needs Vextra’s physics runtime)'); },
    spin(C) { if (C.p('target') && C.p('target') !== 'self') return C.unsupported('spin on another object'); const sp = C.p('source') === 'signal' ? 'v' : C.F(C.num('speed', 180)); C.fn([C.call('Spin', C.str(C.p('mode') === 'add' ? 'add' : 'set'), C.str(['x', 'y', 'z'].includes(C.p('axis')) ? C.p('axis') : 'y'), sp), ...C.send('out', C.F(1))]); C.useSpin(); },
    destroyer(C) { C.fn([C.call('Destroy', C.tgt(), C.F(C.num('delay', 0))), ...C.send('out', C.F(1))]); },
    spawn(C) { const t = String(C.p('template') || ''); if (!t) return C.unsupported('spawn without a template'); C.fn([C.call('Spawn', C.str(t), String(Math.max(1, Math.min(200, Math.round(C.num('count', 1))))), C.F(C.num('offsetX', 0)), C.F(C.num('offsetY', 0)), C.F(C.num('offsetZ', 0))), ...C.send('out', C.F(1))]); },
    sound(C) { const path = C.soundPath(C.p('sound')); if (!path) return C.unsupported('sound: no sound asset chosen'); const act = C.p('action') || 'play'; if (act !== 'play') return C.unsupported('sound action “' + act + '”'); C.fn([...C.if(C.eq('port', 'play'), [C.call('Sound', C.str(path), C.F(C.num('volume', 1)), C.F(C.num('pitch', 1)), C.p('loop') ? 'true' : 'false')]), ...C.send('done', C.F(1))]); if (C.p('onStart')) C.start([C.call('Sound', C.str(path), C.F(C.num('volume', 1)), C.F(C.num('pitch', 1)), C.p('loop') ? 'true' : 'false')]); },
    text(C) { C.fn([C.call('Say', C.str(C.p('text') == null ? 'Hello {value}!' : C.p('text')), 'v'), ...C.send('out', 'v')]); },
    label(C) { C.fn([C.call('Say', C.str(C.p('text') == null ? '' : C.p('text')), 'v'), ...C.send('out', 'v')]); }
  };
  /* blocks whose behaviour we deliberately do not translate – the reason is shown to the user */
  const WHY = { custom: 'custom JavaScript', collision: 'needs the engine’s collision events (add an Area / collider callback)', gesture: 'touch gestures', controller: 'gamepad mapping', sensor: 'device sensors', mailbox: 'messages between objects', microphone: 'microphone', hearing: 'microphone', paywall: 'payments', store: 'in-app store', ad: 'ads', bundle: 'nested bundle' };

  /* ---------- per-language syntax + runtime helper preludes ---------- */
  function adapter(L) {
    const A = { L, nan: LANGS[L].nan, F: LANGS[L].f, str: LANGS[L].str, L_and: LANGS[L].and };
    A.then = () => (L === 'gd' ? ':' : '{');
    A.ind = (lines) => lines.map((l) => (L === 'gd' ? '\t' : '    ') + l);
    A.endIf = () => (L === 'gd' ? [] : ['}']);
    A.eq = (a, s) => (L === 'cpp' ? `${a} == TEXT(${JSON.stringify(s)})` : `${a} == ${JSON.stringify(s)}`);
    A.if = (c, t, e) => { t = [].concat(t); const o = [L === 'gd' ? `if ${c}:` : `if (${c}) {`, ...A.ind(t.length ? t : [L === 'gd' ? 'pass' : ';']), ...(L === 'gd' ? [] : ['}'])]; if (e && [].concat(e).length) { const ee = [].concat(e); if (L === 'gd') o.push('else:', ...A.ind(ee)); else { o.pop(); o.push('} else {', ...A.ind(ee), '}'); } } return o; };
    A.while = (c, body) => [L === 'gd' ? `while ${c}:` : `while (${c}) {`, ...A.ind(body), ...(L === 'gd' ? [] : ['}'])];
    A.forN = (v, n, body) => [L === 'gd' ? `for ${v} in range(${n}):` : L === 'cs' ? `for (int ${v} = 0; ${v} < ${n}; ${v}++) {` : `for (int32 ${v} = 0; ${v} < ${n}; ${v}++) {`, ...A.ind(body), ...(L === 'gd' ? [] : ['}'])];
    A.let = (n, e) => (L === 'gd' ? `var ${n} = ${e}` : L === 'cs' ? `var ${n} = ${e};` : `const auto ${n} = ${e};`);
    A.call = (name, ...args) => (L === 'gd' ? `_vx_${name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()}(${args.join(', ')})` : `Vx${name}(${args.join(', ')})`);
    A.semi = (l) => (L === 'gd' || /[{}:]$/.test(l) || /^\s*(\/\/|#)/.test(l) || /;\s*$/.test(l) ? l : l + ';');
    return A;
  }

  const PRELUDE = {
    gd(cls, name, opts) {
      return `extends Node
# Vextra Studio behaviour "${name}" – translated from blocks into GDScript for Godot 4.8.
# This node is added as a child of the object it belongs to; "o" is that object.

var o
var _vel := Vector3.ZERO
var _spin := Vector3.ZERO
var _prev_keys := {}
var _time := 0.0

func _vx_find(n: String):
	if n == "self" or n == "":
		return o
	var root := get_tree().current_scene
	return root.find_child(n, true, false) if root != null else null

func _vx_pos(t, mode: String, x: float, y: float, z: float) -> void:
	if t == null:
		return
	if t is Node3D:
		var p: Vector3 = t.position
		if mode == "add":
			p += Vector3(0.0 if is_nan(x) else x, 0.0 if is_nan(y) else y, 0.0 if is_nan(z) else z)
		else:
			if not is_nan(x): p.x = x
			if not is_nan(y): p.y = y
			if not is_nan(z): p.z = z
		t.position = p
	elif t is Node2D:
		var p2: Vector2 = t.position
		if mode == "add":
			p2 += Vector2(0.0 if is_nan(x) else x, 0.0 if is_nan(y) else y)
		else:
			if not is_nan(x): p2.x = x
			if not is_nan(y): p2.y = y
		t.position = p2

func _vx_rot(t, mode: String, axis: String, a: float) -> void:
	if t is Node3D:
		var r: Vector3 = t.rotation_degrees
		var i := 0 if axis == "x" else (2 if axis == "z" else 1)
		r[i] = (r[i] + a) if mode == "add" else a
		t.rotation_degrees = r
	elif t is Node2D:
		t.rotation_degrees = (t.rotation_degrees + a) if mode == "add" else a

func _vx_alpha(t, mode: String, a: float) -> void:
	if t is CanvasItem:
		var m: Color = t.modulate
		m.a = clampf(m.a + a if mode == "add" else (m.a * a if mode == "multiply" else a), 0.0, 1.0)
		t.modulate = m
	elif t is GeometryInstance3D:
		var cur: float = 1.0 - t.transparency
		t.transparency = 1.0 - clampf(cur + a if mode == "add" else (cur * a if mode == "multiply" else a), 0.0, 1.0)

func _vx_scale(t, mode: String, w: float, h: float, d: float) -> void:
	if t is Node3D:
		var s: Vector3 = t.scale
		var v := [w, h, d]
		for i in 3:
			if is_nan(v[i]): continue
			s[i] = s[i] * v[i] if mode == "multiply" else (s[i] + v[i] if mode == "add" else v[i])
		t.scale = s
	elif t is Node2D:
		var s2: Vector2 = t.scale
		if not is_nan(w): s2.x = s2.x * w if mode == "multiply" else (s2.x + w if mode == "add" else w)
		if not is_nan(h): s2.y = s2.y * h if mode == "multiply" else (s2.y + h if mode == "add" else h)
		t.scale = s2

func _vx_enable(t, state: int) -> void:
	if t == null:
		return
	var on: bool = (state == 1) or (state == 2 and not t.visible)
	t.visible = on
	t.process_mode = Node.PROCESS_MODE_INHERIT if on else Node.PROCESS_MODE_DISABLED

func _vx_vel(mode: String, x: float, y: float, z: float) -> void:
	if mode == "stop":
		_vel = Vector3.ZERO
		return
	var v := [x, y, z]
	for i in 3:
		if is_nan(v[i]): continue
		_vel[i] = (_vel[i] + v[i]) if mode == "add" else (_vel[i] * v[i] if mode == "multiply" else v[i])

func _vx_spin(mode: String, axis: String, speed: float) -> void:
	var i := 0 if axis == "x" else (2 if axis == "z" else 1)
	_spin[i] = (_spin[i] + speed) if mode == "add" else speed

func _vx_destroy(t, delay: float) -> void:
	if t == null:
		return
	if delay > 0.0:
		get_tree().create_timer(delay).timeout.connect(t.queue_free)
	else:
		t.queue_free()

func _vx_spawn(template: String, count: int, ox: float, oy: float, oz: float) -> void:
	var tpl = _vx_find(template)
	if tpl == null:
		push_warning("Vextra: spawn template '%s' not found" % template)
		return
	for i in count:
		var c = tpl.duplicate()
		tpl.get_parent().add_child(c)
		c.visible = true
		_vx_pos(c, "add", ox, oy, oz)

func _vx_sound(path: String, volume: float, pitch: float, loop: bool) -> void:
	var stream: AudioStream = load(path)
	if stream == null:
		return
	var p := AudioStreamPlayer.new()
	p.stream = stream
	p.volume_db = linear_to_db(maxf(volume, 0.0001))
	p.pitch_scale = pitch
	add_child(p)
	if not loop:
		p.finished.connect(p.queue_free)
	p.play()

func _vx_say(template: String, v: float) -> void:
	print(template.replace("{value}", str(v)))

func _vx_rand01() -> float:
	return randf()

func _vx_rand_range(a: float, b: float) -> float:
	return randf_range(a, b)

func _vx_rand_int(a: int, b: int) -> int:
	return randi_range(a, b)

func _vx_round(x: float, dec: int) -> float:
	return snappedf(x, pow(10.0, -dec))

func _vx_floor(x: float, dec: int) -> float:
	return floorf(x * pow(10.0, dec)) / pow(10.0, dec)

func _vx_ceil(x: float, dec: int) -> float:
	return ceilf(x * pow(10.0, dec)) / pow(10.0, dec)

func _vx_every(n: int, k: int) -> bool:
	return n % k == 0

func _vx_key(k: Key, mode: String) -> bool:
	var now := Input.is_key_pressed(k)
	var was: bool = _prev_keys.get(k, false)
	_prev_keys[k] = now
	if mode == "held": return now
	if mode == "up": return was and not now
	return now and not was
`;
    },
    cs(cls, name) {
      return `// Vextra Studio behaviour "${name}" – translated from blocks into C# for Unity 6.
// Attach it to the object it belongs to (the export already does this in the scenes). Works with the Input System package and with the old Input Manager.
using System.Collections.Generic;
using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

public class ${cls} : MonoBehaviour
{
    public bool is2D;                       // 2D objects use Vextra's y-down pixel space (flipped to Unity's y-up)
    Vector3 _vel, _spin;
    readonly Dictionary<string, bool> _prevKeys = new Dictionary<string, bool>();

    GameObject VxFind(string n)
    {
        if (n == "self" || n == "") return gameObject;
        return GameObject.Find(n);
    }
    void VxPos(GameObject t, string mode, float x, float y, float z)
    {
        if (t == null) return;
        if (is2D && !float.IsNaN(y)) y = -y;
        var p = t.transform.position;
        if (mode == "add") p += new Vector3(float.IsNaN(x) ? 0 : x, float.IsNaN(y) ? 0 : y, float.IsNaN(z) ? 0 : z);
        else { if (!float.IsNaN(x)) p.x = x; if (!float.IsNaN(y)) p.y = y; if (!float.IsNaN(z)) p.z = z; }
        t.transform.position = p;
    }
    void VxRot(GameObject t, string mode, string axis, float a)
    {
        if (t == null) return;
        var e = t.transform.eulerAngles;
        if (is2D) { e.z = mode == "add" ? e.z - a : -a; }
        else { int i = axis == "x" ? 0 : (axis == "z" ? 2 : 1); e[i] = mode == "add" ? e[i] + a : a; }
        t.transform.eulerAngles = e;
    }
    void VxAlpha(GameObject t, string mode, float a)
    {
        if (t == null) return;
        var r = t.GetComponent<Renderer>(); if (r == null) return;
        var c = r.material.color;
        c.a = Mathf.Clamp01(mode == "add" ? c.a + a : (mode == "multiply" ? c.a * a : a));
        r.material.color = c;
    }
    void VxScale(GameObject t, string mode, float w, float h, float d)
    {
        if (t == null) return;
        var s = t.transform.localScale; var v = new[] { w, h, d };
        for (int i = 0; i < 3; i++) { if (float.IsNaN(v[i])) continue; s[i] = mode == "multiply" ? s[i] * v[i] : (mode == "add" ? s[i] + v[i] : v[i]); }
        t.transform.localScale = s;
    }
    void VxEnable(GameObject t, int state)
    {
        if (t == null) return;
        t.SetActive(state == 1 || (state == 2 && !t.activeSelf));
    }
    void VxVel(string mode, float x, float y, float z)
    {
        if (mode == "stop") { _vel = Vector3.zero; return; }
        var v = new[] { x, y, z };
        for (int i = 0; i < 3; i++) { if (float.IsNaN(v[i])) continue; _vel[i] = mode == "add" ? _vel[i] + v[i] : (mode == "multiply" ? _vel[i] * v[i] : v[i]); }
    }
    void VxSpin(string mode, string axis, float speed)
    {
        int i = axis == "x" ? 0 : (axis == "z" ? 2 : 1);
        _spin[i] = mode == "add" ? _spin[i] + speed : speed;
    }
    void VxDestroy(GameObject t, float delay) { if (t != null) Destroy(t, delay); }
    void VxSpawn(string template, int count, float ox, float oy, float oz)
    {
        var tpl = VxFind(template);
        if (tpl == null) { Debug.LogWarning("Vextra: spawn template '" + template + "' not found"); return; }
        for (int i = 0; i < count; i++) { var c = Instantiate(tpl, tpl.transform.parent); c.SetActive(true); VxPos(c, "add", ox, oy, oz); }
    }
    void VxSound(string path, float volume, float pitch, bool loop)
    {
        // path is relative to a Resources folder, without extension (the export puts sounds in Assets/Resources/Vextra/sounds)
        var clip = Resources.Load<AudioClip>(path);
        if (clip == null) { Debug.LogWarning("Vextra: sound '" + path + "' not found"); return; }
        var src = gameObject.AddComponent<AudioSource>();
        src.clip = clip; src.volume = volume; src.pitch = pitch; src.loop = loop; src.Play();
        if (!loop) Destroy(src, clip.length / Mathf.Max(0.01f, pitch) + 0.1f);
    }
    void VxSay(string template, float v) { Debug.Log(template.Replace("{value}", v.ToString())); }
    float VxRand01() { return Random.value; }
    float VxRandRange(float a, float b) { return Random.Range(a, b); }
    float VxRandInt(int a, int b) { return Random.Range(a, b + 1); }
    float VxRound(float x, int dec) { float k = Mathf.Pow(10f, dec); return Mathf.Round(x * k) / k; }
    float VxFloor(float x, int dec) { float k = Mathf.Pow(10f, dec); return Mathf.Floor(x * k) / k; }
    float VxCeil(float x, int dec) { float k = Mathf.Pow(10f, dec); return Mathf.Ceil(x * k) / k; }
    bool VxEvery(int n, int k) { return n % k == 0; }
    bool VxKey(string isName, string legacyName, string mode)
    {
        bool now, was; _prevKeys.TryGetValue(isName, out was);
#if ENABLE_INPUT_SYSTEM
        Key key; if (!System.Enum.TryParse(isName, out key) || Keyboard.current == null) return false;
        now = Keyboard.current[key].isPressed;
#else
        KeyCode kc; if (!System.Enum.TryParse(legacyName, out kc)) return false;
        now = Input.GetKey(kc);
#endif
        _prevKeys[isName] = now;
        if (mode == "held") return now;
        if (mode == "up") return was && !now;
        return now && !was;
    }
`;
    },
    cpp(cls, name) { return ''; }
  };

  /* ---------- node-graph → function bodies ---------- */
  function translateBehavior(L, beh, bid, ctx) {
    const A = adapter(L), g = beh.graph || { nodes: [], wires: [] }, nodes = g.nodes || [], wires = g.wires || [], cls = ctx.cls, name = beh.name || bid;
    const fields = [], startL = [], tickL = [], fns = [], notes = [], unsupported = [], used = { vel: false, spin: false }, ids = new Map();
    nodes.forEach((n, i) => ids.set(n.id, 'n' + i));
    const fnName = (nid) => (L === 'gd' ? '_' : '') + 'node_' + ids.get(nid);
    const out = (nid, port) => wires.filter((w) => w.from === nid && (w.out || 'out') === port && ids.has(w.to));
    const sendLines = (nid) => (port, val) => out(nid, port).map((w) => `${fnName(w.to)}(${A.str(w.in || 'in')}, ${val})`);
    for (const n of nodes) {
      const em = EM[n.type]; const p = n.params || {};
      if (!em) { unsupported.push({ type: n.type, why: WHY[n.type] || 'no equivalent in ' + LANGS[L].name + ' yet' }); continue; }
      const my = { fields: [], start: [], tick: [], body: [], bodyAfter: [], unsupported: null, notes: [] };
      const def = (typeof window !== 'undefined' && window.VXRT && VXRT.blocks && VXRT.blocks[n.type]) || null, dflt = (def && VXRT.paramDefaults) ? VXRT.paramDefaults(def) : {};
      const C = Object.assign(Object.create(A), {
        p: (k) => (p[k] !== undefined ? p[k] : dflt[k]), num: (k, d) => { const v = p[k] !== undefined ? p[k] : dflt[k]; return isNum(v) ? +v : d; },
        send: sendLines(n.id), fld: (k) => (L === 'gd' ? 'self.' : '') + 's' + ids.get(n.id) + '_' + k, field: (type, k, init) => my.fields.push({ type, name: 's' + ids.get(n.id) + '_' + k, init }),
        start: (lines) => my.start.push(...[].concat(lines)), tick: (lines) => my.tick.push(...[].concat(lines)), fn: (lines, after) => (after ? my.bodyAfter : my.body).push(...[].concat(lines)),
        unsupported: (why) => { my.unsupported = why; }, note: (t) => my.notes.push(t), useVel: () => { used.vel = true; }, useSpin: () => { used.spin = true; },
        tgt: () => A.call('Find', A.str(String(p.target || 'self').replace(/^tag:/, ''))), key: (k, mode) => A.call('Key', ...(L === 'gd' ? [k.gd, A.str(mode)] : L === 'cs' ? [A.str(k.is), A.str(k.leg), A.str(mode)] : [`EKeys::${k.ue}`, A.str(mode)])),
        soundPath: (id) => ctx.soundPath(id)
      });
      // field names: GDScript uses plain member names, so "self." is only needed when shadowing – keep it uniform and simple
      C.fld = (k) => 's' + ids.get(n.id) + '_' + k;
      try { em(C); } catch (e) { my.unsupported = 'internal error: ' + e.message; }
      if (my.unsupported) { unsupported.push({ type: n.type, why: my.unsupported }); continue; }
      fields.push(...my.fields); startL.push(...my.start); tickL.push(...my.tick); notes.push(...my.notes.map((t) => `${n.type}: ${t}`));
      const body = my.body.length ? my.body : [];
      if (body.length || my.bodyAfter.length) fns.push({ id: n.id, type: n.type, body: body.concat(my.bodyAfter) });
    }
    for (const n of nodes) { if (!fns.some((f) => f.id === n.id)) { const u = unsupported.find((x) => x.type === n.type); fns.push({ id: n.id, type: n.type, body: u ? [cmt(L, `${n.type} is not translated (${u.why})`)] : [] }); } }
    return { fields, startL, tickL, fns, notes, unsupported, used, fnName, ids, A, cls, name, nodes };
  }

  /* ---------- assemble one behaviour's files ---------- */
  function render(L, T) {
    const { A, fields, startL, tickL, fns, unsupported, used, fnName, cls, name, notes } = T; const NL = '\n';
    const fi = (f) => (f.type === 'float' && /^-?[\d.]+$/.test(f.init) ? A.F(f.init) : f.init), header = [];
    if (unsupported.length) { header.push(cmt(L, 'NOT translated (kept out on purpose – re-create these in the engine):')); for (const u of unsupported) header.push(cmt(L, `  - ${u.type}: ${u.why}`)); }
    for (const t of notes) header.push(cmt(L, 'note – ' + t));
    const fnDecl = (f) => {
      const sig = L === 'gd' ? `func ${fnName(f.id)}(port: String, v: float = 0.0) -> void:` : L === 'cs' ? `void ${fnName(f.id)}(string port, float v) {` : `void U${cls}::${fnName(f.id)}(const FString& port, float v) {`;
      const body = f.body.map((l) => A.semi(l)); if (L === 'gd' && !body.some((l) => !/^\s*#/.test(l))) body.push('pass');
      return [sig, ...A.ind(body), ...(L === 'gd' ? [] : ['}'])].join(NL);
    };
    if (L === 'gd') {
      const gdTick = ['_time += dt', ...tickL.map((l) => A.semi(l))];
      let s = PRELUDE.gd(cls, name) + NL + (header.length ? header.join(NL) + NL + NL : '') + fields.map((f) => `var ${f.name} = ${fi(f)}`).join(NL) + (fields.length ? NL + NL : '') + fns.map(fnDecl).join(NL + NL) + (fns.length ? NL + NL : '');
      s += `func _ready() -> void:\n\to = get_parent()\n${startL.length ? startL.map((l) => '\t' + A.semi(l)).join(NL) + NL : ''}\nfunc _process(dt: float) -> void:\n${gdTick.map((l) => '\t' + l).join(NL)}\n`;
      if (used.vel) s += `\tif _vel != Vector3.ZERO and o != null:\n\t\t_vx_pos(o, "add", _vel.x * dt, _vel.y * dt, _vel.z * dt)\n`;
      if (used.spin) s += `\tif _spin != Vector3.ZERO and o != null:\n\t\tif o is Node3D:\n\t\t\to.rotation_degrees += _spin * dt\n\t\telif o is Node2D:\n\t\t\to.rotation_degrees += _spin.y * dt\n`;
      return { files: [{ path: 'scripts/' + cls + '.gd', data: s }] };
    }
    if (L === 'cs') {
      const sig = (f) => fnDecl(f).split(NL).map((l) => '    ' + l).join(NL);
      let s = PRELUDE.cs(cls, name);
      if (header.length) s = s.replace('public class', header.join(NL) + NL + 'public class');
      s += fields.map((f) => `    ${f.type === 'int' ? 'int' : f.type === 'bool' ? 'bool' : 'float'} ${f.name} = ${fi(f)};`).join(NL) + (fields.length ? NL + NL : '') + fns.map(sig).join(NL + NL) + (fns.length ? NL + NL : '');
      s += `    void Start()\n    {\n${startL.map((l) => '        ' + A.semi(l)).join(NL)}\n    }\n\n    void Update()\n    {\n        float dt = Time.deltaTime;\n${tickL.map((l) => '        ' + A.semi(l)).join(NL)}\n`;
      if (used.vel) s += `        if (_vel != Vector3.zero) VxPos(gameObject, "add", _vel.x * dt, is2D ? -_vel.y * dt : _vel.y * dt, _vel.z * dt);\n`;
      if (used.spin) s += `        if (_spin != Vector3.zero) transform.Rotate(is2D ? new Vector3(0, 0, -_spin.y * dt) : _spin * dt);\n`;
      s += '    }\n}\n';
      return { files: [{ path: 'Assets/Vextra/Behaviours/' + cls + '.cs', data: s }] };
    }
    // C++ (Unreal)
    const U = 'U' + cls, fh = ['#pragma once', '', '#include "CoreMinimal.h"', '#include "Components/ActorComponent.h"', `#include "${cls}.generated.h"`, '',
      `/** Vextra Studio behaviour "${name}" – translated from blocks into C++ for Unreal Engine 5.9. Add it to an Actor (the importer script does this when the module is compiled). */`, `UCLASS(ClassGroup=(Vextra), meta=(BlueprintSpawnableComponent))`, `class ${U} : public UActorComponent`, '{', '\tGENERATED_BODY()', 'public:', `\t${U}();`, '\tvirtual void BeginPlay() override;', '\tvirtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;', '',
      '\t/** 2D objects use Vextra\'s y-down pixel space */', '\tUPROPERTY(EditAnywhere, Category="Vextra") bool bIs2D = false;', '', 'private:', '\tFVector Vel = FVector::ZeroVector;', '\tFVector Spin = FVector::ZeroVector;', '\tTMap<int64, bool> PrevKeys;',
      '\tAActor* VxFind(const FString& N);', '\tvoid VxPos(AActor* T, const FString& Mode, float X, float Y, float Z);', '\tvoid VxRot(AActor* T, const FString& Mode, const FString& Axis, float A);', '\tvoid VxAlpha(AActor* T, const FString& Mode, float A);', '\tvoid VxScale(AActor* T, const FString& Mode, float W, float H, float D);', '\tvoid VxEnable(AActor* T, int32 State);', '\tvoid VxVel(const FString& Mode, float X, float Y, float Z);', '\tvoid VxSpin(const FString& Mode, const FString& Axis, float Speed);', '\tvoid VxDestroy(AActor* T, float Delay);', '\tvoid VxSpawn(const FString& Template, int32 Count, float Ox, float Oy, float Oz);', '\tvoid VxSound(const FString& Path, float Volume, float Pitch, bool bLoop);', '\tvoid VxSay(const FString& Template, float V);', '\tfloat VxRand01();', '\tfloat VxRandRange(float A, float B);', '\tfloat VxRandInt(int32 A, int32 B);', '\tfloat VxRound(float X, int32 Dec);', '\tfloat VxFloor(float X, int32 Dec);', '\tfloat VxCeil(float X, int32 Dec);', '\tbool VxEvery(int32 N, int32 K);', '\tbool VxKey(const FKey& Key, const FString& Mode);',
      ...fields.map((f) => `\t${f.type === 'int' ? 'int32' : f.type === 'bool' ? 'bool' : 'float'} ${f.name} = ${fi(f)};`), ...fns.map((f) => `\tvoid ${fnName(f.id)}(const FString& port, float v);`), '};', ''];
    const cppRt = `#include "${cls}.h"
#include "GameFramework/Actor.h"
#include "GameFramework/PlayerController.h"
#include "Components/PrimitiveComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetMathLibrary.h"
#include "EngineUtils.h"
#include "Engine/World.h"
#include "Engine/Engine.h"
#include "Sound/SoundBase.h"

${U}::${U}() { PrimaryComponentTick.bCanEverTick = true; }

AActor* ${U}::VxFind(const FString& N)
{
	if (N == TEXT("self") || N.IsEmpty()) return GetOwner();
	for (TActorIterator<AActor> It(GetWorld()); It; ++It) { if (It->GetActorLabel() == N || It->GetName() == N) return *It; }
	return nullptr;
}
void ${U}::VxPos(AActor* T, const FString& Mode, float X, float Y, float Z)
{
	if (!T) return;
	// Vextra (x, y, z) y-up 3D → Unreal (x, z, y) in centimetres ×100; 2D pixels → side view (x, 0, -y)
	FVector P = T->GetActorLocation();
	const float Sx = 100.f;
	float Nx = bIs2D ? X : X * Sx, Nz = bIs2D ? -Y : Y * Sx, Ny = bIs2D ? 0.f : Z * Sx;
	if (Mode == TEXT("add")) { if (!FMath::IsNaN(X)) P.X += Nx; if (!FMath::IsNaN(Z)) P.Y += Ny; if (!FMath::IsNaN(Y)) P.Z += Nz; }
	else { if (!FMath::IsNaN(X)) P.X = Nx; if (!FMath::IsNaN(Z)) P.Y = Ny; if (!FMath::IsNaN(Y)) P.Z = Nz; }
	T->SetActorLocation(P);
}
void ${U}::VxRot(AActor* T, const FString& Mode, const FString& Axis, float A)
{
	if (!T) return;
	FRotator R = T->GetActorRotation();
	if (bIs2D) { R.Pitch = (Mode == TEXT("add")) ? R.Pitch - A : -A; }
	else if (Axis == TEXT("y")) R.Yaw = (Mode == TEXT("add")) ? R.Yaw + A : A;
	else if (Axis == TEXT("x")) R.Roll = (Mode == TEXT("add")) ? R.Roll + A : A;
	else R.Pitch = (Mode == TEXT("add")) ? R.Pitch + A : A;
	T->SetActorRotation(R);
}
void ${U}::VxAlpha(AActor* T, const FString& Mode, float A)
{
	// Opacity needs a translucent material with an "Opacity" parameter; wire that up in the material you assign to the object.
	if (!T) return;
	UPrimitiveComponent* Prim = T->FindComponentByClass<UPrimitiveComponent>();
	if (Prim) { Prim->SetScalarParameterValueOnMaterials(TEXT("Opacity"), FMath::Clamp(A, 0.f, 1.f)); }
}
void ${U}::VxScale(AActor* T, const FString& Mode, float W, float H, float D)
{
	if (!T) return;
	FVector S = T->GetActorScale3D(); float V[3] = { W, D, H };
	for (int32 i = 0; i < 3; i++) { if (FMath::IsNaN(V[i])) continue; S[i] = Mode == TEXT("multiply") ? S[i] * V[i] : (Mode == TEXT("add") ? S[i] + V[i] : V[i]); }
	T->SetActorScale3D(S);
}
void ${U}::VxEnable(AActor* T, int32 State)
{
	if (!T) return;
	const bool bOn = (State == 1) || (State == 2 && T->IsHidden());
	T->SetActorHiddenInGame(!bOn); T->SetActorEnableCollision(bOn); T->SetActorTickEnabled(bOn);
}
void ${U}::VxVel(const FString& Mode, float X, float Y, float Z)
{
	if (Mode == TEXT("stop")) { Vel = FVector::ZeroVector; return; }
	float V[3] = { X, Y, Z };
	for (int32 i = 0; i < 3; i++) { if (FMath::IsNaN(V[i])) continue; Vel[i] = Mode == TEXT("add") ? Vel[i] + V[i] : (Mode == TEXT("multiply") ? Vel[i] * V[i] : V[i]); }
}
void ${U}::VxSpin(const FString& Mode, const FString& Axis, float Speed)
{
	const int32 I = Axis == TEXT("x") ? 0 : (Axis == TEXT("z") ? 2 : 1);
	Spin[I] = Mode == TEXT("add") ? Spin[I] + Speed : Speed;
}
void ${U}::VxDestroy(AActor* T, float Delay) { if (T) T->SetLifeSpan(Delay > 0.f ? Delay : 0.001f); }
void ${U}::VxSpawn(const FString& Template, int32 Count, float Ox, float Oy, float Oz)
{
	AActor* Tpl = VxFind(Template);
	if (!Tpl) { UE_LOG(LogTemp, Warning, TEXT("Vextra: spawn template %s not found"), *Template); return; }
	for (int32 i = 0; i < Count; i++)
	{
		FActorSpawnParameters Params; Params.Template = Tpl;
		AActor* C = GetWorld()->SpawnActor<AActor>(Tpl->GetClass(), Tpl->GetActorTransform(), Params);
		if (C) { C->SetActorHiddenInGame(false); VxPos(C, TEXT("add"), Ox, Oy, Oz); }
	}
}
void ${U}::VxSound(const FString& Path, float Volume, float Pitch, bool bLoop)
{
	USoundBase* S = LoadObject<USoundBase>(nullptr, *Path);
	if (S) UGameplayStatics::PlaySound2D(this, S, Volume, Pitch);
	else UE_LOG(LogTemp, Warning, TEXT("Vextra: sound %s not found – import it from Vextra/assets/sounds first"), *Path);
}
void ${U}::VxSay(const FString& Template, float V)
{
	FString Text = Template.Replace(TEXT("{value}"), *FString::SanitizeFloat(V));
	UE_LOG(LogTemp, Display, TEXT("%s"), *Text);
	if (GEngine) GEngine->AddOnScreenDebugMessage(-1, 2.f, FColor::White, Text);
}
float ${U}::VxRand01() { return FMath::FRand(); }
float ${U}::VxRandRange(float A, float B) { return FMath::FRandRange(A, B); }
float ${U}::VxRandInt(int32 A, int32 B) { return (float)FMath::RandRange(A, B); }
float ${U}::VxRound(float X, int32 Dec) { const float K = FMath::Pow(10.f, (float)Dec); return FMath::RoundToFloat(X * K) / K; }
float ${U}::VxFloor(float X, int32 Dec) { const float K = FMath::Pow(10.f, (float)Dec); return FMath::FloorToFloat(X * K) / K; }
float ${U}::VxCeil(float X, int32 Dec) { const float K = FMath::Pow(10.f, (float)Dec); return FMath::CeilToFloat(X * K) / K; }
bool ${U}::VxEvery(int32 N, int32 K) { return N % K == 0; }
bool ${U}::VxKey(const FKey& Key, const FString& Mode)
{
	APlayerController* PC = UGameplayStatics::GetPlayerController(this, 0);
	if (!PC) return false;
	const bool Now = PC->IsInputKeyDown(Key); const int64 Id = (int64)GetTypeHash(Key);
	const bool Was = PrevKeys.FindRef(Id); PrevKeys.Add(Id, Now);
	if (Mode == TEXT("held")) return Now;
	if (Mode == TEXT("up")) return Was && !Now;
	return Now && !Was;
}

`;
    const fcpp = fns.map(fnDecl).join(NL + NL);
    const cppMain = `void ${U}::BeginPlay()\n{\n\tSuper::BeginPlay();\n${startL.map((l) => '\t' + A.semi(l)).join(NL)}\n}\n\nvoid ${U}::TickComponent(float dt, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)\n{\n\tSuper::TickComponent(dt, TickType, ThisTickFunction);\n${tickL.map((l) => '\t' + A.semi(l)).join(NL)}\n${used.vel ? `\tif (!Vel.IsNearlyZero()) VxPos(GetOwner(), TEXT("add"), Vel.X * dt, Vel.Y * dt, Vel.Z * dt);\n` : ''}${used.spin ? `\tif (!Spin.IsNearlyZero() && GetOwner()) GetOwner()->AddActorLocalRotation(bIs2D ? FRotator(-Spin.Y * dt, 0.f, 0.f) : FRotator(Spin.Z * dt, Spin.Y * dt, Spin.X * dt));\n` : ''}}\n`;
    const hdr = header.length ? header.join(NL) + NL : '';
    return { files: [{ path: 'Vextra/Source/' + cls + '.h', data: hdr + fh.join(NL) }, { path: 'Vextra/Source/' + cls + '.cpp', data: hdr + cppRt + (fcpp ? fcpp + NL + NL : '') + cppMain }] };
  }

  function translate(project, L, opts) {
    opts = opts || {}; if (!LANGS[L]) throw new Error('Unknown language ' + L);
    const scripts = [], usedCls = new Set(); let total = 0, ok = 0;
    for (const [bid, b] of Object.entries(project.behaviors || {})) {
      let cls = ident(b.name || bid, 'Behaviour'); if (L !== 'gd') cls = 'Vextra' + cls; if (L === 'cpp' && /^U/.test(cls) === false) cls = cls; let base = cls, k = 2; while (usedCls.has(cls)) cls = base + '_' + k++; usedCls.add(cls);
      const T = translateBehavior(L, b, bid, { cls, soundPath: (id) => (opts.soundPath ? opts.soundPath(id) : '') });
      const r = render(L, T); total += T.nodes.length; ok += T.nodes.length - T.unsupported.length;
      scripts.push({ id: bid, name: b.name || bid, cls, files: r.files, used: T.nodes.length - T.unsupported.length, nodes: T.nodes.length, unsupported: T.unsupported, notes: T.notes });
    }
    return { lang: L, scripts, coverage: { nodes: total, translated: ok } };
  }
  /** plain-text report used in the READMEs */
  function report(res) {
    const lines = [`Blocks translated: ${res.coverage.translated} of ${res.coverage.nodes}.`];
    for (const s of res.scripts) { lines.push(`- ${s.name} → ${s.cls}: ${s.used}/${s.nodes} blocks` + (s.unsupported.length ? '; not translated: ' + s.unsupported.map((u) => `${u.type} (${u.why})`).join(', ') : '')); }
    return lines.join('\n');
  }
  const G = typeof window !== 'undefined' ? window : globalThis; G.VX = G.VX || {}; G.VX.blockExport = { translate, report, LANGS, _expr: expr, _keyOf: keyOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = G.VX.blockExport;
})();
