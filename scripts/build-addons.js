#!/usr/bin/env node
/* Builds the catalogue behind the website's Add-ons page (plugins + themes).
   It reads the plugins/ and themes/ folders – nothing is listed by hand:
     plugins/<name>/<name>.js   (+ <name>.md, <name>.icon.png and <name>.preview*.png in the same folder)
     themes/<name>/<name>.json  (+ <name>.md, <name>.icon.png and <name>.preview*.png in the same folder)
   and writes   <out>/index.json, <out>/files/<id>-<version>.<ext>, <out>/media/<id>/…
   See plugins/README.md and themes/README.md for the format of the .md file (a small header + Markdown).
   Usage: node scripts/build-addons.js [--out dist-web/addons]   (also exported: build(), parseFrontMatter()) */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const LIMITS = { file: 1024 * 1024, md: 64 * 1024, image: 2 * 1024 * 1024, previews: 8 };
const IMG = /\.(png|jpe?g|webp|gif|svg)$/i;
const ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/, VER_RE = /^[0-9][0-9A-Za-z.+_-]{0,24}$/;

/* "---" header: key: value, key: [a, b], key: a, b  or a "- item" list under the key. Everything is text; nothing is evaluated. */
function parseFrontMatter(text) {
  const t = String(text || '').replace(/^\uFEFF/, '').replace(/\r/g, ''), m = /^---\n([\s\S]*?)\n---[ \t]*(\n|$)/.exec(t);
  if (!m) return { meta: {}, body: t.trim() };
  const meta = {}; let key = null;
  for (const line of m[1].split('\n')) {
    let k;
    if ((k = /^([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(line))) {
      key = k[1].toLowerCase(); let v = k[2].trim();
      if (v === '') { meta[key] = []; continue; }
      if (/^\[.*\]$/.test(v)) { meta[key] = v.slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean); continue; }
      meta[key] = v.replace(/^["']|["']$/g, '');
    } else if ((k = /^\s*-\s+(.*)$/.exec(line)) && key && Array.isArray(meta[key])) meta[key].push(k[1].trim().replace(/^["']|["']$/g, ''));
  }
  return { meta, body: t.slice(m[0].length).trim() };
}
const list = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(',') : []).map((x) => String(x).trim()).filter(Boolean);
const text = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const url = (v) => { const s = text(v, 300); return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; };
const gitDate = (file) => { try { const s = cp.execFileSync('git', ['log', '-1', '--format=%cs', '--', file], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; } catch { /* no git */ } return fs.statSync(file).mtime.toISOString().slice(0, 10); };
const goodDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !isNaN(Date.parse(v)) ? String(v) : '');
const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hexOk = (c, d) => (/^#[0-9a-f]{6}$/i.test(c) ? c : d);

/* pictures that are made for you when you do not supply one */
function pluginIcon(id, name) { const h = hue(id), l = (name || id).trim().charAt(0).toUpperCase() || '?'; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="${xml(name)}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h} 80% 58%)"/><stop offset="1" stop-color="hsl(${(h + 50) % 360} 75% 42%)"/></linearGradient></defs><rect width="96" height="96" rx="22" fill="url(#g)"/><text x="48" y="64" text-anchor="middle" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="50" font-weight="800" fill="#fff">${xml(l)}</text></svg>`; }
function themeIcon(c) { const bg = hexOk(c.bg, '#111111'), b3 = hexOk(c.bg3, bg), ac = hexOk(c.accent, '#6c8cff'), tx = hexOk(c.text, '#ffffff'); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="Theme colours"><rect width="96" height="96" rx="22" fill="${bg}"/><rect x="14" y="16" width="68" height="14" rx="5" fill="${b3}"/><rect x="14" y="38" width="40" height="8" rx="4" fill="${tx}" opacity=".85"/><rect x="14" y="52" width="56" height="8" rx="4" fill="${tx}" opacity=".45"/><rect x="14" y="68" width="32" height="14" rx="7" fill="${ac}"/></svg>`; }
function themePreview(t) {
  const c = t.colors || {}, bg = hexOk(c.bg, '#111111'), b2 = hexOk(c.bg2, bg), b3 = hexOk(c.bg3, b2), bd = hexOk(c.border, '#333333'), tx = hexOk(c.text, '#ffffff'), mu = hexOk(c.muted, '#999999'), ac = hexOk(c.accent, '#6c8cff'), af = hexOk(c.accentFg, '#ffffff');
  const rules = (t.editor && Array.isArray(t.editor.rules) ? t.editor.rules : []), col = (tok, d) => { const r = rules.find((x) => x && x.token === tok && /^[0-9a-f]{6}$/i.test(x.foreground || '')); return r ? '#' + r.foreground : d; };
  const kw = col('keyword', ac), st = col('string', tx), nm = col('number', mu), cm = col('comment', mu);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" role="img" aria-label="${xml(t.name)} theme preview"><rect width="640" height="400" fill="${bg}"/><rect width="640" height="34" fill="${b2}"/><rect y="33" width="640" height="1" fill="${bd}"/><circle cx="18" cy="17" r="5" fill="${mu}" opacity=".6"/><circle cx="36" cy="17" r="5" fill="${mu}" opacity=".6"/><circle cx="54" cy="17" r="5" fill="${mu}" opacity=".6"/>
<rect y="34" width="54" height="366" fill="${b2}"/><rect x="53" y="34" width="1" height="366" fill="${bd}"/>${[0, 1, 2, 3].map((i) => `<rect x="16" y="${56 + i * 46}" width="22" height="22" rx="6" fill="${i === 0 ? ac : b3}"/>`).join('')}
<rect x="54" y="34" width="170" height="366" fill="${b2}"/><rect x="223" y="34" width="1" height="366" fill="${bd}"/>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="70" y="${60 + i * 28}" width="${90 - (i % 3) * 18}" height="9" rx="4" fill="${i === 1 ? tx : mu}" opacity="${i === 1 ? 0.95 : 0.6}"/>`).join('')}<rect x="60" y="82" width="154" height="22" rx="6" fill="${b3}" opacity=".9"/><rect x="70" y="89" width="80" height="9" rx="4" fill="${tx}"/>
<rect x="224" y="34" width="140" height="30" fill="${bg}"/><rect x="224" y="63" width="140" height="2" fill="${ac}"/><rect x="236" y="45" width="84" height="9" rx="4" fill="${tx}" opacity=".9"/>
<g font-family="Consolas,Menlo,monospace" font-size="15"><text x="250" y="102" fill="${cm}" font-style="italic">// ${xml(t.name).slice(0, 24)}</text><text x="250" y="128" fill="${kw}">const</text><text x="300" y="128" fill="${tx}">answer</text><text x="362" y="128" fill="${mu}">=</text><text x="382" y="128" fill="${nm}">42</text><text x="250" y="154" fill="${kw}">function</text><text x="324" y="154" fill="${tx}">hello</text><text x="372" y="154" fill="${mu}">() {</text><text x="270" y="180" fill="${kw}">return</text><text x="330" y="180" fill="${st}">"Vextra"</text><text x="250" y="206" fill="${mu}">}</text></g>
<rect x="250" y="250" width="110" height="34" rx="9" fill="${ac}"/><rect x="268" y="263" width="74" height="8" rx="4" fill="${af}"/><rect x="372" y="250" width="110" height="34" rx="9" fill="${b3}" stroke="${bd}"/><rect x="390" y="263" width="74" height="8" rx="4" fill="${tx}" opacity=".8"/>
<rect y="378" width="640" height="22" fill="${ac}"/><rect x="14" y="386" width="80" height="6" rx="3" fill="${af}" opacity=".85"/></svg>`;
}

/* @vx-docs block of a plugin → Markdown (used when there is no .md next to the plugin) */
function docsOf(code) { const m = /\/\*\*\s*@vx-docs([\s\S]*?)\*\//.exec(code); return m ? m[1].split('\n').map((l) => l.replace(/^\s*\* ?/, '')).join('\n').trim() : ''; }

function read(file, max) { const st = fs.statSync(file); if (st.size > max) throw new Error(path.basename(file) + ' is larger than ' + (max / 1024) + ' KB'); return fs.readFileSync(file, 'utf8'); }

function collect(kind, dir, warn) {
  const out = [], ext = kind === 'plugin' ? '.js' : '.json';
  if (!fs.existsSync(dir)) return out;
  /* each add-on has its own folder: plugins/<id>/<id>.js (+ <id>.md, <id>.icon.png, <id>.preview*.png). A file directly in plugins/ still works. */
  const places = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) { const sub = path.join(dir, e.name), inner = fs.readdirSync(sub); for (const f of inner.filter((x) => x.endsWith(ext) && !x.startsWith('.')).sort()) places.push({ dir: sub, names: inner, f }); }
    else if (e.name.endsWith(ext)) places.push({ dir, names: fs.readdirSync(dir).filter((x) => !fs.statSync(path.join(dir, x)).isDirectory()), f: e.name });
  }
  for (const { dir, names, f } of places) {
    const base = f.slice(0, -ext.length), file = path.join(dir, f);
    try {
      const code = read(file, LIMITS.file); let man;
      if (kind === 'plugin') { const m = /@vx-plugin\s*(\{[\s\S]*?\})\s*\*\//.exec(code); if (!m) throw new Error('no @vx-plugin manifest'); man = JSON.parse(m[1]); } else man = JSON.parse(code);
      const side = path.join(dir, base + '.md'); const fm = fs.existsSync(side) ? parseFrontMatter(read(side, LIMITS.md)) : { meta: {}, body: '' }, meta = fm.meta;
      const id = text(meta.id || man.id || base, 41).toLowerCase();
      if (!ID_RE.test(id)) throw new Error('id "' + id + '" must be 2–41 characters: a–z, 0–9 and -');
      const version = text(meta.version || man.version || '1.0.0', 25); if (!VER_RE.test(version)) throw new Error('version "' + version + '" is not valid');
      const name = text(meta.name || man.name || id, 60) || id;
      const description = text(meta.description || man.description || (kind === 'theme' ? 'A ' + (man.type === 'light' ? 'light' : 'dark') + ' colour theme for Vextra Studio.' : ''), 300);
      const media = names.filter((x) => IMG.test(x) && (x.startsWith(base + '.icon.') || x.startsWith(base + '.preview'))).sort();
      const icon = media.find((x) => x.startsWith(base + '.icon.')) || '', previews = media.filter((x) => x.startsWith(base + '.preview')).slice(0, LIMITS.previews);
      for (const x of [icon].concat(previews)) if (x && fs.statSync(path.join(dir, x)).size > LIMITS.image) throw new Error(x + ' is larger than ' + LIMITS.image / 1024 / 1024 + ' MB');
      out.push({
        kind, id, base, file, ext, code, man, name, version, description,
        author: text(meta.author || man.author || 'Vextra Studio', 60) || 'Vextra Studio', authorUrl: url(meta['author-url'] || meta.authorurl),
        updated: goodDate(meta.updated) || gitDate(file), license: text(meta.license || man.license || 'MIT', 40), homepage: url(meta.homepage || meta.website || meta.source),
        tags: list(meta.tags || meta.category).map((x) => x.toLowerCase().replace(/[^a-z0-9 +#-]/g, '').slice(0, 24)).filter(Boolean).slice(0, 8),
        requires: text(meta.requires || meta.studio || '', 20), body: fm.body || (kind === 'plugin' ? docsOf(code) : ''),
        iconFile: icon ? path.join(dir, icon) : '', previewFiles: previews.map((x) => path.join(dir, x)), hasSidecar: fs.existsSync(side),
      });
    } catch (e) { warn(kind + 's/' + path.relative(path.dirname(dir), file).replace(/\\/g, '/') + ' skipped: ' + e.message); }
  }
  return out;
}

function build(opts) {
  opts = opts || {}; const out = path.resolve(opts.out || path.join(ROOT, 'dist-web', 'addons')), warns = [], warn = (m) => { warns.push(m); if (!opts.quiet) console.warn('[addons] ' + m); };
  const repo = /^[\w.-]+\/[\w.-]+$/.test(opts.repo || process.env.GITHUB_REPOSITORY || '') ? (opts.repo || process.env.GITHUB_REPOSITORY) : 'XHiddenProjects/VExtraStudio';
  const all = [].concat(collect('plugin', path.join(ROOT, 'plugins'), warn), collect('theme', path.join(ROOT, 'themes'), warn)), seen = new Set(), items = [];
  for (const d of ['files', 'media']) fs.rmSync(path.join(out, d), { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'files'), { recursive: true });
  for (const a of all) {
    const key = a.kind + ':' + a.id; if (seen.has(key)) { warn(a.kind + ' id "' + a.id + '" is used twice – the second one is skipped'); continue; } seen.add(key);
    const asset = a.id + '-' + a.version + a.ext, buf = Buffer.from(a.code, 'utf8'); fs.writeFileSync(path.join(out, 'files', asset), buf);
    const mdir = path.join(out, 'media', a.kind + '-' + a.id); fs.mkdirSync(mdir, { recursive: true });
    const put = (name, data) => { fs.writeFileSync(path.join(mdir, name), data); return 'media/' + a.kind + '-' + a.id + '/' + name; };
    let icon, previews = [];
    if (a.iconFile) icon = put('icon' + path.extname(a.iconFile).toLowerCase(), fs.readFileSync(a.iconFile)); else icon = put('icon.svg', a.kind === 'theme' ? themeIcon(a.man.colors || {}) : pluginIcon(a.id, a.name));
    a.previewFiles.forEach((p, i) => { previews.push(put('preview-' + (i + 1) + path.extname(p).toLowerCase(), fs.readFileSync(p))); });
    if (!previews.length && a.kind === 'theme') previews.push(put('preview-1.svg', themePreview(Object.assign({ name: a.name }, a.man))));
    items.push({ kind: a.kind, id: a.id, name: a.name, version: a.version, author: a.author, authorUrl: a.authorUrl, updated: a.updated, license: a.license, homepage: a.homepage, tags: a.tags, requires: a.requires,
      description: a.description, type: a.kind === 'theme' ? (a.man.type === 'light' ? 'light' : 'dark') : '', icon, previews, file: asset, size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), body: a.body, source: path.relative(ROOT, a.file).split(path.sep).join('/') });
  }
  items.sort((x, y) => (x.kind === y.kind ? x.name.localeCompare(y.name) : x.kind === 'plugin' ? -1 : 1));
  const cat = { generated: new Date().toISOString(), repo, tag: 'addons', items };
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(cat));
  if (!opts.quiet) console.log('[addons] ' + items.filter((x) => x.kind === 'plugin').length + ' plugins, ' + items.filter((x) => x.kind === 'theme').length + ' themes → ' + path.relative(ROOT, out) + '/index.json');
  return { catalog: cat, warnings: warns, out };
}

module.exports = { build, parseFrontMatter };
if (require.main === module) { const oi = process.argv.indexOf('--out'); const r = build({ out: oi > 0 ? process.argv[oi + 1] : undefined }); if (process.env.CI && r.warnings.length) for (const w of r.warnings) console.log('::warning title=Add-on skipped::' + w); }
