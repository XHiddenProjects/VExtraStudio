#!/usr/bin/env node
/* Builds the Vextra website (home with a Download section, Explore, Account) for GitHub Pages (or any static host).
   It is the normal browser build (renderer/ + renderer/vendor) plus:
     • __ext/plugins and __ext/themes – what `npm run web` serves on the fly (the built-in plugins and themes), written as files
     • a small "demo" bar (demo.js) that explains what is different from the desktop app
     • .nojekyll so GitHub Pages serves every file as it is
   Every path in the app is relative, so the site works under https://user.github.io/repo/ as well as on a custom domain.
   Usage: node scripts/build-web.js [--out dist-web] */
const fs = require('fs'), path = require('path'), cp = require('child_process');
/** every plugin / theme lives in its own folder (plugins/<id>/<id>.js); files directly in the folder still work */
function addonFiles(d, want) { const out = []; if (!require('fs').existsSync(d)) return out; const fs = require('fs'), path = require('path'); for (const e of fs.readdirSync(d, { withFileTypes: true })) { const rels = e.isDirectory() ? fs.readdirSync(path.join(d, e.name)).map((f) => path.join(e.name, f)) : [e.name]; for (const rel of rels) { const f = path.basename(rel); if (f.endsWith(want) && !f.startsWith('.') && fs.statSync(path.join(d, rel)).isFile()) out.push({ file: f, content: fs.readFileSync(path.join(d, rel), 'utf8') }); } } return out.sort((a, b) => (a.file < b.file ? -1 : 1)); }
const root = path.join(__dirname, '..'), src = path.join(root, 'renderer');
const oi = process.argv.indexOf('--out'), out = path.resolve(root, oi > 0 ? process.argv[oi + 1] : 'dist-web');
if (out === root || out === src || !out.startsWith(root)) { console.error('--out must be a folder inside the project (not the project itself)'); process.exit(1); }
if (!fs.existsSync(path.join(src, 'vendor', 'three'))) { console.log('[web] renderer/vendor is missing – running scripts/vendor.js'); cp.execFileSync(process.execPath, [path.join(__dirname, 'vendor.js')], { stdio: 'inherit' }); }

fs.rmSync(out, { recursive: true, force: true });
const app = path.join(out, 'studio');   /* the website is the main page; the Studio lives under /studio/ */
fs.mkdirSync(out, { recursive: true });
const version = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
const withStudio = process.argv.includes('--with-studio');   /* the website no longer ships the editor; --with-studio adds it under /studio/ for people who self-host the live demo */
if (withStudio) fs.cpSync(src, app, { recursive: true });
fs.copyFileSync(path.join(src, 'icon-192.png'), path.join(out, 'icon.png'));

if (withStudio) {
for (const kind of ['plugins', 'themes']) {
  const d = path.join(root, kind); fs.mkdirSync(path.join(app, '__ext'), { recursive: true });
  const list = addonFiles(d, kind === 'plugins' ? '.js' : '.json');
  fs.writeFileSync(path.join(app, '__ext', kind), JSON.stringify(list));
}

const repo = process.env.GITHUB_REPOSITORY || '';
const demo = `/* Live demo bar – added by scripts/build-web.js (not part of the desktop app). */
(function () {
  window.__VX_DEMO = true;
  try { if (sessionStorage.getItem('vx-demo-bar') === 'x') return; } catch (e) { /* storage blocked */ }
  var css = document.createElement('style');
  css.textContent = '.vx-demo{position:fixed;z-index:99999;left:50%;bottom:12px;transform:translateX(-50%);max-width:min(860px,calc(100vw - 24px));display:flex;gap:10px;align-items:center;padding:8px 12px;border-radius:10px;background:#1f2430;color:#e8ecf4;border:1px solid #3a4256;font:13px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px #0008}.vx-demo b{color:#ffb347}.vx-demo a{color:#7cc4ff}.vx-demo button{all:unset;cursor:pointer;padding:2px 8px;border-radius:6px;color:#aab}.vx-demo button:hover{background:#ffffff18}';
  document.head.appendChild(css);
  var bar = document.createElement('div'); bar.className = 'vx-demo';
  bar.innerHTML = '<span><b>Live demo</b> v${version} – runs entirely in your browser; projects stay in this browser only. Accounts, collaboration, publishing and local files need the <a target="_blank" rel="noopener" href="${repo ? 'https://github.com/' + repo + '/releases/latest' : '#'}">desktop app</a>.</span><button title="Hide" aria-label="Hide">✕</button>';
  bar.querySelector('button').onclick = function () { bar.remove(); try { sessionStorage.setItem('vx-demo-bar', 'x'); } catch (e) { /* ignore */ } };
  document.body.appendChild(bar);
})();
`;
fs.writeFileSync(path.join(app, 'demo.js'), demo);
const idx = path.join(app, 'index.html'); let html = fs.readFileSync(idx, 'utf8');
if (!html.includes('</body>')) { console.error('[web] index.html has no </body>'); process.exit(1); }
if (!/<head[^>]*>/i.test(html)) { console.error('[web] index.html has no <head>'); process.exit(1); }
html = html.replace(/<head[^>]*>/i, (m) => m + '\n<script>window.__VX_DEMO = true;</script>\n<script src="gate.js"></script>').replace('</body>', '<script src="demo.js"></script>\n</body>');
fs.writeFileSync(idx, html);

}

/* the main website (site/) + its settings. VEXTRA_SERVER_URL = the Vextra server that handles accounts and sharing (empty = no accounts). */
/* The three pages are kept under site/pages/ with DIFFERENT file names (home.html, explore.html, account.html) and placed here as index.html files. When all three were called index.html in different folders, copying or unzipping the project on some systems flattened them and the last one (Explore) replaced the home page. Anything else called index.html / explore / account directly in site/ is an old leftover and is ignored. */
fs.cpSync(path.join(root, 'site'), out, { recursive: true, filter: (src) => { const r = path.relative(path.join(root, 'site'), src).split(path.sep); return !(r[0] === 'pages' || (r.length === 1 && r[0] === 'index.html') || r[0] === 'explore' || r[0] === 'account' || r[0] === 'play'); } });
const PAGES = { 'home.html': 'index.html', 'explore.html': 'explore/index.html', 'account.html': 'account/index.html', 'play.html': 'play/index.html', 'addons.html': 'addons/index.html' };
for (const [from, to] of Object.entries(PAGES)) {
  const src = path.join(root, 'site', 'pages', from); let t; try { t = fs.readFileSync(src, 'utf8'); } catch { console.error('[web] missing site/pages/' + from); process.exit(1); }
  const depth = to.split('/').length - 1, okAssets = depth === 0 ? /src="site\.js"/.test(t) && /href="site\.css"/.test(t) : /src="\.\.\/site\.js"/.test(t) && /href="\.\.\/site\.css"/.test(t);
  if (!okAssets) { console.error('[web] site/pages/' + from + ' does not load site.js / site.css from the right folder for ' + to); process.exit(1); }
  fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.writeFileSync(path.join(out, to), t);
}
/* the Add-ons catalogue: plugins/ and themes/ → addons/index.json (+ files, icons, previews) */
try { const r = require('./build-addons.js').build({ out: path.join(out, 'addons') }); console.log('[web] add-ons: ' + r.catalog.items.length + ' (' + r.warnings.length + ' warnings)'); } catch (e) { console.error('[web] add-ons catalogue failed: ' + e.message); process.exit(1); }
let serverUrl = String(process.env.VEXTRA_SERVER_URL || '').trim().replace(/\/+$/, '');
if (serverUrl && !/^https?:\/\/[^\s"'<>]+$/i.test(serverUrl)) { console.error('[web] VEXTRA_SERVER_URL must be an http(s) address'); process.exit(1); }
/* plain http is only kept for this computer (http://localhost:8787: you run `npm run server` yourself and use the site on the same machine). Any other http address is ignored. */
const local = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(serverUrl);
if (serverUrl && process.env.CI && !/^https:\/\//i.test(serverUrl)) {
  if (local) console.log('::notice title=Server address is this computer::VEXTRA_SERVER_URL is ' + serverUrl + '. The website will only reach a server that runs on the SAME computer as the visitor (yours, with `npm run server` running). For other people use a public https address.');
  else { console.log('::warning title=Server address ignored::VEXTRA_SERVER_URL (' + serverUrl.slice(0, 60) + ') is not a public https address, so the website is built without it.'); serverUrl = ''; }
}
const siteVersion = (() => { try { return fs.readFileSync(path.join(root, 'WEBSITE_VERSION'), 'utf8').trim() || version; } catch { return version; } })();
fs.writeFileSync(path.join(out, 'site-config.json'), JSON.stringify({ serverUrl, requireLogin: /^(1|true|yes)$/i.test(process.env.VEXTRA_REQUIRE_LOGIN || ''), name: 'Vextra Studio', version, siteVersion }, null, 2));
if (withStudio) {
/* gate.js runs first in the Studio: it fixes the server for this site (everybody uses the same one, so accounts work on the web and the desktop)
   and (optionally) sends signed-out visitors to the account page. The address is not written into the user's settings. */
fs.writeFileSync(path.join(app, 'gate.js'), `(function(){try{var x=new XMLHttpRequest();x.open('GET','../site-config.json',false);x.send();if(x.status!==200)return;var c=JSON.parse(x.responseText);if(!c.serverUrl)return;
window.__VX_MANAGED={serverUrl:c.serverUrl};
if(c.requireLogin){var k='vx-secret-cloudToken:'+String(c.serverUrl).replace(/\\/+$/,'');var t=null;try{t=localStorage.getItem(k);}catch(e){}if(!t)location.replace('../account/?next=studio/');}}catch(e){}})();\n`);
}
fs.writeFileSync(path.join(out, '.nojekyll'), '');

const size = (p) => fs.readdirSync(p, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(p, e.name)) : fs.statSync(path.join(p, e.name)).size), 0);
console.log(`[web] built ${path.relative(root, out)}/  (${(size(out) / 1e6).toFixed(1)} MB, v${version})`);
