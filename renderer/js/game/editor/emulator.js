/* Vextra game editor – device emulators for the Play tab: iPhone / iPad (iOS), Android phones and tablets, a VR headset and AR on a phone.
 *
 * What it does (and does not):
 *  - Phones / tablets: the game runs at the device's real CSS size and pixel ratio inside a device frame (notch, status bar, home bar, safe areas).
 *    The page sees that device: user agent, platform, touch points, "(pointer: coarse)", orientation, battery, network, dark mode, background / foreground,
 *    iOS motion-permission prompt, and the APIs that platform does not have (no vibrate / Bluetooth / USB on iOS). The mouse becomes a finger.
 *  - VR headset: the game's stereo (two-eye) mode is shown through headset lenses; the head (turn, nod, tilt, move) and both hand controllers
 *    (stick, trigger, grip, A / B) are driven from the panel, so VR blocks can be tested without a headset.
 *  - AR on a phone: the game's camera pass-through mode gets a virtual camera (a procedural room, desk or garden that moves with the phone),
 *    a light slider and a floor to place things on.
 * It is an emulator of the *behaviour games can observe*, not of the hardware: there is no real WebXR session, no real ARCore / ARKit and no GPU
 * of the real device, so frame rate and rendering quality are those of your computer. */
(function () {
  const { h } = VX;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const IOS_MISSING = ['vibrate', 'bluetooth', 'usb', 'serial', 'hid', 'getBattery', 'xr'];
  const PROFILES = [
    { id: 'off', name: 'Off – plain preview' },
    { id: 'iphone15', group: 'iOS', name: 'iPhone 15 Pro', os: 'ios', kind: 'phone', w: 393, h: 852, dpr: 3, radius: 55, bar: 'island', safe: { t: 59, b: 34 }, home: 'pill',
      ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', platform: 'iPhone', vendor: 'Apple Computer, Inc.', missing: IOS_MISSING },
    { id: 'iphonese', group: 'iOS', name: 'iPhone SE', os: 'ios', kind: 'phone', w: 375, h: 667, dpr: 2, radius: 8, bar: 'flat', safe: { t: 20, b: 0 }, home: 'button',
      ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', platform: 'iPhone', vendor: 'Apple Computer, Inc.', missing: IOS_MISSING },
    { id: 'ipad', group: 'iOS', name: 'iPad Pro 11"', os: 'ios', kind: 'tablet', w: 834, h: 1194, dpr: 2, radius: 24, bar: 'tablet', safe: { t: 24, b: 20 }, home: 'pill',
      ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15', platform: 'MacIntel', vendor: 'Apple Computer, Inc.', missing: IOS_MISSING },
    { id: 'pixel8', group: 'Android', name: 'Google Pixel 8', os: 'android', kind: 'phone', w: 412, h: 915, dpr: 2.625, radius: 40, bar: 'hole', safe: { t: 34, b: 0 }, home: 'gesture',
      ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36', platform: 'Linux armv81', vendor: 'Google Inc.', missing: [] },
    { id: 's24', group: 'Android', name: 'Samsung Galaxy S24', os: 'android', kind: 'phone', w: 360, h: 780, dpr: 3, radius: 36, bar: 'hole', safe: { t: 32, b: 0 }, home: 'gesture',
      ua: 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36', platform: 'Linux armv81', vendor: 'Google Inc.', missing: [] },
    { id: 'tab', group: 'Android', name: 'Android tablet', os: 'android', kind: 'tablet', w: 800, h: 1280, dpr: 2, radius: 18, bar: 'tablet', safe: { t: 24, b: 0 }, home: 'gesture',
      ua: 'Mozilla/5.0 (Linux; Android 14; SM-X810) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', platform: 'Linux armv81', vendor: 'Google Inc.', missing: [] },
    { id: 'quest', group: 'VR & AR', name: 'VR headset (Quest-style)', os: 'android', kind: 'vr', vr: true, w: 1280, h: 640, dpr: 1, radius: 90, bar: 'none', safe: { t: 0, b: 0 }, home: 'none', touch: false,
      ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/33.0 Chrome/126.0.0.0 VR Safari/537.36', platform: 'Linux x86_64', vendor: 'Google Inc.', missing: ['getBattery'] },
    { id: 'ar-iphone', group: 'VR & AR', name: 'AR on iPhone 15 Pro', os: 'ios', kind: 'phone', ar: true, w: 393, h: 852, dpr: 3, radius: 55, bar: 'island', safe: { t: 59, b: 34 }, home: 'pill',
      ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', platform: 'iPhone', vendor: 'Apple Computer, Inc.', missing: IOS_MISSING },
    { id: 'ar-pixel', group: 'VR & AR', name: 'AR on Google Pixel 8', os: 'android', kind: 'phone', ar: true, w: 412, h: 915, dpr: 2.625, radius: 40, bar: 'hole', safe: { t: 34, b: 0 }, home: 'gesture',
      ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36', platform: 'Linux armv81', vendor: 'Google Inc.', missing: [] }
  ];
  const byId = (id) => PROFILES.find((p) => p.id === id) || PROFILES[0];
  /* id, label, effectiveType, downlink (Mbit/s), rtt (ms), connection.type, packet loss (0..1) */
  const NETS = [['wifi', 'Wi‑Fi', '4g', 30, 20, 'wifi', 0], ['5g', '5G', '4g', 100, 15, 'cellular', 0], ['4g', '4G', '4g', 9, 70, 'cellular', 0], ['3g', '3G (slow)', '3g', 1.4, 270, 'cellular', 0.02], ['2g', '2G (very slow)', '2g', 0.07, 800, 'cellular', 0.05], ['flaky', 'Wi‑Fi (unstable, drops 30%)', '4g', 5, 300, 'wifi', 0.3], ['offline', 'Offline', '4g', 0, 0, 'none', 1]];
  const netInfo = (id) => { const n = NETS.find((x) => x[0] === id) || NETS[0]; return { id: n[0], eff: n[2], down: n[3], rtt: n[4], type: n[5], loss: n[6] }; };
  const ROOMS = [['living', 'Living room'], ['desk', 'Desk'], ['garden', 'Garden'], ['dark', 'Dark room']];

  /* ---------- what runs inside the game frame (serialised; must not use anything from this file) ---------- */
  function frameShim(P, S) {
    var nav = navigator, post = function (kind, extra) { try { var C = window.__VX_CH; if (window.parent !== window && C) window.parent.postMessage(Object.assign({ vx: 'emu', token: C.token, kind: kind }, extra || {}), C.origin); } catch (e) { /* ignore */ } };
    var def = function (o, k, v) { try { Object.defineProperty(o, k, { get: function () { return v; }, configurable: true }); } catch (e) { /* locked */ } };
    var sys = S || {}, listen = function (o) { var L = {}; o.addEventListener = function (t, f) { (L[t] = L[t] || []).push(f); }; o.removeEventListener = function (t, f) { L[t] = (L[t] || []).filter(function (x) { return x !== f; }); }; o.fire = function (t) { var ev = new Event(t); try { if (typeof o['on' + t] === 'function') o['on' + t](ev); } catch (e) { /* ignore */ } (L[t] || []).slice().forEach(function (f) { try { f.call(o, ev); } catch (e) { /* ignore */ } }); }; return o; };
    var bat = listen({ level: typeof sys.level === 'number' ? sys.level : 0.8, charging: !!sys.charging, chargingTime: Infinity, dischargingTime: 20000 });
    def(nav, 'userAgent', P.ua); def(nav, 'appVersion', P.ua.replace(/^Mozilla\//, '')); def(nav, 'platform', P.platform); def(nav, 'vendor', P.vendor || '');
    def(nav, 'maxTouchPoints', P.touch === false ? 0 : 5); def(window, 'devicePixelRatio', P.dpr);
    def(screen, 'width', P.w); def(screen, 'availWidth', P.w); def(screen, 'height', P.h); def(screen, 'availHeight', P.h - (P.safe ? P.safe.t : 0));
    def(window, 'orientation', P.land ? 90 : 0);
    if (P.touch !== false && !('ontouchstart' in window)) window.ontouchstart = null;
    (P.missing || []).forEach(function (k) { try { delete Navigator.prototype[k]; } catch (e) { /* ignore */ } try { delete nav[k]; } catch (e) { /* ignore */ } });
    if (!(P.missing || []).includes('vibrate')) nav.vibrate = function (p) { post('vibrate', { pattern: p }); return true; };
    if (P.os === 'ios' && P.kind === 'phone') { try { Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined, configurable: true }); } catch (e) { /* ignore */ } } /* iPhone Safari has no fullscreen for pages */
    if (!(P.missing || []).includes('getBattery')) nav.getBattery = function () { return Promise.resolve(bat); };
    /* media queries a phone answers differently */
    var mm = window.matchMedia ? window.matchMedia.bind(window) : null;
    if (mm) window.matchMedia = function (q) {
      var s = String(q), ans = null;
      if (/\(\s*(any-)?pointer\s*:\s*coarse\s*\)/.test(s)) ans = P.touch !== false; else if (/\(\s*(any-)?pointer\s*:\s*fine\s*\)/.test(s)) ans = P.touch === false; else if (/\(\s*(any-)?hover\s*:\s*none\s*\)/.test(s)) ans = P.touch !== false; else if (/\(\s*(any-)?hover\s*:\s*hover\s*\)/.test(s)) ans = P.touch === false;
      else if (/prefers-color-scheme\s*:\s*dark/.test(s)) ans = !!sys.dark; else if (/prefers-color-scheme\s*:\s*light/.test(s)) ans = !sys.dark; else if (/orientation\s*:\s*landscape/.test(s)) ans = innerWidth > innerHeight; else if (/orientation\s*:\s*portrait/.test(s)) ans = innerWidth <= innerHeight;
      var real = mm(q); if (ans === null) return real;
      return { matches: ans, media: s, onchange: null, addEventListener: function () {}, removeEventListener: function () {}, addListener: function () {}, removeListener: function () {}, dispatchEvent: function () { return false; } };
    };
    /* connection / online: the network chosen in the editor really changes what the game can do */
    var net = sys.netInfo || { id: 'wifi', eff: '4g', down: 30, rtt: 20, type: 'wifi', loss: 0 };
    var conn = listen({ effectiveType: net.eff, downlink: net.down, rtt: net.rtt, saveData: net.eff === '2g' || net.eff === 'slow-2g', type: net.type });
    var online = net.down > 0; def(nav, 'connection', conn); def(nav, 'onLine', online);
    var sockets = [], wait = function (ms, f) { return setTimeout(f, Math.max(0, ms)); }, lost = function () { return net.loss > 0 && Math.random() < net.loss; };
    var offErr = function (what) { return new TypeError(what || 'Failed to fetch'); };
    if (typeof window.fetch === 'function') { var rf = window.fetch.bind(window); window.fetch = function (inp, init) {
      var url = String(inp && inp.url || inp); if (/^(data|blob):/i.test(url)) return rf(inp, init);
      if (!online || lost()) return new Promise(function (_, rej) { wait(net.rtt || 30, function () { rej(offErr(online ? 'NetworkError when attempting to fetch resource.' : 'Failed to fetch')); }); });
      return new Promise(function (res, rej) { wait(net.rtt, function () { rf(inp, init).then(function (r) { var n = +(r.headers && r.headers.get && r.headers.get('content-length')) || 0; wait(net.down > 0 && net.down < 20 ? Math.min(8000, n * 8 / (net.down * 1000)) : 0, function () { res(r); }); }, rej); }); }); }; }
    if (window.XMLHttpRequest) { var xs = XMLHttpRequest.prototype.send; XMLHttpRequest.prototype.send = function (b) { var x = this, go = function () { xs.call(x, b); };
      if (!online || lost()) { wait(net.rtt || 30, function () { try { x.dispatchEvent(new ProgressEvent('error')); x.dispatchEvent(new ProgressEvent('loadend')); } catch (e) { /* ignore */ } }); return; }
      if (net.rtt > 60) wait(net.rtt, go); else go(); }; }
    if (typeof window.WebSocket === 'function') { var RW = window.WebSocket; var WS = function (u, pr) {
      if (!online) { var f = listen({ readyState: 3, url: String(u), protocol: '', extensions: '', bufferedAmount: 0, binaryType: 'blob', send: function () { throw new DOMException('WebSocket is already in CLOSING or CLOSED state.', 'InvalidStateError'); }, close: function () {} }); wait(net.rtt || 30, function () { f.fire('error'); f.fire('close'); }); return f; }
      var s = pr === undefined ? new RW(u) : new RW(u, pr); sockets.push(s); s.addEventListener('close', function () { sockets = sockets.filter(function (x) { return x !== s; }); }); return s; };
      WS.prototype = RW.prototype; ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k, i) { WS[k] = i; }); window.WebSocket = WS; }
    if (nav.sendBeacon) { var sb = nav.sendBeacon.bind(nav); nav.sendBeacon = function (u, d) { return online ? sb(u, d) : false; }; }
    var applyNet = function (n) { var was = online; net = n; online = n.down > 0; conn.effectiveType = n.eff; conn.downlink = n.down; conn.rtt = n.rtt; conn.type = n.type; conn.saveData = n.eff === '2g'; def(nav, 'onLine', online);
      if (!online) sockets.slice().forEach(function (s) { try { s.close(); } catch (e) { /* ignore */ } });
      conn.fire('change'); if (was !== online) window.dispatchEvent(new Event(online ? 'online' : 'offline')); };
    /* a page in the background gets no animation frames (like a real phone) */
    var hiddenNow = false, held = [], hid = 1e9, raf = window.requestAnimationFrame && window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame && window.cancelAnimationFrame.bind(window);
    if (raf) { window.requestAnimationFrame = function (cb) { if (!hiddenNow) return raf(cb); held.push([++hid, cb]); return hid; }; window.cancelAnimationFrame = function (id) { if (id >= 1e9) held = held.filter(function (h) { return h[0] !== id; }); else caf(id); }; }
    /* safe-area values for CSS (env() cannot be faked, these variables can) and for scripts */
    var st = document.createElement('style'); st.textContent = ':root{--safe-top:' + (P.safe ? P.safe.t : 0) + 'px;--safe-bottom:' + (P.safe ? P.safe.b : 0) + 'px;--sat:' + (P.safe ? P.safe.t : 0) + 'px;--sab:' + (P.safe ? P.safe.b : 0) + 'px}html,body{-webkit-tap-highlight-color:transparent;overscroll-behavior:none}' + (P.touch !== false ? 'html,body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' : ''); (document.head || document.documentElement).appendChild(st);
    window.__VX_EMU = { id: P.id, os: P.os, kind: P.kind, safeArea: P.safe || { t: 0, b: 0 }, ar: !!P.ar, vr: !!P.vr };
    /* iOS asks before giving motion and orientation to a page */
    if (P.os === 'ios' && P.touch !== false) {
      var granted = false, ask = function () {
        if (granted) return Promise.resolve('granted');
        return new Promise(function (res) {
          var d = document.createElement('div'); d.setAttribute('role', 'alertdialog'); d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.4);display:grid;place-items:center;font:15px -apple-system,system-ui,sans-serif';
          var c = document.createElement('div'); c.style.cssText = 'width:270px;border-radius:14px;background:rgba(245,245,247,.97);color:#000;text-align:center;overflow:hidden';
          var t = document.createElement('div'); t.style.cssText = 'padding:18px 16px;font-weight:600'; t.textContent = '“This game” would like to access motion and orientation';
          var row = document.createElement('div'); row.style.cssText = 'display:flex;border-top:1px solid #c8c8cc';
          [['Don’t Allow', 'denied'], ['Allow', 'granted']].forEach(function (b, i) { var x = document.createElement('button'); x.type = 'button'; x.textContent = b[0]; x.style.cssText = 'flex:1;padding:12px;border:0;background:transparent;color:#007aff;font:inherit;' + (i ? 'font-weight:600;border-left:1px solid #c8c8cc' : ''); x.onclick = function () { granted = b[1] === 'granted'; d.remove(); res(b[1]); }; row.appendChild(x); });
          c.appendChild(t); c.appendChild(row); d.appendChild(c); (document.body || document.documentElement).appendChild(d);
        });
      };
      try { if (window.DeviceMotionEvent) window.DeviceMotionEvent.requestPermission = ask; if (window.DeviceOrientationEvent) window.DeviceOrientationEvent.requestPermission = ask; } catch (e) { /* ignore */ }
    }
    /* the mouse is a finger: press, drag and release become touchstart / touchmove / touchend on the same element */
    if (P.touch !== false && typeof Touch === 'function' && typeof TouchEvent === 'function') {
      var down = false, tgt = null, tid = 7, mk = function (e, type) {
        try { var t = new Touch({ identifier: tid, target: tgt, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, pageX: e.pageX, pageY: e.pageY, radiusX: 11, radiusY: 11, force: 0.5 });
          tgt.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], targetTouches: type === 'touchend' ? [] : [t], changedTouches: [t] })); } catch (err) { /* not supported here */ } };
      window.addEventListener('mousedown', function (e) { if (e.button !== 0) return; down = true; tgt = e.target; mk(e, 'touchstart'); }, true);
      window.addEventListener('mousemove', function (e) { if (down && tgt) mk(e, 'touchmove'); }, true);
      window.addEventListener('mouseup', function (e) { if (down && tgt) mk(e, 'touchend'); down = false; }, true);
    }
    /* the editor changes battery, network, dark mode, background / foreground while the game runs */
    window.addEventListener('message', function (e) {
      var d = e.data, C = window.__VX_CH; if (!d || d.vx !== 'sim' || d.type !== 'emuSys' || e.source !== window.parent || !C || d.token !== C.token) return; var v = d.value || {};
      if (typeof v.level === 'number') { var lv = bat.level !== v.level, ch = bat.charging !== !!v.charging; bat.level = v.level; bat.charging = !!v.charging; bat.chargingTime = bat.charging ? Math.round((1 - bat.level) * 7200) : Infinity; bat.dischargingTime = bat.charging ? Infinity : Math.round(bat.level * 36000); if (lv) bat.fire('levelchange'); if (ch) bat.fire('chargingchange'); }
      if (v.netInfo && (v.netInfo.id !== net.id)) applyNet(v.netInfo);
      if (v.hidden !== undefined && !!v.hidden !== hiddenNow) { hiddenNow = !!v.hidden; def(document, 'hidden', hiddenNow); def(document, 'visibilityState', hiddenNow ? 'hidden' : 'visible'); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event(hiddenNow ? 'blur' : 'focus')); window.dispatchEvent(new Event(hiddenNow ? 'pagehide' : 'pageshow'));
        if (!hiddenNow && held.length) { var q = held; held = []; q.forEach(function (h) { raf(h[1]); }); } }
      if (v.dark !== undefined) sys.dark = !!v.dark;
    });
    if (sys.dark === undefined) sys.dark = true;
  }
  /** the script text for a profile (orientation applied) – injected into the game before anything else runs */
  function shim(p, land, sys) {
    const P = Object.assign({}, p, { land: !!land }); if (land) { P.w = p.h; P.h = p.w; P.safe = { t: Math.min(p.safe.t, 24), b: p.safe.b }; }
    return '(' + frameShim.toString() + ')(' + VX.jsLit(P) + ',' + VX.jsLit(sys || {}) + ');';
  }

  /* ---------- the virtual camera for AR: a room that moves with the phone ---------- */
  function drawRoom(c, w, hh, st) {
    const FOVX = 62 * Math.PI / 180, f = (w / 2) / Math.tan(FOVX / 2), yaw = (st.yaw || 0) * Math.PI / 180, pit = (st.pitch || 0) * Math.PI / 180, roll = (st.roll || 0) * Math.PI / 180, room = st.room || 'living', light = clamp(st.light == null ? 0.85 : st.light, 0.05, 1);
    const hy = hh / 2 + Math.tan(pit) * f, camH = room === 'desk' ? 0.55 : 1.5;
    const pal = { living: { sky: ['#e8dcc8', '#cdbb9e'], wall: ['#c9b79c', '#b8a58a', '#c2b095', '#a99779'], floor: ['#8b6b4a', '#7d5f40'] }, desk: { sky: ['#9fb3c8', '#7f95ad'], wall: ['#8fa5bd', '#7f95ad', '#8aa0b8', '#768ba3'], floor: ['#b08a5a', '#a07c4e'] }, garden: { sky: ['#8ec5ff', '#d9efff'], wall: null, floor: ['#4f9a4a', '#468c42'] }, dark: { sky: ['#14161c', '#0e1015'], wall: ['#1c1f27', '#171a21', '#1a1d25', '#14171e'], floor: ['#22262f', '#1d2129'] } }[room];
    c.save(); c.translate(w / 2, hh / 2); c.rotate(-roll); c.translate(-w / 2, -hh / 2);
    const big = Math.max(w, hh) * 1.6; c.translate(-(big - w) / 2, -(big - hh) / 2); const W = big, H = big; /* draw a bigger picture so a tilted phone shows no empty corners */
    const hyy = hy + (big - hh) / 2;
    const g1 = c.createLinearGradient(0, 0, 0, Math.max(1, hyy)); g1.addColorStop(0, pal.sky[0]); g1.addColorStop(1, pal.sky[1]); c.fillStyle = g1; c.fillRect(0, 0, W, Math.max(0, hyy));
    /* walls (a 6 m box) or open sky */
    const half = 3, wallTop = 2.6, step = 4; const az = (x) => yaw + Math.atan((x - W / 2) / f);
    if (pal.wall) for (let x = 0; x < W; x += step) { const a = az(x), ca = Math.cos(a), sa = Math.sin(a); const dz = ca < -1e-3 ? half / -ca : ca > 1e-3 ? half / ca : 1e9, dx = sa > 1e-3 ? half / sa : sa < -1e-3 ? half / -sa : 1e9; const d = Math.min(dz, dx), wall = dz < dx ? (ca < 0 ? 0 : 2) : (sa > 0 ? 1 : 3); const depth = d * Math.cos(a - yaw); const top = hyy - (wallTop - camH) / depth * f, bot = hyy + camH / depth * f; c.fillStyle = pal.wall[wall]; c.fillRect(x, Math.max(0, top), step + 1, Math.max(0, bot - top)); c.fillStyle = 'rgba(255,255,255,.06)'; if (Math.floor((x + a * 600) / 90) % 2) c.fillRect(x, Math.max(0, top), step + 1, Math.max(0, bot - top)); c.fillStyle = 'rgba(0,0,0,' + Math.min(0.45, depth * 0.05).toFixed(3) + ')'; c.fillRect(x, Math.max(0, top), step + 1, Math.max(0, bot - top)); if (top > 0) { c.fillStyle = '#d8d4cc'; c.fillRect(x, 0, step + 1, Math.max(0, top)); } }
    /* floor with a tile grid that stays put in the room */
    const fl = pal.floor; for (let y = Math.max(hyy + 1, 0); y < H; y += 3) { const dy = y - hyy, z = camH * f / dy; if (z > 40) continue; for (let x = 0; x < W; x += 9) { const wx = (x - W / 2) / f * z, ry = z; const u = wx * Math.cos(yaw) - ry * Math.sin(yaw) , v = wx * Math.sin(yaw) + ry * Math.cos(yaw); c.fillStyle = (Math.floor(u / 0.5) + Math.floor(v / 0.5)) & 1 ? fl[0] : fl[1]; c.fillRect(x, y, 10, 4); } }
    /* things in the room: [azimuth°, distance m, width m, height m, colour, kind] */
    const things = room === 'garden' ? [[20, 6, 1.4, 3.4, '#2f6b2c', 'tree'], [-60, 8, 1.8, 4, '#2a5f28', 'tree'], [110, 7, 1.2, 3, '#34752f', 'tree'], [200, 9, 2, 4.5, '#2a5f28', 'tree'], [-130, 5, 4, 1, '#6b4a2b', 'fence']] : room === 'desk' ? [[0, 1.1, 0.5, 0.35, '#2a2d36', 'mon'], [35, 1.2, 0.18, 0.28, '#d9534f', 'mug'], [-30, 1.3, 0.35, 0.05, '#555b66', 'kb'], [90, 2.6, 1.2, 1.5, '#5d4630', 'shelf']] : [[10, 2.4, 2, 0.8, '#59606e', 'sofa'], [-80, 2.6, 0.5, 1.1, '#3f8a4a', 'plant'], [95, 2.8, 1.4, 1.2, '#cfe3f5', 'window'], [180, 2.5, 1.1, 0.5, '#7a5a3a', 'table']];
    for (const [ad, d, tw, th, col, kind] of things) { const a = ad * Math.PI / 180; let da = a - yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > 1.4) continue; const depth = d * Math.cos(da); if (depth < 0.2) continue; const sx = W / 2 + Math.tan(da) * f, sw = tw / depth * f, sh = th / depth * f, by = hyy + (kind === 'window' ? -(1.2 - camH) / depth * f * 0 + (camH - 1.9) / depth * f * -1 : camH / depth * f); const top = kind === 'window' ? hyy - (1.9 - camH) / depth * f : by - sh;
      c.fillStyle = col; if (kind === 'tree') { c.fillStyle = '#5a3d22'; c.fillRect(sx - sw * 0.07, by - sh * 0.45, sw * 0.14, sh * 0.45); c.fillStyle = col; c.beginPath(); c.ellipse(sx, by - sh * 0.62, sw / 2, sh * 0.38, 0, 0, Math.PI * 2); c.fill(); } else if (kind === 'plant') { c.fillStyle = '#5a3d22'; c.fillRect(sx - sw * 0.25, by - sh * 0.3, sw * 0.5, sh * 0.3); c.fillStyle = col; c.beginPath(); c.ellipse(sx, by - sh * 0.62, sw / 2, sh * 0.38, 0, 0, Math.PI * 2); c.fill(); } else { c.fillRect(sx - sw / 2, top, sw, kind === 'window' ? (1.2 / depth * f) : sh); if (kind === 'mon') { c.fillStyle = '#7fb4ff'; c.fillRect(sx - sw * 0.44, top + sh * 0.08, sw * 0.88, sh * 0.7); } if (kind === 'window') { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(sx - sw / 2 + 3, top + 3, sw / 2 - 5, 1.2 / depth * f - 6); } }
      c.fillStyle = 'rgba(0,0,0,' + Math.min(0.35, depth * 0.05).toFixed(3) + ')'; if (kind !== 'tree' && kind !== 'plant') c.fillRect(sx - sw / 2, top, sw, sh); }
    c.restore();
    c.fillStyle = 'rgba(0,0,0,' + (1 - light).toFixed(3) + ')'; c.fillRect(0, 0, w, hh);
    /* a little sensor noise so it reads as a camera picture */
    c.fillStyle = 'rgba(255,255,255,.025)'; for (let i = 0; i < 90; i++) c.fillRect(Math.random() * w, Math.random() * hh, 2, 2);
  }

  /* ---------- the panel and device frame around the Play preview ---------- */
  class Controller {
    constructor(panel) {
      this.p = panel; this.id = 'off'; this.land = false; this.sys = { level: 0.8, charging: false, net: 'wifi', dark: true, hidden: false };
      this.head = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 }; this.ctrl = { left: { trigger: 0, grip: 0, a: 0, b: 0, stickX: 0, stickY: 0, x: -0.25, y: -0.25, z: 0.5, ay: 0, ap: 0 }, right: { trigger: 0, grip: 0, a: 0, b: 0, stickX: 0, stickY: 0, x: 0.25, y: -0.25, z: 0.5, ay: 0, ap: 0 } };
      this.ar = { room: 'living', light: 0.85 }; this.ov = h('div', { class: 'emu-ov', 'aria-hidden': 'true' }); this.ov.hidden = true; this.el = h('div', { class: 'play-emu', hidden: true });
      this._clock = null; this.camLoopOn = false;
    }
    get prof() { return byId(this.id); }
    active() { return this.id !== 'off'; }
    /** the toolbar widgets (device select + rotate) */
    toolbar() {
      const groups = {}; for (const p of PROFILES) (groups[p.group || ''] = groups[p.group || ''] || []).push(p);
      const sel = h('select', { 'aria-label': 'Emulator', title: 'Emulate a phone, tablet, VR headset or AR phone', onchange: (e) => this.set(e.target.value) }, Object.entries(groups).map(([g, l]) => g ? h('optgroup', { label: g }, l.map((p) => h('option', { value: p.id }, p.name))) : l.map((p) => h('option', { value: p.id }, p.name))));
      this.sel = sel; this.rot = h('button', { type: 'button', class: 'btn sm', title: 'Rotate the device', hidden: true, onclick: () => { this.land = !this.land; this.p.start(); this.p.layout(); } }, '⟳ Rotate');
      return [h('label', { class: 'mini' }, 'Emulator'), sel, this.rot];
    }
    set(id) { this.id = id; const p = this.prof; this.land = !!p.vr; this.rot.hidden = !(p.kind === 'phone' || p.kind === 'tablet'); this._sl = {}; this.buildPanel(); this.el.hidden = !this.active(); this.ov.hidden = !this.active(); this.p.deviceSel && (this.p.deviceSel.disabled = this.active()); this.syncSense(); if (this.p.chan) this.p.start(); this.p.layout(); }
    /** geometry of the emulated screen */
    size() { const p = this.prof; return p.vr ? [p.w, p.h] : this.land ? [p.h, p.w] : [p.w, p.h]; }
    shimSource() { const p = this.prof; if (!this.active()) return null; return shim(p.vr ? Object.assign({}, p, { touch: false }) : p, p.vr ? false : this.land, { dark: this.sys.dark, level: this.sys.level, charging: this.sys.charging, netInfo: netInfo(this.sys.net) }); }
    /** called by PlayPanel.layout(); returns true when it placed the frame */
    layout(stage) {
      if (!this.active()) { this.p.frame.style.borderRadius = ''; this.p.frame.style.boxShadow = ''; return false; }
      const p = this.prof, [w, hh] = this.size(); if (stage.width < 40 || stage.height < 40) return true;
      const k = Math.max(0.05, Math.min(1, (stage.width - 56) / w, (stage.height - 56) / hh)), css = `position:absolute;left:50%;top:50%;width:${w}px;height:${hh}px;transform:translate(-50%,-50%) scale(${k});transform-origin:center center;`;
      this.p.frame.classList.add('dev'); this.p.frame.style.cssText = css + `border-radius:${p.radius}px;box-shadow:0 0 0 ${p.vr ? 14 : 10}px #0b0b0f,0 0 0 ${p.vr ? 17 : 12}px #3a3f4c,0 24px 60px rgba(0,0,0,.55);`;
      this.ov.style.cssText = css + `border-radius:${p.radius}px;`; this.drawOverlay(); return true;
    }
    drawOverlay() {
      const p = this.prof, ov = this.ov, [w, hh] = this.size(), land = this.land && !p.vr; ov.textContent = ''; ov.className = 'emu-ov os-' + p.os + ' k-' + p.kind + (land ? ' land' : ''); this.bgEl = h('div', { class: 'emu-bg', role: 'button', tabindex: 0, title: 'Bring the game back', onclick: () => this.setHidden(false), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') this.setHidden(false); } }, h('b', {}, 'The game is in the background'), h('span', {}, 'Timers and animation are paused. Click to bring it back.')); this.bgEl.hidden = !this.sys.hidden;
      const clock = h('span', { class: 'emu-clock' }, ''), tick = () => { const d = new Date(); clock.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }; tick(); clearInterval(this._clock); this._clock = setInterval(tick, 20000);
      if (p.vr) {
        const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${w} ${hh}`); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'emu-lens');
        const path = document.createElementNS(NS, 'path'), r = hh * 0.47, cy = hh / 2, c1 = w * 0.25, c2 = w * 0.75, circ = (cx) => `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`; path.setAttribute('d', `M0 0H${w}V${hh}H0Z ${circ(c1)} ${circ(c2)}`); path.setAttribute('fill-rule', 'evenodd'); path.setAttribute('fill', '#000'); svg.appendChild(path); ov.appendChild(svg); ov.appendChild(h('div', { class: 'emu-vrhint' }, 'Headset view · both eyes · use the panel below for head and controllers')); ov.appendChild(this.bgEl);
        return;
      }
      const bar = h('div', { class: 'emu-status', style: `height:${Math.max(p.safe.t, 20) * (land ? 0.6 : 1)}px` }, clock, h('span', { class: 'sp' }), this.netIcon = h('span', { class: 'emu-net' }, this.netLabel()), this.batIcon = h('span', { class: 'emu-bat' }, h('i', {}), h('b', {}, '')));
      ov.appendChild(bar); this.paintBattery(); ov.appendChild(this.bgEl);
      if (p.bar === 'island') ov.appendChild(h('div', { class: 'emu-island' })); if (p.bar === 'hole') ov.appendChild(h('div', { class: 'emu-hole' }));
      if (p.home === 'pill') ov.appendChild(h('div', { class: 'emu-home' })); if (p.home === 'gesture') ov.appendChild(h('div', { class: 'emu-home and' })); if (p.home === 'button') ov.appendChild(h('div', { class: 'emu-btn' }));
    }
    netLabel() { return (NETS.find((n) => n[0] === this.sys.net) || NETS[0])[1].replace(/ \(.*\)$/, ''); }
    paintBattery() { if (!this.batIcon) return; const l = Math.round(this.sys.level * 100); this.batIcon.querySelector('i').style.setProperty('--lv', l + '%'); this.batIcon.querySelector('b').textContent = (this.sys.charging ? '⚡' : '') + l + '%'; this.batIcon.classList.toggle('low', l <= 20); if (this.netIcon) this.netIcon.textContent = this.netLabel(); }
    pushSys(extra) { this.p.send('emuSys', Object.assign({ level: this.sys.level, charging: this.sys.charging, netInfo: netInfo(this.sys.net), dark: this.sys.dark }, extra || {})); this.paintBattery(); }
    /** Home button: the page is hidden (visibilitychange, pagehide, no animation frames) and the game pauses; the overlay shows it */
    setHidden(v) { this.sys.hidden = !!v; this.pushSys({ hidden: this.sys.hidden }); this.p.send('pause', this.sys.hidden); this.syncBg(); }
    syncBg() { const on = !!this.sys.hidden; if (this.bgEl) this.bgEl.hidden = !on; if (this.bgBtn) this.bgBtn.textContent = on ? '▶ Back to the game' : '⏏ Send to background'; if (on) this.p.paused = true; else if (this._bgPaused) this.p.paused = false; this._bgPaused = on; if (this.p.pb) this.p.pb.textContent = this.p.paused ? '▶ Resume' : '⏸ Pause'; }
    pushXR() { const p = this.prof; if (p.vr) this.p.send('emu', { head: Object.assign({}, this.head), ctrl: { left: Object.assign({}, this.ctrl.left), right: Object.assign({}, this.ctrl.right) } }); else if (p.ar) this.p.send('emu', { head: Object.assign({}, this.head) }); }
    onLoaded() { if (!this.active()) return; this.sys.hidden = false; this._bgPaused = false; this.syncBg(); this.vrState = { active: false }; this.paintVr(); for (const ms of [0, 400, 1200]) setTimeout(() => { this.pushSys(); this.pushXR(); }, ms); if (this.prof.vr) for (const ms of [1500, 3500]) setTimeout(() => { if (this.active() && this.prof.vr && !(this.vrState && (this.vrState.active || this.vrState.error))) this.p.send('vrEnter', 'auto'); }, ms); }
    onFrameMsg(d) { if (d.kind === 'vibrate') this.buzz(d.pattern); else if (d.kind === 'vr') { this.vrState = { active: !!d.active, mode: String(d.mode || ''), error: String(d.error || '') }; this.paintVr(); } }
    paintVr() { if (!this.vrEl) return; const v = this.vrState || {}, is3d = true; this.vrEl.textContent = v.active ? 'In VR · ' + (v.mode === 'webxr' ? 'real headset session' : 'two-eye emulation') : v.error ? 'Not in VR · ' + v.error : 'Not in VR yet'; this.vrEl.classList.toggle('on', !!v.active); if (this.vrBtn) this.vrBtn.textContent = v.active ? '✕ Exit VR' : '🥽 Enter VR'; }
    buzz(pattern) { const w = this.p.tiltWrap; const total = [].concat(pattern || 100).reduce((a, b) => a + (+b || 0), 0); if (!w || !w.animate || (VX.a11y && VX.a11y.reduceMotion && VX.a11y.reduceMotion())) return; w.animate([{ translate: '0 0' }, { translate: '-3px 1px' }, { translate: '3px -1px' }, { translate: '-2px -1px' }, { translate: '0 0' }], { duration: 80, iterations: Math.max(1, Math.min(30, Math.round(total / 80))) }); this.ov.classList.add('buzz'); setTimeout(() => this.ov.classList.remove('buzz'), Math.min(2400, total || 100)); }
    /** the virtual camera for AR phones */
    syncSense() { const s = this.p.sense; if (s) s.virtualCam = this.prof.ar ? () => ({ yaw: this.head.yaw, pitch: this.head.pitch, roll: this.head.roll, room: this.ar.room, light: this.ar.light }) : null; }
    /* ---- the panel under the toolbar ---- */
    buildPanel() {
      const el = this.el, p = this.prof; el.textContent = ''; if (!this.active()) return;
      const sl = (label, get, min, max, step, set, fmt) => { const out = h('output', {}, ''), i = h('input', { type: 'range', min, max, step, value: get(), 'aria-label': label, oninput: (e) => { set(+e.target.value); out.textContent = fmt ? fmt(+e.target.value) : e.target.value; }, ondblclick: (e) => { e.target.value = 0; set(0); out.textContent = fmt ? fmt(0) : '0'; } }); out.textContent = fmt ? fmt(get()) : get(); (this._sl = this._sl || {})[label] = (v) => { i.value = v; out.textContent = fmt ? fmt(v) : v; }; return h('label', { class: 'emu-sl' }, h('span', {}, label), i, out); };
      const row = (...c) => h('div', { class: 'emu-row' }, ...c);
      const sys = row(h('b', {}, p.name), sl('Battery', () => Math.round(this.sys.level * 100), 1, 100, 1, (v) => { this.sys.level = v / 100; this.pushSys(); }, (v) => v + '%'), h('label', { class: 'emu-ck' }, h('input', { type: 'checkbox', checked: this.sys.charging, onchange: (e) => { this.sys.charging = e.target.checked; this.pushSys(); } }), 'Charging'),
        h('label', { class: 'emu-sl' }, h('span', {}, 'Network'), h('select', { 'aria-label': 'Network', onchange: (e) => { this.sys.net = e.target.value; this.pushSys(); this.paintBattery(); } }, NETS.map(([v, l]) => h('option', { value: v, selected: this.sys.net === v }, l)))),
        h('label', { class: 'emu-ck' }, h('input', { type: 'checkbox', checked: this.sys.dark, onchange: (e) => { this.sys.dark = e.target.checked; this.pushSys(); } }), 'Dark mode'),
        this.bgBtn = h('button', { type: 'button', class: 'btn sm', title: 'Like pressing Home: the game goes to the background (visibilitychange, pagehide, no animation frames) and pauses', onclick: () => this.setHidden(!this.sys.hidden) }, this.sys.hidden ? '▶ Back to the game' : '⏏ Send to background'));
      el.append(sys);
      if (p.vr) el.append(this.vrPanel(sl, row)); else if (p.ar) el.append(this.arPanel(sl, row));
      const note = p.vr ? 'Emulates what a game can observe from a headset: two-eye view, head pose and controllers. It is not a real WebXR session or a real GPU.' : p.ar ? 'The virtual camera replaces the real one. Surface finding uses the floor of the virtual room.' : p.os === 'ios' ? 'No vibration, Bluetooth, USB or fullscreen on iPhone – like Safari. Motion access asks first.' : 'Android Chrome features (vibration, Bluetooth…) are available; the mouse acts as a finger.';
      el.append(h('div', { class: 'emu-note mini' }, note));
    }
    /** a square pad: drag to look (head) or push a stick */
    pad(label, get, set, range) { const dot = h('i', {}), box = h('div', { class: 'emu-pad', role: 'slider', tabindex: 0, 'aria-label': label, title: label + ' – drag, double-click to centre' }, dot); const paint = () => { const [x, y] = get(); dot.style.left = (50 + clamp(x / range[0], -1, 1) * 46) + '%'; dot.style.top = (50 + clamp(y / range[1], -1, 1) * 46) + '%'; };
      const move = (e) => { const r = box.getBoundingClientRect(); set(clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1) * range[0], clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1) * range[1]); paint(); };
      box.addEventListener('pointerdown', (e) => { box.setPointerCapture(e.pointerId); move(e); box.onpointermove = move; }); box.addEventListener('pointerup', () => { box.onpointermove = null; if (box.dataset.spring) { set(0, 0); paint(); } }); box.addEventListener('dblclick', () => { set(0, 0); paint(); }); paint(); return Object.assign(box, { paint }); }
    headControls(sl) {
      const H = this.head, push = () => { this.pushXR(); }, look = this.pad('Look around', () => [-H.yaw, -H.pitch], (x, y) => { H.yaw = Math.round(-x); H.pitch = Math.round(-y); push(); this.syncSliders(); }, [180, 85]);
      return [look, sl('Turn', () => H.yaw, -180, 180, 1, (v) => { H.yaw = v; push(); look.paint(); }, (v) => Math.round(v) + '°'), sl('Nod', () => H.pitch, -85, 85, 1, (v) => { H.pitch = v; push(); look.paint(); }, (v) => Math.round(v) + '°'), sl('Tilt', () => H.roll, -45, 45, 1, (v) => { H.roll = v; push(); }, (v) => Math.round(v) + '°')];
    }
    syncSliders() { const S = this._sl || {}; if (S.Turn) S.Turn(this.head.yaw); if (S.Nod) S.Nod(this.head.pitch); }
    vrPanel(sl, row) {
      const H = this.head, push = () => this.pushXR(), box = h('div', { class: 'emu-vr' });
      this.vrEl = h('span', { class: 'emu-vrst' }, ''); this.vrBtn = h('button', { type: 'button', class: 'btn sm', title: 'Start or stop a VR session in the game (3D games only). It starts by itself when the game loads.', onclick: () => this.p.send((this.vrState && this.vrState.active) ? 'vrExit' : 'vrEnter', 'auto') }, '🥽 Enter VR'); box.append(row(h('b', {}, 'Session'), this.vrBtn, this.vrEl)); this.paintVr();
      box.append(row(h('b', {}, 'Head'), ...this.headControls(sl), sl('Left–right', () => H.x, -2, 2, 0.05, (v) => { H.x = v; push(); }, (v) => v.toFixed(2) + ' m'), sl('Up–down', () => H.y, -1, 1, 0.05, (v) => { H.y = v; push(); }, (v) => v.toFixed(2) + ' m'), sl('Forward', () => H.z, -3, 3, 0.05, (v) => { H.z = v; push(); }, (v) => v.toFixed(2) + ' m'), h('button', { type: 'button', class: 'btn sm', onclick: () => { Object.assign(H, { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 }); this.buildPanel(); push(); } }, 'Recenter')));
      for (const side of ['left', 'right']) { const C = this.ctrl[side]; const stick = this.pad(side + ' stick', () => [C.stickX, C.stickY], (x, y) => { C.stickX = +x.toFixed(2); C.stickY = +y.toFixed(2); push(); }, [1, 1]); stick.dataset.spring = '1';
        const btn = (k, l) => h('button', { type: 'button', class: 'btn sm', 'aria-pressed': 'false', title: l + ' (hold)', onpointerdown: (e) => { C[k] = 1; e.currentTarget.classList.add('on'); push(); }, onpointerup: (e) => { C[k] = 0; e.currentTarget.classList.remove('on'); push(); }, onpointerleave: (e) => { if (C[k]) { C[k] = 0; e.currentTarget.classList.remove('on'); push(); } } }, l);
        const mv = this.pad(side + ' hand position (drag: left–right and forward–back; the hand moves, the camera does not)', () => [C.x, -(C.z - 0.5)], (x, y) => { C.x = +x.toFixed(2); C.z = +(0.5 - y).toFixed(2); push(); }, [0.8, 0.5]);
        box.append(row(h('b', {}, side === 'left' ? 'Left hand' : 'Right hand'), mv, stick, btn('trigger', 'Trigger'), btn('grip', 'Grip'), btn('a', side === 'left' ? 'X' : 'A'), btn('b', side === 'left' ? 'Y' : 'B'), sl('Height', () => C.y, -0.9, 0.5, 0.05, (v) => { C.y = v; push(); }, (v) => v.toFixed(2) + ' m'), sl('Aim turn', () => C.ay, -90, 90, 1, (v) => { C.ay = v; push(); }, (v) => Math.round(v) + '°'), sl('Aim up–down', () => C.ap, -80, 80, 1, (v) => { C.ap = v; push(); }, (v) => Math.round(v) + '°'))); }
      return box;
    }
    arPanel(sl, row) {
      const A = this.ar, push = () => this.pushXR();
      return row(h('b', {}, 'Camera'), ...this.headControls(sl), h('label', { class: 'emu-sl' }, h('span', {}, 'Room'), h('select', { 'aria-label': 'Virtual room', onchange: (e) => { A.room = e.target.value; } }, ROOMS.map(([v, l]) => h('option', { value: v, selected: A.room === v }, l)))), sl('Light', () => Math.round(A.light * 100), 5, 100, 1, (v) => { A.light = v / 100; }, (v) => v + '%'));
    }
    dispose() { clearInterval(this._clock); }
  }
  VX.emulator = { PROFILES, byId, shim, drawRoom, Controller, NETS, ROOMS };
})();
