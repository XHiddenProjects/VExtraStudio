/* Vextra Studio – tiny QR code generator (byte mode, error correction L/M/Q/H, versions 1-10 = up to 271 characters at level L). No dependencies.
 * VX.qr.matrix(text, ec?) -> array of rows of 0/1;
 * VX.qr.svg(text, opts) -> SVG string;  VX.qr.dataUrl(text, opts) -> data: URI;  VX.qr.png(text, opts) -> Promise<data: URL PNG> (browser).
 * opts: scale, margin, ec ('L'|'M'|'Q'|'H', default 'M'; a logo raises it to 'H'), dark (colour, or [from, to] for a gradient), gradient { from, to, angle },
 *       light (background colour, '' / 'transparent' = none), radius (rounded background, 0-0.5 of the size), shape ('square'|'rounded'|'dots'|'diamond'|'bars'|'bars-h'),
 *       eye ('square'|'rounded'|'circle'|'leaf'), eyeColor, eyePupil (colours of the three corner squares), logo (data:image / https URL), logoSize (0.1-0.3), logoPad, logoBg,
 *       label. */
(function () {
  const EC = { // error-correction level M: [ec codewords per block, [[blocks, data codewords per block], …]]
    1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]], 5: [24, [[2, 43]]], 6: [16, [[4, 27]]], 7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]],
  };
  const EC_ALL = { // [ec codewords per block, [[blocks, data codewords per block], …]] per version, per level (ISO/IEC 18004)
    M: EC,
    L: { 1: [7, [[1, 19]]], 2: [10, [[1, 34]]], 3: [15, [[1, 55]]], 4: [20, [[1, 80]]], 5: [26, [[1, 108]]], 6: [18, [[2, 68]]], 7: [20, [[2, 78]]], 8: [24, [[2, 97]]], 9: [30, [[2, 116]]], 10: [18, [[2, 68], [2, 69]]] },
    Q: { 1: [13, [[1, 13]]], 2: [22, [[1, 22]]], 3: [18, [[2, 17]]], 4: [26, [[2, 24]]], 5: [18, [[2, 15], [2, 16]]], 6: [24, [[4, 19]]], 7: [18, [[2, 14], [4, 15]]], 8: [22, [[4, 18], [2, 19]]], 9: [20, [[4, 16], [4, 17]]], 10: [24, [[6, 19], [2, 20]]] },
    H: { 1: [17, [[1, 9]]], 2: [28, [[1, 16]]], 3: [22, [[2, 13]]], 4: [16, [[4, 9]]], 5: [22, [[2, 11], [2, 12]]], 6: [28, [[4, 15]]], 7: [26, [[4, 13], [1, 14]]], 8: [26, [[4, 14], [2, 15]]], 9: [24, [[4, 12], [4, 13]]], 10: [28, [[6, 15], [2, 16]]] }
  };
  const LVL_BITS = { L: 1, M: 0, Q: 3, H: 2 }, lvlOf = (l) => (EC_ALL[String(l || 'M').toUpperCase()] ? String(l || 'M').toUpperCase() : 'M');
  const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const gmul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  function rsGen(n) { let p = [1]; for (let i = 0; i < n; i++) { const q = new Array(p.length + 1).fill(0); for (let j = 0; j < p.length; j++) { q[j] ^= p[j]; q[j + 1] ^= gmul(p[j], EXP[i]); } p = q; } return p; }
  function rsRem(data, n) { const g = rsGen(n), r = new Array(n).fill(0); for (const d of data) { const f = d ^ r[0]; r.shift(); r.push(0); if (f) for (let i = 0; i < n; i++) r[i] ^= gmul(g[i + 1], f); } return r; }
  const dataCap = (v, l) => EC_ALL[l || 'M'][v][1].reduce((a, [n, k]) => a + n * k, 0);
  function bch(v, poly, bits) { let x = v << bits; const hi = (n) => 31 - Math.clz32(n); for (let i = hi(x); i >= hi(poly); i--) if ((x >> i) & 1) x ^= poly << (i - hi(poly)); return x; }

  function encode(text, lvl) {
    const bytes = [...new TextEncoder().encode(String(text))];
    let v = 1; while (v <= 10 && dataCap(v, lvl) < bytes.length + (v < 10 ? 2 : 3)) v++;
    if (v > 10) throw new Error('Text too long for the QR code');
    const bits = []; const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
    const cap = dataCap(v, lvl) * 8; put(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0);
    const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xec; cw.length < dataCap(v, lvl); pad ^= 0xec ^ 0x11) cw.push(pad);
    const [ecn, groups] = EC_ALL[lvl][v]; const blocks = []; let pos = 0;
    for (const [n, k] of groups) for (let i = 0; i < n; i++) { const d = cw.slice(pos, pos + k); pos += k; blocks.push({ d, e: rsRem(d, ecn) }); }
    const out = []; const maxd = Math.max(...blocks.map((b) => b.d.length));
    for (let i = 0; i < maxd; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
    for (let i = 0; i < ecn; i++) for (const b of blocks) out.push(b.e[i]);
    return { v, words: out };
  }

  function build(v, words, mask, lvl) {
    const n = 17 + 4 * v; const m = Array.from({ length: n }, () => new Int8Array(n).fill(-1)); const fn = Array.from({ length: n }, () => new Uint8Array(n));
    const set = (r, c, val) => { if (r >= 0 && c >= 0 && r < n && c < n) { m[r][c] = val ? 1 : 0; fn[r][c] = 1; } };
    const finder = (r, c) => { for (let i = -1; i <= 7; i++) for (let j = -1; j <= 7; j++) { const on = i >= 0 && i <= 6 && j >= 0 && j <= 6 && (i === 0 || i === 6 || j === 0 || j === 6 || (i >= 2 && i <= 4 && j >= 2 && j <= 4)); set(r + i, c + j, on); } };
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const al = ALIGN[v]; for (const r of al) for (const c of al) { if ((r === 6 && c === 6) || (r === 6 && c === al[al.length - 1]) || (c === 6 && r === al[al.length - 1])) continue; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1); }
    set(n - 8, 8, 1);
    for (let i = 0; i < 9; i++) { if (!fn[8][i]) set(8, i, 0); if (!fn[i][8]) set(i, 8, 0); } for (let i = 0; i < 8; i++) { set(8, n - 1 - i, 0); set(n - 1 - i, 8, 0); }
    set(n - 8, 8, 1);
    if (v >= 7) { const info = (v << 12) | bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const b = (info >> i) & 1; set(Math.floor(i / 3), n - 11 + (i % 3), b); set(n - 11 + (i % 3), Math.floor(i / 3), b); } }
    // data
    const bitsArr = []; for (const w of words) for (let i = 7; i >= 0; i--) bitsArr.push((w >> i) & 1);
    const mk = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0][mask];
    let bi = 0, up = true;
    for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let k = 0; k < n; k++) { const r = up ? n - 1 - k : k; for (let j = 0; j < 2; j++) { const cc = c - j; if (fn[r][cc]) continue; let bit = bi < bitsArr.length ? bitsArr[bi++] : 0; if (mk(r, cc)) bit ^= 1; m[r][cc] = bit; } } up = !up; }
    // format information (level bits: M 00, L 01, H 10, Q 11)
    const lb = LVL_BITS[lvl], fmt = (((lb << 3) | mask) << 10 | bch((lb << 3) | mask, 0x537, 10)) ^ 0x5412;
    const fb = (i) => (fmt >> i) & 1;
    for (let i = 0; i <= 5; i++) m[i][8] = fb(i); m[7][8] = fb(6); m[8][8] = fb(7); m[8][7] = fb(8); for (let i = 9; i < 15; i++) m[8][14 - i] = fb(i);
    for (let i = 0; i < 8; i++) m[8][n - 1 - i] = fb(i); for (let i = 8; i < 15; i++) m[n - 15 + i][8] = fb(i);
    m[n - 8][8] = 1;
    return m.map((row) => Array.from(row, (x) => (x === 1 ? 1 : 0)));
  }
  function penalty(m) {
    const n = m.length; let p = 0;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { let run = 1; for (let j = 1; j < n; j++) { const a = pass ? m[j][i] : m[i][j], b = pass ? m[j - 1][i] : m[i][j - 1]; if (a === b) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) if (m[i][j] === m[i][j + 1] && m[i][j] === m[i + 1][j] && m[i][j] === m[i + 1][j + 1]) p += 3;
    const pat = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], rev = [...pat].reverse();
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) for (let j = 0; j + 11 <= n; j++) { const s = []; for (let k = 0; k < 11; k++) s.push(pass ? m[j + k][i] : m[i][j + k]); if (s.every((x, k) => x === pat[k]) || s.every((x, k) => x === rev[k])) p += 40; }
    let dark = 0; for (const r of m) for (const x of r) dark += x; p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
    return p;
  }
  function matrix(text, ec) { const lvl = lvlOf(ec), { v, words } = encode(text, lvl); let best = null, bp = Infinity; for (let k = 0; k < 8; k++) { const m = build(v, words, k, lvl); const p = penalty(m); if (p < bp) { bp = p; best = m; } } return best; }
  /* ---------- rendering (all options are validated: colours and image URLs never reach the SVG unchecked) ---------- */
  const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/deg]+\)|[a-z]{3,20})$/i;
  const col = (c, d) => { c = String(c == null ? '' : c).trim(); return COLOR.test(c) ? c : d; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeImg = (u) => { u = String(u == null ? '' : u).trim(); return /^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(u) || /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
  const clamp = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  const R = (v) => +v.toFixed(2);
  let gid = 0;
  /** one shape of size w at (x, y) as an SVG path; kind: square | rounded | circle | leaf | diamond */
  function shapePath(x, y, w, kind, h) {
    h = h == null ? w : h;
    if (kind === 'circle' || kind === 'dots') { const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry; return `M${R(cx - rx)} ${R(cy)}a${R(rx)} ${R(ry)} 0 1 0 ${R(2 * rx)} 0a${R(rx)} ${R(ry)} 0 1 0 ${R(-2 * rx)} 0z`; }
    if (kind === 'diamond') return `M${R(x + w / 2)} ${R(y)}l${R(w / 2)} ${R(h / 2)}l${R(-w / 2)} ${R(h / 2)}l${R(-w / 2)} ${R(-h / 2)}z`;
    if (kind === 'leaf') { const r = Math.min(w, h) * 0.42; return `M${R(x)} ${R(y)}h${R(w - r)}a${R(r)} ${R(r)} 0 0 1 ${R(r)} ${R(r)}v${R(h - r)}h${R(-(w - r))}a${R(r)} ${R(r)} 0 0 1 ${R(-r)} ${R(-r)}z`; }
    if (kind === 'rounded' || kind === 'pill') { const r = kind === 'pill' ? Math.min(w, h) / 2 : Math.min(w, h) * 0.3; return `M${R(x + r)} ${R(y)}h${R(w - 2 * r)}a${R(r)} ${R(r)} 0 0 1 ${R(r)} ${R(r)}v${R(h - 2 * r)}a${R(r)} ${R(r)} 0 0 1 ${R(-r)} ${R(r)}h${R(-(w - 2 * r))}a${R(r)} ${R(r)} 0 0 1 ${R(-r)} ${R(-r)}v${R(-(h - 2 * r))}a${R(r)} ${R(r)} 0 0 1 ${R(r)} ${R(-r)}z`; }
    return `M${R(x)} ${R(y)}h${R(w)}v${R(h)}h${R(-w)}z`;
  }
  /** opts → resolved settings (shared by svg() and png()) */
  function settings(text, o) {
    o = o || {}; const logo = safeImg(o.logo), reserve = !!logo || !!o._reserve;
    let ec = lvlOf(o.ec); if (reserve && ec !== 'H') ec = 'H';
    const m = matrix(text, ec), n = m.length, q = clamp(o.margin, 0, 20, 4), s = clamp(o.scale, 1, 64, 6);
    let dark = o.dark, grad = o.gradient;
    if (Array.isArray(dark)) { grad = { from: dark[0], to: dark[1] == null ? dark[0] : dark[1], angle: grad && grad.angle }; dark = dark[0]; }
    const d = col(dark, '#000000'), lightRaw = o.light == null ? '#ffffff' : String(o.light).trim(), noBg = lightRaw === '' || /^(transparent|none)$/i.test(lightRaw);
    const eye = ['square', 'rounded', 'circle', 'leaf'].includes(o.eye) ? o.eye : 'square', shape = ['square', 'rounded', 'dots', 'diamond', 'bars', 'bars-h'].includes(o.shape) ? o.shape : 'square';
    const lsz = clamp(o.logoSize, 0.1, 0.3, 0.22), L = reserve ? Math.max(3, Math.round(n * lsz)) : 0, lo = Math.floor((n - L) / 2), pad = clamp(o.logoPad, 0, 3, 1);
    return { m, n, q, s, ec, d, grad: grad && { from: col(grad.from, d), to: col(grad.to, d), angle: clamp(grad.angle, 0, 360, 45) }, noBg, light: noBg ? 'none' : col(lightRaw, '#ffffff'), radius: clamp(o.radius, 0, 0.5, 0), eye, shape,
      eyeColor: col(o.eyeColor, ''), eyePupil: col(o.eyePupil, ''), logo, L, lo, pad, logoBg: o.logoBg == null ? (noBg ? '' : col(lightRaw, '#ffffff')) : (/^(transparent|none|)$/i.test(String(o.logoBg).trim()) ? '' : col(o.logoBg, '#ffffff')), label: o.label };
  }
  function svg(text, o) {
    const S = settings(text, o), { m, n, q, s } = S, W = (n + 2 * q) * s, inEye = (r, c) => (r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7);
    const inLogo = (r, c) => S.L && r >= S.lo - S.pad && r < S.lo + S.L + S.pad && c >= S.lo - S.pad && c < S.lo + S.L + S.pad;
    let d = '';
    const on = (r, c) => r >= 0 && c >= 0 && r < n && c < n && m[r][c] && !inEye(r, c) && !inLogo(r, c);
    for (let r = 0; r < n; r++) {
      if (S.shape === 'square') { let c = 0; while (c < n) { if (!on(r, c)) { c++; continue; } let e = c; while (e < n && on(r, e)) e++; d += `M${(c + q) * s} ${(r + q) * s}h${(e - c) * s}v${s}h${-(e - c) * s}z`; c = e; } continue; }
      if (S.shape === 'bars-h') { let c = 0; while (c < n) { if (!on(r, c)) { c++; continue; } let e = c; while (e < n && on(r, e)) e++; d += shapePath((c + q) * s + s * 0.08, (r + q) * s + s * 0.08, (e - c) * s - s * 0.16, 'pill', s * 0.84); c = e; } continue; }
      for (let c = 0; c < n; c++) {
        if (!on(r, c)) continue;
        if (S.shape === 'bars') { if (on(r - 1, c)) continue; let e = r; while (on(e + 1, c)) e++; d += shapePath((c + q) * s + s * 0.08, (r + q) * s + s * 0.08, s * 0.84, 'pill', (e - r + 1) * s - s * 0.16); continue; }
        const k = S.shape === 'dots' ? 'dots' : S.shape; d += shapePath((c + q) * s + (k === 'dots' ? s * 0.06 : 0), (r + q) * s + (k === 'dots' ? s * 0.06 : 0), k === 'dots' ? s * 0.88 : s, k);
      }
    }
    const id = 'vxqg' + (++gid).toString(36) + Math.floor(Math.random() * 1e6).toString(36), fill = S.grad ? `url(#${id})` : S.d;
    let defs = '';
    if (S.grad) { const a = (S.grad.angle * Math.PI) / 180, dx = Math.cos(a) / 2, dy = Math.sin(a) / 2; defs = `<defs><linearGradient id="${id}" gradientUnits="objectBoundingBox" x1="${R(0.5 - dx)}" y1="${R(0.5 - dy)}" x2="${R(0.5 + dx)}" y2="${R(0.5 + dy)}"><stop offset="0" stop-color="${S.grad.from}"/><stop offset="1" stop-color="${S.grad.to}"/></linearGradient></defs>`; }
    let eyes = ''; const ec = S.eyeColor || (S.grad ? S.grad.from : S.d), ep = S.eyePupil || ec;
    for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const x = (c + q) * s, y = (r + q) * s, ring = shapePath(x, y, 7 * s, S.eye) + shapePath(x + s, y + s, 5 * s, S.eye === 'square' ? 'square' : S.eye === 'circle' ? 'circle' : 'rounded');
      eyes += `<path d="${ring}" fill="${ec}" fill-rule="evenodd"/><path d="${shapePath(x + 2 * s, y + 2 * s, 3 * s, S.eye)}" fill="${ep}"/>`;
    }
    let logo = '';
    if (S.L && S.logo) { const x = (S.lo + q) * s, w = S.L * s, bp = S.pad * s * 0.5; logo = (S.logoBg ? `<rect x="${R(x - bp)}" y="${R(x - bp)}" width="${R(w + 2 * bp)}" height="${R(w + 2 * bp)}" rx="${R(w * 0.18)}" fill="${S.logoBg}"/>` : '') + `<image href="${esc(S.logo)}" x="${R(x)}" y="${R(x)}" width="${R(w)}" height="${R(w)}" preserveAspectRatio="xMidYMid meet"/>`; }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}" role="img" aria-label="${esc(S.label || 'QR code')}"${S.shape === 'square' && S.eye === 'square' ? ' shape-rendering="crispEdges"' : ''}>${defs}${S.noBg ? '' : `<rect width="${W}" height="${W}" rx="${R(S.radius * W)}" fill="${S.light}"/>`}<path d="${d}" fill="${fill}"/>${eyes}${logo}</svg>`;
  }
  const dataUrl = (text, o) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(text, o));
  /** PNG data URL (browser). The logo is drawn on the canvas, so an https logo needs CORS headers; data: images always work. */
  function png(text, o) {
    o = Object.assign({ scale: 8 }, o || {}); const logo = safeImg(o.logo);
    return new Promise((resolve, reject) => {
      try {
        const base = svg(text, Object.assign({}, o, { logo: '', _reserve: !!logo })), S = settings(text, Object.assign({}, o, { _reserve: !!logo })), W = (S.n + 2 * S.q) * S.s, img = new Image();
        img.onload = () => { try { const cv = document.createElement('canvas'); cv.width = cv.height = W; const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, W, W);
          if (!logo) return resolve(cv.toDataURL('image/png'));
          const li = new Image(); li.crossOrigin = 'anonymous'; li.onload = () => { try { const x = (S.lo + S.q) * S.s, w = S.L * S.s; if (S.logoBg) { cx.fillStyle = S.logoBg; cx.fillRect(x - S.pad * S.s * 0.5, x - S.pad * S.s * 0.5, w + S.pad * S.s, w + S.pad * S.s); } const k = Math.min(w / li.width, w / li.height); cx.drawImage(li, x + (w - li.width * k) / 2, x + (w - li.height * k) / 2, li.width * k, li.height * k); resolve(cv.toDataURL('image/png')); } catch (e) { reject(e); } }; li.onerror = () => reject(new Error('The logo image could not be loaded.')); li.src = logo;
        } catch (e) { reject(e); } };
        img.onerror = () => reject(new Error('The QR code could not be drawn.')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(base);
      } catch (e) { reject(e); }
    });
  }
  const api = { matrix, svg, dataUrl, png, LEVELS: ['L', 'M', 'Q', 'H'], SHAPES: ['square', 'rounded', 'dots', 'diamond', 'bars', 'bars-h'], EYES: ['square', 'rounded', 'circle', 'leaf'] };
  if (typeof window !== 'undefined') { window.VX = window.VX || {}; window.VX.qr = api; }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
