# Plugins

Every plugin in this folder is listed on the website's **Add-ons** page (*Plugins* tab) automatically. Give each plugin its own folder here, push it to `master`, and the page is rebuilt by GitHub Actions – nothing else to edit.

## Add your plugin in three steps

1. **Make a folder and write the plugin** – every plugin has its own folder named after it: `plugins/<name>/<name>.js`. The file starts with a manifest:

   ```js
   /** @vx-plugin {"id":"my-plugin","name":"My Plugin","version":"1.0.0","description":"One sentence about what it does."} */
   /** @vx-docs
    * ## Using My Plugin
    * Written in Markdown. Shown in Studio ▸ Docs and on the Add-ons page.
    */
   vx.commands.register({ id: 'hello', title: 'My Plugin: say hello', run: () => vx.ui.toast('Hello!') });
   ```

   *Studio ▸ Plugins ▸ Create a plugin* makes this file for you. The guide is in Studio ▸ Docs ▸ Plugins.

2. **Describe it for the website** (optional but recommended) – `plugins/<name>/<name>.md`, same name as the `.js` file and in the same folder:

   ```markdown
   ---
   name: My Plugin
   author: Your Name
   author-url: https://github.com/your-name
   description: One sentence that shows on the card (max 300 characters).
   tags: game, tools
   license: MIT
   homepage: https://github.com/your-name/my-plugin
   requires: 4.9.20
   ---

   ## What it does

   Anything you write here is shown on the plugin's page: headings, lists, links, **bold**, `code`, tables and so on.
   If you leave the body out, the `@vx-docs` text of the plugin is shown instead.
   ```

3. **Add pictures** (optional) – put them next to the files, named after the plugin:

   | File | Used for |
   |---|---|
   | `my-plugin.icon.png` (or `.svg` `.webp` `.jpg`) | The icon on the card. Square, at least 96 × 96. If missing, a coloured letter icon is made for you. |
   | `my-plugin.preview.png`, `my-plugin.preview-2.png`, … | Screenshots on the plugin's page (up to 8, shown in name order). The first one is also the card picture. |

Open a pull request. A maintainer checks the code (plugins run with the Studio's permissions) and merges it.

## What the Add-ons page shows

| Shown | Comes from |
|---|---|
| Name | `name:` in the `.md`, else `name` in the manifest |
| Description | `description:` in the `.md`, else `description` in the manifest |
| Author | `author:` (and `author-url:`), default *Vextra Studio* |
| Version | `version:` in the `.md` if you set it, else `version` in the manifest. **Keep the version in the manifest and bump it whenever you change the plugin.** |
| Updated | `updated: YYYY-MM-DD` if you set it, else the date of the last commit that touched the file |
| Tags, license, homepage, required Studio version | `tags:`, `license:`, `homepage:` (https only), `requires:` |
| Details | The Markdown below the header (or `@vx-docs`) |
| Icon and previews | The picture files above |
| **Downloads** | Counted by GitHub every time the file is downloaded from the page (see below) |

All of these are optional except the manifest. Anything invalid is skipped with a warning in the build log; one broken plugin never takes the page down.

## Downloads

The *Download* button gives the file `my-plugin-<version>.js` from a GitHub release called **addons**. GitHub counts each download of a release file, and the page shows the total over all versions of the plugin. A new version is a new file, so the old count is kept. Downloads made another way (for example copying the file from the repository) are not counted.

## Rules

- `id`: 2–41 characters, `a–z`, `0–9` and `-`, and unique among plugins.
- Plugin file ≤ 1 MB, `.md` ≤ 64 KB, each picture ≤ 2 MB, at most 8 previews.
- Only `https://` links are shown as links. Plugin descriptions are treated as untrusted text and are never run or inserted as HTML.
- Everything for one plugin stays in its folder: `<name>.js`, `<name>.md`, `<name>.icon.png`, `<name>.preview1.png` …. Other files (`README.md`, pictures, `.md` pages) are ignored by the Studio itself – only `*.js` files are loaded as plugins. A `.js` file placed directly in `plugins/` still works, but a folder is the recommended layout.
- **In the Studio**, importing a plugin file (*Plugins ▸ Import*) or creating one from the template makes its folder for you inside your plugins folder, so uploaded plugins are always organised the same way.

## See it before you push

```
node scripts/build-addons.js --out dist-web/addons
```

writes the catalogue (`dist-web/addons/index.json`) and prints a warning for anything it had to skip. To see the page, run `node scripts/build-web.js --out dist-web` and open `dist-web/addons/` through any static server (for example `python3 -m http.server -d dist-web`).

## Lock a plugin on

Add `"canToggle": false` to the manifest and the plugin is always on: the Plugins panel shows *🔒 always on* instead of a switch. Vextra Shield uses it. Use it only for security or safety features people should not turn off by accident.

## Start switched on or off

New plugins start **switched off**; the person turns them on in the Plugins panel. If yours should start **on** the first time it appears, add `"defaultEnabled": true` to the manifest:

```js
/** @vx-plugin {"id":"my-plugin","name":"My Plugin","version":"1.0.0","defaultEnabled":true,"description":"..."} */
```

It only decides the first start. After that the person's choice in the Plugins panel is kept. Use it sparingly – only for small, safe helpers everybody wants.
