# Themes

Every theme in this folder is listed on the website's **Add-ons** page (*Themes* tab) automatically, with a preview picture drawn from its colours. Give each theme its own folder here, push it to `master`, and the page is rebuilt by GitHub Actions – nothing else to edit.

## Add your theme in three steps

1. **Write the theme** – a folder `themes/<name>/` with one file in it, `themes/<name>/<name>.json`. Easiest: copy an existing file from this folder and change the colours (*Themes ▸ Design a new theme* in the Studio lets you try colours live). The format:

   ```json
   {
     "id": "my-theme", "name": "My Theme", "type": "dark",
     "colors": {
       "bg": "#10131a", "bg2": "#151921", "bg3": "#1c212b", "border": "#2c3445",
       "text": "#d9dde6", "muted": "#97a0b2", "accent": "#6c8cff", "accentFg": "#ffffff"
     },
     "editor": { "rules": [
       { "token": "comment", "foreground": "6b7488", "fontStyle": "italic" },
       { "token": "keyword", "foreground": "8aa4ff" },
       { "token": "string",  "foreground": "9ad1a5" },
       { "token": "number",  "foreground": "f2a76b" }
     ] }
   }
   ```

   `type` is `dark` or `light`. Colours are `#rrggbb`. Check that `text` on `bg` and `accentFg` on `accent` are easy to read (aim for a contrast of at least 4.5 : 1).

2. **Describe it for the website** (optional but recommended) – `themes/<name>/<name>.md`, same name as the `.json` file and in the same folder:

   ```markdown
   ---
   name: My Theme
   author: Your Name
   author-url: https://github.com/your-name
   description: One sentence that shows on the card (max 300 characters).
   tags: theme, dark
   license: MIT
   ---

   ## My Theme

   Anything you write here is shown on the theme's page: headings, lists, links, **bold**, `code`.
   ```

3. **Add pictures** (optional) – a preview is **drawn for you** from the theme's colours, so you only need pictures if you want real screenshots:

   | File | Used for |
   |---|---|
   | `my-theme.icon.png` (or `.svg` `.webp` `.jpg`) | The icon on the card. Square, at least 96 × 96. Default: a small swatch of the theme's colours. |
   | `my-theme.preview.png`, `my-theme.preview-2.png`, … | Screenshots on the theme's page (up to 8). They replace the drawn preview. |

Open a pull request.

## What the Add-ons page shows

Name, description, author, version, *Updated*, tags, license and the Markdown body come from the `.md` header and text exactly as described in [`plugins/README.md`](../plugins/README.md#what-the-add-ons-page-shows). For themes the **version** is `"version"` in the `.json` (default `1.0.0`) – set it and **bump it whenever you change the colours**, because the download counter is kept per version.

## Downloads

The *Download* button gives the file `my-theme-<version>.json` from the GitHub release called **addons**. GitHub counts each download; the page shows the total over all versions.

## Rules

- `id`: 2–41 characters, `a–z`, `0–9` and `-`, and unique among themes.
- Theme file ≤ 1 MB, `.md` ≤ 64 KB, each picture ≤ 2 MB, at most 8 previews.
- Only `https://` links are shown as links; text from the `.md` is never inserted as HTML.
- Everything for one theme stays in its folder: `<name>.json`, `<name>.md`, `<name>.icon.png`, `<name>.preview1.png` …. Other files are ignored by the Studio itself – only `*.json` files are loaded as themes. A `.json` file placed directly in `themes/` still works, but a folder is the recommended layout. Importing a theme in the Studio makes its folder for you.

## See it before you push

```
node scripts/build-addons.js --out dist-web/addons
```

prints a warning for anything it had to skip and writes the catalogue and the drawn previews to `dist-web/addons/`.
