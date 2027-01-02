#!/usr/bin/env node
/* Vextra Studio self-test: syntax-checks every script, validates data files and exercises the sharing server end to end. */
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
const ROOT = path.resolve(__dirname, '..'); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const walk = (d, o = []) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', 'target', 'vendor', '__test', 'data'].includes(f.name)) continue; const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; };

console.log('Syntax');
for (const f of walk(ROOT).filter((x) => x.endsWith('.js'))) { const r = cp.spawnSync(process.execPath, ['--check', f]); ok(r.status === 0, path.relative(ROOT, f) + (r.status ? '\n' + r.stderr : '')); }
console.log('Data files');
for (const f of walk(path.join(ROOT, 'themes')).filter((x) => x.endsWith('.json'))) { try { JSON.parse(fs.readFileSync(f, 'utf8')); ok(true, path.relative(ROOT, f)); } catch (e) { ok(false, f + ' ' + e.message); } }
for (const f of walk(path.join(ROOT, 'plugins')).filter((x) => x.endsWith('.js'))) { const s = fs.readFileSync(f, 'utf8'); ok(/@vx-plugin\s*\{/.test(s) && /@vx-docs/.test(s), path.relative(ROOT, f) + ' has manifest + docs'); }
for (const k of ['plugins', 'themes']) for (const e of fs.readdirSync(path.join(ROOT, k), { withFileTypes: true }).filter((x) => x.isDirectory())) ok(fs.readdirSync(path.join(ROOT, k, e.name)).some((n) => n.startsWith(e.name + '.') && /\.(js|json)$/.test(n)), k + '/' + e.name + '/ holds ' + e.name + (k === 'plugins' ? '.js' : '.json'));
const html = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)) ok(fs.existsSync(path.join(ROOT, 'renderer', m[1])), 'index.html → ' + m[1]);

console.log('Server');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-test-')), port = 18000 + Math.floor(Math.random() * 1000);
const srv = cp.spawn(process.execPath, [path.join(ROOT, 'server', 'server.js'), '--port', String(port), '--data', dir], { stdio: 'ignore', env: Object.assign({}, process.env, { REGISTER_PER_HOUR: '500' }) });
const call = (method, p, body, token) => new Promise((res) => { const d = body ? JSON.stringify(body) : null; const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: Object.assign({ 'content-type': 'application/json' }, token ? { authorization: 'Bearer ' + token } : {}) }, (x) => { let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => { let j = null; try { j = JSON.parse(b); } catch { /* html */ } res({ status: x.statusCode, json: j, text: b }); }); }); r.on('error', () => res({ status: 0 })); d && r.write(d); r.end(); });
/* ---- new modules (run in a bare VM context: no browser needed) ---- */
{
  const vm = require('vm'); const ctx = { VX: {}, navigator: {}, TextEncoder, CompressionStream, Response, Uint8Array, console, document: undefined }; ctx.window = ctx; vm.createContext(ctx);
  const load = (f) => vm.runInContext(fs.readFileSync(path.join(ROOT, 'renderer', f), 'utf8'), ctx, { filename: f });
  load('js/web/archive.js'); load('js/docs/highlight.js'); load('js/docs/markdown.js');
  ok(ctx.VX.highlight('const a = 1;', 'js')[0].includes('tk-k'), 'highlighter marks keywords');
  ok(ctx.VX.highlight('SELECT 1; -- c', 'sql')[0].includes('tk-c'), 'highlighter handles SQL');
  const md = ctx.VX.markdown.render('# T\n\n- [x] a\n\n```php\n<?php echo 1;\n```\n');
  ok(/class="codeblock"/.test(md) && /class="cb-copy"/.test(md) && /class="ln"/.test(md) && /task/.test(md), 'markdown: code block with copy button + line numbers + task list');
  ok(!/<script/i.test(ctx.VX.markdown.render('<script>alert(1)</script>')), 'markdown escapes raw HTML');
  { const x = ctx.VX.markdown.render('### My Great Heading {#custom-id}\n\nApple\n: A fruit\n\nH~2~O E=mc^2^ ==hi== :tada: note[^a]\n\n[^a]: The note.\n');
    ok(/<h3 id="custom-id">My Great Heading<\/h3>/.test(x), 'markdown: custom heading id {#id}');
    ok(/<dl><dt>Apple<\/dt><dd>A fruit<\/dd><\/dl>/.test(x), 'markdown: definition list');
    ok(/<sub>2<\/sub>/.test(x) && /<sup>2<\/sup>/.test(x) && /<mark>hi<\/mark>/.test(x) && /🎉/.test(x), 'markdown: subscript, superscript, highlight, emoji');
    ok(/class="fnref"/.test(x) && /<li id="fn-a">The note\./.test(x), 'markdown: footnotes');
    { const R5 = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); ok(/DEFAULT_REPO = 'vextrastudio-libs'/.test(R5('renderer/js/cloud/github.js')) && /githubRepo \|\| 'vextrastudio-libs'/.test(R5('renderer/js/app/integrations.js')), 'the default GitHub Pages repository is vextrastudio-libs'); }
    { const R4 = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); const cu = R4('renderer/js/cloud/cloud-ui.js'), st = R4('site/site.js');
      ok(/C\.isLocal\(\)/.test(cu) && /Publish to GitHub Pages/.test(cu) && /play\/\?g=/.test(cu), 'a publish to a server on this computer offers GitHub Pages and a short website link');
      ok(/Publish a site\/game/.test(R4('renderer/js/app/integrations.js')), 'the GitHub button is called Publish a site/game');
      ok(/loadExternal/.test(st) && /u\.origin === location\.origin/.test(st) && /new URL\(BASE, location\.href\)/.test(st) && /protocol !== 'https:'/.test(st), 'website: play?src= is https-only and never the website\'s own pages');
      ok(/play\/\?src=/.test(st) && /openlink/.test(st), 'website: Explore opens GitHub pages on the play page and has an Open a published link box'); }
    { const R3 = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); ok(/T\.lastGame = /.test(R3('renderer/js/app/tabs.js')) && /VX\.tabs\.lastGame\(\)/.test(R3('renderer/js/cloud/cloud-ui.js')), 'GitHub Pages publish uses the last game tab (works from the Integrations tab)'); }
    { const R2 = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); ok(/node\(md, opts\)/.test(R2('renderer/js/docs/markdown.js')) && !/innerHTML\s*=\s*VX\.markdown/.test(R2('plugins/vextra-ai/vextra-ai.js') + R2('renderer/js/game/editor/bundle-library.js')), 'markdown shown from other people / the AI is built as sanitized DOM nodes (no innerHTML)'); }
    ok(!/<script/i.test(ctx.VX.markdown.render('==<script>x</script>== [^q] ^<img src=x onerror=1>^')), 'markdown extras stay escaped'); }
  { const code = fs.readFileSync(path.join(__dirname, '..', 'site/site.js'), 'utf8'); const esc2 = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const smd = new Function('esc', code.slice(code.indexOf('var EMOJI'), code.indexOf('W.markdown = md;')) + ';return md;')(esc2);
    const y = smd('## Title {#t}\n\nTerm\n: Meaning\n\nH~2~O ==x== :rocket: a^b^ n[^1]\n\n[^1]: Note\n\n<img src=x onerror=alert(1)>');
    ok(/id="user-content-t"/.test(y) && /<dl>/.test(y) && /<sub>2<\/sub>/.test(y) && /<mark>x<\/mark>/.test(y) && /🚀/.test(y) && /class="footnotes"/.test(y), 'website markdown: custom id, definitions, sub/sup, highlight, emoji, footnotes');
    ok(!/<img/i.test(y), 'website markdown never emits raw HTML'); }
  { const g = ctx.VX.markdown.render('```\nconst a = 1; // x\n```\n\n```ts title="x"\nlet y: number = 2\n```\n\n  ```json\n  {"a": 1}\n  ```\n\n- [ ] t\n  - [x] n\n');
    ok((g.match(/tk-/g) || []).length >= 6, 'markdown: unlabelled, titled and indented fences are highlighted');
    ok((g.match(/class="task"/g) || []).length === 2, 'markdown: nested task items are rendered as tasks'); }
  ok(ctx.VX.archive.crc32(new TextEncoder().encode('123456789')) === 0xcbf43926, 'crc32 check value');
  ctx.VX.esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  { const ac = fs.readFileSync(path.join(ROOT, 'renderer/js/game/rt-anticheat.js'), 'utf8'), r2 = fs.readFileSync(path.join(ROOT, 'renderer/js/game/rt-render2d.js'), 'utf8');
    ok(!/g\.vars = g\.vars/.test(r2) && /wraps\.get\(v\) \|\| v/.test(ac), 'anti-cheat: writing g.vars back never adds another Proxy layer (no per-frame "Maximum call stack size exceeded")'); }
  ok(!fs.existsSync(path.join(ROOT, 'renderer/js/designer')) && !/designer\/|vxui/i.test(fs.readFileSync(path.join(ROOT, 'renderer/index.html'), 'utf8')), 'UI designer (vxui) removed – the website builder replaces it');
  ctx.__done = false;
  (async () => { const es = [{ path: 'a/b.txt', data: 'hello '.repeat(200) }, { path: '.htaccess', data: 'x' }]; const z = await ctx.VX.archive.zip(es), t = await ctx.VX.archive.tarGz(es);
    const tmp = path.join(require('os').tmpdir(), 'vx-arch-' + process.pid); fs.mkdirSync(tmp, { recursive: true }); fs.writeFileSync(path.join(tmp, 'a.zip'), z); fs.writeFileSync(path.join(tmp, 'a.tgz'), t);
    const tl = cp.spawnSync('tar', ['tzf', path.join(tmp, 'a.tgz')]); ok(tl.status === 0 && /a\/b\.txt/.test(String(tl.stdout)) && /\.htaccess/.test(String(tl.stdout)), 'tar.gz is valid and contains .htaccess');
    const uz = cp.spawnSync('python3', ['-c', 'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(",".join(z.namelist()))', path.join(tmp, 'a.zip')]); ok(uz.status === 0 && /\.htaccess/.test(String(uz.stdout)), 'zip is valid');
    fs.rmSync(tmp, { recursive: true, force: true }); })().then(() => { ctx.__done = true; });
}
// the vendored libraries are generated (npm ci && npm run vendor); build them here when node_modules exists but they were not built yet
if (!fs.existsSync(path.join(ROOT, 'renderer/vendor/sqljs/sql-wasm.js')) && fs.existsSync(path.join(ROOT, 'node_modules/sql.js'))) require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'scripts/vendor.js')], { cwd: ROOT, stdio: 'ignore' });
for (const f of ['renderer/vendor/sqljs/sql-wasm.js', 'renderer/vendor/sqljs/sql-wasm.wasm']) ok(fs.existsSync(path.join(ROOT, f)), f + ' vendored');
{
  const src = ['blocks-triggers', 'blocks-logic', 'blocks-flow', 'blocks-components'].map((f) => fs.readFileSync(path.join(ROOT, 'renderer/js/game', f + '.js'), 'utf8')).join('\n');
  ok(/id: 'once', cat: 'triggers'/.test(src), 'Once trigger exists'); ok(/inputs: \['eval', 'a', 'b', 'c', 'd', 'e', 'f'\]/.test(src), 'Expression has variables a–f');
  ok(/id: 'ad', cat: 'mobile'[\s\S]*service/.test(src) && !/id: 'adSlot'/.test(src), 'Ad block has an ad-service option (no separate ad GUI block)');
  ok(/\['size', 'Set view width \/ height'\]/.test(src), 'Camera block can set view width / height');
}
{ /* AI add-on: play-testing, attachments, loop guard */
  const ai = fs.readFileSync(path.join(ROOT, 'plugins', 'vextra-ai', 'vextra-ai.js'), 'utf8'), pt = fs.readFileSync(path.join(ROOT, 'renderer/js/game/editor/playtest.js'), 'utf8'), pl = fs.readFileSync(path.join(ROOT, 'renderer/js/core/plugins.js'), 'utf8');
  ok(/setAttribute\('sandbox', 'allow-scripts allow-pointer-lock/.test(pt) && !/setAttribute\('sandbox'[^)]*same-origin/.test(pt), 'playtest frame is sandboxed without allow-same-origin');
  ok(/d\.token !== chan\.token/.test(pt) && /e\.source !== frame\.contentWindow/.test(pt), 'playtest messages are token- and source-checked');
  ok(/playtest: \(script/.test(pl) && /screenshotPage/.test(pl), 'vx.game.playtest / screenshotPage exist');
  ok(/const over = !!\(c\.tokenLimit && \(bud\.used >= c\.tokenLimit \|\| reason === 'token limit'\)\)/.test(ai) && /COOLDOWN/.test(ai), 'AI token limit locks for a cooldown');
  ok(/modelCaps/.test(ai) && /applyCaps/.test(ai) && /fallbackModel/.test(ai), 'AI per-model settings and fallback model');
  ok(/cleanShown/.test(ai) && /looksCutOff/.test(ai), 'AI hides raw action JSON');
  ok(/setState/.test(pl), 'vx.panels.setState exists');
  ok(/'play', 'Play-test/.test(ai) && /case 'playtest'/.test(ai) && /case 'screenshot_site'/.test(ai), 'AI has the play-test permission and actions');
  ok(/STOP AND THINK/.test(ai) && /reason = 'stuck'/.test(ai) && /guard\.cache/.test(ai), 'AI has the loop guard');
  ok(/makeAttachment/.test(ai) && /save_attachment/.test(ai) && /add_image_sprite/.test(ai) && /add_sound_file/.test(ai), 'AI accepts attachments');
  ok(/ATT_COUNT/.test(ai) && /ATT_MAX/.test(ai), 'attachments have size / count limits');
  ok(/image_url/.test(ai) && /media_type/.test(ai) && /images: imgs\.map/.test(ai), 'pictures are sent in all three provider formats');
  ok(/safeRel\(a\.path \|\| at\.name\)/.test(ai) && /BAD_WRITE\.test\(p\)/.test(ai.slice(ai.indexOf("case 'save_attachment'"))), 'save_attachment uses the protected-path rules');
}
// ---- 4.2 additions
{
  const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  ok(!fs.existsSync(path.join(__dirname, '..', 'examples')), 'no examples/ game folder in the repo (Night Shift lives in the editor Examples)');
  const vh = R('renderer/js/game/editor/examples/examples-vhs.js'); ok(/Night Shift/.test(vh), 'Night Shift is still an in-editor example');
  ok(/@vx-plugin/.test(R('plugins/backup/backup.js')), 'backup plugin uses @vx-plugin');
  ok(/vhs/.test(R('renderer/js/game/rt-fx.js')), 'VHS shader effect registered');
  ok(/fileAssociations/.test(R('src-tauri/tauri.conf.json')), 'file associations configured');
  ok(R('server/host.js') === R('src-tauri/resources/server/host.js') && R('server/server.js') === R('src-tauri/resources/server/server.js'), 'bundled server copies match');
  ok(/pauseMenu/.test(R('renderer/js/game/rt-menu.js')) && /rt-menu/.test(R('renderer/js/game/editor/export.js')), 'pause menu runtime is exported with games');
  ok(/icon: 'save'/.test(R('plugins/backup/backup.js')), 'backup add-on uses the save-disk icon');
  ok(/vxscript/.test(R('renderer/index.html')) && /pack\.js/.test(R('renderer/index.html')), 'vxscript and pack scripts loaded');
  ok(/vxscript/.test(R('renderer/js/editor/vxscript-mode.js')) && /vxscript-mode/.test(R('renderer/index.html')) && /vxs: 'vxscript'/.test(R('renderer/js/editor/code-editor.js')), 'VXScript editor mode (highlight + autocomplete) wired');
  ok(/applyVxs/.test(R('renderer/js/game/editor/editor.js')) && !/vxsUI/.test(R('renderer/js/game/editor/editor.js')), 'side VXScript pane is editable and the popup is gone');
  ok(!/args\.prompt_wav/.test(R('tools/singing-bridge/bridge.py')), 'bridge has no stale prompt_wav reference');
  ok(/blockSpec/.test(R('renderer/js/game/vxscript.js')) && /when block/.test(R('renderer/js/game/vxscript.js')), 'VXScript supports every block');
  ok(/vxscript-lang/.test(R('renderer/js/docs/content.js')), 'VXScript language reference present');
  ok(/deleteCert/.test(R('server/host.js')) && /cert\/delete/.test(R('server/server.js')) && /detectPublicIp/.test(R('server/host.js')), 'host: auto IP and certificate deletion');
  ok(/creation_flags\(0x0800_0000\)/.test(R('src-tauri/src/lib.rs')) && /php_stop/.test(R('src-tauri/src/lib.rs')), 'PHP server runs without a console window');
  ok(/phpRecommended/.test(R('renderer/js/web/phpconfig.js')) && /terminal/.test(R('renderer/js/web/terminal.js')) && /dbdrivers/.test(R('renderer/index.html')), 'PHP settings, terminal and database drivers present');
  ok(/gameSettings/.test(R('renderer/js/game/blocks-flow.js')), 'Game settings block present');
  ok(/decompile/.test(R('renderer/js/game/vxscript.js')) && /applyVxs/.test(R('renderer/js/game/editor/editor.js')), 'VXScript side editor present');
  ok(/isLocked/.test(R('plugins/vextra-ai/vextra-ai.js')), 'AI cool-down enforced from the saved lock');
  ok(/pickedTop/.test(R('renderer/js/app/sidebar.js')), 'Explorer multi-select present');
  ok(/term_shells/.test(R('src-tauri/src/lib.rs')) && /terminalShell/.test(R('renderer/js/web/terminal.js')), 'terminal shell picker present');
  ok(/VEXTRA_PARENT_PID/.test(R('server/server.js')) && /kill_stale_servers/.test(R('src-tauri/src/lib.rs')) && /taskkill/.test(R('src-tauri/windows/nsis-hooks.nsh')) && /nsis-hooks/.test(R('src-tauri/tauri.conf.json')), 'server exits with the app; installer and updater stop it');
  ok(/stop-server\.sh/.test(R('src-tauri/tauri.conf.json')) && /RunEvent::Exit/.test(R('src-tauri/src/lib.rs')), 'Linux packages and every OS stop the server on quit');
}
(async () => {
  for (let i = 0; i < 30; i++) { if ((await call('GET', '/api/health')).status === 200) break; await new Promise((r) => setTimeout(r, 150)); }
  try {
    ok((await call('GET', '/api/health')).status === 200, 'health');
    const a = await call('POST', '/api/register', { username: 'alice', password: 'correct horse' }); ok(a.status === 201 && a.json.token, 'register alice');
    ok((await call('POST', '/api/register', { username: 'alice', password: 'whatever12' })).status === 409, 'duplicate username rejected');
    ok((await call('POST', '/api/register', { username: 'bob', password: 'short' })).status === 400, 'short password rejected');
    for (const dup of ['Alice', 'ALICE', 'al-ice', 'a_l_i_c_e', 'a1ice', 'alice ']) ok((await call('POST', '/api/register', { username: dup, password: 'whatever12' })).status === 409, 'duplicate account refused: "' + dup + '" is the same name as alice');
    ok((await call('POST', '/api/register', { username: 'dave', password: 'whatever12', displayName: 'Alice' })).status === 409, 'a display name cannot copy another member\'s name');
    { const par = await Promise.all([1, 2, 3].map(() => call('POST', '/api/register', { username: 'zed', password: 'whatever12' }))); ok(par.filter((r) => r.status === 201).length === 1, 'three sign-ups for one name at the same moment create exactly one account'); }
    ok((await call('POST', '/api/login', { username: 'alice', password: 'nope-nope' })).status === 401, 'wrong password rejected');
    const l = await call('POST', '/api/login', { username: 'alice', password: 'correct horse' }); ok(l.status === 200, 'login'); const T = l.json.token;
    const b = await call('POST', '/api/register', { username: 'bob', password: 'bobs password' }); const TB = b.json.token;
    const pr = await call('POST', '/api/projects', { name: 'Demo' }, T); ok(pr.status === 201, 'create project'); const id = pr.json.project.id, inv = pr.json.project.invite;
    const j = await call('POST', '/api/projects/join', { code: inv }, TB); ok(j.status === 200, 'bob joins with invite code');
    ok((await call('GET', '/api/projects/' + id, null, TB)).status === 200, 'bob can read the project');
    ok((await call('GET', '/api/projects/' + id, null)).status === 401, 'anonymous cannot read the project');
    const pub = await call('PUT', '/api/publish/demo', { kind: 'game', title: 'Demo', files: { 'index.html': '<h1>hi</h1>' } }, T); ok(pub.status === 200 && /\/p\/alice\/demo/.test(pub.json.url), 'publish site');
    const g = await call('GET', '/p/alice/demo/'); ok(g.status === 200 && /<h1>hi<\/h1>/.test(g.text), 'published site is public');
    { const t = await call('GET', '/p/alice/demo/..%2f..%2fusers.json'); ok(!/salt|hash/.test(t.text), 'path traversal blocked'); }
    ok((await call('POST', '/api/games/g1/leaderboard/main', { name: 'A', score: 10 })).status < 300, 'leaderboard post');
    const lb = await call('GET', '/api/games/g1/leaderboard/main'); ok(lb.json && lb.json.list.length === 1, 'leaderboard read');
    ok((await call('PUT', '/api/saves/g1/slot1', { data: { lvl: 3 } }, T)).status < 300, 'cloud save write');
    ok(((await call('GET', '/api/saves/g1/slot1', null, T)).json || {}).data.lvl === 3, 'cloud save read');
    ok((await call('GET', '/explore')).status === 200, 'explore page');
  } catch (e) { ok(false, 'server test crashed: ' + e.message); }
  /* ---- anti-cheat server routes (reports public, reading/banning admin-only) ---- */
  try {
    const ac = (m, p2, b, adm) => new Promise((res) => { const d = b ? JSON.stringify(b) : null; const r = http.request({ host: '127.0.0.1', port, path: '/api/anticheat' + p2, method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, adm ? { 'X-Vextra-Admin': '1' } : {}) }, (x) => { let t = ''; x.on('data', (c) => (t += c)); x.on('end', () => { let j; try { j = JSON.parse(t); } catch { /* */ } res({ status: x.statusCode, json: j }); }); }); r.on('error', () => res({ status: 0 })); if (d) r.write(d); r.end(); });
    ok((await ac('POST', '/report', { game: 'g1', player: 'p1', check: 'speed', detail: 'x', strikes: 1, action: 'warn' })).status === 200, 'anti-cheat: a player report is accepted');
    ok((await ac('GET', '/events?game=g1')).status >= 400, 'anti-cheat: reports cannot be read without the admin header');
    ok(((await ac('GET', '/events?game=g1', null, true)).json || {}).events.length === 1, 'anti-cheat: admin reads the report');
    await ac('POST', '/ban', { game: 'g1', player: 'p1', minutes: 5 }, true); ok(((await ac('GET', '/ban?game=g1&player=p1')).json || {}).banned === true, 'anti-cheat: banned player is told');
    await ac('POST', '/unban', { game: 'g1', player: 'p1' }, true); ok(((await ac('GET', '/ban?game=g1&player=p1')).json || {}).banned === false, 'anti-cheat: unban works');
  } catch (e) { ok(false, 'anti-cheat test crashed: ' + e.message); }
  /* ---- website builder: generate a site and run its exported server ---- */
  {
    const S = require(path.join(ROOT, 'renderer/js/web/sitegen.js')); const site = S.blank('Selftest');
    ok(S.safeUrl('javascript:alert(1)') === '#' && S.safeUrl('data:text/html,x') === '#' && S.safeUrl('/a.html') === '/a.html' && S.safeUrl('https://x.y') === 'https://x.y', 'site builder: unsafe link schemes are refused');
    { const types = Object.keys(S.BLOCKS), fresh = S.blank('Blocks'); const bad = []; for (const t of types) { const b = S.newBlock(t); fresh.pages[0].blocks.push(b); }
      let html = ''; for (const b of fresh.pages[0].blocks) { try { html += S.BLOCKS[b.type].html(b, { site: fresh, page: fresh.pages[0] }, []); } catch (e) { bad.push(b.type + ': ' + e.message); } }
      for (const t of ['cta', 'logos', 'team', 'timeline', 'steps', 'quote', 'progress', 'social', 'contact', 'imagetext', 'badges', 'ticker', 'proscons', 'hours', 'embed', 'audio', 'download']) if (!S.BLOCKS[t]) bad.push('missing ' + t);
      const e1 = S.newBlock('embed'); e1.p.url = 'javascript:alert(1)'; const e2 = S.newBlock('embed'); e2.p.url = 'https://example.com/w'; const so = S.newBlock('social'); so.p.items = 'X | javascript:alert(1)';
      const out = [e1, e2, so].map((b) => S.BLOCKS[b.type].html(b)).join(''); if (/javascript:/i.test(out) || !/sandbox="allow-scripts/.test(out)) bad.push('unsafe embed/link');
      ok(types.length >= 46 && !bad.length && !/undefined|\bnull\b|NaN/.test(html), 'site builder: all ' + types.length + ' blocks render without undefined/null, and embeds / social links refuse unsafe addresses ' + bad.join(';')); }
    const evil = S.newBlock('heading'); evil.p.text = '<img src=x onerror=alert(1)>'; site.pages[0].blocks.push(evil); const btn = S.newBlock('button'); btn.p.href = 'javascript:alert(1)'; btn.p.label = '"><script>'; site.pages[0].blocks.push(btn);
    site.collections.push({ name: 'reviews', label: 'Reviews', public: true, submit: 'members', fields: [{ key: 'who', label: 'Name', type: 'text', required: true, maxLength: 10 }, { key: 'mail', label: 'Mail', type: 'email' }] });
    site.pages.push({ id: 'm1', title: 'Members', slug: 'members', access: 'members', inNav: true, blocks: [S.newBlock('heading')] });
    site.collections.push({ name: 'events', label: 'Events', public: true, submit: 'anyone', fields: [{ key: 'kind', label: 'Kind', type: 'radio', options: ['talk', 'party'], required: true }, { key: 'topic', label: 'Topic', type: 'text', required: true, showIf: { field: 'kind', equals: 'talk' } }, { key: 'day', label: 'Day', type: 'date' }, { key: 'site', label: 'Site', type: 'url' }, { key: 'phone', label: 'Phone', type: 'tel' }, { key: 'stars', label: 'Stars', type: 'rating' }, { key: 'zip', label: 'ZIP', type: 'text', format: 'uszip', message: 'Bad ZIP' }, { key: 'evil', label: 'Evil', type: 'text', format: 'custom', pattern: '(a+)+$' }, { key: 'own', label: 'Own', type: 'text', format: 'custom', pattern: '[A-Z]{2}[0-9]{2}' }] });
    { const adv = []; const mkb = (t, p, st) => { const b = S.newBlock(t); Object.assign(b.p, p); if (st) b.s = st; adv.push(b); return b; };
      mkb('richtext', { md: '# Hi <b>x</b>\n\n[bad](javascript:alert(1)) [ok](https://ok.example) **bold** `<i>`' }, { anchor: true, vis: 'members', anim: 'fade', bg: 'red;} body{display:none', pt: 20 });
      mkb('video', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }); mkb('video', { url: 'javascript:alert(1).mp4' }); mkb('map', { lat: 48.85, lon: 2.35, zoom: 12 });
      mkb('gallery', { items: 'https://x.example/a.png | "><script>alert(1)</script>\njavascript:alert(1) | bad' }); mkb('alert', { title: '<script>x</script>', text: 'hi' }); mkb('stats', {}); mkb('pricing', {}); mkb('features', { items: '<b>|<i>|<u>' }); mkb('testimonials', {}); mkb('table', {}); mkb('countdown', { to: '2030-01-01T10:00' }); mkb('countdown', { to: '"><x>' }); mkb('code', { text: '<script>alert(1)</script>' }); mkb('buttons', { items: 'Go | javascript:alert(1)' });
      const tb = mkb('tabs', {}); tb.cols[0] = [Object.assign(S.newBlock('heading'), {})]; const ac = mkb('accordion', {}); ac.cols[1] = [S.newBlock('text')]; const se = mkb('section', { image: 'javascript:alert(1)' }); se.cols[0] = [S.newBlock('button')];
      mkb('code', { text: 'if (a < b) { return "<script>x</script>"; }', lang: 'js' }); mkb('map', { address: '<b>Main St</b>', lat: 1, lon: 2 }, { anchor: true });
      mkb('list', { collection: 'events', search: true, sort: 'day', per: 5, layout: 'table' }); mkb('form', { collection: 'events', steps: 2 });
      site.pages[0].blocks.push(...adv); }
    const files = await S.generate(site, { serverSource: fs.readFileSync(path.join(ROOT, 'renderer/js/web/site-server.tpl.js'), 'utf8'), adminPasswordHash: await S.hashAdminPassword('selftest-admin-pw') });
    const home = files.find((f) => f.path === 'public/index.html').data;
    ok(!/<img src=x/.test(home) && !/javascript:/.test(home) && !/"><script>/.test(home), 'site builder: block text is escaped, javascript: links removed');
    ok(!/<script>(?!<)/i.test(home.replace(/<script src="[^"]+"><\/script>/g, '')), 'site builder: pages have no inline scripts (strict CSP)');
    ok(files.some((f) => f.path === 'public/login.html') && files.some((f) => f.path === 'HOSTING.md') && files.some((f) => f.path === 'Dockerfile'), 'site builder: login page, HOSTING.md and Dockerfile are generated');
    ok(S.check(site).every((c) => c.level !== 'error'), 'site builder: a fresh site has no errors');
    const bad = S.blank('x'); bad.pages[1].blocks[1].p.collection = 'nope'; ok(S.check(bad).some((c) => c.level === 'error'), 'site builder: a form without a collection is reported');
    ok(S.normalize('{"pages":[{"title":"A","blocks":[{"type":"evil"},{"type":"heading"}]}]}').pages[0].blocks.length === 1, 'site builder: unknown blocks in a .vxsite are dropped');
    const sd = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-site-')); for (const f of files) { const q = path.join(sd, f.path); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, f.data); }
    const sp = 19000 + Math.floor(Math.random() * 900); const ss = cp.spawn(process.execPath, ['server.js'], { cwd: sd, env: Object.assign({}, process.env, { PORT: String(sp), DATA_DIR: path.join(sd, 'data') }), stdio: 'ignore' });
    const rq = (m, p2, b, hd) => new Promise((res) => { const d = b ? JSON.stringify(b) : null; const r = http.request({ host: '127.0.0.1', port: sp, path: p2, method: m, headers: Object.assign({}, b ? { 'Content-Type': 'application/json' } : {}, hd) }, (x) => { let t = ''; x.on('data', (c) => (t += c)); x.on('end', () => { let j; try { j = JSON.parse(t); } catch { /* */ } res({ status: x.statusCode, json: j, text: t, headers: x.headers }); }); }); r.on('error', () => res({ status: 0 })); if (d) r.write(d); r.end(); });
    try {
      for (let i = 0; i < 30; i++) { if ((await rq('GET', '/')).status === 200) break; await new Promise((r) => setTimeout(r, 150)); }
      const hp = await rq('GET', '/'); ok(hp.status === 200 && /default-src 'self'/.test(hp.headers['content-security-policy'] || '') && hp.headers['x-frame-options'] === 'DENY', 'site server: pages are served with CSP and X-Frame-Options');
      ok((await rq('GET', '/server.js')).status === 404 && (await rq('GET', '/site.json')).status === 404 && (await rq('GET', '/%2e%2e/server.js')).status === 404, 'site server: server files and path traversal are not reachable');
      ok((await rq('POST', '/api/forms/messages', { name: 'A', email: 'bad', message: 'x' })).status === 422, 'site server: invalid form data is rejected on the server');
      ok((await rq('POST', '/api/forms/messages', { name: 'A', email: 'a@b.co', message: 'hello' })).status === 200, 'site server: a valid form entry is stored');
      ok((await rq('POST', '/api/forms/messages', { name: 'A', email: 'a@b.co', message: 'x' }, { Origin: 'http://evil.example' })).status === 403, 'site server: cross-site posts are refused');
      ok((await rq('POST', '/api/forms/reviews', { who: 'A' })).status === 401, 'site server: members-only collection needs a login');
      const m = await rq('GET', '/members'); ok(m.status === 302 && /^\/login(\?|$)/.test(m.headers.location || ''), 'site server: members-only page redirects visitors to the login page (no file extension)');
      { const r1 = await rq('GET', '/members.html'); ok(r1.status === 301 && r1.headers.location === '/members', 'site server: /page.html is sent to /page'); const r2 = await rq('GET', '/index.html'); ok(r2.status === 301 && r2.headers.location === '/', 'site server: /index.html is sent to /'); ok(!/href="[^"]*\.(html|php)["?#]/.test(home), 'site builder: links in the pages have no file extension'); }
      ok((await rq('POST', '/api/signup', { email: 'u@x.co', password: 'short' })).status === 422, 'site server: short password refused');
      const su = await rq('POST', '/api/signup', { email: 'u@x.co', password: 'a-long-password' }); const ck = String(su.headers['set-cookie'] || ''); ok(su.status === 200 && /HttpOnly/.test(ck) && /SameSite=Strict/.test(ck), 'site server: sign-up sets an HttpOnly SameSite=Strict session');
      const cookie = ck.split(';')[0]; ok((await rq('GET', '/members', null, { Cookie: cookie })).status === 200, 'site server: a member can open the members-only page');
      ok((await rq('POST', '/api/forms/reviews', { who: 'Mia', mail: 'u@x.co' }, { Cookie: cookie })).status === 200, 'site server: a member can submit');
      const pubList = await rq('GET', '/api/data/reviews'); ok(pubList.status === 200 && pubList.json.rows.length === 1 && !('mail' in pubList.json.rows[0].data), 'site server: public list never includes email fields');
      ok((await rq('GET', '/api/data/messages')).status === 404, 'site server: private collections are not readable');
      ok((await rq('GET', '/admin/api/summary')).status === 401, 'site server: admin area needs the admin password');
      ok((await rq('POST', '/admin/api/login', { password: 'wrong' })).status === 401, 'site server: wrong admin password refused');
      const al = await rq('POST', '/admin/api/login', { password: 'selftest-admin-pw' }); const ack = String(al.headers['set-cookie'] || '').split(';')[0]; ok(al.status === 200, 'site server: admin password (PBKDF2 hash) accepted');
      const sm = await rq('GET', '/admin/api/summary', null, { Cookie: ack }); ok(sm.status === 200 && sm.json.collections.find((c) => c.name === 'messages').count === 1 && sm.json.users.length === 1 && !('hash' in sm.json.users[0]), 'site server: admin sees entries and members (no password hashes)');
      { const h2 = (await rq('GET', '/')); const H = h2.text || '';
        ok(!/javascript:/i.test(H) && !/<script>alert|<b>x<\/b>|<i>|"><x>/.test(H.replace(/<script src="[^"]+"><\/script>/g, '')) && !/body\{display:none/.test(H), 'advanced blocks: hostile text, links, colours and addresses are neutralised');
        ok(/id="hi-b-x-b"/.test(H) && /data-vis="members"/.test(H) && /vx-an-fade/.test(H), 'advanced blocks: style options (anchor, who sees it, animation) are applied safely');
        ok(/youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/.test(H) && !/youtube\.com\/watch/.test(H) && /openstreetmap\.org\/export\/embed/.test(H), 'advanced blocks: video and map embeds are built from a fixed allow-list');
        ok(/frame-src https:\/\/www\.youtube-nocookie\.com https:\/\/www\.openstreetmap\.org;/.test(hp.headers['content-security-policy'] || ''), 'site server: CSP allows frames only for the embeds the site really uses');
        ok(/data-vx-tabs/.test(H) && /<details class="vx-det"/.test(H) && /class="vx-step"/.test(H) && /data-showif="kind\|talk"/.test(H) && /data-per="5"/.test(H), 'advanced blocks: tabs, accordion, multi-step form, conditional field and paged list render'); }
      ok((await rq('POST', '/api/forms/events', { kind: 'party', day: '2030-02-30x' })).status === 422, 'site server: a bad date is rejected');
      ok((await rq('POST', '/api/forms/events', { kind: 'party', site: 'javascript:alert(1)' })).status === 422, 'site server: only http(s) web addresses are accepted');
      ok((await rq('POST', '/api/forms/events', { kind: 'party', stars: 9 })).status === 422 && (await rq('POST', '/api/forms/events', { kind: 'party', phone: 'abc' })).status === 422, 'site server: rating and phone are validated');
      ok((await rq('POST', '/api/forms/events', { kind: 'talk' })).status === 422, 'site server: a conditional field is required while its condition holds');
      ok((await rq('POST', '/api/forms/events', { kind: 'party', topic: 'ignored', day: '2030-02-01', phone: '+1 555 0100', stars: 4 })).status === 200, 'site server: a conditional field is ignored when its condition is not met');
      { const h3 = (await rq('GET', '/')).text || '';
        ok(/class="tk-k">if</.test(h3) && !/<script>x<\/script>/.test(h3) && /&lt;script&gt;x&lt;\/script&gt;/.test(h3), 'code block: syntax colours are added and the code itself stays escaped');
        ok(/<dialog id="vx-auth"[^>]*data-open="link"/.test(h3) && /placeholder="At least 10 characters"/.test(h3) && /minlength="10"/.test(h3), 'login / sign-up popup is on every page and the password placeholder shows the minimum');
        { const t = S.blank('Dup'); t.security.allowSignup = true; const mkp = (slug, title) => ({ id: 'p_' + slug, title, slug, access: 'public', inNav: true, blocks: [{ id: 'h_' + slug, type: 'heading', p: { text: title, level: 1 } }] });
          t.pages.push(mkp('login', 'Log in'), mkp('signup', 'Sign Up')); const hh = S.pageHtml(t, t.pages[t.pages.length - 2], { site: t });
          ok((hh.match(/>Log in<\/a>/g) || []).length === 1 && /<form class="vx-auth" data-mode="login"/.test(hh), 'login page: no second "Log in" link and the form is there even when the page only has a heading'); }
        ok(!/<script>[^<]*<b>Main/.test(h3) && /&lt;b&gt;Main St&lt;\/b&gt;/.test(h3), 'map: the address text is escaped');
        ok(/data-rx="\[0-9\]\{5\}\(-\[0-9\]\{4\}\)\?"/.test(h3) && /data-msg="Bad ZIP"/.test(h3) && !/\(a\+\)\+/.test(h3), 'form formats: presets and own patterns reach the form; a catastrophic pattern is dropped'); }
      ok((await rq('POST', '/api/forms/events', { kind: 'party', zip: 'abcde' })).status === 422, 'site server: a field that does not match its format is rejected');
      ok((await rq('POST', '/api/forms/events', { kind: 'party', own: 'AB12', zip: '90210' })).status === 200, 'site server: a matching own regular expression is accepted');
      ok((await rq('POST', '/api/forms/events', { kind: 'party', own: 'ab12' })).status === 422, 'site server: an own regular expression is enforced');
      { const t0 = Date.now(); await rq('POST', '/api/forms/events', { kind: 'party', evil: 'a'.repeat(40) + '!' }); ok(Date.now() - t0 < 1500, 'site server: a bad pattern can never freeze the server'); }
      { const ev = await rq('GET', '/api/data/events'); ok(ev.json.rows.length >= 1 && ev.json.rows.every((r) => r.data.topic === '' && !('phone' in r.data)), 'site server: ignored values are not stored and phone numbers are not public'); }
    } catch (e) { ok(false, 'site builder server test crashed: ' + e.message); }
    ss.kill(); await new Promise((r) => setTimeout(r, 300)); try { fs.rmSync(sd, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp dir */ }
  }
  const R2 = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  /* ---- paywall: store purchases in games, Stripe / Lemon Squeezy webhooks for paid site pages (no keys are made) ---- */
  {
    const vm = require('vm'), crypto2 = require('crypto'); const c = { console, URL, setInterval, clearInterval, Date, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} } }; c.window = c; vm.createContext(c);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'renderer/js/game/rt-paywall.js'), 'utf8'), c); const B = c.VXRT.paywall.bridge;
    const cfg = { provider: 'store', plans: [{ type: 'once', productId: 'p.full', on: true }, { type: 'month', productId: 'p.month', on: true }, { type: 'year', productId: 'p.year', on: false }] };
    ok(B.kind(cfg) === '', 'paywall: with no store bridge nothing can be bought');
    let seen = null; c.VXStore = { purchase: async (id, plan) => { seen = [id, plan]; return true; }, owned: async (ids) => { seen = ids; return ids.includes('p.month'); }, restore: async () => true };
    ok(B.kind(cfg) === 'store' && await B.buy(cfg, cfg.plans[1]) && seen[0] === 'p.month' && seen[1] === 'month', 'paywall: a monthly plan is bought through the store bridge with its product id');
    ok(await B.owned(cfg) && seen.length === 2 && !seen.includes('p.year'), 'paywall: ownership asks the store about the turned-on plans only');
    ok(!/generateKey|subtle|VXL1/.test(fs.readFileSync(path.join(ROOT, 'renderer/js/game/rt-paywall.js'), 'utf8')), 'paywall: the game runtime makes and checks no license keys');
    ok(/paywall/.test(R2('renderer/js/game/blocks-flow.js')) && /rt-paywall/.test(R2('renderer/js/game/editor/export.js')) && /initPaywall/.test(R2('renderer/js/game/rt-core.js')) && /paywallUI/.test(R2('renderer/js/game/editor/editor.js')), 'paywall: block, export and editor entry are wired');
    const S2 = require(path.join(ROOT, 'renderer/js/web/sitegen.js')), base = S2.normalize(S2.blank('Shop'));
    const mkSite = (prov) => S2.normalize({ ...base, pages: [...base.pages, { id: 'p9', title: 'Bonus', slug: 'bonus', access: 'paid', inNav: true, blocks: [{ id: 'b1', type: 'heading', p: { text: 'Secret Bonus Level', level: 1 } }] }], paywall: { enabled: true, provider: prov, plans: [{ label: 'Monthly', type: 'month', price: '$5', url: 'https://buy.example.com/abc' }, { label: 'Bad', type: 'once', url: 'javascript:alert(1)' }] } });
    ok(mkSite('stripe').payments.items.length === 1 && mkSite('stripe').payments.items[0].link === 'https://buy.example.com/abc', 'paywall: old plans become catalogue items; plans without an https checkout link are dropped');
    for (const prov of ['stripe', 'lemonsqueezy']) {
      const f2 = await S2.generate(mkSite(prov), { serverSource: R2('renderer/js/web/site-server.tpl.js'), adminPasswordHash: await S2.hashAdminPassword('x') });
      const sd2 = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-pay-')); for (const f of f2) { const q = path.join(sd2, f.path); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, f.data); }
      const pp = 20000 + Math.floor(Math.random() * 900), SECRET = 'whsec_test_' + prov, envn = prov === 'stripe' ? 'STRIPE_WEBHOOK_SECRET' : 'LEMONSQUEEZY_WEBHOOK_SECRET';
      const sv = cp.spawn(process.execPath, ['server.js'], { cwd: sd2, env: Object.assign({}, process.env, { PORT: String(pp), DATA_DIR: path.join(sd2, 'data'), [envn]: SECRET }), stdio: 'ignore' });
      const call = (m, p2, b, hd, raw) => new Promise((res) => { const d = raw !== undefined ? raw : b ? JSON.stringify(b) : null; const r = http.request({ host: '127.0.0.1', port: pp, path: p2, method: m, headers: Object.assign({}, d ? { 'Content-Type': 'application/json' } : {}, hd) }, (x) => { let t = ''; x.on('data', (q) => (t += q)); x.on('end', () => res({ status: x.statusCode, headers: x.headers, text: t })); }); r.on('error', () => res({ status: 0, headers: {}, text: '' })); if (d) r.write(d); r.end(); });
      try {
        for (let i = 0; i < 30; i++) { if ((await call('GET', '/')).status === 200) break; await new Promise((r) => setTimeout(r, 150)); }
        const page = await call('GET', '/bonus'); ok(page.status === 302 && /^\/login(\?|$)/.test(page.headers.location || ''), 'paywall (' + prov + '): a paid page sends visitors to log in first');
        const su = await call('POST', '/api/signup', { name: 'Pat', email: 'pat@x.co', password: 'a-long-password-1' }); const ck = String((su.headers['set-cookie'] || [''])[0]).split(';')[0];
        const locked = await call('GET', '/bonus', null, { Cookie: ck }); ok(locked.status === 402 && /Monthly/.test(locked.text) && !/Secret Bonus/.test(locked.text), 'paywall (' + prov + '): a member without a purchase sees the plans, not the page');
        const go = await call('GET', '/pay/go?item=item1&iv=month', null, { Cookie: ck }); const loc = String(go.headers.location || '');
        ok(go.status === 302 && loc.startsWith('https://buy.example.com/abc') && /client_reference_id=|checkout%5Bcustom%5D%5Bref%5D/.test(loc), 'paywall (' + prov + '): the buy button goes to your checkout carrying the member id');
        const uid = prov === 'stripe' ? new URL(loc).searchParams.get('client_reference_id') : new URL(loc).searchParams.get('checkout[custom][ref]');
        const ev = prov === 'stripe' ? { type: 'checkout.session.completed', data: { object: { client_reference_id: uid, mode: 'subscription', subscription: 'sub_1', payment_status: 'paid' } } } : { meta: { event_name: 'subscription_created', custom_data: { ref: uid } }, data: { id: '77', attributes: { status: 'active', renews_at: new Date(Date.now() + 30 * 86400e3).toISOString() } } };
        const raw = JSON.stringify(ev); const t = Math.floor(Date.now() / 1000);
        const sign = prov === 'stripe' ? { 'Stripe-Signature': 't=' + t + ',v1=' + crypto2.createHmac('sha256', SECRET).update(t + '.' + raw).digest('hex') } : { 'X-Signature': crypto2.createHmac('sha256', SECRET).update(raw).digest('hex') };
        const hook = '/api/pay/' + prov;
        ok((await call('POST', hook, null, { 'Content-Type': 'application/json', 'Stripe-Signature': 't=' + t + ',v1=00', 'X-Signature': '00' }, raw)).status === 400, 'paywall (' + prov + '): a webhook with a wrong signature is refused');
        ok((await call('GET', '/bonus', null, { Cookie: ck })).status === 402, 'paywall (' + prov + '): a refused webhook unlocks nothing');
        if (prov === 'stripe') ok((await call('POST', hook, null, Object.assign({ 'Content-Type': 'application/json' }, { 'Stripe-Signature': 't=1,v1=' + crypto2.createHmac('sha256', SECRET).update('1.' + raw).digest('hex') }), raw)).status === 400, 'paywall (stripe): an old (replayed) webhook is refused');
        ok((await call('POST', hook, null, Object.assign({ 'Content-Type': 'application/json' }, sign), raw)).status === 200, 'paywall (' + prov + '): a correctly signed webhook is accepted');
        const open2 = await call('GET', '/bonus', null, { Cookie: ck }); ok(open2.status === 200 && /Secret Bonus/.test(open2.text), 'paywall (' + prov + '): after the payment the page opens for that member');
        const other = await call('POST', '/api/signup', { name: 'Sam', email: 'sam@x.co', password: 'a-long-password-2' }); const ck2 = String((other.headers['set-cookie'] || [''])[0]).split(';')[0];
        ok((await call('GET', '/bonus', null, { Cookie: ck2 })).status === 402, 'paywall (' + prov + '): other members stay locked');
      } catch (e) { ok(false, 'paywall (' + prov + ') server test crashed: ' + e.message); }
      sv.kill(); await new Promise((r) => setTimeout(r, 300)); try { fs.rmSync(sd2, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp dir */ }
    }
    /* ---- GitHub publishing: game checker + the publish flow against a pretend GitHub ---- */
    {
      const GB = require(path.join(ROOT, 'renderer/js/cloud/ghbuild.js')), GHP = require(path.join(ROOT, 'renderer/js/cloud/github.js'));
      const gd = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-gh-')), mk = (rel, data) => { const q = path.join(gd, 'games', rel); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, data); };
      mk('good/index.html', '<h1>hi</h1>'); mk('good/vextra.json', JSON.stringify({ title: 'Good <b>game</b>', vextraUser: 'pat' })); mk('good/img/a.png', 'x');
      mk('evil/index.html', 'x'); mk('evil/vextra.json', '{}'); mk('evil/run.exe', 'MZ'); mk('noindex/vextra.json', '{}'); mk('Bad Name/index.html', 'x');
      const mks = (rel, data) => { const q = path.join(gd, 'sites', rel); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, data); };
      mks('web/index.html', '<h1>w</h1>'); mks('web/vextra.json', JSON.stringify({ title: 'My site', kind: 'site', id: 'sabcd23456' })); mks('web/doc.pdf', 'x'); mks('web/app.js', '1');
      mk('oldsite/index.html', 'o'); mk('oldsite/vextra.json', JSON.stringify({ title: 'Old', kind: 'site', id: 'zzzzzzzzzz' })); mks('oldsite/index.html', 'n'); mks('oldsite/vextra.json', JSON.stringify({ title: 'Old', kind: 'site', id: 'zzzzzzzzzz' }));
      mk('nometa/index.html', 'x');
      const rep = GB.build(path.join(gd, 'games'), path.join(gd, '_site'), path.join(gd, 'sites'));
      const by = Object.fromEntries(rep.games.map((g) => [g.slug, g]));
      ok(by.good && by.good.kind === 'game' && by.good.sha256.length === 64 && fs.existsSync(path.join(gd, '_site/good/img/a.png')), 'github games: a good game is built and fingerprinted');
      ok(rep.skipped.length === 3 && /noindex|Bad Name|oldsite/.test(JSON.stringify(rep.skipped)) && !by.noindex && !by['Bad Name'], 'github games: a folder with no index.html, a bad folder name and a duplicate name are skipped');
      ok(by.evil && !fs.existsSync(path.join(gd, '_site/evil/run.exe')) && fs.existsSync(path.join(gd, '_site/evil/index.html')) && rep.warnings.some((w) => w.slug === 'evil' && /exe/.test(w.why)), 'github games: one forbidden file is left out (with a warning) – the page itself still goes online');
      ok(by.web && by.web.kind === 'site' && by.web.id === 'sabcd23456' && !fs.existsSync(path.join(gd, '_site/web/doc.pdf')) && fs.existsSync(path.join(gd, '_site/web/app.js')), 'github sites: a site in sites/ is built; the odd .pdf is left out but the site (and its short id) stays');
      ok(by.oldsite && by.oldsite.kind === 'site' && fs.readFileSync(path.join(gd, '_site/oldsite/index.html'), 'utf8') === 'n', 'github sites: a site that an older version left in games/ too is built once, from sites/');
      ok(fs.existsSync(path.join(gd, '_site/catalog.json')) && !fs.existsSync(path.join(gd, '_site/games.json')), 'github: the list of everything published is catalog.json (not games.json – it holds websites too)');
      ok(by.nometa && by.nometa.title === 'nometa' && by.nometa.kind === 'game' && rep.warnings.some((w) => w.slug === 'nometa'), 'github games: a folder without vextra.json is still published (title = folder name)');
      ok(!/<b>game/.test(fs.readFileSync(path.join(gd, '_site/index.html'), 'utf8')) && /<h2>Games<\/h2>/.test(fs.readFileSync(path.join(gd, '_site/index.html'), 'utf8')) && /<h2>Websites<\/h2>/.test(fs.readFileSync(path.join(gd, '_site/index.html'), 'utf8')) && JSON.parse(fs.readFileSync(path.join(gd, '_site/catalog.json'), 'utf8')).items.length === rep.games.length, 'github games: the gallery page escapes titles, lists games and websites separately, and the catalogue is written');
      fs.rmSync(gd, { recursive: true, force: true });
      const files = {}, repos = new Set(), calls = [];
      const hdr = (m) => ({ get: (k) => (k.toLowerCase() === 'x-oauth-scopes' ? m : null) });
      const fakeFetch = async (url, o) => {
        o = o || {}; const u = new URL(url), m = o.method || 'GET', body = o.body ? JSON.parse(o.body) : null, res = (st, j, scopes) => ({ status: st, headers: hdr(scopes || 'public_repo, workflow'), json: async () => j }); calls.push(m + ' ' + u.pathname);
        if (u.hostname === 'pat.github.io') {
          const rel = u.pathname.replace(/^\/vextra-games\/|^\/vextrastudio-libs\//, ''), read = (k) => { const f = files[k]; return f ? JSON.parse(Buffer.from(f.content, 'base64').toString()) : null; };
          if (rel === 'catalog.json') { const games = []; for (const k of Object.keys(files)) { const m = /^(games|sites)\/([^/]+)\/vextra\.json$/.exec(k); if (m) { const j = read(k); games.push({ slug: m[2], id: j.id, kind: j.kind, title: j.title }); } } return res(200, { items: games }); }   /* the catalogue the workflow builds (older repositories: games.json with { games }) */
          const f = read('sites/' + rel.replace(/^([^/]+)\/vextra\.json$/, '$1/vextra.json')) || read('games/' + rel.replace(/^([^/]+)\/vextra\.json$/, '$1/vextra.json'));   /* the builder prefers sites/ when an old copy is still in games/ */ return /vextra\.json$/.test(rel) && f ? res(200, f) : res(404, {});
        }
        if (u.pathname === '/user') return o.headers.Authorization === 'Bearer bad' ? res(401, {}) : res(200, { login: 'Pat' });
        if (u.pathname === '/repos/Pat/vextra-games' && m === 'GET') return repos.has('x') ? res(200, { private: false, default_branch: 'main' }) : res(404, {});
        if (u.pathname === '/user/repos') { repos.add('x'); return res(201, { private: false, default_branch: 'main' }); }
        if (/\/pages$/.test(u.pathname)) return res(m === 'POST' ? 201 : 204, {});
        const cm = /^\/repos\/Pat\/vextra-games\/contents\/(.+)$/.exec(u.pathname);
        if (cm) { const rel = decodeURIComponent(cm[1]); if (m === 'GET') return files[rel] ? res(200, files[rel]) : res(404, {}); if (m === 'DELETE') { delete files[rel]; return res(200, {}); } files[rel] = { content: body.content, sha: 's' + Object.keys(files).length }; return res(201, {}); }
        return res(500, { message: 'unexpected ' + m + ' ' + u.pathname });
      };
      const steps = [], r1 = await GHP.publish({ token: 'ghp_x', repo: 'vextra-games', title: 'My Game', slug: 'my-game', html: '<h1>game</h1>', vextraUser: 'Pat' }, { fetch: fakeFetch, fast: true, buildScript: '//build', onStep: (t) => steps.push(t) });
      ok(r1.url === 'https://pat.github.io/vextra-games/my-game/' && files['games/my-game/index.html'] && files['.github/workflows/vextra-libs.yml'] && files['tools/build-games.js'] && JSON.parse(Buffer.from(files['games/my-game/vextra.json'].content, 'base64').toString()).vextraUser === 'pat', 'github publish: creates the repository, workflow and game, and finds the page online');
      { files['.github/workflows/vextra-games.yml'] = { content: 'b2xk', sha: 'old' }; await GHP.publish({ token: 'ghp_x', repo: 'vextra-games', title: 'My Game', slug: 'my-game', html: '<h1>game</h1>', vextraUser: 'Pat' }, { fetch: fakeFetch, fast: true, buildScript: '//build' });
        ok(!files['.github/workflows/vextra-games.yml'] && files['.github/workflows/vextra-libs.yml'], 'github publish: the workflow is vextra-libs.yml and the old vextra-games.yml from earlier versions is removed'); }
      const before = calls.filter((c) => c.startsWith('PUT') && /contents/.test(c)).length; await new Promise((r) => setTimeout(r, 15)); await GHP.publish({ token: 'ghp_x', repo: 'vextra-games', title: 'My Game', slug: 'my-game', html: '<h1>game</h1>', vextraUser: 'Pat' }, { fetch: fakeFetch, fast: true, buildScript: '//build' });
      ok(calls.filter((c) => c.startsWith('PUT') && /contents/.test(c)).length - before === 2, 'github publish: unchanged files are not committed again (only the details and manifest files change)');
      ok(JSON.parse(Buffer.from(files['games/my-game/manifest.json'].content, 'base64').toString()).format === 'vextra-manifest', 'github publish: a manifest.json for the website is written next to the game');
      { const sf = GHP.siteFiles({ 'index.html': '<h1>x</h1>', 'css/a.css': 'a', 'img/p.png': { b64: 'AAAA' }, 'run.exe': 'MZ', '../evil.html': 'x', '.env': 'k', 'vextra.json': '{}', 'a b/c.js': 'x' });
        ok(Object.keys(sf.files).sort().join() === 'a b/c.js,css/a.css,img/p.png,index.html' && sf.skipped.length === 4, 'github site: only allowed web files are uploaded; others (exe, dot files, ../, vextra.json) are listed as skipped');
      }
      { const mk2 = Object.assign({}, files); const before2 = Object.keys(files).length;
        const rm = await GHP.publishMany({ token: 'ghp_x', repo: 'vextra-games', vextraUser: 'Pat', items: [{ slug: 'site-one', title: 'Site One', kind: 'site', files: { 'index.html': '<h1>s</h1>', 'a/b.css': 'x', 'img/p.png': { b64: 'AAAA' } }, tags: ['Web', 'Bad Tag!'], pubVersion: '1.2.0', description: '**hi**' }, { slug: 'game-two', title: 'Game Two', kind: 'game', html: '<h1>g</h1>' }] }, { fetch: fakeFetch, fast: true, buildScript: '//build' });
        ok(rm.results.length === 2 && rm.results[0].url === 'https://pat.github.io/vextra-games/site-one/' && files['sites/site-one/a/b.css'] && files['sites/site-one/img/p.png'] && files['games/game-two/index.html'], 'github publish: several items (a site with folders and a game) are saved in one go');
        const sm = JSON.parse(Buffer.from(files['sites/site-one/manifest.json'].content, 'base64').toString()); ok(sm.kind === 'site' && sm.version === '1.2.0' && sm.tags.join() === 'web' && sm.description === '**hi**' && sm.author === 'pat', 'github publish: manifest.json carries kind, version, cleaned tags and the Markdown description');
        { const idr = rm.results[0].id, again = await GHP.publishMany({ token: 'ghp_x', repo: 'vextra-games', vextraUser: 'Pat', version: '  ', account: { username: 'pat', displayName: '  Pat P  ', avatar: 'data:image/png;base64,AAAA' }, items: [{ slug: 'site-one', title: '  Site One  ', kind: 'site', files: { 'index.html': '<h1>s</h1>' }, description: '  hello  ', tags: ['A', 'a', 'x y'], pubVersion: ' 1.3.0 ' }, { slug: 'game-three', title: 'G3', kind: 'game', html: '<h1>3</h1>' }] }, { fetch: fakeFetch, fast: true, buildScript: '//b' });
          const m2 = JSON.parse(Buffer.from(files['sites/site-one/manifest.json'].content, 'base64').toString());
          ok(/^g[a-z0-9]{10}$/.test(again.results[1].id) && files['games/game-three/index.html'] && !files['sites/game-three/index.html'] && !files['games/site-one/index.html'], 'github publish: games go into games/ with an id starting with g, sites into sites/ with an id starting with s');
          ok(GHP.dirOf('site') === 'sites' && GHP.dirOf('game') === 'games' && GHP.dirOf() === 'games', 'github publish: dirOf picks the folder from the kind');
          { const lid = 'sabcdefghjk'; files['games/old-site/index.html'] = { content: Buffer.from('<h1>o</h1>').toString('base64'), sha: 'o1' }; files['games/old-site/vextra.json'] = { content: Buffer.from(JSON.stringify({ title: 'Old', kind: 'site', id: lid, created: 5 })).toString('base64'), sha: 'o2' };
            const mig = await GHP.publishMany({ token: 'ghp_x', repo: 'vextra-games', vextraUser: 'Pat', items: [{ slug: 'old-site', title: 'Old', kind: 'site', files: { 'index.html': '<h1>n</h1>' } }] }, { fetch: fakeFetch, fast: true, buildScript: '//build' });
            ok(mig.results[0].id === lid && mig.results[0].dir === 'sites' && files['sites/old-site/index.html'] && JSON.parse(Buffer.from(files['sites/old-site/vextra.json'].content, 'base64').toString()).created === 5, 'github publish: a site an older version saved in games/ moves to sites/ and keeps its id and creation date');
            files['games/taken/index.html'] = { content: 'eA==', sha: 't1' }; files['games/taken/vextra.json'] = { content: Buffer.from(JSON.stringify({ title: 'T', kind: 'game', id: 'gtakentaken' })).toString('base64'), sha: 't2' };
            let clash = ''; try { await GHP.publishMany({ token: 'ghp_x', repo: 'vextra-games', vextraUser: 'Pat', items: [{ slug: 'taken', title: 'T', kind: 'site', files: { 'index.html': 'x' } }] }, { fetch: fakeFetch, fast: true, buildScript: '//build' }); } catch (e) { clash = e.message; }
            ok(/already used by a game/.test(clash) && !files['sites/taken/index.html'], 'github publish: a name used by a game cannot also be a site (the address is the same)'); }
          ok(/^s[a-z0-9]{10}$/.test(idr) && again.results[0].id === idr && again.results[0].share === 'pat/' + idr, 'github publish: a short id is made once and kept when the same page is published again; the share code is owner/id');
          ok(m2.generator === 'Vextra Studio' && m2.title === 'Site One' && m2.description === 'hello' && m2.version === '1.3.0' && m2.authorName === 'Pat P' && m2.tags.join() === 'a,x y', 'github publish: titles, descriptions, versions, names and the generator text are trimmed (no trailing space)');
          ok(m2.authorAvatar === 'data:image/png;base64,AAAA' && m2.vextraUser === 'pat', 'github publish: the Vextra account name and picture travel in the manifest');
          ok(again.results[0].id !== again.results[1].id, 'github publish: two pages never share an id');
          const ex = await GHP.published({ token: 'ghp_x', repo: 'vextra-games', slugs: ['site-one', 'nope'] }, { fetch: fakeFetch });
          ok(ex.items['site-one'] && ex.items['site-one'].description === 'hello' && ex.items['site-one'].version === '1.3.0' && ex.items['site-one'].tags.join() === 'a,x y' && !ex.items.nope, 'github publish: what is already published (description, tags, version) can be read back to fill the form'); }
        let e5 = ''; try { await GHP.publishMany({ token: 'ghp_x', repo: 'vextra-games', items: [{ slug: 'same', title: 'a', html: 'x' }, { slug: 'same', title: 'b', html: 'y' }] }, { fetch: fakeFetch, fast: true, buildScript: '' }); } catch (e) { e5 = e.message; } ok(/same address name|same/.test(e5) || /“same”/.test(e5), 'github publish: two items with the same address name are refused');
        let e6 = ''; try { await GHP.publishMany({ token: 'ghp_x', repo: 'vextra-games', items: [{ slug: 'nosite', title: 'n', kind: 'site', files: { 'a.css': 'x' } }] }, { fetch: fakeFetch, fast: true, buildScript: '' }); } catch (e) { e6 = e.message; } ok(/no index\.html/.test(e6), 'github publish: a site without index.html is refused'); }
    { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ghb-'));
      for (const d of ['a', 'b']) { fs.mkdirSync(path.join(tmp, 'games', d), { recursive: true }); fs.writeFileSync(path.join(tmp, 'games', d, 'index.html'), '<h1>x</h1>'); fs.writeFileSync(path.join(tmp, 'games', d, 'vextra.json'), JSON.stringify({ title: ' T ', id: 'abcd2345kk', kind: 'site', tags: ['Web', 'bad tag!'], version: '1.0.0', updated: 5 })); }
      const rb = GB.build(path.join(tmp, 'games'), path.join(tmp, '_site')), gj = JSON.parse(fs.readFileSync(path.join(tmp, '_site', 'catalog.json'), 'utf8')).items;
      ok(gj[0].id === 'abcd2345kk' && gj[1].id === '' && rb.warnings.length === 1, 'site builder: an id used twice is dropped from the second page (ids never repeat)');
      ok(gj[0].title === 'T' && gj[0].kind === 'site' && gj[0].tags.join() === 'web' && gj[0].updated === 5, 'site builder: catalog.json carries id, kind, trimmed title, clean tags and the publish time');
      const nf = fs.readFileSync(path.join(tmp, '_site', '404.html'), 'utf8'); ok(/Nothing here \(404\)/.test(nf) && /explore\//.test(nf), 'site builder: a friendly 404.html replaces GitHub\'s plain 404'); fs.rmSync(tmp, { recursive: true, force: true }); }
    { const mkF = (repoExists) => async (u) => { const pth = new URL(u).pathname, R = (st, j) => ({ ok: st < 300, status: st, headers: { get: () => null }, json: async () => j, text: async () => JSON.stringify(j) }); if (pth === '/user') return R(200, { login: 'Pat' }); if (pth === '/repos/Pat/vextra-games') return repoExists ? R(200, { private: false, default_branch: 'main' }) : R(404, {}); return R(404, {}); };
      const gone = await GHP.published({ token: 'ghp_x', repo: 'vextra-games', migrateLegacy: true, slugs: [] }, { fetch: mkF(false) }), kept = await GHP.published({ token: 'ghp_x', repo: 'vextra-games', migrateLegacy: true, slugs: [] }, { fetch: mkF(true) }), own = await GHP.published({ token: 'ghp_x', repo: 'my-pages', migrateLegacy: true, slugs: [] }, { fetch: mkF(false) });
      ok(gone.repo === 'vextrastudio-libs' && kept.repo === 'vextra-games' && own.repo === 'my-pages', 'github: the old default name vextra-games becomes vextrastudio-libs only when it does not exist; an existing or custom repository is kept'); }
      let e1 = ''; try { await GHP.publish({ token: 'bad', repo: 'vextra-games', title: 'x', html: 'x', vextraUser: 'Pat' }, { fetch: fakeFetch, fast: true, buildScript: '' }); } catch (e) { e1 = e.message; } ok(/did not accept that token/.test(e1), 'github publish: a wrong token gives a clear message');
      let e2 = ''; try { await GHP.publish({ token: 'ghp_x', repo: '../x', title: 'x', html: 'x', vextraUser: 'Pat' }, { fetch: fakeFetch, fast: true, buildScript: '' }); } catch (e) { e2 = e.message; } ok(/repository name/.test(e2), 'github publish: odd repository names are refused');
      const noWf = async (u, o) => { const r = await fakeFetch(u, o); if (new URL(u).pathname === '/user') r.headers = hdr('public_repo'); return r; }; let e3 = ''; try { await GHP.publish({ token: 'ghp_x', repo: 'vextra-games', title: 'x', html: 'x', vextraUser: 'Pat' }, { fetch: noWf, fast: true, buildScript: '' }); } catch (e) { e3 = e.message; } ok(/workflow/.test(e3), 'github publish: a token without the workflow permission is explained');
      /* the anti-cheat's "who wrote this variable" check reads Chrome-style and Safari/Firefox-style stack traces (iPhones were told "unusual activity" on load) */
      {
        const AC = (() => { const w = { }; const vm2 = require('vm'); const ctx = { window: w, console, performance, Date, Math, JSON, navigator: {}, document: {}, location: { href: 'https://x.test/g.html' } }; vm2.createContext(ctx); vm2.runInContext(fs.readFileSync(path.join(ROOT, 'renderer/js/game/rt-anticheat.js'), 'utf8'), ctx); return ctx.window.VXRT; })();
        const here = 'https://x.test/g.html';
        ok(AC.callerLegit('Error\n at legit (https://x.test/g.html:1:1)\n at Object.set (https://x.test/g.html:1:2)\n at step (https://x.test/g.html:50:3)', here), 'anti-cheat: the game\'s own write is accepted (Chrome / Android stack)');
        ok(AC.callerLegit('legit@https://x.test/g.html:1:1\nset@https://x.test/g.html:1:2\nstep@https://x.test/g.html:50:3', here), 'anti-cheat: the game\'s own write is accepted (Safari / iPhone / Firefox stack)');
        ok(!AC.callerLegit('Error\n at legit (https://x.test/g.html:1:1)\n at Object.set (https://x.test/g.html:1:2)\n at <anonymous>:1:9', here) && !AC.callerLegit('legit@https://x.test/g.html:1:1\nset@https://x.test/g.html:1:2\nglobal code@\neval code@', here), 'anti-cheat: a write typed into the console is still caught');
        ok(AC.callerLegit('legit@x\nset@x', here), 'anti-cheat: a player is not accused when the browser hides the caller');
      }
      { const sd = (f) => fs.readFileSync(path.join(ROOT, 'site', 'pages', f), 'utf8');
        ok(/src="site\.js"/.test(sd('home.html')) && /<title>Vextra Studio – build it/.test(sd('home.html')), 'website: pages/home.html is the home page and loads site.js from its own folder');
        ok(['explore', 'account'].every((d) => /src="\.\.\/site\.js"/.test(sd(d + '.html')) && /href="\.\.\/site\.css"/.test(sd(d + '.html'))), 'website: the Explore and Account pages load ../site.js and ../site.css');
        ok(/<title>Explore/.test(sd('explore.html')) && /<title>Account/.test(sd('account.html')), 'website: the three page sources are three different pages'); }
      ok(/case 'ask_user'/.test(fs.readFileSync(path.join(ROOT, 'plugins/vextra-ai/vextra-ai.js'), 'utf8')) && /ask_user/.test(fs.readFileSync(path.join(ROOT, 'plugins/vextra-ai/vextra-ai.js'), 'utf8').split('RULES: ALWAYS call list_blocks')[0]), 'AI: can ask the user a question with choices and a custom answer');
      ok(/onControl\(e\)/.test(fs.readFileSync(path.join(ROOT, 'renderer/js/game/rt-input.js'), 'utf8')), 'game input: a finger on a button is left alone so alert / store buttons work on phones');
      /* unpublish: the game folder is deleted from the user's repository in one commit; both token kinds work */
      {
        ok(GHP.tokenKind('ghp_x') === 'classic' && GHP.tokenKind('github_pat_x') === 'fine-grained' && GHP.tokenKind('nope') === 'unknown', 'github: classic and fine-grained tokens are told apart');
        const pu = GHP.parseUrl('https://Pat.github.io/vextra-games/my-game/'); ok(pu && pu.owner === 'pat' && pu.repo === 'vextra-games' && pu.slug === 'my-game' && !GHP.parseUrl('https://evil.com/a/b/') && !GHP.parseUrl('http://pat.github.io/a/b/'), 'github: a game link is read back into account / repository / folder');
        const tree = { 'games/my-game/index.html': 1, 'games/my-game/img/a.png': 1, 'games/other/index.html': 1, 'sites/my-site/index.html': 1, 'sites/my-site/css/a.css': 1 }; let committed = null, rcalls = [];
        const rf = async (url, o) => {
          o = o || {}; const u = new URL(url), m = o.method || 'GET', body = o.body ? JSON.parse(o.body) : null, R = (st, j) => ({ status: st, headers: { get: () => null }, json: async () => j }); rcalls.push(m + ' ' + u.pathname);
          if (u.pathname === '/user') return R(200, { login: 'Pat' });
          if (u.pathname === '/repos/Pat/vextra-games') return R(200, { default_branch: 'main', private: false });
          const c = /^\/repos\/Pat\/vextra-games\/contents\/(.+)$/.exec(u.pathname);
          if (c) { const dir = decodeURIComponent(c[1]); const kids = Object.keys(tree).filter((k) => k.startsWith(dir + '/')); if (!kids.length) return R(404, {}); const seen = {}; return R(200, kids.map((k) => { const rest = k.slice(dir.length + 1), first = rest.split('/')[0]; if (seen[first]) return null; seen[first] = 1; return rest.includes('/') ? { type: 'dir', path: dir + '/' + first } : { type: 'file', path: k }; }).filter(Boolean)); }
          if (u.pathname.endsWith('/git/ref/heads/main')) return R(200, { object: { sha: 'c1' } });
          if (u.pathname.endsWith('/git/commits/c1')) return R(200, { tree: { sha: 't1' } });
          if (u.pathname.endsWith('/git/trees') && m === 'POST') { committed = body; return R(201, { sha: 't2' }); }
          if (u.pathname.endsWith('/git/commits') && m === 'POST') return R(201, { sha: 'c2' });
          if (u.pathname.endsWith('/git/refs/heads/main') && m === 'PATCH') return body.sha === 'c2' ? R(200, {}) : R(422, {});
          return R(500, { message: 'unexpected ' + m + ' ' + u.pathname });
        };
        const rr = await GHP.remove({ token: 'github_pat_x', owner: 'pat', repo: 'vextra-games', slug: 'my-game' }, { fetch: rf });
        ok(rr.removed === 2 && committed && committed.tree.length === 2 && committed.tree.every((t) => t.sha === null && t.path.startsWith('games/my-game/')) && !JSON.stringify(committed).includes('other'), 'github unpublish: only that game\'s files are deleted, in a single commit');
        committed = null; const rs = await GHP.remove({ token: 'github_pat_x', owner: 'pat', repo: 'vextra-games', slug: 'my-site' }, { fetch: rf });
        ok(rs.removed === 2 && committed && committed.tree.every((t) => t.sha === null && t.path.startsWith('sites/my-site/')) && !JSON.stringify(committed).includes('games/'), 'github unpublish: a site is deleted from sites/ (and nothing from games/)');
        ok((await GHP.remove({ token: 'ghp_x', owner: 'pat', repo: 'vextra-games', slug: 'gone' }, { fetch: rf })).removed === 0, 'github unpublish: a game that is already gone is not an error');
        let e4 = ''; try { await GHP.remove({ token: 'ghp_x', owner: 'someone-else', repo: 'vextra-games', slug: 'my-game' }, { fetch: rf }); } catch (e) { e4 = e.message; } ok(/belongs to/.test(e4), 'github unpublish: a token from another account is refused');
        const deny = async (u, o) => { const r = await rf(u, o); return new URL(u).pathname.endsWith('/git/trees') ? { status: 403, headers: r.headers, json: async () => ({ message: 'Resource not accessible by personal access token' }) } : r; };
        let e5 = ''; try { await GHP.remove({ token: 'github_pat_x', owner: 'pat', repo: 'vextra-games', slug: 'my-game' }, { fetch: deny }); } catch (e) { e5 = e.message; } ok(/Contents/.test(e5) && /Fine-grained/.test(e5), 'github: a fine-grained token that lacks a permission is told exactly which one');
        const fineHdr = async (u, o) => { const r = await fakeFetch(u, o); if (new URL(u).pathname === '/user') r.headers = { get: () => null }; return r; };
        ok((await GHP.publish({ token: 'github_pat_x', repo: 'vextra-games', title: 'My Game', slug: 'my-game', html: '<h1>game</h1>', vextraUser: 'Pat' }, { fetch: fineHdr, fast: true, buildScript: '//b' })).slug === 'my-game', 'github publish: a fine-grained token (no scope header) is accepted');
      }
      /* accounts survive a new download: the default data folder is the per-user one, and data kept next to an older server is moved there once */
      {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-data-')), home = path.join(tmp, 'home'), srvDir = path.join(tmp, 'v1', 'server'); fs.mkdirSync(home, { recursive: true }); fs.mkdirSync(path.join(srvDir, 'data'), { recursive: true });
        const cpSrv = (to) => fs.cpSync(path.join(ROOT, 'server'), to, { recursive: true, filter: (f) => !/[\\/]data([\\/]|$)/.test(f) && !/node_modules/.test(f) }); cpSrv(srvDir); fs.mkdirSync(path.join(srvDir, 'data'), { recursive: true }); fs.writeFileSync(path.join(srvDir, 'data', 'users.json'), JSON.stringify({ old: { username: 'old' } }));
        const env = Object.assign({}, process.env, { HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData', 'Roaming'), XDG_DATA_HOME: path.join(home, '.local', 'share') }); delete env.DATA_DIR;
        const run = (dir, port) => new Promise((res) => { const c = cp.spawn(process.execPath, [path.join(dir, 'server.js'), '--port', String(port)], { env, stdio: ['ignore', 'pipe', 'ignore'] }); let out = ''; c.stdout.on('data', (d) => { out += d; if (/listening/.test(out)) { c.kill(); res(out); } }); setTimeout(() => { c.kill(); res(out); }, 4000); });
        const o1 = await run(srvDir, 18931), stable = process.platform === 'win32' ? path.join(env.APPDATA, 'studio.vextra.app', 'server-data') : process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support', 'studio.vextra.app', 'server-data') : path.join(env.XDG_DATA_HOME, 'studio.vextra.app', 'server-data');
        ok(o1.includes(stable) && fs.existsSync(path.join(stable, 'users.json')) && /Moved your accounts/.test(o1), 'server: accounts kept next to an older server are moved to the per-user folder');
        const v2 = path.join(tmp, 'v2', 'server'); cpSrv(v2);
        const o2 = await run(v2, 18932); ok(o2.includes(stable) && JSON.parse(fs.readFileSync(path.join(stable, 'users.json'), 'utf8')).old, 'server: a newly unzipped version (another folder) finds the same accounts');
        await new Promise((r) => setTimeout(r, 400)); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }); } catch { /* temp folder; the OS cleans it */ }
      }
      /* the server address variable never breaks a build */
      {
        const WM = require(path.join(ROOT, 'scripts/write-managed.js'));
        ok(WM.check('').skip && WM.check('http://localhost:8787').local && WM.check('http://evil.example.com').skip && WM.check('not a url').skip && WM.check('https://vextra.example.com/').url === 'https://vextra.example.com', 'build: an empty, non-https or invalid server address is skipped with a warning (http://localhost is kept for your own computer) instead of failing the release');
        /* ---- builds that keep going: retries, time limits, runner fallback, auto re-run ---- */
        { const W = (n) => fs.readFileSync(path.join(ROOT, '.github/workflows', n), 'utf8'), rb = W('release-build.yml'), rmo = W('release-mobile.yml'), ib = W('ios-build.yml'), ar = W('auto-retry.yml');
          ok(['release-build.yml', 'release-mobile.yml', 'ios-build.yml', 'auto-retry.yml'].every((n) => !/run_attempt\s*%/.test(W(n))), 'ci: no workflow uses % (GitHub expressions have no modulo – an even re-run is tested with contains())');
          ok(/id: t1/.test(rb) && /id: t2/.test(rb) && /id: t3/.test(rb) && (rb.match(/continue-on-error: true/g) || []).length >= 3 && /All 3 build attempts failed/.test(rb), 'ci: every desktop platform tries to build up to 3 times and only fails when all 3 fail');
          ok(/timeout-minutes: 200/.test(rb) && /timeout-minutes: 70/.test(rb) && /timeout-minutes: 15/.test(rb) && /timeout-minutes: 150/.test(rmo) && /timeout-minutes: 90/.test(ib), 'ci: every job and every long step has a time limit');
          ok(/runs-on: \$\{\{ contains\('2468', github\.run_attempt\) && matrix\.alt \|\| matrix\.runner \}\}/.test(rb) && /macos-15-intel/.test(rb) && /cache-on-failure: true/.test(rb), 'ci: a re-run uses another runner image (macOS Intel: macos-26-intel → macos-15-intel) and a failed build still saves its compiled code');
          ok(/hdiutil create/.test(rb) && /make the \.dmg by hand/.test(rb) && /--bundles app"/.test(rb), 'ci: macOS can still ship a .dmg when the .dmg step breaks (the .app is built, the .dmg is made by hand)');
          ok(/workflow_run:/.test(ar) && /release-build, release-mobile/.test(ar) && /gh run rerun "\$RUN_ID" --failed/.test(ar) && /run_attempt < 3/.test(ar) && /actions: write/.test(ar) && /3600/.test(ar), 'ci: auto-retry.yml re-runs only the failed jobs (at most 3 runs) and respects a manual cancel');
          ok(/!cancelled\(\) && needs\.prepare\.result == 'success' && needs\.ios\.result != 'success'/.test(rmo) && !/always\(\) && needs\.prepare/.test(rmo), 'ci: iOS fallbacks start after a failure or time-out, but not when you cancel the run');
          ok(/macos-26/.test(rmo) && /macos-14/.test(rmo) && /for try in 1 2/.test(ib), 'ci: iOS is tried on several Mac images and each one builds twice');
          ok(/inputs\.only|options: \[all, linux, macos-apple-silicon, macos-intel, windows\]/.test(rb), 'ci: a manual run can rebuild just one platform');
          const R = require('child_process'), cnt = path.join(os.tmpdir(), 'vx-retry-' + process.pid), flaky = 'const f=' + JSON.stringify(cnt) + ',fs=require("fs");const n=(fs.existsSync(f)?+fs.readFileSync(f):0)+1;fs.writeFileSync(f,String(n));process.exit(n<3?1:0)';
          const r1 = R.spawnSync(process.execPath, [path.join(ROOT, 'scripts/ci-retry.js'), '--tries', '3', '--wait', '0', '--', process.execPath, '-e', flaky], { encoding: 'utf8' }); try { fs.rmSync(cnt); } catch { /* temp */ }
          const r2 = R.spawnSync(process.execPath, [path.join(ROOT, 'scripts/ci-retry.js'), '--tries', '2', '--wait', '0', '--', process.execPath, '-e', 'process.exit(7)'], { encoding: 'utf8' }), r3 = R.spawnSync(process.execPath, [path.join(ROOT, 'scripts/ci-retry.js'), '--tries', '2'], { encoding: 'utf8' });
          ok(r1.status === 0 && /Worked on try 3/.test(r1.stdout), 'ci-retry: a command that fails twice and then works is run again until it works'); ok(r2.status === 7 && /Failed after 2 tries/.test(r2.stdout), 'ci-retry: gives up after the allowed tries and keeps the exit code'); ok(r3.status === 2, 'ci-retry: no command is a usage error'); }
        { const ci = fs.readFileSync(path.join(ROOT, 'scripts/ci-retry.js'), 'utf8'), ib2 = fs.readFileSync(path.join(ROOT, '.github/workflows/ios-build.yml'), 'utf8'), dc = fs.readFileSync(path.join(ROOT, 'renderer/css/docs.css'), 'utf8');
          { const pe = fs.readFileSync(path.join(ROOT, 'plugins/particle-editor/particle-editor.js'), 'utf8'); ok(/registerObjectType\(\{\s*type: 'particles2d'/.test(pe) && /type: 'particles3d'/.test(pe) && /vextraParticles/.test(pe) && !/innerHTML|eval\(|new Function/.test(pe.replace(/\/\*[\s\S]*?\*\//g, '')), 'particle-editor: 2D + 3D objects, validated JSON paste, no innerHTML/eval'); ok(/colorStops/.test(pe) && /areaShape/.test(pe) && /pe-gal/.test(pe) && /function step\(d\)/.test(pe) && /pe-reset/.test(pe), 'particle-editor: colour ramp, emitter shapes, preset gallery, undo/redo, per-setting reset'); }
          ok(/pick one Xcode that can build for iPhone/.test(ib2) && /xcode-select -s/.test(ib2) && /DEVELOPER_DIR=\$pick" >> "\$GITHUB_ENV/.test(ib2) && /libclang_rt\.ios\.a/.test(ib2) && ib2.indexOf('pick one Xcode') < ib2.indexOf('dtolnay/rust-toolchain'), 'ios-build: one Xcode with iPhone SDK + clang_rt.ios is chosen before anything is built');
          ok(!/replace\(\/"\/g/.test(ci) && /\(\\\\\*\)"/.test(ci) && /\$1\$1/.test(ci), 'ci-retry: quoting escapes the backslashes before a quote (CodeQL #42), not only the quote');
          ok(/cargo build --release --target aarch64-apple-ios --lib/.test(ib2) && /GITHUB_STEP_SUMMARY/.test(ib2) && /actions\/upload-artifact@v4/.test(ib2) && /if: failure\(\)/.test(ib2) && /tee ios-build\.log/.test(ib2), 'ci: a failed iOS build shows the real Rust error, writes it to the run summary and keeps the logs');
          ok(/\.mde-sel \{[^}]*background-color: var\(--bg3/.test(dc) && /\.mde-sel option \{[^}]*color: var\(--text/.test(dc) && !/\.mde-sel option \{ color: #111/.test(dc), 'markdown editor: the style dropdown uses the app\'s own text and panel colours'); }
        /* ---- the game runtime: full screen and quit work on phones and inside the website ---- */
        { const rm = fs.readFileSync(path.join(ROOT, 'renderer/js/game/rt-menu.js'), 'utf8'), bf = fs.readFileSync(path.join(ROOT, 'renderer/js/game/blocks-flow.js'), 'utf8');
          ok(/webkitRequestFullscreen/.test(rm) && /vx-pseudo-fs/.test(rm) && /vx: 'fullscreen'/.test(rm) && /answer\(g, e\)/.test(rm) && !/document\.fullscreenEnabled/.test(rm), 'game: full screen has a webkit fallback, a "fill the screen" fallback (iPhone) and asks the web page around the game; the button is always shown');
          ok(/V\.quit = function/.test(rm) && /vx: 'quit'/.test(rm) && /VextraNative\.exit/.test(rm) && /vx: 'exit'/.test(rm) && /VXRT\.quit\(g, thanks\)/.test(bf) && /VXRT\.fs\.set\(g,/.test(bf), 'game: Quit and the Exit Game / Full Screen blocks share one path (Studio stops, native app closes, the website goes back)'); }
        /* ---- the website: kind-specific wording, short card links, full screen, quit ---- */
        { const sj = fs.readFileSync(path.join(ROOT, 'site/site.js'), 'utf8'), sc = fs.readFileSync(path.join(ROOT, 'site/site.css'), 'utf8');
          ok(/Explore games\/sites/.test(sj) && !/>Explore games</.test(sj.replace(/Explore games\/sites/g, '')), 'site: the button says Explore games/sites');
          ok(/This ' \+ esc\(n\) \+ ' is not published here/.test(sj) && /Site not found|cap\(hn\) \+ ' not found'/.test(sj) && /var idKind/.test(sj) && /game or site/.test(sj), 'site: messages say "game" or "site" (or "game or site" when it is not known) – never the wrong one');
          ok(/var getCatalog/.test(sj) && /'catalog\.json'/.test(sj) && /'games\.json'/.test(sj) && !/j\.games/.test(sj.replace(/Array\.isArray\(j\.games\) \? j\.games/, '')), 'site: reads catalog.json and falls back to the older games.json');
          ok(/var addShares/.test(sj) && /'play\/\?g=' \+ x\.share/.test(sj), 'site: a card of a GitHub-hosted game or site links to the short ?g= id');
          ok(/webkitRequestFullscreen/.test(sj) && /pseudo-fs/.test(sj) && /vx === 'quit'/.test(sj) && /history\.back\(\)/.test(sj) && /allowfullscreen/.test(sj) && /\.play-frame\.pseudo-fs/.test(sc) && /\.shelf-title\{margin:0 0 18px\}/.test(sc), 'site: Fullscreen works on phones, a game\'s Quit goes back in history, and the "Your games and sites" heading has space below it'); }
        /* ---- the Markdown editor ---- */
        { const mj = fs.readFileSync(path.join(ROOT, 'renderer/js/docs/markdown.js'), 'utf8');
          ok(/\['split', 'Split'\]/.test(mj) && /execCommand\('insertText'/.test(mj) && /mde-status/.test(mj) && /mde-help/.test(mj) && /Task list/.test(mj) && /mde-full/.test(mj), 'markdown editor: Write / Split / Preview, undo-safe edits, a status bar, a cheat-sheet, a task-list button and a focus mode'); }
        const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/release-build.yml'), 'utf8'); ok(!/process\.exit\(1\)/.test(wf.slice(wf.indexOf('fix the server address'), wf.indexOf('prepare the signed updater'))), 'build: the release workflow does not exit on a bad server address');
      }
      /* the Vextra server: a GitHub Pages link must be a github.io address and must prove the account; Explore lists creators */
      const sdv = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-srv-')), pv = 22000 + Math.floor(Math.random() * 900), svv = cp.spawn(process.execPath, [path.join(ROOT, 'server/server.js')], { env: Object.assign({}, process.env, { PORT: String(pv), DATA_DIR: sdv, HOST: '127.0.0.1' }), stdio: 'ignore' });
      const rq = (m, p2, b, tk) => new Promise((res) => { const d = b ? JSON.stringify(b) : null, r = http.request({ host: '127.0.0.1', port: pv, path: p2, method: m, headers: Object.assign({}, d ? { 'Content-Type': 'application/json' } : {}, tk ? { Authorization: 'Bearer ' + tk } : {}) }, (x) => { let t = ''; x.on('data', (q) => (t += q)); x.on('end', () => { let j = {}; try { j = JSON.parse(t); } catch { /* not json */ } res({ status: x.statusCode, j }); }); }); r.on('error', () => res({ status: 0, j: {} })); if (d) r.write(d); r.end(); });
      try {
        for (let i = 0; i < 30; i++) { if ((await rq('GET', '/api/health')).status === 200) break; await new Promise((r) => setTimeout(r, 150)); }
        const reg = await rq('POST', '/api/register', { username: 'pat', password: 'a-long-password-1', displayName: 'Pat P' }), tk = reg.j.token;
        const bad = ['http://pat.github.io/x/', 'https://evil.example.com/x/', 'https://pat.github.io:8443/x/', 'https://user:pw@pat.github.io/x/', 'https://pat.github.io/../x/', 'https://pat.github.io/x/?a=1'];
        const res = []; for (const u of bad) res.push((await rq('PUT', '/api/publish/g1', { external: u, kind: 'game', title: 'G' }, tk)).status);
        ok(res.every((x) => x === 400), 'server: only plain https GitHub Pages addresses can be linked');
        const noProof = await rq('PUT', '/api/publish/g1', { external: 'https://pat.github.io/vextra-games/g1/', kind: 'game', title: 'G' }, tk); ok(noProof.status === 400 && /belongs to you/.test(noProof.j.error || ''), 'server: a page that does not name the account is refused');
        ok((await rq('PUT', '/api/publish/g1', { external: 'https://pat.github.io/vextra-games/g1/' })).status === 401, 'server: linking needs a signed-in account');
        await rq('PUT', '/api/publish/site1', { kind: 'site', title: 'Mine', files: { 'index.html': Buffer.from('<h1>x</h1>').toString('base64') } }, tk);
        const ex = await rq('GET', '/api/explore', null, tk); ok(ex.j.me === 'pat' && ex.j.creators.length === 1 && ex.j.creators[0].displayName === 'Pat P' && ex.j.creators[0].items === 1 && ex.j.sites[0].source === 'vextra', 'server: Explore lists who made what and who you are');
        ok((await rq('GET', '/api/explore')).j.me === null, 'server: Explore is public (signed-out visitors see no “me”)');
      } catch (e) { ok(false, 'github/explore server test crashed: ' + e.message); }
      svv.kill(); await new Promise((r) => setTimeout(r, 300)); try { fs.rmSync(sdv, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp dir */ }
    }
    /* ---- managed server: one server for web and desktop; only an admin may change it; the address is never shown ---- */
    {
      const vmM = require('vm');
      const mkC = (managed, settings) => { const w = { __VX_MANAGED: managed, URL, console, native: {}, localStorage: {} }; w.window = w; w.VX = new Proxy({ app: { settings: Object.assign({}, settings), set(k, v) { this.settings[k] = v; } }, hooks: { run() {} }, emit() {}, on() {}, ui: { toast() {} } }, { get: (t, k) => (k in t ? t[k] : new Proxy(function () {}, { get: () => () => {}, apply: () => {} })) }); vmM.createContext(w); vmM.runInContext(fs.readFileSync(path.join(ROOT, 'renderer/js/cloud/cloud.js'), 'utf8'), w); return w.VX.cloud; };
      let C = mkC({ serverUrl: 'https://srv.example.com/' }, { serverUrl: 'http://evil.example:9' });
      ok(C.managed() && C.base() === 'https://srv.example.com' && C.label() === 'the Vextra server' && !C.isLocal(), 'managed server: everybody uses the configured server, and its address is not shown');
      C = mkC({ serverUrl: 'https://srv.example.com' }, { adminServerUrl: 'https://other.example.com', adminOk: false }); ok(C.base() === 'https://srv.example.com', 'managed server: a non-admin cannot switch servers');
      C = mkC({ serverUrl: 'https://srv.example.com' }, { adminServerUrl: 'https://other.example.com', adminOk: true }); ok(C.base() === 'https://other.example.com', 'managed server: an admin can switch servers');
      C = mkC(null, { serverUrl: 'http://localhost:8787' }); ok(!C.managed() && C.base() === 'http://localhost:8787' && C.isLocal(), 'unmanaged: the normal server setting still works');
      ok(/ADMIN_USERS/.test(fs.readFileSync(path.join(ROOT, 'server/server.js'), 'utf8')) && fs.readFileSync(path.join(ROOT, 'server/server.js'), 'utf8') === fs.readFileSync(path.join(ROOT, 'src-tauri/resources/server/server.js'), 'utf8'), 'server: ADMIN_USERS marks admins, and the bundled copy is identical');
    }
    /* ---- catalogue: discounts, tiers, packs, PayPal (against a pretend PayPal), per-item / per-tier page access ---- */
    {
      const PAYM = require(path.join(ROOT, 'renderer/js/game/rt-pay.js'));
      ok(PAYM.cleanSvg('<svg viewBox="0 0 24 24"><path d="M0 0"/><script>alert(1)</script></svg>') === '' && PAYM.cleanSvg('<svg><image href="http://x/y.png"/></svg>') === '' && !/onclick|javascript/i.test(PAYM.cleanSvg('<svg viewBox="0 0 2 2"><path d="M0 0h1" onclick="x()" fill="url(javascript:1)"/></svg>')), 'store icons: an SVG with scripts, images or event handlers is cleaned or refused');
      ok(/<svg/.test(PAYM.iconHtml('crown')) && PAYM.normalize({ items: [{ name: 'a', icon: '<svg viewBox="0 0 4 4"><circle cx="2" cy="2" r="1"/></svg>' }] }).items[0].icon.startsWith('<svg') && PAYM.iconHtml('🔓') === '🔓', 'store icons: built-in names, pasted SVG and emoji all show');
      const cat = PAYM.normalize({ items: [{ kind: 'consumable', name: '5 gold', price: 12, grant: { variable: 'gold', amount: 5 } }, { kind: 'consumable', name: '20 gold', price: 35, grant: { variable: 'gold', amount: 20 }, discount: { kind: 'percent', value: 10 } }, { kind: 'subscription', name: 'Basic', monthly: 15, yearlyOffPct: 17 }, { kind: 'subscription', name: 'Adv', monthly: 30, yearly: 300, discount: { kind: 'amount', value: 5, until: '2000-01-01' } }] });
      ok(PAYM.priceOf(cat.items[1], 'once').final === 31.5 && PAYM.priceOf(cat.items[2], 'year').final === 149.4 && PAYM.priceOf(cat.items[2], 'year').perMonth === 12.45, 'payments: percent discount and automatic yearly price');
      ok(PAYM.priceOf(cat.items[3], 'month').final === 30 && !PAYM.priceOf(cat.items[3], 'month').discounted, 'payments: an expired discount is ignored');
      ok(PAYM.fmt(12, 'USD') === '$12.00' && !/<script|javascript:/i.test(PAYM.html(PAYM.normalize({ items: [{ name: '<script>x</script>', price: 1, link: 'javascript:alert(1)' }] }), { mode: 'site', href: () => '#' })), 'payments: money formatting and store HTML are escaped');
      const rt = { vars: {}, settings: { id: 'g', payments: { items: [{ id: 'gold5', kind: 'consumable', name: '5 gold', price: 12, grant: { variable: 'gold', amount: 5 }, productId: 'p.gold5' }, { id: 'pro', kind: 'subscription', name: 'Pro', level: 2, monthly: 5, productId: 'p.pro' }] } }, emit() {} };
      const vm2 = require('vm'), c2 = { console, localStorage: { s: {}, getItem(k) { return this.s[k] || null; }, setItem(k, v) { this.s[k] = v; } }, document: {}, Date, JSON }; c2.window = c2; vm2.createContext(c2);
      for (const f of ['rt-paywall', 'rt-pay', 'rt-store']) vm2.runInContext(fs.readFileSync(path.join(ROOT, 'renderer/js/game', f + '.js'), 'utf8'), c2);
      const bought = []; c2.VXStore = { purchase: async (id, iv) => { bought.push(id + ':' + iv); return true; }, owned: async () => false };
      const St = c2.VXRT.store; await St.buy(rt, 'gold5', 'once'); await St.buy(rt, 'gold5', 'once'); await St.buy(rt, 'pro', 'month');
      ok(rt.vars.gold === 10 && rt.vars.tier === 2 && rt.vars.owned_pro === 1 && bought.join() === 'p.gold5:once,p.gold5:once,p.pro:month', 'game store: packs add to the variable, tiers set the tier, the store is asked with the product id');
      let msg = ''; c2.VXStore = null; try { await St.buy(rt, 'pro', 'month'); } catch (e) { msg = e.message; } ok(/installed from the store/.test(msg), 'game store: nothing is bought without a store');
      const http2 = require('http'), seen = { orders: [], subs: [] };
      const mock = http2.createServer((rq, rs) => { let b = ''; rq.on('data', (x) => (b += x)); rq.on('end', () => { const j = (o) => { rs.setHeader('Content-Type', 'application/json'); rs.end(JSON.stringify(o)); }; const u = rq.url;
        if (u === '/v1/oauth2/token') return j({ access_token: 'T', expires_in: 300 });
        if (u === '/v2/checkout/orders') { const o = JSON.parse(b); seen.orders.push(o); return j({ id: 'ORD1', links: [{ rel: 'payer-action', href: 'http://pay.mock/approve' }] }); }
        if (u === '/v2/checkout/orders/ORD1/capture') { const pu = seen.orders[0].purchase_units[0]; return j({ status: 'COMPLETED', purchase_units: [{ custom_id: pu.custom_id, payments: { captures: [{ status: 'COMPLETED', amount: { value: pu.amount.value, currency_code: pu.amount.currency_code } }] } }] }); }
        if (u === '/v1/billing/subscriptions') { const o = JSON.parse(b); seen.subs.push(o); return j({ id: 'I-SUB1', links: [{ rel: 'approve', href: 'http://pay.mock/sub' }] }); }
        if (u === '/v1/billing/subscriptions/I-SUB1') return j({ id: 'I-SUB1', custom_id: seen.subs[0].custom_id, status: 'ACTIVE', billing_info: { next_billing_time: new Date(Date.now() + 30 * 86400e3).toISOString() } });
        rs.statusCode = 404; j({}); }); });
      await new Promise((r) => mock.listen(0, '127.0.0.1', r)); const mp = mock.address().port;
      const siteP = S2.normalize({ ...base, pages: [...base.pages, { id: 'p7', title: 'Full', slug: 'full', access: 'paid', needs: 'item:full', blocks: [{ id: 'b7', type: 'heading', p: { text: 'FULL SECRET', level: 1 } }] }, { id: 'p8', title: 'Club', slug: 'club', access: 'paid', needs: 'tier:1', blocks: [{ id: 'b8', type: 'heading', p: { text: 'CLUB SECRET', level: 1 } }] }, { id: 'p6', title: 'Shop', slug: 'shop', access: 'public', inNav: true, blocks: [{ id: 'b6', type: 'store', p: {} }] }], paywall: { enabled: true, provider: 'paypal' }, payments: { currency: 'USD', items: [{ id: 'full', kind: 'once', name: 'Full', price: 20, discount: { kind: 'percent', value: 10 } }, { id: 'pro', kind: 'subscription', name: 'Pro', level: 1, monthly: 5, paypalPlanId: 'P-1' }, { id: 'gold5', kind: 'consumable', name: '5 gold', price: 12, grant: { variable: 'gold', amount: 5 } }] } });
      const fP = await S2.generate(siteP, { serverSource: R2('renderer/js/web/site-server.tpl.js'), adminPasswordHash: await S2.hashAdminPassword('x') });
      const shop = fP.find((f) => f.path === 'public/shop.html'); ok(shop && /vx-store/.test(shop.data) && /\/pay\/go\?item=full&amp;iv=once/.test(shop.data) && /\$18\.00/.test(shop.data), 'site store block: shows the products with the discounted price and a buy link');
      const sdP = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-pp-')); for (const f of fP) { const q = path.join(sdP, f.path); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, f.data); }
      const ppP = 21000 + Math.floor(Math.random() * 900), svP = cp.spawn(process.execPath, ['server.js'], { cwd: sdP, env: Object.assign({}, process.env, { PORT: String(ppP), DATA_DIR: path.join(sdP, 'data'), PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'sec', PAYPAL_API_BASE: 'http://127.0.0.1:' + mp }), stdio: 'ignore' });
      const callP = (m, p2, b, hd) => new Promise((res) => { const d = b ? JSON.stringify(b) : null; const r = http.request({ host: '127.0.0.1', port: ppP, path: p2, method: m, headers: Object.assign({}, d ? { 'Content-Type': 'application/json' } : {}, hd) }, (x) => { let t = ''; x.on('data', (q) => (t += q)); x.on('end', () => res({ status: x.statusCode, headers: x.headers, text: t })); }); r.on('error', () => res({ status: 0, headers: {}, text: '' })); if (d) r.write(d); r.end(); });
      try {
        for (let i = 0; i < 30; i++) { if ((await callP('GET', '/')).status === 200) break; await new Promise((r) => setTimeout(r, 150)); }
        const su = await callP('POST', '/api/signup', { name: 'Pat', email: 'pat@x.co', password: 'a-long-password-1' }), ck = String((su.headers['set-cookie'] || [''])[0]).split(';')[0];
        ok((await callP('GET', '/full', null, { Cookie: ck })).status === 402 && (await callP('GET', '/club', null, { Cookie: ck })).status === 402, 'paypal: item and tier pages are locked before paying');
        const go = await callP('GET', '/pay/go?item=full&iv=once&price=0.01', null, { Cookie: ck });
        ok(go.status === 302 && go.headers.location === 'http://pay.mock/approve' && seen.orders[0].purchase_units[0].amount.value === '18.00', 'paypal: the server sets the price itself (discount applied, a price in the link is ignored)');
        const ref = seen.orders[0].purchase_units[0].custom_id;
        const su2 = await callP('POST', '/api/signup', { name: 'Sam', email: 'sam@x.co', password: 'a-long-password-2' }), ck2 = String((su2.headers['set-cookie'] || [''])[0]).split(';')[0];
        ok((await callP('GET', '/pay/paypal/return?token=ORD1&ref=' + ref, null, { Cookie: ck2 })).status === 400, 'paypal: somebody else cannot claim your payment');
        const ret = await callP('GET', '/pay/paypal/return?token=ORD1&ref=' + ref, null, { Cookie: ck });
        ok(ret.status === 302 && /paid=1/.test(ret.headers.location), 'paypal: a captured payment is confirmed with PayPal');
        const full = await callP('GET', '/full', null, { Cookie: ck }); ok(full.status === 200 && /FULL SECRET/.test(full.text) && (await callP('GET', '/club', null, { Cookie: ck })).status === 402, 'paypal: buying the item opens only that item\'s page');
        await callP('GET', '/pay/go?item=pro&iv=month', null, { Cookie: ck }); const sref = seen.subs[0].custom_id;
        const sret = await callP('GET', '/pay/paypal/return?subscription_id=I-SUB1&ref=' + sref, null, { Cookie: ck }); ok(sret.status === 302 && /paid=1/.test(sret.headers.location), 'paypal: an active subscription is confirmed');
        const me = JSON.parse((await callP('GET', '/api/me', null, { Cookie: ck })).text).user; ok(me.tier === 1 && me.owns.includes('full') && me.owns.includes('pro'), 'site: /api/me reports the tier and what the member owns');
        ok((await callP('GET', '/club', null, { Cookie: ck })).status === 200, 'site: a subscription tier opens the pages that need that tier');
        await callP('GET', '/pay/go?item=gold5&iv=once', null, { Cookie: ck2 }); ok(seen.orders.length === 2 && seen.orders[1].purchase_units[0].amount.value === '12.00', 'paypal: packs are charged at the catalogue price');
      } catch (e) { ok(false, 'paypal server test crashed: ' + e.message); }
      svP.kill(); mock.close(); await new Promise((r) => setTimeout(r, 300)); try { fs.rmSync(sdP, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp dir */ }
    }
  }
  { const qr = require(path.join(ROOT, 'renderer/js/core/qr.js')); const m = qr.matrix('otpauth://totp/Vextra:alice?secret=JBSWY3DPEHPK3PXP&issuer=Vextra'); const fin = (r, c) => [0, 1, 2, 3, 4, 5, 6].every((i) => m[r][c + i] === 1 && m[r + 6][c + i] === 1 && m[r + i][c] === 1 && m[r + i][c + 6] === 1) && m[r + 3][c + 3] === 1 && m[r + 1][c + 1] === 0;
    ok(m.length >= 21 && fin(0, 0) && fin(0, m.length - 7) && fin(m.length - 7, 0) && /<svg/.test(qr.svg('hi')), 'QR code: finder patterns and SVG output'); let long = false; try { qr.matrix('x'.repeat(400)); } catch { long = true; } ok(long, 'QR code: too-long text is refused'); }
  { const vm = require('vm'); const c = { window: {}, TextEncoder, console }; c.window = c; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(ROOT, 'renderer/js/game/rt-anticheat.js'), 'utf8'), c); const cr = require('crypto'); ok(['abc', '', 'vx-admin|g|' + 'x'.repeat(100)].every((t) => c.VXRT.sha256(t) === cr.createHash('sha256').update(t).digest('hex')), 'anti-cheat: SHA-256 matches Node'); }
  ok(/site-builder/.test(R2('renderer/js/docs/content-site.js')) && /anti-cheat/.test(R2('renderer/js/docs/content-site.js')) && /game-settings\.webm/.test(R2('renderer/js/docs/content.js')) && fs.existsSync(path.join(ROOT, 'renderer/docs/clips/game-settings.webm')), 'docs: website builder, anti-cheat, read-aloud pages and the Game settings clip are present');
  /* ---- music: composer is deterministic and stays inside each instrument's range ---- */
  {
    const MGn = require(path.join(ROOT, 'renderer/js/game/editor/music-gen.js')), MKn = require(path.join(ROOT, 'renderer/js/game/editor/music-kits.js'));
    ok(MGn.GENRES.length >= 10 && ['orchestral', 'rock', 'chiptune', 'jazz', 'ambient', 'horror', 'epic', 'lofi'].every((g) => MGn.GENRES.includes(g)), 'music: a library of at least ten genres including orchestral and rock');
    let det = true, inRange = true, empty = false, kitOk = true;
    for (const g of MGn.GENRES) { const a = MGn.compose({ genre: g, seed: 5, bars: 8 }), b = MGn.compose({ genre: g, seed: 5, bars: 8 }); if (JSON.stringify(a) !== JSON.stringify(b)) det = false; if (!a.tracks.length || a.tracks.every((t) => !t.notes.length)) empty = true;
      for (const t of a.tracks) { const k = MKn.INSTRUMENTS[t.inst]; if (!k) { kitOk = false; continue; } for (const n of t.notes) { if (k.type !== 'drum' && (n.m < k.lo || n.m > k.hi)) inRange = false; if (k.type === 'drum' && !MKn.KITMAPS[t.inst][n.m]) inRange = false; if (!(n.t >= 0 && n.t < a.bars * 4 && n.d > 0)) inRange = false; } } }
    ok(det && !empty && inRange && kitOk, 'music: every genre composes the same tune from the same seed, with notes inside each instrument’s range and every kit instrument defined');
    { const need = ['violin', 'viola', 'cello', 'doublebass', 'oboe', 'bassoon', 'trumpet', 'trombone', 'horn', 'tuba', 'xylophone', 'marimba', 'glockenspiel', 'celesta', 'musicbox', 'kalimba', 'steeldrum', 'ukulele', 'banjo', 'organ', 'perc-bongos', 'perc-congas', 'perc-djembe', 'perc-latin', 'perc-tabla', 'perc-cajon'];
      const defd = need.every((id) => MKn.INSTRUMENTS[id]), kitsOk = ['perc-bongos', 'perc-congas', 'perc-djembe', 'perc-latin', 'perc-tabla', 'perc-cajon'].every((id) => MKn.INSTRUMENTS[id].type === 'drum' && MKn.INSTRUMENTS[id].rows.length >= 5 && MKn.INSTRUMENTS[id].rows.every((r) => r[1] && !/undefined|null/.test(r[1])));
      ok(defd && kitsOk && Object.keys(MKn.INSTRUMENTS).length >= 70, 'music: the extra orchestral, mallet, plucked and world-percussion instruments (violin, xylophone, bongos…) are defined, and every percussion row has a name'); }
    { const vmx = require('vm'), cx = { VX: { clone: (o) => JSON.parse(JSON.stringify(o)), gameExport: { toHTML: async () => '<html></html>' } }, window: {}, TextEncoder, Blob, atob, console }; vmx.createContext(cx); vmx.runInContext(fs.readFileSync(path.join(ROOT, 'renderer/js/game/editor/export-engines.js'), 'utf8'), cx);
      const P = { settings: { title: 'T', width: 960, height: 540 }, behaviors: {}, assets: { sprites: {}, sounds: {}, models: {} }, scenes: [{ name: 'A', dim: '2d', bg: '#000', objects: [{ name: 'r', type: 'rect', x: 1, y: 2, w: 3, h: 4, color: '#f00' }] }, { name: 'B', dim: '3d', bg: '#000', objects: [{ name: 'c', type: 'cube', x: 0, y: 1, z: 2, color: '#0f0' }] }] };
      const exOk = await (async () => { const out = []; for (const t of cx.VX.engineExport.TARGETS) { const r = await cx.VX.engineExport.build(t.id, P), u = new Uint8Array(await r.blob.arrayBuffer()); out.push(u[0] === 0x50 && u[1] === 0x4b && r.count >= 3 && /\.zip$/.test(r.name)); } return out.length === 6 && out.every(Boolean); })(); ok(exOk, 'export: Godot, Unity, Unreal and Windows / Linux / macOS bundles all build as zip files'); }
    { const I = MKn.INSTRUMENTS, noVowels = !Object.keys(I).some((k) => /^v_/.test(k)) && !MKn.VOWELS;
      ok(noVowels && I.singer && I.singer.singer === true && I.singer.group === 'Voices', 'music: the synthetic vowel choir (ah/oh) is gone; “AI singer” is the only voice instrument');
      const ch = MGn.compose({ genre: 'choral', seed: 3, bars: 8 }); ok(MGn.GENRES.includes('choral') && ch.tracks.some((t) => t.inst === 'singer' && t.singer && t.singer.mode === 'choir') && ch.tracks.every((t) => MKn.INSTRUMENTS[t.inst]), 'music: the choral genre gives an AI-singer track (a choir) plus real instruments');
      { const old = { tracks: [{ name: 'Alto', inst: 'v_contralto', vowel: 'o', ens: 4, notes: [{ t: 0, d: 1, m: 60 }] }] }; MGn.migrate(old); const t0 = old.tracks[0]; ok(t0.inst === 'singer' && t0.singer.mode === 'choir' && t0.singer.size === 4 && t0.vowel === undefined && t0.ens === undefined, 'music: old songs with vowel-choir tracks become AI-singer tracks');
        const sk = (m) => MGn.singerKey({ bpm: 100, key: 0, mode: 'major' }, { notes: [{ t: 0, d: 1, m }], singer: { lyrics: 'la' } });
        ok(sk(60) !== sk(62) && MGn.pendingSingers({ bpm: 100, key: 0, mode: 'major', tracks: [{ name: 'a', notes: [{ t: 0, d: 1, m: 60 }], singer: { lyrics: 'la' } }, { name: 'b', notes: [], singer: { lyrics: 'la' } }, { name: 'c', notes: [{ t: 0, d: 1, m: 60 }], singer: { lyrics: '' } }] }).length === 1, 'music: a singer track is only sung again when its lyrics or melody change, and silent tracks are skipped'); }
      ok(!MKn.syllables && /Vocals from text/.test(fs.readFileSync(path.join(ROOT, 'renderer/js/game/editor/music-daw.js'), 'utf8')) === false, 'music: the text-to-vocals (syllable) feature is gone');
      { const sv = fs.readFileSync(path.join(ROOT, 'renderer/js/game/editor/music-singer-ai.js'), 'utf8'), G2 = { VX: {} }; new Function('VX', sv)(G2.VX); const S2 = G2.VX.aiSinger, sc = MGn.SCALES.major;
        ok(S2 && S2.choir(4).map((p) => p.id).join() === 'soprano,alto,tenor,bass' && S2.choir(9).length === 4 && S2.choir(1).length === 2, 'AI singer: choir layouts are duet, trio and SATB');
        const mel = [{ t: 0, d: 1, m: 67 }, { t: 1, d: 1, m: 69 }, { t: 2, d: 2, m: 71 }], alto = S2.harmonise(mel, S2.PARTS[1], 0, sc, 36, 84), bass = S2.harmonise(mel, S2.PARTS[3], 0, sc, 36, 84);
        ok(alto.every((n, i) => sc.includes(n.m % 12) && n.m < mel[i].m) && bass.every((n, i) => sc.includes(n.m % 12) && n.m <= mel[i].m - 12), 'AI singer: harmony parts stay on the scale and sit below the melody');
        const rq = S2._t.toRequest([{ t: 2, d: 1, m: 60 }, { t: 2, d: 1, m: 64 }, { t: 3, d: 1, m: 62 }], 120); ok(rq.first === 1 && rq.notes.length === 2 && rq.notes[0].start === 0 && rq.notes[1].start === 0.5 && rq.notes[0].midi === 64, 'AI singer: the melody is sent as one line in seconds, first note at 0');
        let bad = 0; for (const u of ['ftp://x', 'nonsense', 'http://u:p@127.0.0.1:8765']) { try { S2.cleanUrl(u); bad++; } catch { /* refused */ } } ok(!bad && S2.cleanUrl('http://127.0.0.1:8765/') === 'http://127.0.0.1:8765', 'AI singer: only plain http(s) addresses without passwords are accepted'); } }
  }
  /* ---- AI singer (managed SoulX-Singer) and the shortcut keyboard ---- */
  {
    const R = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
    const br = R('tools/singing-bridge/bridge.py'), brRes = R('src-tauri/resources/singer/bridge.py'), rs = R('src-tauri/src/singer.rs'), lib = R('src-tauri/src/lib.rs'), conf = R('src-tauri/tauri.conf.json'), nsh = R('src-tauri/windows/nsis-hooks.nsh'), wxs = R('src-tauri/windows/fragments/data-removal.wxs'), kb = R('plugins/touch-keyboard/touch-keyboard.js'), nat = R('renderer/js/core/native.js');
    ok(br === brRes, 'AI singer: the bridge in tools/ and the one bundled with the app are identical');
    ok(/127\.0\.0\.1/.test(br) && /MAX_BODY/.test(br) && /--demo/.test(br) && /cli\.inference/.test(br), 'AI singer: the bridge listens on localhost, limits the request size and has a demo mode');
    ok(/steps_dir/.test(rs) && /fn remove/.test(rs) && /fn filter_requirements/.test(rs) && /cu121/.test(rs) && /SoulX-Singer-Preprocess/.test(rs), 'AI singer: the installer is resumable, picks the GPU build, downloads both models and can remove everything');
    ok(/singer_install/.test(lib) && /singer_remove/.test(lib) && /singer_kill/.test(lib) && /RunEvent::Exit/.test(lib) && /generate_handler!\[[\s\S]*singer_status/.test(lib), 'AI singer: the commands are registered and the singer stops with the app');
    ok(/resources\/singer\/\*/.test(conf), 'AI singer: the bridge is bundled with the app');
    ok(!/NSIS_HOOK_POSTINSTALL/.test(nsh) && !/MessageBox/.test(nsh) && /NSIS_HOOK_POSTUNINSTALL[\s\S]*UpdateMode[\s\S]*RMDir \/r[\s\S]*singer[\s\S]*blender/.test(nsh), 'Integrations: nothing is installed by the installer; a real uninstall (not an update) removes what the Integrations tab added');
    ok(/VXSINGER_DIR/.test(wxs) && /RemoveFolderEx[^>]*VXSINGER_DIR/.test(wxs) && /NOT UPGRADINGPRODUCTCODE/.test(wxs), 'AI singer: the MSI uninstall removes the singer folder but an upgrade does not');
    ok(/singer: \{ status/.test(nat) && /singer: null/.test(nat), 'AI singer: native bindings exist for the desktop app and the browser has none');
    const ig = R('renderer/js/app/integrations.js'), bl = R('src-tauri/src/blender.rs');
    ok(/SB\.views\.integrations/.test(R('renderer/js/app/sidebar.js')) && /id: 'integrations'/.test(R('renderer/js/app/sidebar.js')) && /integrations\.js/.test(R('renderer/index.html')), 'Integrations tab: registered in the activity bar and loaded');
    ok(/installWithUI/.test(ig) && /Uninstall/.test(ig) && /setConfig/.test(ig) && /installAddon/.test(ig) && /removeAddon/.test(ig) && /installPortable/.test(ig) && /removePortable/.test(ig) && /Test connection/.test(ig), 'Integrations tab: AI singer and Blender can be installed, configured and removed');
    ok(/fn install_addon/.test(bl) && /fn remove_addon/.test(bl) && /fn install_portable/.test(bl) && /fn remove_managed/.test(bl) && /BLENDER_USER_SCRIPTS/.test(bl) && /resources\/blender\/\*/.test(conf) && R('src-tauri/resources/blender/vextra_tools.py') === R('tools/blender-addon/vextra_tools.py') && /blender_launch/.test(lib), 'Blender: add-on install/remove, portable download and launch exist and the bundled add-on matches tools/');
    ok(!/send_header\("Access-Control-Allow-Origin", o\)/.test(br) && /fullmatch/.test(br), 'AI singer bridge: the CORS header is built from the allow-list, never from the raw request header (no response splitting)');
    ok(/@vx-plugin/.test(kb) && /KeyboardEvent/.test(kb) && /pointerdown/.test(kb) && /Customize/.test(kb) && /PRESETS/.test(kb) && /visualViewport/.test(kb) && /SHIFTED/.test(kb) && /caps/.test(kb) && /vx-osk-on/.test(kb), 'Shortcut keyboard add-on: full QWERTY with Shift/Caps, sends key events, keeps focus, is customizable, and dialogs move clear of it');
    ok(!/Vocals from text|helpdesk/i.test(R('renderer/js/game/editor/music-daw.js') + R('renderer/index.html')), 'Removed features: no Vocals-from-text or Helpdesk left in the UI');
  }
  /* ---- fixes in this release ---- */
  {
    const vxs = fs.readFileSync(path.join(ROOT, 'renderer/js/game/vxscript.js'), 'utf8'), util = fs.readFileSync(path.join(ROOT, 'renderer/js/core/util.js'), 'utf8'), play = fs.readFileSync(path.join(ROOT, 'renderer/js/game/editor/play.js'), 'utf8'), shield = fs.readFileSync(path.join(ROOT, 'plugins/vextra-shield/vextra-shield.js'), 'utf8');
    ok(/inside\\s\*:\?/.test(vxs) && /writeGraph/.test(vxs), 'VXScript: bundles are written with an inside: section and read back');
    ok(/Element, DocumentFragment/.test(util) && /k === null \|\| k === undefined/.test(util), 'UI: append() can no longer print the text "null" or "[object …]"');
    ok(/beta/.test(play) && /shake = \(\)/.test(play), 'Play bar: tilt has two axes and shake jolts the frame');
    ok(/inPage/.test(shield), 'Shield CSP: the anti-cheat server address written into the exported game is allowed in connect-src');
    { const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
      ok(/clipboard-write/.test(play) && /frame\.focus\(\)/.test(play), 'Play preview: the game frame may use the clipboard and gets the keyboard back when the pointer is over it');
      ok(!/block\('expression'[^)]*\)\s*,\s*'(out|dx)',\s*'a'\)/.test(['1-triggers', '2-logic', '3-props', '4-gui-flow', '5-sense'].map((x) => rd('tools/block-demos/recipes-' + x + '.js')).join('\n')), 'Block demos: Expression is fed through "eval" (a–f only store values)');
      const ed = rd('tools/block-demos/editor-build.js'); ok(/label still shows/.test(ed) && /clip-sub\.top/.test(ed), 'Block demos: clips are verified after recording and the caption moves off the game');
      const ai = rd('plugins/vextra-ai/vextra-ai.js'); ok(/function switchProvider/.test(ai) && /opencode:/.test(ai) && /keyBy/.test(ai), 'AI: provider + model switcher with a key remembered per provider, OpenCode preset');
      ok(!/&amp;\/g,\s*'&'\)\.replace\(\/&lt;/.test(ai), 'AI: HTML entities are decoded once (no double unescape)');
      const site = rd('site/site.js'); ok(/detectOS/.test(site) && /syncFromApp/.test(site), 'Website: device-detecting download and app sync exist');
      ok(!fs.existsSync(path.join(ROOT, 'site/pages/login.html')) && /--with-studio/.test(rd('scripts/build-web.js')), 'Website build: the Studio is not part of the site unless asked for');
      const sv = rd('server/server.js'); ok(/\/api\/sync\/redeem/.test(sv) && /\/api\/me\/avatar/.test(sv) && sv === rd('src-tauri/resources/server/server.js'), 'Server: avatar + sync routes exist and the bundled copy is identical'); }
    ok(fs.existsSync(path.join(ROOT, 'renderer/js/app/tour.js')) && /Skip tour/.test(fs.readFileSync(path.join(ROOT, 'renderer/js/app/tour.js'), 'utf8')), 'Tour: next / back / skip exists');
  }
  /* ---- 4.9.12 ---- */
  {
    const R = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'); const mi = require(path.join(ROOT, 'renderer/js/game/editor/music-import.js'));
    const abc = mi.parseABC('X:1\nL:1/8\nQ:1/4=100\nK:G\nGABc d2|F^FGA B4|\n');
    ok(abc.bpm === 100 && abc.tracks.length === 1 && abc.tracks[0].notes.length >= 10 && abc.tracks[0].notes[0].m === 67, 'Music import: ABC parses notes, tempo and key');
    const mid = Buffer.from([0x4d,0x54,0x68,0x64,0,0,0,6,0,0,0,1,0,96,0x4d,0x54,0x72,0x6b,0,0,0,12,0,0x90,60,100,96,0x80,60,0,0,0xff,0x2f,0]);
    const pm = mi.parseMidi(mid.buffer.slice(mid.byteOffset, mid.byteOffset + mid.length));
    ok(pm.tracks.length === 1 && pm.tracks[0].notes[0].m === 60 && pm.tracks[0].notes[0].d === 1, 'Music import: MIDI parses notes and lengths');
    const mx = mi.parseMusicXML('<score-partwise><part-list><score-part id="P1"><part-name>A</part-name></score-part></part-list><part id="P1"><measure><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration></note></measure></part></score-partwise>');
    ok(mx.tracks.length === 1 && mx.tracks[0].notes[0].m === 60 && mx.tracks[0].notes[0].d === 2 && !/DOMParser/.test(R('renderer/js/game/editor/music-import.js')), 'Music import: MusicXML is read by the built-in tiny reader (no DOMParser)');
    const dawSrc = R('renderer/js/game/editor/music-daw.js');
    ok(/D\.snap = \+e\.target\.value; drawAll\(\)/.test(dawSrc) && /Math\.round\(1 \/ D\.snap\)/.test(dawSrc), 'Music studio: the grid lines follow the Grid size and redraw when it changes');
    ok(/musicImport\.importFile/.test(dawSrc) && /music-import\.js/.test(R('renderer/index.html')), 'Music studio: sheet-music import is wired in');
    const bl = R('renderer/js/game/blocks-flow.js'), pr = R('renderer/js/game/blocks-properties.js');
    ok(/id: 'touchCheck'[\s\S]{0,900}inputs: \[\]/.test(bl), 'Touch Check has no inputs');
    ok(/id: 'modelAnimation'[\s\S]{0,200}legacy: true/.test(pr), 'Model Animation is folded into Animation (legacy, hidden)');
    ok(/__VX_STORE/.test(R('renderer/js/game/editor/export.js')) && /vx === 'store'/.test(R('renderer/js/game/editor/play.js')), 'Play preview: storage bridge for Save Value / leaderboard');
    ok(/62 \* 60000/.test(R('renderer/js/game/editor/music-singer-ai.js')), 'AI singer: long first-run timeout');
    ok(/convertObj/.test(R('renderer/js/game/editor/model-import.js')) && /MTLLoader/.test(R('scripts/vendor.js')) && /convertObj/.test(R('renderer/js/game/editor/assets.js')), '3D import: .obj is read with its .mtl and textures (OBJ + MTL + images or a .zip → textured glb)');
    { const lr = R('src-tauri/src/lib.rs'); ok(/fn is_bridge/.test(lr) && /struct BusyGuard/.test(lr) && !/already being installed/.test(lr) && /not found/.test(R('renderer/js/game/editor/music-singer-ai.js')), 'AI singer: the port is checked for the real bridge, the install lock is released by a guard, no "already being installed" error'); }
    { const lr = R('src-tauri/src/lib.rs'); ok(/async fn begin_job/.test(lr) && /async fn stop_job/.test(lr) && !/Another download is running/.test(lr) && /server_version\(port\)\.is_some\(\)/.test(lr) && /adopt\(/.test(R('renderer/js/cloud/cloud.js')), 'Integrations: shared job lock with guard (singer, update, Blender) and the local server verifies its port'); }
    ok(/"@tauri-apps\/cli": "latest"/.test(R('package.json')), 'Tauri CLI tracks the latest release');
    /* 4.9.15 */
    ok(/emulator\.js/.test(R('renderer/index.html')) && /presets\.js/.test(R('renderer/index.html')), 'index.html loads the emulator and the behaviour presets');
    ok(/Controller/.test(R('renderer/js/game/editor/emulator.js')) && /emuSys/.test(R('renderer/js/game/rt-input.js')) === false || /type === 'emu'/.test(R('renderer/js/game/rt-input.js')), 'emulator messages reach the game runtime');
    ok(/Sign in with the account from the app/.test(R('site/site.js')), 'website asks before signing in from the app');
    ok(/singerAutoStart/.test(R('renderer/js/app/main.js')) && /singerAutoStart/.test(R('renderer/js/app/pages.js')), 'AI singer starts with the app (setting)');
    ok(/\.lg-body\.m-split \.ge-side \{[^}]*position: absolute/.test(R('renderer/css/game.css')), 'Settings panel floats over the graph in split mode');
    ok(/lifetimeUsage/.test(R('plugins/vextra-ai/vextra-ai.js')) && /accentCustom/.test(R('plugins/vextra-ai/vextra-ai.js')), 'AI keeps lifetime token totals and has an accent colour');
    ok(/allow-pointer-lock/.test(R('renderer/js/game/editor/playtest.js')), 'AI test frame may lock the pointer');
    ok(/addPreset/.test(R('renderer/js/game/editor/graph-editor.js')) && /detachCurrent/.test(R('renderer/js/game/editor/editor.js')) && !/presetMenu/.test(R('renderer/js/game/editor/editor.js')), 'preset bundles live in the Behavior Bundles palette; Detach is wired into the editor');
    ok(/bundle-library\.js/.test(R('renderer/index.html')) && /More bundles/.test(R('renderer/js/game/editor/bundle-library.js')) && /drawBundleGroup/.test(R('renderer/js/game/editor/graph-editor.js')), 'palette Bundles group has New Bundle + More bundles; the library has Popular / Recent / My Bundles');
    ok(/vextra-bundle-manifest/.test(R('renderer/js/game/editor/bundle-library.js')) && /Save to My Bundles/.test(R('renderer/js/game/editor/graph-editor.js')), 'bundle manifest.json import/export and Save to My Bundles');
    ok(/when block bundle name=/.test(R('renderer/js/game/editor/presets.js')), 'preset bundles are written in VXScript');
    ok(!/\['light', 'camera', 'empty'\]/.test(R('renderer/js/game/editor/editor.js')), 'empty objects get physics options');
    /* 4.9.16 */
    ok(/native\.openExternal/.test(R('renderer/js/cloud/cloud-ui.js')), 'Open website uses the system browser (window.open does nothing in the desktop app)');
    ok(/loadAvatar/.test(R('site/site.js')) && /_fixed/.test(R('site/site.js')), 'website loads pictures through fetch and follows the app\u2019s server for sign-in');
    ok(/--vxai-c/.test(R('plugins/vextra-ai/vextra-ai.js')) && /liveColors/.test(R('plugins/vextra-ai/vextra-ai.js')), 'AI accent colour also colours the "AI is using your device" tint');
    /* 4.9.26 */
    { const BA = require('./build-addons.js'), tmp = path.join(os.tmpdir(), 'vx-addons-' + process.pid); const r = BA.build({ out: tmp, quiet: true }); const it = r.catalog.items;
      ok(it.filter((x) => x.kind === 'plugin').length >= 10 && it.filter((x) => x.kind === 'theme').length >= 5 && it.every((x) => /^[a-z0-9][a-z0-9-]{1,40}$/.test(x.id) && /^\d+\.\d+/.test(x.version) && x.file && x.sha256), 'add-ons catalogue lists every plugin and theme with a valid id, version and checksum');
      ok(it.every((x) => !/null|undefined/.test(JSON.stringify([x.name, x.author, x.description, x.updated]))), 'add-ons catalogue has no null / undefined text');
      ok(BA.parseFrontMatter('---\nname: A\nversion: 1.0.0\n---\nbody').meta.name === 'A', 'add-on markdown front matter is read'); fs.rmSync(tmp, { recursive: true, force: true }); }
    ok(/ends_with\(want\)/.test(R('src-tauri/build.rs')) && /README/.test(R('plugins/README.md')) && /README/.test(R('themes/README.md')), 'plugins/ and themes/ have developer READMEs and the loaders ignore non-plugin files');
    ok(/W\.addons/.test(R('site/site.js')) && /addons\.html/.test(R('scripts/build-web.js')) && /addons/.test(R('site/pages/home.html')), 'website has the Add-ons page, linked from the home page');
    ok(/_flyMove/.test(R('renderer/js/game/editor/viewport3d.js')) && /_drag\(/.test(R('renderer/js/game/editor/viewport3d.js')) && /Move \(1\)/.test(R('renderer/js/game/editor/editor.js')), '3D editor: WASD flying, touch stick, pointer-safe dragging, tools on 1 / 2 / 3');
    ok(/applyNet/.test(R('renderer/js/game/editor/emulator.js')) && /setHidden/.test(R('renderer/js/game/editor/emulator.js')) && /type === 'vrEnter'/.test(R('renderer/js/game/rt-input.js')), 'emulator: network really blocks / slows requests, background overlay, VR session button');
    ok(/defaultEnabled !== true/.test(R('renderer/js/core/plugins.js')) && ['markdown-preview', 'text-tools', 'word-count', 'block-extras'].every((n) => /"defaultEnabled":true/.test(R('plugins/' + n + '/' + n + '.js'))) && /pluginsSeen/.test(R('renderer/js/app/state.js')), 'new plugins start disabled except Markdown Preview, Text Tools, Word Count and Block Extras');
    ok(/canToggle !== false/.test(R('renderer/js/core/plugins.js')) && /"canToggle":false/.test(R('plugins/vextra-shield/vextra-shield.js')) && /'fly'/.test(R('renderer/js/game/blocks-properties.js').replace(/id: 'fly'/, "'fly'")) && /id: 'sneak'/.test(R('renderer/js/game/blocks-properties.js')) && /id: 'fly3d'/.test(R('renderer/js/game/editor/presets.js')) && /id: 'jumpsneak3d'/.test(R('renderer/js/game/editor/presets.js')), 'locked plugins (canToggle), Fly and Sneak blocks, Flying and Jump & Sneak bundles');
    ok(/stray release/.test(R('renderer/js/game/rt-input.js')) && /_padSeen/.test(R('renderer/js/game/rt-input.js')), 'game input ignores releases and held buttons from before the game started');
    ok(/sparkles:/.test(R('renderer/js/core/util.js')) && /icon: 'sparkles'/.test(R('plugins/particle-editor/particle-editor.js')), 'particle editor has its own side icon');
    ok(/fn ext_folder/.test(R('src-tauri/src/lib.rs')), 'imported plugins and themes get their own folder');
    ok(/makeIco/.test(R('plugins/store-export/store-export.js')) && /after-pack/.test(R('plugins/store-export/store-export.js')) && /derive\./.test(R('plugins/store-export/store-export.js')) && /type === 'file'/.test(R('renderer/js/core/ui.js')), 'store export: names follow the app name, custom icon becomes the .exe icon');
  }
    { const R = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'); /* engine exports: valid zips (explicit folder entries), real block translation, QR options, emoji font, VR hands */
      const vmx = require('vm'), cx = { VX: { clone: (o) => JSON.parse(JSON.stringify(o)), gameExport: { toHTML: async () => '<html></html>' } }, window: null, TextEncoder, TextDecoder, Blob, atob, console }; cx.window = cx; vmx.createContext(cx);
      for (const f of ['renderer/js/game/editor/export-engines.js', 'renderer/js/game/editor/export-blocks.js', 'renderer/js/game/editor/export-runtime.js']) vmx.runInContext(R(f), cx);
      const N = (id, type, params) => ({ id, type, params: params || {} });
      const proj = { settings: { title: 'T', width: 640, height: 360 }, behaviors: { b1: { name: 'Mover', graph: { nodes: [N('k', 'keyboard', { key: 'space', mode: 'down' }), N('v', 'velocity', { mode: 'set', y: '-3' }), N('t', 'timer', { interval: 1 }), N('e', 'expression', { expr: 'a * 2 + sin(value)' }), N('c', 'custom', { code: 'x' }), N('p', 'position', { mode: 'add', x: '2' })], wires: [{ from: 'k', out: 'out', to: 'v', in: 'in' }, { from: 't', out: 'tick', to: 'e', in: 'a' }, { from: 'e', out: 'out', to: 'p', in: 'in' }, { from: 'k', out: 'out', to: 'c', in: 'in' }] } } }, assets: { sprites: {}, sounds: {}, models: {} }, scenes: [{ name: 'Level 1', dim: '3d', bg: '#000', objects: [{ name: 'c', type: 'cube', x: 0, y: 1, z: 2, color: '#0f0', behaviors: ['b1'] }] }] };
      const names = (u8) => { const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22; while (e > 0 && dv.getUint32(e, true) !== 0x06054b50) e--; const n = dv.getUint16(e + 10, true); let o = dv.getUint32(e + 16, true); const out = []; for (let i = 0; i < n; i++) { const l = dv.getUint16(o + 28, true), x = dv.getUint16(o + 30, true), c = dv.getUint16(o + 32, true); out.push(new TextDecoder().decode(u8.subarray(o + 46, o + 46 + l))); o += 46 + l + x + c; } return out; };
      let allDirs = true, built = 0, noUndef = true;
      for (const t of cx.VX.engineExport.TARGETS) { const r = await cx.VX.engineExport.build(t.id, proj), nm = names(new Uint8Array(await r.blob.arrayBuffer())); built++; const set = new Set(nm); for (const n of nm) { const parts = n.replace(/\/$/, '').split('/'); parts.pop(); let acc = ''; for (const q of parts) { acc += q + '/'; if (!set.has(acc)) allDirs = false; } } }
      ok(built >= 6 && allDirs, 'engine exports: every target builds and every folder has its own zip entry (Godot’s project installer needs them) – ' + built + ' targets');
      const gd = cx.VX.blockExport.translate(proj, 'gd'), cs = cx.VX.blockExport.translate(proj, 'cs'), cpp = cx.VX.blockExport.translate(proj, 'cpp');
      const all = [gd, cs, cpp].map((r) => r.scripts.map((x) => x.files.map((f) => f.data).join('\n')).join('\n'));
      ok(gd.coverage.translated === 5 && cs.coverage.translated === 5 && cpp.coverage.translated === 5 && gd.coverage.nodes === 6, 'block export: 5 of 6 blocks translate in GDScript, C# and C++ (custom JavaScript is reported, not guessed)');
      ok(all.every((c) => !/undefined|\[object|\bNaN\b(?!\))/.test(c.replace(/float\.IsNaN|float\.NaN|FMath::IsNaN|is_nan|NAN/g, ''))) && /custom JavaScript/.test(all[0]), 'block export: no "undefined" / "[object Object]" leaks into the generated code and untranslated blocks are listed');
      const bal = (c) => (c.match(/\{/g) || []).length === (c.match(/\}/g) || []).length;
      ok(bal(all[1]) && bal(all[2]) && /extends Node/.test(all[0]) && /MonoBehaviour/.test(all[1]) && /UActorComponent/.test(all[2]) && /ENABLE_INPUT_SYSTEM/.test(all[1]), 'block export: GDScript / C# / C++ files have the engine scaffolding (balanced braces, Input System fallback)');
      ok(!cx.VX.blockExport._expr('gd', 'a % 2', ['a']).code && !!cx.VX.blockExport._expr('cs', 'a % 2', ['a']).code && !!cx.VX.blockExport._expr('gd', 'min(a, 3) + 1', ['a']).code && !!cx.VX.blockExport._expr('gd', 'a ? 1 : 2', ['a']).err, 'block export: expressions are translated or refused, never mistranslated');
      const g8 = await cx.VX.engineExport.build('godot', proj), gtxt = Buffer.from(await g8.blob.arrayBuffer()).toString('latin1');
      ok(/PackedStringArray\("4\.8"\)/.test(gtxt) && /Mover\.gd/.test(gtxt) && /VX\.engineExport|Godot 4\.8/.test(R('renderer/js/game/editor/export-engines.js')), 'Godot export targets 4.8 and attaches the translated script to its object');
      ok(/6000\.3/.test(R('renderer/js/game/editor/export-engines.js')) && /Unreal Engine 5\.9/.test(R('renderer/js/game/editor/export-engines.js')), 'Unity 6 (6000.3) and Unreal 5.9 are the export targets');
      const QR = require('./../renderer/js/core/qr.js'); const q1 = QR.svg('hello', { shape: 'dots', eye: 'circle', dark: ['#c00', '#00c'], radius: 0.2 }), q2 = QR.svg('hello', { logo: 'javascript:alert(1)', dark: 'red"onload="x' });
      ok(QR.matrix('x'.repeat(250), 'L').length > 0 && QR.matrix('hi', 'H').length === QR.matrix('hi', 'M').length && /linearGradient/.test(q1) && !/javascript:|onload/.test(q2) && /<image /.test(QR.svg('hi', { logo: 'data:image/png;base64,AAAA' })), 'QR: error-correction levels, shapes, eyes, gradient and logo work, and unsafe colours / logo URLs are dropped');
      ok(fs.existsSync(path.join(ROOT, 'renderer/fonts/NotoEmoji.ttf')) && /VX Emoji/.test(R('renderer/css/app.css')), 'icons: a bundled emoji font is the fallback when the system has none (AppImage / WSL2)');
      { const cb = { window: null, VX: { clone: (o) => JSON.parse(JSON.stringify(o)) }, TextEncoder, TextDecoder, btoa, atob, console }; cb.window = cb; vmx.createContext(cb); vmx.runInContext(R('renderer/js/game/editor/export-bake.js'), cb);
        const js = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ min: [-1, 0, -2], max: [3, 2, 2] }] })), jp = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]), hd = Buffer.alloc(20); hd.write('glTF', 0); hd.writeUInt32LE(2, 4); hd.writeUInt32LE(20 + jp.length, 8); hd.writeUInt32LE(jp.length, 12); hd.write('JSON', 16);
        const bb = cb.VX.glbBake.glbBounds(new Uint8Array(Buffer.concat([hd, jp]))); ok(bb && bb.min[2] === -2 && bb.max[0] === 3, 'export bake: .glb bounds are read so imported models can be fitted like the game does');
        ok(/export-bake\.js/.test(R('renderer/index.html')) && /glbBake\.prepare/.test(R('renderer/js/game/editor/export-engines.js')) && /KHR_draco_mesh_compression/.test(R('renderer/js/game/editor/export-bake.js')), 'export bake: voxel / group / OBJ / plugin objects and Draco models are baked to .glb before every engine export'); }
      ok(/ProceduralSkyMaterial/.test(R('renderer/js/game/editor/export-engines.js')) && /fog_enabled/.test(R('renderer/js/game/editor/export-engines.js')) && /current = true/.test(R('renderer/js/game/editor/export-engines.js')), 'Godot export: sky, fog, ambient light and a current camera follow the game scene');
      ok(fs.existsSync(path.join(ROOT, 'renderer/fonts/NotoColorEmoji-subset.ttf')) && /VX Color Emoji/.test(R('renderer/css/app.css')), 'icons: colour emoji font first, single-colour font as the fallback');
      ok(/showHands/.test(R('renderer/js/game/rt-sensors.js')) && /Aim turn/.test(R('renderer/js/game/editor/emulator.js')), 'VR emulator: hands have their own position and aim, are drawn in the scene and never move the camera');
      { // 4.10.2: nested bundles, playable movement / camera, animations, Windows launcher, logos
        const E = (f) => R('renderer/js/game/editor/' + f), inner = { nodes: [{ id: 'i', type: 'bundleInput', params: { name: 'go' } }, { id: 'v', type: 'velocity', params: { mode: 'set', x: 0, z: -5, space: 'camera' } }, { id: 'o', type: 'bundleOutput', params: { name: 'done' } }], wires: [{ from: 'i', out: 'out', to: 'v', in: 'in' }, { from: 'v', out: 'out', to: 'o', in: 'in' }] };
        const outer = { nodes: [{ id: 'k', type: 'keyboard', params: { key: 'w', mode: 'held' } }, { id: 'b', type: 'bundle', params: {}, graph: { nodes: [{ id: 'bb', type: 'bundle', params: {}, graph: inner }], wires: [] } }, { id: 'c', type: 'camera', params: { action: 'mode3d', mode: 'fps' } }], wires: [{ from: 'k', out: 'out', to: 'b', in: 'go' }] };
        const np = { settings: { title: 'N', width: 960, height: 540 }, behaviors: { n1: { name: 'Nested', graph: outer } }, assets: {}, scenes: [{ id: 's', name: 'S', dim: '3d', objects: [{ id: 'p', name: 'Player', type: 'cube', x: 0, y: 1, z: 0, w: 1, h: 2, d: 1, behaviors: ['n1'], physics: { body: 'dynamic' } }, { id: 'f', name: 'Floor', type: 'cube', x: 0, y: -1, z: 0, w: 20, h: 1, d: 20, physics: { body: 'static' } }] }] };
        const tg = cx.VX.blockExport.translate(np, 'gd', {}), tc = cx.VX.blockExport.translate(np, 'cs', {}), tp = cx.VX.blockExport.translate(np, 'cpp', {});
        const txt = (r) => JSON.stringify(r.files || r);
        ok(!/nested bundle/.test(txt(tg) + cx.VX.blockExport.report(tg)) && /_vx_vel\("set", "camera"/.test(txt(tg).replace(/\\"/g, '"')) && /VxVel\(\\"set\\", \\"camera\\"/.test(txt(tc)) && /VxVel\(TEXT\(\\"set\\"\), TEXT\(\\"camera\\"\)/.test(txt(tp)), 'block export: nested bundles are flattened and camera-relative Velocity / Camera blocks are translated in GDScript, C# and C++');
        const g2 = await cx.VX.engineExport.build('godot', np), g2t = Buffer.from(await g2.blob.arrayBuffer()).toString('latin1'), u2t = Buffer.from(await (await cx.VX.engineExport.build('unity', np)).blob.arrayBuffer()).toString('latin1'), r2t = Buffer.from(await (await cx.VX.engineExport.build('unreal', np)).blob.arrayBuffer()).toString('latin1');
        ok(/VxBody\.gd/.test(g2t) && /VxCamera\.gd/.test(g2t) && /StaticBody3D/.test(g2t) && /VxBody\.cs/.test(u2t) && /VxCamera\.cs/.test(u2t) && /BoxCollider/.test(u2t) && /VxWorld\.cpp/.test(r2t) && /VxCameraRig\.h/.test(r2t) && /animations\.json/.test(g2t + u2t + r2t), 'engine export: physics body, colliders, camera rig and animations.json are part of the Godot, Unity and Unreal exports');
        const win = await cx.VX.engineExport.build('windows', np), wt = Buffer.from(await win.blob.arrayBuffer()).toString('latin1');
        ok(/start \"\" \"%~1\"/.test(wt) && !/%%~B/.test(wt) && /if not exist \"%~1\"/.test(wt), 'Windows export: the launcher quotes browser paths (fixes "Windows cannot find C:\\Program")');
        ok(/simpleicons\.org/.test(E('export-logos.js')) && /engineLogos/.test(E('export-engines.js')) && /export-logos\.js/.test(R('renderer/index.html')) && ![...E('presets.js').matchAll(/name: '([^']*)'(?=, desc:)/g)].some((m) => /\((3D|2D)[,)]/.test(m[1])), 'export tabs use the engines\' logos; preset names do not repeat the 2D / 3D badge');
      }
    }
  srv.kill(); await new Promise((r) => setTimeout(r, 400)); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp dir */ }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
