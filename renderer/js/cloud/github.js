/* Vextra – publish a game or a website to the user's OWN GitHub (storage + hosting on GitHub Pages).
 * A game is saved as games/<name>/ and a website as sites/<name>/ in a public repository of theirs (default "vextrastudio-libs"). A workflow that Vextra puts in that repository
 * checks them and deploys them to GitHub Pages: https://<you>.github.io/<repo>/<name>/ (the address does not say games/ or sites/, so a name is used once per repository). The token is only ever sent to api.github.com; Vextra's server never sees it.
 * VXGitHub.publish(opts, deps) – deps.fetch is injected so this runs the same in the app and in tests. */
(function (root) {
  'use strict';
  const API = 'https://api.github.com', TOPIC = 'vextra-games', DEFAULT_REPO = 'vextrastudio-libs', LEGACY_REPO = 'vextra-games';
  const WORKFLOW = `# Put here by Vextra Studio. When a game under games/ or a site under sites/ changes, it is checked and published to GitHub Pages.
name: Publish games and sites
on:
  push:
    branches: [main, master]
    paths: ['games/**', 'sites/**', 'tools/**', '.github/workflows/vextra-libs.yml']
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - name: Check the games and sites and build the page
        run: node tools/build-games.js games _site sites
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: _site
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
`;
  const README = (repo) => `# ${repo}\n\nGames and websites made with [Vextra Studio](https://xhiddenprojects.github.io/VExtraStudio/). Games live in \`games/\`, websites in \`sites/\`. Every folder is checked by the workflow in \`.github/workflows/vextra-libs.yml\` and published with GitHub Pages.\n\nYou can delete a game or a site by deleting its folder.\n`;
  const slugOf = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'my-game';
  const repoOk = (s) => /^[A-Za-z0-9._-]{1,60}$/.test(String(s || '')) && !/^\.+$/.test(s);
  const b64 = (data) => {
    if (typeof Buffer !== 'undefined') return Buffer.from(data, typeof data === 'string' ? 'utf8' : undefined).toString('base64');
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data; let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const nice = (res, what) => { const m = res.json && res.json.message ? ' – ' + String(res.json.message).slice(0, 160) : ''; return new Error(what + ' (GitHub said ' + res.status + m + ')'); };

  /** "classic" (ghp_…), "fine-grained" (github_pat_…) or "unknown" */
  const tokenKind = (t) => (/^github_pat_/.test(String(t || '').trim()) ? 'fine-grained' : /^gh[pousr]_/.test(String(t || '').trim()) ? 'classic' : 'unknown');
  const FINE = 'Fine-grained token: choose the repository (or “All repositories”) and give it Contents, Pages and Workflows (read and write) plus Administration (read and write) if Vextra has to create the repository. If creating fails, create an empty public repository on GitHub first and use its name.';
  const denied = (res, token, what, need) => { const e = nice(res, what); if (res.status === 403 || res.status === 404) e.message += tokenKind(token) === 'fine-grained' ? '. This token may be missing the “' + need + '” permission. ' + FINE : '. Check that the token has the “' + (need === 'Workflows' ? 'workflow' : 'public_repo') + '” scope.'; return e; };

  async function call(f, token, method, path, body) {
    const r = await f(API + path, { method, headers: Object.assign({ Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
    let json = null; try { json = await r.json(); } catch { /* empty body */ }
    return { status: r.status, ok: r.status >= 200 && r.status < 300, json, headers: r.headers };
  }
  /** writes a file; skipped when it is already identical (no needless commit / workflow run) */
  async function put(f, token, o, rel, data, message) {
    const p = '/repos/' + o.owner + '/' + o.repo + '/contents/' + rel.split('/').map(encodeURIComponent).join('/'), want = b64(data), cur = await call(f, token, 'GET', p);
    if (cur.ok && cur.json && String(cur.json.content || '').replace(/\s/g, '') === want) return false;
    const r = await call(f, token, 'PUT', p, { message, content: want, sha: cur.ok && cur.json ? cur.json.sha : undefined });
    if (!r.ok) throw (/^\.github\//.test(rel) ? denied(r, token, 'Could not save ' + rel, 'Workflows') : denied(r, token, 'Could not save ' + rel, 'Contents')); return true;
  }

  /** deletes a file when it exists (used to retire the old workflow name); a missing file or a refusal is not an error */
  async function drop(f, token, o, rel, message) {
    const p = '/repos/' + o.owner + '/' + o.repo + '/contents/' + rel.split('/').map(encodeURIComponent).join('/'), cur = await call(f, token, 'GET', p);
    if (!cur.ok || !cur.json || !cur.json.sha) return false;
    return (await call(f, token, 'DELETE', p, { message, sha: cur.json.sha })).ok;
  }

  /* ---------- short ids, trimming, existing details ---------- */
  const t = (v, n) => String(v == null ? '' : v).trim().slice(0, n); /* every text that is stored or shown is trimmed first */
  const ID_RE = /^[a-z0-9]{8,16}$/, ID_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
  /* a new id is 11 characters: g (a game) or s (a site) and 10 random ones – the website can then say "game" or "site" even for a link that no longer exists. Older 10-character ids keep working. */
  const newId = (taken, kind) => { for (let k = 0; k < 50; k++) { const a = new Uint8Array(10); (typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto : require('crypto').webcrypto).getRandomValues(a); const id = (kind === 'site' ? 's' : 'g') + Array.from(a, (x) => ID_CHARS[x % ID_CHARS.length]).join(''); if (!taken.has(id)) return id; } throw new Error('Could not make a unique id – try again.'); };
  /** the list of everything published in a repository: catalog.json (older repositories: games.json) → array of items, or null when it is not online yet */
  async function catalogOf(f, base) {
    for (const name of ['catalog.json', 'games.json']) {
      try { const r = await f(base + name + '?t=' + Date.now(), { cache: 'no-store' }); if (r.status === 200) { const j = await r.json(); const l = Array.isArray(j.items) ? j.items : Array.isArray(j.games) ? j.games : null; if (l) return l; } } catch { /* try the next name */ }
    }
    return null;
  }
  const dirOf = (kind) => (kind === 'site' ? 'sites' : 'games');
  const cleanAvatar = (v) => { v = String(v || '').trim(); return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 40000 ? v : ''; };
  const cleanTagList = (a) => (Array.isArray(a) ? a : String(a || '').split(',')).map((x) => String(x).trim().toLowerCase()).filter((x) => /^[a-z0-9][a-z0-9 _-]{0,23}$/.test(x)).filter((x, i, l) => l.indexOf(x) === i).slice(0, 8);
  const fromB64 = (c) => { const raw = String(c || '').replace(/\s/g, ''); return typeof Buffer !== 'undefined' ? Buffer.from(raw, 'base64').toString('utf8') : decodeURIComponent(escape(atob(raw))); };
  /** the details already published for a slug: { dir, meta } from vextra.json – looked up in the folder of its kind first, then in the other one (older versions kept sites in games/) – or { dir: '', meta: {} } */
  async function existing(f, token, o, slug, kind) {
    const order = kind === 'site' ? ['sites', 'games'] : ['games', 'sites'];
    for (const dir of order) {
      try { const r = await call(f, token, 'GET', '/repos/' + o.owner + '/' + o.repo + '/contents/' + dir + '/' + encodeURIComponent(slug) + '/vextra.json'); if (!r.ok || !r.json || !r.json.content) continue; const j = JSON.parse(fromB64(r.json.content)); if (j && typeof j === 'object') return { dir, meta: j }; } catch { /* try the next folder */ }
    }
    return { dir: '', meta: {} };
  }
  /** the share code for the Vextra website: owner/id for the default repositories, owner/repo/id otherwise */
  const shareCode = (owner, repo, id) => String(owner).toLowerCase() + '/' + (repo === DEFAULT_REPO || repo === LEGACY_REPO ? '' : repo + '/') + id;
  /** what is already published (to fill the description / tags / version back in): { owner, repo, items: { slug: { title, description, tags, version, id, kind } } } */
  async function published(o, deps) {
    const f = deps.fetch, token = t(o.token, 400); let repo = t(o.repo || DEFAULT_REPO, 100);
    const me = await call(f, token, 'GET', '/user'); if (!me.ok) return { owner: '', repo, items: {} };
    const owner = me.json.login;
    if (o.migrateLegacy && repo === LEGACY_REPO) { const lr = await call(f, token, 'GET', '/repos/' + owner + '/' + repo); if (lr.status === 404) repo = DEFAULT_REPO; }
    const items = {}; for (const slug of (o.slugs || []).map(slugOf)) { const j = (await existing(f, token, { owner, repo }, slug)).meta; if (j && (j.title || j.id)) items[slug] = { title: t(j.title, 80), description: t(j.description, 8000), tags: cleanTagList(j.tags), version: t(j.version, 20), id: ID_RE.test(j.id || '') ? j.id : '', kind: j.kind === 'site' ? 'site' : 'game' }; }
    return { owner, repo, items };
  }

  /* file types the games checker (ghbuild.js) accepts – anything else would make it skip the whole site, so those files are left out and reported */
  const EXTS = new Set(['.html', '.htm', '.js', '.mjs', '.css', '.json', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.mp3', '.ogg', '.wav', '.m4a', '.mp4', '.webm', '.glb', '.gltf', '.bin', '.obj', '.mtl', '.fbx', '.ttf', '.otf', '.woff', '.woff2', '.txt', '.md', '.wasm']);
  const MAX_SITE_FILES = 300, MAX_SITE_BYTES = 150 * 1024 * 1024, MAX_FILE_BYTES = 50 * 1024 * 1024;
  const relOk = (r) => /^[A-Za-z0-9._@()+=, -]+(\/[A-Za-z0-9._@()+=, -]+)*$/.test(r) && !r.split('/').some((x) => x === '..' || x === '.' || x.startsWith('.'));
  const bytesOf = (v) => (typeof v === 'string' ? v : v && typeof v.b64 === 'string' ? (typeof Buffer !== 'undefined' ? Buffer.from(v.b64, 'base64') : Uint8Array.from(atob(v.b64), (c) => c.charCodeAt(0))) : null);
  const sizeOf = (v) => (typeof v === 'string' ? v.length : v && typeof v.b64 === 'string' ? Math.floor(v.b64.length * 0.75) : 0);
  /** a website folder ({ "index.html": text | {b64}, … }) → what can go to GitHub Pages: { files, skipped:[{path, why}] } */
  function siteFiles(files) {
    const out = {}, skipped = []; let total = 0, n = 0;
    for (const [rel0, v] of Object.entries(files || {})) {
      const rel = String(rel0).replace(/\\/g, '/').replace(/^\.?\//, ''); const ext = (/\.[^./]+$/.exec(rel) || [''])[0].toLowerCase();
      if (rel === 'vextra.json') { skipped.push({ path: rel, why: 'reserved for Vextra' }); continue; }
      if (!relOk(rel)) { skipped.push({ path: rel, why: 'file name not allowed' }); continue; }
      if (!EXTS.has(ext)) { skipped.push({ path: rel, why: 'file type ' + (ext || '(none)') + ' not allowed' }); continue; }
      const sz = sizeOf(v); if (sz > MAX_FILE_BYTES) { skipped.push({ path: rel, why: 'larger than 50 MB' }); continue; }
      if (n >= MAX_SITE_FILES || total + sz > MAX_SITE_BYTES) { skipped.push({ path: rel, why: 'too many / too large for one site' }); continue; }
      out[rel] = v; n++; total += sz;
    }
    return { files: out, skipped };
  }

  /** o: { token, repo, vextraUser, version, items: [{ slug, title, description, kind: 'game'|'site', html | files }] } → { owner, repo, results: [{ slug, url, kind, meta }] } */
  async function publishMany(o, deps) {
    const f = deps.fetch, step = deps.onStep || (() => {}), token = t(o.token, 400); let repo = t(o.repo || DEFAULT_REPO, 100);
    const items = (o.items || []).map((it) => Object.assign({}, it, { slug: slugOf(t(it.slug || it.title, 60)), kind: it.kind === 'site' ? 'site' : 'game' }));
    if (!token) throw new Error('Paste your GitHub token first.'); if (!repoOk(repo)) throw new Error('The repository name can only use letters, numbers, - _ .');
    if (!items.length) throw new Error('Choose at least one game or site to publish.');
    const seen = new Set(); for (const it of items) { if (seen.has(it.slug)) throw new Error('Two items use the address name “' + it.slug + '”. Give each one its own.'); seen.add(it.slug); if (it.kind === 'site' ? !(it.files && it.files['index.html']) : !(it.html && typeof it.html === 'string')) throw new Error(it.kind === 'site' ? '“' + (it.title || it.slug) + '” has no index.html to publish.' : 'There is no game to publish.'); }
    step('Checking your GitHub account…'); const me = await call(f, token, 'GET', '/user');
    if (me.status === 401) throw new Error('GitHub did not accept that token. Create a new one (see the link) and try again.'); if (!me.ok) throw nice(me, 'Could not reach GitHub');
    const owner = me.json.login, scopes = me.headers && me.headers.get ? me.headers.get('x-oauth-scopes') : null;
    if (scopes !== null && scopes !== undefined && !/(^|,\s*)workflow(,|$)/.test(scopes)) throw new Error('The token needs the “workflow” permission (scope) so Vextra can add the publishing workflow.');
    /* the old default name: when that repository does not exist (nothing was ever published there) use the new default instead of creating it */
    if (o.migrateLegacy && repo === LEGACY_REPO) { const lr = await call(f, token, 'GET', '/repos/' + owner + '/' + repo); if (lr.status === 404) { repo = DEFAULT_REPO; step('“' + LEGACY_REPO + '” does not exist, so “' + DEFAULT_REPO + '” is used.'); } }
    const ctx = { owner, repo };
    step('Looking for your repository “' + repo + '”…'); let rr = await call(f, token, 'GET', '/repos/' + owner + '/' + repo);
    if (rr.status === 404) { step('Creating the repository “' + repo + '”…'); rr = await call(f, token, 'POST', '/user/repos', { name: repo, description: 'Games and websites made with Vextra Studio', private: false, auto_init: true, has_issues: false, has_wiki: false }); if (!rr.ok) throw denied(rr, token, 'Could not create the repository', 'Administration'); await sleep(deps.fast ? 0 : 1500); }
    else if (!rr.ok) throw nice(rr, 'Could not open the repository');
    if (rr.json && rr.json.private) throw new Error('The repository “' + repo + '” is private. GitHub Pages needs a public repository (or a paid plan). Make it public or choose another name.');
    const branch = (rr.json && rr.json.default_branch) || 'main';
    step('Turning on GitHub Pages…'); const pg = await call(f, token, 'POST', '/repos/' + owner + '/' + repo + '/pages', { build_type: 'workflow' });
    if (!pg.ok && pg.status !== 409 && pg.status !== 422) throw denied(pg, token, 'Could not turn on GitHub Pages', 'Pages');
    if (pg.status === 409 || pg.status === 422) await call(f, token, 'PUT', '/repos/' + owner + '/' + repo + '/pages', { build_type: 'workflow' });
    /* the topic lets the website's Explore find games straight from GitHub, even when no Vextra server is reachable */
    try { const tp = await call(f, token, 'GET', '/repos/' + owner + '/' + repo + '/topics'), have = tp.ok && tp.json && Array.isArray(tp.json.names) ? tp.json.names : []; if (!have.includes(TOPIC)) await call(f, token, 'PUT', '/repos/' + owner + '/' + repo + '/topics', { names: have.concat(TOPIC).slice(0, 20) }); } catch { /* optional */ }
    step('Saving the publishing workflow…');
    await put(f, token, ctx, 'tools/build-games.js', deps.buildScript, 'Vextra: game checker');
    await put(f, token, ctx, '.github/workflows/vextra-libs.yml', WORKFLOW, 'Vextra: publishing workflow');
    await drop(f, token, ctx, '.github/workflows/vextra-games.yml', 'Vextra: replaced by vextra-libs.yml'); /* the old name from earlier versions – two workflows would deploy twice */
    await put(f, token, ctx, 'README.md', README(repo), 'Vextra: readme').catch(() => {});
    const results = [];
    const base = 'https://' + owner.toLowerCase() + '.github.io/' + (repo.toLowerCase() === owner.toLowerCase() + '.github.io' ? '' : repo + '/');
    /* ids already used in this repository (so a new one never repeats an old one) */
    const live = {}; for (const g of (await catalogOf(f, base)) || []) if (g && g.slug && ID_RE.test(g.id || '')) live[g.slug] = g.id;
    const acct = o.account || {}, authorName = t(acct.displayName || acct.username, 40), authorAvatar = cleanAvatar(acct.avatar);
    for (const it of items) {
      step('Saving ' + (it.kind === 'site' ? 'your site' : 'your game') + ' “' + it.slug + '”…');
      const found = await existing(f, token, ctx, it.slug, it.kind), prev = found.meta, now = Date.now(), dir = dirOf(it.kind);
      /* the address is the same for games and sites, so a name can only be used once. A site that an older version saved under games/ is the same site: it moves to sites/. */
      if (found.dir && found.dir !== dir && (prev.kind === 'site' ? 'site' : 'game') !== it.kind) throw new Error('The name “' + it.slug + '” is already used by a ' + (prev.kind === 'site' ? 'site' : 'game') + ' in this repository. Give your ' + it.kind + ' another address name.');
      const legacy = found.dir && found.dir !== dir ? found.dir : '';
      const taken = new Set([...Object.entries(live).filter(([sl]) => sl !== it.slug).map(([, v]) => v), ...results.map((r) => r.meta.id)]);
      const id = ID_RE.test(prev.id || '') && !taken.has(prev.id) ? prev.id : newId(taken, it.kind);
      const meta = { title: t(it.title || it.slug, 80), description: t(it.description, 8000), kind: it.kind, id, vextraUser: t(o.vextraUser || owner, 40).toLowerCase(), authorName, authorAvatar, tags: cleanTagList(it.tags), version: /^[0-9A-Za-z.+-]{1,20}$/.test(t(it.pubVersion, 20)) ? t(it.pubVersion, 20) : '', created: Number(prev.created) || now, updated: now, generator: ('Vextra Studio ' + t(o.version, 20)).trim() };
      if (it.kind === 'site') { const names = Object.keys(it.files); for (let k = 0; k < names.length; k++) { if (k && k % 20 === 0) step('Saving “' + it.slug + '”… ' + k + ' of ' + names.length + ' files'); await put(f, token, ctx, dir + '/' + it.slug + '/' + names[k], bytesOf(it.files[names[k]]), 'Vextra: publish ' + it.slug); } }
      else await put(f, token, ctx, dir + '/' + it.slug + '/index.html', it.html, 'Vextra: publish ' + it.slug);
      /* manifest.json: what the Vextra website reads to show this page (a site that ships its own manifest.json keeps it; vextra.json carries the same details) */
      if (!(it.kind === 'site' && it.files['manifest.json'])) await put(f, token, ctx, dir + '/' + it.slug + '/manifest.json', JSON.stringify(Object.assign({ format: 'vextra-manifest', author: meta.vextraUser }, meta), null, 2), 'Vextra: manifest for ' + it.slug);
      await put(f, token, ctx, dir + '/' + it.slug + '/vextra.json', JSON.stringify(meta, null, 2), 'Vextra: details for ' + it.slug);
      if (legacy) { step('Moving “' + it.slug + '” from ' + legacy + '/ to ' + dir + '/…'); await deleteFolder(f, token, ctx, branch, legacy + '/' + it.slug, 'Vextra: ' + it.slug + ' moved to ' + dir + '/').catch(() => {}); }
      results.push({ slug: it.slug, kind: it.kind, dir, meta });
    }
    for (const r of results) { r.url = base + r.slug + '/'; r.id = r.meta.id; r.share = shareCode(owner, repo, r.id); }
    step('GitHub is building ' + (results.length > 1 ? 'your pages' : 'your page') + ' (about a minute)…');
    const tries = deps.fast ? 3 : 50, up = new Set();
    for (let i = 0; i < tries && up.size < results.length; i++) {
      const cat = await catalogOf(f, base);
      for (const r of results) { if (up.has(r.slug)) continue; try { const x = await f(r.url + 'vextra.json?t=' + Date.now(), { cache: 'no-store' }); if (x.status === 200) { const j = await x.json(); /* online when the page itself AND the catalogue the short link reads (games.json) both list the new version */ if (String(j.vextraUser || '').toLowerCase() === r.meta.vextraUser && j.id === r.meta.id && Number(j.updated) === r.meta.updated && cat && cat.some((g) => g && g.id === r.meta.id && g.slug === r.slug)) up.add(r.slug); } } catch { /* not online yet */ } }
      if (up.size < results.length) await sleep(deps.fast ? 0 : 6000);
    }
    if (up.size < results.length) { const e = new Error('Saved to GitHub, but ' + (results.length - up.size) + ' page(s) are not online yet. GitHub can take a few minutes – open the repository’s Actions tab to watch it, then press Publish again.'); e.saved = { owner, repo, results }; throw e; }
    return { owner, repo, results };
  }
  /** deletes every file under one folder of the repository in ONE commit; a folder that is not there is fine → number of files removed */
  async function deleteFolder(f, token, o, branch, dir, message) {
    const root = '/repos/' + o.owner + '/' + o.repo, paths = [];
    const walk = async (d, depth) => {
      const r = await call(f, token, 'GET', root + '/contents/' + d.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(branch));
      if (r.status === 404) return; if (!r.ok) throw denied(r, token, 'Could not list ' + d, 'Contents');
      for (const e of Array.isArray(r.json) ? r.json : []) { if (e.type === 'dir' && depth < 12) await walk(e.path, depth + 1); else if (e.type === 'file' || e.type === 'symlink' || e.type === 'submodule') paths.push(e.path); }
    };
    await walk(dir, 0); if (!paths.length) return 0;
    const ref = await call(f, token, 'GET', root + '/git/ref/heads/' + encodeURIComponent(branch)); if (!ref.ok) throw denied(ref, token, 'Could not read the branch', 'Contents');
    const cm = await call(f, token, 'GET', root + '/git/commits/' + ref.json.object.sha); if (!cm.ok) throw nice(cm, 'Could not read the last commit');
    const tr = await call(f, token, 'POST', root + '/git/trees', { base_tree: cm.json.tree.sha, tree: paths.map((p) => ({ path: p, mode: '100644', type: 'blob', sha: null })) }); if (!tr.ok) throw denied(tr, token, 'Could not prepare the deletion', 'Contents');
    const nc = await call(f, token, 'POST', root + '/git/commits', { message, tree: tr.json.sha, parents: [ref.json.object.sha] }); if (!nc.ok) throw denied(nc, token, 'Could not save the deletion', 'Contents');
    const up = await call(f, token, 'PATCH', root + '/git/refs/heads/' + encodeURIComponent(branch), { sha: nc.json.sha }); if (!up.ok) throw denied(up, token, 'Could not update the branch', 'Contents');
    return paths.length;
  }
  /** one game – kept for callers that publish a single page */
  async function publish(o, deps) {
    const slug = slugOf(o.slug || o.title);
    try { const r = await publishMany(Object.assign({}, o, { items: [{ slug, title: o.title, description: o.description, kind: 'game', html: o.html }] }), deps); const x = r.results[0]; return { url: x.url, owner: r.owner, repo: r.repo, slug: x.slug, meta: x.meta }; }
    catch (e) { if (e.saved) { const x = e.saved.results[0]; e.saved = { url: x.url, owner: e.saved.owner, repo: e.saved.repo, slug: x.slug }; e.message = 'Your game was saved to GitHub, but the page is not online yet. GitHub can take a few minutes – open the repository’s Actions tab to watch it, then press Publish again.'; } throw e; }
  }
  /** https://OWNER.github.io/REPO/SLUG/  →  { owner, repo, slug }   (null when it is not a game page made by publish()) */
  function parseUrl(u) {
    let x; try { x = new URL(String(u)); } catch { return null; }
    const m = /^([a-z0-9-]+)\.github\.io$/i.exec(x.hostname); if (x.protocol !== 'https:' || !m) return null;
    const seg = x.pathname.split('/').filter(Boolean), owner = m[1];
    if (seg.length === 1) return { owner, repo: owner + '.github.io', slug: seg[0] };
    if (seg.length === 2) return { owner, repo: seg[0], slug: seg[1] };
    return null;
  }
  /** deletes games/<slug>/ or sites/<slug>/ from the repository in ONE commit (the workflow then republishes the page without it). Already gone = fine. */
  async function remove(o, deps) {
    const f = deps.fetch, step = deps.onStep || (() => {}), token = String(o.token || '').trim(), slug = slugOf(o.slug), repo = String(o.repo || '').trim();
    if (!token) throw new Error('Paste your GitHub token first.'); if (!repoOk(repo)) throw new Error('Unknown repository.');
    step('Checking your GitHub account…'); const me = await call(f, token, 'GET', '/user');
    if (me.status === 401) throw new Error('GitHub did not accept that token.'); if (!me.ok) throw nice(me, 'Could not reach GitHub');
    const owner = me.json.login; if (o.owner && String(o.owner).toLowerCase() !== owner.toLowerCase()) throw new Error('This game is in the GitHub account “' + o.owner + '”, but the token belongs to “' + owner + '”.');
    const rr = await call(f, token, 'GET', '/repos/' + owner + '/' + repo); if (rr.status === 404) return { removed: 0, owner, repo, slug }; if (!rr.ok) throw denied(rr, token, 'Could not open the repository', 'Contents');
    const branch = rr.json.default_branch || 'main';
    step('Deleting “' + slug + '”…'); let removed = 0;
    for (const dir of ['games', 'sites']) removed += await deleteFolder(f, token, { owner, repo }, branch, dir + '/' + slug, 'Vextra: remove ' + slug); /* it is in games/ or sites/ (older versions kept sites in games/) */
    return { removed, owner, repo, slug };
  }
  const api = { DEFAULT_REPO, LEGACY_REPO, dirOf, newId, published, shareCode, publish, publishMany, siteFiles, EXTS, remove, parseUrl, tokenKind, slugOf, repoOk, WORKFLOW, b64, TOPIC };
  root.VXGitHub = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
