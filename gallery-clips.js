// Shared helpers for the site's pages (home, library, character): read the public data files and draw a clip's pictures.
// Plain JavaScript, no libraries. Only relative files of this folder are fetched. Nothing from the data files is ever
// put into the page as markup: pages build their elements with createElement and textContent.
(function () {
  "use strict";
  // The path rule of the data files: one folder from a fixed list, a slash, a bare lower-case file name.
  var SAFE_FILE = /^(gifs|headers|sprites|stickers|skits|backgrounds)\/[a-z0-9][a-z0-9._-]{0,63}$/;
  var SAFE_ID = /^[A-Za-z0-9_-]{1,60}$/;
  var CALM = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function safeFile(p) { return typeof p === "string" && p.indexOf("..") < 0 && SAFE_FILE.test(p) ? p : null; }
  function safeId(s) { return typeof s === "string" && SAFE_ID.test(s) ? s : null; }
  function getJSON(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error("could not read " + url); return r.json(); });
  }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  }

  // Read both files and index them. Resolves to { catalog, chars, assets, sheets, skits, owners, byOwner }.
  function load() {
    return Promise.all([getJSON("catalog-v1.json"), getJSON("characters-v1.json")]).then(function (pair) {
      var catalog = pair[0], chars = pair[1], d = { catalog: catalog, chars: chars, assets: Object.create(null), sheets: Object.create(null), skits: Object.create(null), byOwner: Object.create(null) };
      (catalog.assets || []).forEach(function (a) { if (a && a.id) d.assets[a.id] = a; });
      (catalog.sheets || []).forEach(function (s) { if (s && s.id) d.sheets[s.id] = s; });
      (catalog.skits || []).forEach(function (s) { if (s && s.id) d.skits[s.id] = s; });
      d.owners = [];
      (chars.characters || []).forEach(function (o) { if (o && safeId(o.id)) { o.isProp = false; d.owners.push(o); d.byOwner[o.id] = o; } });
      (chars.props || []).forEach(function (o) { if (o && safeId(o.id)) { o.isProp = true; d.owners.push(o); d.byOwner[o.id] = o; } });
      return d;
    });
  }

  // The backgrounds file: picture backgrounds (light and dark) and recipes. Resolves to the file as read.
  function loadBackgrounds() { return getJSON("backgrounds-v1.json"); }
  // The frame data index. Optional: a release may ship without it, so callers hide what needs it when this fails.
  function loadFrames() { return getJSON("frames-v1.json"); }

  // What a clip draws from: { kind: "asset"|"sheet", file, cw, ch, frames, fps } or null when the catalog lacks it.
  function sourceOf(clip, d) {
    var a, s, file;
    if (clip.sheet) {
      s = d.sheets[clip.sheet]; file = s && safeFile(s.file);
      if (!file) return null;
      return { kind: "sheet", file: file, cw: s.cellWidth, ch: s.cellHeight, frames: Math.max(1, s.frames | 0), fps: Math.max(1, +s.fps || 8) };
    }
    if (clip.asset) {
      a = d.assets[clip.asset]; file = a && safeFile(a.file);
      if (!file) return null;
      return { kind: "asset", file: file, cw: a.width, ch: a.height, frames: 1, fps: 1, crop: a.crop };
    }
    return null;
  }

  // The part of a cell that is drawn: a still's cropped box (with a little margin), or a sheet's whole cell.
  function region(src, pad) {
    var cr = src.crop, p = pad === undefined ? 4 : pad;
    if (cr && cr.length === 4) {
      var x0 = Math.max(0, cr[0] - p), y0 = Math.max(0, cr[1] - p), x1 = Math.min(src.cw - 1, cr[2] + p), y1 = Math.min(src.ch - 1, cr[3] + p);
      return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }
    return { x: 0, y: 0, w: src.cw, h: src.ch };
  }

  var cache = Object.create(null);
  function loadImg(file) {
    if (!cache[file]) cache[file] = new Promise(function (ok, no) {
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { no(new Error("could not load " + file)); };
      im.src = file;
    });
    return cache[file];
  }

  function drawFrame(canvas, img, src, reg, frame, dx, dy) {
    var g = canvas.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.drawImage(img, (src.kind === "sheet" ? frame * src.cw : 0) + reg.x, reg.y, reg.w, reg.h, dx || 0, dy || 0, reg.w, reg.h);
  }

  // Which frame to show at a time (ms since the clip started). Loops go round; a play-once clip holds its last frame
  // for pauseMs, then starts again.
  function frameAt(src, play, ms, pauseMs) {
    if (CALM || play === "still" || src.frames < 2) return 0;
    var run = src.frames / src.fps * 1000;
    if (play === "once") return Math.min(src.frames - 1, Math.floor((ms % (run + pauseMs)) * src.fps / 1000));
    return Math.floor(ms * src.fps / 1000) % src.frames;
  }

  // A square canvas holding a clip's first frame, bottom-aligned (for gallery cards and small thumbnails).
  function thumbCanvas(src) {
    var reg = region(src), sz = Math.max(reg.w, reg.h), c = el("canvas", "crisp");
    c.width = sz; c.height = sz;
    loadImg(src.file).then(function (im) { drawFrame(c, im, src, reg, 0, Math.round((sz - reg.w) / 2), sz - reg.h); }, function () {});
    return c;
  }

  // The clip a character's card shows: its plain "sit" still if it has one, else its first clip.
  function coverClip(owner) {
    var clips = owner.clips || [], i;
    for (i = 0; i < clips.length; i++) if (clips[i].state === "sit" && clips[i].look === "plain") return clips[i];
    return clips[0] || null;
  }
  function counts(owner) {
    var st = Object.create(null), lk = Object.create(null);
    (owner.clips || []).forEach(function (c) { st[c.state] = 1; lk[c.look] = 1; });
    return { states: Object.keys(st).length, looks: Object.keys(lk).length };
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  // A catalog picture as an element, for a card. GIFs stop when the system asks for less motion: the catalog's
  // still PNG if it has one, else the first frame copied onto a canvas. Unsafe paths give null.
  function picture(file, alt, still) {
    var f = safeFile(file), s = safeFile(still);
    if (!f) return null;
    var im = el("img");
    im.alt = typeof alt === "string" ? alt : "";
    im.loading = "lazy";
    im.decoding = "async";
    if (CALM && /\.gif$/.test(f)) {
      if (s) { im.src = s; return im; }
      im.addEventListener("load", function once() {
        im.removeEventListener("load", once);
        try {
          var c = el("canvas", im.className); c.width = im.naturalWidth; c.height = im.naturalHeight;
          c.getContext("2d").drawImage(im, 0, 0);
          c.setAttribute("role", "img"); c.setAttribute("aria-label", im.alt);
          if (im.parentNode) im.parentNode.replaceChild(c, im);
        } catch (e) { /* keep the picture as it is */ }
      });
    }
    im.src = f;
    return im;
  }

  window.hexClips = {
    CALM: CALM, el: el, load: load, loadBackgrounds: loadBackgrounds, loadFrames: loadFrames, safeFile: safeFile, safeId: safeId, sourceOf: sourceOf, region: region, loadImg: loadImg,
    drawFrame: drawFrame, frameAt: frameAt, thumbCanvas: thumbCanvas, coverClip: coverClip, counts: counts, plural: plural, picture: picture
  };
})();
