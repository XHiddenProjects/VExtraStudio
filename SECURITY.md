# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 4.9.x   | ✅ security fixes (current) |
| 4.8.x   | ✅ security fixes (upgrade to 4.9.x) |
| 4.7.x   | ✅ security fixes (upgrade to 4.8.x) |
| 4.4.x   | ✅ security fixes (upgrade to 4.8.x) |
| 4.3.x   | ✅ security fixes (upgrade to 4.4.x) |
| 4.2.x   | ✅ security fixes (upgrade to 4.4.x) |
| 4.1.x   | ✅ security fixes (upgrade to 4.4.x) |
| 4.0.x   | ⚠️ please upgrade to 4.4.x |
| 3.12.x  | ⚠️ please upgrade to 4.4.x |
| 3.11.x  | ⚠️ please upgrade to 4.4.x |
| 3.10.x and older | ❌ please upgrade |

Current version: **4.10.3** (see `VERSION`). This policy was last reviewed for 4.10.3.

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Use GitHub's **private vulnerability reporting** (the repository's *Security* tab → *Report a vulnerability*); no email address is needed. Include a description, reproduction steps and the affected version. You will get an acknowledgement within 5 working days; fixes are released as patch versions and listed in `CHANGELOG.md`.

## How Vextra Studio protects you

- **Sandboxed previews.** Game *Play* and web *Preview* run in sandboxed iframes without `allow-same-origin`, so user code cannot reach the editor, your files or the Tauri bridge.
- **Authenticated cross-window messaging.** Every parent ⇄ preview message carries a random per-session token (`VX.channel`). The editor ignores messages without the token or from a different `source` window, and replies are posted to a pinned origin. The one exception is the Play iframe: it is sandboxed with an *opaque* origin, which browsers only address with `'*'`. That channel is protected by the token and the `source` check instead, and carries no secrets beyond the session token.
- **Local servers** (PHP preview, "Local server") bind to `127.0.0.1` only and serve only the opened project folder; path traversal is rejected.
- **Archive writers** strip `..` and absolute path segments from entry names.
- **Plugins** run with editor privileges. Only install plugins you trust; review the source first.
- **Dependencies** are declared with `^` ranges and refreshed for each release (`npm audit`, `cargo update`).

## Known advisories

### RUSTSEC-2024-0429 – unsoundness in `Iterator`/`DoubleEndedIterator` for `glib::VariantStrIter` (glib 0.18.5)

- **Status:** not exploitable from Vextra Studio; cannot be upgraded yet.
- **Why:** `glib 0.18` is a *transitive* dependency of the Linux GTK3 stack (`gtk → tao / muda / wry → tauri 2.x`). The fixed `glib ≥ 0.20` is a semver-incompatible GTK-rs release that Tauri 2 does not yet use, and `Cargo.lock` is already at the newest compatible versions of every crate (`cargo update` makes no change).
- **Our code:** Vextra never calls `glib::VariantStrIter` (or any `glib::Variant` API); the affected iterator is not reachable from our Rust sources or from the web frontend.
- **Scope:** Linux builds only. Windows and macOS builds do not link glib.
- **Plan:** moves with Tauri. We will upgrade as soon as a Tauri release depends on a fixed glib. Track this entry in `CHANGELOG.md`.

## Hardening tips for deployments

- Keep the optional cloud/sharing server (`npm run server`) behind HTTPS and set a strong secret.
- Exported websites ship `.htaccess` / `nginx.conf` with conservative headers; review them for your host.

## Static analysis

The repository is scanned by GitHub CodeQL. Values embedded in generated inline `<script>` blocks are serialised with `VX.jsLit`, which escapes `<`, `>`, `&`, U+2028 and U+2029, so they cannot terminate the script or inject code.

## v3.0.0 additions (still apply in 3.1.0)
- **Library downloads** (`http_download`): https only, 50 MB cap, archive paths sanitised, user confirmation before anything is written. Templates and games are code: install only from sources you trust.
- **Process runner** (`run_start`): only `npm`, `npx`, `node`; working directory must be inside a `store-export` folder; arguments limited to `[A-Za-z0-9@./:=,+-_]`; no shell is used. npm packages named in generated `package.json` files run their install scripts as usual.

## v4.10.3 notes

- Fixed CodeQL alert #43 (incomplete string escaping) in the Godot exporter: tags are now inserted into the scene node header by slicing the first line, not by an unanchored regex replace. Tag names are still sanitised before export.

## v4.10.2 notes

- **Windows launcher:** the exported `Play … .bat` quotes every path and takes the game file from `%~dp0`; no user data is interpolated unquoted into a command. The project title is reduced to a safe file name before it reaches the script.
- **Engine exports:** new generated runtime scripts (`VxBody`, `VxCamera`, `VxWorld`) only read the exported game's own data; `levels.json` is parsed with the engine's JSON parser and class names from it are looked up among already-loaded classes (nothing is evaluated). Unity loads models through the glTFast package from the project's own Resources folder.
- **Logos:** the SVG marks are static path data created with the DOM API (no markup is parsed). The glyph data was generated once from the `simple-icons` package and is checked in; it is not a dependency of the app.
- Draco models are decoded and re-saved by three's glTF exporter inside the app; no network is used.

## v4.10.1 notes

- **Model baking:** geometry is generated from the project’s own data by three.js and written as binary glTF with typed arrays – no project text is interpreted as code. Plugin object types are built only through the same `build()` hooks the game already runs, inside the editor, and an error in one is caught and reported instead of aborting the export. Draco decoding uses the decoder already shipped with the app.
- **Fonts:** two OFL-licensed icon fonts are loaded from the app’s own files; no network request.

## v4.10.0 notes

- **Zip writers:** folder entries are generated from file paths after stripping `..`, `.`, empty segments and leading slashes, so an asset or object name cannot write outside the extraction folder (no path traversal, no absolute paths).
- **Generated engine code:** object, behaviour, sound and text values are emitted only as escaped string literals or validated numbers; behaviour class names are reduced to `[A-Za-z0-9_]`; expressions are accepted only if they consist of numbers, the variables a–f, arithmetic/comparison operators and a fixed list of maths functions – anything else is refused and reported instead of being pasted into code. Custom JavaScript blocks are never translated.
- **QR codes:** colours are checked against a strict pattern and logo URLs must be `data:image/(png|jpeg|webp|gif|svg)` base64 or `https:`; everything is attribute-escaped. Gradient ids are unique per code.
- **Bundled font:** Noto Emoji (SIL OFL 1.1), loaded from the app’s own files (no network request).
- **VR emulator:** the hand drawing only adds three.js meshes to the game scene; no new messages or permissions.

## v4.9.29 notes

- **Dependencies:** `flate2` 1.2.0 (with `crc32fast` 1.5.6 and the new `sirocco` and `adler32furious`) is locked by checksum in `Cargo.lock`. The two new crates are small pure-Rust checksum / compression helpers from crates.io; they are only used inside `flate2` and need no network, files or permissions of their own.

## v4.9.28 notes

- **Dependency:** three.js is updated to 0.188.0 (development dependency used only to build the vendored copy). The lock file keeps the registry address and integrity hash, so the install checks the download.
- **Add-ons catalogue:** each entry's `source` is the file's path inside the repository, taken from the build and not from add-on text; the website only builds a GitHub link from it when the repository name is valid.

## v4.9.27 notes

- **Plugins start disabled.** A plugin the Studio has not seen before no longer runs until the person turns it on, unless its manifest says `"defaultEnabled": true`. Only four small built-in helpers use it. This means a plugin dropped into the plugins folder cannot run code on its own at first start.
- **Add-ons page fallback:** the plain list is built with DOM text nodes and `href`s from the validated catalogue (same checks as the cards); nothing from the catalogue is inserted as HTML.
- **Locked plugins:** `canToggle: false` is enforced in the host (the switch is hidden, `setEnabled` refuses to switch it off and a saved "disabled" entry is ignored), so Vextra Shield stays on.
- **Plugin folders:** the folder name is made from the file name with only letters, digits, `-`, `_` and `.`; names with path parts (`..`, `/`, `\`) are refused, and removing a plugin only deletes its own folder directly inside your plugins folder.
- **Game input:** releases and held buttons from before the game started are ignored, which stops blocks from running on start without a real input.

## v4.9.26 notes

- **Add-ons page:** plugin and theme descriptions are untrusted text. The page draws them with the site's own safe Markdown renderer (everything is escaped; only `https:` links are kept, no raw HTML, no `innerHTML` of catalogue data). The catalogue build validates ids, versions and file sizes, skips anything invalid with a warning, and stores a SHA-256 for every file. Download counts are read from `api.github.com` with a plain read-only request – no token, cookie or account data is sent to GitHub or anyone else. The deploy job that uploads the files to the `addons` release is separate, has `contents: write` only there and uses the built-in `GITHUB_TOKEN`; if it fails the site still deploys.
- **Store export:** the custom icon is read in the form as a data URL, limited in size, and only drawn on canvases – it is never run or inserted as HTML. The generated `scripts/after-pack.js` only calls `rcedit` on the packed `.exe`.
- **Emulator:** the editor-to-game messages are still checked with the per-run token and the sending window; the new network and background controls only change what the preview game sees.

## v4.9.25 notes

- No security-relevant change. The Particle Editor plugin (1.1.1) gains one more number setting (start height offset); like every other setting it is read with a number check, clamped to its range when pasted as JSON, and never put into the page as HTML.

## v4.9.24 notes

- **Particle Editor plugin** runs only in the app and needs no permissions: no network, no file access, no `eval`. Everything it shows is drawn from numbers.
- Settings pasted with **Paste JSON** are treated as untrusted: the text must parse as JSON and carry the Vextra marker, only known settings are kept, numbers are clamped to their range, colours must be `#rrggbb`, choices must be one of the listed options and the emoji field is cut to 4 characters. Nothing from the pasted text is put into the page as HTML.
- The editor adds its own `<style>` block (fixed text, no user input) and builds every control with DOM calls. The particle `draw` / `build` functions are copied into exported games as text like the other plugin objects. They use only the object's own numbers; particle counts are capped (800 in 2D, 600 in 3D), so a bad or hostile value cannot freeze a game.
- Saved presets live in the plugin's own settings on this computer and are filtered when read.

## v4.9.23 notes

- **CodeQL #42** (`scripts/ci-retry.js`, incomplete string escaping): fixed. Arguments are quoted for `cmd.exe` with the full rule (backslashes before a quote and at the end are doubled, quotes escaped). The helper only ever runs commands written in the workflow files – never text from issues, pull requests or users – so this was hardening, not an exploitable path.
- **iOS build logs** are uploaded as a workflow artifact (kept 14 days) only when the build fails. They contain compiler output, not secrets: signing certificates and profiles are decoded to temporary files that are deleted, and nothing from them is printed. If you add secrets to the iOS job later, keep them out of `ios-build.log`.
- The iOS job runs `sudo xcode-select -s` on the GitHub-hosted runner, with a path found under `/Applications/Xcode*.app` (no user input). It changes only that disposable machine.
- `actions/upload-artifact@v4` is the only new action; it is first-party (`actions/`).

## v4.9.22 notes

- **`auto-retry.yml`** has `actions: write` and `contents: read` only, needs no secrets, runs no code from the repository (it only calls `gh run rerun --failed` on a run of *this* repository), reads the run id and attempt number from the event (checked to be digits), and stops after 3 runs. It reacts only to the workflows named `release-build` and `release-mobile`. A run cancelled by a person is not started again.
- **`scripts/ci-retry.js`** runs the command that the workflow file gives it; it never takes input from users, issues or pull requests. Tries are capped at 10 and the wait at 10 minutes.
- **Runner fallbacks** only change the machine image (GitHub-hosted images); no new third-party actions were added. Tauri's own signing/updater settings are untouched.
- **Full screen / quit messages** between a game and the page around it carry only `{ vx: 'fullscreen' | 'fsstate' | 'quit', on }` – no data, no tokens. The Vextra website acts only on messages whose sender is its own game frame (`event.source`), and the game acts on `fsstate` only from its parent window. Quit goes to `history.back()` or the website's own Explore page – never to an address taken from a message.
- **`sites/` folder**: the same checks as `games/` (allowed file types, sizes, no links out of the folder). The builder now leaves out a bad *file* instead of skipping the whole page; nothing that is not on the allow-list is ever copied to the published site. The folder name is still limited to `[a-z0-9._-]`, and a name is used once per repository.
- **`catalog.json`** (formerly `games.json`) is read over https from the repository owner's own `github.io` address, limited to 6 seconds, and every entry is validated (`slug` `[a-z0-9._-]`, id `[a-z0-9]{8,16}`, text trimmed and cut) before it is used. The old name is only a fallback.
- **Short ids** start with `g` or `s`; the website uses that letter only to choose a word ("game" / "site") for an error message – never to decide what is loaded or trusted.
- **Card links**: the id for a GitHub-hosted card is read from the repository's own `catalog.json` over https (validated `[a-z0-9]{8,16}`), on at most 12 repositories per page load; it never sends a token.
- **Markdown editor**: still only edits text. The preview uses the same tag / attribute allow-list DOM builder (no HTML string is parsed); icons are created with `createElementNS`. Pasting an address over selected text only accepts `http(s)://` addresses.

## v4.9.21 notes

- **Short links `play/?g=owner/id`**: the value must match `owner[/repo]/id` (letters, digits, `-`, `.`, `_`; id 8–16 lowercase letters/digits) or it is refused. It is turned into an address only on `https://<owner>.github.io/<repo>/`, so a link cannot point anywhere else; the page then goes through the same checks and sandbox as `?src=`. Ids are random (about 50 bits) and checked for repeats; an id is a public label, not a secret.
- **Account name and picture in the manifest**: the display name is stripped of control and direction characters and limited to 40 characters; the picture is a ≤ 40 KB `data:image/png|jpeg|webp` string that is checked again by the website before it is shown (anything else is ignored). Nothing secret is stored: no token, no email.
- **Markdown editor**: it only edits text; the preview uses the same DOM builder with the tag / attribute allow-list as before. Descriptions are trimmed and limited to 8000 characters.
- **404 page**: `404.html` is static text with a link back to the gallery; the one inline script reads only the page's own address.
- **Touch controls**: on-screen controls are no longer also treated as taps on the game (a logic fix, no new permission).
- **Repository choice**: an old default repository name is replaced by the new default only when the old one does not exist, so a repository you own is never switched away from.
- Everything entered is trimmed before it is stored or sent (titles, descriptions, tags, versions, repository names, token).

## v4.9.20 notes

- **`play/?src=` same-host rule**: the 4.9.19 rule refused every address on the website's own host, which also blocked the site owner's own GitHub Pages games (`…github.io/vextra-games/`). It now refuses only the website's own pages (its own folder); other folders on the same host are allowed, because only the account that owns the host can publish there. Everything else about `?src=` is unchanged (https only, sandboxed frame, untrusted manifest fields, "Hosted on …" notice).

## v4.9.19 notes

- **`play/?src=` (pages hosted elsewhere)**: https only, no embedded credentials, and never this website's own address (a frame there could read the sign-in). The page is shown in the same sandboxed frame (no top navigation; it keeps its own origin, so it cannot read the website's storage), with a visible "Hosted on <host>, not by Vextra" notice and an "Open in a new tab" link. Everything read from its `manifest.json` / `vextra.json` / `games.json` is untrusted: lengths limited, tags and names pattern-checked, the description rendered with the safe Markdown renderer. No token or cookie is ever sent to those hosts. Publishing to GitHub Pages sends the token only to api.github.com, as before; website uploads skip file types the checker does not allow, dot files, `..` paths and anything named `vextra.json`.

## v4.9.18 notes

- **Published bundles**: sign-in required; at most 50 per account and 30 publishes per 10 minutes; graph ≤ 1.5 MB or VXScript ≤ 200 KB; name, description, tags and version are length-limited and cleaned. Icons must be PNG, JPEG, WebP or GIF (checked by their first bytes, not their name), ≤ 200 KB, are stored as files and served with `nosniff`, a sandbox CSP and cross-origin read allowed for the website. Only the owner can delete a bundle. Downloading a bundle only adds blocks; nothing runs.
- **Social endpoints** (`react`, `follow`) need sign-in and are rate-limited; one view counts per address per game per 10 minutes; nobody can follow themselves; a person can follow at most 500 creators; reactions accept only like, dislike or none.
- **Embedding**: hosted games now send `frame-ancestors https: http://localhost:* http://127.0.0.1:*` (no `X-Frame-Options`) so the website can show them in a frame; they remain on their own `/p/<user>/<name>/` path and the frame on the website is sandboxed (scripts, same-origin of the game, pointer lock, fullscreen, gamepad and similar play features only; no top navigation).
- `manifest.json` is written by the server from cleaned fields; descriptions are plain text there and are rendered on the website with a safe Markdown renderer (everything escaped first, only http/https/mailto links, no pictures, no raw HTML; heading ids get a `user-content-` prefix so they cannot clash with the page). In the app the Markdown extras (footnotes, definition lists, emoji, highlight, sub/superscript) run after escaping and never touch link addresses.
- **Markdown in the app** (bundle descriptions, AI replies) is turned into DOM nodes by `VX.markdown.node`: a small reader turns the renderer’s own output into elements one by one (the browser’s HTML parser is never used) and only allow-listed tags and attributes are kept (no event handlers, no `javascript:`/`vbscript:` links, `style` only for the code-block line-number width). This closed three CodeQL alerts (#37–#41).
- Smart instruments are generated from a name by a fixed recipe (no code from files); imported track names and programs are only matched against a built-in list.
- Account deletion removes the account's bundles, icons, likes, play counts and follows.

## v4.9.17 notes

- Bundle manifests (`*.manifest.json`) are validated on import: only known fields, capped lengths and file size (2 MB), and the graph or VXScript must compile. Descriptions go through the safe Markdown renderer (HTML escaped, web images removed); nothing in a manifest is executed except the blocks it describes, which run in the normal game sandbox. My Bundles are stored locally in the app settings.

## v4.9.16 notes

- The website still never signs in on its own; the app's ticket is redeemed only after you press **Sign in**, and only against the server address the app supplies when that address is `https://` or a loopback `http://` address. Failed sign-ins show an error instead of silently continuing.
- Profile pictures are fetched cross-origin from the Vextra server (public, CORS-enabled, served as a sandboxed image with `nosniff`) and displayed as image blobs; no new hosts.
- *Open website* hands only a plain `https://` link (with the one-time ticket in the `#fragment`) to the system browser through the existing link opener.
- Preset bundles are plain VXScript compiled by the same compiler as user scripts and inserted as blocks; they run inside the usual game sandbox and need no new permissions. The Play frame now exposes `window.__vxGame` inside the sandboxed game page (not to the editor) so automated tests can inspect it.

## v4.9.15 notes

- **Emulators** run only inside the existing sandboxed Play frame (no `allow-same-origin`); the device shim is injected into the game page and talks to the editor over the same token-checked message channel. No new network access, files or permissions. Emulated touch events are synthetic (`isTrusted` false), so anti-cheat input checks may flag them while an emulator is on.
- **Website sign-in** from the app now needs an explicit click; a sync ticket in the URL is never redeemed automatically.
- **AI test frame** gets Play's permission list (pointer lock, etc.) but stays sandboxed without `allow-same-origin`.
- AI lifetime token totals are stored locally in app settings only.

## v4.9.14 notes

- Model download retries talk only to Hugging Face over HTTPS (same repositories as before); no new hosts, and a retry never skips verification of the files huggingface_hub performs.

## v4.9.13 notes

- **Local server port check**: when the server's port is taken, the app asks it for `GET /api/health` on `127.0.0.1` only; a program that does not answer like a Vextra server is left alone (it is never stopped) and the server starts on another free local port. The server still listens on localhost only. Only a Vextra server binary found by name is ever ended as a stale server, as before.
- **One job lock** for the singer install/update and the Blender download, with a guard that always releases it; stopping a job before removing its files means no installer writes into a folder while it is being deleted.

- **Singer port check**: before reusing a port, the app sends one `GET /health` to `127.0.0.1` only and accepts the port only if the answer is the singing bridge's; otherwise it starts the bridge on another free local port. No data is sent anywhere else, and the bridge still listens on localhost only.
- **Install/remove**: an uninstall now cancels a running install instead of refusing; the install lock is released by a guard when the work ends, so a reloaded window cannot leave it stuck. Model downloads still go only to Hugging Face over HTTPS (`HF_HUB_DISABLE_XET=1` selects the regular HTTP download).

## v4.9.12 notes

- **Sheet-music import** (MIDI, MusicXML/.mxl, ABC, PDF text) is parsed entirely on your device with no network access. Files are treated as untrusted: 12 MB size limit, 20,000-note limit, no scripts executed, XML parsed with the browser's `DOMParser` (no external entities are fetched). Pictures and scanned PDFs are refused with an explanation instead of being sent anywhere.
- CodeQL alerts #33/#34 addressed: table cells in generated docs now escape backslashes before pipes, and MusicXML is read by a small built-in XML reader instead of the browser's `DOMParser` (DOCTYPE and entities are ignored, only the five basic character entities are decoded, element count is capped), so score text never reaches an HTML/XML parser.
- **Play-preview storage bridge**: the sandboxed Play frame (no `allow-same-origin`) now keeps an in-memory `localStorage` and posts changes to the editor, which only accepts messages carrying the per-session channel token, limits key/value sizes and stores them under a per-project key. The sandbox is unchanged.
- **OBJ/MTL/texture import** runs locally: textures are only read from files you pick (or from inside a `.zip` limited to 200 MB / 300 entries), via temporary blob URLs that are released afterwards; nothing is fetched from the network.
- **AI singer** timeout is configurable (`VEXTRA_SING_TIMEOUT`, default 1 hour); the bridge still only listens on localhost with its CORS allow-list.
- Block-demo recorder (developer tool) captures audio from the preview frame only; it is not part of the shipped app.

## v4.9.11 notes

- **iOS build backup.** The backup attempts run the same reusable workflow with the same limited permissions (`contents: write` to attach the file to the release, nothing else) and `secrets: inherit` only to the repository's own workflow file. Apple signing secrets are used the same way as before; they are never printed and only the first attempt that succeeds uploads a file.

## v4.9.10 notes — website

- **App ↔ website sign-in (“sync”).** The app asks the server for a one-time ticket (`POST /api/sync/ticket`, signed-in only, valid 2 minutes) and opens the website with it in the **URL fragment** (`#sync=…`), which browsers never send to any server. The website swaps it once (`POST /api/sync/redeem`, single use, rate limited) for its own session. Nothing is shared except that session; the website never sees your password or the app's token.
- **`server=` in the sync link** is only accepted when it is `https://` or `localhost`, so a crafted link cannot point the website at a plain-HTTP or arbitrary-scheme address.
- **The website no longer ships the Studio.** The deployed site has no editor, plugins or themes, which removes that whole code surface from the public site. Registration and login are done in the app only; the site cannot create accounts.
- **Download buttons** only link to `https://github.com/…` release files returned by the GitHub API (the file name and version are inserted as text, never as HTML). If GitHub cannot be reached the button falls back to the releases page.

## v4.9.10 notes — app and server

- **CodeQL “Double escaping or unescaping” (High) in the AI web-search parser is fixed.** HTML entities in search results are now decoded in a single pass with a fixed table, so `&amp;lt;` can no longer turn into `<` by being decoded twice.
- **Profile pictures.** `PUT /api/me/avatar` needs a signed-in session; it accepts only PNG, JPEG or WebP, at most 150 KB, and checks the file's first bytes (not just the declared type). `GET /api/avatar/:name` is public, answers with `Content-Security-Policy: sandbox` and `nosniff`, so an image can never run as a page. Only a version number (not the picture) is part of the public profile.
- **Usernames are global.** Names are compared in a normalised form on the server (case, accents and look-alike characters), so nobody can register a name that differs only by case; this was already enforced and is now covered by a test.
- **GitHub Pages publishing moved to Integrations.** The GitHub token is kept in the secret store and is only ever sent to `api.github.com`; it is not part of any project file. The Cloud panel no longer has a separate “publish to my GitHub” form.
- **AI provider switcher.** API keys are remembered per provider (so switching does not send one provider's key to another provider). The switcher only offers the built-in provider list; Claude Code, Codex and OpenCode are separate programs that are *not* run by Vextra.
- **Play preview** now allows the game frame the clipboard (`clipboard-read`/`clipboard-write`) so the Clipboard block works; the browser still asks the player before a game can read the clipboard.

## v4.9.9 notes

- **Developer tools** are enabled in desktop builds (`devtools` Tauri feature, opened by F12). Anyone with access to the running app can inspect it, as with any browser; this exposes nothing that the app does not already hold in memory. On macOS the feature uses a private WebKit API, which is fine for direct distribution but may not be accepted by the Mac App Store.
- **AI permissions.** Two new permissions, *Change app settings & switch tabs* (default *ask*) and *Search the web* (default *deny*). `app_settings` only touches primitive settings and refuses any key matching key/token/secret/pass/path/url/root/plugins. Web search sends only the search words to DuckDuckGo; results are labelled untrusted and are never followed as instructions. While the AI acts, a banner and tint make it visible and a Stop button is always available.
- **Updates never delete user data.** Installer hooks remove data only on uninstall with “delete data” ticked.
- **Exports** are generated locally in the browser; no data leaves the machine. The Windows/Linux/macOS bundles are unsigned launchers, not signed binaries.

## v4.9.8 notes

This release combines the app changes of 4.9.6 and the website changes of 4.9.7.

- **Website build:** the three pages are built from differently named sources (`site/pages/home.html`, `explore.html`, `account.html`), and the deploy refuses to publish if one of them is the wrong page. No security impact on its own, but a wrong page at the site root could have shown the wrong sign-in page.
- **Website version** (`WEBSITE_VERSION`) is shown in the footer; it is only displayed after a strict character check.

- **Store icons** accept pasted or loaded SVG. It is passed through an allow-list cleaner (drawing shapes and gradients only; no scripts, event handlers, `style`, `use`, `image`, `foreignObject`, external references or `data:` URLs) when saved and again when shown, in games, in the editor and in generated sites. Anything that cannot be cleaned is dropped.
- **AI `ask_user`:** the question and choices are shown as plain text; the answer goes back to the AI as the user's reply. It does not approve other actions.
- The account page links no longer build addresses from the page; the script folder is only trusted when it is an http(s) address.

## v4.9.5 notes

- **Dependency:** `cookie` updated to 0.18.3 (private-cookie nonce reuse in forked processes).
- **Accounts:** usernames and display names are compared in canonical form to block look-alike impersonation. Existing colliding accounts are kept and listed in the server log.
- **Anti-cheat** is a deterrent, not a security boundary. It now relies less on browser-specific stack traces; never trust client-side scores for anything that matters.
- **Clean URLs:** only GET/HEAD requests are redirected, so form posts are unaffected. The exported nginx/Apache rules have not been tested on real servers.

## v4.9.4 notes
- **Where account data lives.** The server's database (password hashes, sessions, published items) is in your user folder by default (see README), readable only by your own account in the usual way for that folder. Back it up like any private data; it holds password hashes and live sign-in tokens (hashed). Anyone who can read that folder can read it.
- Moving old data copies it (the old `server/data` copy stays, so delete it yourself if you no longer want it on disk).
- A server on this computer (`http://localhost`) is still only reachable from this computer.

## v4.9.3 notes
- **Server address variable (changes the 4.9.2 note).** A non-https `VEXTRA_SERVER_URL` is ignored in public builds, except `http://localhost` / `127.0.0.1`, which only ever reaches a server on the visitor's own computer, never anyone else's. Browsers may ask the visitor to allow access to the local network; the server answers that check (`Access-Control-Allow-Private-Network`).
- Icons are generated from the project's own icon file; no new code or permissions.

## v4.9.2 notes
- **Deleting from GitHub** uses your token only against `api.github.com`, only inside `games/<name>/` of the repository named in the game's own link, and only when the token belongs to the account that owns it. Nothing is deleted anywhere else.
- **Tokens.** Prefer a fine-grained token limited to the one repository (Contents, Pages, Workflows, and Administration only if Vextra must create it). Tokens stay in the app's secret store.
- **Explore reads public GitHub data.** Games found through the `vextra-games` topic are listed only from `https://<account>.github.io/…` addresses, titles are escaped, and anyone can add that topic to a repository, so treat those entries as unverified (they carry no “verified owner” mark, unlike games published through a Vextra account). The list is cached in the browser (public data only).
- **Mobile builds.** Signing keys and Apple certificates are read only from GitHub Actions secrets, written to the runner's temporary folder and never to the repository or the release. Without a key the Android APK is debug-signed: fine for trying the app, not for distribution. Phone apps do not include the desktop helpers (local server, PHP, AI singer, Blender).
- **Server address variable.** A non-https or localhost `VEXTRA_SERVER_URL` is ignored in public builds instead of being baked into them.

## v4.9.1 notes
- **Redirect hardening (CodeQL).** Generated pages no longer send visitors to an address taken from the URL; targets come from a fixed list or a fixed prefix plus a segment matched by a strict pattern.
- **GitHub token.** Kept in the app's secret store, sent only to `api.github.com`, never to a Vextra server or into an exported game. Use a token with the fewest scopes that work (`public_repo`, `workflow`) and revoke it on GitHub if lost.
- **Ownership proof for GitHub links.** The server registers an external game only after fetching `<page>/vextra.json` and finding your username in it. Only `https` `github.io` addresses are fetched, with no redirects, a 64 KB cap and an 8 second timeout. *Limit:* anyone with write access to the repository can change that file.
- Explore's creator list shows usernames and counts only, no email or other account data.

## v4.9.0 notes
- **No license keys, no signing keys.** The 4.8.0 key and encrypted-page code is gone, so there is no private key to protect or lose. Games rely on the store's (or RevenueCat's) purchase records; the game only calls `window.VXStore` / the RevenueCat plugin if the packaged app provides them. *Limit:* a game runs on the player's device, so a determined person can edit an exported file to skip the check – it is a purchase flow, not copy protection.
- **Payment webhooks (exported site server).** `/api/pay/stripe` verifies `Stripe-Signature` (HMAC-SHA-256 over `timestamp.body`, constant-time compare, 5-minute tolerance against replays); `/api/pay/lemonsqueezy` verifies `X-Signature` (HMAC-SHA-256 over the raw body). Secrets come only from the environment (`STRIPE_WEBHOOK_SECRET`, `LEMONSQUEEZY_WEBHOOK_SECRET`) – never from site files or the editor. Without a secret the endpoints answer 503; bodies are limited to 512 KB and the endpoints are rate limited. Only the member id carried by *your own* checkout link is trusted after a valid signature.
- **Paid pages** are checked on the server on every request (login first, then purchase status); members without a purchase get the plans page (HTTP 402). Checkout links must be `https://`; the redirect only goes to the plan URL stored in `site.json`.
- **Integration accounts** store public identifiers only, in the app's local storage and never inside projects or exports; values that look like secret keys (`sk_`, `rk_`, `whsec_`, “secret”) are refused. RevenueCat SDK keys in a game are the public kind and can be read by players.
- **Catalogue payments.** Prices and discounts shown in a page or game are labels; the provider or store charges the real amount. For PayPal the server builds the order from its own catalogue (a price in the link is ignored), captures it only for the signed-in member whose id is in the order, and checks status, amount and currency before unlocking. Webhook references carry `<member>_<item>_<interval>` and are matched against a strict pattern. Tier / item access is checked on the server on every request.
- **Opening links.** The desktop opener accepts only `http(s)` addresses (no spaces, control characters, quotes or angle brackets, at most 2000 characters) and starts the chosen browser directly with the address as one argument (no shell).
- **Managed server.** With `VEXTRA_SERVER_URL` set the app ignores the user-set server address and never displays the address or port. An admin (server `ADMIN_USERS`, reported as `admin` by `/api/me`) may use another address (https, or http on localhost). This is a user-interface rule, not a security boundary against someone editing their *own* browser storage – that only changes which server *their* copy talks to; the server still checks every request. The address itself is public by nature (the browser has to call it), so never put secrets in it. Hosting controls (`/api/host/*`) stay limited to the computer that runs the server.
- **Main website.** `site.js` keeps the sign-in token in the same browser storage key as the Studio; it is sent only to the configured server. Server address comes from the build (`VEXTRA_SERVER_URL`). Form-results CSV downloads neutralise spreadsheet formulas.

## v4.8.0 notes
- **Paywall – license keys (games).** A license key is `VXL1.<payload>.<signature>`: the payload names the game, an optional buyer label and expiry; the signature is ECDSA P-256 / SHA-256. The game holds only the **public** key (in its settings). The **private** key is created in the editor with WebCrypto, kept in the app's local storage on the seller's computer and offered as a backup download; it is never written into the project file or an export. Keys for another game, signed by another key, altered or expired are refused. *Limit:* a game runs on the player's device, so the check can be removed from an exported file by a determined person, and a valid key can be shared – this is deterrence and a purchase flow, not copy protection. Purchase links must be `http(s)://` and open with `noopener,noreferrer`; the store hook only calls `window.VXStore` if the packaged app provides it.
- **Paywall – encrypted pages (websites).** Paid pages are encrypted at export with AES-256-GCM using a random content key; each access code wraps that key in its own slot (PBKDF2-SHA-256, 150 000 rounds). The page contains only ciphertext; unlocking happens in the browser (`vxlock.js`, no inline script, so the server's CSP is unchanged) and the code is remembered per site in `localStorage`. Choose long random codes: anyone holding the file can try codes offline, and the slot count and size are visible. Removing a code needs a new export, and anything already decrypted by someone stays decrypted.
- **Safer uninstall.** The deletion helper only works inside the integration's own folder (`singer` / `blender` under the app's local data folder), never follows symlinks into other folders, and the "stop programs" step only ends processes whose executable lives inside that folder. It writes a log to `logs/<name>.log` (kept outside the removed folder, ≤ 400 KB).
- **Update checks** only make read-only requests: the GitHub commits API for SoulX-Singer (a commit id) and the public `download.blender.org/release/Blender5.2/` listing. Nothing is installed without a button press. Blender is downloaded over HTTPS from blender.org; **Blender 4.2 LTS (end of life) is no longer offered** – 5.2 LTS receives security fixes until July 2028.
- **Editable VXScript pane.** Text typed into the pane goes through the same VXScript compiler as before (a closed grammar, no code evaluation); a failing compile leaves the blocks unchanged.

## v4.7.0 notes
- **AI singer (managed install, desktop app).** Only when you press *Install* on the **Integrations** tab and confirm (the dialog states the size, about 8 GB), the app downloads into its own folder `%LOCALAPPDATA%\studio.vextra.app\singer` (macOS/Linux: the app's local data directory): the `uv` tool from `github.com/astral-sh/uv` (releases), a Python 3.10 build via uv, PyTorch from `download.pytorch.org` and the Python packages in SoulX-Singer's `requirements.txt` from PyPI (`gradio`, `wandb` and `sageattention` are left out), the SoulX-Singer source from `github.com/Soul-AILab/SoulX-Singer` (`main` branch, **not pinned to a commit and not signature-checked**), NLTK language data and the two model repositories from Hugging Face. Treat it like installing any open-source Python project: it runs third-party code with your user's rights. Nothing from your projects is uploaded. Every step logs to `install.log`; an interrupted install resumes; **uninstalling the app always deletes the folder** (NSIS and MSI; an update never does) and *Uninstall* on the Integrations tab deletes it on demand.
- **The singing bridge listens on 127.0.0.1 only** (`bridge.py`, started and stopped by the app, killed on exit), has no sign-in, accepts requests up to 1 MB, checks every field (≤ 400 notes, pitch 24–108, text ≤ 600 characters), and answers cross-origin calls only for the Tauri app and origins you pass with `--origin`. Other programs running as you on the same computer can reach it – do not run it on a shared machine or bind it to another address without your own authentication. The studio only accepts `http(s)://` bridge addresses without embedded passwords, sends only lyrics and notes (no cookies, no referrer), and only when you press *Sing*.
- **Nothing is installed by the installer.** Neither the AI singer nor Blender is touched at install time; the Windows uninstaller only *removes* what the Integrations tab added (`singer` and `blender` folders under the app's local data folder), never on an update.
- **Blender integration.** *Install add-on* copies the bundled `vextra_tools.py` into Blender's user add-on folder (or the downloaded Blender's own folder) and *Open Blender* starts Blender with `--python-expr` that only enables that add-on. The optional portable Blender comes from `download.blender.org` (version 4.2.3, not checksum-verified). The add-on's link server listens on 127.0.0.1 and requires the pairing key, as before. `bridge.py` now builds its CORS header from the allow-list instead of echoing the request header (CodeQL *HTTP response splitting*).
- **Service worker (web version only).** The installable web app caches same-origin files of the app itself; it ignores other origins, `/api/` and `/__ext`, is not registered in the desktop app or on localhost, and never stores projects or sign-in data (those stay in the browser's own storage).
- **Touch bridge.** `touch.js` turns finger gestures on elements marked `data-touch="bridge"` (node graph, 2D scene view) into the same mouse events those editors already handle; it adds no new data paths.
- **VXSite blocks.** *Embed a web page* accepts `https://` addresses only and renders them in an iframe with `sandbox="allow-scripts allow-popups allow-forms"` (no same-origin access, no top navigation) and `referrerpolicy="no-referrer"`; *Social links*, *Download card*, *Audio player* and the other new blocks pass every address through the same safe-link check (no `javascript:` / `data:`) and escape all text. The site preview no longer shows a second login link.
- **Saving files.** The new save helper uses the desktop app's Save dialog or the browser's save picker; it never writes anywhere without a user choice (the browser fallback uses the normal download).
- **Block ports** are display only; hidden ports still run exactly as wired.
- **Shortcut Keyboard add-on.** It creates `KeyboardEvent`s on the element you last focused (the same events a real keyboard sends); it reads no text, stores only its layout, position and size in the plugin settings, and its *paste* button asks the browser for clipboard access (the browser may prompt).
- **Helpdesk removed.** The Helpdesk server routes, vault, SSH/SCP and file-deployment code no longer exist, which removes that attack surface. Old `helpdesk/` folders on a server (inventory, vault, uploaded files) are no longer used or read; delete them if you no longer want that data.

## v4.6.0 notes
- **File deployment (Helpdesk).** Uploads are admin-only (same rule as the rest of the Helpdesk: only the Vextra app on the server computer), stored under `helpdesk/files/` (directory mode 0700) with the SHA-256 computed on the server, limited to 200 MB, and uploaded in ordered chunks that are refused if they are out of order, oversized or incomplete. File names are restricted to letters, digits, spaces and `. _ ( ) + -` (no `..`, no slashes), and the target folder to `A–Z a–z 0–9 . _ - / \ :` without `..` or spaces, so neither can reach another path or act as an option.
- **Copy then verify.** Files are copied with `scp` using the same sign-in and host-key handling as ssh (password via the askpass helper, never on a command line). After the copy the device reports the file's SHA-256; if it differs from the uploaded file the copy is **deleted and nothing is run**. A dry run copies nothing.
- **Running a file is code execution on the device.** It happens only for packages that say so, only after the Deploy confirmation (which says the file will be run), with the rights of the chosen sign-in, and it is written to the audit log. The *Arguments* field is inserted as typed (so installers get their switches); it is limited to one line of 300 characters and is admin-only. Paths are always quoted. Only upload and run files you trust. A file that a package uses cannot be deleted.
- **Voices and lyrics** run entirely in the app (Web Audio); lyrics are never sent anywhere. Lyrics are limited to 600 characters per track, and numeric fields in the studio are range-checked.
- The simulated tilt/shake messages are still accepted only from the editor window that started the game (token + origin check); the game's browser motion events are only raised from those messages.

## v4.5.0 notes
- **Helpdesk threat model.** Network scanning is limited to private ranges (at most a /22, 2048 addresses per scan, rate limited) and is only probing/ARP. Management (devices, sign-ins, packages, deploy, actions, tickets admin) is refused unless the request comes from the Vextra app on the computer that runs the server (the same check as hosting); signed-in users can only raise and read their own tickets and never see internal notes.
- **Sign-ins** are encrypted with AES-256-GCM using a random key in `helpdesk/vault.key` (mode 0600). This keeps passwords out of backups and the JSON file; it does not protect against someone who controls the server computer. Prefer key files over passwords. Secrets are write-only through the API.
- **No injection:** scripts reach a device through ssh's standard input, never the command line; host names and user names that could be read as ssh options are refused; package names, versions, service names are validated and quoted; URLs must be https and installers need a SHA-256 that is verified before running; custom scripts are admin-only and flagged. SSH host keys are trusted on first use (`StrictHostKeyChecking=accept-new`) into the helpdesk's own known_hosts file.
- **Every change** (scan, add/remove device, deploy, action, sign-in, settings, ticket status) is written to an audit log. CSV exports neutralise spreadsheet formulas.
- Music/audio: recording asks for the microphone permission each time and nothing is uploaded.

## v4.4.2 notes
- **Form patterns:** custom regular expressions are rejected if longer than 200 characters, invalid, or shaped like nested repeats (`(a+)+`); the exported server evaluates them in a `vm` context with a 50 ms timeout and always re-validates what the browser checked.
- **Client validation is convenience only;** the server is authoritative. The login/sign-up popup changes no access rules, and "who sees it" (members/guests) stays cosmetic – members-only *pages* are enforced by the server.
- **`MIN_PASSWORD`** (Vextra Cloud server, 6–64, default 8) is enforced on register and password change; `/api/health` reports it.
- Map address search sends only the text you type to OpenStreetMap Nominatim.
- Anti-cheat variable guard no longer stacks proxies (stability fix, no change to checks).

## v4.4.1 notes
- Start-up fix only: native calls are retried for a few seconds when the webview briefly reports an opaque origin. Only that one error is retried; every other error, the capability set and the IPC origin checks are unchanged.

## v4.4.0 notes
- **Sites made with the website builder** run on a small server that ships inside the exported folder. It stores passwords only as salted **scrypt** hashes, uses random session tokens (stored hashed; `HttpOnly`, `SameSite=Strict`, `Secure` on HTTPS), validates every form field on the server, refuses cross-site posts (Origin / Sec-Fetch-Site), limits request size and rate, locks out repeated wrong logins, hides e-mail and private fields from public lists, sends a strict Content-Security-Policy (no inline scripts), `X-Frame-Options: DENY`, `nosniff` and HSTS on HTTPS, serves only `public/` (no dot-files, path traversal blocked) and protects `/admin` with a rate-limited password (PBKDF2-SHA256, 210 000 rounds, or a random one printed at first start). CSV downloads neutralise spreadsheet formulas.
- **The builder never writes raw HTML from the page author:** all text is escaped, links accept only http(s), mailto, tel and relative addresses, image sources cannot be `javascript:` URLs, and there is no raw-HTML block.
- CodeQL findings fixed in the site server template: the admin-password comparison uses scrypt (no plain SHA-256 of a password) and error replies never echo exception text.
- **Advanced blocks:** Markdown is escaped before it is formatted and only safe link addresses survive; style options are whitelisted (colours must be hex, numbers are clamped, so a value cannot add CSS or attributes). Video embeds are rebuilt from a YouTube / Vimeo id (never copied from the owner) and the exported server's `frame-src` is limited to a fixed list (YouTube privacy mode, Vimeo, OpenStreetMap) and only for embeds the site uses; otherwise frames are blocked. New field types (date, web address, phone, rating) and **conditional fields** are validated on the server; a field whose condition is not met is neither required nor stored. Phone fields are never listed publicly. **“Who sees it” (members / guests) only hides a block in the browser** – real access control is *Members only* pages, which the server enforces.
- **UI designer removed:** `.vxui` is no longer a special file type, and the plugin call `vx.designer.registerComponent('ui', …)` now returns an error (game objects are unaffected).
- **Not covered:** e-mail sending, payments, password-reset mails and multi-server scaling. Run it behind HTTPS (see the generated `HOSTING.md`) and back up the `data` folder. A single process keeps its data in one JSON file.
- **Anti-cheat** runs in the player's browser, so a determined cheater can still defeat it; it is documented as best-effort deterrence and reporting, and scores that matter should also be checked on a server. The admin passphrase is stored only as a SHA-256 proof inside the exported game; keep it long. Anti-cheat report routes on the Vextra server accept reports from anyone (size- and rate-limited) but are readable and bannable only from the app on the computer running the server (loopback + `X-Vextra-Admin`).
- **Port forward / tunnel on publish:** the app only opens the server to the internet after you choose to (or set it to remember). While public, sign-up needs the server invite code and admin routes answer only this computer (unchanged); the ghost tunnel keeps your IP hidden, a port forward does not – the dialog says so.
- **QR code for two-step sign-in** is generated locally in the app; the secret never leaves the app and the server.
- **Read aloud** uses the device's own speech voices; no text leaves the device.
- The server-outdated notice now re-checks automatically and only restarts the local server when the app is allowed to.

## v4.3.1 notes
- **Bundled server lifetime:** the desktop app passes its process id to the server it starts; the server exits when that process is gone. Leftover servers are ended only by the exact file name `vextra-server` (never by port or other names) and only when their reported version differs from the app's, before an update, or by the installer.
- Fixed CodeQL "incomplete string escaping" findings: PHP ini values escape `\` and `"` and cannot contain line breaks; database `LIKE` filters escape `\`, `%` and `_`; docs table cells escape `\` and `|`.
- The AI cool-down is read from the saved lock before every request, so it cannot be shortened by opening a new chat, switching chats or reloading.
- Terminal shells are chosen from a fixed list or a custom program you enter yourself; the terminal still only runs after you confirm it and only from the panel.

## v4.3.0 notes
- **Share certificate:** a self-signed certificate is created per share, lives only as long as the share and is deleted when sharing stops (or earlier with *Delete certificate*; refused while in use). The auto-detected public address is looked up only when you start a public share; you can override it.
- **Terminal / PHP / database commands** exist only in the desktop app. The terminal runs with your own user rights in your project folder. The PHP server binds to `127.0.0.1`, runs without a console window and is killed (with its children) on stop or exit.
- **Database clients:** only `mysql`/`mariadb`/`psql` executables are accepted; host, user and database names are validated; passwords go through an environment variable (never on the command line, never saved to the project). SQL is sent on stdin.
- **PHP recommended setup** disables remote includes/URL fopen, hides PHP version and errors, hardens session cookies and disables shell-execution functions; changes are shown before saving and stored in your project (`.vextra/php.ini`), never in the system php.ini.
- **VXScript** remains compile-only; the new `block` statements are checked against the real block registry.

## v4.2.0 notes
- **Hosting:** private by default and never switched to public automatically. The host controls (`/api/host/*`) answer only to this computer (loopback, no proxy headers, localhost Host, `X-Vextra-Admin` header). The ghost-domain helper (cloudflared) is downloaded only after you agree. A direct port forward (UPnP) exposes your real IP address; the ghost domain hides it. Invite codes are required for new accounts while public. Self-signed certificates are for testing and collaboration and will show a browser warning.
- **.vxpack / .vxs:** unpacking skips programs (.exe, .sh …), absolute and `..` paths and enforces size/file limits; scripts are compiled to blocks and never executed; games run only in the play sandbox.
- **Updates:** a copy of your data is saved before installing; data is removed only by uninstalling with the data option.
- Plugins can read files via `readBase64` / `readDir` only inside their permitted folders.

## v4.1.0 notes
- **Play-test & screenshots (AI):** the game or page runs in a hidden iframe with `sandbox="allow-scripts"` only (no `allow-same-origin`, no forms, popups, pointer lock, camera or microphone), so it cannot reach the editor, your files or the Tauri bridge. Messages from it are accepted only from that frame's window and only with a one-time random token; the frame is removed when the test ends and a 25 s (games) / 12 s (pages) time limit stops runaway code. The probe script injected into the test copy is never written to your project or exported games. Screenshots are JPEG data URLs held in memory; they leave your computer only when you use a provider that receives images (below).
- **Attachments (AI):** files are read in the browser, kept in memory for the session and never written anywhere unless the AI uses `save_attachment` (needs the *Create & edit files* permission; same protected-path rules as every file write: inside the open folder only, never `.env`/keys/`.git`/`node_modules`). Limits: 8 files per message, 12 MB pictures, 80 MB video, 40 MB audio, 25 MB other. Videos are reduced to four small frames. **Pictures, video frames, text-file contents and play-test screenshots are sent to the AI provider you selected** – use a local model (Ollama, LM Studio) to keep them on your computer. Attached text files are treated as data, not instructions, but remember any model can be influenced by text it reads; keep the permissions on *Ask* when working with files you do not trust.
- **Permission:** *Play-test & take screenshots* is Deny / Ask / Allow like every other ability; it changes nothing in your project. Chat-only mode turns it off.
- **Loop guard:** a run that repeats itself is stopped after one warning, so a misbehaving model cannot keep changing files or spending tokens indefinitely (the *Max actions per request* limit still applies).
- **Token limit:** a per-hour cap; on reaching it the AI stops, sends one extra hand-over request to the provider you chose, and locks for an hour. The count is stored locally.
- **Design permission:** opening editors and the Blender link are gated by the `design` permission (default *ask*). Blender is reached only on localhost through the add-on's pairing key; no other desktop apps are controlled.
- **Visible play-test window** uses the same `allow-scripts`-only sandbox.

## v4.0.1 notes
- **Updater diagnostics (release workflow):** the "prepare the signed updater" step prints only yes/no and the public key's length. The private key (`TAURI_SIGNING_PRIVATE_KEY`) and its password are read from repository secrets into an environment variable, are never echoed, and GitHub masks them in logs. A missing secret or placeholder public key keeps the updater **off** (fail closed) – installers are still built, and no unsigned update is ever offered.
- **Keep the private key out of the repo and zips:** `C:\Users\<you>\.tauri\vextra-updater.key` stays outside the project. Do not overwrite your committed `src-tauri/updater/pubkey.txt` with the placeholder shipped in source archives.

## v4.0.0 notes
- **Windows signing secrets:** the certificate (`WINDOWS_CERTIFICATE`, base64 `.pfx`) is written to the runner only long enough to import it into the user store and is deleted immediately; Azure credentials are read from repository secrets and never written to files. `sign.conf.json` (thumbprint or signing command, no secrets) is generated per build and git-ignored. Signing changes nothing for users who verify the checksums.
- **Hash links in previews:** the preview frame is still sandboxed; the injected handler only changes the page's own `location.hash` and scrolls. It does not read other frames or the parent.
- **vxui export:** link targets and anchor names are sanitised (`#`, `/`, `http(s):`, `mailto:`, `tel:` only; anchor ids reduced to `A-Z a-z 0-9 _ -`), every value is HTML-escaped, and the countdown embeds only a number and an escaped string in its script. `javascript:` links are not produced.
- **Extras plugin:** all text is escaped; the 2D/3D object code is self-contained and runs only inside the game's own sandbox.
- **Editor suggestions:** not a security change, but nothing is sent anywhere – suggestions are local.
- **CodeQL:** the two *Improper code sanitization* alerts (vxui exporter, Extras countdown) are fixed: values embedded in an inline `<script>` go through an escaper for `<`, `>`, `&` and U+2028/9 instead of a `</script>` search-and-replace.
- **AI background runs:** `vx.pin()` only exposes the tab the request started in; a closed tab is reported as "no longer open" and nothing is written elsewhere. Permissions (deny / ask / allow) apply unchanged to background runs, and previews are not opened over another tab.
- **AI model list:** the list request goes to the URL you typed, with your key only when you entered one. It is sent through the app's own network call (https, or http only for this computer).
- **vxui pages and previews:** page names and anchors are reduced to `A-Z a-z 0-9 _ -`; the phone/tablet preview is a sandboxed frame; `#` links change only the page's own hash.
- **Updater errors** are shown as text only (no markup) and never expose the signing key.

## v3.12.0 notes
- **Auto-updater:** updates are verified with a minisign public key compiled from `src-tauri/updater/pubkey.txt`; an unsigned or tampered download is rejected. The private key lives only in GitHub secrets (never in the repo), the endpoint is HTTPS-only, no `dangerous*` options are used, and the updater commands are Rust-side only (no `updater:default` capability for the webview). The downgrade guard (`requireSignedVersion`) is not enabled yet.

## v3.11.3 notes
- **MSI data removal:** deleting data on uninstall is destructive, so it is opt-in at every step: the question defaults to *No* (also after a 2-minute timeout), a silent uninstall deletes nothing unless `REMOVEUSERDATA=1` is passed, upgrades never delete (`UPGRADINGPRODUCTCODE`), and the paths are fixed (`%APPDATA%\studio.vextra.app`, `%LOCALAPPDATA%\studio.vextra.app`) – never a folder the user chose. The question is a small inline JScript custom action; it only shows a Yes / No box and sets a property, and its failure is ignored (`Return="ignore"`). Some antivirus products treat any script custom action in an MSI as suspicious; installers may be unsigned unless Windows signing secrets are configured (see v4.0.0 notes) – verify downloads against `SHA256SUMS.txt`.
- **Updater:** *(superseded in 3.12.0, which added a signed auto-updater – see below.)* The private updater key must be stored only as an encrypted repository secret (or kept outside the project folder), never in the repository or a release zip.
- **Delete-everything button:** it only touches Vextra's own data folder and browser storage and asks for confirmation first.

## v3.11.2 notes
- **Workflow dependencies:** the release and Pages workflows use the newest major versions of the official actions (`actions/*`, `tauri-apps/tauri-action`, `swatinem/rust-cache`, `dtolnay/rust-toolchain`) and the newest runner images and Node.js LTS, so they get upstream security fixes. Actions are referenced by major-version tag, not pinned to a commit hash; if your threat model requires it, pin them to full commit SHAs (Dependabot's `github-actions` ecosystem can keep those up to date). Permissions are unchanged: `contents: write` only for the build / checksum jobs, `pages: write` + `id-token: write` only for the Pages deploy.

## v3.11.1 notes
- **Pages workflow:** no longer triggered by releases (tags cannot deploy to the protected `github-pages` environment). It keeps the minimum permissions (`contents: read`, `pages: write`, `id-token: write`); the deploy step is the only one that can publish, and only from the default branch.

## v3.11.0 notes
- **Store Export for VR / AR (Steam):** the generated launcher serves the game from a local http server bound to `127.0.0.1` on a random port (path-traversal safe, `Cache-Control: no-store`) and starts the player's installed Edge / Chrome with a separate profile folder; nothing is reachable from the network. The generated Android / iOS projects only add the permissions a VR / AR game needs (camera for AR, motion sensors) and iOS explains them to the player.
- **Blender live link:** off until you press *Start link* in Blender. The add-on's server listens on `127.0.0.1` only (never the network), every request except a harmless `/ping` needs the random pairing key (constant-time compare; *New key* in the add-on preferences revokes it), uploads are capped at 200 MB and models sent from Vextra are imported with Blender's own glTF / OBJ importers. The key is stored in the editor's local storage on your computer. Anyone who can already run code on your computer could read the key, which is why the link is not a security boundary against local malware.
- **Release builds (GitHub Actions):** `release-build.yml` runs only when a release is published (or when someone with write access starts it by hand). It uses the built-in `GITHUB_TOKEN` with `contents: write` limited to the build and checksum jobs, needs no other secrets, validates the release ID as a number and passes it through environment variables (no shell injection from release text). Every installer gets a SHA-256 in `SHA256SUMS.txt`. **Unless the Windows signing secrets are configured (see v4.0.0 notes), the installers are not code-signed or notarised**, so Windows SmartScreen and macOS Gatekeeper may warn on first start – verify the hash against `SHA256SUMS.txt` and download only from the Releases page of this repository.
- **Live demo site (GitHub Pages):** `pages.yml` publishes a static copy of the browser build (`scripts/build-web.js`). It runs entirely in the visitor's browser: no server, no accounts, nothing uploaded; projects stay in that browser's storage. The workflow has read access to the code and write access only to the Pages deployment. Plugins in the demo are the built-in ones; the sandboxed Play / Preview frames behave exactly as in the app.

## v3.10.0 notes
- **Model loaders:** `.glb` / `.gltf` are parsed by three.js' official GLTFLoader (bundled, no network access, no external URIs – only data inside the file). Draco and Meshopt are decoded by their official WebAssembly decoders; Draco runs in a Web Worker created from a Blob and fed only the file's bytes. Files over 40 MB are refused.
- **Importing other formats (FBX, DAE, STL, PLY, 3MF):** the readers run only in the editor, are loaded on demand, and the result is re-saved as an ordinary `.glb`; they are never included in exported games. Imports are limited to 60 MB. Textures that would need a file path or URL are dropped, so an imported file can never make the editor fetch anything.
- **Bluetooth permission:** the Play frame is allowed to ask for *bluetooth* (and usb / serial / hid); the browser still shows its own picker and nothing is paired without a click.
- **Blender add-on / optimizer script:** plain, readable scripts. The add-on only calls Blender's own glTF exporter; the optimizer runs `npx @gltf-transform/cli` (downloaded from npm on first use) – read it before running.

## v3.9.0 notes
- **Bluetooth blocks** use Web Bluetooth: the browser always shows its own picker (needs a click / key / touch and https or localhost), a game can only reach the device you choose and the services listed in the block, and nothing pairs in the background. Connections are closed when the game stops.
- **Plugin block demo clips:** `demo.video` is accepted only as an `https://` or relative `.webm` / `.mp4` link (never `javascript:` / `data:`), shown muted in a `<video>` element with no autoplay.
- **Live values view:** only in the editor – the game sends short text previews of block outputs (max 34 characters each) to the editor over the same one-time-token channel as logs; exported games never send them unless the editor asks.
- **Readable values:** the new text conversion only reads values; it never evaluates anything.
- **GLB / glTF import:** a built-in parser (no third-party code) reads only the file's own bytes. Limits: 40 MB per file, node depth 64; Draco / Meshopt-compressed files are refused; a `.gltf` may only use embedded `data:` buffers and images (no file or network references); images are decoded by the browser from a `Blob`. A model that cannot be read is replaced by a wireframe box and a console warning – it never stops the game.
- **Voice commands – local and cloud speech services:** a *local model* address must be on this computer (`localhost`, `127.x.x.x`, `[::1]`); a *cloud service* address must use `https://`. Both are checked again when listening starts. The service key is stored on your computer only and is sent only to the address you typed, as a Bearer header. Audio is sent only while a Voice Command block is listening, and these services work only while testing in Vextra – exported games never contain a key and use the player's own browser speech recognition.
- **3D Text objects** are drawn on a canvas with `fillText` (text only, never HTML); the `{variable}` template is the same one Labels use.
- **Documentation clips:** the docs play only local `.webm` / `.mp4` files from `docs/clips/` (muted, with controls, no autoplay) and pass the path through the same URL check as images. The clip generator in `tools/block-demos/` is a developer tool and is not part of the app.
- **XR demo games** (VR / AR) use the existing VR / AR blocks; they request camera or headset access only when you press Enter VR / Start AR.

## v3.8.0 notes
- **Loading page** (`settings.loading`): the title, subtitle, tips and colours you type are HTML-escaped when the page is generated, colours must be `#hex` values, and the logo must be a `data:image/` URL taken from your own sprites. Nothing from these settings is evaluated as code.
- **Credit footer** for exported websites and UI designs is fixed text with no links or scripts; only its alignment and colours are configurable.
- **Store Export toolchain:** downloads still use HTTPS to the same fixed list of hosts with SHA-256 verification. The new retry only repeats the same verified request (up to 4 times) after network errors; a download that fails its checksum is never retried or used. Java 27 is the requested JDK.
- **CodeQL fix (incomplete string escaping):** the Gradle wrapper URL written to `gradle-wrapper.properties` now has backslashes escaped before colons, and replacements use function replacers so `$` sequences in a value are never interpreted.
- **Touch blocks** (Joystick, Touch Button, Touch Look) only create DOM elements and synthetic key / mouse-move events inside the game; sprites come from your own project and labels are set as text, never HTML.
- **Loading page:** the minimum display time is clamped to 1.5–10 seconds.
- **Spawn fix:** an `undefined` override no longer replaces a default value on a spawned object.

## v3.6.0 notes
- **Script → behaviour conversion** only moves text from one field of the project file to another; nothing is executed during conversion. Code behaviours run exactly as before: inside the sandboxed Play frame / exported page, never in the editor's own context.
- The **Logic tab preview** of a code behaviour runs the script once against inert stand-ins (`game`, `self`, `VXRT`… do nothing), so previewing no longer reaches real engine services such as the microphone or camera.
- **UI layout** (`scene.uiLayout`) stores only an anchor name and two numbers per element id; values are validated as numbers/known anchors when applied and are never evaluated as code.
- Layer visibility / lock in the editor is view-only state and is not saved into the game.
- **Example games are block graphs**, so they run through the same block runtime as any project (Expressions are parsed by the engine's arithmetic parser, not `eval`). The new **Light** block only sets a light's numeric brightness and a colour string on the object.
- Accessibility reports can be filed publicly (see `ACCESSIBILITY.md`); security problems should still go through the process above.

## v3.5.0 notes
- **Android toolchain auto-install (Store Export):** HTTPS only; hosts limited to api.adoptium.net, github.com / githubusercontent.com, services.gradle.org / downloads.gradle.org, developer.android.com and dl.google.com; every archive's SHA-256 is verified before it is unpacked; archive paths are checked (no zip-slip); installs go to your user folder (`~/.vextra/toolchain`), never need administrator rights, and no shell is used except Gradle's own launcher. The process runner restrictions above are unchanged.
- **Speech service fallback** is off unless you set a URL and key in Settings. The key is stored in the app settings on your computer and audio is sent only to that URL while a Voice Command block is listening.
- Example games are ordinary projects (scripts included) – review any game you import from elsewhere.

## v3.4.1 notes
- The editor's Play frame stays sandboxed (no `allow-same-origin`). Instead of loosening it for the microphone and camera, the editor opens the devices and sends the game only data (audio analysis arrays, small camera frames, recognised text). Only the frame the panel started may ask (one-time token + source check); the streams are stopped when the game stops, and nothing leaves the computer.

## v3.4.0 notes
- **Microphone, camera, VR and AR** blocks ask the browser for permission and only work while the game is open. Microphone sound and camera frames are analysed **locally in memory** (level, motion, colour) – no audio or video is recorded, stored or sent anywhere by Vextra. The *Photo* block keeps a picture only in a game variable (or a download the player triggers). Speech recognition (Voice Command) is done by the browser's own service, which may send audio to its vendor (Google / Apple) – mention this in your game's privacy notice.
- Games run inside a sandboxed frame in the editor; the frame is allowed `microphone`, `camera` and `xr-spatial-tracking` only (no geolocation, no clipboard).
- Streams are released when a block stops, the scene changes or the game is closed (reference-counted, so the camera light turns off).

## v3.3.0 notes
- **CodeQL findings fixed** (`plugins/vextra-shield.js`): *Improper code sanitization* (×3) – the exported-game scripts (save guard, embed guard) are now fixed text and read their settings from escaped `data-` attributes instead of having JSON spliced into JavaScript; *Bad HTML filtering regexp* – script-tag matching now also handles end tags such as `</script foo>`. The same regular expression was corrected in the AI site preview and the web tools.
- **Repository hygiene**: the generated server binary (`vextra-server[.exe]`) is stored with Git LFS and installers are git-ignored; publish release builds with checksums and verify downloads against them. LFS objects are fetched from GitHub over HTTPS like any other file.
- **Vextra AI**: new *Build & change site* permission (Deny / Ask / Allow); website files are written only under it, and `new_site` never overwrites existing files. Stop now aborts a pending request or approval immediately. The *Context window* limit trims what is sent to the provider.
- Dependencies were updated to their latest releases (`npm audit`: 0 known vulnerabilities).
- Drag-to-reorder uses the pointer only and moves no data outside the window.

## v3.1.0 notes (still apply in 3.3.0)
- No new network, file or process permissions. The new animation studios, 2D lights and model poses are pure front-end features that run inside the existing sandboxed game preview.
- Sprite/model animation data is stored as plain JSON inside the game file and is validated on load (frame indices outside the sprite are dropped; unknown track names are ignored).

## v3.2.0 notes
- **Vextra Shield** (built-in plugin, configurable via its ⚙ button) hardens exported games with a Content-Security-Policy (inline scripts pinned by SHA-256, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, network limited to HTTPS/WSS plus hosts you list; `unsafe-eval` stays because the engine and code behaviours need it), signs local saves to detect edits, enforces a password policy and client-side sign-in lockout, signs out idle sessions, warns before sending passwords over `http://` to non-local servers, and scans files for secrets before publishing. These are defence-in-depth measures: client-side checks can be bypassed by someone modifying the app, so the server's own controls (scrypt hashing, rate limiting) remain authoritative.
- New plugin hooks (`game.export.html`, `account.*`, `publish.before`) let plugins veto or change those actions. Plugins already run with editor privileges, so only install plugins you trust.
- `package.json` allows install scripts only for `esbuild` (`allowScripts` for npm 11.16+/12, `pnpm.onlyBuiltDependencies`, `trustedDependencies`, `dependenciesMeta`). Review any dependency before adding it to those lists.
- Fixed: selection outlines left in the 3D editor after scaling (no security impact).
- **Two-step sign-in** (server): authenticator-app codes (TOTP, SHA-1/6 digits/30 s, ±1 step, a code cannot be reused), 8 one-time recovery codes (stored hashed), and WebAuthn security keys (ES256, attestation `none`, signature-counter check). The second step uses a 5-minute ticket limited to 6 tries, plus the per-IP rate limit. Turning it on/off, adding/removing keys and new recovery codes require the account password. The TOTP secret is stored in the server's `users.json` (protect the data folder like any credential store). Keys only work from the app address they were added from.
- **Vextra AI** plugin: prompts and anything the AI reads go to the provider you choose (local providers stay on your computer). API keys are stored in Vextra's local settings. Abilities (read, edit open file, create & edit files, delete/move, build & change game) are Deny / Ask / Allow; file deletion and moves have their own permission and never touch `.git`, `node_modules` or secret-looking files; secret-looking files (`.env`, keys, certificates) are never read or written; writes stay inside the open folder. Treat model output as untrusted – review changes you allow automatically (Agent mode).
- **Local server** started from the desktop app listens on `127.0.0.1` only and keeps its data in the app's data folder. `vx.net.request` only allows `https://` (and `http://localhost`).
- Store Export projects approve install scripts only for `electron`, `sharp` and `esbuild`.
