/* Vextra – publish a game to the user's OWN GitHub (storage + hosting on GitHub Pages).
 * The game is saved as games/<name>/ in a public repository of theirs (default "vextra-games"). A workflow that Vextra puts in that repository checks the games and
 * deploys them to GitHub Pages: https://<you>.github.io/<repo>/<name>/. The token is only ever sent to api.github.com; Vextra's server never sees it.
 * VXGitHub.publish(opts, deps) – deps.fetch is injected so this runs the same in the app and in tests. */
(function (root) {
  'use strict';
  const API = 'https://api.github.com', TOPIC = 'vextra-games';
  const WORKFLOW = `# Put here by Vextra Studio. When a game under games/ changes, it is checked and published to GitHub Pages.
name: Publish games
on:
  push:
    branches: [main, master]
    paths: ['games/**', 'tools/**', '.github/workflows/vextra-games.yml']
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
      - name: Check the games and build the site
        run: node tools/build-games.js games _site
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
  const README = (repo) => `# ${repo}\n\nGames made with [Vextra Studio](https://xhiddenprojects.github.io/VExtraStudio/). Every folder in \`games/\` is checked by the workflow in \`.github/workflows/vextra-games.yml\` and published with GitHub Pages.\n\nYou can delete a game by deleting its folder.\n`;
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

  async function publish(o, deps) {
    const f = deps.fetch, step = deps.onStep || (() => {}), token = String(o.token || '').trim(), slug = slugOf(o.slug || o.title), repo = String(o.repo || 'vextra-games').trim();
    if (!token) throw new Error('Paste your GitHub token first.'); if (!repoOk(repo)) throw new Error('The repository name can only use letters, numbers, - _ .');
    if (!o.html || typeof o.html !== 'string') throw new Error('There is no game to publish.');
    step('Checking your GitHub account…'); const me = await call(f, token, 'GET', '/user');
    if (me.status === 401) throw new Error('GitHub did not accept that token. Create a new one (see the link) and try again.'); if (!me.ok) throw nice(me, 'Could not reach GitHub');
    const owner = me.json.login, scopes = me.headers && me.headers.get ? me.headers.get('x-oauth-scopes') : null;
    if (scopes !== null && scopes !== undefined && !/(^|,\s*)workflow(,|$)/.test(scopes)) throw new Error('The token needs the “workflow” permission (scope) so Vextra can add the publishing workflow.');
    const ctx = { owner, repo };
    step('Looking for your repository “' + repo + '”…'); let rr = await call(f, token, 'GET', '/repos/' + owner + '/' + repo);
    if (rr.status === 404) { step('Creating the repository “' + repo + '”…'); rr = await call(f, token, 'POST', '/user/repos', { name: repo, description: 'Games made with Vextra Studio', private: false, auto_init: true, has_issues: false, has_wiki: false }); if (!rr.ok) throw denied(rr, token, 'Could not create the repository', 'Administration'); await sleep(deps.fast ? 0 : 1500); }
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
    await put(f, token, ctx, '.github/workflows/vextra-games.yml', WORKFLOW, 'Vextra: publishing workflow');
    await put(f, token, ctx, 'README.md', README(repo), 'Vextra: readme').catch(() => {});
    step('Saving your game “' + slug + '”…');
    const meta = { title: String(o.title || slug).slice(0, 80), description: String(o.description || '').slice(0, 240), vextraUser: String(o.vextraUser || '').toLowerCase(), created: Date.now(), generator: 'Vextra Studio ' + (o.version || '') };
    await put(f, token, ctx, 'games/' + slug + '/index.html', o.html, 'Vextra: publish ' + slug);
    await put(f, token, ctx, 'games/' + slug + '/vextra.json', JSON.stringify(meta, null, 2), 'Vextra: details for ' + slug);
    const base = 'https://' + owner.toLowerCase() + '.github.io/' + (repo.toLowerCase() === owner.toLowerCase() + '.github.io' ? '' : repo + '/'), url = base + slug + '/';
    step('GitHub is building your game (about a minute)…');
    const tries = deps.fast ? 3 : 50;
    for (let i = 0; i < tries; i++) {
      try { const r = await f(url + 'vextra.json?t=' + Date.now(), { cache: 'no-store' }); if (r.status === 200) { const j = await r.json(); if (String(j.vextraUser || '').toLowerCase() === meta.vextraUser) return { url, owner, repo, slug, meta }; } } catch { /* not online yet */ }
      await sleep(deps.fast ? 0 : 6000);
    }
    const e = new Error('Your game was saved to GitHub, but the page is not online yet. GitHub can take a few minutes – open the repository’s Actions tab to watch it, then press Publish again.'); e.saved = { url, owner, repo, slug }; throw e;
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
  /** deletes games/<slug>/ from the repository in ONE commit (the workflow then republishes the site without it). Already gone = fine. */
  async function remove(o, deps) {
    const f = deps.fetch, step = deps.onStep || (() => {}), token = String(o.token || '').trim(), slug = slugOf(o.slug), repo = String(o.repo || '').trim();
    if (!token) throw new Error('Paste your GitHub token first.'); if (!repoOk(repo)) throw new Error('Unknown repository.');
    step('Checking your GitHub account…'); const me = await call(f, token, 'GET', '/user');
    if (me.status === 401) throw new Error('GitHub did not accept that token.'); if (!me.ok) throw nice(me, 'Could not reach GitHub');
    const owner = me.json.login; if (o.owner && String(o.owner).toLowerCase() !== owner.toLowerCase()) throw new Error('This game is in the GitHub account “' + o.owner + '”, but the token belongs to “' + owner + '”.');
    const rr = await call(f, token, 'GET', '/repos/' + owner + '/' + repo); if (rr.status === 404) return { removed: 0, owner, repo, slug }; if (!rr.ok) throw denied(rr, token, 'Could not open the repository', 'Contents');
    const branch = rr.json.default_branch || 'main', root = '/repos/' + owner + '/' + repo;
    step('Finding the files of “' + slug + '”…'); const paths = [];
    const walk = async (dir, depth) => {
      const r = await call(f, token, 'GET', root + '/contents/' + dir.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(branch));
      if (r.status === 404) return; if (!r.ok) throw denied(r, token, 'Could not list ' + dir, 'Contents');
      for (const e of Array.isArray(r.json) ? r.json : []) { if (e.type === 'dir' && depth < 12) await walk(e.path, depth + 1); else if (e.type === 'file' || e.type === 'symlink' || e.type === 'submodule') paths.push(e.path); }
    };
    await walk('games/' + slug, 0);
    if (!paths.length) return { removed: 0, owner, repo, slug };
    step('Deleting ' + paths.length + ' file' + (paths.length === 1 ? '' : 's') + '…');
    const ref = await call(f, token, 'GET', root + '/git/ref/heads/' + encodeURIComponent(branch)); if (!ref.ok) throw denied(ref, token, 'Could not read the branch', 'Contents');
    const cm = await call(f, token, 'GET', root + '/git/commits/' + ref.json.object.sha); if (!cm.ok) throw nice(cm, 'Could not read the last commit');
    const tr = await call(f, token, 'POST', root + '/git/trees', { base_tree: cm.json.tree.sha, tree: paths.map((p) => ({ path: p, mode: '100644', type: 'blob', sha: null })) }); if (!tr.ok) throw denied(tr, token, 'Could not prepare the deletion', 'Contents');
    const nc = await call(f, token, 'POST', root + '/git/commits', { message: 'Vextra: remove ' + slug, tree: tr.json.sha, parents: [ref.json.object.sha] }); if (!nc.ok) throw denied(nc, token, 'Could not save the deletion', 'Contents');
    const up = await call(f, token, 'PATCH', root + '/git/refs/heads/' + encodeURIComponent(branch), { sha: nc.json.sha }); if (!up.ok) throw denied(up, token, 'Could not update the branch', 'Contents');
    return { removed: paths.length, owner, repo, slug };
  }
  const api = { publish, remove, parseUrl, tokenKind, slugOf, repoOk, WORKFLOW, b64, TOPIC };
  root.VXGitHub = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
