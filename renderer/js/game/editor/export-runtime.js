/* Vextra Studio – shared runtime pieces of the engine exports (physics body, camera rig).
 *   VX.engineRuntime.gd(project)  → files for Godot 4.8      (scripts/VxBody.gd, scripts/VxCamera.gd)
 *   VX.engineRuntime.cs(project)  → files for Unity 6        (Assets/Vextra/Runtime/VxBody.cs, VxCamera.cs)
 *   VX.engineRuntime.cpp(project) → files for Unreal 5.9     (Vextra/Source/VxBody.*, VxCameraRig.*)
 * The translated behaviours (export-blocks.js) call these instead of re-implementing movement in every script, so
 * "Velocity", "Impulse (jump)", "Physics", "Camera" and "Locked Mouse" blocks from several behaviours act on ONE body / ONE camera,
 * exactly like they do in the Vextra runtime. Conventions copied from rt-render3d.js / rt-physics.js:
 *   yaw 0 looks down -Z; first person: eye = target + (0, eye, 0), forward = (-sin yaw·cos pitch, sin pitch, -cos yaw·cos pitch);
 *   follow: camera = target + (sin yaw·cos pitch · distance, sin pitch · distance + height, cos yaw·cos pitch · distance), looking at target + (0,1,0);
 *   "camera-relative" velocity: x' = x·cos yaw + z·sin yaw, z' = −x·sin yaw + z·cos yaw;  gravity default −25 (scene setting). */
(function () {
  const num = (v, d) => (v !== undefined && v !== null && v !== '' && Number.isFinite(+v) ? +v : d);
  const gravityOf = (project) => { const sc = (project.scenes || []).find((s) => s.dim === '3d'); return num(sc && sc.gravity && sc.gravity.y, -25); };

  /* ======================= Godot 4.8 (GDScript) ======================= */
  function gd(project) {
    const G = gravityOf(project);
    const body = `extends Node
# Vextra Studio – shared physics body of ONE object (velocity, gravity, ground / wall checks).
# Every behaviour script of the object talks to this node, so several "Velocity" / "Impulse" / "Physics" blocks act on the same body.
# Added automatically to the object as a child node called "VxBody".

const GRAVITY := ${G}
var o
var vel := Vector3.ZERO
var space := "world"        # how vel.x / vel.z are read: world | facing | camera
var gravity_on := false
var gscale := 1.0
var move_scale := 1.0       # Sneak
var grounded := false
var size := Vector3.ONE
var is3d := true
var speed_h := 0.0

func _ready() -> void:
	o = get_parent()
	is3d = o is Node3D
	if o.has_meta("vx_size"):
		size = o.get_meta("vx_size")
	if o.has_meta("vx_gravity"):
		gravity_on = true
		gscale = float(o.get_meta("vx_gravity"))

func set_vel(mode: String, sp: String, x: float, y: float, z: float) -> void:
	if mode == "stop":
		vel = Vector3.ZERO
		return
	if not is_nan(x) or not is_nan(z):
		space = sp
	var v := [x, y, z]
	for i in 3:
		if is_nan(v[i]):
			continue
		vel[i] = (vel[i] + v[i]) if mode == "add" else (vel[i] * v[i] if mode == "multiply" else v[i])

func impulse(dir: String, force: float, mode: String, axis: String, only_grounded: bool) -> void:
	if only_grounded and not grounded:
		return
	var d := Vector3.ZERO
	match dir:
		"up": d = Vector3(0, 1 if is3d else -1, 0)
		"down": d = Vector3(0, -1 if is3d else 1, 0)
		"left": d = Vector3(-1, 0, 0)
		"right": d = Vector3(1, 0, 0)
	d *= force
	if axis != "y":
		vel.x = (0.0 if mode == "set" else vel.x) + d.x
		vel.z = (0.0 if mode == "set" else vel.z) + d.z
	if axis != "x":
		vel.y = (0.0 if mode == "set" else vel.y) + d.y

func set_physics(body: String, kgravity: bool, gs: float) -> void:
	gravity_on = is3d and (body == "dynamic" or (body == "kinematic" and kgravity))
	gscale = gs

func _own_rids() -> Array:
	var r := []
	var c = o.get_node_or_null("VxCollider")
	if c != null:
		r.append(c.get_rid())
	return r

func _ray(a: Vector3, b: Vector3):
	var q := PhysicsRayQueryParameters3D.create(a, b, 0xFFFFFFFF, _own_rids())
	return o.get_world_3d().direct_space_state.intersect_ray(q)

func _physics_process(dt: float) -> void:
	if o == null:
		return
	if not is3d:
		if o is Node2D:
			o.position += Vector2(vel.x, vel.y) * move_scale * dt
		return
	var yaw := 0.0
	if space == "camera":
		var rig = get_tree().get_first_node_in_group("vx_camera")
		if rig != null:
			yaw = deg_to_rad(rig.yaw)
	elif space == "facing":
		yaw = o.rotation.y
	var lx := vel.x * move_scale
	var lz := vel.z * move_scale
	var hd := Vector3(lx * cos(yaw) + lz * sin(yaw), 0.0, -lx * sin(yaw) + lz * cos(yaw)) * dt
	speed_h = hd.length() / maxf(dt, 0.0001)
	var c: Vector3 = o.global_position
	# walls: one ray at the middle and one near the feet
	if hd.length() > 0.00001:
		var dir := hd.normalized()
		var reach := (absf(dir.x) * size.x + absf(dir.z) * size.z) * 0.5 + hd.length()
		for h in [0.0, -size.y * 0.5 + 0.3]:
			var from := c + Vector3(0, h, 0)
			var hit = _ray(from, from + dir * reach)
			if hit:
				var n: Vector3 = hit.normal
				n.y = 0.0
				if n.length() > 0.0001:
					n = n.normalized()
					var into := hd.dot(n)
					if into < 0.0:
						hd -= n * into
	if gravity_on:
		vel.y += GRAVITY * gscale * dt
	var dy := vel.y * dt
	var np := c + Vector3(hd.x, 0.0, hd.z)
	grounded = false
	if gravity_on or vel.y != 0.0:
		if dy <= 0.0:
			var depth := size.y * 0.5 + (-dy) + 0.02
			var hit2 = _ray(np, np - Vector3(0, depth, 0))
			if hit2 and gravity_on:
				np.y = hit2.position.y + size.y * 0.5
				vel.y = 0.0
				grounded = true
			else:
				np.y += dy
		else:
			var hit3 = _ray(np, np + Vector3(0, size.y * 0.5 + dy + 0.02, 0))
			if hit3 and gravity_on:
				vel.y = 0.0
			else:
				np.y += dy
	o.global_position = np
`;

    const cam = `extends Node
# Vextra Studio – camera rig. Attached to the scene camera; it reproduces the game's 3D camera modes
#   fixed (as placed) | fps (first person) | follow (third person) | orbit, mouse look and 2D follow.
# The "Camera" and "Locked Mouse" blocks of your behaviours talk to this node.

var cam
var mode := "fixed"
var follow_node = null
var follow_name := ""
var distance := 8.0
var height := 3.0
var eye := 1.6
var smooth := 0.1
var yaw := 0.0
var pitch := 0.0
var target := Vector3(0, 1, 0)
var use_target := false
var shake_amt := 0.0
var mdx := 0.0
var mdy := 0.0
var lock_on_click := false
var _pend := Vector2.ZERO
var _pos := Vector3.ZERO
var _hidden = null

func _enter_tree() -> void:
	# registered before any _ready(), so behaviours can already send camera commands while they start
	cam = get_parent()
	add_to_group("vx_camera")

func _ready() -> void:
	if cam is Node3D:
		_pos = cam.global_position
		if use_target:
			cam.look_at_from_position(_pos, target, Vector3.UP)
	if follow_name != "" and follow_node == null:
		follow_node = _find(follow_name)

func _find(n: String):
	var root := get_tree().current_scene
	return root.find_child(n, true, false) if root != null else null

func _input(e: InputEvent) -> void:
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		_pend += e.relative
	elif e is InputEventMouseButton and e.pressed and lock_on_click and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif e is InputEventKey and e.pressed and e.keycode == KEY_ESCAPE and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE

func mouse_lock(on: bool, click: bool) -> void:
	lock_on_click = click
	if on:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

# returns true when the mouse moved since the last call; the scaled deltas are in mdx / mdy
func mouse_take(k: float) -> bool:
	mdx = _pend.x * k
	mdy = _pend.y * k
	var moved := _pend != Vector2.ZERO
	_pend = Vector2.ZERO
	return moved

func command(action: String, t, m: String, value: float, x: float, y: float, z: float, dist: float, h: float, ey: float, lerp_k: float, sens: float) -> void:
	match action:
		"follow":
			follow_node = t
			smooth = lerp_k
		"stopFollow":
			follow_node = null
		"moveTo":
			follow_node = null
			if cam is Node3D:
				_pos = Vector3(x, y, z)
				mode = "fixed"
			elif cam is Camera2D:
				cam.global_position = Vector2(x, y)
		"zoom":
			if cam is Camera3D:
				cam.fov = clampf(value, 10.0, 140.0)
			elif cam is Camera2D:
				cam.zoom = Vector2(maxf(value, 0.05), maxf(value, 0.05))
		"shake":
			shake_amt = value
		"mode3d":
			mode = m
			if t != null:
				follow_node = t
			distance = dist
			height = h
			eye = ey
			smooth = lerp_k
		"look":
			var eff := mode
			yaw -= mdx * sens
			pitch = clampf(pitch - mdy * sens * (1.0 if eff == "fps" else -1.0), -85.0, 85.0)
			if t != null and eff == "fps" and t is Node3D:
				t.rotation_degrees.y = yaw
		"lookAt":
			if t != null and t is Node3D:
				target = t.global_position
				use_target = true

func _process(dt: float) -> void:
	if cam == null:
		return
	if cam is Camera2D:
		_process2d(dt)
		return
	if not (cam is Camera3D):
		return
	var fo = follow_node if (follow_node != null and is_instance_valid(follow_node)) else null
	var k := 1.0 if smooth >= 1.0 else 1.0 - pow(1.0 - smooth, dt * 60.0 + 0.0001)
	if _hidden != null and (mode != "fps" or fo != _hidden):
		if is_instance_valid(_hidden):
			_hidden.visible = true
		_hidden = null
	var yr := deg_to_rad(yaw)
	var pr := deg_to_rad(pitch)
	if mode == "follow" and fo != null:
		var fp: Vector3 = fo.global_position
		var want := fp + Vector3(sin(yr) * cos(pr) * distance, sin(pr) * distance + height, cos(yr) * cos(pr) * distance)
		_pos = _pos.lerp(want, k)
		target = fp + Vector3(0, 1, 0)
		use_target = true
	elif mode == "orbit":
		var t: Vector3 = fo.global_position if fo != null else target
		_pos = t + Vector3(sin(yr) * cos(pr) * distance, sin(pr) * distance, cos(yr) * cos(pr) * distance)
		target = t
		use_target = true
	elif mode == "fps" and fo != null:
		if _hidden != fo:
			fo.visible = false
			_hidden = fo
		_pos = fo.global_position + Vector3(0, eye, 0)
		target = _pos + Vector3(-sin(yr) * cos(pr), sin(pr), -cos(yr) * cos(pr))
		use_target = true
	var sh := shake_amt * 0.05
	if shake_amt > 0.0:
		shake_amt = maxf(0.0, shake_amt - dt * 20.0)
	var p := _pos + Vector3(randf() - 0.5, randf() - 0.5, randf() - 0.5) * sh
	if use_target and p.distance_to(target) > 0.001:
		var up := Vector3.UP
		if absf((target - p).normalized().dot(up)) > 0.999:
			up = Vector3.FORWARD
		cam.look_at_from_position(p, target, up)
	else:
		cam.global_position = p

func _process2d(dt: float) -> void:
	var fo = follow_node if (follow_node != null and is_instance_valid(follow_node)) else null
	if fo == null or not (fo is Node2D):
		return
	var k := 1.0 if smooth >= 1.0 else 1.0 - pow(1.0 - smooth, dt * 60.0 + 0.0001)
	var half: Vector2 = get_viewport().get_visible_rect().size * 0.5 / cam.zoom
	cam.global_position = cam.global_position.lerp(fo.global_position - half, k)
`;
    return [{ path: 'scripts/VxBody.gd', data: body }, { path: 'scripts/VxCamera.gd', data: cam }];
  }


  /* ======================= Unity 6 (C#) ======================= */
  // Vextra is right-handed (-Z is forward), Unity is left-handed: the export maps Vextra (x, y, z) → Unity (x, y, −z) and negates the x / y rotations.
  function cs(project) {
    const G = gravityOf(project);
    const body = `using UnityEngine;

/// <summary>Vextra Studio – shared physics body of ONE object (velocity, gravity, ground / wall checks). Added automatically by the translated behaviours.</summary>
public class VxBody : MonoBehaviour
{
    public const float Gravity = ${G}f;
    public bool is2D;
    public Vector3 vel;                       // Vextra space (y up, −z forward)
    public string space = "world";            // how vel.x / vel.z are read: world | facing | camera
    public bool gravityOn;
    public float gscale = 1f, moveScale = 1f;
    public Vector3 size = Vector3.one;
    [System.NonSerialized] public bool grounded;
    [System.NonSerialized] public float speedH;

    public void SetVel(string mode, string sp, float x, float y, float z)
    {
        if (mode == "stop") { vel = Vector3.zero; return; }
        if (!float.IsNaN(x) || !float.IsNaN(z)) space = sp;
        var v = new[] { x, y, z };
        for (int i = 0; i < 3; i++) { if (float.IsNaN(v[i])) continue; vel[i] = mode == "add" ? vel[i] + v[i] : (mode == "multiply" ? vel[i] * v[i] : v[i]); }
    }
    public void Impulse(string dir, float force, string mode, string axis, bool onlyGrounded)
    {
        if (onlyGrounded && !grounded) return;
        Vector3 d = Vector3.zero;
        if (dir == "up") d = new Vector3(0, is2D ? -1 : 1, 0); else if (dir == "down") d = new Vector3(0, is2D ? 1 : -1, 0);
        else if (dir == "left") d = new Vector3(-1, 0, 0); else if (dir == "right") d = new Vector3(1, 0, 0);
        d *= force;
        if (axis != "y") { vel.x = (mode == "set" ? 0f : vel.x) + d.x; vel.z = (mode == "set" ? 0f : vel.z) + d.z; }
        if (axis != "x") vel.y = (mode == "set" ? 0f : vel.y) + d.y;
    }
    public void SetPhysics(string body, bool kgravity, float gs)
    {
        gravityOn = !is2D && (body == "dynamic" || (body == "kinematic" && kgravity)); gscale = gs;
    }
    bool Ray(Vector3 a, Vector3 b, out RaycastHit hit)
    {
        var d = b - a; hit = default(RaycastHit); bool any = false; float best = float.MaxValue;
        foreach (var h in Physics.RaycastAll(a, d.normalized, d.magnitude, ~0, QueryTriggerInteraction.Ignore))
        {
            if (h.collider.transform.IsChildOf(transform)) continue;
            if (h.distance < best) { best = h.distance; hit = h; any = true; }
        }
        return any;
    }
    static Vector3 U(Vector3 v) { return new Vector3(v.x, v.y, -v.z); }   // Vextra ↔ Unity

    void Update()
    {
        float dt = Time.deltaTime;
        if (is2D) { transform.position += new Vector3(vel.x, -vel.y, 0f) * moveScale * dt; return; }
        float yaw = 0f;
        if (space == "camera" && VxCamera.Instance != null) yaw = VxCamera.Instance.yaw * Mathf.Deg2Rad;
        else if (space == "facing") yaw = -transform.eulerAngles.y * Mathf.Deg2Rad;
        float lx = vel.x * moveScale, lz = vel.z * moveScale;
        var hd = new Vector3(lx * Mathf.Cos(yaw) + lz * Mathf.Sin(yaw), 0f, -lx * Mathf.Sin(yaw) + lz * Mathf.Cos(yaw)) * dt;   // Vextra space
        speedH = hd.magnitude / Mathf.Max(dt, 0.0001f);
        var hu = U(hd);                                                                                                       // Unity space
        Vector3 c = transform.position;
        if (hu.sqrMagnitude > 1e-10f)
        {
            var dir = hu.normalized; float reach = (Mathf.Abs(dir.x) * size.x + Mathf.Abs(dir.z) * size.z) * 0.5f + hu.magnitude;
            foreach (var hh in new[] { 0f, -size.y * 0.5f + 0.3f })
            {
                var from = c + new Vector3(0f, hh, 0f); RaycastHit hit;
                if (Ray(from, from + dir * reach, out hit)) { var n = hit.normal; n.y = 0f; if (n.sqrMagnitude > 1e-6f) { n.Normalize(); float into = Vector3.Dot(hu, n); if (into < 0f) hu -= n * into; } }
            }
        }
        if (gravityOn) vel.y += Gravity * gscale * dt;
        float dy = vel.y * dt; var np = c + new Vector3(hu.x, 0f, hu.z); grounded = false;
        if (gravityOn || vel.y != 0f)
        {
            RaycastHit h2;
            if (dy <= 0f)
            {
                if (gravityOn && Ray(np, np - new Vector3(0f, size.y * 0.5f - dy + 0.02f, 0f), out h2)) { np.y = h2.point.y + size.y * 0.5f; vel.y = 0f; grounded = true; }
                else np.y += dy;
            }
            else
            {
                if (gravityOn && Ray(np, np + new Vector3(0f, size.y * 0.5f + dy + 0.02f, 0f), out h2)) vel.y = 0f; else np.y += dy;
            }
        }
        transform.position = np;
    }
}
`;
    const cam = `using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

/// <summary>Vextra Studio – camera rig. Put on the scene camera: fixed | fps | follow | orbit modes, mouse look and 2D follow, driven by the game's camera settings and the Camera / Locked Mouse blocks.</summary>
public class VxCamera : MonoBehaviour
{
    public static VxCamera Instance;
    public string mode = "fixed";
    public string followName = "";
    public float distance = 8f, height = 3f, eye = 1.6f, smooth = 0.1f, yaw, pitch;
    public bool useTarget; public Vector3 target = new Vector3(0, 1, 0);   // Vextra space
    [System.NonSerialized] public Transform follow;
    [System.NonSerialized] public float mdx, mdy;
    bool lockOnClick; float shake; Vector2 pend; Vector3 pos; GameObject hidden; Renderer[] hiddenR;
    static Vector3 U(Vector3 v) { return new Vector3(v.x, v.y, -v.z); }

    void Awake() { Instance = this; pos = U(transform.position); }
    void Start() { if (follow == null && followName != "") { var g = GameObject.Find(followName); if (g != null) follow = g.transform; } }

    public void MouseLock(bool on, bool click) { lockOnClick = click; if (on) { Cursor.lockState = CursorLockMode.Locked; Cursor.visible = false; } else { Cursor.lockState = CursorLockMode.None; Cursor.visible = true; } }
    public bool MouseTake(float k) { mdx = pend.x * k; mdy = pend.y * k; bool moved = pend != Vector2.zero; pend = Vector2.zero; return moved; }

    public void Command(string action, GameObject t, string m, float value, float x, float y, float z, float dist, float h, float ey, float lerp, float sens)
    {
        switch (action)
        {
            case "follow": follow = t != null ? t.transform : null; smooth = lerp; break;
            case "stopFollow": follow = null; break;
            case "moveTo": follow = null; pos = new Vector3(x, y, z); mode = "fixed"; break;
            case "zoom": { var c = GetComponent<Camera>(); if (c != null) { if (c.orthographic) c.orthographicSize = 1f / Mathf.Max(0.05f, value) * c.orthographicSize; else c.fieldOfView = Mathf.Clamp(value, 10f, 140f); } break; }
            case "shake": shake = value; break;
            case "mode3d": mode = m; if (t != null) follow = t.transform; distance = dist; height = h; eye = ey; smooth = lerp; break;
            case "look":
                yaw -= mdx * sens; pitch = Mathf.Clamp(pitch - mdy * sens * (mode == "fps" ? 1f : -1f), -85f, 85f);
                if (t != null && mode == "fps") { var e = t.transform.eulerAngles; e.y = -yaw; t.transform.eulerAngles = e; }
                break;
            case "lookAt": if (t != null) { target = U(t.transform.position); useTarget = true; } break;
        }
    }

    void Update()
    {
        Vector2 dl = Vector2.zero; bool esc = false, click = false;
#if ENABLE_INPUT_SYSTEM
        if (Mouse.current != null) { dl = Mouse.current.delta.ReadValue(); click = Mouse.current.leftButton.wasPressedThisFrame; }
        if (Keyboard.current != null) esc = Keyboard.current.escapeKey.wasPressedThisFrame;
        dl.y = -dl.y;
#else
        dl = new Vector2(Input.GetAxisRaw("Mouse X"), -Input.GetAxisRaw("Mouse Y")) * 10f; click = Input.GetMouseButtonDown(0); esc = Input.GetKeyDown(KeyCode.Escape);
#endif
        if (Cursor.lockState == CursorLockMode.Locked) pend += dl;
        if (esc && Cursor.lockState == CursorLockMode.Locked) { Cursor.lockState = CursorLockMode.None; Cursor.visible = true; }
        else if (click && lockOnClick && Cursor.lockState != CursorLockMode.Locked) { Cursor.lockState = CursorLockMode.Locked; Cursor.visible = false; }
        var cam = GetComponent<Camera>(); if (cam != null && cam.orthographic) { Update2D(); return; }
        float dt = Time.deltaTime, k = smooth >= 1f ? 1f : 1f - Mathf.Pow(1f - smooth, dt * 60f + 0.0001f), yr = yaw * Mathf.Deg2Rad, pr = pitch * Mathf.Deg2Rad;
        Transform fo = follow;
        if (hidden != null && (mode != "fps" || fo == null || fo.gameObject != hidden)) { foreach (var r in hiddenR) if (r != null) r.enabled = true; hidden = null; }
        if (mode == "follow" && fo != null)
        {
            var fp = U(fo.position); var want = fp + new Vector3(Mathf.Sin(yr) * Mathf.Cos(pr) * distance, Mathf.Sin(pr) * distance + height, Mathf.Cos(yr) * Mathf.Cos(pr) * distance);
            pos = Vector3.Lerp(pos, want, k); target = fp + Vector3.up; useTarget = true;
        }
        else if (mode == "orbit") { var t = fo != null ? U(fo.position) : target; pos = t + new Vector3(Mathf.Sin(yr) * Mathf.Cos(pr) * distance, Mathf.Sin(pr) * distance, Mathf.Cos(yr) * Mathf.Cos(pr) * distance); target = t; useTarget = true; }
        else if (mode == "fps" && fo != null)
        {
            if (hidden != fo.gameObject) { hiddenR = fo.GetComponentsInChildren<Renderer>(); foreach (var r in hiddenR) r.enabled = false; hidden = fo.gameObject; }
            pos = U(fo.position) + new Vector3(0f, eye, 0f); target = pos + new Vector3(-Mathf.Sin(yr) * Mathf.Cos(pr), Mathf.Sin(pr), -Mathf.Cos(yr) * Mathf.Cos(pr)); useTarget = true;
        }
        float sh = shake * 0.05f; if (shake > 0f) shake = Mathf.Max(0f, shake - dt * 20f);
        var p = pos + new Vector3(Random.value - 0.5f, Random.value - 0.5f, Random.value - 0.5f) * sh;
        transform.position = U(p);
        if (useTarget && (p - target).sqrMagnitude > 1e-6f) transform.rotation = Quaternion.LookRotation(U(target) - U(p), Vector3.up);
    }
    void Update2D()
    {
        if (follow == null) return;
        float k = smooth >= 1f ? 1f : 1f - Mathf.Pow(1f - smooth, Time.deltaTime * 60f + 0.0001f);
        var want = follow.position; want.z = transform.position.z; transform.position = Vector3.Lerp(transform.position, want, k);
    }
}
`;
    return [{ path: 'Assets/Vextra/Runtime/VxBody.cs', data: body }, { path: 'Assets/Vextra/Runtime/VxCamera.cs', data: cam }];
  }

  /* ======================= Unreal Engine 5.9 (C++) ======================= */
  // Unreal is left-handed with Z up: Vextra (x, y, z) → Unreal (X = x, Y = z, Z = y) × 100 (centimetres). Rotations: pitch = rx, yaw = −ry, roll = −rz.
  function cpp(project) {
    const G = gravityOf(project);
    const worldH = `#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "VxWorld.generated.h"

/** Vextra Studio – wires the exported game together when the level starts: reads Content/Vextra/levels.json, attaches the translated behaviours and physics bodies to the actors, and creates the camera rig. */
UCLASS()
class UVxWorld : public UWorldSubsystem
{
	GENERATED_BODY()
public:
	virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return true; }
	virtual void OnWorldBeginPlay(UWorld& InWorld) override;
};
`;
    const worldC = `#include "VxWorld.h"
#include "VxBody.h"
#include "VxCameraRig.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Actor.h"
#include "Camera/CameraActor.h"
#include "Components/ActorComponent.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

static FVector VxVec(const TSharedPtr<FJsonObject>& O, const TCHAR* Key, const FVector& Dflt)
{
	const TArray<TSharedPtr<FJsonValue>>* A;
	if (O.IsValid() && O->TryGetArrayField(Key, A) && A->Num() >= 3) return FVector((*A)[0]->AsNumber(), (*A)[1]->AsNumber(), (*A)[2]->AsNumber());
	return Dflt;
}

void UVxWorld::OnWorldBeginPlay(UWorld& W)
{
	Super::OnWorldBeginPlay(W);
	FString Txt; bool bOk = false;
	const FString Paths[2] = { FPaths::ProjectContentDir() / TEXT("Vextra/levels.json"), FPaths::ProjectDir() / TEXT("Vextra/levels.json") };
	for (const FString& P : Paths) { if (FFileHelper::LoadFileToString(Txt, *P)) { bOk = true; break; } }
	if (!bOk) { UE_LOG(LogTemp, Warning, TEXT("Vextra: levels.json not found (copy the Vextra folder into the project's Content folder)")); return; }
	TSharedPtr<FJsonObject> Root; TSharedRef<TJsonReader<>> Rd = TJsonReaderFactory<>::Create(Txt);
	if (!FJsonSerializer::Deserialize(Rd, Root) || !Root.IsValid()) return;
	const TArray<TSharedPtr<FJsonValue>>* Levels; if (!Root->TryGetArrayField(TEXT("levels"), Levels) || Levels->Num() == 0) return;
	FString Map = W.GetMapName(); Map.RemoveFromStart(W.StreamingLevelsPrefix);
	TSharedPtr<FJsonObject> Lv;
	for (const TSharedPtr<FJsonValue>& V : *Levels) { TSharedPtr<FJsonObject> O = V->AsObject(); if (O.IsValid() && O->GetStringField(TEXT("name")) == Map) Lv = O; }
	if (!Lv.IsValid()) Lv = (*Levels)[0]->AsObject();
	TMap<FString, AActor*> ByName;
	for (TActorIterator<AActor> It(&W); It; ++It) { for (const FName& T : It->Tags) { const FString S = T.ToString(); if (S.StartsWith(TEXT("vx:"))) ByName.Add(S.RightChop(3), *It); } }
	const bool b2D = Lv->GetStringField(TEXT("dimension")) == TEXT("2d");
	const TArray<TSharedPtr<FJsonValue>>* Actors;
	if (Lv->TryGetArrayField(TEXT("actors"), Actors))
	{
		for (const TSharedPtr<FJsonValue>& V : *Actors)
		{
			TSharedPtr<FJsonObject> A = V->AsObject(); if (!A.IsValid()) continue;
			AActor** Found = ByName.Find(A->GetStringField(TEXT("name"))); if (!Found || !*Found) continue; AActor* Act = *Found;
			const TSharedPtr<FJsonObject>* Body;
			if (A->TryGetObjectField(TEXT("body"), Body))
			{
				UVxBody* B = NewObject<UVxBody>(Act, TEXT("VxBody")); B->bIs2D = b2D; B->bGravityOn = (*Body)->GetBoolField(TEXT("gravity")); B->GravityScale = (*Body)->GetNumberField(TEXT("gscale")); B->Size = VxVec(*Body, TEXT("size"), FVector(1.f, 1.f, 1.f)); B->RegisterComponent();
			}
			const TArray<TSharedPtr<FJsonValue>>* Comps;
			if (A->TryGetArrayField(TEXT("components"), Comps))
			{
				for (const TSharedPtr<FJsonValue>& C : *Comps)
				{
					const FString Cls = C->AsString();
					UClass* K = FindFirstObject<UClass>(*Cls.RightChop(1), EFindFirstObjectOptions::NativeFirst);
					if (!K) { UE_LOG(LogTemp, Warning, TEXT("Vextra: class %s not found – compile the Source folder first"), *Cls); continue; }
					UActorComponent* Comp = NewObject<UActorComponent>(Act, K); if (Comp) { if (b2D) { if (FBoolProperty* P = FindFProperty<FBoolProperty>(K, TEXT("bIs2D"))) P->SetPropertyValue_InContainer(Comp, true); } Comp->RegisterComponent(); }
				}
			}
		}
	}
	// camera rig (3D scenes and 2D scenes alike: the rig follows / aims the camera actor)
	const TSharedPtr<FJsonObject>* Cam;
	if (Lv->TryGetObjectField(TEXT("camera"), Cam))
	{
		AActor* CamActor = nullptr; const FString CamName = (*Cam)->GetStringField(TEXT("actor"));
		if (!CamName.IsEmpty()) { if (AActor** F = ByName.Find(CamName)) CamActor = *F; }
		if (!CamActor) { FActorSpawnParameters Sp; CamActor = W.SpawnActor<ACameraActor>(VxVec(*Cam, TEXT("location"), FVector::ZeroVector), FRotator::ZeroRotator, Sp); }
		if (CamActor)
		{
			UVxCameraRig* R = NewObject<UVxCameraRig>(CamActor, TEXT("VxCameraRig"));
			R->Mode = (*Cam)->GetStringField(TEXT("mode")); R->Distance = (*Cam)->GetNumberField(TEXT("distance")); R->Height = (*Cam)->GetNumberField(TEXT("height")); R->Eye = (*Cam)->GetNumberField(TEXT("eye"));
			R->Smooth = (*Cam)->GetNumberField(TEXT("lerp")); R->Yaw = (*Cam)->GetNumberField(TEXT("yaw")); R->Pitch = (*Cam)->GetNumberField(TEXT("pitch")); R->FollowTag = TEXT("vx:") + (*Cam)->GetStringField(TEXT("follow"));
			if ((*Cam)->GetBoolField(TEXT("useTarget"))) { R->bUseTarget = true; R->Target = VxVec(*Cam, TEXT("target"), FVector(0.f, 1.f, 0.f)); }
			if (R->FollowTag == TEXT("vx:")) R->FollowTag.Empty();
			R->RegisterComponent();
		}
	}
}
`;
    const bodyH = `#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "VxBody.generated.h"

/** Vextra Studio – shared physics body of ONE actor (velocity, gravity, ground / wall checks). Added automatically by the translated behaviours. */
UCLASS(ClassGroup=(Vextra), meta=(BlueprintSpawnableComponent))
class UVxBody : public UActorComponent
{
	GENERATED_BODY()
public:
	UVxBody();
	static constexpr float Gravity = (float)(${G});
	UPROPERTY(EditAnywhere, Category="Vextra") bool bIs2D = false;
	UPROPERTY(EditAnywhere, Category="Vextra") bool bGravityOn = false;
	UPROPERTY(EditAnywhere, Category="Vextra") float GravityScale = 1.f;
	UPROPERTY(EditAnywhere, Category="Vextra") FVector Size = FVector(1.f, 1.f, 1.f);   // Vextra units (width, height, depth)
	FVector Vel = FVector::ZeroVector;      // Vextra space (Y up, −Z forward)
	FString Space = TEXT("world");          // how Vel.X / Vel.Z are read: world | facing | camera
	float MoveScale = 1.f, SpeedH = 0.f;
	bool bGrounded = false;

	void SetVel(const FString& Mode, const FString& Sp, float X, float Y, float Z);
	void Impulse(const FString& Dir, float Force, const FString& Mode, const FString& Axis, bool bOnlyGrounded);
	void SetPhysics(const FString& Body, bool bKGravity, float Gs);
	virtual void TickComponent(float Dt, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;
private:
	bool Trace(const FVector& A, const FVector& B, FHitResult& Hit) const;
};
`;
    const bodyC = `#include "VxBody.h"
#include "VxCameraRig.h"
#include "GameFramework/Actor.h"
#include "Engine/World.h"
#include "CollisionQueryParams.h"

UVxBody::UVxBody() { PrimaryComponentTick.bCanEverTick = true; }

void UVxBody::SetVel(const FString& Mode, const FString& Sp, float X, float Y, float Z)
{
	if (Mode == TEXT("stop")) { Vel = FVector::ZeroVector; return; }
	if (!FMath::IsNaN(X) || !FMath::IsNaN(Z)) Space = Sp;
	float V[3] = { X, Y, Z };
	for (int32 i = 0; i < 3; i++) { if (FMath::IsNaN(V[i])) continue; Vel[i] = Mode == TEXT("add") ? Vel[i] + V[i] : (Mode == TEXT("multiply") ? Vel[i] * V[i] : V[i]); }
}
void UVxBody::Impulse(const FString& Dir, float Force, const FString& Mode, const FString& Axis, bool bOnlyGrounded)
{
	if (bOnlyGrounded && !bGrounded) return;
	FVector D = FVector::ZeroVector;
	if (Dir == TEXT("up")) D.Y = bIs2D ? -1.f : 1.f; else if (Dir == TEXT("down")) D.Y = bIs2D ? 1.f : -1.f;
	else if (Dir == TEXT("left")) D.X = -1.f; else if (Dir == TEXT("right")) D.X = 1.f;
	D *= Force;
	if (Axis != TEXT("y")) { Vel.X = (Mode == TEXT("set") ? 0.f : Vel.X) + D.X; Vel.Z = (Mode == TEXT("set") ? 0.f : Vel.Z) + D.Z; }
	if (Axis != TEXT("x")) Vel.Y = (Mode == TEXT("set") ? 0.f : Vel.Y) + D.Y;
}
void UVxBody::SetPhysics(const FString& Body, bool bKGravity, float Gs)
{
	bGravityOn = !bIs2D && (Body == TEXT("dynamic") || (Body == TEXT("kinematic") && bKGravity)); GravityScale = Gs;
}
bool UVxBody::Trace(const FVector& A, const FVector& B, FHitResult& Hit) const
{
	FCollisionQueryParams P(SCENE_QUERY_STAT(VxBody), false, GetOwner());
	return GetWorld()->LineTraceSingleByChannel(Hit, A, B, ECC_Visibility, P);
}
void UVxBody::TickComponent(float Dt, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
	Super::TickComponent(Dt, TickType, ThisTickFunction);
	AActor* O = GetOwner(); if (!O || Dt <= 0.f) return;
	if (bIs2D) { O->AddActorWorldOffset(FVector(Vel.X, 0.f, -Vel.Y) * MoveScale * Dt); return; }
	float Yaw = 0.f;
	if (Space == TEXT("camera") && UVxCameraRig::Instance.IsValid()) Yaw = FMath::DegreesToRadians(UVxCameraRig::Instance->Yaw);
	else if (Space == TEXT("facing")) Yaw = FMath::DegreesToRadians(-O->GetActorRotation().Yaw);
	const float Lx = Vel.X * MoveScale, Lz = Vel.Z * MoveScale;
	const FVector Hd(Lx * FMath::Cos(Yaw) + Lz * FMath::Sin(Yaw), 0.f, -Lx * FMath::Sin(Yaw) + Lz * FMath::Cos(Yaw));   // Vextra space, units per second
	SpeedH = Hd.Size();
	FVector Hu(Hd.X * Dt * 100.f, Hd.Z * Dt * 100.f, 0.f);       // Unreal space, cm
	const FVector C = O->GetActorLocation(); const FVector SzCm = Size * 100.f; // X = width, Y = height, Z = depth
	if (Hu.SizeSquared() > 1e-6f)
	{
		const FVector Dir = Hu.GetSafeNormal(); const float Reach = (FMath::Abs(Dir.X) * SzCm.X + FMath::Abs(Dir.Y) * SzCm.Z) * 0.5f + Hu.Size();
		const float Offs[2] = { 0.f, -SzCm.Y * 0.5f + 30.f };
		for (int32 k = 0; k < 2; k++)
		{
			const FVector From = C + FVector(0.f, 0.f, Offs[k]); FHitResult Hit;
			if (Trace(From, From + Dir * Reach, Hit)) { FVector N = Hit.ImpactNormal; N.Z = 0.f; if (N.SizeSquared() > 1e-6f) { N.Normalize(); const float Into = FVector::DotProduct(Hu, N); if (Into < 0.f) Hu -= N * Into; } }
		}
	}
	if (bGravityOn) Vel.Y += Gravity * GravityScale * Dt;
	const float Dz = Vel.Y * Dt * 100.f; FVector Np = C + FVector(Hu.X, Hu.Y, 0.f); bGrounded = false;
	if (bGravityOn || Vel.Y != 0.f)
	{
		FHitResult H2;
		if (Dz <= 0.f)
		{
			if (bGravityOn && Trace(Np, Np - FVector(0.f, 0.f, SzCm.Y * 0.5f - Dz + 2.f), H2)) { Np.Z = H2.ImpactPoint.Z + SzCm.Y * 0.5f; Vel.Y = 0.f; bGrounded = true; }
			else Np.Z += Dz;
		}
		else
		{
			if (bGravityOn && Trace(Np, Np + FVector(0.f, 0.f, SzCm.Y * 0.5f + Dz + 2.f), H2)) Vel.Y = 0.f; else Np.Z += Dz;
		}
	}
	O->SetActorLocation(Np);
}
`;
    const rigH = `#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "VxCameraRig.generated.h"

/** Vextra Studio – camera rig. Lives on the camera actor: fixed | fps | follow | orbit modes, mouse look and 2D follow, driven by the game's camera settings and the Camera / Locked Mouse blocks. */
UCLASS(ClassGroup=(Vextra), meta=(BlueprintSpawnableComponent))
class UVxCameraRig : public UActorComponent
{
	GENERATED_BODY()
public:
	UVxCameraRig();
	static TWeakObjectPtr<UVxCameraRig> Instance;
	UPROPERTY(EditAnywhere, Category="Vextra") FString Mode = TEXT("fixed");
	UPROPERTY(EditAnywhere, Category="Vextra") FString FollowTag;
	UPROPERTY(EditAnywhere, Category="Vextra") float Distance = 8.f, Height = 3.f, Eye = 1.6f, Smooth = 0.1f, Yaw = 0.f, Pitch = 0.f;
	UPROPERTY(EditAnywhere, Category="Vextra") bool bUseTarget = false;
	UPROPERTY(EditAnywhere, Category="Vextra") FVector Target = FVector(0.f, 1.f, 0.f);   // Vextra space
	TWeakObjectPtr<AActor> Follow;
	float Mdx = 0.f, Mdy = 0.f;

	void Command(const FString& Action, AActor* T, const FString& M, float Value, float X, float Y, float Z, float Dist, float H, float Ey, float Lerp, float Sens);
	void MouseLock(bool bOn, bool bClick);
	bool MouseTake(float K);
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void TickComponent(float Dt, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;
private:
	bool bLockOnClick = false; float Shake = 0.f; FVector2D Pend = FVector2D::ZeroVector; FVector Pos = FVector::ZeroVector; TWeakObjectPtr<AActor> Hidden;
	static FVector ToUE(const FVector& V) { return FVector(V.X, V.Z, V.Y) * 100.f; }
	static FVector FromUE(const FVector& V) { return FVector(V.X, V.Z, V.Y) / 100.f; }
};
`;
    const rigC = `#include "VxCameraRig.h"
#include "GameFramework/Actor.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Camera/CameraComponent.h"
#include "Camera/CameraActor.h"
#include "EngineUtils.h"
#include "Engine/World.h"
#include "InputCoreTypes.h"

TWeakObjectPtr<UVxCameraRig> UVxCameraRig::Instance;

UVxCameraRig::UVxCameraRig() { PrimaryComponentTick.bCanEverTick = true; PrimaryComponentTick.TickGroup = TG_PostPhysics; }

void UVxCameraRig::BeginPlay()
{
	Super::BeginPlay();
	Instance = this;
	Pos = FromUE(GetOwner()->GetActorLocation());
	if (!FollowTag.IsEmpty() && !Follow.IsValid())
	{
		for (TActorIterator<AActor> It(GetWorld()); It; ++It) { if (It->ActorHasTag(FName(*FollowTag))) { Follow = *It; break; } }
	}
	if (APlayerController* PC = UGameplayStatics::GetPlayerController(this, 0)) PC->SetViewTargetWithBlend(GetOwner(), 0.f);
}
void UVxCameraRig::EndPlay(const EEndPlayReason::Type Reason) { if (Instance.Get() == this) Instance.Reset(); Super::EndPlay(Reason); }

void UVxCameraRig::MouseLock(bool bOn, bool bClick)
{
	bLockOnClick = bClick;
	if (APlayerController* PC = UGameplayStatics::GetPlayerController(this, 0))
	{
		PC->bShowMouseCursor = !bOn;
		if (bOn) PC->SetInputMode(FInputModeGameOnly()); else PC->SetInputMode(FInputModeGameAndUI());
	}
}
bool UVxCameraRig::MouseTake(float K)
{
	Mdx = Pend.X * K; Mdy = Pend.Y * K; const bool bMoved = !Pend.IsNearlyZero(); Pend = FVector2D::ZeroVector; return bMoved;
}
void UVxCameraRig::Command(const FString& Action, AActor* T, const FString& M, float Value, float X, float Y, float Z, float Dist, float H, float Ey, float Lerp, float Sens)
{
	if (Action == TEXT("follow")) { Follow = T; Smooth = Lerp; }
	else if (Action == TEXT("stopFollow")) Follow.Reset();
	else if (Action == TEXT("moveTo")) { Follow.Reset(); Pos = FVector(X, Y, Z); Mode = TEXT("fixed"); }
	else if (Action == TEXT("zoom")) { if (UCameraComponent* Cam = GetOwner()->FindComponentByClass<UCameraComponent>()) Cam->SetFieldOfView(FMath::Clamp(Value, 10.f, 140.f)); }
	else if (Action == TEXT("shake")) Shake = Value;
	else if (Action == TEXT("mode3d")) { Mode = M; if (T) Follow = T; Distance = Dist; Height = H; Eye = Ey; Smooth = Lerp; }
	else if (Action == TEXT("look"))
	{
		Yaw -= Mdx * Sens; Pitch = FMath::Clamp(Pitch - Mdy * Sens * (Mode == TEXT("fps") ? 1.f : -1.f), -85.f, 85.f);
		if (T && Mode == TEXT("fps")) { FRotator R = T->GetActorRotation(); R.Yaw = -Yaw; T->SetActorRotation(R); }
	}
	else if (Action == TEXT("lookAt")) { if (T) { Target = FromUE(T->GetActorLocation()); bUseTarget = true; } }
}
void UVxCameraRig::TickComponent(float Dt, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
	Super::TickComponent(Dt, TickType, ThisTickFunction);
	AActor* O = GetOwner(); APlayerController* PC = UGameplayStatics::GetPlayerController(this, 0); if (!O || !PC) return;
	const bool bLocked = !PC->bShowMouseCursor;
	if (bLocked) { float Dx = 0.f, Dy = 0.f; PC->GetInputMouseDelta(Dx, Dy); Pend += FVector2D(Dx * 10.f, -Dy * 10.f); }
	if (bLocked && PC->WasInputKeyJustPressed(EKeys::Escape)) { PC->bShowMouseCursor = true; PC->SetInputMode(FInputModeGameAndUI()); }
	else if (!bLocked && bLockOnClick && PC->WasInputKeyJustPressed(EKeys::LeftMouseButton)) MouseLock(true, true);
	AActor* Fo = Follow.Get();
	const float K = Smooth >= 1.f ? 1.f : 1.f - FMath::Pow(1.f - Smooth, Dt * 60.f + 0.0001f), Yr = FMath::DegreesToRadians(Yaw), Pr = FMath::DegreesToRadians(Pitch);
	if (Hidden.IsValid() && (Mode != TEXT("fps") || Hidden.Get() != Fo)) { Hidden->SetActorHiddenInGame(false); Hidden.Reset(); }
	if (Mode == TEXT("follow") && Fo)
	{
		const FVector Fp = FromUE(Fo->GetActorLocation());
		const FVector Want = Fp + FVector(FMath::Sin(Yr) * FMath::Cos(Pr) * Distance, FMath::Sin(Pr) * Distance + Height, FMath::Cos(Yr) * FMath::Cos(Pr) * Distance);
		Pos = FMath::Lerp(Pos, Want, K); Target = Fp + FVector(0.f, 1.f, 0.f); bUseTarget = true;
	}
	else if (Mode == TEXT("orbit"))
	{
		const FVector T = Fo ? FromUE(Fo->GetActorLocation()) : Target;
		Pos = T + FVector(FMath::Sin(Yr) * FMath::Cos(Pr) * Distance, FMath::Sin(Pr) * Distance, FMath::Cos(Yr) * FMath::Cos(Pr) * Distance); Target = T; bUseTarget = true;
	}
	else if (Mode == TEXT("fps") && Fo)
	{
		if (Hidden.Get() != Fo) { Fo->SetActorHiddenInGame(true); Hidden = Fo; }
		Pos = FromUE(Fo->GetActorLocation()) + FVector(0.f, Eye, 0.f);
		Target = Pos + FVector(-FMath::Sin(Yr) * FMath::Cos(Pr), FMath::Sin(Pr), -FMath::Cos(Yr) * FMath::Cos(Pr)); bUseTarget = true;
	}
	const float Sh = Shake * 0.05f; if (Shake > 0.f) Shake = FMath::Max(0.f, Shake - Dt * 20.f);
	const FVector P = Pos + FVector(FMath::FRand() - 0.5f, FMath::FRand() - 0.5f, FMath::FRand() - 0.5f) * Sh;
	O->SetActorLocation(ToUE(P));
	if (bUseTarget && (P - Target).SizeSquared() > 1e-6f) O->SetActorRotation(FRotationMatrix::MakeFromX(ToUE(Target) - ToUE(P)).Rotator());
}
`;
    return [{ path: 'Vextra/Source/VxWorld.h', data: worldH }, { path: 'Vextra/Source/VxWorld.cpp', data: worldC }, { path: 'Vextra/Source/VxBody.h', data: bodyH }, { path: 'Vextra/Source/VxBody.cpp', data: bodyC }, { path: 'Vextra/Source/VxCameraRig.h', data: rigH }, { path: 'Vextra/Source/VxCameraRig.cpp', data: rigC }];
  }

  const G = typeof window !== 'undefined' ? window : globalThis; G.VX = G.VX || {}; G.VX.engineRuntime = Object.assign(G.VX.engineRuntime || {}, { gd, cs, cpp, _gravityOf: gravityOf });
  if (typeof module !== 'undefined' && module.exports) module.exports = G.VX.engineRuntime;
})();
