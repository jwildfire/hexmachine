# Hex Machine

A gallery and an asset library of pixel-art Orange, a ginger cat. It holds characters, hexes (stickers), banners (headers and footers) and scenes, plus picture backgrounds. Everything is a plain file, so any page or game can read it.

Site: https://jwildfire.github.io/hexmachine/

## The kinds of picture

| Kind | What it is |
|---|---|
| Character | A figure that can act: Orange, a frog, a robot and others. Poses, walk cycles and scene pieces. |
| Hex | A sticker: a picture in a hexagon frame. |
| Banner | A header or a footer: a wide strip of art for the top or bottom of a page. |
| Scene | A small animated picture, as a GIF or a sprite sheet. |

Backgrounds are separate: picture backgrounds (tiles and covers, light and dark) and background recipes.

## What a character is

- A character owns clips. A prop (a ball of yarn, a fish, a menorah) has clips the same way, but it is not someone who acts.
- A clip is one state, one look and one scale. It points at one picture.
- State: what the character is doing, such as `sit`, `walk`, `wave` or `sleep`. Every state name comes from one shared list at the top of `characters-v1.json`.
- Look: how the character is dressed or drawn. `plain` is the look every state has. Others include `chef`, `wizard` and `thanks`. For the `face` state, the look is the face.
- Scale: `small` is a sprite sheet drawn about 96 pixels tall. `large` is a still picture, 300 by 330 pixels.
- `play`: `still` (one picture), `loop` (a cycle that repeats) or `once` (plays through, then stops).
- `faces`: `right` or `left`, the way the drawing looks. Absent means it faces the viewer or has no direction.
- `travels`: true when a cycle is drawn in place and is meant to be moved across the page while it plays, as a walk is.
- `stride`: how many pixels one cycle carries the character. Only on clips that travel, and only once measured.
- `feet`: a point `[x, y]` inside the picture's cell where the feet touch the ground. Use it to line clips up so a character does not jump when you switch clips.
- `then`: only on a clip that plays once. The state to move to when it ends.
- When you ask for a state and look that does not exist, use the same state in look `plain`.

## The data files

| File | What it is for |
|---|---|
| `catalog-v1.json` | Every picture: file, width, height, bytes, sha256, tags. Also the sprite sheets (cell size, frames, fps) and the skits (short scripted scenes). |
| `characters-v1.json` | The characters, props and clips, and which character appears in which hex, banner or skit. It names the catalog it was built with and that catalog's sha256. |
| `backgrounds-v1.json` | Picture backgrounds and background recipes. A recipe is only numbers, fixed words and colors (an engine word, light and dark colors, speed and density on a relative 0 to 10 scale where 5 is the engine's normal, an optional direction for falling shapes, an optional small pattern). The drawing programs live in the reader, not in the file. Added in v0.4.0. |
| `frames-v1.json` | An index of the frame files, with the bytes and sha256 of each. |
| `skits/<sheet>.frames.json` | Frame data for one sprite sheet, in the layout Aseprite exports: rectangles, durations, tags, and a `feet` slice when the clip has feet. |

Every file starts with the same head: `format`, `version`, `name`, `title`, `home`, `updated`, `credit`, `license`.

About changes:
- The `-v1` in a file name is the shape of the file, not the release.
- The validators for the v1 files refuse fields they do not know, so a reader can rely on the shape.
- A change that would break a reader ships as a new `-v2` file beside the `-v1` file, which keeps its shape. There is no `-v2` file today.
- A release may add entries, and may add words to the lists a file carries in itself (the `states` list, the `engines` list). Read those lists from the file; do not copy them into your code.

## Folders

| Folder | What is in it |
|---|---|
| `sprites/` | Large still pictures of characters and poses. |
| `stickers/` | Hexes. |
| `gifs/` | Animated scenes as GIFs. |
| `headers/` | Header and footer banners. |
| `skits/` | Sprite sheets (PNG), and the frame data next to them. |
| `backgrounds/` | Background pictures (added in v0.4.0). |
| `contract/` | Schemas, sample files and the validators. |
| `aseprite/` | A script that builds Aseprite files from the catalog. |
| `vendor/` | Fixed copies of two things the gallery pages use: the rainbow hex theme and weirdmode. Each has its license or a note beside it. |

Path rule: every file named in a data file is one folder from the fixed list `sprites`, `stickers`, `gifs`, `headers`, `skits` (and `backgrounds` for background pictures), then a slash, then a bare lower-case file name. No second folder, no `..`, no backslash. Sprite sheets are always in `skits/`.

## Use it from a web page

1. Fetch `catalog-v1.json` and `characters-v1.json`.
2. Optional: check a picture against its `sha256` (`crypto.subtle.digest`).
3. To play a clip, look up the sheet in the catalog and draw one cell at a time: `cellWidth`, `cellHeight`, `frames`, `fps`. A still uses the asset's `width` and `height`.
4. Anchor the drawing at the clip's `feet` point if it has one.
5. Never put names or text from the files into a page as markup. Use `textContent`.

Example: play one clip on a canvas by character id and state.

```js
async function play(canvas, characterId, state) {
  const get = (u) => fetch(u).then((r) => r.json());
  const [cat, chars] = await Promise.all([get("catalog-v1.json"), get("characters-v1.json")]);
  const owner = [...chars.characters, ...chars.props].find((o) => o.id === characterId);
  const clip = owner && owner.clips.find((c) => c.state === state && c.look === "plain" && c.sheet);
  const sheet = clip && cat.sheets.find((s) => s.id === clip.sheet);
  const f = sheet && sheet.file;
  // only a sheet picture in skits/: a bare name (letter or digit first, 64 characters at most), ending .png, no ".."
  if (typeof f !== "string" || f.includes("..") || !f.endsWith(".png") || !/^skits\/[a-z0-9][a-z0-9._-]{0,63}$/.test(f)) return;
  const img = new Image();
  img.src = sheet.file;
  await img.decode();
  canvas.width = sheet.cellWidth;
  canvas.height = sheet.cellHeight;
  const g = canvas.getContext("2d");
  g.imageSmoothingEnabled = false;
  let n = 0;
  setInterval(() => {
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, n * sheet.cellWidth, 0, sheet.cellWidth, sheet.cellHeight, 0, 0, sheet.cellWidth, sheet.cellHeight);
    n = clip.play === "once" ? Math.min(n + 1, sheet.frames - 1) : (n + 1) % sheet.frames;
  }, 1000 / sheet.fps);
}
// play(document.querySelector("canvas"), "orange", "walk");
```

Notes on the example:
- The sheets are one row of cells, left to right, so frame `n` starts at `n * cellWidth`.
- For CSS, scale the canvas with `image-rendering: pixelated` to keep the pixels sharp.
- A clip with `faces: "left"` or `"right"` can be flipped to face the other way.
- A clip with `then` can start the named state when it finishes.

## Use the stage script

`hexmachine-stage.js` is the small script the demos run on. It has no dependencies. It loads the data files, checks every id and file name it reads, and plays characters on a canvas by name and state.

```html
<canvas id="stage"></canvas>
<script src="hexmachine-stage.js"></script>
<script>
  HexStage.load({ backgrounds: true }).then(function (lib) {
    var stage = HexStage.createStage(document.getElementById("stage"), lib, { targetHeight: 360 });
    stage.setBackground("orange-grove");                 // or null for a plain floor
    var cat = stage.add("orange", { scale: "small", x: 200, y: stage.floor.bottom });
    cat.play("sit");
    cat.onclick = function () { cat.moveTo(cat.x + 150, cat.y, { state: "walk", then: "sit" }); };
    stage.start();
  });
</script>
```

- `lib.characters()`, `lib.states(id, scale, look)` and `lib.looks(id, scale)` say what a character can do, read from the files.
- `actor.play(state)`, `actor.setLook(look)`, `actor.face("left")` and `actor.moveTo(x, y, {...})` drive a character. A clip that travels moves at its measured stride.
- `HexStage.readSettings(location.search, spec)` reads settings from a page address and keeps only values on the list you give it.
- The stage stops while the page is hidden, and holds still when the visitor asks for reduced motion.
- The two demos are built this way: the laser pointer chase (`chase.html`, `chase.js`) and the dance party (`party.html`, `party.js`).

## Use it in Aseprite

`aseprite/hexmachine-import.lua` builds one `.aseprite` file per character and prop. Full steps are in `aseprite/README.md`.

- A state becomes a tag, a look becomes a layer, and `feet` becomes a one-pixel slice named `feet`.
- Frame times come from the sheet's fps. A clip that plays once becomes a tag that plays once.
- Run it from File > Scripts, or without a window with `aseprite -b --script-param dir=... --script-param out=... --script aseprite/hexmachine-import.lua`.
- It reads only the two JSON files and the PNGs they name, and writes only `.aseprite` files in the output folder.

## Check your own copy

The validators are in `contract/`. They use only the Python standard library. Exit code 0 means valid, 1 means problems (one line each), 2 means bad usage.

```
python3 -I contract/validate-catalog.py catalog-v1.json --root .
python3 -I contract/validate-characters.py characters-v1.json catalog-v1.json
python3 -I contract/validate-backgrounds.py backgrounds-v1.json --root .
python3 -I contract/validate-frames.py frames-v1.json --root .
```

- `--root` makes the validator open every picture and re-measure its type, size, bytes and sha256.
- The folder you give with `--root` is your own choice. Inside it the validator refuses a picture folder or picture file that is a symbolic link, and it does not test the root folder itself.
- `validate-catalog.py` also accepts `--strict`, which refuses unknown fields in sheets and skits.
- `validate-characters.py` never opens a picture. It checks the characters file against the catalog it names.
- `contract/` also holds a JSON Schema for each file and small sample files (`fixture-*.json`) to test a reader against.

## Versions

Tags (`v0.1.0`, `v0.2.0`, and so on) mean the catalog. `v1` in a file name means the shape of that file. They are separate.

| Release | What it added |
|---|---|
| v0.1.0 | The catalog and the gallery. |
| v0.2.0 | The characters file. |
| v0.2.1 | The contract folder. |
| v0.2.2 | White rim cleaned on every character. |
| v0.3.0 | Orange's small-size sit, stand, wave, sleep, pounce and type; the frog's stand and wave; measured stride; a dance loop for every large costume. |
| v0.4.0 | Backgrounds. |
| v0.5.0 | The rebuilt site (Library, a page per character, Builder, About, Archive), the stage script and two demos. |
| v0.6.0 | Frame data and the Aseprite script. |
| v0.6.1 | Stricter validators (no symbolic links, no repeated keys, plain errors for broken input) and a site icon. No picture or data file changed. |
| v0.6.2 | A loading caption on the demo stages, four cats to start on a narrow screen, and one more validator refusal. No picture or data file changed. |
| v0.7.0 | Two new moves for Orange: reach (he sits and stretches a paw out to press a button) and a small dance loop in the same pixel style as his sit and walk. |
| v0.8.0 | A Christmas and winter pack: 12 scenes, 3 banners, 10 backdrops (one with a drifting sleigh), 8 patterns and 13 background recipes. Scenes, banners and pictures are tagged `holiday`; the recipes are tagged `seasonal`. |
| v1.0.0 | Version 1. The same files as v0.8.0: no picture and no data file changed. The four data files keep their `-v1` shape, and a change that would break a reader ships as a new `-v2` file beside the old one. |
| v1.0.1 | A GitHub icon at the right end of every page's header, linking to this repository. No picture and no data file changed. |
| v1.0.2 | The site's fixed copy of weird mode moves from 0.16.2 to 1.0.0. No picture and no data file changed. |

## License and credit

- License: MIT, for the code and the pictures, as the `license` field in each data file says. See `LICENSE`.
- The copies in `vendor/` are not part of that: each keeps its own terms, given in the file beside it.
- Credit line in every data file: "Orange the cat, from the Hex Machine".
- Orange is a real cat. He was not consulted.
