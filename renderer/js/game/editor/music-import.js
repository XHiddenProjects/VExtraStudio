/* Sheet-music import: MIDI, MusicXML (.xml/.musicxml/.mxl), ABC, and PDFs/text that embed one of those.
   Everything is parsed locally; files are treated as untrusted (size and note limits).
   Result: { bpm, tracks: [{ name, notes: [{ t, d, m, v }] }], note } with t/d in quarter-note beats. */
(function () {
  'use strict';
  const MAX_BYTES = 12 * 1024 * 1024, MAX_NOTES = 20000;
  const fail = (m) => { const e = new Error(m); e.friendly = true; return e; };

  /* ---------- MIDI ---------- */
  function parseMidi(buf) {
    const u = new Uint8Array(buf); let p = 0;
    const str = (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(u[p++]); return s; };
    const u32 = () => ((u[p++] << 24) | (u[p++] << 16) | (u[p++] << 8) | u[p++]) >>> 0, u16 = () => (u[p++] << 8) | u[p++];
    if (str(4) !== 'MThd') throw fail('This is not a MIDI file.');
    u32(); u16(); const nt = u16(), div = u16(); if (div & 0x8000) throw fail('SMPTE-timed MIDI files are not supported.');
    let bpm = 0; const tracks = [];
    for (let k = 0; k < nt && p < u.length; k++) {
      if (str(4) !== 'MTrk') break; const len = u32(), end = Math.min(u.length, p + len); let tick = 0, run = 0, name = ''; const on = {}, notes = [], prog = {};
      const vlq = () => { let v = 0, b; do { b = u[p++]; v = (v << 7) | (b & 127); } while (b & 128 && p < end); return v; };
      while (p < end) {
        tick += vlq(); let st = u[p]; if (st < 0x80) st = run; else { p++; if (st < 0xf0) run = st; }
        if (st === 0xff) { const ty = u[p++], l = vlq(); if (ty === 3 && l < 80) { const q = p; name = ''; for (let i = 0; i < l; i++) name += String.fromCharCode(u[q + i]); } if (ty === 0x51 && !bpm) bpm = Math.round(60000000 / ((u[p] << 16) | (u[p + 1] << 8) | u[p + 2])); p += l; }
        else if (st === 0xf0 || st === 0xf7) { p += vlq(); }
        else { const hi = st & 0xf0, ch = st & 15; if (hi === 0xc0 || hi === 0xd0) { if (hi === 0xc0) prog[ch] = u[p]; p++; } else {
          const a = u[p++], b = u[p++], key = ch * 128 + a;
          if (hi === 0x90 && b > 0) { on[key] = [tick, b]; }
          else if (hi === 0x80 || hi === 0x90) { const s = on[key]; if (s) { delete on[key]; notes.push({ t: s[0] / div, d: Math.max(0.0625, (tick - s[0]) / div), m: a, v: +(s[1] / 127).toFixed(2), ch }); } } } }
        if (notes.length > MAX_NOTES) throw fail('That MIDI file has too many notes (limit ' + MAX_NOTES + ').');
      }
      p = end;
      const byCh = {}; for (const n of notes) (byCh[n.ch] = byCh[n.ch] || []).push(n);
      for (const ch of Object.keys(byCh)) { const drum = +ch === 9; tracks.push({ name: (name || 'Track ' + (tracks.length + 1)) + (Object.keys(byCh).length > 1 ? ' ch' + (+ch + 1) : ''), inst: name, program: drum ? undefined : prog[ch], drum, notes: byCh[ch].map((n) => ({ t: n.t, d: n.d, m: n.m, v: n.v })) }); }
    }
    return { bpm: bpm || 120, tracks: tracks.filter((t) => t.notes.length) };
  }

  /* ---------- MusicXML ---------- */
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  /* A tiny XML reader (elements, attributes, text) – the score text is never handed to the browser's HTML/XML parsers.
     DOCTYPE, comments, CDATA and processing instructions are skipped; entities are not expanded beyond the five basic ones. */
  function xmlTree(src) {
    const s = String(src), un = (t) => t.replace(/&(lt|gt|amp|quot|apos);/g, (_, n) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[n]);
    const root = { tag: '#root', attrs: {}, kids: [], text: '' }, stack = [root];
    /* one pass, one alternative per construct: comment | processing instruction | CDATA | DOCTYPE (skipped as a whole) | tag | text */
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE(?:[^>\[]|\[[\s\S]*?\])*>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|</g; let m, n = 0;
    while ((m = re.exec(s))) {
      if (++n > 400000) throw fail('That score is too complex to read.');
      const top = stack[stack.length - 1];
      if (m[1] !== undefined) { top.text += m[1]; continue; }
      if (m[6] !== undefined) { top.text += un(m[6]); continue; }
      if (!m[3]) continue;
      if (m[2]) { if (stack.length > 1 && top.tag === m[3]) stack.pop(); continue; }
      const el = { tag: m[3], attrs: {}, kids: [], text: '' }; const at = /([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; let a; while ((a = at.exec(m[4]))) el.attrs[a[1]] = un(a[2] !== undefined ? a[2] : a[3]);
      top.kids.push(el); if (!m[5]) stack.push(el);
    }
    return root;
  }
  const kid = (e, t) => e.kids.find((k) => k.tag === t), kids = (e, t) => e.kids.filter((k) => k.tag === t), tx = (e, t) => { const k = e && kid(e, t); return k ? k.text.trim() : ''; };
  function parseMusicXML(text) {
    const root = xmlTree(text), score = kid(root, 'score-partwise');
    if (!score) throw fail(kid(root, 'score-timewise') ? 'Timewise MusicXML is not supported – export as partwise MusicXML.' : 'That XML file is not MusicXML sheet music.');
    const names = {}, info = {}; for (const pl of kids(score, 'part-list')) for (const sp of kids(pl, 'score-part')) { names[sp.attrs.id] = tx(sp, 'part-name') || tx(sp, 'part-abbreviation'); const mi = kid(sp, 'midi-instrument'), ii = kid(sp, 'score-instrument'); info[sp.attrs.id] = { inst: (ii && tx(ii, 'instrument-name')) || '', program: mi && +tx(mi, 'midi-program') ? +tx(mi, 'midi-program') - 1 : undefined, channel: mi ? +tx(mi, 'midi-channel') || 0 : 0 }; }
    let bpm = 0; const tracks = [];
    kids(score, 'part').forEach((part, pi) => {
      let div = 1, pos = 0, lastStart = 0, perc = false; const notes = [], tied = {};
      for (const me of kids(part, 'measure')) {
        const mstart = pos; let mlen = 0;
        for (const el of me.kids) {
          const nm = el.tag;
          if (nm === 'attributes') { const d = tx(el, 'divisions'); if (d) div = Math.max(1, +d || 1); const cl = kid(el, 'clef'); if (cl && tx(cl, 'sign') === 'percussion') perc = true; }
          else if (nm === 'sound') { if (el.attrs.tempo && !bpm) bpm = Math.round(+el.attrs.tempo) || 0; }
          else if (nm === 'direction') { const s = kid(el, 'sound'); if (s && s.attrs.tempo && !bpm) bpm = Math.round(+s.attrs.tempo) || 0; }
          else if (nm === 'backup') pos -= (+tx(el, 'duration') || 0) / div;
          else if (nm === 'forward') pos += (+tx(el, 'duration') || 0) / div;
          else if (nm === 'note') {
            const dur = (+tx(el, 'duration') || 0) / div, chord = !!kid(el, 'chord'), isRest = !!kid(el, 'rest'), grace = !!kid(el, 'grace');
            if (!chord) lastStart = pos; const t0 = chord ? lastStart : pos;
            if (!isRest && !grace) {
              const pe = kid(el, 'pitch'); let m = 60;
              if (pe) m = 12 * ((+tx(pe, 'octave') || 4) + 1) + (STEP[tx(pe, 'step')] || 0) + (+tx(pe, 'alter') || 0); else if (kid(el, 'unpitched')) { m = 38; perc = true; }
              const ties = kids(el, 'tie').map((t) => t.attrs.type), key = tx(el, 'voice') + ':' + m;
              if (ties.includes('stop') && tied[key]) { tied[key].d += dur; if (!ties.includes('start')) delete tied[key]; }
              else { const n = { t: t0, d: dur || 0.25, m, v: 0.8 }; notes.push(n); if (ties.includes('start')) tied[key] = n; }
            }
            if (!chord && !grace) pos += dur;
          }
          if (pos - mstart > mlen) mlen = pos - mstart;
        }
        if (pos < mstart + mlen) pos = mstart + mlen;
        if (notes.length > MAX_NOTES) throw fail('That score has too many notes (limit ' + MAX_NOTES + ').');
      }
      const inf = info[part.attrs.id] || {}; if (notes.length) tracks.push({ name: names[part.attrs.id] || 'Part ' + (pi + 1), inst: inf.inst || names[part.attrs.id] || '', program: inf.program, drum: perc || inf.channel === 10, notes });
    });
    return { bpm: bpm || 100, tracks };
  }

  /* .mxl is a zip; read META-INF/container.xml → rootfile (needs DecompressionStream) */
  async function unzipMxl(buf) {
    const u = new Uint8Array(buf), dv = new DataView(buf), files = {};
    let p = 0; const dec = new TextDecoder();
    if (typeof DecompressionStream === 'undefined') throw fail('This browser cannot open compressed .mxl files. Export as uncompressed .musicxml instead.');
    while (p + 30 < u.length && dv.getUint32(p, true) === 0x04034b50) {
      const flags = dv.getUint16(p + 6, true), method = dv.getUint16(p + 8, true); let csz = dv.getUint32(p + 18, true); const nl = dv.getUint16(p + 26, true), el = dv.getUint16(p + 28, true), name = dec.decode(u.subarray(p + 30, p + 30 + nl)), ds = p + 30 + nl + el;
      if (flags & 8) throw fail('This .mxl uses a layout that is not supported. Export as plain .musicxml.');
      const raw = u.subarray(ds, ds + csz); p = ds + csz;
      if (!/\.(xml|musicxml)$/i.test(name)) continue;
      if (method === 0) files[name] = dec.decode(raw);
      else if (method === 8) { const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')); files[name] = dec.decode(await new Response(s).arrayBuffer()); }
    }
    const cont = files['META-INF/container.xml']; let root = null;
    if (cont) { const m = /full-path="([^"]+)"/.exec(cont); if (m) root = m[1]; }
    root = (root && files[root]) ? root : Object.keys(files).find((n) => !/^META-INF/i.test(n));
    if (!root) throw fail('No score was found inside that .mxl file.');
    return files[root];
  }

  /* ---------- ABC ---------- */
  function parseABC(text) {
    const lines = String(text).replace(/\r/g, '').split('\n'); let L = 1 / 8, bpm = 0, key = 'C', meter = 4 / 4, tn = [], cur = null, started = false; const voices = {}; const order = []; let progAll;
    const keySig = (k) => { const m = /^([A-G])([#b]?)\s*(m|min|minor|maj|major|dor|mix|lyd|phr|loc)?/i.exec(k.trim()); if (!m) return {}; const sharps = ['F', 'C', 'G', 'D', 'A', 'E', 'B'], flats = ['B', 'E', 'A', 'D', 'G', 'C', 'F']; const maj = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 }; let n = m[1].toUpperCase() + (m[2] || ''); let c = maj[n]; const mode = (m[3] || '').toLowerCase(); if (c === undefined) return {}; if (/^m(in|inor)?$/.test(mode)) c -= 3; else if (mode === 'dor') c -= 2; else if (mode === 'phr') c -= 4; else if (mode === 'lyd') c += 1; else if (mode === 'mix') c -= 1; else if (mode === 'loc') c -= 5; const acc = {}; if (c > 0) sharps.slice(0, c).forEach((x) => { acc[x] = 1; }); else if (c < 0) flats.slice(0, -c).forEach((x) => { acc[x] = -1; }); return acc; };
    let acc = {}; let vname = 'V1'; const get = (n) => { if (!voices[n]) { voices[n] = { name: n, notes: [], pos: 0 }; order.push(n); } return voices[n]; };
    const frac = (s) => { const m = /^(\d+)?(\/+)?(\d+)?$/.exec(s); if (!m) return 1; let a = m[1] ? +m[1] : 1; if (m[2]) { const den = m[3] ? +m[3] : Math.pow(2, m[2].length); return a / den; } return a; };
    for (let raw of lines) {
      const pm = /^(?:%%MIDI|I:MIDI=?)\s*(?:channel\s+\d+\s+)?program\s+(?:\d+\s+)?(\d+)/i.exec(raw.trim()); if (pm) { const pr = Math.max(0, Math.min(127, +pm[1])); if (voices[vname]) voices[vname].program = pr; else progAll = pr; continue; }
      const line = raw.replace(/%.*$/, '').trim(); if (!line) { if (started && Object.keys(voices).length) break; continue; }
      const h = /^([A-Za-z]):\s*(.*)$/.exec(line);
      if (h && !/^[A-G][,']*\d*[A-G]/.test(line.slice(0, 4)) || (h && /^[KLMQVTXC]$/.test(h[1]))) {
        const k = h[1], v = h[2];
        if (k === 'L') { const m = /(\d+)\/(\d+)/.exec(v); if (m) L = +m[1] / +m[2]; }
        else if (k === 'M') { const m = /(\d+)\/(\d+)/.exec(v); if (m) meter = +m[1] / +m[2]; else if (/C/.test(v)) meter = 1; }
        else if (k === 'Q') { const m = /(?:(\d+)\/(\d+)=)?(\d+)/.exec(v); if (m) bpm = m[1] ? Math.round(+m[3] * (+m[1] / +m[2]) * 4) : +m[3]; }
        else if (k === 'K') { key = v; acc = keySig(v); started = true; }
        else if (k === 'V') { vname = (v.split(/\s/)[0] || 'V1'); const vo = get(vname); const nm = /(?:name|nm)\s*=\s*"([^"]{1,40})"/.exec(v); if (nm) vo.label = nm[1]; const cl = /clef\s*=\s*perc/i.test(v); if (cl) vo.drum = true; }
        continue;
      }
      if (!started) continue; if (/^[wW]:/.test(line)) continue;
      const vo = get(vname); let i = 0; const bar = {}; let chord = null; let tuplet = 0, tmul = 1;
      while (i < line.length) {
        const c = line[i];
        if (c === '|' || c === ':') { for (const k in bar) delete bar[k]; i++; continue; }
        if (c === '"' ) { const j = line.indexOf('"', i + 1); i = j < 0 ? line.length : j + 1; continue; }
        if (c === '!' || c === '+') { const j = line.indexOf(c, i + 1); i = j < 0 ? i + 1 : j + 1; continue; }
        if (c === '(' && /\d/.test(line[i + 1] || '')) { tuplet = +line[i + 1]; tmul = tuplet === 3 ? 2 / 3 : tuplet === 2 ? 3 / 2 : 2 / tuplet; i += 2; continue; }
        if (c === '[' && /[A-Ga-g^_=]/.test(line[i + 1] || '')) { chord = []; i++; continue; }
        if (c === ']' && chord) { i++; const m = /^(\d*\/*\d*)/.exec(line.slice(i)); i += m[1].length; const d = frac(m[1]) * L * 4; for (const n of chord) vo.notes.push({ t: vo.pos, d: d * 1, m: n, v: 0.8 }); vo.pos += d; chord = null; continue; }
        const nm = /^(\^\^|__|\^|_|=)?([A-Ga-gzxZ])([,']*)(\d*\/*\d*)/.exec(line.slice(i));
        if (nm) {
          i += nm[0].length; const [, a, ch, oct, len] = nm; let d = frac(len) * L * 4; if (tuplet && ch) { d *= tmul; if (--tuplet <= 0) tmul = 1; }
          if (/[zxZ]/.test(ch)) { if (!chord) vo.pos += d; continue; }
          const base = ch.toUpperCase(); let o = ch === base ? 4 : 5; for (const q of oct) o += q === "'" ? 1 : -1;
          let al = a === '^' ? 1 : a === '^^' ? 2 : a === '_' ? -1 : a === '__' ? -2 : a === '=' ? 0 : (bar[base + o] !== undefined ? bar[base + o] : (acc[base] || 0)); if (a) bar[base + o] = al;
          const m = 12 * (o + 1) + STEP[base] + al;
          if (chord) chord.push(m); else { if (/^-/.test(line.slice(i)) && vo.notes.length) { /* tie handled below */ } vo.notes.push({ t: vo.pos, d, m, v: 0.8 }); vo.pos += d; if (line[i] === '-') { i++; const nx = /^(\^\^|__|\^|_|=)?([A-Ga-g])([,']*)(\d*\/*\d*)/.exec(line.slice(i)); if (nx && nx[2].toUpperCase() === base && ((nx[2] === base ? 4 : 5) + [...nx[3]].reduce((s, q) => s + (q === "'" ? 1 : -1), 0)) === o) { i += nx[0].length; vo.notes[vo.notes.length - 1].d += frac(nx[4]) * L * 4; vo.pos += frac(nx[4]) * L * 4; } } }
          continue;
        }
        i++;
      }
      if (vo.notes.length > MAX_NOTES) throw fail('That ABC tune has too many notes.');
    }
    const tracks = order.map((n) => voices[n]).filter((v) => v.notes.length).map((v, i) => ({ name: v.label || (order.length > 1 ? 'Voice ' + v.name : 'Melody'), inst: v.label || '', program: v.program != null ? v.program : progAll, drum: !!v.drum, notes: v.notes }));
    return { bpm: bpm || 120, tracks };
  }

  /* ---------- PDF: only text-layer notation (ABC / MusicXML) can be read; printed notes need OMR ---------- */
  async function inflate(raw) { const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate')); return new Uint8Array(await new Response(s).arrayBuffer()); }
  async function pdfText(buf) {
    const u = new Uint8Array(buf), bin = new TextDecoder('latin1').decode(u); let out = bin.replace(/stream[\s\S]*?endstream/g, ' ');
    if (typeof DecompressionStream !== 'undefined') {
      const re = /stream\r?\n/g; let m, n = 0;
      while ((m = re.exec(bin)) && n < 400) { const s = m.index + m[0].length, e = bin.indexOf('endstream', s); if (e < 0) break; n++; try { out += '\n' + new TextDecoder('latin1').decode(await inflate(u.subarray(s, e))); } catch (_) { /* not flate */ } re.lastIndex = e; }
    }
    // pull text from PDF text operators: (..) Tj / [(..)] TJ
    const parts = []; out.replace(/\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:\\.|[^\]])*)\]\s*TJ/g, (_, a, b) => { const src = a != null ? a : (b.match(/\((?:\\.|[^\\)])*\)/g) || []).map((x) => x.slice(1, -1)).join(''); parts.push(src.replace(/\\([()\\])/g, '$1').replace(/\\n/g, '\n')); return ''; });
    return parts.join('\n');
  }

  /** import(file) → { bpm, tracks, note }. Throws an Error with .friendly for user-facing problems. */
  async function importFile(file) {
    if (!file) throw fail('No file was chosen.');
    if (file.size > MAX_BYTES) throw fail('That file is larger than 12 MB.');
    const name = String(file.name || '').toLowerCase(), buf = await file.arrayBuffer(), head = new Uint8Array(buf.slice(0, 8));
    const isMidi = /\.(mid|midi|kar)$/.test(name) || String.fromCharCode(...head.slice(0, 4)) === 'MThd';
    const isZip = head[0] === 0x50 && head[1] === 0x4b, isPdf = String.fromCharCode(...head.slice(0, 4)) === '%PDF';
    if (isMidi) return Object.assign(parseMidi(buf), { note: 'MIDI' });
    if (isZip && /\.mxl$/.test(name)) return Object.assign(parseMusicXML(await unzipMxl(buf)), { note: 'MusicXML' });
    if (isPdf) {
      const t = await pdfText(buf);
      const x = /<score-partwise[\s\S]*<\/score-partwise>/.exec(t); if (x) return Object.assign(parseMusicXML(x[0]), { note: 'MusicXML inside the PDF' });
      const a = /(?:^|\n)\s*X:\s*\d+[\s\S]*?\n\s*K:[^\n]*[\s\S]*/.exec(t); if (a) { const r = parseABC(a[0]); if (r.tracks.length) return Object.assign(r, { note: 'ABC notation inside the PDF' }); }
      throw fail('This PDF only contains printed notation (pictures of notes). Reading notes from a scanned or printed page needs optical music recognition, which is not built in. Export the score as MusicXML (.musicxml/.mxl) or MIDI from your notation app (MuseScore, Finale, Sibelius…) and import that instead.');
    }
    if (/\.(png|jpe?g|gif|webp|bmp|tiff?)$/.test(name)) throw fail('Pictures of sheet music cannot be read without optical music recognition, which is not built in. Use MusicXML (.musicxml/.mxl), MIDI or ABC instead.');
    const text = new TextDecoder('utf-8').decode(buf);
    if (/<score-partwise|<score-timewise/.test(text)) return Object.assign(parseMusicXML(text), { note: 'MusicXML' });
    if (/(^|\n)\s*K:/.test(text)) { const r = parseABC(text); if (r.tracks.length) return Object.assign(r, { note: 'ABC notation' }); }
    throw fail('That file type is not readable as sheet music. Supported: MIDI (.mid), MusicXML (.musicxml, .xml, .mxl), ABC (.abc) and PDFs that contain MusicXML or ABC text.');
  }

  const api = { importFile, parseMidi, parseMusicXML, parseABC, parseAbc: parseABC };
  if (typeof window !== 'undefined') { window.VX = window.VX || {}; window.VX.musicImport = api; }
  if (typeof module !== 'undefined') module.exports = api;
})();
