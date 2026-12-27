#!/usr/bin/env node
/* Vextra – builds the GitHub Pages site for a repository of games and websites (run by the workflow that Vextra Studio puts into your repo).
 *   node tools/build-games.js [gamesDir=games] [outDir=_site] [sitesDir=sites]
 * A game lives in games/<slug>/ and a website in sites/<slug>/, each with index.html and vextra.json ({ title, kind, id, vextraUser, description, created, … }).
 * (Older versions kept websites in games/ too: what vextra.json says it is – "kind" – wins over the folder it is in.)
 * It checks every page (allowed file types, sizes, no links out of the folder), copies the good files into _site/<slug>/, fingerprints them (sha256)
 * and writes _site/catalog.json (the list of everything published – games and websites – that the short links read), _site/404.html and _site/index.html (a small gallery).
 * One odd file never takes a whole page down: that file is left out and reported as a warning. A folder with no index.html is skipped. Nothing here stops the others. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ALLOWED = new Set(['.html', '.htm', '.js', '.mjs', '.css', '.json', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.mp3', '.ogg', '.wav', '.m4a', '.mp4', '.webm', '.glb', '.gltf', '.bin', '.obj', '.mtl', '.fbx', '.ttf', '.otf', '.woff', '.woff2', '.txt', '.md', '.wasm']);
const MAX_FILE = 50 * 1024 * 1024, MAX_GAME = 150 * 1024 * 1024, MAX_FILES = 2000;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugOk = (s) => /^[a-z0-9][a-z0-9._-]{0,48}$/.test(s) && !s.includes('..');

function walk(dir, base, out, problems) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name), rel = path.relative(base, full).split(path.sep).join('/');
    if (e.isSymbolicLink()) { problems.push('left out, links are not allowed: ' + rel); continue; }
    if (e.isDirectory()) { if (e.name.startsWith('.')) continue; walk(full, base, out, problems); continue; }
    if (!e.isFile()) continue;
    const ext = path.extname(e.name).toLowerCase(), st = fs.statSync(full);
    if (!ALLOWED.has(ext)) { problems.push('left out, file type not allowed: ' + rel); continue; }
    if (st.size > MAX_FILE) { problems.push('left out, larger than 50 MB: ' + rel); continue; }
    out.push({ full, rel, size: st.size });
  }
}
function build(gamesDir, outDir, sitesDir) {
  const report = { games: [], skipped: [], warnings: [] }, seenIds = new Map(), seenSlugs = new Map();
  fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
  /* the sites folder first: when an older version left a copy of a site in games/ too, the new one wins */
  const roots = [[sitesDir, 'site'], [gamesDir, 'game']].filter((r) => r[0] && fs.existsSync(r[0]));
  for (const [root, folderKind] of roots) {
    const slugs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort();
    for (const slug of slugs) {
      const dir = path.join(root, slug), problems = [], notes = [];
      if (!slugOk(slug)) { report.skipped.push({ slug, why: 'folder name must be lowercase letters, numbers, - _ .' }); continue; }
      if (seenSlugs.has(slug)) { report.skipped.push({ slug, why: 'the name is already used by ' + seenSlugs.get(slug) }); continue; }
      if (!fs.existsSync(path.join(dir, 'index.html'))) { report.skipped.push({ slug, why: 'no index.html' }); continue; }
      let meta = {}; try { meta = JSON.parse(fs.readFileSync(path.join(dir, 'vextra.json'), 'utf8')) || {}; } catch { notes.push('vextra.json is missing or not valid JSON – the folder name is used as the title'); }
      const files = []; walk(dir, dir, files, notes);   /* a bad file is left out (and reported); the page still goes online */
      if (files.length > MAX_FILES) problems.push('too many files (' + MAX_FILES + ' max)');
      const total = files.reduce((n, f) => n + f.size, 0); if (total > MAX_GAME) problems.push('larger than 150 MB');
      if (problems.length) { report.skipped.push({ slug, why: problems[0], problems }); continue; }
      for (const w of notes) report.warnings.push({ slug, why: w });
      seenSlugs.set(slug, root + '/' + slug);
      const hash = crypto.createHash('sha256');
      for (const f of files.sort((a, b) => a.rel.localeCompare(b.rel))) { const dest = path.join(outDir, slug, f.rel); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(f.full, dest); hash.update(f.rel).update(fs.readFileSync(f.full)); }
      let id = /^[a-z0-9]{8,16}$/.test(String(meta.id || '')) ? String(meta.id) : ''; if (id && seenIds.has(id)) { report.warnings.push({ slug, why: 'the id ' + id + ' is already used by ' + seenIds.get(id) + ' – a new one is made the next time you publish it' }); id = ''; } if (id) seenIds.set(id, slug);
      const tags = (Array.isArray(meta.tags) ? meta.tags : []).map((x) => String(x).trim().toLowerCase()).filter((x) => /^[a-z0-9][a-z0-9 _-]{0,23}$/.test(x)).slice(0, 8);
      const kind = meta.kind === 'site' ? 'site' : meta.kind === 'game' ? 'game' : folderKind;
      report.games.push({ slug, id, kind, title: String(meta.title || slug).trim().slice(0, 80), description: String(meta.description || '').trim().slice(0, 240), vextraUser: String(meta.vextraUser || '').trim().slice(0, 40), authorName: String(meta.authorName || '').trim().slice(0, 40), tags, version: /^[0-9A-Za-z.+-]{1,20}$/.test(String(meta.version || '')) ? String(meta.version) : '', created: Number(meta.created) || 0, updated: Number(meta.updated) || Date.now(), files: files.length, bytes: total, sha256: hash.digest('hex') });
    }
  }
  /* GitHub shows this for any address in the repository that does not exist, instead of its own plain 404 */
  fs.writeFileSync(path.join(outDir, '404.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Not found</title><style>body{font:16px/1.5 system-ui,sans-serif;background:#0f1218;color:#e6e9ef;margin:0;display:grid;place-items:center;min-height:100vh;text-align:center}main{max-width:460px;padding:28px}h1{margin:.2em 0;font-size:28px}p{color:#aab2c0}a{display:inline-block;margin:6px 4px;padding:10px 16px;border-radius:10px;background:#e8ebf5;color:#111;text-decoration:none;font-weight:600}a.o{background:transparent;color:#e6e9ef;border:1px solid #556}</style></head><body><main><div style="font-size:54px" aria-hidden="true">🎮</div><h1>Nothing here (404)</h1><p>This game or site is not published at this address. It may have been unpublished or renamed, or it was published just now and GitHub is still building it (about a minute).</p><p><a id="g" href="/">Browse this gallery</a><a class="o" href="https://xhiddenprojects.github.io/VExtraStudio/explore/">Explore on Vextra Studio</a></p></main><script>(function(){var s=location.pathname.split('/')[1];if(/\\.github\\.io$/.test(location.hostname)&&s&&s.indexOf('.')<0)document.getElementById('g').href='/'+s+'/';})();</script></body></html>`);
  fs.writeFileSync(path.join(outDir, 'catalog.json'), JSON.stringify({ generated: new Date().toISOString(), items: report.games }, null, 2));
  const cardsOf = (kind) => report.games.filter((g) => g.kind === kind).map((g) => `<a class="c" href="${esc(g.slug)}/"><b>${esc(g.title)}</b><span>${esc(g.description)}</span></a>`).join('');
  const section = (name, kind) => { const c = cardsOf(kind); return c ? `<h2>${name}</h2><div class="g">${c}</div>` : ''; };
  const body = section('Games', 'game') + section('Websites', 'site') || '<p>Nothing published yet.</p>';
  fs.writeFileSync(path.join(outDir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Games and websites</title><style>body{font:16px system-ui;background:#0f1218;color:#e6e9ef;margin:0}main{max-width:900px;margin:0 auto;padding:32px 18px}h2{margin:28px 0 12px}.g{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr))}.c{display:flex;flex-direction:column;gap:4px;padding:16px;border:1px solid #2a3350;border-radius:14px;background:#171c28;color:inherit;text-decoration:none}.c span{color:#9aa6bd;font-size:14px}</style></head><body><main><h1>Games and websites</h1>${body}</main></body></html>`);
  return report;
}
module.exports = { build, slugOk, ALLOWED };
if (require.main === module) {
  const r = build(process.argv[2] || 'games', process.argv[3] || '_site', process.argv[4] || 'sites');
  for (const g of r.games) console.log('ok      ' + g.slug + '  [' + g.kind + ', ' + g.files + ' files, ' + Math.round(g.bytes / 1024) + ' KB]' + (g.id ? '  id ' + g.id : ''));
  for (const w of r.warnings) console.log('warning ' + w.slug + ': ' + w.why);
  for (const s of r.skipped) console.log('skipped ' + s.slug + ': ' + s.why);
  console.log(r.games.length + ' page(s) built.');
}
