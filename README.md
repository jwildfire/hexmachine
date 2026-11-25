# Orange Hex Machine

A one-page toy that mixes stickers and figures of Orange, a ginger cat.

**Try it: https://jwildfire.github.io/ohm/**

Everything is drawn in your browser from one cutout picture. There is no server, no
build step, no library and no network call.

## What it does

- **Surprise me** mixes a new sticker: a background, something on his head, something on
  his eyes, a prop, something round his neck, a border and a pose. Click the picture for
  another.
- **Three styles.** *Sticker* uses the cutout photo. *Pixel art* draws Orange from scratch on
  a small grid, in six poses. *Cartoon* draws a whole-body Orange from shapes, in eight poses.
  The pixel and cartoon ones can dance.
- **Characters** (pixel and cartoon): astronaut, chef, point guard, wizard, hacker, pirate,
  detective, caped hero, doctor, king and disc golfer.
- **Faces** (pixel and cartoon): normal, happy, wink, sleepy, surprised, grumpy, tongue out.
- **The frame is optional**: hex, circle, rounded square, or no frame at all. "No frame"
  saves the figure alone on a clear background, ready for a slide.
- **Every sticker gets a name**, such as "Orange the Fearless Fisherman".
- **Words on the sticker**: up to 14 characters of your own.
- **Save PNG** saves the 600 × 680 sticker. If the button does nothing, right-click (or
  press and hold) the picture and save it.
- **Keep** remembers a recipe on this device, using the browser's own storage.
- **Orange of the day**: add `#daily` to the address. The date on your device picks the
  sticker, so it is the same all day and changes at midnight. A star keeps it.

## Run it yourself

Download the files and open `index.html`. That is all.

| File | What it is |
|---|---|
| `index.html` | The page and its styles. |
| `hex.js` | All the drawing and the controls. |
| `cat.js` | The cutout picture as text inside a script, so the page can read its own canvas even where files cannot be fetched. |
| `orange-cutout.png` | The same picture as a file. |

## Use your own cat

Replace `orange-cutout.png` with a cutout of your own (a transparent PNG about 355 × 360
works without changes), then rebuild `cat.js`:

```bash
{ printf 'window.ORANGE_CUTOUT="data:image/png;base64,'; base64 -i orange-cutout.png | tr -d '\n'; printf '";\n'; } > cat.js
```

Hats and glasses are placed for Orange's face, which tilts about 26 degrees. For a
different picture, adjust `HEAD` near the top of the "things drawn on Orange" section of
`hex.js`.

## Put it inside another page

The machine works in a frame, including a sandboxed one that only allows scripts. In a
frame it cannot always store things, so it tells the page that frames it instead.

Messages it sends to its parent with `postMessage`:

| `type` | When | Fields |
|---|---|---|
| `orange-hex-ready` | The picture has loaded and the page is drawn. | none |
| `orange-hex-star` | The star is pressed in the daily view. | `starred`, `day` (`YYYY-MM-DD`), `name`, `recipe` (a small object that redraws it), `png` (a `data:image/png` address when starred, otherwise null) |

Messages the parent may send in:

```js
// show which days are already starred
frame.contentWindow.postMessage({ type: "orange-hex-starred", days: ["2026-11-24"] }, "*");
// make a pixel-art or cartoon Orange dance for 1 to 8 seconds
frame.contentWindow.postMessage({ type: "orange-hex-dance", seconds: 4 }, "*");
```

If you keep what the machine sends, treat it as data: check `type`, check `day` against
`^\d{4}-\d{2}-\d{2}$`, and check that `png` starts with `data:image/png;base64,`.

## Licence

MIT, for the code and the picture of Orange. See [LICENSE](LICENSE).

Orange is a real cat. He was not consulted.
