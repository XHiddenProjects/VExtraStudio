#!/usr/bin/env node
/* Puts every add-on file of the catalogue (dist-web/addons) on a GitHub release called "addons".
   GitHub counts each download of a release file, and the Add-ons page reads those numbers – that is where "Downloads" comes from.
   • Files are named <id>-<version>.<js|json>, so a new version is a new file and the old count is kept.
   • A file is uploaded only when it is missing or its size changed (re-uploading a file would reset its count).
   • The release is a pre-release and never "latest", so the app's normal update check and download links are not touched.
   Needs the GitHub CLI (`gh`) and GH_TOKEN with contents: write. Any failure only prints a warning: the website is still published, the counts just stop updating.
   Usage: node scripts/sync-addon-assets.js [dist-web/addons] */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const dir = path.resolve(process.argv[2] || 'dist-web/addons'), repo = process.env.GITHUB_REPOSITORY || '', TAG = 'addons';
const gh = (args, opt) => cp.execFileSync('gh', args, Object.assign({ encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }, opt || {}));
function main() {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('GITHUB_REPOSITORY is not set');
  const cat = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')), items = cat.items || [];
  let assets = null;
  try { assets = JSON.parse(gh(['release', 'view', TAG, '--repo', repo, '--json', 'assets']).trim()).assets; } catch (e) { /* no release yet */ }
  if (!assets) {
    gh(['release', 'create', TAG, '--repo', repo, '--prerelease', '--latest=false', '--title', 'Add-on downloads', '--notes', 'Plugin and theme files offered on the website\'s Add-ons page. GitHub counts the downloads of these files. Nothing here is a Vextra Studio release.']);
    assets = []; console.log('[addons] created the "' + TAG + '" release');
  }
  const have = new Map(assets.map((a) => [a.name, a.size])); let up = 0, same = 0;
  for (const it of items) {
    const f = path.join(dir, 'files', it.file), size = fs.statSync(f).size;
    if (have.get(it.file) === size) { same++; continue; }
    gh(['release', 'upload', TAG, f, '--repo', repo, '--clobber']); up++; console.log('[addons] uploaded ' + it.file + (have.has(it.file) ? ' (changed – its count starts again; bump the version to keep it)' : ''));
  }
  console.log('[addons] ' + up + ' uploaded, ' + same + ' already there');
}
try { main(); } catch (e) { const m = String((e && e.stderr) || e.message || e).trim().split('\n')[0].slice(0, 300); console.log('::warning title=Add-on download counts not updated::' + m); }
