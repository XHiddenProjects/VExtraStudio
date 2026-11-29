# Vextra Studio

One workspace for **websites** and **2D / 3D games**: a code editor with live preview, a no-code website builder, a game editor with visual logic blocks, and one-click export. Desktop app (Tauri v2) with a browser mode.

[Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Accessibility](ACCESSIBILITY.md) · [Contributing](CONTRIBUTING.md)

## What you can do

| | |
|---|---|
| **Build sites** | Code editor (Ace) with live preview and device frames, or the **website builder**: drag blocks, add a database and members, export a ready-to-host site. |
| **Make games** | 2D and 3D scenes, 100+ logic blocks, a VXScript text view that stays in sync with the blocks, a music studio, sprite and model editors, play-testing on simulated devices. |
| **Ship them** | Single HTML file, public hosting, or Steam / Google Play / App Store packages (Store Export plugin). |
| **Sell them** | **Paywall** for games (signed license keys, store purchases) and sites (encrypted paid pages). |
| **Extend** | Plugins and themes with in-app docs; optional **Integrations** (AI singer, Blender link). |
| **Work together** | Accounts, collaboration and hosting through the bundled sharing server. |

## Quick start

Requires Node.js 18+ and Rust (rustup). On Linux install the Tauri system packages ([prerequisites](https://tauri.app/start/prerequisites/)).

```
npm install      # also copies Ace and three.js into renderer/vendor
npm start        # desktop app (tauri dev)
npm run build    # installer / bundle
npm run web      # browser-only mode at http://localhost:5173 (files kept in memory)
npm test         # self-test: syntax, runtime and server checks
```

## Integrations (optional, never installed with the app)

Open the **Integrations** tab (plug icon). Each card shows its status, size and log, and has Install, Check for updates and Uninstall.

- **AI singer** (SoulX-Singer): sung solo or choir vocals in the Music studio. Downloads about 8 GB once; runs on your computer.
- **Blender**: live link and one-click `.glb` export; can download a portable **Blender 5.2 LTS**.

## Sell your game or site

Games: **More ▸ 💰 Paywall** – make a signing key, set the purchase link, hand out license keys. Sites: set a page to **Paid** and add access codes under **Site ▸ Paywall**. A game runs on the player's device, so its paywall deters sharing but is not copy protection; paid site pages are genuinely encrypted. Details: Docs ▸ *Paywall*.

## Share, collaborate, host

```
npm run server   # sharing server on http://localhost:8787  (PORT, DATA_DIR, PUBLIC_URL, ALLOW_REGISTER=0)
```

In the app: Cloud panel ▸ *Server* ▸ your URL ▸ create an account ▸ *Publish current project*. Games and sites are served at `/p/<user>/<name>/`; collaborators join with an invite code.

## Write a plugin

Drop a `.js` file with a `/** @vx-plugin {...} */` manifest into the plugins folder (Plugins panel ▸ Open folder). Examples are in `plugins/`; the guide is in Docs ▸ Plugins.

## Uninstall / clean up

```
npm run clean            # remove build artefacts (node_modules, src-tauri/target, renderer/vendor)
npm run uninstall        # interactive; choose clean or full
npm run uninstall:auto   # no questions: artefacts + settings, plugins, themes, saved sign-in
node scripts/uninstall.js --mode=full --dry-run   # preview only
```

Your projects and games are never deleted. App data can also be cleared under Settings; integrations are removed from their own cards.

## How Vextra compares
Broad strokes, from each project's public information as of November 2026 (please verify before deciding; all of these are good tools and change often). Vextra is young and focused; it is not a replacement for a full AAA pipeline.

| | Vextra Studio | Unity | Unreal Engine | Godot | GameMaker | Construct | Phaser / three.js |
|---|---|---|---|---|---|---|---|
| Kind | Web + game workspace | Game engine | Game engine | Game engine | 2D engine | 2D (browser) | JS libraries |
| 2D / 3D | Both (basic 3D) | Both | Mostly 3D | Both | 2D | 2D | 2D / 3D |
| Visual logic | Blocks + script view + VXScript | Visual Scripting | Blueprints | VisualScript removed; GDScript/C# | GML Visual | Event sheets | No (code) |
| Web / code editor built in | Yes | No | No | Partly | No | Browser-based | No |
| Web export | Single HTML file | WebGL | Limited | Yes | Yes | Yes | Native |
| Source open | Yes | No | Source available | Yes (MIT) | No | No | Yes |
| Heavy 3D / consoles | No | Yes | Yes | Partly | Some | No | Library only |
| Install size | Small | Large | Very large | Small | Medium | None (web) | n/a |

## Known limits

- Ads, Game Center, achievements and some device features are web fallbacks or simulations with hooks, not native SDKs.
- Store export prepares build-ready projects; signing and uploading need your own developer accounts.
- PHP features need PHP on your computer. AdSense needs your own approved account.
- The AI singer needs a lot of disk space and is slow without an NVIDIA graphics card; real-device touch, Windows uninstall behaviour and the Blender / SoulX downloads depend on your machine and network.
- Plugin blocks must be self-contained functions to survive export. Legacy `.forgescene` files are converted on a best-effort basis.

Licence: see [LICENSE](LICENSE).
