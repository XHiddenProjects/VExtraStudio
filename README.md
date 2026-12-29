# Vextra Studio

One workspace for **websites** and **2D / 3D games**: a code editor with live preview, a no-code website builder, a game editor with visual logic blocks, and one-click export. Desktop app (Tauri v2) with a browser mode.

[![Desktop build](https://img.shields.io/github/actions/workflow/status/xhiddenprojects/VExtraStudio/release-build.yml?label=Desktop%20build&logo=tauri&logoColor=white&style=for-the-badge&labelColor=1b2540)](https://github.com/xhiddenprojects/VExtraStudio/actions/workflows/release-build.yml)
[![Mobile build](https://img.shields.io/github/actions/workflow/status/xhiddenprojects/VExtraStudio/release-mobile.yml?label=Mobile%20build%20%28Android%20%2B%20iOS%29&logo=android&logoColor=white&style=for-the-badge&labelColor=1b2540)](https://github.com/xhiddenprojects/VExtraStudio/actions/workflows/release-mobile.yml)

[Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Accessibility](ACCESSIBILITY.md) · [Contributing](CONTRIBUTING.md)

## What you can do

| | |
|---|---|
| **Build sites** | Code editor (Ace) with live preview and device frames, or the **website builder**: drag blocks, add a database and members, export a ready-to-host site. |
| **Make games** | 2D and 3D scenes, 100+ logic blocks, a VXScript text view that stays in sync with the blocks, a music studio, sprite and model editors, play-testing on simulated devices. |
| **Ship them** | Single HTML file, public hosting, **Export to Godot / Unity / Unreal / Windows-Linux-macOS bundles**, or Steam / Google Play / App Store packages (Store Export plugin). |
| **Sell them** | **Paywall**: games through the app stores or RevenueCat, websites through your own Stripe or Lemon Squeezy account. One time, monthly or yearly. |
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

Open the **Integrations** tab (plug icon): cards grouped by category, each with status, log, update check and uninstall.

| Category | Integrations |
|---|---|
| AI & audio | **SoulX-Singer** – sung solo or choir vocals in the Music studio (about 8 GB, runs on your computer) |
| 3D & art | **Blender** – live link and one-click `.glb` export; can download a portable **Blender 5.2 LTS** |
| Payments for websites | **Stripe**, **Lemon Squeezy**, **PayPal** |
| Stores & subscriptions for games | **App stores** (Google Play / App Store / Microsoft Store), **Steam**, **RevenueCat** |
| Publish & share | **itch.io**, **GitHub Pages**, **Discord** |
| Support from fans | **Patreon**, **Ko-fi** |

Each card opens a short *Set up* window. Cards keep only public identifiers; no secret keys.

## Sell your game or site

Vextra makes no keys and handles no money. **Games:** *More ▸ 💰 Paywall* – plans (one time / monthly / yearly) are bought in the app store you choose, or through RevenueCat. **Sites:** set pages to *Paying members only* and add your Stripe or Lemon Squeezy checkout links under *Site ▸ Paywall*; the provider's signed webhook unlocks the member on the exported server. A game's paywall is a purchase flow, not copy protection. Details: Docs ▸ *Paywall*.

**Store & payments:** one catalogue for games (*More ▸ 🛒 Store & payments*, **Payment** blocks) and sites (*Payments* tab): one-time products, packs like “5 gold → $12.00”, monthly/yearly tiers (yearly converted automatically) and discounts, with a customisable store window. Sites can use Stripe, Lemon Squeezy or PayPal.

**Where the accounts are kept.** `npm run server` (and the desktop app) store accounts in your user folder, not in the program folder, so downloading a new version never loses them: Windows `%APPDATA%\studio.vextra.app\server-data`, macOS `~/Library/Application Support/studio.vextra.app/server-data`, Linux `~/.local/share/studio.vextra.app/server-data`. Set `DATA_DIR` to use another folder.

## Using your own computer as the server (`http://localhost:8787`)
Set the repository variable `VEXTRA_SERVER_URL` to `http://localhost:8787`, rebuild the website, run `npm run server` and open the site **on that same computer** in Chrome, Edge or Firefox (Safari blocks it). If the browser asks to allow access to the local network, allow it. Other people's browsers talk to *their own* localhost, so for visitors use a public https address instead (see the tunnel section).

## Phone and tablet apps
The release builds are made to keep going: every platform builds up to 3 times, downloads retry, jobs have time limits, and `auto-retry.yml` re-runs only the failed jobs (up to 3 runs, on another runner image the second time); a manual run can rebuild a single platform. Publishing a release also runs `release-mobile`. **Android**: the `.apk` is attached to the release (works with no setup; add `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` for a properly signed build and an `.aab`). **iOS**: needs an Apple Developer account and the secrets `IOS_CERTIFICATE`, `IOS_CERTIFICATE_PASSWORD`, `IOS_PROVISION_PROFILE`, `APPLE_DEVELOPMENT_TEAM` (optional `IOS_EXPORT_METHOD`). Without them the workflow still builds an **unsigned** `…-ios-unsigned.ipa` (no certificate needed). iPhones will not install an unsigned app as it is: sign it yourself with AltStore, Sideloadly, Xcode or your own Apple ID. The no-install route is still the website with Share → Add to Home Screen.
To build locally: `npx tauri android init` then `npx tauri android build --apk --debug` (needs the Android SDK/NDK), or `npx tauri ios init` / `npx tauri ios build` on a Mac with Xcode.

## Games on your own GitHub
In the Cloud panel choose *Publish to GitHub*, paste a token (classic: `public_repo` + `workflow`; or fine-grained: Contents, Pages, Workflows read/write) and pick a name. Vextra creates the repo, adds the workflow `.github/workflows/vextra-libs.yml`, uploads the game and links it in Explore. Pages can take a minute or two to go live. Games are stored in `games/<name>/` and websites in `sites/<name>/`.

## Run the live website with accounts

GitHub Pages only serves static files, so it cannot run a server. The live site is a **main website** (home with a device-detecting **Download** section, explore, account). The Studio is the app and is no longer part of the website (`node scripts/build-web.js --with-studio` still builds it for self-hosting). Accounts are created in the app; **Cloud → Open website** signs you in on the site, and your profile picture is shared. To turn on accounts and sharing, run the Vextra server somewhere (`npm run server`, the included `Dockerfile`, or `render.yaml` on Render), then set the repository variables **`VEXTRA_SERVER_URL`** (its https address) and re-run the *Pages* workflow. **No third-party platform?** Self-host with `deploy/docker-compose.yml` (server + automatic HTTPS via Caddy; only ports 80/443 are open) or `deploy/vextra-server.service` (systemd) on any always-on machine with a domain name. Set `ADMIN_USERS=yourname` on the server so only you can change which server an app uses; everyone else is fixed to it. Set the same `VEXTRA_SERVER_URL` as a repository variable for the *release-build* workflow and the desktop app uses the same server too – **one account works on the website and the desktop**. Visitors register on the website, are signed in to the Studio automatically, and publish games and sites from the Cloud panel; they appear on *Explore*.

## Share, collaborate, host

```
npm run server   # sharing server on http://localhost:8787  (PORT, DATA_DIR, PUBLIC_URL, ALLOW_REGISTER=0)
```

In the app: Cloud panel ▸ *Server* ▸ your URL ▸ create an account ▸ *Publish current project*. Games and sites are served at `/p/<user>/<name>/`; collaborators join with an invite code.

## Write a plugin

Drop a `.js` file with a `/** @vx-plugin {...} */` manifest into the plugins folder (Plugins panel ▸ Open folder). Examples are in `plugins/`; the guide is in Docs ▸ Plugins. Plugins and themes in the repository show up automatically on the website's **Add-ons** page with their icon, pictures, version and download count – see `plugins/README.md` and `themes/README.md`.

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
