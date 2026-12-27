#!/usr/bin/env node
/* Vextra – builds the GitHub Pages site for a repository of games (run by the workflow that Vextra Studio puts into your repo).
 *   node tools/build-games.js [gamesDir=games] [outDir=_site]
 * Each game lives in games/<slug>/ with index.html (the exported game) and vextra.json ({ title, vextraUser, description, created }).
 * It checks every game (allowed file types, sizes, no links out of the folder), copies the good ones into _site/<slug>/, fingerprints them (sha256)
 * and writes _site/games.json (the catalogue) and _site/index.html (a small gallery). A bad game is skipped and reported; it never stops the others. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ALLOWED = new Set(['.html', '.htm', '.js', '.mjs', '.css', '.json', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.mp3', '.ogg', '.wav', '.m4a', '.mp4', '.webm', '.glb', '.gltf', '.bin', '.obj', '.mtl', '.fbx', '.ttf', '.otf', '.woff', '.woff2', '.txt', '.md', '.wasm']);
const MAX_FILE = 50 * 1024 * 1024, MAX_GAME = 150 * 1024 * 1024, MAX_FILES = 2000;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugOk = (s) => /^[a-z0-9][a-z0-9._-]{0,48}$/.test(s) && !s.includes('..');

function walk(dir, base, out, problems) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name), rel = path.relative(base, full).split(path.sep).join('/');
    if (e.isSymbolicLink()) { problems.push('link not allowed: ' + rel); continue; }
    if (e.isDirectory()) { if (e.name.startsWith('.')) continue; walk(full, base, out, problems); continue; }
    if (!e.isFile()) continue;
    const ext = path.extname(e.name).toLowerCase(), st = fs.statSync(full);
    if (!ALLOWED.has(ext)) { problems.push('file type not allowed: ' + rel); continue; }
    if (st.size > MAX_FILE) { problems.push('file too large (50 MB max): ' + rel); continue; }
    out.push({ full, rel, size: st.size });
  }
}
function build(gamesDir, outDir) {
  const report = { games: [], skipped: [], warnings: [] }, seenIds = new Map();
  fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
  const slugs = fs.existsSync(gamesDir) ? fs.readdirSync(gamesDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort() : [];
  for (const slug of slugs) {
    const dir = path.join(gamesDir, slug), problems = [];
    if (!slugOk(slug)) { report.skipped.push({ slug, why: 'folder name must be lowercase letters, numbers, - _ .' }); continue; }
    if (!fs.existsSync(path.join(dir, 'index.html'))) { report.skipped.push({ slug, why: 'no index.html' }); continue; }
    let meta = {}; try { meta = JSON.parse(fs.readFileSync(path.join(dir, 'vextra.json'), 'utf8')) || {}; } catch { problems.push('vextra.json is missing or not valid JSON'); }
    const files = []; walk(dir, dir, files, problems);
    if (files.length > MAX_FILES) problems.push('too many files (' + MAX_FILES + ' max)');
    const total = files.reduce((n, f) => n + f.size, 0); if (total > MAX_GAME) problems.push('game is larger than 150 MB');
    if (problems.length) { report.skipped.push({ slug, why: problems[0], problems }); continue; }
    const hash = crypto.createHash('sha256');
    for (const f of files.sort((a, b) => a.rel.localeCompare(b.rel))) { const dest = path.join(outDir, slug, f.rel); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(f.full, dest); hash.update(f.rel).update(fs.readFileSync(f.full)); }
    let id = /^[a-z0-9]{8,16}$/.test(String(meta.id || '')) ? String(meta.id) : ''; if (id && seenIds.has(id)) { report.warnings.push({ slug, why: 'the id ' + id + ' is already used by ' + seenIds.get(id) + ' – a new one is made the next time you publish it' }); id = ''; } if (id) seenIds.set(id, slug);
    const tags = (Array.isArray(meta.tags) ? meta.tags : []).map((x) => String(x).trim().toLowerCase()).filter((x) => /^[a-z0-9][a-z0-9 _-]{0,23}$/.test(x)).slice(0, 8);
    report.games.push({ slug, id, kind: meta.kind === 'site' ? 'site' : 'game', title: String(meta.title || slug).trim().slice(0, 80), description: String(meta.description || '').trim().slice(0, 240), vextraUser: String(meta.vextraUser || '').trim().slice(0, 40), authorName: String(meta.authorName || '').trim().slice(0, 40), tags, version: /^[0-9A-Za-z.+-]{1,20}$/.test(String(meta.version || '')) ? String(meta.version) : '', created: Number(meta.created) || 0, updated: Number(meta.updated) || Date.now(), files: files.length, bytes: total, sha256: hash.digest('hex') });
  }
  /* GitHub shows this for any address in the repository that does not exist, instead of its own plain 404 */
  fs.writeFileSync(path.join(outDir, '404.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Not found</title><style>body{font:16px/1.5 system-ui,sans-serif;background:#0f1218;color:#e6e9ef;margin:0;display:grid;place-items:center;min-height:100vh;text-align:center}main{max-width:460px;padding:28px}h1{margin:.2em 0;font-size:28px}p{color:#aab2c0}a{display:inline-block;margin:6px 4px;padding:10px 16px;border-radius:10px;background:#e8ebf5;color:#111;text-decoration:none;font-weight:600}a.o{background:transparent;color:#e6e9ef;border:1px solid #556}</style></head><body><main><div style="font-size:54px" aria-hidden="true">🎮</div><h1>Nothing here (404)</h1><p>This game or site is not published at this address. It may have been unpublished or renamed, or it was published just now and GitHub is still building it (about a minute).</p><p><a id="g" href="/">Browse this gallery</a><a class="o" href="https://xhiddenprojects.github.io/VExtraStudio/explore/">Explore on Vextra Studio</a></p></main><script>(function(){var s=location.pathname.split('/')[1];if(/\\.github\\.io$/.test(location.hostname)&&s&&s.indexOf('.')<0)document.getElementById('g').href='/'+s+'/';})();</script></body></html>`);
  fs.writeFileSync(path.join(outDir, 'games.json'), JSON.stringify({ generated: new Date().toISOString(), games: report.games }, null, 2));
  const cards = report.games.map((g) => `<a class="c" href="${esc(g.slug)}/"><b>${esc(g.title)}</b><span>${esc(g.description)}</span></a>`).join('') || '<p>No games yet.</p>';
  fs.writeFileSync(path.join(outDir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Games</title><style>body{font:16px system-ui;background:#0f1218;color:#e6e9ef;margin:0}main{max-width:900px;margin:0 auto;padding:32px 18px}.g{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr))}.c{display:flex;flex-direction:column;gap:4px;padding:16px;border:1px solid #2a3350;border-radius:14px;background:#171c28;color:inherit;text-decoration:none}.c span{color:#9aa6bd;font-size:14px}</style></head><body><main><h1>Games</h1><div class="g">${cards}</div></main></body></html>`);
  return report;
}
module.exports = { build, slugOk, ALLOWED };
if (require.main === module) {
  const r = build(process.argv[2] || 'games', process.argv[3] || '_site');
  for (const g of r.games) console.log('ok      ' + g.slug + '  (' + g.files + ' files, ' + Math.round(g.bytes / 1024) + ' KB)');
  for (const w of r.warnings) console.log('warning ' + w.slug + ': ' + w.why);
  for (const s of r.skipped) console.log('skipped ' + s.slug + ': ' + s.why);
  console.log(r.games.length + ' game(s) built.');
}
