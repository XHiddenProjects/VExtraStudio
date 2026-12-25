# Block demo clips

## Recording in the real editor (4.9.17)

`editor-build.js` is now the way the clips are made. It opens the real block editor (the same `VX.GameEditor` the app uses), searches each block in the palette with the real mouse and keyboard, drops it on the canvas, types its settings into the *Block settings* panel, ticks optional ports, drags the wires, then opens the *Play* tab and runs the scripted input. Subtitles are burned into the video (and written as `<id>.vtt`). Helper blocks that only make the result visible (counter, burst, label) are added without clicking and the subtitle says so.

```
cd renderer && python3 -m http.server 8801 &
SHARD=0/2 node tools/block-demos/editor-build.js &      # two workers; each takes about 1 minute per clip
SHARD=1/2 node tools/block-demos/editor-build.js
node tools/block-demos/editor-build.js keyboard timer    # only some blocks
```
Set `FORCE=1` to re-record clips that already have an editor recording, `CLIP_W` for the output width. `build.js` (the older diagram wrapper) is kept for reference.


One short clip per block, shown in Docs → Blocks. Each clip = the block's wiring + the real game running it + a one-line caption.

    node scripts/dev-server.js &            # the editor must be reachable on :5173
    node tools/block-demos/build.js         # all blocks   (or: build.js keyboard timer …)
    node tools/block-demos/build.js --manifest   # rewrite renderer/docs/clips/manifest.js

Needs Playwright (set `PW=/path/to/playwright` if it is not in `/opt/npm-tools`) and `ffmpeg`. Recipes live in `recipes-*.js` (`def(id, caption, graphFn, options)`); `core.js` builds the tiny game. A new block without a recipe simply has no clip.
