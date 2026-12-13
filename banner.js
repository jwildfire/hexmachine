/* Orange banners: wide header pictures of Orange and friends in a pixel scene.
   One self-contained module. No libraries, no network beyond this folder's sprites/.
   window.orangeBanner = { options(), random(seed), normalize(recipe), draw(recipe, {width, height, scale}), mount(element, recipe) }
   A recipe is plain JSON (see README.md, "Banners"). The same recipe always draws the same still. */
(function () {
  "use strict";
  if (window.orangeBanner) return;
  var script = document.currentScript;
  var BASE = script && script.src ? script.src.replace(/[^\/]*([?#].*)?$/, "") : "";
  var SPRITE_DIR = BASE + "sprites/";
  var INK = "#2a1a0f";

  // ---------- small helpers ----------
  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seedOf(v) { return typeof v === "number" && isFinite(v) ? (v >>> 0) : hash(v === undefined || v === null ? "" : v); }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  function rint(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
  function hex2rgb(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgb2hex(c) { return "#" + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function canvas(w, h) { var c = document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }

  // ---------- the figures (from sprites/figures.json: label, bbox x0 y0 x1 y1, feet line; all in the 300 x 330 picture) ----------
  var SPR = {
    "pose-sit": ["Sitting", 78, 82, 222, 287, 287], "pose-stand": ["Standing", 67, 51, 209, 285, 285], "pose-wave": ["Waving", 79, 80, 220, 287, 287],
    "pose-cheer": ["Cheering", 66, 82, 235, 285, 285], "pose-loaf": ["Loaf", 59, 157, 239, 287, 287], "pose-sleep": ["Asleep", 55, 173, 244, 286, 286],
    "pose-peek": ["Peeking", 49, 184, 251, 289, 289], "pose-run": ["Jumping", 26, 104, 263, 265, 265],
    "char-astronaut": ["Astronaut", 77, 64, 225, 287, 287], "char-chef": ["Chef", 77, 44, 255, 287, 287], "char-pointguard": ["Point guard", 77, 82, 222, 287, 287],
    "char-wizard": ["Wizard", 77, 40, 258, 287, 287], "char-hacker": ["Hacker", 77, 79, 247, 287, 287], "char-pirate": ["Pirate", 77, 58, 260, 287, 287],
    "char-detective": ["Detective", 77, 67, 263, 287, 287], "char-hero": ["Caped hero", 44, 82, 242, 287, 287], "char-doctor": ["Doctor", 77, 82, 253, 287, 287],
    "char-king": ["King", 47, 59, 254, 288, 287], "char-discgolfer": ["Disc golfer", 77, 75, 261, 291, 287], "char-santa": ["Santa", 77, 63, 252, 287, 287],
    "char-birthday": ["Birthday", 77, 41, 247, 287, 287],
    "char-elf": ["Elf", 77, 52, 222, 287, 287], "char-reindeer": ["Reindeer", 77, 44, 228, 287, 287], "char-winter": ["Winter", 77, 54, 222, 287, 287],
    "char-newyear": ["New year", 77, 38, 249, 287, 287],
    "face-normal": ["Normal", 78, 82, 222, 287, 287], "face-happy": ["Happy", 77, 82, 222, 287, 287], "face-wink": ["Wink", 77, 82, 222, 287, 287],
    "face-sleepy": ["Sleepy", 77, 81, 222, 287, 287], "face-surprised": ["Surprised", 77, 81, 222, 287, 287], "face-grumpy": ["Grumpy", 77, 82, 222, 287, 287],
    "face-tongue": ["Tongue out", 78, 82, 222, 287, 287], "face-heart": ["Heart eyes", 77, 82, 222, 287, 287]
  };
  var SPRNAMES = Object.keys(SPR);
  var LIFT = { "pose-run": 0.07 };      // jumping: feet off the ground, as a share of the banner height

  // ---------- scenes, palettes, touches ----------
  var SCENES = [
    ["night", "Starry night"], ["sunburst", "Sunburst"], ["rooftops", "City rooftops"], ["snowhill", "Snowy hill, fairy lights"],
    ["den", "Hacker den"], ["meadow", "Sunny meadow"], ["moon", "Moon base"]
  ];
  var SCENE_TOUCHES = {
    night: ["twinkle", "comet", "bob", "drift"], sunburst: ["twinkle", "bob", "drift"], rooftops: ["twinkle", "comet", "bob"],
    snowhill: ["twinkle", "drift", "bob"], den: ["comet", "twinkle", "bob"], meadow: ["drift", "twinkle", "bob"], moon: ["twinkle", "comet", "bob"]
  };
  var SCENE_DEFAULT = { night: ["twinkle", "comet"], sunburst: ["twinkle", "bob"], rooftops: ["twinkle", "comet"], snowhill: ["twinkle", "drift"],
    den: ["comet", "twinkle"], meadow: ["drift", "bob"], moon: ["twinkle", "comet"] };
  var SCENE_DRIFT = { night: "fireflies", sunburst: "confetti", rooftops: "leaves", snowhill: "snow", den: "dust", meadow: "petals", moon: null };
  var TOUCHES = [["twinkle", "Twinkle"], ["drift", "Drifting snow, leaves or petals"], ["bob", "One figure bobs"], ["comet", "Shooting star (blinking cursor in the den)"]];
  var PALETTES = [
    ["scene", "Scene colors", null],
    ["sunset", "Sunset", ["#2b1b3d", "#6b2d5c", "#c4455a", "#f08a4b", "#ffd27a"]],
    ["ocean", "Ocean", ["#0b1d3a", "#1d4e89", "#3b8fc2", "#7bd0e0", "#e6f7f5"]],
    ["handheld", "Handheld green", ["#0f380f", "#306230", "#8bac0f", "#c4d86a"]],
    ["grape", "Grape", ["#1a1033", "#3d2266", "#7a4ac2", "#c79bf2", "#f4e6ff"]],
    ["ink", "Ink", ["#161412", "#4a4540", "#9a948c", "#f2ede4"]]
  ];
  var WORDS = {
    night: ["good night", "sweet dreams", "night shift", "to the stars"], sunburst: ["ship it!", "we did it", "TA-DA", "level up"],
    rooftops: ["up on the roof", "city cat", "night owl crew"], snowhill: ["happy holidays", "let it snow", "warm wishes", "cozy season"],
    den: ["hello, world", "sudo meow", "LGTM", "404: nap not found", "it works on my machine"], meadow: ["hello!", "nice day for it", "touch grass", "spring!"],
    moon: ["one small step", "to the moon", "houston, meow"]
  };
  var THEMED = {
    night: ["char-astronaut", "char-wizard", "pose-sleep", "face-sleepy", "pose-stand", "pose-wave"],
    sunburst: ["pose-cheer", "char-hero", "char-king", "char-birthday", "pose-run", "face-happy"],
    rooftops: ["char-detective", "char-pirate", "pose-peek", "pose-stand", "face-wink", "char-hero"],
    snowhill: ["char-santa", "pose-wave", "face-happy", "pose-cheer", "pose-loaf", "face-heart"],
    den: ["char-hacker", "char-doctor", "face-grumpy", "pose-loaf", "face-surprised", "char-chef"],
    meadow: ["char-discgolfer", "pose-run", "pose-wave", "char-pointguard", "face-tongue", "pose-sit"],
    moon: ["char-astronaut", "pose-cheer", "pose-run", "face-surprised", "char-wizard", "pose-stand"]
  };
  function has(list, id) { return list.some(function (o) { return o[0] === id; }); }

  function options() {
    return {
      scenes: SCENES.map(function (s) { return { id: s[0], label: s[1], touches: SCENE_TOUCHES[s[0]].slice(), defaultTouches: SCENE_DEFAULT[s[0]].slice(), drift: SCENE_DRIFT[s[0]] }; }),
      sprites: SPRNAMES.map(function (n) { return { id: n, label: SPR[n][0], group: { pose: "Pose", char: "Character", face: "Face" }[n.split("-")[0]] }; }),
      palettes: PALETTES.map(function (p) { return { id: p[0], label: p[1] }; }),
      touches: TOUCHES.map(function (t) { return { id: t[0], label: t[1] }; }),
      shapes: [3, 4, 6], wordsAt: ["center", "left", "right"], maxFigures: 4, maxWords: 40
    };
  }

  // A recipe from outside is data: keep only what we know, in range.
  function normalize(rc) {
    rc = rc && typeof rc === "object" ? rc : {};
    var o = {};
    o.v = 1;
    o.scene = has(SCENES, rc.scene) ? rc.scene : "night";
    o.shape = [3, 4, 6].indexOf(Number(rc.shape)) >= 0 ? Number(rc.shape) : (Number(rc.shape) >= 2 && Number(rc.shape) <= 8 ? Number(rc.shape) : 4);
    o.figures = (Array.isArray(rc.figures) ? rc.figures : []).slice(0, 4).map(function (f) {
      f = f && typeof f === "object" ? f : { sprite: f };
      var x = Number(f.x);
      return { sprite: SPR[f.sprite] ? f.sprite : "pose-sit", flip: !!f.flip, x: f.x === null || f.x === undefined || f.x === "" || !isFinite(x) ? null : Math.max(0, Math.min(1, x)) };
    });
    o.words = String(rc.words === undefined || rc.words === null ? "" : rc.words).replace(/\s+/g, " ").trim().slice(0, 40);
    o.wordsAt = ["center", "left", "right"].indexOf(rc.wordsAt) >= 0 ? rc.wordsAt : "center";
    o.palette = has(PALETTES, rc.palette) ? rc.palette : "scene";
    o.background = rc.background !== false;
    var allowed = SCENE_TOUCHES[o.scene];
    o.touches = Array.isArray(rc.touches) ? rc.touches.filter(function (t, i, a) { return allowed.indexOf(t) >= 0 && a.indexOf(t) === i; }) : SCENE_DEFAULT[o.scene].slice();
    o.seed = seedOf(rc.seed === undefined ? 1 : rc.seed);
    return o;
  }

  function random(seed) {
    var s = seedOf(seed === undefined || seed === null ? Math.floor(Math.random() * 4294967296) : seed);
    var r = rng(s ^ 0x5bd1e995);
    var scene = pick(r, SCENES)[0];
    var n = pick(r, [1, 2, 2, 3, 3, 4]);
    var figs = [], used = {};
    for (var i = 0; i < n; i++) {
      var name = r() < 0.65 ? pick(r, THEMED[scene]) : pick(r, SPRNAMES), tries = 0;
      while (used[name] && tries++ < 8) name = r() < 0.5 ? pick(r, THEMED[scene]) : pick(r, SPRNAMES);
      used[name] = 1;
      figs.push({ sprite: name, flip: r() < 0.4, x: null });
    }
    var touches = SCENE_DEFAULT[scene].slice();
    if (r() < 0.5 && touches.indexOf("bob") < 0) touches.push("bob");
    return normalize({
      scene: scene, shape: 4, figures: figs,
      words: r() < 0.8 ? pick(r, WORDS[scene]) : "", wordsAt: pick(r, ["center", "center", "left", "right"]),
      palette: r() < 0.75 ? "scene" : pick(r, PALETTES)[0], background: true, touches: touches, seed: s
    });
  }

  // ---------- pixel font (5 x 7, drawn here; lower case is shown as capitals) ----------
  var GL = {
    A: ".###.|#...#|#...#|#####|#...#|#...#|#...#", B: "####.|#...#|#...#|####.|#...#|#...#|####.", C: ".###.|#...#|#....|#....|#....|#...#|.###.",
    D: "####.|#...#|#...#|#...#|#...#|#...#|####.", E: "#####|#....|#....|####.|#....|#....|#####", F: "#####|#....|#....|####.|#....|#....|#....",
    G: ".###.|#...#|#....|#.###|#...#|#...#|.####", H: "#...#|#...#|#...#|#####|#...#|#...#|#...#", I: "###|.#.|.#.|.#.|.#.|.#.|###",
    J: "..###|...#.|...#.|...#.|...#.|#..#.|.##..", K: "#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#", L: "#....|#....|#....|#....|#....|#....|#####",
    M: "#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#", N: "#...#|#...#|##..#|#.#.#|#..##|#...#|#...#", O: ".###.|#...#|#...#|#...#|#...#|#...#|.###.",
    P: "####.|#...#|#...#|####.|#....|#....|#....", Q: ".###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#", R: "####.|#...#|#...#|####.|#.#..|#..#.|#...#",
    S: ".####|#....|#....|.###.|....#|....#|####.", T: "#####|..#..|..#..|..#..|..#..|..#..|..#..", U: "#...#|#...#|#...#|#...#|#...#|#...#|.###.",
    V: "#...#|#...#|#...#|#...#|#...#|.#.#.|..#..", W: "#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.", X: "#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#",
    Y: "#...#|#...#|.#.#.|..#..|..#..|..#..|..#..", Z: "#####|....#|...#.|..#..|.#...|#....|#####",
    "0": ".###.|#...#|#..##|#.#.#|##..#|#...#|.###.", "1": ".#.|##.|.#.|.#.|.#.|.#.|###", "2": ".###.|#...#|....#|...#.|..#..|.#...|#####",
    "3": "####.|....#|....#|.###.|....#|....#|####.", "4": "...#.|..##.|.#.#.|#..#.|#####|...#.|...#.", "5": "#####|#....|####.|....#|....#|#...#|.###.",
    "6": "..##.|.#...|#....|####.|#...#|#...#|.###.", "7": "#####|....#|...#.|..#..|.#...|.#...|.#...", "8": ".###.|#...#|#...#|.###.|#...#|#...#|.###.",
    "9": ".###.|#...#|#...#|.####|....#|...#.|.##..",
    "!": "#|#|#|#|#|.|#", "?": ".###.|#...#|....#|...#.|..#..|.....|..#..", ".": ".|.|.|.|.|.|#", ",": "..|..|..|..|.#|.#|#.", "'": "#|#|.|.|.|.|.",
    "\"": "#.#|#.#|...|...|...|...|...", "-": "...|...|...|###|...|...|...", ":": ".|#|.|.|.|#|.", ";": "..|.#|..|..|..|.#|#.",
    "/": "....#|....#|...#.|..#..|.#...|#....|#....", "&": ".##..|#..#.|#.#..|.#...|#.#.#|#..#.|.##.#", "+": ".....|..#..|..#..|#####|..#..|..#..|.....",
    "=": "....|....|####|....|####|....|....", "(": "..#|.#.|#..|#..|#..|.#.|..#", ")": "#..|.#.|..#|..#|..#|.#.|#..",
    "#": ".#.#.|.#.#.|#####|.#.#.|#####|.#.#.|.#.#.", "@": ".###.|#...#|#.###|#.#.#|#.##.|#....|.###.", "*": ".....|#.#.#|.###.|#####|.###.|#.#.#|.....",
    "%": "##..#|##..#|...#.|..#..|.#...|#..##|#..##", "<": "...#|..#.|.#..|#...|.#..|..#.|...#", ">": "#...|.#..|..#.|...#|..#.|.#..|#...",
    "_": "....|....|....|....|....|....|####", "$": "..#..|.####|#.#..|.###.|..#.#|####.|..#..", "~": ".....|.....|.#...|#.#.#|...#.|.....|.....",
    "♥": ".....|.#.#.|#####|#####|.###.|..#..|.....", "★": "..#..|..#..|#####|.###.|.#.#.|#...#|.....", " ": "...|...|...|...|...|...|..."
  };
  Object.keys(GL).forEach(function (k) { GL[k] = GL[k].split("|"); });
  function glyph(ch) { var u = ch.toUpperCase(); return GL[u] || GL[ch] || GL["?"]; }
  function textWidth(s, ts) { var w = 0; for (var i = 0; i < s.length; i++) w += (glyph(s[i])[0].length + 1) * ts; return Math.max(0, w - ts); }
  function wrap(text, maxW, ts, maxLines) {
    var words = text.split(" "), lines = [], cur = "";
    for (var i = 0; i < words.length; i++) {
      var w = words[i], next = cur ? cur + " " + w : w;
      if (textWidth(next, ts) <= maxW) { cur = next; continue; }
      if (cur) lines.push(cur);
      cur = w;
      while (textWidth(cur, ts) > maxW && cur.length > 1) {      // a word wider than the box: break it
        var k = cur.length; while (k > 1 && textWidth(cur.slice(0, k), ts) > maxW) k--;
        lines.push(cur.slice(0, k)); cur = cur.slice(k);
      }
    }
    if (cur) lines.push(cur);
    return lines.length <= maxLines ? lines : null;
  }
  // Words with a 1-pixel dark outline and a drop shadow, so they read on every scene.
  function textLayer(lines, ts, fill, ink) {
    var lh = 7 * ts + ts + 1, w = 0;
    lines.forEach(function (l) { w = Math.max(w, textWidth(l, ts)); });
    var c = canvas(w + 2, lines.length * lh - ts - 1 + 3), x = c.getContext("2d");
    for (var pass = 0; pass < 2; pass++) {
      x.fillStyle = pass ? fill : ink;
      lines.forEach(function (l, li) {
        var px = 1 + Math.floor((w - textWidth(l, ts)) / 2), py = 1 + li * lh;
        for (var i = 0; i < l.length; i++) {
          var g = glyph(l[i]);
          for (var gy = 0; gy < 7; gy++) for (var gx = 0; gx < g[gy].length; gx++) if (g[gy][gx] === "#") {
            if (pass) x.fillRect(px + gx * ts, py + gy * ts, ts, ts); else x.fillRect(px + gx * ts - 1, py + gy * ts - 1, ts + 2, ts + 3);
          }
          px += (g[0].length + 1) * ts;
        }
      });
    }
    return c;
  }

  // ---------- sprites: loaded on demand, shrunk to the banner's pixel size with hard edges ----------
  var mode = null, imgs = {}, shrunk = {};
  function readable() {
    if (!mode) mode = new Promise(function (ok) {
      var probe = new Image();
      probe.onload = function () { try { var t = canvas(1, 1), x = t.getContext("2d"); x.drawImage(probe, 0, 0); x.getImageData(0, 0, 1, 1); ok("png"); } catch (e) { ok("data"); } };
      probe.onerror = function () { ok("data"); };
      probe.src = SPRITE_DIR + "pose-sit.png";
    });
    return mode;
  }
  var dataP = null;
  function spriteData() {
    if (!dataP) dataP = new Promise(function (ok) {
      if (window.ORANGE_SPRITES) return ok(window.ORANGE_SPRITES);
      var sc = document.createElement("script"); sc.src = SPRITE_DIR + "sprites.js";
      sc.onload = function () { var d = window.ORANGE_SPRITES || {}; ok(d); };
      sc.onerror = function () { ok({}); };
      document.head.appendChild(sc);
    });
    return dataP;
  }
  function loadSprite(name) {
    if (!imgs[name]) imgs[name] = readable().then(function (m) {
      return (m === "png" ? Promise.resolve(SPRITE_DIR + name + ".png") : spriteData().then(function (d) { return d[name + ".png"] || ""; })).then(function (src) {
        return new Promise(function (ok) { if (!src) return ok(null); var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { ok(null); }; im.src = src; });
      });
    });
    return imgs[name];
  }
  function shrink(name, im, s) {
    var key = name + "@" + s.toFixed(4);
    if (shrunk[key]) return shrunk[key];
    var w = Math.round(300 * s), h = Math.round(330 * s), c = canvas(w, h), x = c.getContext("2d");
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    // two steps down keep the outline from breaking up
    var mid = canvas(w * 2, h * 2), mx = mid.getContext("2d"); mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = "high";
    mx.drawImage(im, 0, 0, w * 2, h * 2); x.drawImage(mid, 0, 0, w, h);
    try {
      var d = x.getImageData(0, 0, w, h), p = d.data, a = new Uint8Array(w * h), i;
      for (i = 0; i < w * h; i++) a[i] = p[i * 4 + 3] >= 110 ? 1 : 0;
      for (i = 0; i < w * h; i++) {
        if (!a[i]) { p[i * 4 + 3] = 0; continue; }
        p[i * 4 + 3] = 255;
        var xx = i % w, yy = (i / w) | 0;
        var edge = xx === 0 || yy === 0 || xx === w - 1 || yy === h - 1 || !a[i - 1] || !a[i + 1] || !a[i - w] || !a[i + w];
        if (edge) { p[i * 4] = p[i * 4] * 0.45 + 42 * 0.55; p[i * 4 + 1] = p[i * 4 + 1] * 0.45 + 26 * 0.55; p[i * 4 + 2] = p[i * 4 + 2] * 0.45 + 15 * 0.55; }
      }
      x.putImageData(d, 0, 0);
    } catch (e) { /* unreadable picture: keep the soft one */ }
    shrunk[key] = c;
    return c;
  }

  // ---------- palettes ----------
  function palMap(id) {
    var p = PALETTES.filter(function (q) { return q[0] === id; })[0], stops = p && p[2] ? p[2].map(hex2rgb) : null;
    if (!stops) return null;
    var n = stops.length;
    return function (r, g, b) {
      var l = (0.299 * r + 0.587 * g + 0.114 * b) / 255, pos = Math.round(l * (n - 1) * 2) / 2, i = Math.floor(pos), f = pos - i;
      return i >= n - 1 ? stops[n - 1] : mix(stops[i], stops[i + 1], f);
    };
  }
  function mapper(id) {
    var m = palMap(id), memo = {};
    return function (hexc) { if (!m) return hexc; if (memo[hexc]) return memo[hexc]; var c = hex2rgb(hexc); return (memo[hexc] = rgb2hex(m(c[0], c[1], c[2]))); };
  }
  function textColors(id) { var p = PALETTES.filter(function (q) { return q[0] === id; })[0]; return p && p[2] ? { fill: p[2][p[2].length - 1], ink: p[2][0] } : { fill: "#fff4dc", ink: INK }; }

  // ---------- scene painting helpers (whole pixels only) ----------
  function P(x) {
    return {
      rect: function (a, b, w, h, c) { x.fillStyle = c; x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); },
      disc: function (cx, cy, r, c) { x.fillStyle = c; cx = Math.round(cx); cy = Math.round(cy); for (var dy = -r; dy <= r; dy++) { var hw = Math.floor(Math.sqrt(r * r - dy * dy) + 0.35); x.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1); } },
      ridge: function (W, fn, bottom, c) { x.fillStyle = c; for (var i = 0; i < W; i++) { var y = Math.round(fn(i)); x.fillRect(i, y, 1, bottom - y); } },
      grad: function (x0, y0, w, h, cols) {            // banded vertical gradient with a dithered seam between bands
        if (w <= 0 || h <= 0) return;
        var d = x.createImageData(w, h), p = d.data, cs = cols.map(hex2rgb), n = cs.length, bands = Math.max(2, Math.min(9, Math.round(h / 9)));
        for (var j = 0; j < h; j++) {
          var t = j / Math.max(1, h - 1) * bands, band = Math.floor(t), frac = t - band;
          for (var i = 0; i < w; i++) {
            var b2 = band + (frac > 0.75 && ((i + j) & 1) ? 1 : 0) + (frac > 0.88 ? 1 : 0) - (frac > 0.88 && ((i + j) & 1) ? 1 : 0);
            var u = Math.min(1, b2 / bands) * (n - 1), k = Math.min(n - 2, Math.floor(u)), c = mix(cs[k], cs[k + 1], u - k), o = (j * w + i) * 4;
            p[o] = c[0]; p[o + 1] = c[1]; p[o + 2] = c[2]; p[o + 3] = 255;
          }
        }
        x.putImageData(d, x0, y0);
      }
    };
  }
  function hills(r, W, base, amp, freq) {
    var a = r() * 6.28, b = r() * 6.28, f1 = freq * (0.8 + r() * 0.4), f2 = freq * 2.3;
    return function (i) { return base - amp * (0.6 * Math.sin(i * f1 + a) + 0.4 * Math.sin(i * f2 + b)) - amp * 0.2; };
  }
  function star4(p, x, y, c, big) { p.rect(x, y, 1, 1, c); if (big) { p.rect(x - 1, y, 3, 1, c); p.rect(x, y - 1, 1, 3, c); } }

  // Each scene paints its still layer and says where the ground is and what moves.
  // info: { ground, twinkles: [{x, y, w, h, on, off, per, ph}], drift: kind, cursor: {x, y, c} }
  var PAINT = {
    night: function (x, W, H, r) {
      var p = P(x), G = Math.round(H * 0.9), info = { ground: G, twinkles: [], drift: "fireflies" };
      p.grad(0, 0, W, G, ["#0a0e2a", "#1a2154", "#36407e"]);
      var n = Math.round(W * G / 140);
      for (var i = 0; i < n; i++) {
        var sx = rint(r, 0, W - 1), sy = rint(r, 0, Math.round(G * 0.72)), c = pick(r, ["#ffffff", "#fff2c0", "#b8d0ff", "#8090c0"]), big = r() < 0.06;
        star4(p, sx, sy, c, big);
        if (r() < 0.45 || big) info.twinkles.push({ x: sx, y: sy, w: 1, h: 1, on: c, off: "#2a3268", per: 1.2 + r() * 2.5, ph: r() });
      }
      var mx = r() < 0.5 ? Math.round(W * 0.12) : Math.round(W * 0.88), my = Math.round(H * 0.2), mr = Math.max(5, Math.round(H * 0.09));
      p.disc(mx, my, mr + 2, "#2c3570"); p.disc(mx, my, mr, "#f4ebc8"); p.disc(mx - Math.round(mr * 0.3), my - Math.round(mr * 0.2), Math.max(1, Math.round(mr * 0.25)), "#ddd0a6");
      p.disc(mx + Math.round(mr * 0.35), my + Math.round(mr * 0.3), Math.max(1, Math.round(mr * 0.18)), "#ddd0a6");
      p.ridge(W, hills(r, W, G - H * 0.1, H * 0.07, 0.02), G, "#151b42");
      p.ridge(W, hills(r, W, G - H * 0.03, H * 0.03, 0.05), G, "#1d2850");
      p.rect(0, G, W, H - G, "#20304a"); p.rect(0, G, W, 1, "#33496a");
      for (i = 0; i < W; i += rint(r, 3, 7)) p.rect(i, G - 1, 1, 1, "#33496a");
      return info;
    },
    sunburst: function (x, W, H, r) {
      var p = P(x), G = Math.round(H * 0.9), info = { ground: G, twinkles: [], drift: "confetti" };
      var cx = W / 2, cy = G + H * 0.1, d = x.createImageData(W, G), q = d.data, A = hex2rgb("#f39a2b"), B = hex2rgb("#f8c24a"), C = hex2rgb("#ffe39a"), rays = 28, rot = r() * 6.28;
      for (var j = 0; j < G; j++) for (var i = 0; i < W; i++) {
        var dx = i - cx, dy = j - cy, ang = Math.atan2(dy, dx) + rot, k = Math.floor(((ang / 6.2832) % 1 + 1) % 1 * rays), dist = Math.sqrt(dx * dx + dy * dy);
        var c = dist < H * 0.34 ? C : (k & 1 ? A : B), o = (j * W + i) * 4; q[o] = c[0]; q[o + 1] = c[1]; q[o + 2] = c[2]; q[o + 3] = 255;
      }
      x.putImageData(d, 0, 0);
      p.rect(0, G, W, H - G, "#b0502a"); p.rect(0, G, W, 1, "#e07a3a");
      for (var t = 0; t < W; t += 8) p.rect(t + ((t / 8) & 1) * 4, G + 2, 4, 1, "#c9663a");
      var n = Math.round(W / 22);
      for (i = 0; i < n; i++) {
        var sx = rint(r, 3, W - 4), sy = rint(r, 3, Math.round(G * 0.6)), big = r() < 0.5;
        info.twinkles.push({ x: sx, y: sy, w: 1, h: 1, on: "#ffffff", off: null, per: 0.9 + r() * 1.6, ph: r(), duty: 0.6, plus: big });
      }
      return info;
    },
    rooftops: function (x, W, H, r) {
      var p = P(x), G = Math.round(H * 0.88), info = { ground: G, twinkles: [], drift: "leaves" };
      p.grad(0, 0, W, G, ["#2a1a4a", "#6a3570", "#d0607a", "#f5a05e"]);
      var sx = Math.round(W * (0.25 + r() * 0.5)); p.disc(sx, Math.round(G * 0.78), Math.round(H * 0.16), "#ffd27a");
      for (var i = 0; i < W / 40; i++) star4(p, rint(r, 0, W), rint(r, 0, Math.round(H * 0.25)), "#f4d8ff", false);
      // far row, then near row of buildings
      [["#4a2a5e", 0.55, 0.25, "#ffcf7a", 0.25], ["#2e1a3e", 0.4, 0.12, "#ffd98a", 0.35]].forEach(function (row) {
        var bx = -rint(r, 0, 10);
        while (bx < W) {
          var bw = rint(r, 16, 34), bh = Math.round(H * (row[2] + r() * row[1])), top = G - bh;
          p.rect(bx, top, bw, bh, row[0]);
          if (r() < 0.3) { p.rect(bx + Math.round(bw / 2), top - 5, 1, 5, row[0]); }
          if (r() < 0.25) { p.rect(bx + 3, top - 3, 5, 3, row[0]); }
          for (var wy = top + 3; wy < G - 4; wy += 5) for (var wx = bx + 2; wx < bx + bw - 2; wx += 4) {
            if (r() < row[4]) { p.rect(wx, wy, 2, 2, row[3]); if (r() < 0.35) info.twinkles.push({ x: wx, y: wy, w: 2, h: 2, on: row[3], off: row[0], per: 3 + r() * 5, ph: r(), duty: 0.8 }); }
          }
          bx += bw + rint(r, 0, 3);
        }
      });
      // the roof they stand on
      p.rect(0, G, W, H - G, "#3a2430"); p.rect(0, G, W, 2, "#6a4050"); p.rect(0, G + 2, W, 1, "#2a1822");
      for (var by = G + 4; by < H; by += 3) for (var bx2 = ((by / 3) & 1) * 3; bx2 < W; bx2 += 6) p.rect(bx2, by, 5, 2, "#4a2e3a");
      var ch = rint(r, 0, 1) ? Math.round(W * 0.06) : Math.round(W * 0.92);
      p.rect(ch, G - 14, 8, 14, "#5a3040"); p.rect(ch - 1, G - 15, 10, 2, "#7a4858");
      return info;
    },
    snowhill: function (x, W, H, r) {
      var p = P(x), G = Math.round(H * 0.9), info = { ground: G, twinkles: [], drift: "snow" };
      p.grad(0, 0, W, G, ["#0e1a38", "#1f3866", "#3d5f94"]);
      for (var i = 0; i < W * G / 400; i++) { var a = rint(r, 0, W), b = rint(r, 0, Math.round(G * 0.6)); p.rect(a, b, 1, 1, "#c8d8ff"); if (r() < 0.3) info.twinkles.push({ x: a, y: b, w: 1, h: 1, on: "#c8d8ff", off: "#33507e", per: 2 + r() * 2, ph: r() }); }
      p.ridge(W, hills(r, W, G - H * 0.2, H * 0.08, 0.018), G, "#c6d6ec");
      // pine trees on the far hill
      var tx = rint(r, 0, 20);
      while (tx < W) {
        var th = rint(r, Math.round(H * 0.14), Math.round(H * 0.26)), base = G - rint(r, 2, Math.round(H * 0.08));
        for (var k = 0; k < th; k++) { var hw = Math.round((k / th) * th * 0.32); p.rect(tx - hw, base - th + k, hw * 2 + 1, 1, k % 4 === 0 && k > 2 ? "#e8f0fa" : "#1f4a3a"); }
        p.rect(tx, base, 1, 2, "#3a2a22");
        tx += rint(r, 18, 46);
      }
      p.ridge(W, hills(r, W, G - H * 0.04, H * 0.03, 0.04), G, "#e2ecf8");
      p.rect(0, G, W, H - G, "#f2f7fd"); p.rect(0, G + 3, W, 1, "#d6e2f0");
      // fairy lights: two sagging strings across the top
      var cols = ["#ff5a5a", "#ffd23f", "#5ad17a", "#5ab0ff", "#ff8ad0"], spans = Math.max(2, Math.round(W / 120)), sw = W / spans;
      for (var s = 0; s < spans; s++) {
        var x0 = s * sw, sag = H * 0.12, y0 = Math.round(H * 0.05);
        for (var px = 0; px < sw; px++) { var u = px / sw, yy = Math.round(y0 + sag * 4 * u * (1 - u)); p.rect(x0 + px, yy, 1, 1, "#1a1626"); }
        for (var bpx = 4; bpx < sw - 2; bpx += 9) {
          var uu = bpx / sw, by = Math.round(y0 + sag * 4 * uu * (1 - uu)) + 1, c = cols[(Math.round((x0 + bpx) / 9)) % cols.length];
          p.rect(x0 + bpx, by, 2, 2, c); p.rect(x0 + bpx, by, 1, 1, "#ffffff");
          info.twinkles.push({ x: Math.round(x0 + bpx), y: by, w: 2, h: 2, on: c, off: rgb2hex(mix(hex2rgb(c), [20, 20, 40], 0.55)), per: 1.6, ph: (Math.round((x0 + bpx) / 9) % 2) * 0.5, duty: 0.5 });
        }
      }
      return info;
    },
    den: function (x, W, H, r) {
      var p = P(x), G = Math.round(H * 0.9), info = { ground: G, twinkles: [], drift: "dust" };
      p.rect(0, 0, W, G, "#1a1828");
      for (var i = 0; i < W; i += 24) p.rect(i, 0, 1, G, "#211f32");
      // a window with the night outside, posters
      var wx = Math.round(W * (r() < 0.5 ? 0.08 : 0.78)), ww = Math.round(H * 0.34), wy = Math.round(H * 0.1);
      p.rect(wx - 2, wy - 2, ww + 4, ww + 4, "#3a3048"); p.grad(wx, wy, ww, ww, ["#0b1030", "#263070"]);
      for (i = 0; i < 6; i++) p.rect(wx + rint(r, 1, ww - 2), wy + rint(r, 1, ww - 2), 1, 1, "#ffffff");
      p.rect(wx + Math.round(ww / 2), wy, 1, ww, "#3a3048"); p.rect(wx, wy + Math.round(ww / 2), ww, 1, "#3a3048");
      for (i = 0; i < Math.max(1, Math.round(W / 200)); i++) {
        var px = rint(r, 10, W - 30), tries = 0;
        while (px + 16 > wx - 4 && px < wx + ww + 4 && tries++ < 20) px = rint(r, 10, W - 30);
        var pc = pick(r, ["#e8486a", "#7bafd4", "#8a63d2", "#4caf6a"]);
        p.rect(px, Math.round(H * 0.08), 14, 18, pc); p.rect(px + 2, Math.round(H * 0.08) + 3, 10, 2, "#fff4dc"); p.rect(px + 4, Math.round(H * 0.08) + 8, 6, 6, "#fff4dc");
      }
      // the desk, with screens
      var dt = G - Math.round(H * 0.3);
      p.rect(0, dt, W, 3, "#6a4a32"); p.rect(0, dt + 3, W, 1, "#3a2818"); p.rect(0, dt + 4, W, G - dt - 4, "#2a2030");
      for (i = 12; i < W; i += 70) p.rect(i, dt + 4, 3, G - dt - 4, "#4a3424");
      var mons = Math.max(2, Math.round(W / 110)), cursorSet = false;
      for (var m = 0; m < mons; m++) {
        var mw = Math.round(H * (0.32 + r() * 0.08)), mh = Math.round(mw * 0.66), mx = Math.round((m + 0.5) * W / mons - mw / 2 + rint(r, -8, 8)), my = dt - mh - 4;
        p.rect(mx - 1, my - 1, mw + 2, mh + 2, "#0c0c12"); p.rect(mx, my, mw, mh, "#0a2414");
        p.rect(mx + Math.round(mw / 2) - 1, my + mh + 1, 3, 3, "#0c0c12"); p.rect(mx + Math.round(mw / 2) - 5, dt - 1, 11, 1, "#0c0c12");
        var ly = my + 2, last = null;
        while (ly < my + mh - 3) {
          var ind = rint(r, 0, 3) * 2, len = rint(r, 3, mw - 6 - ind), col = pick(r, ["#3cdc5a", "#3cdc5a", "#8af0a0", "#f0d060", "#60c0ff"]);
          p.rect(mx + 2 + ind, ly, len, 1, col); last = { x: mx + 3 + ind + len, y: ly - 1 };
          ly += 3;
        }
        if (!cursorSet && last) { info.cursor = { x: last.x, y: last.y, w: 2, h: 3, c: "#3cdc5a" }; cursorSet = true; }
      }
      // lamp and a tower with blinking lights
      var lx = Math.round(W * (r() < 0.5 ? 0.04 : 0.9));
      p.rect(lx, dt - 12, 1, 12, "#9a8a70"); p.rect(lx - 4, dt - 15, 9, 3, "#e8c060"); p.rect(lx - 6, dt - 12, 13, 1, "rgba(255,220,140,0.25)");
      var tw = Math.round(W * 0.5) + rint(r, -30, 30);
      for (i = 0; i < 4; i++) { var lc = pick(r, ["#ff4040", "#3cdc5a", "#ffd23f"]); info.twinkles.push({ x: tw + i * 3, y: dt + 6, w: 1, h: 1, on: lc, off: "#2a2030", per: 0.6 + r() * 1.4, ph: r(), duty: 0.6 }); p.rect(tw + i * 3, dt + 6, 1, 1, lc); }
      p.rect(0, G, W, H - G, "#2b2236"); p.rect(0, G, W, 1, "#3e3250");
      for (i = 0; i < W; i += 16) p.rect(i, G + 1, 1, H - G, "#241c2e");
      return info;
    },
    meadow: function (x, W, H, r) {
      var p = P(x), G = Math.round(H * 0.9), info = { ground: G, twinkles: [], drift: "petals" };
      p.grad(0, 0, W, G, ["#4f9fe0", "#8ccbf2", "#cfeeff"]);
      var sx = Math.round(W * (r() < 0.5 ? 0.1 : 0.9)), sy = Math.round(H * 0.18), sr = Math.max(5, Math.round(H * 0.08));
      for (var i = 0; i < 8; i++) { var an = i / 8 * 6.283; for (var k = sr + 3; k < sr + 7; k++) p.rect(sx + Math.round(Math.cos(an) * k), sy + Math.round(Math.sin(an) * k), 1, 1, "#ffe066"); }
      p.disc(sx, sy, sr, "#ffe066"); p.disc(sx - 1, sy - 1, sr - 2, "#fff09a");
      for (i = 0; i < 8; i++) info.twinkles.push({ x: sx + Math.round(Math.cos(i / 8 * 6.283) * (sr + 6)), y: sy + Math.round(Math.sin(i / 8 * 6.283) * (sr + 6)), w: 1, h: 1, on: "#ffe066", off: "#bfe4fa", per: 1.4, ph: (i % 2) * 0.5, duty: 0.5 });
      var nc = Math.max(2, Math.round(W / 110));
      for (i = 0; i < nc; i++) {
        var cx = Math.round((i + 0.3 + r() * 0.4) * W / nc), cy = Math.round(H * (0.1 + r() * 0.2)), cw = rint(r, 3, 5);
        for (var b = 0; b < cw; b++) p.disc(cx + b * 5 - cw * 2, cy + (b % 2 ? -2 : 0), 4 + (b % 2), "#ffffff");
        p.rect(cx - cw * 2 - 4, cy + 3, cw * 5 + 6, 2, "#dbe8f5");
      }
      p.ridge(W, hills(r, W, G - H * 0.15, H * 0.07, 0.02), G, "#7cc46a");
      p.ridge(W, hills(r, W, G - H * 0.05, H * 0.03, 0.035), G, "#5cb054");
      p.rect(0, G, W, H - G, "#4a9a44"); p.rect(0, G, W, 1, "#6cc060");
      for (i = 0; i < W; i += rint(r, 2, 5)) { var gy = G - rint(r, 0, Math.round(H * 0.05)); p.rect(i, gy - 2, 1, 2, "#3a8a3a"); }
      for (i = 0; i < W / 10; i++) { var fx = rint(r, 0, W), fy = rint(r, G - Math.round(H * 0.06), H - 2); p.rect(fx, fy, 1, 1, pick(r, ["#ffffff", "#ffe066", "#ff8ab0", "#c79bf2"])); }
      return info;
    },
    moon: function (x, W, H, r) {
      var p = P(x), G = Math.round(H * 0.88), info = { ground: G, twinkles: [], drift: null };
      p.grad(0, 0, W, G, ["#05040f", "#120c2a", "#22163e"]);
      for (var i = 0; i < Math.max(2, Math.round(W / 160)); i++) {       // soft dithered nebula glows
        var nx = rint(r, 0, W), ny = rint(r, 0, Math.round(G * 0.7)), nr = rint(r, Math.round(H * 0.12), Math.round(H * 0.24)), nc = pick(r, [["#1c1238", "#26184a"], ["#141a3a", "#1c2450"]]);
        for (var yy = -nr; yy <= nr; yy++) for (var xx = -nr * 2; xx <= nr * 2; xx++) {
          var dd = Math.sqrt(xx * xx / 4 + yy * yy) / nr; if (dd > 1) continue;
          if (dd < 0.5 || (dd < 0.8 && ((xx + yy) & 1)) || (dd < 1 && !(xx & 1) && !(yy & 1))) p.rect(nx + xx, ny + yy, 1, 1, dd < 0.45 ? nc[1] : nc[0]);
        }
      }
      for (i = 0; i < W * G / 120; i++) { var sx = rint(r, 0, W), sy = rint(r, 0, G), c = pick(r, ["#ffffff", "#d0d8ff", "#ffe0c0", "#7070a0"]), big = r() < 0.05; star4(p, sx, sy, c, big); if (r() < 0.35 || big) info.twinkles.push({ x: sx, y: sy, w: 1, h: 1, on: c, off: "#1a1236", per: 1 + r() * 2.5, ph: r() }); }
      var ex = Math.round(W * (r() < 0.5 ? 0.14 : 0.84)), ey = Math.round(H * 0.25), er = Math.max(6, Math.round(H * 0.12));
      p.disc(ex, ey, er, "#2a6ac8"); p.disc(ex - 2, ey - 2, Math.round(er * 0.4), "#4caf6a"); p.disc(ex + Math.round(er * 0.4), ey + Math.round(er * 0.3), Math.round(er * 0.3), "#4caf6a"); p.disc(ex - Math.round(er * 0.3), ey + Math.round(er * 0.5), Math.round(er * 0.25), "#e8f0ff");
      var rx = W - ex, ry = Math.round(H * 0.14), rr = Math.max(3, Math.round(H * 0.05));
      p.rect(rx - rr * 2, ry, rr * 4 + 1, 1, "#d8b080"); p.disc(rx, ry, rr, "#e8a060"); p.rect(rx - rr - 2, ry, rr * 2 + 5, 1, "#f0c890");
      p.ridge(W, hills(r, W, G - H * 0.02, H * 0.025, 0.06), H, "#8e8c9e");
      p.rect(0, G + 2, W, H - G - 2, "#7c7a8c");
      for (i = 0; i < W / 30; i++) { var cx = rint(r, 0, W), cy = rint(r, G + 3, H - 3), cw = rint(r, 3, 8); p.rect(cx - cw, cy, cw * 2, 1, "#5e5c6e"); p.rect(cx - cw + 1, cy + 1, cw * 2 - 2, 1, "#a8a6b6"); }
      var fx = Math.round(W * (ex < W / 2 ? 0.9 : 0.08));
      p.rect(fx, G - 22, 1, 22, "#c8c8d0"); p.rect(fx + 1, G - 22, 10, 6, "#e8862a"); p.rect(fx + 1, G - 20, 10, 1, "#ffffff");
      return info;
    }
  };

  // ---------- particles ----------
  var DRIFT = {
    snow: { cols: ["#ffffff", "#e6f0ff", "#ffffff"], per: 5, vy: [5, 11], vx: -1, wob: 1.5, size: 0.2 },
    fireflies: { cols: ["#e8ff7a", "#ffe066"], per: 40, vy: [-1, 1], vx: 1, wob: 3, size: 0, blink: 1, band: 0.45 },
    confetti: { cols: ["#e8486a", "#ffffff", "#5ad17a", "#5ab0ff", "#8a63d2"], per: 12, vy: [7, 13], vx: 0, wob: 2, size: 0.5 },
    leaves: { cols: ["#e8862a", "#c9661b", "#f0b13c", "#a8452a"], per: 28, vy: [5, 9], vx: -5, wob: 3, size: 1 },
    petals: { cols: ["#ffc0d8", "#ffffff", "#ffe066", "#ff9ac0"], per: 22, vy: [3, 6], vx: -6, wob: 2, size: 0.4 },
    dust: { cols: ["#5a5478", "#6a6488"], per: 18, vy: [1, 2], vx: 0.5, wob: 1, size: 0 }
  };
  function particles(kind, W, H, G, r) {
    var d = DRIFT[kind]; if (!d) return [];
    var n = Math.max(4, Math.round(W / d.per)), a = [];
    for (var i = 0; i < n; i++) a.push({ x: r() * W, y: d.band ? G * (1 - d.band) + r() * G * d.band : r() * H, vy: d.vy[0] + r() * (d.vy[1] - d.vy[0]), ph: r() * 6.28, w: 0.6 + r(), c: pick(r, d.cols), s: r() < d.size ? 2 : 1, d: d });
    return a;
  }

  // ---------- layout: where figures stand and where the words go ----------
  function layout(rc, W, H, G, r) {
    var s = H * 0.58 / 205, figs = rc.figures.map(function (f) {
      var t = SPR[f.sprite], x0 = Math.round(t[1] * s), x1 = Math.round(t[3] * s);
      return { f: f, s: s, w: x1 - x0 + 1, x0: x0, x1: x1, top: Math.round(t[2] * s), feet: Math.round(t[5] * s), lift: Math.round((LIFT[f.sprite] || 0) * H) };
    });
    var m = Math.max(4, Math.round(W * 0.03)), n = figs.length, gf = Math.max(2, Math.round(H * 0.03)), gt = Math.max(6, Math.round(H * 0.08));
    var figsW = figs.reduce(function (a, f) { return a + f.w; }, 0) + Math.max(0, n - 1) * gf;
    var text = null, manual = n > 0 && figs.every(function (f) { return f.f.x !== null; });
    function fitText(maxW) {
      var maxH = G - 6;
      for (var ts = H >= 96 ? 2 : 1; ts >= 1; ts--) {
        var lines = wrap(rc.words, Math.max(8, maxW), ts, ts === 2 ? 3 : Math.max(1, Math.floor(maxH / (8 * ts + 1))));
        if (lines && lines.length * (8 * ts + 1) <= maxH) return { lines: lines, ts: ts };
      }
      return { lines: wrap(rc.words, Math.max(8, maxW), 1, 99).slice(0, Math.max(1, Math.floor(maxH / 9))), ts: 1 };
    }
    function textSize(t) { var w = 0; t.lines.forEach(function (l) { w = Math.max(w, textWidth(l, t.ts)); }); return { w: w + 2, h: t.lines.length * (8 * t.ts + 1) - t.ts - 1 + 3 }; }
    if (manual) {
      figs.forEach(function (f) { f.x = Math.round(f.f.x * W - f.w / 2); f.x = Math.max(-Math.round(f.w / 3), Math.min(W - Math.round(f.w * 2 / 3), f.x)); });
      if (rc.words) {      // the widest gap between figures (or the edges)
        var edges = [[m, 0]].concat(figs.slice().sort(function (a, b) { return a.x - b.x; }).map(function (f) { return [f.x, f.x + f.w]; })).concat([[W - m, W - m]]);
        var best = null;
        for (var i = 0; i < edges.length - 1; i++) { var a = edges[i][1] || edges[i][0], b = edges[i + 1][0], gw = b - a - 2 * (i === 0 || i === edges.length - 2 ? 0 : gt / 2); if (!best || gw > best.w) best = { a: a, w: gw }; }
        text = fitText(best.w); var sz = textSize(text);
        text.x = Math.round(best.a + (best.w - sz.w) / 2 + (best.a === m ? 0 : gt / 2)); text.w = sz.w; text.h = sz.h;
      }
    } else {
      var seq = figs.slice(), tIndex = -1;
      if (rc.words) {
        var room = W - 2 * m - figsW - (n ? gt : 0) - (n > 1 && rc.wordsAt === "center" ? gt : 0);
        text = fitText(room); var tz = textSize(text); text.w = tz.w; text.h = tz.h;
        tIndex = rc.wordsAt === "left" ? 0 : rc.wordsAt === "right" ? n : Math.ceil(n / 2);
        if (n === 1 && rc.wordsAt === "center") tIndex = 1;
        seq.splice(tIndex, 0, { text: true, w: text.w });
      }
      var gaps = [], total = 0;
      seq.forEach(function (it, i) { total += it.w; if (i) { var g = it.text || seq[i - 1].text ? gt : gf; gaps.push(g); total += g; } });
      var extra = Math.max(0, W - 2 * m - total);
      gaps = gaps.map(function (g, i) {
        var tg = seq[i].text || seq[i + 1].text, add = Math.min(extra * (tg ? 0.22 : 0.1), tg ? W * 0.07 : H * 0.18);
        return g + Math.round(add);
      });
      total = seq.reduce(function (a, it) { return a + it.w; }, 0) + gaps.reduce(function (a, g) { return a + g; }, 0);
      var cx = Math.round((W - total) / 2) + (n && !rc.words ? Math.round((r() - 0.5) * Math.max(0, W - total - 2 * m) * 0.3) : 0);
      seq.forEach(function (it, i) { it.x = cx; if (it.text) text.x = cx; cx += it.w + (gaps[i] || 0); });
    }
    if (text) { text.x = Math.max(1, Math.min(W - text.w - 1, text.x)); text.y = Math.max(2, Math.round((G - text.h) / 2 - H * 0.04)); }
    return { figs: figs, text: text, s: s };
  }

  // ---------- one prepared banner: still layer, figures, words, moving parts ----------
  function prepare(recipe, W, H) {
    var rc = normalize(recipe), r = rng(rc.seed ^ hash(rc.scene)), map = mapper(rc.palette);
    var bg = canvas(W, H), bx = bg.getContext("2d"), info = { ground: Math.round(H * 0.9), twinkles: [], drift: "snow" };
    if (rc.background) {
      info = PAINT[rc.scene](bx, W, H, r);
      var pm = palMap(rc.palette);
      if (pm) { var d = bx.getImageData(0, 0, W, H), q = d.data; for (var i = 0; i < q.length; i += 4) { var c = pm(q[i], q[i + 1], q[i + 2]); q[i] = c[0]; q[i + 1] = c[1]; q[i + 2] = c[2]; } bx.putImageData(d, 0, 0); }
    }
    var L = layout(rc, W, H, info.ground, rng(rc.seed + 11));
    var tc = textColors(rc.palette);
    var words = L.text ? textLayer(L.text.lines, L.text.ts, tc.fill, tc.ink) : null;
    var pr = particles(SCENE_DRIFT[rc.scene], W, H, info.ground, rng(rc.seed + 23));
    var bobIdx = L.figs.length ? rc.seed % L.figs.length : -1;
    return Promise.all(L.figs.map(function (f) { return loadSprite(f.f.sprite); })).then(function (ims) {
      L.figs.forEach(function (f, i) { f.img = ims[i] ? shrink(f.f.sprite, ims[i], f.s) : null; });
      return { rc: rc, W: W, H: H, bg: bg, info: info, L: L, words: words, parts: pr, bobIdx: bobIdx, map: map };
    });
  }
  function on(rc, t) { return rc.touches.indexOf(t) >= 0; }
  // t: seconds since start, or null for the still frame
  function frame(st, x, t) {
    var rc = st.rc, W = st.W, H = st.H, G = st.info.ground, still = t === null, tt = still ? 0 : t;
    x.clearRect(0, 0, W, H);
    x.drawImage(st.bg, 0, 0);
    if (rc.background) {
      // A twinkle with off === null is not in the still layer: drawn only while lit (always in the still).
      // Any other twinkle is painted lit in the still layer, and dimmed here while off.
      st.info.twinkles.forEach(function (k) {
        var lit = still || !on(rc, "twinkle") || ((tt / k.per + k.ph) % 1) < (k.duty || 0.7);
        if (k.off === null) {
          if (!lit) return;
          x.fillStyle = st.map(k.on); x.fillRect(k.x, k.y, k.w, k.h);
          if (k.plus) { x.fillRect(k.x - 1, k.y, 3, 1); x.fillRect(k.x, k.y - 1, 1, 3); }
          return;
        }
        if (lit) return;
        x.fillStyle = st.map(k.off); x.fillRect(k.x, k.y, k.w, k.h);
      });
      if (on(rc, "comet")) {
        if (st.info.cursor) {
          var cu = st.info.cursor;
          if (still || Math.floor(tt * 2) % 2 === 0) { x.fillStyle = st.map(cu.c); x.fillRect(cu.x, cu.y, cu.w, cu.h); }
        } else if (!still) {
          var cyc = 5.5, k2 = Math.floor(tt / cyc), ph = tt - k2 * cyc;
          if (ph < 0.8) {
            var rr = rng(rc.seed * 31 + k2), sx = W * (0.25 + rr() * 0.7), sy = 2 + rr() * G * 0.3, dist = ph / 0.8 * (W * 0.18 + 20);
            for (var j = 0; j < 9; j++) { x.fillStyle = st.map(j < 2 ? "#ffffff" : j < 5 ? "#ffe9a8" : "#8090c0"); x.fillRect(Math.round(sx - dist + j * 2), Math.round(sy + (dist - j * 2) * 0.35), j < 2 ? 2 : 1, 1); }
          }
        }
      }
    }
    // figures, with a small shadow under each
    st.L.figs.forEach(function (f, i) {
      var bob = on(rc, "bob") && i === st.bobIdx && !still && Math.floor(tt * 2.5) % 2 ? 1 : 0;
      var feetY = G + 1 - f.lift, top = feetY - f.feet - bob;
      x.fillStyle = "rgba(0,0,0,0.22)";
      var sw = Math.round(f.w * 0.62), scx = f.x + Math.round(f.w / 2);
      x.fillRect(scx - Math.round(sw / 2), G, sw, 1); x.fillRect(scx - Math.round(sw / 2) + 2, G + 1, Math.max(1, sw - 4), 1);
      if (!f.img) return;
      x.save();
      if (f.f.flip) { x.translate(f.x + f.w + f.x0, top); x.scale(-1, 1); x.drawImage(f.img, 0, 0); }
      else x.drawImage(f.img, f.x - f.x0, top);
      x.restore();
    });
    if (st.words) x.drawImage(st.words, st.L.text.x, st.L.text.y);
    if (on(rc, "drift")) st.parts.forEach(function (p) {
      var d = p.d, px = p.x + d.vx * tt + Math.sin(tt * p.w + p.ph) * d.wob, py = p.y + p.vy * tt;
      if (d.blink && ((tt * p.w + p.ph) % 2) > 1.4) return;
      px = ((px % W) + W) % W; py = d.band ? py : ((py % (H + 2)) + H + 2) % (H + 2) - 1;
      if (d.band) py = p.y + Math.sin(tt * p.w * 0.7 + p.ph) * 3;
      x.fillStyle = rc.background ? st.map(p.c) : p.c; x.fillRect(Math.round(px), Math.round(py), p.s, p.s);
    });
  }

  // ---------- public: still drawing ----------
  function sizes(rc, o) {
    o = o || {};
    var w = Number(o.width) > 0 ? Math.round(Number(o.width)) : 0, h = Number(o.height) > 0 ? Math.round(Number(o.height)) : 0, sc = Number(o.scale) > 0 ? Math.max(1, Math.round(Number(o.scale))) : 0;
    if (w && !h) h = Math.round(w / rc.shape);
    if (h && !w) w = Math.round(h * rc.shape);
    if (!w) { sc = sc || 1; return { W: 120 * rc.shape, H: 120, sc: sc, ow: 120 * rc.shape * sc, oh: 120 * sc }; }
    sc = sc || Math.max(1, Math.round(h / 120));
    return { W: Math.ceil(w / sc), H: Math.ceil(h / sc), sc: sc, ow: w, oh: h };
  }
  function draw(recipe, o) {
    var rc = normalize(recipe), z = sizes(rc, o);
    return prepare(rc, z.W, z.H).then(function (st) {
      var nat = canvas(z.W, z.H); frame(st, nat.getContext("2d"), null);
      if (z.sc === 1 && z.ow === z.W && z.oh === z.H) return nat;
      var out = canvas(z.ow, z.oh), x = out.getContext("2d"); x.imageSmoothingEnabled = false;
      x.drawImage(nat, 0, 0, z.W * z.sc, z.H * z.sc);
      return out;
    });
  }

  // ---------- public: a live banner in the page ----------
  function mount(el, recipe, o) {
    var cv = el && el.tagName === "CANVAS" ? el : canvas(1, 1);
    if (cv !== el) { cv.style.cssText = "display:block;width:100%;height:auto;image-rendering:crisp-edges;image-rendering:pixelated"; el.appendChild(cv); }
    var x = cv.getContext("2d"), st = null, cur = normalize(recipe), raf = 0, last = -1, t0 = 0, visible = true, stopped = false, gen = 0;
    var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function moving() { return st && !calm && st.rc.touches.length > 0; }
    function tick(now) {
      raf = 0;
      if (stopped || !st) return;
      if (!t0) t0 = now;
      if (now - last >= 100) { last = now; frame(st, x, (now - t0) / 1000); }
      schedule();
    }
    function schedule() { if (!raf && !stopped && moving() && visible && !document.hidden) raf = requestAnimationFrame(tick); }
    function set(rc) {
      cur = normalize(rc); var my = ++gen, h = (o && o.height) || 120;
      return prepare(cur, Math.round(h * cur.shape), h).then(function (s) {
        if (my !== gen || stopped) return;
        st = s; cv.width = s.W; cv.height = s.H; frame(st, x, moving() ? (last >= 0 ? (performance.now() - t0) / 1000 : 0) : null); schedule();
      });
    }
    function vis() { if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; } else schedule(); }
    document.addEventListener("visibilitychange", vis);
    var io = null;
    if (window.IntersectionObserver) { io = new IntersectionObserver(function (es) { visible = es[es.length - 1].isIntersecting; if (!visible && raf) { cancelAnimationFrame(raf); raf = 0; } else schedule(); }); io.observe(cv); }
    var ready = set(cur);
    return {
      set: function (rc) { return set(rc); }, recipe: function () { return JSON.parse(JSON.stringify(cur)); }, canvas: cv, ready: ready,
      stop: function () { stopped = true; if (raf) cancelAnimationFrame(raf); raf = 0; document.removeEventListener("visibilitychange", vis); if (io) io.disconnect(); }
    };
  }

  window.orangeBanner = { options: options, random: random, normalize: normalize, draw: draw, mount: mount };
})();
