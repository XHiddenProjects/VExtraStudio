# Changelog

All notable changes to Vextra Studio. Format follows [Keep a Changelog](https://keepachangelog.com/); versions follow [SemVer](https://semver.org/).

## [4.10.3] — current

### Security
- **CodeQL alert #43 (High, "Incomplete string escaping or encoding", `export-engines.js`).** The Godot exporter added object tags to a scene node header with an unanchored `replace(/\]/, …)`. It now edits only the first line of the node entry, at its closing bracket, with plain string slicing, so tags can never be spliced into the wrong place. Tag names were already sanitised; the output is unchanged for valid projects.

## [4.10.2]

### Fixed
- **"Windows cannot find 'C:\Program'" when starting an exported Windows game.** The Play .bat passed an unquoted browser path (`C:\Program Files\…`) to `start`; paths are now quoted and the launcher no longer uses parenthesised blocks (which broke on `Program Files (x86)`).
- **Exported games now actually play.** Walk / look / jump presets used nested bundles, Velocity in camera space, Camera, Locked Mouse and Impulse blocks that were not translated, so nothing happened and the camera stayed where it was placed. Nested bundles are flattened (recursively) and all of these blocks are translated for GDScript, C# and C++. Several key blocks on one key (for example "W held" and "W released") now work – the key state used to be consumed by the first block.
- **Camera:** the exported camera follows the game's settings – fixed, first person, follow and orbit, mouse look (Esc frees the mouse), `Camera` block actions (follow, stop follow, move to, zoom, shake, look at, mode) – in Godot (`VxCamera.gd`), Unity (`VxCamera.cs`) and Unreal (`UVxCameraRig`). Godot 2D scenes get a Camera2D that can follow an object.
- **Physics:** a shared body per object (`VxBody`) handles velocity in world / facing / camera space, gravity, jumping (Impulse, "only on ground"), sneaking, ground and wall checks. Objects with a physics body get collision shapes (Godot StaticBody3D, Unity BoxCollider / SphereCollider; Unreal uses the engine's collision).
- **Unity:** coordinates are mirrored correctly (Vextra is right-handed, Unity left-handed), lights are aimed at the scene, cameras look at the game's target, and 3D models (.glb) load through the glTFast package instead of staying empty boxes. **Unreal:** rotations use the right axes, `.glb` models are imported and fitted by the importer script, and a `UVxWorld` subsystem attaches behaviours, bodies and the camera rig when the level starts.
- Object tags become Godot groups / Unreal actor tags / Unity `VextraObject.tags`, so "find object by tag" works.
- The two self-test failures about `sql-wasm.js` / `sql-wasm.wasm`: the self-test now builds the vendored libraries when `node_modules` exists but `npm run vendor` has not been run.

### Added
- **Animations are exported.** `.glb` skeleton animations are kept – also for Draco-compressed models (re-saved with their skeleton and clips instead of a static pose) – and played by the Animation / Model Animation blocks (play, stop, pause, resume, auto idle / walk / jump / fall) in Godot, Unity (legacy Animation) and Unreal (best effort). Keyframe clips, sprite animations and the clip names of every model are written to `animations.json`.
- **Engine logos** on the export tabs (Godot, Unity, Unreal Engine, Linux, Apple; Simple Icons, CC0 glyphs – the marks belong to their owners) and a neutral Windows glyph.

### Changed
- Behaviour preset names no longer repeat "2D" / "3D" – the list already shows a badge.
- Known limits: Unity and Unreal output was syntax-checked (C# and C++ parsers) but not compiled in the engines; Unreal animation playback needs the clips to be loaded; 2D physics and `fly` are not exported; gamepad (`controller`) blocks need mapping in the engine.

## [4.10.1]

### Fixed
- **Engine exports now contain what you built, not grey boxes.** Voxel builds, primitive-group builds (e.g. the Character / Snowman presets), OBJ models and plugin-made object types are baked into `.glb` files (geometry, vertex colours, material colours, metalness/roughness, transparency) and placed in the scene with the same position, rotation and scale as in the editor. Imported `.glb` models are fitted into a unit cube exactly like the game does, so their size matches. Draco-compressed models (which Godot cannot read) are decoded and saved as static `.glb` files – animation is not kept for those.
- **Godot scenes keep their style:** sky colour or gradient, fog, ambient light, sun/spot lights aimed at the scene centre like the game, shadows, a current camera (the scene camera, or one built from the camera settings), material metalness / roughness / emission.

### Changed
- **Colour icons:** icons now use a bundled full-colour emoji font (Noto Color Emoji, subset to the icons the app uses, SIL OFL 1.1) so they are no longer tinted; the single-colour Noto Emoji font stays as the fallback for everything else. Colour rendering depends on the system web view (Chromium/WebView2 verified; WebKitGTK on Linux/WSL2 not verifiable here – it falls back to the single-colour font).

## [4.10.0]

### Fixed
- **Godot “Install Project” failed to extract `models/…`, `scenes/…`, `scripts/…`, `data/…`.** The export zips had no entries for folders, and Godot’s installer does not create missing parent folders. Every zip written by the engine exports (and by the web archive writer used for site / PWA / publish bundles) now contains an explicit entry for each folder, written before the files in it.
- **Icons showed as empty boxes in the AppImage / WSL2 (no emoji font on the system), and some blocks looked missing.** A small open-licence icon font (Noto Emoji, SIL OFL 1.1) is now bundled and used automatically when the system has no glyph.
- **VR emulator – the hands now move, the camera does not.** Hands used to be glued to the head’s view direction, so reaching meant turning the whole camera. Each hand now has its own position (drag pad), height and aim, in a body frame that ignores nodding; both hands are drawn in the headset view (ball + pointer ray, white on trigger, bigger/yellow on grip), so VR Grab can actually reach objects. Trigger / grip / A / B / X / Y and the sticks were verified to fire VR Controller outputs.

### Added
- **Your blocks become real code in the engine exports.** Godot → GDScript (one script per behaviour, attached to each object as a child node), Unity → C# MonoBehaviours already attached in the scene files (Input System package *or* the old Input Manager), Unreal → C++ `UActorComponent` classes. Translated: Always, Once, Timer, Keyboard, Number, Expression, Random, Switch, Filter, Repeater, Position, Rotation, Alpha, Size, Enabled, Velocity, Spin, Destroyer, Spawn, Sound, Text, Label. Anything else (custom JavaScript, microphone, payments, collisions, …) is **listed in the script header and the README, never silently dropped**. The Godot output was imported and run in a real Godot 4.7.2 editor with every translated block (no errors); the Unity C# and Unreal C++ output has not been compiled here.
- **Engine versions are current:** Godot **4.8**, Unity **6.3 LTS** (6000.3), Unreal Engine **5.9** (project files, READMEs, export tab labels).
- **QR codes (`VX.qr`) are customisable:** error-correction level L/M/Q/H; dot shapes (square, rounded, dots, diamond, bars); corner-eye shapes and colours (square, rounded, circle, leaf); colour or two-colour gradient; transparent or rounded background; a centre logo (data: image or https URL, size/padding/background, level raised to H automatically); `svg()`, `dataUrl()` and `png()` output. Colours and logo URLs are validated before they reach the SVG. Verified by decoding the generated codes with a QR reader.

## [4.9.29]

### Changed
- **Rust dependencies (rust-minor-patch group):** `flate2` 1.1.10 → **1.2.0** (compression library used by the desktop app's dependencies, not called directly). Updating it also pulls in `crc32fast` 1.5.3 → 1.5.6 and two new small crates it needs, `sirocco` and `adler32furious`. All are pinned in `Cargo.lock` with their checksums. `flate2` 1.2.0 and its dependencies compile here; the whole desktop app was not built.

## [4.9.28]

### Changed
- **three.js 0.187.0 → 0.188.0** (Dependabot pull request #8). The lock file now pins 0.188.0 with its checksum. I checked that every three.js file the vendor script copies or bundles (core, OrbitControls, TransformControls, the glTF, Draco, FBX, Collada, STL, PLY, 3MF, OBJ / MTL loaders and exporters) still exists in 0.188.0 and that the core module bundles; the games and the 3D editor were not run against it here, so give a 3D project a quick try.

### Fixed
- **Add-ons READMEs** say `master` (the repository's branch) instead of `main`. The deploy workflow already runs on `master`, and the "View source" links follow the default branch.
- **Add-ons page:** more space above the "Want to add your own?" note, and it now says to put a *folder* in `plugins/` or `themes/`.
- **Add-ons detail text uses the full page width** (`.px-body` max-width is now 100%).
- **Add-ons page: "View source" pointed at the wrong place.** After plugins and themes moved into their own folders the link still used the old flat path, so it did not lead to the file that the Download button gives. The catalogue now records each add-on's real path in the repository (`plugins/<name>/<name>.js`), and the build checks that the downloadable file is identical to it.

## [4.9.27]

### Added
- **Every plugin and theme has its own folder:** `plugins/<name>/<name>.js` with its `.md` page, icon and pictures next to it (same for `themes/`). The desktop app, browser mode, the website build and the tests all read this layout; files placed directly in `plugins/` or `themes/` still work. In the Studio, importing a plugin or theme, or creating one from the template, creates its folder inside your plugins / themes folder (older loose files keep working and move into a folder the next time they are saved). `plugins/README.md` and `themes/README.md` describe it.
- **`"canToggle": false` in a plugin manifest** keeps the plugin always on: the Plugins panel shows *🔒 always on* instead of a switch and it cannot be disabled, not even by editing the settings. Vextra Shield uses it.
- **Behaviour bundles: Flying and Jump & Sneak, both with mobile buttons.** *Flying (2D / 3D)*: double-tap Space to start or stop flying, hold Space to rise, hold Shift to go down, release to hover (landing while descending ends the flight); two on-screen buttons ▲ / ▼ are added for phones (double-tap ▲ to toggle). *Jump & Sneak (2D / 3D)*: Space jumps, hold Shift to sneak (walk slowly); Jump and Sneak buttons for phones. There is also a *First-person flyer* set. New blocks: **Fly** and **Sneak**.
- Ready-made behaviour bundles now have icons in the bundle library and palette (your own bundles already had custom pictures), and `VX.behaviorPresets.add({id, name, desc, dim, src, icon})` lets code add more.
- Plugins can choose their own first-start state with `"defaultEnabled": true` in the manifest (documented in `plugins/README.md`).
- **Add-ons page: plain-list fallback.** If a browser or ad blocker hides the add-on cards, the page now notices and shows a plain list with download links instead.

### Fixed
- **Blocks fired when the game started.** A key or mouse button that was released after the game opened (for example the key that pressed Run), or a gamepad button already held, counted as an input, so Keyboard / Mouse / Controller blocks could run at start. Releases of keys the game never saw pressed are now ignored, and buttons already held at start are not new presses.
- **Particle editor** has its own sparkles icon in the side bar instead of the generic plugin icon.
- **Add-ons page showed no cards in some browsers.** The page used class names starting with `ad-` (`ad-grid`, `ad-head` …), which ad blockers and tracking-protection lists hide. They are renamed to neutral names (`px-…`).
- **Plugins start switched off.** A plugin the Studio has not seen before is now disabled by default; only plugins whose manifest says `"defaultEnabled": true` start on (Markdown Preview, Text Tools, Word Count and Block Extras do; see `plugins/README.md`). Turn the others on in the Plugins panel – your choice is kept. Plugins you added to your plugins folder start off the first time they appear too. If you already used the Studio, the plugins you had switched on are switched off once by this update (turn them on again).

## [4.9.26]

The app and the website are both 4.9.26. The website gets a new **Add-ons** page.

### Added
- **Website: Add-ons page** (plugins and themes). Built from the `plugins/` and `themes/` folders on every deploy: icon, preview pictures, author, version, last-updated date, licence, tags, description and a full Markdown page for each add-on, with search, tags, sorting (name / updated / downloads) and a download button. Download counts come from GitHub: the deploy publishes every file as an asset of the `addons` release and the page adds up the counts of all versions. If GitHub cannot be reached the page still works and says the count is not available.
- **`plugins/README.md` and `themes/README.md`** – a short guide for developers: add a file (plus an optional `<name>.md`, icon and previews) and it appears on the Add-ons page by itself. `node scripts/build-addons.js` previews the catalogue.
- Every plugin and theme now has a small `<name>.md` page next to it. The loaders (desktop app, browser mode, web build, tests) only take `.js` plugins and `.json` themes, so these files never get loaded by mistake.
- **3D editor: fly with W A S D** (Q / E down / up, Shift faster) – also on phones and tablets with an on-screen stick and up / down buttons. Tool shortcuts moved to **1** Move, **2** Rotate, **3** Scale.
- **Store export:** a *Custom icon (image file)* field. It becomes the Windows `.exe` icon (a real `.ico` with 16–256 px sizes, set by a small after-pack step), the window icon and the Android / iOS / macOS / Linux icons. The form also has *Executable name* and *Output folder*.
- Forms in plugins can now react to changes (`onchange`) and have a `file` field.

### Fixed
- **3D editor: the camera jumped when the mouse moved slightly.** A dragged orbit could keep listening after the button was released (a missed pointer-up), so later mouse moves kept turning the camera. Dragging now ends on every kind of release, loss of focus or cancel, ignores moves without a pressed button and limits each step.
- **Emulator, VR headset:** the panel did nothing unless the game had already entered VR. It now shows the session state, has an *Enter VR / Exit VR* button, and starts a VR session by itself when a 3D game loads.
- **Emulator, Send to background:** it now really sends the game to the background – an overlay on the device, no animation frames, pause, `visibilitychange` / `pagehide` – and brings it back with a click or the same button.
- **Emulator, Network:** the choice now acts like a network. Offline makes `fetch`, XMLHttpRequest, WebSocket and `sendBeacon` fail (open sockets close), `navigator.onLine` and the `online` / `offline` / connection `change` events follow, and Wi‑Fi, 5G, 4G, 3G, 2G and an unstable connection add delay and drop requests. Pictures and scripts loaded by tags are not slowed down.
- **Store export:** the package id, executable name and output folder now follow the app name (and publisher) as you type, until you edit one of them yourself.

## [4.9.25]

The app and the website are both 4.9.25. Nothing changes on the website this time, but it is versioned together with the app.

### Fixed
- **Particle Editor: rain (and snow) started at the bottom.** Every effect is released from one point – the object's position, the small + marker – and rain only moves down from there, so you only ever saw it below that point. New setting **Start height offset (+ above the object)** on the Emitter tab (2D and 3D); the **Rain** and **Snow** presets now use it, so they fall through the whole preview. Rain is also a little denser and longer-lived so it reaches the bottom.
- **Particles no longer move (or lag) in the scene editor.** In edit mode the 2D and 3D views now show one still picture of the effect – it is worked out once (3D) or from at most ~200 particles (2D) – and it only animates when the game is actually playing (Play / playtest / exported game). Before, the 2D editor view used the clock and the 3D view re-calculated the particles on every redraw, which made moving the camera or selecting things sluggish and made the effect "swim".
- Plugin version 1.1.1.

### Notes
- Rain or snow objects you already placed keep their old settings (offset 0) and still start at the object. Load the preset again, or set the offset on the object (about 215 in 2D, about 4 in 3D).
- Tested in a browser: with an editor-style environment the 3D effect is calculated once and the 2D draw is identical between redraws and uses ≤ 200 particles; with a running-game environment both animate; the preview inside the plugin still animates. **Not tested inside the real Studio window / playtest** (only with stand-ins for those environments). Also: the rain now covers the top and the bottom of the 2D preview, and export-as-text of the draw / build functions still works. The 3D rain was not re-checked visually after the change.

## [4.9.24]

The app and the website are both 4.9.24. Nothing changes on the website this time, but it is versioned together with the app.

### Added
- **New plugin: Particle Editor** (`plugins/particle-editor.js`, version 1.1.0) – design particle effects for 2D **and** 3D games in a professional two-pane workspace.
  - **Stage (left):** live preview with play / pause, restart, speed (¼× – 2×), background (dark, light, black, checker), grid, a live counter (particles alive, frames per second), mouse-wheel zoom in 2D, and drag-to-look + zoom in a real WebGL 3D scene. It adapts to a narrow side bar (one column).
  - **Inspector (right), four tabs:** **Library** (picture gallery of 12 presets – Fire, Smoke, Sparks, Snow, Rain, Explosion, Magic, Confetti, Fountain, Sparkle, Bubbles, Dust – your own saved presets with delete, Randomize, Reset all, Copy / Paste JSON), **Emitter**, **Motion**, **Look**.
  - **Undo / Redo** (buttons and Ctrl+Z / Ctrl+Y) through every change, and a **↺ reset** on every setting that is dimmed when it already has the default value.
  - **New effect controls:** easing curves for size and opacity (linear, ease in, ease out, smooth), fade-in, a **colour ramp** of two or three stops with a gradient preview (or a random colour mix), hex colour boxes, and emitter shapes (circle, ring, line) – on top of rate / burst, life, speed, direction / aim, spread, gravity, drag, wind, spin, shapes (dot, square, star, streak, ring, emoji; 3D: dot, soft glow, square, ring), glow and seed.
  - **Add to scene**, **Update selected** and **Load from selected** work on the open game and say clearly when the open scene is 2D but you are designing 3D (or the reverse).
  - Two objects, **Particles 2D** and **Particles 3D** (Plugins palette, also editable in Properties): they play by themselves in the running game, move with the object, can be shown / hidden with the usual blocks, and are included in exported games. Each particle is calculated from the time alone (nothing to save) and the number is capped (800 in 2D, 600 in 3D). In the editor they show a still picture with a small marker.
  - Settings from 1.0.0 keep working: new settings simply use their defaults.
  - The existing **Emit** block is untouched; the plugin is for continuous or designed effects.

### Notes
- Tested in a browser: all shapes, bad/empty values (draws nothing instead of an error), burst once/repeat, the exported-as-text copy of the draw/build functions, a real WebGL render of the 3D effect, presets and their pictures, undo / redo, per-setting reset, all four tabs, saving a preset, Randomize, 3D rendering, a narrow (phone-width) layout, and switching 2D ↔ 3D with no console errors. **Not tested:** inside the full Studio window with a real game open (Add to scene / Update selected), on a phone, and the exported game running outside the Studio.

## [4.9.23]

The app and the website are both 4.9.23. Nothing changes on the website this time, but it is versioned together with the app.

### Fixed
- **CodeQL #42 (High) – "Incomplete string escaping or encoding" in `scripts/ci-retry.js`.** On Windows the helper put quotes around arguments but only escaped the quote character, not the backslashes in front of it. It now follows the Windows quoting rules: backslashes before a quote (or at the end) are doubled, then the quote is escaped. Checked with arguments that end in a backslash, contain quotes, and contain both.
- **The Markdown editor's text-style dropdown was hard to read** – its list used dark text on the dark popup. The box and its list now use the app's own text and panel colours.
- **iOS build: "`Build Rust Code` failed" (exit code 65) – cause found from your full log.** The linker said `ld: library 'clang_rt.ios' not found` and searched in `Xcode_26.6.app` while the build itself ran with `Xcode_16.4.app`: two different Xcode versions were mixed on the runner (the default one had no iPhone support, `xcodebuild` used another). The iOS job now starts with a step that picks **one** Xcode that has the iPhone SDK and the iOS compiler runtime (newest first), switches to it with `xcode-select` and sets `DEVELOPER_DIR` for every later step. If none qualifies it stops with a message listing the installed Xcodes.
- **iOS diagnostics kept** in case something else goes wrong: the toolchain versions are printed first; on failure the Rust library is built with cargo outside Xcode, the error lines go to the run's **Summary** page, and the logs (`ios-build.log`, `cargo-ios.log`) are kept 14 days under **Artifacts** (`ios-build-logs-<runner>`). The signed build now writes its log too.

### Notes
- Not tested: the iOS fix on a real GitHub macOS runner (I cannot run one; the workflow is checked with actionlint and the cause comes from your log). If it still fails, the Summary page and the uploaded logs show why.

## [4.9.22]

The app and the website are both 4.9.22. Redeploy the website for the play-page changes. Publish a page once more to move it into the new folders and get a short link.

### Fixed
- **Release builds no longer die on a flaky step.** The failed runs you showed (macOS Intel stopping at 21 minutes, iOS waiting for a Mac) were a failing *build* step and a missing Mac. Now:
  - every desktop platform builds up to **3 times** in the same job (attempt 2 repeats it after a pause and reuses the compiled code; attempt 3 is the simplest recipe: Linux `.deb`, macOS `.app` + a `.dmg` made by hand, Windows NSIS `.exe`);
  - downloads (`npm ci`, `apt`, `cargo install`, Gradle, uploads) retry themselves (`scripts/ci-retry.js`);
  - every job and long step has its own **time limit**, so one stuck step cannot hold up the rest;
  - a new workflow, **`auto-retry.yml`**, re-runs *only the failed jobs* of a failed or timed-out release run (at most 3 runs; a run you cancel yourself is left alone). An even re-run uses **another runner image** (`macos-26-intel` → `macos-15-intel`, `macos-latest` → `macos-14`, …), so a sold-out or broken image is not tried twice;
  - iOS is tried on up to three Mac images and each one builds twice; the fallbacks start after a failure **or time-out**, but no longer when you press Cancel;
  - a manual run can rebuild **just one platform**.
- **A site's short link said "Link not found".** One odd file (a `.pdf`, say) made the catalogue builder skip the whole site, so it never appeared in the list file (`games.json` then, `catalog.json` now). Now only that file is left out (with a warning) and the site still goes online; a folder without `vextra.json` is published too. Publishing now waits until `catalog.json` lists the page, so "Published" means the short link works.
- **Fullscreen did nothing** on phones and inside the website. The website and the game now use the Full Screen API (with the Safari name), and where the browser has none (iPhone) or refuses, the game fills the whole screen and shows a ✕ to leave. A game inside the website asks the page to go full screen, and the game's own *Full screen* button and *Full Screen* block do the same.
- **Quit**: in the Studio the test run stops, a native app closes, and on the website the player goes **back to where they came from** (Explore if there is no history). It no longer shows a dead "Game closed" screen inside the frame.
- Cards that came from the Vextra server but live on GitHub opened a long `?src=` link; they now use the short `?g=owner/id` link (the id is read from the repository's `catalog.json`).

### Changed
- **Repository layout:** games are saved in `games/<name>/`, websites in **`sites/<name>/`**. The public address stays `…/vextrastudio-libs/<name>/`, so a name is used once per repository (publishing a site under a game's name is refused with a clear message). A site that an older version saved under `games/` moves to `sites/` the next time you publish it, keeping its id and creation date. Removing a page deletes it from whichever folder it is in. The workflow now watches `games/**` and `sites/**`.
- **The list file is now `catalog.json`** (it was `games.json`, but it holds websites too). It is written by the repository's build step as `{ items: [...] }`. The website and the app read `catalog.json` first and fall back to the old `games.json`, so repositories you have not published to since 4.9.21 keep working; the old file disappears the next time you publish.
- **Short ids tell games and sites apart:** new ids are 11 characters starting with `g` (game) or `s` (site). Older 10-character ids keep working.
- **Wording:** a game never says "site" and a site never says "game": not-found cards, "not published here", the creator card, the share text, the publish dialogs. When the kind cannot be known (an old id that no longer exists) it says "game or site". The button is now **Explore games/sites**.
- The *Your games and sites* heading on the profile page has space above its cards.

### Added
- **A much more professional Markdown editor** (every description box): *Write / Split / Preview* with a live preview and synced scrolling; a grouped toolbar (text style menu, bold, italic, strikethrough, highlight, bullet / numbered / **task** lists, quote, inline code, code block, link, **table**, divider, sub/superscript, footnote, undo/redo); toggling (pressing Bold again removes it); **Enter continues a list, task list or quote** and an empty item ends it; Tab / Shift+Tab indent list items (Tab elsewhere still moves focus); pasting an address over selected text makes a link; shortcuts Ctrl+B / I / K / E, Ctrl+Shift+X / H; a status bar (line, column, words, characters); a **focus mode** (full window, Esc leaves); a built-in **syntax cheat-sheet**. Edits use the browser's own text insertion, so Ctrl+Z always works.
- `scripts/ci-retry.js` – a tiny cross-platform "run it again if it fails" helper for CI.
- The catalogue page (`index.html` of the repository) lists *Games* and *Websites* separately.

### Notes
- Not tested for real: the release workflows on GitHub (they were checked with actionlint and their logic with local scripts), a real GitHub account, the touch/fullscreen behaviour on an actual iPhone/Android phone, and the Windows/Tauri app. Browser tests cover the editor, the runtime helpers, the website play page and the card links with a pretend GitHub.
- If a release job still fails three times, open the logs of the three *build & upload to the release* steps – each attempt is its own step.

## [4.9.21]

The app and the website are both 4.9.21.

### Added
- **Short play links**: published GitHub pages now get a unique id, and the share link is `…/VExtraStudio/play/?g=owner/id` (for example `?g=xhiddenprojects/k7x2m9qa4b`) instead of the long `?src=https%3A%2F%2F…` address. The id is made once, kept when you publish the same page again, and never repeats (it is checked against the repository's `games.json` and the other pages in the same publish; the checker also drops a repeated id). The website turns the id into the real address by reading the owner's `games.json`, so nothing is stored on the website. Old `?src=` links still work.
- **The Vextra account is shown, not the web address**: the manifest now carries the account's display name and a small picture, so the play page shows *Admin · @admin* with the account picture instead of `xhiddenprojects.github.io`.
- **Profile page**: the account page now has a tidy button row (*My public page*, *Explore*, *Sign out of this browser*), a count of your games and sites, and a **Your games and sites** list with everything that account published (server and GitHub Pages).
- **Markdown editor** for every description box (publish forms, the GitHub popup, bundle details): Write / Preview tabs, a toolbar (bold, italic, strikethrough, heading, quote, lists, code, highlight, sub/superscript, link, footnote), Ctrl+B / Ctrl+I / Ctrl+K and a character counter.
- **Publishing again fills the form back in**: when a page is already published, the description, tags and version are loaded from it (GitHub Pages and the Vextra server) so you can change them; raise the version when you change something.
- **Custom 404**: the GitHub repository now serves a friendly `404.html` (not GitHub's plain one), and the website's play page shows its own "This game is not published here" message with *Check again* when a page does not exist.

### Fixed
- **Publishing went to the wrong repository**: a saved repository name from before the rename (`vextra-games`) was created again. The old default name is now only used when that repository already exists; otherwise `vextrastudio-libs` is used and remembered.
- **Touch buttons fired twice**: a finger on the game's Touch Button (and the Joystick / on-screen controls) also counted as a tap on the game. Those controls are now left to themselves.
- **Trimming**: titles, descriptions, tags, versions, names, repository names and the `generator` field are trimmed everywhere (no more `"Vextra Studio "`). The app version was read from the wrong place, which caused that trailing space.
- The "published" check waits for the new version of the page (not an older build) before saying it is live.

### Notes
- Tested with a pretend GitHub, local servers and a browser: short links, 404 message, creator card, editor, builder and trimming. Not tested on a real GitHub account, the live website, a phone for the touch fix, or a real Windows/Tauri build. The profile page list was only syntax-checked.

## [4.9.20]

The app and the website are both 4.9.20.

### Changed
- The default GitHub Pages repository is now **`vextrastudio-libs`** (was `vextra-games`), so your pages live at `https://<you>.github.io/vextrastudio-libs/<name>/`. A repository name you already saved keeps working; the Explore topic (`vextra-games`) is unchanged so existing repositories are still found.
- The publishing workflow is now **`.github/workflows/vextra-libs.yml`** (was `vextra-games.yml`), since it publishes sites as well as games. The next publish removes the old file from a repository that has it, so only one workflow runs.

### Fixed
- **Your own GitHub Pages games would not open** on the website (`Cannot open that link`) when they live on the same host as the website (for example `xhiddenprojects.github.io/vextra-games/…`). Only the website's own pages are refused now.

## [4.9.19]

The app and the website are both 4.9.19.

### Added
- **Publish without your server running**: when your server is on this computer (127.0.0.1 / localhost), **Cloud ▸ Publish** now offers *Publish to GitHub Pages* (or *Set up GitHub Pages*) instead of a link that only works on your computer. The link you get is on the Vextra website: `…/VExtraStudio/play/?src=<your GitHub Pages address>` – it works for everyone, any time, with no Vextra server and no sign-in. "This computer only" is still there.
- **Play any published page on the website**: `play/?src=https://…` opens a game or site hosted anywhere (GitHub Pages, your own website) inside the Vextra website. The website reads `manifest.json` (or `vextra.json`) next to it for the title, Markdown description, tags, version and last-updated, and `games.json` for "More from this creator". Likes and follows need a server, so they are hidden there; a "Hosted on …, not by Vextra" notice is shown. Explore cards for GitHub games open this page, and Explore has an **Open a published link** box.
- **Publish a site/game to GitHub Pages** (button renamed from *Publish a game…*): a popup lists every open game and your website project folder with checkboxes (pick several), each with title, address name, and optional description, tags and version. Websites are uploaded as a whole folder (only web file types; skipped files are listed). It works from the Integrations tab, needs no Vextra account, and the result shows the website link plus the direct page.
- GitHub publishing now writes `manifest.json` (same details as `vextra.json`; a site that has its own `manifest.json` keeps it).

### Fixed
- **Publish to GitHub Pages** said “Open a game first” when started from the Integrations tab (the active tab there is not a game). It now publishes the game you used last, and the message explains that websites are published with Cloud ▸ Publish.

### Notes
- Publishing to GitHub Pages, the new popups and the website’s `play/?src=` page were tested against a pretend GitHub and in a browser; not tested on a real GitHub account or the live website, and not on a real Windows/Tauri build.

## [4.9.18]

The app and the website are both 4.9.18.

### Added
- **Publish a bundle**: right-click a bundle ▸ *Publish bundle…* (or *Publish* in My Bundles). The window asks for the **bundle name**, a **Markdown description** (with Preview), a **bundle icon** (file upload, resized to 128×128) and the **version**. Published bundles appear in *More bundles ▸ Popular* for everyone on your server.
- **Bundle icon**: the green block + blue-grey grid picture is the default icon. Published (packaged) bundles show it **with the arrow badge**; bundles that are not packaged show the **same picture without the arrow**. A custom icon replaces both.
- **Play page on the website**: published games and sites now open on the website itself (`play/?u=<user>&s=<name>`) in a frame, with **share**, **like / dislike**, **follow** the creator, the **Markdown description**, **last updated**, **version**, **tags** (click one to filter Explore), play count and **More from this creator**. Explore cards link to it.
- **`manifest.json`**: every game or site published to the server now gets a `manifest.json` next to `index.html` (format `vextra-manifest`: title, author, kind, description, tags, version, updated). The play page and Explore read the same details. A site that already has its own `manifest.json` (for example a web-app manifest) keeps it.
- **Publish form** (website and GitHub Pages) now has **Description (Markdown)**, **Tags** and **Version**.
- **Markdown**: custom heading ids (`### My Great Heading {#custom-id}`), definition lists, footnotes (`[^1]`), emoji (`:tada:`), highlight (`==text==`), subscript (`H~2~O`) and superscript (`E=mc^2^`) – in the app (docs, previews, descriptions) and on the website. New *Markdown support* docs page.
- **Smart instruments**: if an imported track's instrument is not in the list, one is made from its name (plucked, bowed, brass, voice, pads and more) and kept on the track; the track strip shows a **Sound** box to describe it again.

### Fixed
- **Music import** put *Grand piano* on every track. Instruments are now matched from the file: General-MIDI program numbers, MusicXML part / instrument / MIDI program, ABC `%%MIDI program` and voice names, and percussion. Unknown ones become smart instruments, and the import message says which.

### Changed
- The server lets the **website embed published games** (`Content-Security-Policy: frame-ancestors https: http://localhost:* http://127.0.0.1:*` instead of `X-Frame-Options: SAMEORIGIN`).
- Deleting an account also deletes its published bundles, likes, play counts and follows.

### Security
- Fixed the CodeQL alerts (*DOM text / exception text reinterpreted as HTML* in the bundle description preview, the AI chat and the Markdown renderer). Markdown shown from descriptions and AI replies is now built as DOM nodes through an allow-list (`VX.markdown.node`) instead of assigning HTML strings to `innerHTML`.

### Removed
- The `examples/` folder (Night Shift files) is gone from the repository. Night Shift is still in the editor's *Examples*.

### Notes
- Not tested on a real Windows/Tauri build, on real devices (emulators), 3D presets (no 3D engine in the test checkout) or against a live public website; the server endpoints and the Markdown renderers were tested locally.

## [4.9.17]

The app and the website are both 4.9.17.

### Added
- **More bundles** window (Bundles group of the block palette) with three tabs: **Popular** (the ready-made VXScript bundles), **Recent** (what you added lately) and **My Bundles**. Each entry shows an icon, version, author, tags and a Markdown description, with search and an *Add to graph* button.
- **My Bundles + manifest.json**: right-click a bundle ▸ *Save to My Bundles…* to give it an icon, description (Markdown), version, author, tags and 2D/3D. Entries can be edited, exported as `<name>.manifest.json`, deleted, and imported again from a manifest (it can carry the blocks as a `graph` or as `vxscript` text).

### Changed
- The palette's **Bundles** group is now just **New Bundle** and **More bundles…**. **New Input** and **New Output** appear only while you are inside a bundle, and the palette refreshes when you open or leave one.

### Notes
- A manifest is plain data: names and text are length-limited and shown as text, descriptions are rendered with the safe Markdown renderer with web pictures switched off, and only blocks (not scripts) are imported.

## [4.9.16]

The app and the website were 4.9.16.

### Fixed
- **Open website** (Cloud tab) did nothing in the desktop app, because a pop-up cannot be opened from the app window. It now opens your normal browser.
- **Profile picture** now shows on the website: pictures are fetched from your server with the website's own requests and shown from memory, which works where the browser refused a plain image from a local or other-origin server. (The app already showed it.)
- **Signing in on the website from the app** now follows the server the app is using. Before, a website that remembered an old server address redeemed the app's ticket on the wrong server and failed silently. If it still fails, the banner now says why and offers *Try again*.
- **AI accent colour** now also colours the tint, banner and Stop button shown while the AI is using your device (purple by default; your colour when *Use my own accent color* is ticked).

### Changed
- **Preset behaviour bundles are now VXScript bundles** and live in the block palette under **Behavior Bundles** (the ✨ button and the inspector preset menu are gone). Click or drag one into a behaviour: it becomes ordinary bundle blocks you can open, rename and change, and *Edit as VXScript* shows the same text. Included: *First-person player* (walk + look + jump), *Platformer player*, *Top-down player*, and the single bundles Walk (2D), Run and jump (2D), Camera follows (2D), Walk (3D, camera relative), Look around (3D mouse), Jump (3D), Spin forever, Patrol left and right.

### Fixed
- The **Behavior Bundles** group disappeared from the palette in simple mode (its only blocks are hidden there). It is now always shown, with the presets in it.

### Testing note
- Tested in a headless browser: every preset compiles, and the top-down Walk bundle moves an object while a key is held and stops on release. The 3D presets compile but were not run, because 3D needs the vendored 3D engine, which was not available in the test environment.

## [4.9.15]

The app and the website were 4.9.15.

### Added
- **Device emulators in Play** (new *Emulator* menu): iPhone 15 Pro, iPhone SE, iPad Pro, Pixel 8, Galaxy S24, Android tablet, a VR headset (stereo view with head and controller sliders), and AR on an iPhone or Pixel (a virtual room replaces the camera). Each one sets the screen size, pixel ratio, user agent, touch, safe areas, notch/status bar/home bar, rotation, battery, network, dark mode and background/foreground, hides the APIs that platform lacks (no vibration on iPhone, motion permission prompt) and turns the mouse into touch. **Honest limits:** this emulates behaviour, not hardware or GPUs – it is not real WebXR, ARKit or ARCore, so always do a final check on a real device.
- **Preset behaviours and bundles**: ✨ in the Logic list and *Add preset…* in the inspector add ready-made code behaviours – walk (top-down 2D, camera-relative 3D), run & jump (platformer), look around (mouse/touch), jump, follow camera, spin, patrol – and bundles such as *First-person player (walk + look + jump)*. They are normal behaviours you can edit.
- **Detach** is now a labelled button on each behaviour chip, and *Detach from selection* is in the behaviour's right-click menu (the behaviour itself is kept).
- Empty objects now have **Physics** options (static, dynamic, kinematic, collisions).
- AI settings: **custom accent colour**.

### Fixed
- The website no longer signs a browser in from the app on its own: a `#sync=` link now shows "Sign in with the account from the app?" and only continues after you click **Sign in**.
- **AI singer** now starts automatically when the desktop app opens (setting *Auto-start the AI singer*, on by default), fixing "Could not reach the singing bridge at http://127.0.0.1:8765/health".
- **Settings** in the block editor is no longer hidden by the VXScript pane in simple/split mode; it floats over the graph.
- **AI test frame** has the same permissions as Play (pointer lock, etc.), removing the "Blocked pointer lock" / SecurityError messages.
- **AI token counter** shows the real percentage over the limit and keeps **all-chats totals** that deleting a chat no longer resets.
- Removed the leftover `renderer/js/designer` folder (the UI designer was retired earlier).

## [4.9.14]

The app and the website were 4.9.14.

### Fixed
- **AI singer model download** survives a dropped connection ("IncompleteRead … ChunkedEncodingError"): the multi-GB files are now retried up to 60 times, each time resuming the partial file, with longer network timeouts, instead of stopping the whole install.

## [4.9.13]

The app and the website were 4.9.13.

### Fixed
- **Every integration now has the same safeguards as the AI singer.** Installing/updating the singer and downloading Blender share one job lock that is released by a guard when the work really ends (a reloaded window can no longer leave it stuck). A repeated click on the same job waits for it and reports how it ended; a different job running gives a clear message naming it; **Remove** (singer or portable Blender) stops the running job first.
- **Local server (accounts, collaboration, publishing)**: if another program already used the server's port, the app took it for the Vextra server and that program answered "not found". The app now checks that the port really belongs to a Vextra server and otherwise starts one on the next free port and follows it automatically.
- **AI singer install** no longer shows "The AI singer is already being installed" / "Wait for the installation to stop first" errors. A second click now simply waits for the running install and reports how it ended; **Remove** stops a running install first. The "installing" flag is also cleared when the install really ends, even if the window was reloaded meanwhile (before, it could stay stuck).
- **"127.0.0.1:port – not found"**: if another program already used the singer's port, the studio took it for the singer and that program answered "not found". The app now checks that the thing on the port really is the singing bridge and otherwise starts the singer on the next free port. For a custom address, the message now says another program is answering and what to change.
- The singer model download no longer prints the "Xet Storage … hf_xet is not installed" notice over and over (the regular download is used on purpose).

## [4.9.12]

The app and the website were 4.9.12.

### Added
- **Music studio – Import sheet music…** reads MIDI (.mid), MusicXML (.musicxml/.xml/.mxl), ABC (.abc) and PDFs that contain MusicXML or ABC text, and turns them into editable tracks (tempo, length and notes included). Printed or scanned notation (pictures, image-only PDFs) needs optical music recognition, which is not built in – the studio says so and points to exporting MusicXML/MIDI instead.
- **Animation block plays clips inside 3D models** (new *Clip* and *Fade* options, *clips* output) – the separate Model Animation block is retired (hidden from the palette, still runs in old projects).
- Docs: clips with sound show sound controls; documentation tables are cleaned so no row is torn apart.

### Changed
- **3D model import**: an `.obj` now comes in with its `.mtl` materials and texture images (pick them together, or drop one `.zip`) and becomes a textured model instead of a single plain block. Without the extra files you get a clear note about what was missing.
- Dev tooling: `@tauri-apps/cli` now tracks `latest` (2.13.1 today).
- **Touch Check** has no inputs – it watches touch by itself every frame and fires on start and on change.

### Fixed
- **Music studio grid** now follows the Grid size (1/4–1/32) and redraws as soon as you change it.
- **SoulX-Singer "took too long"**: the first run (model download/load) can take many minutes; the wait is now up to an hour and `VEXTRA_SING_TIMEOUT` adjusts the bridge.
- **Save Value, Game Save, Leaderboard and Achievements** didn't persist in the Play preview (the sandbox blocks storage); they now do.
- Block clips: captions moved above the game so they no longer cover labels, bars, alerts or achievements; Ease, Sound, Bluetooth and Display Order demos fixed; new Hearing demo; bundle clips show the bundle being opened; clips can carry audio.

## [4.9.11]

The app and the website were 4.9.11.

### Added
- **README status badges** for the two build workflows: *Desktop build* (`release-build`) and *Mobile build* (`release-mobile`, Android + iOS). They turn green or red with the latest run and link to the workflow's page.

### Fixed
- **iOS release build no longer stops on a GitHub runner failure.** The iOS job now lives in its own reusable workflow (`ios-build.yml`). `release-mobile.yml` runs it on `macos-latest`; if that fails (for example “The job was not acquired by Runner of type hosted”) it is tried again on `macos-14`, then on `macos-15`. A later try only starts when the one before failed, so a normal release builds once. The overall run still shows the first attempt as failed, but the `.ipa` is attached to the release by the backup. The Android job and the desktop builds are unchanged.

## [4.9.10]

The app and the website were both 4.9.10.

### Added
- **Signed-in user instead of Login / Register.** Create your account in the app; **Cloud → Open website** signs you in on the site (a one-time link valid 2 minutes). The header shows your picture and name; the account page is a read-only profile. Names are global – nobody can take one that already exists (case-insensitive).
- **Download section on the front page.** It detects your device (Windows, macOS, Linux, Android, iOS) and downloads the file straight away (`.exe`, `.msi`, `.dmg`, `.AppImage`/`.deb`/`.rpm`, `.apk`, `.ipa`) instead of opening the releases page. If the newest release has no file for your device yet, the newest release that does is used, and the button shows the version of the file you actually get. Buttons carry the device's logo (Windows, Apple, Linux, Android, phone).
- **Profile picture.** Change it in the app (**Cloud → Profile picture…**, cropped to a square and shrunk automatically, max 150 KB); it shows in the app and on the website (header, account, Explore).
- **GitHub Pages in Integrations.** Set up GitHub Pages once (token + repository) in **Integrations → GitHub Pages**; the *Publish a game to GitHub…* button only appears there after setup.
- **AI: switch model or provider in the chat.** Click the model name above the chat: pick any provider (Ollama local/cloud with the models installed on your computer, Claude, OpenAI/Codex models, OpenCode Zen, Gemini, Groq, …) and a model, then *Use this*. Each provider remembers its own key and last model. New provider preset **OpenCode (Zen)**. *Claude Code, Codex and OpenCode themselves are command-line programs – Vextra cannot run them inside the app; you switch to the models/providers they use.*

### Fixed
- **Block demo videos.** The caption used to cover the bottom of the game, so HUD labels (“Result: …”) were hidden, and keys did not always reach the game, so nothing happened. Captions now sit at the top while the game plays, the game window is focused before keys are pressed, and every clip is checked after recording (the demonstrated block must be on the canvas, no label may still show `{value}`).
- **Wrong demos.** *Expression* (and the bundle and Touch Look demos using it) fed the `a` input, which by design only stores a value – the formula runs on **eval**; *To Number* was shown with text it can't convert. Both demos now show the real behaviour.
- **Clipboard block in the Play preview** was blocked by the browser (the preview frame lacked clipboard permission).
- **Play preview focus.** After using a toolbar button the keys no longer reached the game; the game takes the keyboard back whenever the pointer is over it.
- **Security (CodeQL):** double unescape of HTML entities in the AI web-search parser (see SECURITY.md).

### Changed
- The website no longer contains the Studio; the Studio is the app.

## [4.9.9]

### Added
- **Export tab (game editor → 📦 Export…).** One window with a tab per target: **Godot 4** (real `.tscn` scenes, project.godot, script stubs, extracted sprites/sounds/models), **Unity** (scene YAML, a `VextraObject` C# component, Assets folder layout), **Unreal Engine** (level JSON + a Python importer you run inside the editor — Unreal cannot read hand-made `.uasset` files), and **Windows / Linux / macOS** play bundles (game page + launcher that opens it as an app window). Scenes, objects, colours, text, sprites, sounds, lights and cameras carry over; **block logic is not translated** (listed as stubs; the full project is included as JSON). The desktop bundles are *not* compiled native programs, and the Unity/Unreal exports have not been opened in the real engines yet.
- **AI singer is now a block (a track) in the Music studio.** Add the *AI singer* instrument, type lyrics, choose Solo or a Choir and draw the melody. When you press Play, mix down or export, the song is *compiled*: the AI sings each part (only again when lyrics/melody/key/tempo changed) and it is mixed with the built-in instruments. A single progress bar shows the music plus each singing part. If the singer is not installed the song still renders without it and says so.
- **Block-editor demo videos (153).** The documentation clips are recorded in the real block editor: the block is searched in the palette, dropped on the canvas, its settings typed in, wires dragged, then the game is run in Play. Subtitles are burned into the video and a `.vtt` text track is included (`tools/block-demos/editor-build.js`).
- **Inspect element (developer tools).** F12 or Ctrl/Cmd+Shift+I, or the command palette. Desktop builds enable the WebView inspector; in a browser it reminds you to press F12.
- **AI can change the app, not just the game.** New `switch_tab` (Scene / Logic / Assets / Play, or a panel) and `app_settings` (read or change safe app settings; secrets, paths and tokens are off limits) actions, each under a new permission *Change app settings & switch tabs*.
- **“The AI is using your device” overlay.** While the AI edits things, a violet tint surrounds the window and a banner shows what it is doing and has a **Stop** button. It switches to the Logic / Assets / Scene tab live and steps through each change it makes before applying it.
- **AI web search (optional, off by default).** New permission *Search the web*; when allowed, the AI can search (DuckDuckGo) with only the query words sent. Results are treated as untrusted text.
- **Integrations hub for the AI.** The AI can list and call any registered integration (`list_integrations`, `integration`); plugins register theirs with `vx.integrations.register`. Permission renamed *Use design editors & integrations*.

### Changed
- **Updating the app keeps your data.** The Windows installer (NSIS and MSI) only removes user data on an uninstall where “Delete application data” is ticked; an update never removes anything, including the AI singer and Blender helpers.
- **Removed the synthetic “ah / oh” vowel choir** and its Vowel/Singers controls. Old songs with those tracks become empty AI-singer tracks (add lyrics). The *Choral* genre now uses an AI-singer choir track plus real instruments.
- Docs table cell containing `|` in a code span no longer splits the cell (`\|` is supported).

### Fixed
- **The app “not responding” while the singer generated.** Compiling now yields to the interface between parts and during note rendering, and shows progress.

## [4.9.8]

This release contains everything from **4.9.6** (the Studio and game engine) and **4.9.7** (the website) below, plus the fixes here. The Studio, the apps and the website now share one version number.

### Fixed
- **Website deploy failed with "dist-web/index.html is not the home page".** The three pages were all called `index.html` (in `site/`, `site/explore/`, `site/account/`); copying or unzipping the project over an existing one can flatten those names, so the Explore page replaced the home page (this is also why the live site showed Explore at the main address and 404s for `site.js` / `site.css`). The sources are now `site/pages/home.html`, `explore.html` and `account.html`, and the build writes them to `index.html`, `explore/index.html` and `account/index.html`. Old `site/index.html`, `site/explore/` and `site/account/` leftovers are ignored. **After updating, delete `site/index.html`, `site/explore/` and `site/account/` from your copy.**
- Website footer shows the website version (`WEBSITE_VERSION`, copied into `site-config.json`).

### Changed
- Version numbers: app and website are both 4.9.8.

## [4.9.7] — website only

The website (`site/`: home, Explore, Account) has its own version number, shown in its footer and in `site-config.json`. The Studio app and the desktop / mobile apps are not changed by this entry and stay at 4.9.6.

### Fixed
- **Website links from the account page** (`/account/` → Studio / Explore) pointed at `/account/studio/` and gave a 404. They now go to the real `/studio/` and `/explore/` pages.

### CI
- The website deploy now stops with a clear message if `site/index.html`, `site/explore/index.html` or `site/account/index.html` are not the right versions (wrong page in the wrong place, or a page that loads `site.js` / `site.css` from the wrong folder). A mix-up like that showed as 404s for `site.js`, `site.css` and `icon.png` and "VXWeb is not defined". Matching selftests added.

### Security
- CodeQL alerts #27 and #28 (`site/site.js`): the "Open Studio" / "Explore" links on the account page are filled in with `setAttribute` instead of being written into HTML text.

### Added
- The footer shows the website version (`WEBSITE_VERSION` file at the top of the project; the build copies it into `site-config.json`).

## [4.9.6]

### Fixed
- **Alert, store and menu buttons on phones.** The game's touch handler cancelled every tap, so the phone never turned a tap on an alert's OK button into a click. Taps on buttons, links and text boxes are now left alone.
- **Store editor:** typing in a field no longer drops the cursor after one letter, and the Monthly / Yearly pill in the preview switches both ways.
- **Payment layout:** the store window now adapts to its own width (cards, list, phone), buttons sit at the bottom of each card and never run off the edge, the badge ("Popular") is no longer clipped, and prices wrap neatly.
- **Glow shader** now glows in the colour of the object itself (a red brick glows red, a cyan paddle cyan; grey / white objects glow white) with three soft layers instead of one hard halo. A colour set on purpose still wins. 3D gets a matching `glow` shader.
- New projects, and installs that never picked a mode, start in **Simple mode** (which shows the welcome tour once).

### Security
- CodeQL alerts #26, #29, #30, #31: the store editor's icon preview and picker and the SVG cleaner no longer build HTML from text. Icons are built node by node (`VXPay.iconNode`), and the SVG cleaner skips a leading `<?xml>` / comment by position and refuses any other `<!` or `<?`.

### Added
- **The AI can ask you a question**: a popup with one button per choice plus a box for your own answer (`ask_user`; choices can be single or multiple, and you can skip).
- **Store icons:** a picker with built-in line icons and emoji, or your own SVG (paste it or load a file). SVGs are cleaned: scripts, event handlers, external images and links are removed.

- **iOS builds without certificates:** when the Apple secrets are missing, the release workflow now still produces `Vextra-Studio-<tag>-ios-unsigned.ipa` (built with code signing switched off) instead of skipping iOS. It has to be signed by you (AltStore, Sideloadly, Xcode…) before an iPhone will run it. (Tauri needs *a* team id to create the Xcode project, so the unsigned build passes a placeholder that is never used for signing.)

### Changed
- **Smoother, more realistic graphics:** denser 3D shapes (spheres, cylinders, cones, rings, capsules), softer and sharper shadows (4096 px on desktop), a finer and gentler surface detail map, sharper textures at an angle and a higher render resolution; 2D blur is a true Gaussian blur where the browser supports it, and the 2D shadow has a soft far shadow plus a tight contact shadow.

### Not tested
- Real phones (the tap fix was checked with touch emulation), real GPUs for the shadow quality, and CI. The unsigned iOS build needs a macOS runner and could not be run here; if the archive step differs on your Xcode version, the job log will say where it stopped.

## [4.9.5]

### Fixed
- **Starter game templates now play correctly.** The Expression block treated its `a` input as empty unless a wire was connected to port `a`, so templates using `clamp(a, …)` (Neon Breakout's paddle jumped to the left edge on every mouse move) got the wrong number. `a` now defaults to the incoming signal. This fixes the cursor/paddle position in Neon Breakout and any other template that used it.
- **Overlapping and clipped text in games.** On-screen labels now wrap, scale down with the screen and stay inside it; HUD labels move out from under the on-screen menu button on phones.
- **"Unfair/unusual activity" on phones as soon as a game loaded.** The anti-cheat caller check only understood Chrome-style stack traces, so Safari/iPhone and Firefox games could flag themselves. It now reads both formats, gives games a 6-second load grace, counts only real key/tap presses for the input-rate check, and skips the dev-tools check on touch devices.
- **Duplicate accounts.** Usernames and display names are compared in a canonical form (case, spaces, `_ - .`, look-alikes such as `1`/`l`/`i` and `0`/`o`, Unicode forms), so `Alice`, `al-ice` and `a1ice` can't be registered next to `alice`. The sign-up and login forms ignore a second click while a request is running. Existing duplicate accounts are never deleted; the server prints a note at start-up listing them.
- **Website URLs without file extensions.** Pages are now `/explore/` and `/account/`; generated sites link to `/login`, `/pricing` and so on, and the built-in site server redirects `*.html` to the clean address. Exported `.htaccess` and `nginx.conf` files include the same rules.

### Security
- Website header: the "Log in / Account" link is now built with DOM calls instead of an HTML string (CodeQL "DOM text reinterpreted as HTML", alerts #24 and #25), and the script folder is only trusted when it is an http(s) address.
- Updated the Rust `cookie` crate to 0.18.3 (advisory: private cookie nonces could repeat in processes that fork).
- Updated the `@tauri-apps/cli` build tool to 2.13.0 (now pinned to `^2.13.0` instead of `latest`), which is what Dependabot PR #6 proposed.

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- Selftests for duplicate-account rules, simultaneous sign-ups and the anti-cheat stack check (525 checks, all passing). New server setting `REGISTER_PER_HOUR` (default 8).

### Not tested
- Real iPhone/Safari play, the exported nginx/Apache rules, and CI builds were not run here.

## [4.9.4]

### Fixed
- **Accounts no longer disappear when you update.** `npm run server` used to keep its accounts in a `data` folder next to the program, so unzipping a new version somewhere else started with an empty server and everybody was signed out. The server now keeps its data in your user folder (the same one the desktop app uses: `%APPDATA%\studio.vextra.app\server-data` on Windows, `~/Library/Application Support/studio.vextra.app/server-data` on macOS, `~/.local/share/studio.vextra.app/server-data` on Linux), so the app and `npm run server` share one set of accounts and every new version finds them. Data left in an old `server/data` folder is copied there the first time (the old copy stays). `DATA_DIR` and `--data` still override it, and hosted setups (Docker, systemd) are unchanged.
- If the server no longer knows your sign-in, the Studio now tells you instead of silently showing the sign-in box.
- **“Cannot reach the Vextra server” with a localhost address.** When the locked server address is on this computer (for example `http://localhost:8787`), the Studio treated it as a remote server and offered nothing. It now treats it as local: the desktop app starts its bundled server by itself (or with the Start button), and in a browser the panel tells you to run `npm run server` and press Retry.

### Notes
- If your accounts are already gone because you started the server from a new folder, copy `data` from the old folder into the folder above (or start the server with `--data <old folder>\data`).
- The app and `npm run server` now use the same data folder, so do not run both at the same time on different ports.

## [4.9.3]

### Fixed (localhost)
- `VEXTRA_SERVER_URL` = `http://localhost:8787` is kept again (4.9.2 ignored it, which showed “Accounts are not connected”). The website and the Studio then use the Vextra server running on the same computer (`npm run server`). Other `http` addresses are still ignored in public builds. The server now answers browsers' “local network” check (`Access-Control-Allow-Private-Network`).

### Fixed (icons)
- One icon everywhere: the phone apps had no icons of their own (they would have shown the default Tauri icon). Android and iOS icons are now made from the Vextra icon, with a proper Android adaptive icon (dark background, mark inside the safe area). The website header shows the real Vextra icon instead of a different drawn logo. The installable web app has 192, 512 and maskable icons.

### Fixed (mobile build)
- The phone build has no “unused code” warnings: the desktop-only updater and data-snapshot code is compiled only for desktop.

### Notes
- Not yet run on a real phone, real GitHub or Apple. The desktop build and the self-tests pass.

## [4.9.2]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Phone and tablet apps.** A new workflow, `release-mobile`, builds the Android app (`.apk`, plus an `.aab` when a signing key is set) and the iOS app (`.ipa`) and attaches them to the release, next to the desktop installers. Android works without any secrets (debug-signed APK). iOS needs an Apple Developer account and four secrets; without them the iOS job says so and skips. Phones get no bundled server, PHP, AI singer or Blender (they are desktop programs), and update through the store or by installing the new file.
- **Unpublish deletes from GitHub.** Unpublishing a game that is kept on your GitHub now deletes its `games/<name>/` folder from your repository (one commit; GitHub then rebuilds the site) as well as removing it from Explore. If GitHub cannot be reached you can still remove it from Explore only.
- **Both kinds of GitHub token.** Classic tokens (`ghp_…`) and fine-grained tokens (`github_pat_…`) both work. When a fine-grained token lacks a permission the message names it (Contents, Pages, Workflows, Administration).
- **Explore finds GitHub games without a server.** Repositories made by *Publish to GitHub* carry the topic `vextra-games`; Explore reads their `games.json` straight from GitHub Pages.

### Fixed
- **Release build no longer fails when `VEXTRA_SERVER_URL` is set to something that is not a public https address** (for example `http://localhost:8787`). It is ignored with a warning, and the website build does the same. A real https address still locks the server.
- **Explore never shows “could not fetch server”.** If the server is slow, asleep or unreachable (or the page is https and the server is plain http), Explore shows the last list it loaded, plus games found on GitHub, with a Refresh button. Only when nothing can be loaded at all does it say so, in plain words, with Try again.

### Fixed (mobile build)
- The Android job no longer uses `android-actions/setup-android` (it failed with “Failed to find package 'tools'” on the GitHub runner); it uses the SDK already on the runner.
- The app now compiles for Android: the desktop menu bar and the “open a folder” picker (neither exists on phones) are desktop-only; on a phone “open folder” says so instead of failing.

### Notes
- The mobile workflow and the GitHub unpublish/token changes have not been run against real GitHub, Android or Apple. The desktop build and the self-tests pass.

## [4.9.1]

### Fixed
- Rust warning "function `path_of` is never used" on Windows: the helper is now compiled only on Linux, where it is used.
- CodeQL alert "Client-side URL redirect": generated sites now redirect only to fixed targets, or to a fixed prefix plus a path segment checked with a strict pattern.

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Explore shows people.** New tabs: *My creations* (yours, marked "You"), *People* (every creator with their creation count) and the usual Games / Websites filters. `/api/explore` now returns creators and, for a signed-in visitor, which items are theirs.
- **Publish to your own GitHub.** The Studio can create a public repository (default `vextra-games`) in your GitHub account, upload your exported game to `games/<name>/`, add a GitHub Actions workflow that validates and packages every game and deploys them with GitHub Pages, and register the Pages link in Explore. Games are played at `https://<you>.github.io/<repo>/<name>/`.
- **New home page** with a "try it" block stack, a live "Made here" feed, steps, an account band and FAQ; redesigned Explore and Account pages, light and dark, phone friendly.
- Website and Studio share one sign-in (same server, same stored token), so signing in on either keeps you signed in on both.

### Notes
- The workflow checks and packages the game that the Studio already exported; the game is built inside the Studio, not on GitHub.
- The GitHub flow needs a classic token with `public_repo` and `workflow`. It has not been run against the real GitHub API yet.

## [4.9.0]

### Changed – the Paywall now works through stores and payment providers (no license keys)
- **Vextra Studio makes no keys and handles no money.** The signing keys, license keys, batch keys and encrypted-page access codes added in 4.8.0 are **removed**; purchases are made and checked by the store or provider you choose, with your own account.
- **Plans:** one time, monthly or yearly, each with its own product id (games) or checkout link (sites).
- **Games – sold in the app stores** (*More ▸ 💰 Paywall*): Google Play, App Store, Steam, Microsoft Store and others through the packaged app's `window.VXStore` bridge (`purchase`, `owned`, `restore`, optional `products`), or through **RevenueCat** (Capacitor plugin, public SDK keys). The game asks the store who owns it (subscriptions count while active), supports *Restore purchase*, honours a recent confirmation for up to 7 days offline, and keeps the Paywall block and the `licensed` variable.
- **Websites – your own Stripe or Lemon Squeezy account:** pages set to *Paying members only* are enforced by the exported server. Members without a purchase see your plans; the buy button opens your checkout with the member's id; the provider's **signed webhook** (`/api/pay/stripe`, `/api/pay/lemonsqueezy`; secrets in `STRIPE_WEBHOOK_SECRET` / `LEMONSQUEEZY_WEBHOOK_SECRET`) unlocks that member for a one-time purchase or while a monthly / yearly subscription runs. HOSTING.md explains the setup with your provider filled in.

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Integrations are organised by category** (AI & audio, 3D & art, Payments for websites, Stores & subscriptions for games) with filter chips.
- **Five new integrations:** **Stripe**, **Lemon Squeezy**, **App stores** (Google Play / App Store / Microsoft Store product-id prefix), **Steam** (App ID and item ids) and **RevenueCat**. They keep only public identifiers on your computer (secret-looking values are refused) and fill the game Paywall and the site Paywall plans for you.

### Added – store & payments, PayPal, form results, main website (still 4.9.0)
- **One payments catalogue** (`rt-pay.js`, `VXPay`) for games and sites: one-time unlocks, packs (*5 gold → $12.00*), subscription tiers with monthly and **automatically converted yearly prices**, and **discounts** (percent / amount, label, end date, code). Monthly / Yearly is a switch in the store window.
- **Games:** category **Payment** with the blocks **Store**, **Buy Item**, **Owns Item / Tier** (the Paywall block moved here). *More ▸ 🛒 Store & payments* edits items and the store's look (layout, colours, texts, highlight, terms) with a live preview; packs add to a game variable, tiers set `tier`.
- **Websites:** a **Payments** tab, new **Payment** block group (Store, Pricing from my products, Buy button, Pricing plans), per-product and per-tier page access, **PayPal** (server-created orders and subscriptions, confirmed with PayPal) next to Stripe and Lemon Squeezy. Old single-plan paywalls convert automatically.
- **Form results** tab: open `data/db.json` to read, search and download each form as CSV.
- **Integrations simplified:** each card has a short *Set up* window (steps + only the values the app uses; per-plan link fields are gone). New: **PayPal**, **Patreon**, **Ko-fi**, **itch.io**, **Discord**, **GitHub Pages** (categories *Publish & share*, *Support from fans*); *Add my links* puts them on a site page.
- **Open links in…** (Settings): Chrome, Edge, Brave, Firefox, Opera, Vivaldi, Safari or the default browser.
- **Phones:** the site builder has an Add / Page / Edit switch; tabs scroll; touch-sized buttons.
- **Main website:** the live site's root is now a website (home, explore, accounts); the Studio moved to `/studio/`. Accounts and sharing use a Vextra server (`VEXTRA_SERVER_URL`); `Dockerfile` and `render.yaml` included. Signing in on the website signs you in to the Studio.

- **One managed server for web and desktop:** when the build sets `VEXTRA_SERVER_URL` (website build via the *Pages* workflow, desktop build via the *release-build* workflow), every copy uses that server, so one account works on the website and in the desktop app. The *Start server / npm run server* messages and the server address are no longer shown; only a user listed in the server's `ADMIN_USERS` can point a copy at another server (Settings ▸ Server address (admin)).

- **Self-hosting kit** (`deploy/`): Docker Compose with automatic HTTPS (Caddy) and a systemd unit, as an independent alternative to Render.

### Fixed
- **Links did nothing in the browser / "blocked" error:** the opener only allowed one address; any http(s) link now opens.
- **The desktop build failed on every platform** (Windows, macOS, Linux) because of a Rust compile error in the 4.8.0 integration code (a progress callback changed a variable it was only allowed to read). The app now compiles cleanly and its tests pass.

## [4.8.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Paywall for games** (*More ▸ 💰 Paywall*): sell your game. Lock the whole game, give a free preview, or lock only parts with the new **Paywall block**. Players pay through your own link (Stripe, PayPal, Gumroad, Lemon Squeezy, itch.io …) or a store in-app purchase and unlock with a **signed license key** (ECDSA P-256, checked in the game; the private key never leaves your computer). Make single keys (with optional expiry) or batches of up to 1000 as a .txt. It is part of every export, including the store packages. The variable `licensed` is 1 once unlocked.
- **Paywall for websites** (*Site ▸ Paywall*, page setting *Paid*): paid pages are **really encrypted** in the export (AES-GCM, one PBKDF2-protected key slot per access code) and open with a code; includes a random-code button and a validation warning.
- **Integrations is now a tab** with a grid of cards: brand icon and name, status chip, size, **Show log** (live install / update / uninstall log), **Check for updates → Update**, **Uninstall** with a progress bar. Opening it from the sidebar or from *AI singer ▸ Manage* opens the tab.
- **Integration updates:** the AI singer compares its SoulX-Singer code with the newest upstream version and can update it in place (models and voices are kept); the downloaded Blender checks for the newest release of the LTS series and can update itself. A system-installed Blender is never changed.
- **Side code view is editable:** the VXScript text next to the blocks can be typed into – the blocks update as you type (errors name the line and the blocks keep their last good state), and block edits rewrite the text.

### Changed
- **Blender 5.2 LTS** is downloaded instead of 4.2 LTS (4.2 has reached end of life). The newest 5.2.x is looked up on download.blender.org when you install or update, so security fixes keep arriving until July 2028; 5.2.0 is the fallback.
- **Expression block:** the calculating input is now **eval** (was *in*). **a – f only set variables** and never calculate; the "Calculate when" option is gone. Old projects keep working (wires to *in* go to *eval*).
- Sizes in install messages are shown in **GB** from 1 GB up (for example *15.5 GB*), MB below.
- The live view on blocks now says *sent N×* (how often the block fired) so it is not mistaken for the value; the value is shown next to each port.
- *Repair* on the AI singer no longer deletes anything first; updating is its own button.

### Removed
- The **📜 import button** on the behaviours list, the **Edit as VXScript** popup (and its right-click entry) and the read-only code view: VXScript is the only text language and lives in the side code view.

### Fixed
- **AI singer:** *'Namespace' object has no attribute 'prompt_wav'* when making a vocal (a stale call in the singing bridge).
- **Uninstalling an integration failed with "access denied"** on Windows: the app now stops programs that still use the files, clears read-only flags, retries, handles very long paths, and – if something is still locked – moves the folder aside and deletes it at the next start.
- Long folder paths in the Integrations cards were cut off; they now wrap.

## [4.7.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Shortcut Keyboard add-on** (plugin 1.1.0, on by default on touch devices): a floating, draggable **on-screen keyboard that works like a real one** – full QWERTY layout with number row, Tab, **Caps**, **Shift** (letters and symbols on the keys change), Ctrl, Alt, Space, Enter, ⌫, Del, arrows, optional F-keys, plus compact *Shortcuts* layouts (Ctrl+Z / Ctrl+S / Ctrl+C / Ctrl+V …). Ctrl, Shift and Alt are sticky (tap once for the next key, twice to hold). Customizable: add your own buttons (any key + modifiers), new rows, reorder/remove keys, presets, key size, transparency, when to show it. It keeps the text focus, sends real key events (so the code editor's own shortcuts work) and falls back to the browser's editing actions for plain text boxes. **Dialogs move clear of it** instead of being covered.
- **Mobile friendly (iOS, iPadOS, Android):** on phones the activity bar becomes a bottom navigation bar, panels open full screen, toolbars and tabs scroll sideways, dialogs fill the screen, inputs use 16 px text (no iOS zoom) and everything respects notches / safe areas. New `touch.js` makes the node graph and the 2D scene view work with fingers: drag blocks, drag the background to pan, pinch to zoom, double-tap to open, press-and-hold for the right-click menu. Ports have larger touch areas. The web version is now an installable app (manifest, icons, offline service worker) – *Add to Home Screen*.
- **Block ports:** every block that sends an *object* now has one output per key – **Calendar** (year, month, day, weekday, hour, minute, second, timestamp, dayName, monthName, date, time, isWeekend, isDaytime), **Clock** (hours, minutes, seconds, total), Joystick, Touch look, Accelerometer, Microphone, Hearing, Colour/Face tracker, VR head/controller and AR place. **Optional ports** (e.g. Expression's *c–f* and *error*, Global/Object variable *get / reset / changed*, Filter *reset*, Ease *stop / reverse*, Repeater *stop*, Timer *stop / reset*, Clock *reset / toggle*) are hidden until wired; tick them under **Ports** in the block's settings.
- **28 new instruments:** Violin, Viola, Cello, Double bass, Oboe, Bassoon, Piccolo, Pan flute, Recorder, Trumpet, Trombone, French horn, Tuba, Xylophone, Marimba, Glockenspiel, Celesta, Music box, Tubular bells, Kalimba, Steel drum, Ukulele, Mandolin, Banjo, Sitar, Church organ, Accordion and Harmonica – plus six **World percussion** kits: Bongos, Congas, Djembe, Latin percussion (claves, cowbell, agogo, maracas, timbales, guiro), Tabla and Cajón. Percussion kits answer to the normal drum notes and show their own row names.
- **AI singer (Music studio → 🎤 AI singer…):** sung vocals – **solo or choir** (duet, trio, full soprano–alto–tenor–bass, each part a scale-snapped harmony of your melody) – instead of text-to-speech. Type lyrics, pick the track whose melody is sung, and the result is added as audio clips. It uses the open-source **SoulX-Singer** model (Apache-2.0), which needs Python and usually a graphics card, so the desktop app can set it up for you from the new **Integrations** tab (see below). In the browser version, or with your own setup, the studio talks to a small bridge you start yourself (`tools/singing-bridge/bridge.py`, with a `--demo` mode that needs no AI). English lyrics for now.
- **Integrations tab** (activity bar, plug icon): optional helpers are installed, configured and removed **on request, never with the application**. **AI singer:** *Install* (confirmed, about 8 GB once: Python 3.10, PyTorch, SoulX-Singer and its models into the app's own data folder; resumable; progress window with Cancel), *Uninstall*, *Test it*, *Voices folder*, and configuration (run on graphics card / processor / automatic, port, bridge address). **Blender:** finds installed Blenders, *Install add-on* / *Remove add-on* in the right Blender folder, *Open Blender* (installs the add-on if needed, starts Blender with it switched on), optional *Download a portable Blender* (4.2 LTS, about 350 MB, removable) and the link settings (port, pairing key, auto-update, *Test connection*). Uninstalling the app also deletes anything these two installed.
- **17 new VXSite blocks (47 in total):** Call to action banner, Logo / partner row, Team members, Timeline, Numbered steps, Big quote, Progress bars / skills, Social links, Contact details, Image + text, Tags / badges, Scrolling announcement, Pros and cons, Opening hours, Embed a web page (https only, sandboxed), Audio player and Download card.
- **Saving shows where it went:** exporting a WAV tells you the folder (desktop: the full path from the Save dialog; browser: the save picker's folder or the browser's Downloads folder). Adding a track to the project says it is stored in Assets → Sounds.
- Sound-effect cards in **Defaults** have a **▶ Preview** button.

### Removed
- **Vocals from text** (lyrics typed into a choir track, *Sing the lyrics*, syllable splitting): replaced by the AI singer. The Choir instruments (soprano … bass) stay as hummed/held-vowel instruments, with the vowel and *Singers* choices.
- **The Helpdesk** (the Cloud panel's Helpdesk button, its tickets, vault, SSH/SCP and file-deployment features, the `/api/helpdesk` server routes and `helpdesk.js`). Old `helpdesk/` data folders on a server are no longer read and can be deleted.

### Changed
- **Triggers no longer always send 1:** *Once* sends the game time it fired at; *Controller* sends how hard the button was pressed (analog triggers included) or, on release, how long it was held, can listen to *any* button (index −1) and has a *button* output.
- **Calendar** sends everything as one object (and each key separately); the old "field" choice stays for existing projects and decides what *out* carries.
- **Block Extras plugin 1.2.0** no longer copies blocks that already exist: Coin Flip, Alternate, Sequencer, In Range and Random Pick were removed (use Random, Toggle Switch, Router, Filter and List Order).
- The Defaults dialog hides the tag filter ("All" / "sfx") when there is only one category.

### Fixed
- **Phones:** a full-screen side panel (Explorer, Integrations …) had no visible way back. Every panel now has a **✕** button, the bottom bar starts with a **🎮 Editor** button (returns to your tabs, or opens the Welcome page when none are open), and opening a file or page closes the panel by itself.
- Buttons in side panels (for example *Download portable Blender…*) no longer run off the edge; they wrap.
- The on-screen keyboard no longer covers the phone's bottom bar, and is fully opaque by default.
- On-screen keyboard: it covered the *Customize* dialog and other dialogs; taps on its buttons did not register on real touch screens.
- Security (CodeQL *HTTP response splitting*, `bridge.py`): the CORS header is now taken from the allow-list, never copied from the request.
- Music studio: the **play-head bar disappeared** after un-ticking *Loop* during playback (the position kept counting past the end).
- The site **preview** showed two *Log in* links when a login page was in the menu.

## [4.6.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Choir and human voices** (Music studio → Choir): Soprano, Mezzo-soprano, Contralto (Alto), Countertenor, Tenor, Baritone and Bass. Each voice is formant-synthesised from real vowel measurements, with vibrato that fades in, slow pitch drift, a small scoop into each note, breath noise and a choice of solo, small or large choir. A new **Choral** genre writes a part for every voice.
- **Vocals from text:** type lyrics on any voice track (or use *Vocals from text…*) and each syllable is sung on its own note; *Sing the lyrics* writes a singable melody in the song's key and range. Vowels glide, consonants add bursts or hums. It is singing, not a speech engine.
- **Music studio rebuilt as a workspace:** transport with play/stop, loop, live time and level meter; track strips with mute, solo, volume, pan, duplicate and instrument pick; zoomable piano roll with ruler, piano keys you can click to hear, drag to move, drag the edge to resize, Ctrl-drag to select, right-click to delete and a velocity lane; undo/redo, quantize, transpose, humanize, select all, duplicate; audio-clip timeline with waveforms, trim, split at the play position, fades, volume; record from the microphone or import files; export a `.wav`.
- **Helpdesk file deployment:** upload files to the server (chunked, SHA-256 recorded) and create an *Upload a file* package that copies the file to devices over scp, verifies the checksum, and can then run it according to its type (.sh .py .ps1 .exe .msi .pkg .deb .rpm .bat .zip …), with arguments and optional sudo, then optionally delete the copy.
- **Helpdesk** has its own icon in the left activity bar and is reachable from the Cloud panel before you sign in.
- **Play loading bar:** a progress bar while the game starts; Play and Restart are locked until it is ready, so a double click cannot start it twice.
- **Tilt preview:** the device preview tilts with the sliders and shows the readings the game receives (m/s² and degrees); *Level* resets it.

### Changed
- **Cleaner editor bar:** the view tools are grouped (Snap / Grid / Colliders / Camera, Fit / Focus), the layers and *Edit UI layout* live in one **Layers** menu, and the toolbar's rare actions (Anti-cheat, Loading page, Blocks docs, Store export) are in a **More** menu. Tabs never hide behind the tools; they wrap instead.
- **Music library** moved to Assets → Sounds → **✨ Defaults… → Music library**, next to Sound effects.
- Library songs open in the new studio with **Edit**.

### Fixed
- The big blue block over the piano roll while a song played (the play-position line was sized to the whole roll).
- **Shake went off centre:** the editor's shake animation replaced the preview's centring transform; it now animates only `translate` / `rotate`, so the frame is exactly centred before, during and after. The *Vibrate* block's desktop shake does the same and no longer clears the game view's transform.
- **Tilt did nothing** in the simulator (and for VR/AR head simulation on desktop); the game now also receives real `deviceorientation` / `devicemotion` events, and the tilt is shown.
- No `null`, `undefined`, `NaN` or `[object …]` text in the Scene, Logic, Assets, Play, layer menu, Defaults, Music library and Music studio views (checked in 2D and 3D projects).

## [4.5.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Helpdesk (agentless):** *Cloud → Helpdesk*. Finds computers on your private network, keeps an inventory (system, hardware, disks, addresses, software; CSV export) over SSH, deploys packages (winget, Chocolatey, MSI, apt/dnf/yum/zypper, Homebrew, pkg or custom script) with dry run and per-device results, runs quick diagnostics, and includes a ticket system with SLA times, internal notes and linked devices. The server runs on Windows, macOS and Linux.
- **Music library and studio** (Assets → Sounds): twelve genres of loopable background music, instrument kits per genre, piano roll and drum grid, audio clips from files or the microphone, and mix-down to a project sound.
- **Beginner tour** (Next / Back / Skip) shown once in Simple mode; replay with *Take the tour*.
- **VXScript bundles** are written and read with an `inside:` section, like a function; nothing inside a bundle is lost any more.

### Changed
- **Layer bar** wraps instead of overlapping the sidebar, and *Edit UI layout* is now a button on the UI layer chip.
- **Debug mode** shows the overlay while playing and the FPS is live (frames counted over half a second, with frame time and object count).
- **Tilt** has two axes with gravity split like a real accelerometer; **Shake** jolts the frame and sends strong readings before the shake event.

### Fixed
- **Anti-cheat reports blocked by the Content-Security-Policy** (`connect-src`) when the server is a local or http address; the address written into the exported game is now allowed.
- **The word "null" (and "[object …]") appearing in the interface** – `append()` is now safe for empty and list values everywhere.
- **Login/Sign-up pages:** a page you made called Login no longer adds a second "Log in" link and always shows its form.

## [4.4.2]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Site login / sign-up popup:** every page gets one shared popup (set in Site → *Login / sign-up popup*: link, on page load, or off), plus automatic Login and Sign-up pages that use the same form – nothing to clone twice. The password placeholder shows the minimum ("At least 10 characters").
- **Vextra Cloud sign-in is a popup** (not a sidebar form); the password placeholder shows the server's `MIN_PASSWORD`, which `/api/health` now reports.
- **Custom validation** in built sites instead of browser bubbles (inline messages, `aria-invalid`, `role="alert"`); the server still checks everything.
- **Regular expressions for form fields** with presets (email, phone, US phone, ZIP, UK postcode, URL, username, letters, digits, letters+digits, strong password, hex colour, time, IPv4, slug), your own pattern and message, and a live tester. Enforced on the server with a ReDoS guard (nested repeats rejected, 50 ms limit).
- **Syntax highlighting** for code blocks and Markdown fences in the website builder.
- **Map address search:** type an address (with suggestions, OpenStreetMap Nominatim) to place the map.
- **Automatic identifiers:** page addresses, collection names, field keys and link names are derived from the title and cannot be edited by hand.

### Changed
- **Game Code view shows VXScript only** (no JavaScript API script). *Edit as VXScript* replaces *Convert to code*; older script-mode behaviours still load and are marked *legacy script*.

### Fixed
- **Vextra Cloud sign-in popup** showed "[object HTMLDivElement]" / "null" under the password box and had narrow inputs; the form now renders cleanly.
- **Games: "Maximum call stack size exceeded"** after the game had run for a while. The anti-cheat variable guard wrapped `g.vars` in a new proxy every frame; proxies are now reused and never stacked.

## [4.4.1]

### Fixed
- **Website builder preview:** clicking a page link (for example *Contact*) in the preview loaded the whole Vextra app inside the preview frame and showed "Vextra failed to start". The preview now keeps every link inside the frame, shows the linked page of your site, and ignores form submits.
- **"Vextra failed to start: Origin header is not a valid URL":** right after the window opens the webview can briefly report an opaque origin and Tauri refuses the first native call. Native calls are now retried for a few seconds on that exact error instead of stopping the start-up.

## [4.4.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Website builder (`.vxsite`):** build a website with drag-and-drop blocks – Heading, Paragraph, Button, Image, Hero, Columns (drop blocks inside), Card, Spacer, Divider, **Form**, **List from database**, **Sign-up**, **Login**, **Who is logged in**. Pages, menu, theme (colours, font, corners, width), phone / desktop view, undo / redo, keyboard moves, a *Checks* list and a preview.
- **Database without code:** design collections and fields (text, long text, email, number, choice list, tick box; required / private), connect them to forms and lists, choose who may add entries (anyone or members) and whether visitors may read them.
- **Members and security:** sign-up / login, members-only pages (enforced by the server), salted scrypt password hashes, lock-out, HttpOnly + SameSite=Strict sessions, server-side validation of every field, cross-site request protection, rate limits, a hidden spam trap, strict Content-Security-Policy and other headers, an admin area (`/admin`) with CSV download, a PBKDF2 admin password.
- **Host it later:** *Export & host* writes a folder or ZIP – pages, a dependency-free Node.js server, `config.json`, Dockerfile, start scripts and a `HOSTING.md` written for your site (Docker, VPS, HTTPS with Caddy). Images are saved as files.
- **Anti-cheat for games (🛡 in the game toolbar):** the game's admin chooses the checks (speed / time, variable limits, outside edits, automated input, dev tools, edited game file), what happens for each (record, warn, pause, undo, restart, kick, ban), strikes and escalation, and the messages players see. **Admins are never affected** – the editor's Play is exempt and an admin passphrase exempts you in the exported game. Optional reports and bans on the Vextra server (admin-only reading). Documented honestly as best-effort client-side protection.
- **Read aloud with word highlighting:** Alt+R reads the selection or page in the app and docs (voice, speed, pitch, highlight colour in Settings → Accessibility); a **Read aloud** game block, a player setting in the pause menu, and a *Listen* button in built websites.
- **Two-step sign-in QR code:** setting up an authenticator now shows a QR code to scan (the setup key stays available as text). The QR generator is built in – nothing is sent anywhere.
- **Publish & collaborate reach other people:** publishing a game or sharing a project offers to open the local server to the internet – **port forward** (UPnP) or the ghost tunnel – (or remember a choice in Settings). The published link and the game's online features use the public address, and the share dialog shows the address and server invite code for collaborators.
- **More advanced website blocks:** 16 new blocks – Section, Tabs, Accordion (both hold other blocks), Feature grid, Pricing plans, Testimonials, Image gallery with lightbox, Video (YouTube / Vimeo / file), Map (OpenStreetMap), Numbers (count-up), Countdown, Notice, Rich text (safe Markdown), Code with Copy button, Table and Button group. Existing blocks gained options (hero second button / overlay / height, column widths, image shape & link, button size / new tab, divider styles).
- **Style & behaviour for every block:** spacing, colours, border, radius, shadow, max width, hide on phones / computers, scroll animations (respecting reduced motion), link names, and show-to-members / show-to-guests.
- **Smarter forms and lists:** multi-step forms, placeholder and help text, conditional fields, new field types (pick-one, date, web address, phone, rating), redirect after sending; lists with search, sorting, paging and a plain-list layout.
- **Ready-made sections** (hero, features, pricing, testimonials, FAQ, contact, gallery, call to action), **page templates** (landing, about, pricing, contact, FAQ), dark / light / automatic colour mode, heading font, button shape, sticky menu and a social preview picture per page.
- **Docs:** a short clip for *Game settings*; new pages *Website builder*, *Anti-cheat* and *Read aloud*.

### Changed
- **UI designer (`.vxui`) removed** – the website builder replaces it. The Welcome tile, Create item, palette command, *UI design* project template, designer plugin API (`vx.designer.registerComponent('ui', …)`) and the designer docs are gone; *Designer & Game Extras* is now **Game Extras** (game objects only). Existing `.vxui` files are not deleted – they open as plain JSON text.
- **VXScript language reference** moved to the **Scripting** documentation group.
- **"Cannot reach the server … connection refused":** when the local server is not running, publishing, sharing and sign-in start the bundled server and retry by themselves (Settings → *Start the server when needed*).
- **After an update:** the app replaces a still-running older server automatically; the *Hosting & collaboration* notice shows "Updating the local server…", re-checks until the new version answers, and only asks for manual action if the old server was started by hand.
- **Hosting & collaboration:** the "server is outdated" message now refreshes itself after an update (it re-checks every few seconds, restarts the old server when allowed and shows the new version when ready); *Check now* remains.

### Security
- Website header: the "Log in / Account" link is now built with DOM calls instead of an HTML string (CodeQL "DOM text reinterpreted as HTML", alerts #24 and #25), and the script folder is only trusted when it is an http(s) address.
- The exported website server and the anti-cheat server routes are covered by the self-test (validation, cross-site requests, path traversal, members-only pages, admin login, hidden e-mail fields, new field types, conditional fields, embed allow-list). See `SECURITY.md` → v4.4.0 notes.

## [4.3.1]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Edit as VXScript:** right-click a behaviour → its blocks are written as VXScript text; Apply rebuilds them. Lossy cases (loops, merged paths, list settings) are listed first.
- **Explorer multi-select:** Ctrl/Cmd+click, Shift+click, Ctrl+A, Delete, drag several files, a menu for the selection.
- **Terminal shell picker:** default, Command Prompt, PowerShell, PowerShell 7, Bash, WSL, Zsh, Fish or a custom program with `{cmd}` arguments.

### Fixed
- **Installer / update "Error opening file for writing … vextra-server.exe":** the bundled server could stay running after the app closed or updated and lock its own file. Now the server exits by itself when the app that started it is gone, the app replaces a server left over from an older version, the updater stops it before installing, the Windows installer stops it before copying files (and before uninstalling), the Linux .deb/.rpm packages stop it before installing or removing, and on every OS the app now stops it (and PHP servers) when it quits, including Cmd+Q on macOS.
- **AI timeout:** the wait is enforced from the saved lock everywhere (New chat, chat history, Continue, commands) and re-applied when the panel redraws, so a new chat can no longer bypass it.
- **Certificate:** shows when it was created, how long it is valid and how long is left; flags an expired one; the app warns when the running server is older than the app (the cause of "Unknown hosting action").
- **Security (CodeQL, incomplete escaping):** backslashes are escaped in PHP settings values (and a value can never add a line), in database LIKE filters and in docs tables.

## [4.3.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **VXScript in the editor:** colour highlighting, auto-complete as you type (statements, triggers, keys, `block` types, settings with defaults, ports), live error markers; the 📜 window now uses the code editor.
- **Every block in VXScript:** `block TYPE name=value … [from IN] [out OUT]:` with `on PORT:` branches, and `when block TYPE …:`. Unknown types/settings/ports are reported with a suggestion. Quoted values (`text="a b"`) now work in settings.
- **VXScript language reference** (Docs): lexical rules, triggers, statements, variables, flow, blocks, settings, errors, grammar and a table of all blocks (generated from the compiler).
- **Game settings:** developer-defined player settings (sound, sensitivity, frame rate, FPS counter, fullscreen + a custom list: slider / toggle / choice), saved per game, exposed as game variables; **Game settings** logic block; VXScript `open/close/reset settings`, `set setting`, `when setting changed`.
- **Host & share:** the public address is detected automatically (or set by hand); the certificate lasts exactly as long as the share, is deleted when sharing stops, and has a **Delete certificate** button.
- **PHP:** server runs with no console window; status dot, log, Stop; the tab closes automatically when the server stops; **PHP settings** editor (`.vextra/php.ini`) with a **recommended secure setup**.
- **Databases:** MariaDB/MySQL and PostgreSQL through installed clients (SQLite stays the default); a rewritten database editor (filter, sort, search, paging, add/edit/duplicate row with in-form errors, bulk delete, structure, new table, CSV export) that **updates automatically**.
- **Terminal** bottom panel (Ctrl+\`) for npm, php, git and other commands.

### Fixed
- Add-row sometimes did nothing; the table list now refreshes when tables are created elsewhere.
- Fixed a refresh loop caused by read-only statements counting as database changes.

## [4.2.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Host & share** settings: private by default, ghost-domain tunnel, direct port forward (UPnP), self-signed certificates, invite codes, auto-stop (`server/host.js`, `/api/host/*`).
- **Project packs (`.vxpack`)**: open to unpack and build everything (code, assets, levels); file associations for `.vxpack`, `.vxgame`, `.vxs`.
- **VXScript (`.vxs`)**: a non-JavaScript language compiled to the block graph.
- **Night Shift: Tape 07**: full 3D VHS horror game made of blocks (3 levels, 4 cutscenes). Shipped as `examples/night-shift/` (`.vxgame`, `.vxpack`, web build). New **VHS Tape** shader effect.
- **Backup** plugin (save-disk icon). Plugin fs API: `readBase64`, `readDir`; `VX.ui.progress`.
- **Pause menu** in every game (Esc, or ☰ on touch screens, or when the mouse lock is released): Resume, Settings (volume, frame rate, show FPS, full screen), Restart level, Quit. Turn it off in Game settings.
- **Game settings → Frame rate** dropdown (automatic, 30–240 FPS) and **Debug mode** (shows the FPS counter while playing).
- Update safety copy of user data before every install (`update-backups/`).

### Changed
- `@forge-*` → `@vx-*` (old tags and the `forge` API alias still work); internal `Forge` → `VXHost`.
- Vextra AI: longer timeouts (never lowers a value you set), two retries instead of a lock; only the token limit locks.
- Documentation and README (comparison chart).

## [4.1.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **sql.js upgraded to 1.16.0** (built-in SQLite database tool).
- **Vextra AI 2.2 – token limit.** Live token meter; when the next request would pass the limit the AI stops at once, asks the model for a hand-over note, saves it as the checkpoint and locks for one hour, then resets. ▶ Continue resumes.
- **Colour-changing bot icon** (working / done / paused / error) via `forge.panels.setState`.
- **Empty-answer handling:** retries, optional fallback model, then a checkpoint.
- **Per-model settings:** temperature, max output and context window auto-fill for the provider/model; unsupported inputs are disabled.
- **Design editors & Blender:** the AI can open the sprite/sound/3D/material editors and use the Blender add-on; new *Design editors & Blender* permission.
- **Visible play-tests** with a Stop button; the AI knows the background / world / UI layers.
- **Markdown replies** are rendered.
- **Vextra AI 2.1 – it tests its own work.** After it changes a game the AI plays it in a hidden, sandboxed window (same sandbox as ▶ Play), presses keys, clicks, reads runtime errors, checks which objects moved and takes **screenshots** that appear in the chat (🎬) and are shown to the model. New actions `playtest`, `screenshot` and `screenshot_site` (renders a website at 390 px / 1000 px and reports script errors, broken images and sideways overflow). New permission **Play-test & take screenshots** and setting *Play-test automatically after the AI changes a game* (on by default).
- **Attach files to the AI.** 📎 button, drag & drop and paste: pictures and four frames of a video are shown to the model, text/code files are read, audio and other files are described. The AI can `save_attachment` into your folder and use files in a game (`add_image_sprite`, `add_sound_file`). Limits: 8 files per message, size caps per type. Works with Claude, OpenAI-compatible and Ollama pictures; a model that cannot see pictures is detected, told so, and the AI continues from text.
- **Plugin API:** `forge.game.playtest(steps, opts)` and `forge.game.screenshotPage(html, opts)`; new core module `renderer/js/game/editor/playtest.js` (`VX.playtest`).
- In-app docs: *It tests its own work*, *Attach files*, *It does not get stuck*.

### Fixed
- Raw action JSON (including cut-off replies) no longer shows in the chat.
- **The AI no longer loops forever without changing anything.** Repeated reads return “nothing changed”, repeated identical writes/game edits count as no progress, a repeated step (or four steps that change nothing) makes the AI change its approach, and a second occurrence stops the run with a clear note; **▶ Continue** then starts a different approach. The AI is also instructed never to repeat a result it already has and to check its work before saying “done”.

### Notes
- Version 4.0.1 (updater diagnostics in the release workflow, refreshed security policy, `Cargo.lock` `objc2-encode` restored to 4.1.0) is included.

## [4.0.1]

### Fixed
- **Release workflow “Auto-updater is off”:** the warning now says *which* part is missing (private-key secret `TAURI_SIGNING_PRIVATE_KEY` not visible to the job, or `src-tauri/updater/pubkey.txt` absent / still the `NOT-SET` placeholder in that commit). The log prints yes/no for each check and the public key length – never the secret.
- Security policy refreshed: supported-versions table and current version updated; older notes that said "no auto-updater" / "installers unsigned" now point to the signed updater and optional Windows signing.

## [4.0.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **vxui (UI designer) is responsive on every device.** Exported pages and previews scale to the screen and, on phones, reflow into one column in reading order. New canvas options *Responsive layout* (Auto / Scale / Fixed) and *Stack below*; per-item *On phones* (stack, full width, hide). Hidden layers are no longer exported.
- **Site-builder style links and pages.** Items get an *Anchor name* and a *Show on page* name; `#anchor` links scroll, `#page` links switch the visible page (one design, several pages). Navbar, Tabs and Footer accept `Label|#target`.
- **Windows code signing in the release workflow** (reduces the Microsoft SmartScreen warning): optional Azure Artifact Signing or a `.pfx` certificate through repository secrets; with no secrets the build is unsigned as before and the log says so. Installer metadata (copyright, homepage, description) and a SHA-256 timestamped signature are set. See *Windows SmartScreen* in the docs.
- **Designer & Game Extras 2.0.0** rebuilt as a professional component pack: CTA banner, Announcement bar, Feature grid, Steps, FAQ accordion, Countdown and Status chip for the designer; Star, Coin and Heart (2D, animated) and Crystal, Orb and Portal ring (3D, glow, optional light) for games. All text is escaped, and the objects work in exported games.
- Setting **Suggest while typing** (Settings → Code editor), off by default.
- **vxui works like a website builder.** *Pages* as tabs above the canvas (add, rename, delete; navbar and footer stay on every page), a **＋ Section** menu (Hero, Features, Pricing, Testimonials, Call to action, Contact, Footer), live **tablet / phone preview** of the exported page, a floating **element toolbar** (duplicate, order, this page / every page, delete), a *Site title*, and a *Show on page* picker. Exported pages open on the first page and switch pages with `#name` links.
- **Vextra AI 2.0.0.** A built-in **"How the AI works"** guide (the `?` button) with permissions, examples and what you will see; every answer starts with a **Plan** and ends with a **Done** summary; code is shown in real **code blocks** (language label, Copy). Game behaviours now attach to designated targets, **entity**, **scene** or **game**, in one step (`add_behavior` with `target`), with a warning for any behaviour attached to nothing; `game_summary` shows where each one lives.
- **The AI keeps working in the background.** A request is tied to the tab it started in (new `forge.pin()` plugin API), so switching tabs or closing the panel no longer interrupts it or edits the wrong tab. The status bar shows *AI · working…*, and a notice appears when it finishes.
- **"✨ thinking…" stays on** (with a timer) for as long as the model runs, also after the panel was closed and reopened.

### Changed
- **Code suggestions no longer pop up on their own** while you type variables, labels or text. They open with Ctrl+Space; turn on *Suggest while typing* to get the old behaviour.

### Fixed
- **Preview of `#` links no longer shows the Vextra front end.** In a preview, a link such as `href="#top"` used to load the app itself inside the preview frame; every preview now keeps `#` links on the page (and `hashchange` still fires for hash routers).
- **Syntax highlighting in the Preview tab for `.md` files** (the built-in preview rendered code blocks as plain text). Blocks with no language are detected, and the footer credit in a dark design is readable.
- **Model list now loads** as soon as you enter a Server URL, for any provider: no key needed for your own server, several list addresses are tried (`/models`, `/v1/models`, `/api/tags`), and the real reason is shown if it fails.
- **Updater "false" although the key exists.** A failed update check (no `latest.json` on the latest release, offline, bad signature) was reported as "this build has no update key". It now says what failed, and only says "no key" when the key really is missing.
- **CodeQL "improper code sanitization"** (2 alerts) in the vxui exporter and the Extras countdown: data written into the exported `<script>` is now escaped (`<`, `>`, `&`, U+2028/9).

## [3.12.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Signed automatic updates (desktop).** Settings → About now offers **Install and restart**: the app downloads the update, checks its signature against the public key built into the app, installs it and restarts. Windows installs passively; macOS uses the `.app.tar.gz`; Linux updates the AppImage (the .deb has to be reinstalled).
- `npm run updater:keygen` creates the signing key pair and prints the `gh secret set` commands; commit `src-tauri/updater/pubkey.txt`.
- The release workflow signs bundles and uploads `latest.json` when the secrets `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` exist, and verifies `latest.json` afterwards. Without them it builds exactly as before.
- Close-workspace button now has its own icon (folder with an ×) so it is no longer confused with *New file*.

### Fixed
- **Markdown Preview:** code blocks without a language, with extra info (` ```ts title="x" `), or indented are now highlighted (unlabelled blocks get a language guess); checkboxes, including nested ones, no longer show list bullets.

## [3.11.3]

### Fixed
- **Release workflow: “Signature not found for the updater JSON. Skipping upload...”** – Vextra has no auto-updater, but `tauri-action` v1 looks for updater signatures and a `latest.json` by default. The workflow now sets `uploadUpdaterJson: false` and `uploadUpdaterSignatures: false`, so the message (and the pointless step) is gone.

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **MSI uninstall with “also delete my app data”, like the .exe installer.** A new WiX fragment (`src-tauri/windows/fragments/data-removal.wxs`, wired in `tauri.conf.json`) asks *“Also delete Vextra Studio's settings, plugins, themes and local data?”* when the .msi is uninstalled with a user interface. Silent uninstalls keep the data unless you pass `REMOVEUSERDATA=1`; upgrades never ask and never delete; if anything fails nothing is deleted. It removes `%APPDATA%` and `%LOCALAPPDATA%` `studio.vextra.app` only – never your project folders. The .exe (NSIS) uninstaller already has its “Delete the application data” box.
- **Safety net in the release workflow:** if the MSI fragment ever breaks the Windows build, the job builds Windows again without it (`src-tauri/windows/no-wix-fragment.conf.json`) and shows a warning, so a release is never blocked.
- **Settings → Uninstall Vextra → “Delete everything & prepare to uninstall”** for every system (macOS and Linux have no uninstaller of their own): stops the local server and deletes settings, sign-in data, plugins, themes, local server data and the app's browser storage, then tells you to uninstall. Project folders are never touched.
- Docs: new “Uninstalling Vextra Studio” page (per-installer steps, `REMOVEUSERDATA=1`, leftover folders per OS).

## [3.11.2]

### Changed
- **GitHub Actions now use the newest of everything** (checked against the official release pages): `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`, `tauri-apps/tauri-action@v1` (v1 renamed some options; the two Vextra uses – `releaseId` and `args` – are unchanged) and `swatinem/rust-cache@v2` (the v2 tag follows its newest release).
- **Runners:** `ubuntu-latest` (GitHub is moving it to Ubuntu 26.04 during Oct 19 – Nov 19, 2026), `windows-latest`, `macos-latest` (Apple silicon) and `macos-26-intel` for Intel Macs.
- **Node.js:** `node-version: lts/*`, so the builds always use the current LTS (Node 26 today). Verified with Node 26.13: selftest 237 passed, the server compiles into a working single executable (`/api/health` answers) and `npm run build:web` builds the demo.
- The Linux job no longer pins Ubuntu 22.04. An AppImage built on a newer Ubuntu needs a newer glibc on the player's computer; the workflow comment says how to pin an older image if that matters.

## [3.11.1]

### Fixed
- **GitHub Pages demo failed to deploy:** the `demo-site` workflow also ran when a release was published, but GitHub's `github-pages` environment only accepts deployments from the default branch, so every release run was rejected. It now runs on pushes to `main` / `master` and by hand only. The unnecessary `configure-pages` step (another way to fail when Pages was not yet enabled) is gone, and a short check makes sure the site contains the app, the built-in plugin list and the 3D engine before it is uploaded. The setup requirements (Settings → Pages → Source: GitHub Actions; public repository or a paid plan) are written at the top of the workflow.
- Verified from a clean checkout: `npm ci` → `postinstall` (vendor build) → `npm run build:web` produces a complete site.

## [3.11.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **VR / AR games in Store Export (plugin 2.5.0):** the plugin detects VR and AR blocks (or you choose *VR / AR* yourself) and packages the game accordingly. New **Meta Quest – Meta Horizon Store** target (`meta/`): the game as an installable web app (manifest, offline cache, icons, `assetlinks.json` template), a **Bubblewrap** Quest project (`isMetaQuest`), placeholder store artwork (square, landscape, portrait, icon) and `README-META.md` covering headset testing and the Horizon Developer Dashboard submission; plus an **Android VR / AR (WebXR)** target (`xr/`) for ARCore phones – real WebXR needs a web engine, so these are the routes to real headset VR and ARCore AR. **Google Play / App Store (Capacitor)** projects now get the gyroscope / camera / ARCore entries (Android) and camera / motion usage texts (iOS) that phone VR and camera AR need (idempotent patch script). **Steam**: Electron has no WebXR, so VR / AR games start in the player's Edge / Chrome (full-screen app window, local 127.0.0.1 server, SteamVR / OpenXR), falling back to a normal window with a clear message. Checklists gained Meta Horizon, Google Play AR and Steam VR items. Store Export plugin is now 2.5.0. Exporting a VR / AR game as plain HTML now reminds you that WebXR needs https.
- **Live Blender link:** the Blender add-on (now v1.1) runs a small local server (127.0.0.1 only, pairing key required) and Vextra's *Assets → 3D Models → 🟠 Blender* window uses it to **pull** the selection, a collection or the whole scene from Blender, **send** models to Blender (voxel / group / OBJ / glb / gltf, into a *Vextra: name* collection) and **auto-sync** linked models when they change in Blender (waits for Edit Mode and animation playback to finish, skips identical results, no echo loop). Right-click menu: *Send to Blender*, *Update from Blender*, *Unlink*. Tested against a real Blender 5.0.
- **Release workflow (`.github/workflows/release-build.yml`):** publishing a GitHub Release builds the desktop installers on GitHub's own machines – Linux (`.deb`, `.AppImage`), macOS for Apple silicon and Intel (`.app`, `.dmg`) and Windows (`.msi`, `.exe`) – and attaches them to that release, plus a `SHA256SUMS.txt`. It can also be started by hand with a Release ID; it then builds the code at that release's tag. Needs no secrets.
- **Live demo on GitHub Pages (`.github/workflows/pages.yml`, `npm run build:web`):** a static build of the browser version so people can look around without installing anything. It shows a small “Live demo” bar, includes the built-in plugins and themes, and works under a repository sub-path.

### Changed
- The browser build reads the built-in plugin / theme list from a relative `__ext/` address (needed for sub-path hosting); the dev server is unchanged.
- In the live demo the app no longer probes for a server that cannot exist (no console error).

### Fixed
- `SECURITY.md`: the supported-versions table listed 3.9.x twice; it now lists 3.11.x / 3.10.x as supported.

## [3.10.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Skeletons and animations in 3D models:** `.glb` / `.gltf` now keep their skins, bones, animation clips and morph targets (powered by three.js' own glTF loader, bundled with Vextra). The Assets preview plays the first clip.
- **Draco and Meshopt compression:** compressed `.glb` files load in the editor, the Play tab and exported games. The Draco decoder is embedded in an export only if a model uses Draco; the loader toolkit only if the game has models.
- **Model Animation block (Properties):** play / stop / pause / resume a model's clips by name or number, with loop, speed and blend time; outputs `started`, `finished`, `clips` (the list of clips in the file) and `error`. Has a demo clip.
- **Import FBX, Collada (.dae), STL, PLY and 3MF:** converted to a game-ready `.glb` on import, keeping skeletons and animations (Mixamo, Maya, 3ds Max, Cinema 4D, CAD tools…). The converters load only when you import such a file and never ship in a game.
- **Blender add-on** (`tools/blender-addon/vextra_tools.py`): *File → Export → Vextra game model* and a *Vextra* sidebar tab with one-click export to your project folder, Draco on by default, animations, and a *Check game budget* report (triangles, bones, textures).
- **Model optimizer** (`tools/model-optimize/optimize.js`): dedupe, Draco / Meshopt compression and texture shrinking (optionally WebP) using the open-source glTF-Transform CLI.
- **Example game *Animated Model (skeleton + Draco)*** and a docs section *3D models from other tools* (Blender, Maya, 3ds Max, Cinema 4D, Mixamo, Sketchfab, CAD…).
- Sample-model generator `tools/model-samples/make-samples.js`.

### Changed
- **Once and Always are plain start-of-game blocks with no inputs** – there was nothing useful to connect. *Once* sends `1` from its output (shown in the demo clip and in the Logic tab's ▶ Live view). Existing projects are converted automatically: a signal-gated Once becomes a **Filter set to "once"**, a switchable Always becomes a fast **Timer** (enable → start, disable → stop), and other wires into them are removed.

### Fixed
- **Logic tab ▶ Live didn't show the Once block:** it fires at game start, before the live view had switched recording on. Recording now starts with the game.
- **Once / Always / timers ran behind the loading page:** the game's blocks started while the loading screen was still fading, so a *Once* block fired where nobody could see its effects and input arrived before the game was ready. The game now builds the scene, waits until the loading page is completely gone, then starts its clock at 0 with clean input (and focuses the game).
- **Bluetooth "no device found" after a successful connect:** every "not found" was reported as if no device had been chosen. Errors are now specific – a missing service/characteristic, a service that is not listed in *Bluetooth Connect → Services* (the browser only allows listed services; the default list now includes battery, heart rate, device information and generic access), a different *Device name* on the blocks, and so on.
- **Bluetooth in the Play tab:** the game frame did not grant the *bluetooth* permission ("Access to the feature "bluetooth" is disallowed by permissions policy"). It does now (also usb / serial / hid), and Bluetooth errors explain what to do.

## [3.9.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **GLB / glTF models:** import `.glb` (or self-contained `.gltf`) in Assets → Models. Meshes, node transforms, base colour, vertex colours, textures, normal / emissive / metal-rough maps and transparency are shown in the editor and in exported games; the model is scaled to a unit cube. Not supported (yet): skeletons, animations, Draco / Meshopt compression.
- **A short demo video for every block** in the documentation (all 134 blocks, including plugin blocks). Each clip shows the block's wiring next to the real game running it, with a one-line "how to use". Clips are made by `node tools/block-demos/build.js` (see `tools/block-demos/`).
- **Voice commands with local or cloud models:** Settings → Voice commands now has *How to listen* (Automatic / Engine only / Local model only / Cloud service only), a **Local model** setup (whisper.cpp, Speaches, LocalAI, LM Studio or custom – localhost only) and a **Cloud service** setup (OpenAI, Groq, Mistral or custom https) with presets, key field and a Test button. The Voice Command block has a new **Recognise with** setting to override it per block.
- **Four VR / AR demo games:** *VR Toy Toss* (grab and throw), *VR Orb Garden* (gaze only – cardboard friendly), *AR Garden* (tap to plant, pinch to resize) and *AR Tape Measure*.
- **3D Text objects:** a Text object in a 3D scene now shows as floating text (with `{variables}`, colour, size and *Face the camera*) – readable inside a headset where the screen HUD is not.
- **Bluetooth blocks (Mobile Device):** *Bluetooth Connect*, *Bluetooth Read*, *Bluetooth Write* and *Bluetooth Notify* talk to Bluetooth Low Energy devices (heart-rate belts, sensors, LEDs, micro:bit…) through Web Bluetooth. Results can be numbers, text, heart rate, hex or raw bytes; failures go to an `error` port. Works in Chrome, Edge and Android; Safari / iOS / Firefox send `error`.
- **Get Field block (Logic & Math):** picks one value out of a signal that carries several (`x`, `pos.y`, `0`…).
- **Component ports:** *Size* now also sends `w`, `h`, `d`; *VR Move* sends `x`, `z` on teleport.
- **Live values in the Logic tab:** a **▶ Live** button runs the game in a small box next to your blocks and shows, on every block, the latest value of each output and how many times it fired; blocks flash when they fire. ↻ restarts with your latest edits, ⌫ resets the counters.
- **Exit Game:** a ✕ on the confirmation and on the goodbye screen, and a **Force close** option (no question, no Play again button).
- Pop-up (modal) alerts now have a ✕ too.
- **Block Extras plugin (1.1.0): 13 new custom blocks** – Wrap, Map Range, Round, Random Pick, Counter, Cooldown, Alternate, Sequencer, In Range, Random Color, Stopwatch, Smooth and Typewriter (15 in total with Coin Flip and Clamp), each with a demo clip.
- **Demo videos for plugin blocks:** a plugin's documentation page now lists all its blocks with their clips, and plugin authors can attach their own: `demo: { video: 'https://…/clip.webm', caption }` on `forge.game.registerBlock` (https or relative `.webm` / `.mp4` only).

### Fixed
- **Pause Game (toggle)** stayed paused: the key press arrived while paused and the change was queued until the game ran again. It now toggles, pauses and resumes immediately.
- **VR Toy Toss** faced away from the table and boxes (camera turned 180°).
- **VR / AR Look At (VR Gaze):** the gaze ray started at 0,0,0 in the desktop stereo mode and used an exact hit, so looking at something sometimes did nothing. It now starts at the head, allows a small aiming tolerance and a short grace time before "look away".
- **No more `[object Object]`:** labels, text, alerts, clipboard, Fetch URL and filters show readable text for values that carry several parts (`x: 3, y: 4`), and `{value.x}` picks one part.
- **Sky Parkour:** crumbling tiles no longer disappear forever – they fall as before and **come back when you respawn**.
- Text objects placed in 3D scenes were drawn as plain cubes.

### Changed
- Version 3.9.0.

## [3.8.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Languages:** Settings → Interface → Language – Español, Français, Deutsch, Português, Italiano, 日本語, 简体中文, 한국어, Русский, العربية (right-to-left) or Automatic. Menus, Settings, Welcome and file actions are translated; anything without a translation stays English. Plugins can add languages with `VX.i18n.register`.
- **Accessibility (the gaps listed in ACCESSIBILITY.md):** landmarks, roles and accessible names for icon buttons and unlabeled fields; dialogs trap focus, restore it on close and are announced; a live announcer for toasts, tab changes and canvas selections; *Skip to the editor* link; visible (optionally extra-thick) keyboard focus; Enter / Space on tabs and tiles.
- **Keyboard alternatives to dragging:** block graph – `[` / `]` step through blocks, arrow keys move the selection (Shift = 50), Enter opens a bundle; UI designer announces nudges.
- **Reduce motion** (Settings → Accessibility: System / Always / Never) – stops animations and skips Camera shake in games, also in exported games when the player's system asks for it.
- **High Contrast Dark / Light themes**, **Interface zoom** (70–200%).
- Docs: *Languages & accessibility*.

- **Mobile support in the game engine:** new **Joystick**, **Touch Button** and **Touch Look** blocks (GUI group) that live in the **UI layer** – move them in *Edit UI layout* (mouse or arrow keys), restyle them (size, colours, opacity, dead zone, sprites, anchor). Touch Look has a drag mode and a look-stick mode (easier with an emulator) with a higher default sensitivity. All example games use them; games without touch blocks get a fallback overlay; Game settings → On-screen touch controls (Automatic / Always / Never).

### Changed
- **Loading page:** the time it is shown can never be below **1.5 seconds** (lower values default to 1.5).
- **UI layout editor:** items are keyboard-focusable; arrow keys nudge (Shift = 10 px), Delete resets.
- **Store Export installs everything from scratch.** Java 27 and the latest Gradle are always downloaded into `~/.vextra/toolchain` (`JAVA_HOME` / `GRADLE_HOME` are ignored). **Android SDK:** if Android Studio (or `ANDROID_HOME`) already has a complete SDK it is used as it is – nothing is downloaded and it is never changed; otherwise the newest SDK (platform, build-tools, licences) is installed there. If the SDK tools do not run on Java 27 they are run with Java 21 automatically, rechecks them before every export and, when a newer version exists, **deletes the old one** (JDK, Gradle + its caches, old SDK platforms / build-tools) before installing the new one. Disk space is checked first, interrupted downloads are cleaned up, and a failed update keeps the installed version – setup never stops the export with an error.
- The Android build writes `mobile/dist/<name>-debug.apk` (or `-release.aab`), removes the machine-specific `local.properties`, and retries with Java 21 and the project's own Gradle if the newest Java does not fit. The `android/` folder opens in Android Studio (or on a Mac) as is; README-MOBILE explains the transfer. Capacitor packages use `latest`.
- **Android builds sync with Android Studio automatically (no dropdowns):** Vextra looks at the computer by itself – Android Studio's bundled Java (or `JAVA_HOME` / PATH Java 17–23), the Android SDK Studio uses (including newer platforms like Android 17) – and uses them as they are; only what is missing is downloaded (Java 21 LTS, newest SDK). Android builds do not run on Java 27, so the default download is now Java 21.
- **Gradle wrapper → latest:** `android/gradle/wrapper/gradle-wrapper.properties` gets the `distributionUrl` of the latest release from `services.gradle.org` (checksum updated); if the project's Android Gradle plugin cannot run on it, the original version is restored and the build continues.
- **Android Gradle plugin updates:** `npm run update:agp` (and automatically when a build fails because the plugin is too old for the Gradle or Android platform) raises the project's Android Gradle plugin to the newest stable release from Google's Maven repository (`dl.google.com`); if the newer plugin does not build either, the project's original version is restored.
- **ProGuard / R8:** release builds use `proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'`.
- **Android build fixes:** an installed platform such as **Android 17 (API 37.0)** is used through a link folder (`~/.vextra/toolchain/sdk-overlay`, where `android-37` leads to your `android-37.0`) because the Android Gradle plugin can only name whole-number platforms – your SDK itself is never changed; if a platform cannot be used the next installed one is tried, then platform 36, which the Android plugin fetches itself when missing; projects with Android Gradle plugin 8 or older go straight to Java 21 + the project's own Gradle instead of failing on Gradle 9 first; a missing platform is no longer reported as a licence problem.
- Plugin Store Export 2.3.0.

### Fixed
- **Security (CodeQL, `toolchain.js`):** the Gradle wrapper URL now escapes backslashes before colons when written to `gradle-wrapper.properties` (incomplete string escaping).

## [3.7.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Loading page for every game** (Game toolbar → ⏳ Loading page): shown while a game loads in exported pages and in Play. Customize the title, subtitle, progress style (bar / spinner / dots), colours, logo (one of your sprites), rotating tips, minimum time and the percentage. It has a real progress bar (runtime → pictures → start). The game starts when it is done.
- **Credit and copyright:** the loading page always shows “Made with Vextra Studio · © <year> XHiddenProjects” (move it top / bottom and change colours). Exported **websites** get the same line as a footer on every page (or the home page only) with alignment / style options in Export website; exported **UI designs** carry it too.

### Changed
- **Store Export uses Java 27** (falls back to the newest older release if the download service does not offer it yet). Downloads wait up to 2 minutes for a slow server and retry network errors up to 4 times instead of failing with “timed out”. Store Export plugin 2.2.1.


### Fixed
- **Spawned objects were invisible in some games** (Marble Lanes pins, Core Defender crawlers…): the Spawn block passed an empty rotation that wiped the object's default, so its 3D rotation became NaN and it was not drawn. Spawned objects now keep their defaults.
- **Echo Maze:** the Stalker now hears your real voice (the Voice Noise range was far too small, so only shouting next to it worked), and the “No microphone” text only appears when the microphone really cannot be opened.

## [3.6.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **`ACCESSIBILITY.md`** – what the editor supports today, known gaps, and how to make accessible games.
- **Light block** (Properties): changes a 3D light's brightness and colour live (day / night switches, flickers, torches). The Showroom's keys 1-3 use it.
- **Layers – Background, World, UI.** Every object has a *Layer* (Inspector → Appearance). Background is drawn first, World follows the camera, **UI is screen-space and always on top** (it ignores the camera and screen shake, and clicks on it use screen coordinates). In 3D, Background objects render behind the scene. The viewport toolbar has a layer bar: pick the layer new objects are added to, hide a layer or lock it (locked layers can't be picked) while you edit. The hierarchy marks BG / UI objects.
- **Cursor and object position readout** in the 2D and 3D viewports: live `Cursor X, Y` (3D: `Ground X, Z`) plus the selected object's position (and size), so you know exactly where to place things.
- **Edit UI layout** (viewport toolbar): shows the game screen with every Label / Bar block of the scene and drag them to where you want them. Pick the anchor (9 positions) and type exact X / Y, snap to 4 px (hold Alt for free movement), Reset to go back to the block's own values. The layout is saved per scene (`scene.uiLayout`) and applied when the game runs, even for blocks written in code behaviours.
- The screen position readout also works inside the UI-layout editor (`Screen X, Y`).

### Changed
- **All ten example games are built from blocks.** Every game is a set of wired block graphs (Mailbox / Message, Timer, Sensor, Proximity, Hearing, Ray Cast, List blocks, Expressions…) in the project's `behaviors` object – no raw code. Open one, press Logic and you can read, rewire and extend it.
- Ray Cast **"camera" direction** now includes where you look up / down (pitch), so a crosshair shot hits what the crosshair is on.
- **Object scripts are now behaviours.** Scripts that used to sit inside an object (all ten example games now store their logic in the project's `behaviors` object and list the behaviour ids on their objects – no `script` keys remain; older projects and plugins are converted on open) become real code behaviours (`Player script`, …) shown in the Logic tab, editable, reusable and attachable to other objects. Old projects are converted automatically when opened. (The runtime still understands a raw `script` field, so nothing breaks.)
- The Logic tab's code → blocks preview no longer touches real engine services (microphone, particles…) while previewing a script.
- Labels never wrap onto several lines when anchored to the right edge.

### Fixed
- **3D example lights:** the Sun and Sky light of the 3D examples were created as plain point lights (their settings were dropped), so shadows and brightness were off. They are now a real directional sun and a hemisphere sky light.

## [3.5.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Ten example games** in Library → Games (open one, press Play, then edit it): 2D – Neon Breakout, Drone Swarm, Sling Smash, Hopper, Echo Pads; 3D – Echo Maze (first person, the Stalker hears your real voice), Sky Parkour (kinematic moving / crumbling platforms, checkpoints), Hyper-Real Showroom (Realism look), Core Defender (arena defence) and Marble Lanes (bowling physics).
- **Store Export rework (plugin 2.2.0):** detects Java through `JAVA_HOME` (Android Studio is no longer used or required), shows the prerequisites, then a plain-text **checklist** (spinner → ✓ / ✕) instead of a terminal. Missing Java (Temurin, latest LTS) and Gradle (latest) are downloaded automatically into `~/.vextra/toolchain` (no admin rights) and updated automatically; the Android SDK command-line tools / platform / build-tools are installed and kept at the latest version. Every download is HTTPS-only, from an allow-listed official host, SHA-256 verified before unpacking.
- Plugin API: `forge.ui.checklist` (progress list with spinner / ✓ / ✕).
- **Speech service fallback:** Settings → Voice commands (games) – when the web engine has no speech recognition (desktop app), Voice Command can send short recordings to an OpenAI-compatible `/audio/transcriptions` endpoint you configure (mode Auto / Browser / Service).
- Community files: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `ISSUE_TEMPLATES.md`, `PULL_REQUEST_TEMPLATE.md` and the matching `.github/` templates.
- Physics: **Kinematic + gravity** option (`kgravity`) so kinematic bodies can fall and still push other bodies.

### Fixed
- **Voice Command said "needs an internet connection"** while online: that was the desktop engine's speech service failing (`network`), not your connection. The message now says so, stops retrying, and points to the fallback above.
- **First-person mouse look was inverted** in some camera setups: the look action now follows the view that is actually drawn.
- **Kinematic bodies sometimes did not move / ignored gravity:** kinematic bodies are driven by their velocity and now optionally gravity (see above).

## [3.4.1]

### Changed
- `package.json` license is now **GNU Affero General Public License v3** (SPDX `AGPL-3.0-only`).

### Fixed
- **Microphone and camera blocks failed in the editor even with the device allowed.** The Play frame is sandboxed (no origin), and the browser / WebView2 / WebKit refuse `getUserMedia` there (`SecurityError`). The editor now owns the devices (new `editor/sense-host.js`) and streams plain data into the game: microphone analyser data, camera frames and recognised speech. Every Microphone, Sound Detector, Voice Noise / Hearing, Voice Command, Camera, Motion, Colour, Light, Face, Photo and AR-camera block now works in Play. Exported pages and phones still use the devices directly.
- **Camera hardening:** the editor retries simpler camera requests (many webcams reject width / height / facing constraints), keeps the camera element on-screen so the web engine keeps decoding, and reports "opened but sent no picture" instead of failing silently. Errors now always include the technical name (e.g. `[NotReadableError]`).
- Clear, specific error messages (blocked / no device / in use by another program / Windows or macOS privacy setting to switch on / no speech recognition in this engine), shown on the block's `error` exit **and** in the game log.
- The camera and microphone are released when the game is stopped or restarted.
- macOS: added `NSMicrophoneUsageDescription`, `NSCameraUsageDescription` and `NSSpeechRecognitionUsageDescription` (`src-tauri/Info.plist`) so the system asks instead of silently refusing.

### Note
- Voice Command needs a speech-recognition service in the web engine (Chrome, Edge, Safari). The desktop app's engine may not have one; the block then reports it – use its "say" entry / test keys, or play the exported game in a browser.

## [3.4.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Author** in package.json set to XHiddenProjects.
- **Store Export uses Android Studio** (plugin 2.1.0): Android builds now run on the latest Android Studio – its bundled Java (JBR) and the project's Gradle wrapper, plus the Android SDK. New generated `scripts/android-env.js` finds Android Studio / JDK / SDK on Windows, macOS and Linux (incl. JetBrains Toolbox, `ANDROID_STUDIO`, `ANDROID_HOME`), writes `local.properties`, accepts SDK licences; `build-android.js` (debug APK, or `--aab` release bundle), `open-android.js`; new `npm run doctor:android` / `build:aab`. The automatic export checks for Android Studio first; if it is missing you get the download link, the Android build is skipped and the rest still exports.
- **Realism** (hyper-realistic 3D): a physically based *Realism material* option in the Material editor (clear coat, sheen, transmission / real glass, index of refraction, thickness, iridescence, procedural micro-surface detail, reflection strength) with 11 ready-made materials (car paint, brushed steel, polished marble, leather, velvet, concrete, skin, glass, soap bubble, wet asphalt, rubber); a **realism** object shader; and a **Realism (hyper-real camera)** Shader-block effect – filmic tone curve, bloom, vignette, colour fringing, film grain, sharpening, plus filmic tone mapping, soft shadows and sky-based lighting for the whole 3D scene.
- **Microphone blocks** (new category): *Microphone* (level, pitch, bands, loud / quiet), *Voice Command* (speech recognition, one exit per command), *Sound Detector* (clap, double clap, whistle, shout, silence), *Voice Noise* + *Make Noise* + *Hearing* (enemies that hear the player's voice / footsteps and walk to the sound).
- **Camera blocks** (new category): *Camera Feed*, *Motion Sensor* (motion, swipes, 3×3 zones), *Color Tracker*, *Light Sensor*, *Face Tracker*, *Photo*. Frames are analysed on the device only.
- **VR blocks** (new category): *VR Mode* (WebXR headset or split-screen cardboard fallback), *VR Head* (with nod / shake), *VR Controller*, *VR Move* (smooth, snap turn, teleport), *VR Grab* (hold + throw), *VR Haptics*, *VR Gaze*.
- **AR blocks** (new category): *AR Mode* (WebXR or camera-behind fallback), *AR Surface*, *AR Place*, *AR Pinch & Turn*, *AR Light Match*, *AR Shadow Floor*, *AR Distance*.
- Docs: "Microphone, Camera, VR & AR blocks" and "Realism material & hyper-real look".

### Changed
- When a Shader block's effect is **Custom shader file** it shows a **drop-down of your shader files**; new effect **Custom material file (3D)** shows a drop-down of your materials; the custom 3D code box only appears for *Custom 3D code*. Blocks can now hide parameters that do not apply (`showIf`).
- Selecting **Shader → custom** on a 3D object in the Inspector shows a drop-down of your shader files. A shader file now also works on 3D objects (`T(uv)` is the lit object colour).
- The game preview allows microphone, camera and WebXR; the 3D canvas is now transparent-capable (needed for AR).

### Fixed
- Shader files / the realism shader could not use the game's assets on 3D objects (the asset list was not passed to the shader builder).

## [3.3.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Drag to reorder**: editor tabs, bottom-panel tabs (Console / Problems / Output) and the sidebar icons can now be moved by clicking and dragging them (a line shows where they will land; the order is remembered). Works with the pointer, so it also works inside the desktop webview.
- Vextra AI: **Build & change site** permission with `new_site` / `preview_site`, **checkpoints** with a Continue button, a **token usage bar**, a *Context window* setting that applies to every provider, a time-out lock banner, **Reconnect** with a 3-second auto-reconnect countdown, and more providers (Mistral, DeepSeek, xAI, Together AI, custom Anthropic-compatible).

### Changed
- `package.json` now lists every dependency as `"latest"` (so `npm install` always takes the newest release; `package-lock.json` records what was installed). `three` is 0.187.
- Vextra AI: the model list starts empty (“— select a model —” / “— none found —”) instead of auto-filling a default model; every provider remembers its own saved model.

### Fixed
- **Security (CodeQL)**: Vextra Shield no longer builds script code from strings – its scripts are fixed text and the settings (game id, allowed sites) travel as escaped HTML attributes (fixes “Improper code sanitization” ×3); the script-tag regular expressions now also match `</script foo>` (fixes “Bad HTML filtering regexp”, also in the AI preview and the web tools).
- **GitHub upload blocked by `vextra-server.exe`**: the bundled server binary is over GitHub's 100 MB file limit. It is now tracked with **Git LFS** (`.gitattributes`, not git-ignored; `npm run lfs:setup` does the one-time setup, see the README). Installers (`.msi`, `.dmg`, `.AppImage`, `.deb`) stay ignored.
- Tabs and panels can be rearranged by dragging (before, they could not be moved at all).
- Vextra AI: new permission **Build & change site** (Deny / Ask / Allow, part of every preset). Website files (html, css, js, ts, vue, svelte, json, svg, md…) are written under it; *Create & edit other files* covers the rest. New actions `new_site` (scaffolds index.html + style.css + script.js without overwriting) and `preview_site` (shows the page with its css/js inlined).
- Vextra AI settings: changing the provider no longer carries the previous model over or auto-fills one (no more `llama3.2:latest` default). The model list starts at “— select a model —” (“— none found —” when the server returns nothing); each provider remembers the model you saved for it.
- Vextra AI: the request timeout now defaults to **1 hour** (3600 s, also the maximum; was 120 s, max 300 s) so slow local models can finish long answers. If you saved a different value in Settings it is kept.
- Vextra AI: the **Context window** setting now applies to every provider – older messages are dropped to fit it and the answer length is capped to half of it (Ollama also gets it as `num_ctx`).
- Vextra AI: the token bar no longer goes backwards. It showed the size of the *latest* request, which can shrink (older messages are trimmed, Ollama reports only uncached prompt tokens, estimates vary); the context fill now only grows within a chat.
- Vextra AI: the chat always matches the Settings – the panel shows the current provider · model, and changing the model, provider or permissions updates the chat (model label, permission preset, usage window) immediately.
- Simple / Advanced mode: the status-bar toggle, the Settings page and the command palette stay in sync (changing it in one updates the others).
- Vextra AI: the **Stop** button now works immediately – it ends a waiting request or a pending action instead of only stopping between steps.
- Vextra AI: after a time-out the box is locked and a banner shows when you can run it again (30 s, doubling to 5 min on repeated time-outs).
- Vextra AI: **checkpoints** – when a run is stopped, times out, errors or hits the step limit, a Continue button picks up where it left off (saved with the chat, survives restarts).
- Vextra AI works with more models: adapts to what a server accepts (drops `response_format`, `temperature` or the system role, uses `max_completion_tokens` when asked), strips `<think>…</think>` reasoning, handles array-style replies, and adds Mistral, DeepSeek, xAI (Grok), Together AI and a custom Anthropic-compatible provider.
- Vextra AI: deleting a chat removes it right away, and if none are left a fresh empty chat is inserted. The internal `data-tag` attribute on chat bubbles is gone.
- Vextra AI: new **token usage bar** under the chat (context used vs. the model's window, amber above 70 %, red above 90 %, plus per-chat in/out totals; real counts from the provider, estimated otherwise). New *Context window* setting.
- Vextra AI: network failures now just say “⏱ The AI has timed out.”. Cloud providers get a **Reconnect** button that waits for the internet and then auto-reconnects after a 3-second countdown, resuming the request; local models get **Retry**.

## [3.2.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Vextra Shield** plugin (`plugins/vextra-shield.js`): CSP with script hashes and signed saves for exported games, password policy, sign-in lockout, idle sign-out, plain-http warning, secret scan before publishing and a **Security audit** command (writes `SECURITY-AUDIT.md`). Configurable with a ⚙ button.
- **Plugin API**: `forge.config.register` (⚙ **Configure** button on plugin cards), `forge.hooks` (`game.export.html`, `account.register/login/password`, `account.loginOk/loginFailed`, `publish.before`), `forge.onUnload`, `forge.fs.list`, `forge.account.signOut`.
- **One Animation block** does everything: sprite animations, 3D model poses, keyframe clips, **Auto** mode (idle / walk / jump / fall from movement, with facing) and effect presets. Its animation list **syncs with the target** (dropdown of what that object can play). The separate *Animation clip* and *Movement Animator* blocks are removed; old projects are converted automatically.
- **F3** in 3D games cycles 1st person → 3rd person (behind) → 3rd person (front) for the followed object.
- **Vextra AI builds for you**: ask for a game or website and it plans, then builds — opens a game, adds scenes, objects, pixel-art sprites and ready-made assets, writes block-coded behaviours (after looking up the real blocks, ports and params), attaches them, checks the result and fixes errors; for web projects it creates, edits, moves and deletes files and folders in the open folder. Each game change is one undo step. New **Builder** preset and a separate *Delete / move* permission. New plugin APIs: `forge.fs.remove/rename/mkdir/open`, `forge.game.kit()`, `forge.game.newGame()`.
- **Vextra AI** plugin (`plugins/vextra-ai.js`): chat with Claude, OpenAI, Gemini, Groq, OpenRouter, Ollama, LM Studio or any OpenAI-compatible server. Per-ability Deny / Ask / Allow permissions (read project, edit open file, write files, change game); secret files are never read. New `forge.net.request` and `forge.game.editor()` plugin APIs.
- **Account security** (Vextra Shield section in *Your account*): authenticator-app two-step sign-in (TOTP), one-time recovery codes and security keys / passkeys (WebAuthn). The server asks for the second step at sign-in and rate-limits attempts.
- **Local server button**: the desktop builds (`build:win`, `build:linux`, `build:mac`) bundle the Vextra server (compiled into one executable with Node's built-in single-executable support (needs Node 20+ and the small `postject` helper; ~120 MB), otherwise run with Node.js). *Cloud → Start local server* (and Settings, plus optional auto-start) starts it on 127.0.0.1 — no terminal.
- Plugin settings open as a roomy editor tab named `plugin:<name>`; the plugin card shows its buttons in a separate row under the tags.
- Every field that names an object (Target, Spawn → Object to spawn, Look at, Collides with, Send to, Only hit, HUD follow…) is now a dropdown of the project's objects and tags (with “Custom…” for expressions).
- Demos: the 2D demo robot now has idle, walk and jump animations; the 3D demo has a third-person animated robot model (walk, idle, jump) and stops when keys are released.

### Removed
- *State Flag* block (use a Variable or Toggle Switch).

### Fixed
- Vextra AI: **Ollama and LM Studio are local-only**. Ollama now uses its own local API (`/api/chat`, `/api/tags` on `http://localhost:11434`, whatever of `/api` or `/v1` you typed is ignored); any non-local address (such as ollama.com cloud) is refused with a clear message – pick the separate **Ollama Cloud** provider (API key) to use ollama.com, or *Custom* for another remote server. No API key is ever sent to a local provider.
- npm warning `prebuild-install@7.1.3: No longer maintained`: it came from the `@yao-pkg/pkg` dev dependency, which is removed. The local server is now compiled with Node's built-in single-executable feature (`postject`), so `npm install` has no deprecated packages.
- Local connections (AI/Ollama, local Vextra server) always use IPv4 (`127.0.0.1`), never `[::1]`.
- Vextra AI: a server URL without `/v1` (e.g. `http://localhost:11434`) now works for chat and the model list (404 fixed; `/v1` is added automatically, with a fallback). Local/small models are asked for a strict JSON reply (`response_format`) so they actually perform the build instead of describing it. The AI now sees what is open (the current game with its scenes/objects/behaviours, or the open file) and builds into it. Chats are saved: a history list, New and Delete in the AI panel.
- Vextra AI only described the build instead of doing it with smaller/local models: it now accepts sloppy action formats (```vx, ```json, bare JSON, game operations written as actions), folds them into one undoable game edit, and re-prompts the model once or twice when it describes steps without performing them.
- Plugin settings did not save or apply in the desktop app: the plugin host kept a stale copy of the settings object created before settings were loaded. It now reads the live settings.
- Vextra AI: the model is a dropdown (installed models for Ollama / LM Studio, models your key can use for cloud providers, “Other…” to type one), the provider is detected from the API key, and the panel icon is a bot.
- Store Export: the progress dialog no longer floods or hangs on long/failed builds; failed steps show a plain-language hint; generated projects approve the install scripts they need (`electron`, `sharp`, `esbuild`) and skip Windows code-signing tools that need admin rights.
- Checkboxes in forms were squeezed into a dot.
- Animation block restarted every frame while a key was held, so walking animations never advanced. A running animation is no longer restarted (new *Restart if already playing* option).
- 3D model animations leaked the previous pose into the next animation; poses now reset on change.
- Selection outlines were left behind (“ghost outline”) after scaling/editing 3D objects.

### Changed
- `package.json` allows the `esbuild` install script by default (`allowScripts` for npm 11.16+/12, plus pnpm, Bun and Yarn), so `npm install` no longer warns about it.

### Security
- Website header: the "Log in / Account" link is now built with DOM calls instead of an HTML string (CodeQL "DOM text reinterpreted as HTML", alerts #24 and #25), and the script folder is only trusted when it is an http(s) address.
- See SECURITY.md (3.2.x). New hooks run with editor privileges like any plugin; Vextra Shield adds no network access.

## [3.1.0]

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Animation studio for sprites** (new *🎞 Animate* tab in the Sprite editor): named animations, drag-to-reorder timeline, per-frame hold, fps, loop / once / ping-pong, frame bin, large pixel-perfect preview that **starts paused** (the old auto-looping mini preview is gone), Space/←/→ shortcuts.
- **Animation studio for 3D models** (new *🎞 Animate* tab in the Model editor): keyframe poses for the whole model or any part (move, rotate, scale), live 3D preview. Play with the Animation block (name = animation name).
- **2D lights**: a Light object for 2D scenes plus *Darkness* and dark colour in Scene settings. Circle or cone, radius, softness, intensity, flicker.
- 3D light helpers in the editor: reach spheres for point lights, aim lines for directional/spot lights.

### Changed
- Sprite animations store `animMeta` (fps, loop, timeline) next to the frame lists; older projects are upgraded automatically. The loop mode set in the editor is used by the Animation block.
- Sprite editor’s draw tab shows the current frame only.

### Security
- Website header: the "Log in / Account" link is now built with DOM calls instead of an HTML string (CodeQL "DOM text reinterpreted as HTML", alerts #24 and #25), and the script folder is only trusted when it is an http(s) address.
- No new permissions. SECURITY.md updated with the supported-versions table for 3.1.x.

## [3.0.0] — previous release

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Library** tab: install website templates and 2D/3D games from an https URL (zip, `.vxgame`, GitHub repo or `index.json` catalog) with defaults and a confirm step. New native `http_download` command and in-app ZIP reader.
- **Animation clips** (keyframe editor, loop modes, easing, relative values) and a **Play animation** block.
- **Material files** (`.vxmat`, `.mtl` import) usable on 3D objects, models and model parts; shared studio lighting so metals render correctly.
- **Shaders**: 25 effects with modes (everything, background, game layer, UI layer, labels, object) and custom shader files.
- More default 2D/3D assets via a default-asset picker.
- Blocks: self-connection, **Switch** and **Toggle switch**, Number rounding, Collision `side` output/filter, Cursor `none`, block icons, horizontally resizable block settings.
- File-type badges (PHP, SQL, SQLite, …) in the explorer.
- **Store Export 2.0**: after writing the packages it runs `npm install`, platform setup, asset generation and the build with a progress bar, live log and cancel. Backed by a restricted Rust runner (`run_start/run_poll/run_cancel`: npm/npx/node only, cwd must be inside `store-export`, no shell, safe argument characters).
- Plugin API: `forge.proc.run`, `forge.ui.progress`.

### Changed
- `build:exe` replaced by `build:win`, `build:linux`, `build:mac`.
- Responsive layout: toolbars wrap, side panels overlay on narrow windows, grids reflow.
- Read-only notice now shows at the top of the code pane.

### Security
- Website header: the "Log in / Account" link is now built with DOM calls instead of an HTML string (CodeQL "DOM text reinterpreted as HTML", alerts #24 and #25), and the script folder is only trusted when it is an http(s) address.
- The Library only downloads over https, caps size at 50 MB and sanitises archive paths. See SECURITY.md.

## [2.0.0]

Everything after the first downloadable build (v1.0.0).

### CI
- Android release build: Gradle downloads are cached and the build retries up to 5 times with a pause, because Maven Central sometimes answers "429 Too Many Requests" to shared build machines.

### Added
- **Close workspace** (explorer toolbar button and Command Palette). Closes all tabs (asking about unsaved changes), returns to the Welcome page and no longer auto-reopens the last folder.
- **Remove items from Recent**: ✕ on each entry plus *Clear all*; the Welcome page updates immediately.
- Full **Markdown Preview** plugin (outline sidebar, tables, task lists, syntax-highlighted code with line numbers, sticky Copy button, Rendered/Source toggle).
- **Web backend tooling**: any file type, internal SQLite database (`database.sqlite`, `VXDB` in previews), PHP preview (needs PHP installed), local static server, templates (blank first, PHP + SQLite).
- **Export website** as ZIP or tar.gz including `.htaccess` and `nginx.conf`.
- **Store export** plugin (Steam / Google Play / Apple App Store packaging helpers; store accounts required to publish).
- Blocks: `once` trigger, Expression inputs A–F, Ad block *service* option, camera width/height follow (2D) and first-person camera (3D); first-person 3D demo.
- Real **Simple / Advanced** mode; collapsible block editor panels and nodes; device frames that stay in view.
- Blank new 2D / 3D / UI / web projects.
- **Update indicator**: on start-up (and via *Settings → Check for updates*, the version label in the status bar, or the Command Palette) Studio reads the `VERSION` file of `XHiddenProjects/VExtraStudio` and shows a **⬆ Update vX.Y.Z** badge when a newer version exists, with *Skip this version*. A `VERSION` file now ships in the repo root — keep it in sync with `package.json` when you release. Can be turned off in Settings.
- `SECURITY.md` and this changelog.

### Changed
- Dependencies now use `^` ranges: `@tauri-apps/cli ^2.12.4`, `ace-builds ^1.45.2`, `three ^0.186.1`, `sql.js ^1.15.2`, `esbuild ^0.28.2`.
- three.js upgraded 0.170 → 0.186. Its split build (`three.module.js` + `three.core.js`) is bundled into a single file by `scripts/vendor.js` (via esbuild) so exported games still inline one module.
- Selection outline, preview interactivity hardening, adaptive layout, sticky documentation Copy button.

### Fixed
- **Explorer showed no files** in projects containing file types without a dedicated icon (`.php`, `.sql`, `.md`, `.htaccess`, `LICENSE`, …): the row builder threw on an empty CSS class and aborted the whole tree. Fixed, and a failing row can no longer blank the explorer.
- CodeQL alerts: *improper code sanitization* (inline-script values in the preview console/DB shims and game export are now escaped with `VX.jsLit`, covering `</script>`, `<!--` and U+2028/2029) and *replacement of a substring with itself* in `highlight.js`.
- **Double paste**: copy / paste / duplicate / undo / redo fired twice because the viewport or graph handler and the editor root both handled the same key press. Keys handled by a canvas are now flagged and skipped by the root.
- Labels disappearing after a game reset; Timer → Camera/Label wiring; Play device frame invisibility; Expression input state; unused-variable Rust warning.

### Security
- Website header: the "Log in / Account" link is now built with DOM calls instead of an HTML string (CodeQL "DOM text reinterpreted as HTML", alerts #24 and #25), and the script folder is only trusted when it is an http(s) address.
- **Cross-window communication with unrestricted target origin**: all editor ⇄ preview messages now require a per-session token and a verified `source`; targets are pinned to the page origin (Play iframe uses `'*'` because it has an opaque origin, protected by the token). See `SECURITY.md`.
- **glib `VariantStrIter` unsoundness (RUSTSEC-2024-0429)**: transitive via Tauri's GTK3 stack, unused by Vextra, Linux only; documented in `SECURITY.md` and will be resolved with the Tauri upgrade.

## [1.0.0] — first downloadable build

- Tauri v2 desktop app: code editor, UI designer, 2D/3D game editor with block graph and script views (≈100 blocks in 9 categories), asset studios (sprite, model, sound), live web preview, plugin system with docs, cloud/sharing server with accounts, uninstaller/cleanup tools, documentation viewer, themes.
- Game export to standalone HTML; demo 2D and 3D games.
