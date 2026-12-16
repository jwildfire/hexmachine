/* hexmachine-stage.js: a small stage for the Hex Machine characters. Plain JavaScript, no libraries, no build step.
 * One global: HexStage.
 *
 * Make a stage and an actor:
 *
 *   <canvas id="stage"></canvas>
 *   <script src="hexmachine-stage.js"></script>
 *   <script>
 *     HexStage.load({ backgrounds: true }).then(function (lib) {
 *       var stage = HexStage.createStage(document.getElementById("stage"), lib, { targetHeight: 360 });
 *       stage.setBackground("orange-grove");                 // or null for a plain floor
 *       var cat = stage.add("orange", { scale: "small", x: 200, y: stage.floor.bottom });
 *       cat.play("sit");
 *       cat.onclick = function () { cat.moveTo(cat.x + 150, cat.y, { state: "walk", then: "sit" }); };
 *       stage.start();
 *     });
 *   </script>
 *
 * What it reads: catalog-v1.json (sheets and still pictures), characters-v1.json (who can do what) and, when asked,
 * backgrounds-v1.json. Only those three fixed names are fetched, from this folder. A picture's file is used only
 * when it matches FILE_RE below. Numbers from the files are range-checked; a clip that fails a check is left out
 * and named in library.problems.
 *
 * Drawing: a fixed logical pixel grid, scaled by a whole number to the screen, no smoothing. An actor's x, y is
 * the point on the ground under it (the clip's "feet" point). Sprites are drawn so that point lands on x, y; a
 * flipped sprite turns around that same point.
 *
 * Speed of a traveling clip, in logical pixels a second at zoom 1:
 *   stride x fps / frames, when the clip has a measured stride (feet do not slide);
 *   otherwise FALLBACK_FACTOR[state] x the same character's walk speed (run: 2.4);
 *   a walk with no stride guesses a stride of STRIDE_GUESS (0.5) x the cell width.
 * A different speed is reached by playing the clip faster or slower (rate), so feet still do not slide.
 *
 * Reduced motion (prefers-reduced-motion: reduce): stage.calm is true, looping clips hold their first frame,
 * background layers do not drift and moveTo arrives at once. Play-once clips still play (a page uses them only
 * as an answer to a click).
 */
(function (root) {
  "use strict";

  var FILE_RE = /^(gifs|headers|sprites|stickers|skits|backgrounds)\/[a-z0-9][a-z0-9._-]{0,63}$/;
  var ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
  var FALLBACK_FACTOR = { run: 2.4 };   // a traveling clip with no stride: this many times the walk speed (else 1)
  var STRIDE_GUESS = 0.5;               // a walk with no stride: a guessed stride of half its cell width
  var ALPHA_MIN = 128;                  // a pixel counts as part of the drawing from this opacity up
  var GROUND_BAND = 6;                  // rows above the ground line that count as "on the ground"
  var AIR_GAP = 3;                      // a frame whose lowest pixel is this far above the ground is in the air
  var MAX_DT = 0.1;                     // longest time step, seconds (a tab coming back does not jump)

  function isInt(n, lo, hi) { return typeof n === "number" && isFinite(n) && Math.floor(n) === n && n >= lo && n <= hi; }
  function isNum(n, lo, hi) { return typeof n === "number" && isFinite(n) && n >= lo && n <= hi; }
  function safeId(s) { return typeof s === "string" && ID_RE.test(s) ? s : null; }
  function safeFile(p) { return typeof p === "string" && p.indexOf("..") < 0 && FILE_RE.test(p) ? p : null; }
  function point(p, lo, hi) { return Array.isArray(p) && p.length === 2 && isInt(p[0], lo, hi) && isInt(p[1], lo, hi) ? [p[0], p[1]] : null; }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // ---------------------------------------------------------------------------------------------------------------
  // Library: the checked, indexed contents of the data files. Pure: no DOM needed (tests build it in node).

  function fromData(catalog, characters, backgrounds) {
    var problems = [];
    if (!catalog || catalog.format !== "weirdmode-catalog" || catalog.version !== 1) throw new Error("catalog-v1.json is not a version 1 catalog");
    if (!characters || characters.format !== "hexmachine-characters" || characters.version !== 1) throw new Error("characters-v1.json is not a version 1 characters file");

    var sheets = Object.create(null), assets = Object.create(null);
    (Array.isArray(catalog.sheets) ? catalog.sheets : []).forEach(function (s) {
      var id = s && safeId(s.id), file = s && safeFile(s.file);
      if (!id) return;
      if (!file || !isInt(s.cellWidth, 1, 4096) || !isInt(s.cellHeight, 1, 4096) || !isInt(s.frames, 1, 1024) || !isNum(s.fps, 1, 60)) {
        problems.push("sheet " + id + ": bad file or numbers"); return;
      }
      sheets[id] = { kind: "sheet", id: id, file: file, cw: s.cellWidth, ch: s.cellHeight, frames: s.frames, fps: s.fps, crop: null };
    });
    (Array.isArray(catalog.assets) ? catalog.assets : []).forEach(function (a) {
      var id = a && safeId(a.id), file = a && safeFile(a.file), crop = null;
      if (!id) return;
      if (!file || !isInt(a.width, 1, 4096) || !isInt(a.height, 1, 4096)) { problems.push("asset " + id + ": bad file or size"); return; }
      if (Array.isArray(a.crop) && a.crop.length === 4 && isInt(a.crop[0], 0, a.width - 1) && isInt(a.crop[2], a.crop[0], a.width - 1) &&
          isInt(a.crop[1], 0, a.height - 1) && isInt(a.crop[3], a.crop[1], a.height - 1)) crop = a.crop.slice();
      assets[id] = { kind: "asset", id: id, file: file, cw: a.width, ch: a.height, frames: 1, fps: 1, crop: crop };
    });

    var stateOrder = (Array.isArray(characters.states) ? characters.states : []).filter(safeId);
    var owners = Object.create(null), order = [];
    function addOwner(o, isProp) {
      var id = o && safeId(o.id);
      if (!id || owners[id]) return;
      var rec = { id: id, name: typeof o.name === "string" ? o.name.slice(0, 80) : id, alt: typeof o.alt === "string" ? o.alt.slice(0, 200) : "",
                  isProp: isProp, clips: Object.create(null) };   // clips[scale][look][state] = clip
      (Array.isArray(o.clips) ? o.clips : []).forEach(function (c) {
        var clip = checkClip(c, id);
        if (!clip) return;
        var byScale = rec.clips[clip.scale] || (rec.clips[clip.scale] = Object.create(null));
        var byLook = byScale[clip.look] || (byScale[clip.look] = Object.create(null));
        if (!byLook[clip.state]) byLook[clip.state] = clip;
      });
      owners[id] = rec; order.push(rec);
    }
    function checkClip(c, who) {
      if (!c) return null;
      var state = safeId(c.state), look = safeId(c.look), scale = safeId(c.scale), src = null, where;
      if (!state || !look || !scale) { problems.push(who + ": clip with a bad state, look or scale"); return null; }
      where = who + " " + scale + "/" + look + "/" + state;
      if (typeof c.sheet === "string") src = sheets[c.sheet] || null;
      else if (typeof c.asset === "string") src = assets[c.asset] || null;
      if (!src) { problems.push(where + ": its picture is not in the catalog"); return null; }
      var play = c.play === "loop" || c.play === "once" || c.play === "still" ? c.play : (src.frames > 1 ? "loop" : "still");
      var feet = point(c.feet, 0, 4096);
      if (feet && (feet[0] >= src.cw || feet[1] >= src.ch)) { problems.push(where + ": feet outside the cell, ignored"); feet = null; }
      var stride = isNum(c.stride, 1, 4096) ? c.stride : null;
      return {
        state: state, look: look, scale: scale, src: src, play: play,
        faces: c.faces === "left" ? "left" : "right",
        travels: c.travels === true, then: safeId(c.then), feet: feet, stride: stride,
        m: null   // measurements from the picture, filled in when it loads (see measure())
      };
    }
    (Array.isArray(characters.characters) ? characters.characters : []).forEach(function (o) { addOwner(o, false); });
    (Array.isArray(characters.props) ? characters.props : []).forEach(function (o) { addOwner(o, true); });

    var pictures = Object.create(null), pictureList = [];
    if (backgrounds && typeof backgrounds === "object") {
      (Array.isArray(backgrounds && backgrounds.pictures) ? backgrounds.pictures : []).forEach(function (p) {
        var id = p && safeId(p.id);
        if (!id || pictures[id]) return;
        var fit = p.fit === "tile" ? "tile" : "cover";
        var pic = { id: id, name: typeof p.name === "string" ? p.name.slice(0, 80) : id, alt: typeof p.alt === "string" ? p.alt.slice(0, 200) : "",
                    fit: fit, light: checkImg(p.light), dark: checkImg(p.dark), drift: checkDrift(p.drift), layer: null };
        if (!pic.light || !pic.dark) { problems.push("background " + id + ": bad light or dark file"); return; }
        if (p.layer && typeof p.layer === "object") {
          var ll = checkImg(p.layer.light), ld = checkImg(p.layer.dark);
          if (ll && ld) pic.layer = { light: ll, dark: ld, drift: checkDrift(p.layer.drift) };
        }
        pictures[id] = pic; pictureList.push(pic);
      });
    }
    function checkImg(o) {
      var f = o && safeFile(o.file);
      return f && isInt(o.width, 1, 4096) && isInt(o.height, 1, 4096) ? { file: f, w: o.width, h: o.height } : null;
    }
    function checkDrift(d) {
      return d && isNum(d.x, -60, 60) && isNum(d.y, -60, 60) && (d.x || d.y) ? { x: d.x, y: d.y } : null;
    }

    return new Library(owners, order, stateOrder, pictures, pictureList, problems);
  }

  function Library(owners, order, stateOrder, pictures, pictureList, problems) {
    this._owners = owners; this._order = order; this._stateOrder = stateOrder;
    this._pictures = pictures; this._pictureList = pictureList;
    this.problems = problems;
    this._images = Object.create(null);
    this._settled = Object.create(null);   // loaded images by file, so drawing never waits on a promise
  }
  Library.prototype = {
    // [{id, name, alt, isProp}] in file order. opts.props: include props; opts.can: only those that can do this state.
    characters: function (opts) {
      opts = opts || {};
      var self = this;
      return this._order.filter(function (o) {
        if (o.isProp && !opts.props) return false;
        if (opts.can && !self.scaleFor(o.id, opts.can)) return false;
        return true;
      }).map(function (o) { return { id: o.id, name: o.name, alt: o.alt, isProp: o.isProp }; });
    },
    has: function (id) { return !!(typeof id === "string" && this._owners[id]); },
    name: function (id) { var o = this.has(id) && this._owners[id]; return o ? o.name : ""; },
    scales: function (id) { return this.has(id) ? Object.keys(this._owners[id].clips) : []; },
    // The first scale at which a character has this state (in any look), or null.
    scaleFor: function (id, state) {
      var sc = this.scales(id), i, s;
      for (i = 0; i < sc.length; i++) {
        var looks = this._owners[id].clips[sc[i]];
        for (s in looks) if (looks[s][state]) return sc[i];
      }
      return null;
    },
    // Looks at a scale, "plain" first, then the file's order.
    looks: function (id, scale) {
      var byScale = this.has(id) && this._owners[id].clips[scale];
      if (!byScale) return [];
      var ks = Object.keys(byScale);
      return ks.indexOf("plain") >= 0 ? ["plain"].concat(ks.filter(function (k) { return k !== "plain"; })) : ks;
    },
    // States a look can play at a scale: its own, plus plain's (the fallback). In the file's state order.
    states: function (id, scale, look) {
      var byScale = this.has(id) && this._owners[id].clips[scale];
      if (!byScale) return [];
      var got = Object.create(null), out = [];
      [byScale[look], byScale.plain].forEach(function (m) { if (m) for (var k in m) got[k] = 1; });
      this._stateOrder.forEach(function (s) { if (got[s]) { out.push(s); delete got[s]; } });
      return out.concat(Object.keys(got));
    },
    // The clip for a state: the look's own, else plain's, else null.
    clip: function (id, scale, look, state) {
      var byScale = this.has(id) && this._owners[id].clips[scale];
      if (!byScale || typeof state !== "string") return null;
      var mine = byScale[look] && own(byScale[look], state) ? byScale[look][state] : null;
      return mine || (byScale.plain && own(byScale.plain, state) ? byScale.plain[state] : null);
    },
    // Speed of a traveling clip in pixels a second at zoom 1 and rate 1 (0 for a clip that does not travel).
    speed: function (id, scale, look, state) {
      var c = this.clip(id, scale, look, state);
      if (!c || !c.travels) return 0;
      if (c.stride) return c.stride * c.src.fps / c.src.frames;
      if (state !== "walk") {
        var w = this.clip(id, scale, look, "walk");
        var base = w && w.travels ? this.speed(id, scale, look, "walk") : STRIDE_GUESS * c.src.cw * c.src.fps / c.src.frames;
        return base * (own(FALLBACK_FACTOR, state) ? FALLBACK_FACTOR[state] : 1);
      }
      return STRIDE_GUESS * c.src.cw * c.src.fps / c.src.frames;
    },
    // Background pictures: [{id, name, alt, fit}]
    backgrounds: function () { return this._pictureList.map(function (p) { return { id: p.id, name: p.name, alt: p.alt, fit: p.fit }; }); },
    background: function (id) { return typeof id === "string" && this._pictures[id] || null; },
    // Every clip a character uses at a scale and look (for preloading).
    clipsOf: function (id, scale, look) {
      var self = this;
      return this.states(id, scale, look).map(function (s) { return self.clip(id, scale, look, s); });
    },
    // An image, loaded once. Resolves to {img, alpha, w, h} (alpha is null when pixels cannot be read).
    image: function (file) {
      var f = safeFile(file);
      if (!f) return Promise.reject(new Error("refused file name"));
      var settled = this._settled;
      if (!this._images[f]) {
        this._images[f] = loadImage(f);
        this._images[f].then(function (v) { settled[f] = v; }, function () {});
      }
      return this._images[f];
    }
  };

  function loadImage(file) {
    return new Promise(function (ok, no) {
      if (typeof Image === "undefined") { no(new Error("no images here")); return; }
      var im = new Image();
      im.onload = function () {
        var alpha = null;
        if (im.naturalWidth > 4096 || im.naturalHeight > 4096) { ok({ img: im, alpha: null, w: im.naturalWidth, h: im.naturalHeight }); return; }
        try {
          var c = document.createElement("canvas");
          c.width = im.naturalWidth; c.height = im.naturalHeight;
          var g = c.getContext("2d");
          g.drawImage(im, 0, 0);
          var d = g.getImageData(0, 0, c.width, c.height).data;
          alpha = new Uint8Array(c.width * c.height);
          for (var i = 0, j = 3; i < alpha.length; i++, j += 4) alpha[i] = d[j];
        } catch (e) { alpha = null; }   // pixels unreadable (not same origin): no measuring, bottom-center anchor
        ok({ img: im, alpha: alpha, w: im.naturalWidth, h: im.naturalHeight });
      };
      im.onerror = function () { no(new Error("could not load " + file)); };
      im.src = file;
    });
  }

  // Where frame f sits in a sheet image: left to right, wrapping into rows if the image is narrower than the strip.
  function cellOrigin(src, f, imgW) {
    var cols = Math.max(1, Math.floor((imgW || src.cw * src.frames) / src.cw));
    return { x: (f % cols) * src.cw, y: Math.floor(f / cols) * src.ch };
  }

  // Measure a clip's frames from the picture's opacity (pure: alpha is a Uint8Array of the whole image).
  // Per frame: box [x0,y0,x1,y1] of opaque pixels, bottom row, ground-band middle (null in the air), airborne flag.
  // For the clip: ground row, anchor (the clip's feet, else the first frame's ground-band middle on the lowest row),
  // advance (how far the body ends up from the anchor at the last frame, for once clips), airborne time window.
  function measure(clip, alpha, imgW) {
    var src = clip.src, frames = [], groundY = -1, f, x, y;
    var x0lim = src.crop ? src.crop[0] : 0, x1lim = src.crop ? src.crop[2] : src.cw - 1;
    var y0lim = src.crop ? src.crop[1] : 0, y1lim = src.crop ? src.crop[3] : src.ch - 1;
    for (f = 0; f < src.frames; f++) {
      var o = cellOrigin(src, f, imgW), bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1;
      for (y = y0lim; y <= y1lim; y++) {
        var row = (o.y + y) * imgW + o.x;
        for (x = x0lim; x <= x1lim; x++) {
          if (alpha[row + x] >= ALPHA_MIN) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
        }
      }
      frames.push(bx1 < 0 ? null : { box: [bx0, by0, bx1, by1], bottom: by1, mid: null, air: false });
      if (by1 > groundY) groundY = by1;
    }
    if (clip.feet) groundY = clip.feet[1];
    for (f = 0; f < frames.length; f++) {
      var fr = frames[f];
      if (!fr) continue;
      var o2 = cellOrigin(src, f, imgW), lo = 1e9, hi = -1;
      for (y = Math.max(y0lim, groundY - GROUND_BAND); y <= Math.min(y1lim, groundY); y++) {
        var r2 = (o2.y + y) * imgW + o2.x;
        for (x = fr.box[0]; x <= fr.box[2]; x++) if (alpha[r2 + x] >= ALPHA_MIN) { if (x < lo) lo = x; if (x > hi) hi = x; }
      }
      fr.mid = hi < 0 ? null : Math.round((lo + hi) / 2);
      fr.air = fr.bottom < groundY - AIR_GAP;
    }
    var first = frames[0], last = frames[frames.length - 1];
    var anchor = clip.feet ? clip.feet.slice() : [first && first.mid !== null ? first.mid : Math.floor(src.cw / 2), groundY >= 0 ? groundY : src.ch - 1];
    var advance = 0;
    if (clip.play === "once" && last && last.mid !== null) advance = Math.max(-src.cw, Math.min(src.cw, last.mid - anchor[0]));
    var airFrom = -1, airTo = -1;
    for (f = 0; f < frames.length; f++) if (frames[f] && frames[f].air) { if (airFrom < 0) airFrom = f; airTo = f; }
    return { frames: frames, groundY: groundY, anchor: anchor, advance: advance, air: airFrom < 0 ? null : [airFrom, airTo] };
  }

  // What a clip is anchored on before (or without) measuring: its feet, else bottom center.
  function anchorOf(clip) {
    if (clip.m) return clip.m.anchor;
    if (clip.feet) return clip.feet;
    var s = clip.src;
    return s.crop ? [Math.floor((s.crop[0] + s.crop[2]) / 2), s.crop[3]] : [Math.floor(s.cw / 2), s.ch - 1];
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Actor

  function Actor(stage, id, opts) {
    var lib = stage.lib;
    this.stage = stage; this.lib = lib; this.id = id;
    this.scale = opts.scale && lib.scales(id).indexOf(opts.scale) >= 0 ? opts.scale : (lib.scaleFor(id, "walk") || lib.scales(id)[0]);
    var looks = lib.looks(id, this.scale);
    this.look = looks.indexOf(opts.look) >= 0 ? opts.look : (looks[0] || "plain");
    // zoom: whole numbers keep pixel art exact. A fractional zoom (0.1 to 16, for the large smooth cartoon art)
    // draws with smoothing on. opts.smooth (or the stage's smooth option) forces smoothing either way.
    this.zoom = isNum(opts.zoom, 0.1, 16) ? opts.zoom : (isNum(stage.zoom, 0.1, 16) ? stage.zoom : 1);
    this.smooth = typeof opts.smooth === "boolean" ? opts.smooth : (typeof stage.smooth === "boolean" ? stage.smooth : Math.floor(this.zoom) !== this.zoom);
    this.x = isNum(opts.x, -1e5, 1e5) ? opts.x : stage.width / 2;
    this.y = isNum(opts.y, -1e5, 1e5) ? opts.y : stage.floor.bottom;
    this.facing = opts.face === "left" ? "left" : "right";
    this.visible = true;
    this.state = null; this.clipRef = null; this.t = 0; this.rate = 1; this.done = false;
    this._then = null; this._leap = 0; this._leapDone = 0;
    this.target = null;           // {x, y, speed, then}
    this.onend = null; this.onarrive = null; this.onclick = null;
    this.data = Object.create(null);   // free room for a page's own notes about this actor
    this._preload();
    var states = this.states();
    this.play(opts.state && states.indexOf(opts.state) >= 0 ? opts.state : (states.indexOf("sit") >= 0 ? "sit" : states[0]));
  }
  Actor.prototype = {
    states: function () { return this.lib.states(this.id, this.scale, this.look); },
    can: function (state) { return !!this.lib.clip(this.id, this.scale, this.look, state); },
    looks: function () { return this.lib.looks(this.id, this.scale); },
    clip: function () { return this.clipRef; },
    _preload: function () {
      var lib = this.lib;
      lib.clipsOf(this.id, this.scale, this.look).forEach(function (c) {
        if (!c || c.m) return;
        lib.image(c.src.file).then(function (im) {
          if (!c.m && im.alpha) c.m = measure(c, im.alpha, im.w);
        }, function () {});
      });
    },
    // Play a state. opts: {rate, then, leap, restart}. Returns false (and changes nothing) when it has no clip.
    play: function (state, opts) {
      opts = opts || {};
      var c = this.lib.clip(this.id, this.scale, this.look, state);
      if (!c) return false;
      var same = c === this.clipRef && !this.done && !opts.restart;
      this.clipRef = c; this.state = state; this.done = false;
      if (!same) this.t = 0;
      this.rate = isNum(opts.rate, 0, 10) ? opts.rate : 1;
      this._then = safeId(opts.then) || c.then;
      this._leap = c.play === "once" && isNum(opts.leap, -4096, 4096) ? opts.leap : 0;
      this._leapDone = 0;
      return true;
    },
    // Natural speed of a traveling state at this actor's zoom (pixels a second at rate 1).
    speedOf: function (state) { return this.lib.speed(this.id, this.scale, this.look, state || this.state) * this.zoom; },
    face: function (dir) { if (dir === "left" || dir === "right") this.facing = dir; },
    setLook: function (look) {
      if (this.looks().indexOf(look) < 0 || look === this.look) return false;
      var keep = this.state, t = this.t;
      this.look = look; this._preload();
      if (!this.play(keep, { rate: this.rate })) this.play(this.states()[0]);
      else this.t = t;
      return true;
    },
    // Walk (or run) to x, y. opts: {state ("walk"), speed (pixels a second; the clip plays faster or slower to
    // match), rate (instead of speed), then (state to play on arrival)}. Returns false when it cannot travel.
    moveTo: function (x, y, opts) {
      opts = opts || {};
      var st = opts.state || "walk";
      if (!this.can(st)) st = "walk";
      if (!this.can(st)) return false;
      var natural = this.speedOf(st);
      if (!natural) return false;
      var rate = isNum(opts.rate, 0.05, 10) ? opts.rate : (isNum(opts.speed, 1, 1e5) ? opts.speed / natural : 1);
      if (this.state !== st || this.rate !== rate || this.done) this.play(st, { rate: rate });
      this.target = { x: x, y: isNum(y, -1e5, 1e5) ? y : this.y, speed: natural * rate, then: safeId(opts.then) };
      if (Math.abs(x - this.x) >= 0.5) this.face(x > this.x ? "right" : "left");
      if (this.stage.calm) this._arrive();
      return true;
    },
    stop: function (state) { this.target = null; if (state) this.play(state); },
    _arrive: function () {
      var tg = this.target;
      this.x = tg.x; this.y = tg.y; this.target = null;
      if (tg.then) this.play(tg.then);
      if (this.onarrive) this.onarrive(this);
    },
    frame: function () {
      var c = this.clipRef;
      if (!c) return 0;
      var n = c.src.frames, f = Math.floor(this.t * c.src.fps + 1e-9);
      if (c.play === "still" || n < 2) return 0;
      if (c.play === "once") return Math.min(n - 1, f);
      if (this.stage.calm || this.rate === 0) return 0;
      return ((f % n) + n) % n;
    },
    update: function (dt) {
      var c = this.clipRef;
      if (!c) return;
      if (c.play === "once" && !this.done) {
        var len = c.src.frames / c.src.fps, before = this.t;
        this.t += dt * (this.rate || 1);
        if (this._leap && c.m && c.m.air) {
          // spread the leap over the frames where the body is off the ground
          var a = c.m.air[0] / c.src.fps, b = (c.m.air[1] + 1) / c.src.fps;
          var p = Math.max(0, Math.min(1, (this.t - a) / (b - a)));
          var want = this._leap * p, step = want - this._leapDone;
          this.x += this.facing === "left" ? -step : step;
          this._leapDone = want;
        }
        if (this.t >= len && before < len + 1) this._finish();
      } else {
        this.t += dt * this.rate;
      }
      var tg = this.target;
      if (tg) {
        var dx = tg.x - this.x, dy = tg.y - this.y, d = Math.sqrt(dx * dx + dy * dy), go = tg.speed * dt;
        if (d <= go || d < 0.01) this._arrive();
        else {
          this.x += dx / d * go; this.y += dy / d * go;
          if (Math.abs(dx) >= 0.5) this.face(dx > 0 ? "right" : "left");
        }
      }
    },
    _finish: function () {
      var c = this.clipRef, m = c.m;
      this.done = true;
      if (this._leap && this._leapDone !== this._leap) {   // leap not yet spread (no air frames measured): finish it
        var rest = this._leap - this._leapDone;
        this.x += this.facing === "left" ? -rest : rest;
        this._leapDone = this._leap;
      }
      // the body has moved inside its cell: shift so the next clip starts where this one left off
      if (m && m.advance) {
        var adv = m.advance * this.zoom * (this.facing === c.faces ? 1 : -1);
        this.x += adv;
      }
      var st = this.state, next = this._then;
      if (next && this.can(next)) this.play(next);
      if (this.onend) this.onend(this, st);
    },
    // Where the current frame's pixel (col, row) is drawn, and the reverse. Used for drawing and hit tests.
    _place: function () {
      var c = this.clipRef, a = anchorOf(c), z = this.zoom;
      var flip = this.facing !== c.faces;
      return { c: c, fx: a[0], fy: a[1], z: z, flip: flip, X: Math.round(this.x), Y: Math.round(this.y) };
    },
    // The box of opaque pixels in this frame, in stage pixels: {x, y, w, h}. Whole cell when not measured.
    bounds: function () {
      if (!this.clipRef) return null;
      var p = this._place(), c = p.c, f = this.frame(), fr = c.m && c.m.frames[f];
      var b = fr ? fr.box : (c.src.crop || [0, 0, c.src.cw - 1, c.src.ch - 1]);
      var top = p.Y + (b[1] - p.fy - 1) * p.z, h = (b[3] - b[1] + 1) * p.z, w = (b[2] - b[0] + 1) * p.z;
      var left = p.flip ? p.X + (p.fx - b[2]) * p.z : p.X + (b[0] - p.fx) * p.z;
      return { x: left, y: top, w: w, h: h };
    },
    // True when x, y (stage pixels) is on the drawing (within 2 art pixels of an opaque one), or in its box when
    // the pixels cannot be read.
    hit: function (x, y) {
      var b = this.bounds();
      if (!b || !this.visible) return false;
      var pad = 2 * this.zoom;
      if (x < b.x - pad || x >= b.x + b.w + pad || y < b.y - pad || y >= b.y + b.h + pad) return false;
      var p = this._place(), c = p.c, rec = this.lib._settled[c.src.file];
      if (!rec || !rec.alpha) return true;   // pixels not readable (or not loaded yet): the box is the hit area
      var col = p.flip ? p.fx - Math.floor((x - p.X) / p.z) : p.fx + Math.floor((x - p.X) / p.z);
      var row = p.fy + 1 + Math.floor((y - p.Y) / p.z);
      var o = cellOrigin(c.src, this.frame(), rec.w);
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
        var cc = col + dx, rr = row + dy;
        if (cc < 0 || rr < 0 || cc >= c.src.cw || rr >= c.src.ch) continue;
        if (rec.alpha[(o.y + rr) * rec.w + o.x + cc] >= ALPHA_MIN) return true;
      }
      return false;
    },
    draw: function (g) {
      if (!this.visible || !this.clipRef) return;
      var p = this._place(), c = p.c, rec = this.lib._settled[c.src.file];
      if (!rec) return;
      var f = this.frame(), o = cellOrigin(c.src, f, rec.w);
      var sx0 = c.src.crop ? c.src.crop[0] : 0, sy0 = c.src.crop ? c.src.crop[1] : 0;
      var sw = c.src.crop ? c.src.crop[2] - sx0 + 1 : c.src.cw, sh = c.src.crop ? c.src.crop[3] - sy0 + 1 : c.src.ch;
      var dy = p.Y + (sy0 - p.fy - 1) * p.z;
      g.imageSmoothingEnabled = this.smooth;
      if (!p.flip) {
        g.drawImage(rec.img, o.x + sx0, o.y + sy0, sw, sh, p.X + (sx0 - p.fx) * p.z, dy, sw * p.z, sh * p.z);
      } else {
        g.save(); g.scale(-1, 1);
        // mirrored around the feet pixel: cell column c lands on [X + (fx - c) * z, + z)
        g.drawImage(rec.img, o.x + sx0, o.y + sy0, sw, sh, -p.X - (p.fx + 1 - sx0) * p.z, dy, sw * p.z, sh * p.z);
        g.restore();
      }
      g.imageSmoothingEnabled = false;
    }
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Stage

  // opts: targetHeight (logical pixels; the grid is at least this tall, and 1.6 times as wide, where the screen allows), floor: [top, bottom]
  // as fractions of the height (where feet may stand), headless: true (no canvas; tests and step() by hand),
  // width/height (headless size), colors: {light: {sky, floor, line}, dark: {...}} for the plain floor.
  function Stage(canvas, lib, opts) {
    opts = opts || {};
    this.lib = lib; this.canvas = canvas || null;
    this.actors = [];
    this.calm = false; this.paused = false; this.running = false;
    this.scheme = "light";
    this.pictureId = null;
    this.time = 0;
    this.onupdate = null; this.ondraw = null; this.onclick = null; this.onresize = null; this.ondrawback = null;
    this._floorFr = Array.isArray(opts.floor) && isNum(opts.floor[0], 0, 1) && isNum(opts.floor[1], 0, 1) ? opts.floor.slice() : [0.8, 0.96];
    this._targetH = isInt(opts.targetHeight, 50, 4096) ? opts.targetHeight : 360;
    this.zoom = isNum(opts.zoom, 0.1, 16) ? opts.zoom : 1;          // default zoom for new actors
    this.smooth = typeof opts.smooth === "boolean" ? opts.smooth : null;   // default smoothing (null: by zoom)
    this._colors = opts.colors || {
      light: { sky: "#fbf3e6", floor: "#efd9bd", line: "#d9b994" },
      dark: { sky: "#1c1426", floor: "#2c2036", line: "#4a3858" }
    };
    this.k = 1;
    if (opts.headless || !canvas) {
      this.width = isInt(opts.width, 1, 8192) ? opts.width : 640;
      this.height = isInt(opts.height, 1, 8192) ? opts.height : this._targetH;
      this._setFloor();
    } else {
      this.g = canvas.getContext("2d");
      this._watch();
      this.resize();
    }
  }
  Stage.prototype = {
    _setFloor: function () {
      this.floor = { top: Math.round(this.height * this._floorFr[0]), bottom: Math.round(this.height * this._floorFr[1]) };
    },
    add: function (id, opts) {
      if (!this.lib.has(id)) return null;
      var a = new Actor(this, id, opts || {});
      this.actors.push(a);
      return a;
    },
    remove: function (a) { var i = this.actors.indexOf(a); if (i >= 0) this.actors.splice(i, 1); },
    clear: function () { this.actors.length = 0; },
    // Top-most actor under a stage point, or null.
    actorAt: function (x, y) {
      var list = this._sorted();
      for (var i = list.length - 1; i >= 0; i--) if (list[i].hit(x, y)) return list[i];
      return null;
    },
    _sorted: function () {
      return this.actors.slice().sort(function (a, b) {
        var da = typeof a.depth === "number" ? a.depth : a.y, db = typeof b.depth === "number" ? b.depth : b.y;   // a page may set actor.depth
        return da - db || a.x - b.x;
      });
    },
    // A background picture id, or null for the plain floor.
    setBackground: function (id) {
      var pic = this.lib.background(id);
      this.pictureId = pic ? pic.id : null;
      if (pic) {
        var lib = this.lib;
        [pic.light, pic.dark, pic.layer && pic.layer.light, pic.layer && pic.layer.dark].forEach(function (im) { if (im) lib.image(im.file).catch(function () {}); });
      }
    },
    setScheme: function (s) { this.scheme = s === "dark" ? "dark" : "light"; },
    // A taller target means smaller sprites on screen (the grid has more pixels); always a whole number of device
    // pixels per stage pixel.
    setTargetHeight: function (h) { if (isInt(h, 50, 4096)) { this._targetH = h; this.resize(); } },
    // Client (page) coordinates to stage pixels.
    toStage: function (clientX, clientY) {
      if (!this.canvas) return { x: clientX, y: clientY };
      var r = this.canvas.getBoundingClientRect();
      return { x: (clientX - r.left) / (r.width || 1) * this.width, y: (clientY - r.top) / (r.height || 1) * this.height };
    },
    step: function (dt) {
      dt = Math.max(0, Math.min(MAX_DT, dt));
      if (!this.calm) this.time += dt;
      if (this.onupdate) this.onupdate(dt);
      for (var i = 0; i < this.actors.length; i++) this.actors[i].update(dt);
    },
    // The loop runs only while started, not paused and the page is visible (see _watch).
    start: function () { this.running = true; this._loop(); },
    stop: function () { this.running = false; this._loop(); },
    pause: function () { this.paused = true; this._loop(); },
    resume: function () { this.paused = false; this._loop(); },
    _loop: function () {
      var self = this, want = this.running && !this.paused && !!this.canvas && !document.hidden;
      if (!want) { if (this._raf) cancelAnimationFrame(this._raf); this._raf = 0; return; }
      if (this._raf) return;
      var last = null;
      function tick(now) {
        self.step(last === null ? 0 : (now - last) / 1000);
        self.draw();
        last = now;
        self._raf = requestAnimationFrame(tick);
      }
      this._raf = requestAnimationFrame(tick);
    },
    draw: function () {
      var g = this.g;
      if (!g) return;
      g.setTransform(this.k, 0, 0, this.k, 0, 0);
      g.imageSmoothingEnabled = false;
      this._drawBack(g);
      if (this.ondrawback) this.ondrawback(g);   // a page's own scenery, behind the actors
      var list = this._sorted();
      for (var i = 0; i < list.length; i++) list[i].draw(g);
      if (this.ondraw) this.ondraw(g);
    },
    _drawBack: function (g) {
      var W = this.width, H = this.height, pic = this.lib.background(this.pictureId), col = this._colors[this.scheme] || this._colors.light;
      var set = this.lib._settled;
      var main = pic && set[pic[this.scheme].file];
      if (!main) {
        g.fillStyle = col.sky; g.fillRect(0, 0, W, H);
        g.fillStyle = col.floor; g.fillRect(0, this.floor.top, W, H - this.floor.top);
        g.fillStyle = col.line; g.fillRect(0, this.floor.top, W, 1);
        return;
      }
      if (pic.fit === "tile") {
        var d = pic.drift, ox = d ? Math.round(this.time * d.x) : 0, oy = d ? Math.round(this.time * d.y) : 0;
        var tw = main.w, th = main.h;
        ox = ((ox % tw) + tw) % tw; oy = ((oy % th) + th) % th;
        for (var y = oy - th; y < H; y += th) for (var x = ox - tw; x < W; x += tw) g.drawImage(main.img, x, y);
        return;
      }
      // cover, anchored at the bottom so the ground stays in view
      var s = Math.max(W / main.w, H / main.h), dw = Math.ceil(main.w * s), dh = Math.ceil(main.h * s);
      var dx = Math.floor((W - dw) / 2), dyy = H - dh;
      g.drawImage(main.img, dx, dyy, dw, dh);
      var lay = pic.layer && set[pic.layer[this.scheme].file];
      if (lay) {
        var dr = pic.layer.drift, off = dr ? Math.round((this.time * dr.x * s) % dw) : 0;
        g.drawImage(lay.img, dx + off, dyy, dw, dh);
        if (off) g.drawImage(lay.img, dx + off - (off > 0 ? dw : -dw), dyy, dw, dh);
      }
    },
    // Fit the grid to the canvas's box: a whole number of device pixels per stage pixel.
    resize: function () {
      var c = this.canvas;
      if (!c) return;
      var box = c.parentNode && c.parentNode.getBoundingClientRect ? c.parentNode.getBoundingClientRect() : { width: 640, height: 360 };
      var dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
      var dw = Math.max(1, Math.floor(box.width * dpr)), dh = Math.max(1, Math.floor(box.height * dpr));
      var k = Math.max(1, Math.floor(Math.min(dh / this._targetH, dw / (this._targetH * 1.6))));   // narrow screens count too
      var W = Math.max(1, Math.floor(dw / k)), H = Math.max(1, Math.floor(dh / k));
      if (W === this.width && H === this.height && k === this.k) return;
      var oldW = this.width;
      this.k = k; this.width = W; this.height = H;
      c.width = W * k; c.height = H * k;
      c.style.width = (W * k / dpr) + "px"; c.style.height = (H * k / dpr) + "px";
      this._setFloor();
      var self = this;
      this.actors.forEach(function (a) {
        if (oldW) a.x = Math.min(W - 1, Math.max(0, a.x * W / oldW));
        a.y = Math.min(self.floor.bottom, Math.max(self.floor.top, a.y));
        if (a.target) { a.target.x = Math.min(W, Math.max(0, a.target.x)); a.target.y = Math.min(self.floor.bottom, Math.max(self.floor.top, a.target.y)); }
      });
      if (this.onresize) this.onresize(this);
      this.draw();
    },
    _watch: function () {
      var self = this, c = this.canvas;
      if (window.matchMedia) {
        var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        self.calm = !!mq.matches;
        if (mq.addEventListener) mq.addEventListener("change", function () { self.calm = !!mq.matches; });
      }
      document.addEventListener("visibilitychange", function () { self._loop(); });
      if (typeof ResizeObserver !== "undefined" && c.parentNode) new ResizeObserver(function () { self.resize(); }).observe(c.parentNode);
      else window.addEventListener("resize", function () { self.resize(); });
      c.addEventListener("click", function (e) {
        var p = self.toStage(e.clientX, e.clientY), a = self.actorAt(p.x, p.y);
        if (a && a.onclick) a.onclick(a, p);
        if (self.onclick) self.onclick(a, p, e);
      });
    }
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Settings read from a page address. spec: {key: {ids: [...]} | {min, max} (whole numbers) | {text: cleaner}, def: value}.
  // A text cleaner gets the raw value (at most 64 characters) and returns the cleaned string, or "" for the default.
  // Anything unknown, too long or out of range gives the default. Returns a plain object of every key in spec.
  function readSettings(search, spec) {
    var got = Object.create(null), out = {};
    String(search || "").replace(/^\?/, "").split("&").forEach(function (pair) {
      if (!pair || pair.length > 200) return;
      var i = pair.indexOf("="), k, v;
      try { k = decodeURIComponent((i < 0 ? pair : pair.slice(0, i)).replace(/\+/g, " ")); v = i < 0 ? "" : decodeURIComponent(pair.slice(i + 1).replace(/\+/g, " ")); }
      catch (e) { return; }
      if (own(spec, k) && !(k in got)) got[k] = v;
    });
    Object.keys(spec).forEach(function (k) {
      var s = spec[k], v = got[k], val = s.def;
      if (typeof v === "string" && v.length <= 64) {
        if (Array.isArray(s.ids)) { if (s.ids.indexOf(v) >= 0) val = v; }
        else if (isNum(s.min, -1e9, 1e9) && /^-?\d{1,9}$/.test(v)) { var n = parseInt(v, 10); if (n >= s.min && n <= s.max) val = n; }
        else if (typeof s.text === "function") { var tx = s.text(v); if (typeof tx === "string" && tx) val = tx; }   // free text: the page's own cleaner
      }
      out[k] = val;
    });
    return out;
  }
  // The query string for a settings object, leaving out values equal to their default.
  function writeSettings(values, spec) {
    var parts = [];
    Object.keys(spec).forEach(function (k) {
      if (own(values, k) && values[k] !== spec[k].def) parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(values[k])));
    });
    return parts.length ? "?" + parts.join("&") : "";
  }

  function getJSON(name) {
    return fetch(name, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error("could not read " + name); return r.json(); });
  }
  // Fetch the data files (fixed names, this folder) and build a library. opts.backgrounds: also read backgrounds.
  function load(opts) {
    opts = opts || {};
    var want = [getJSON("catalog-v1.json"), getJSON("characters-v1.json")];
    if (opts.backgrounds) want.push(getJSON("backgrounds-v1.json").catch(function () { return null; }));
    return Promise.all(want).then(function (r) { return fromData(r[0], r[1], r[2] || null); });
  }

  root.HexStage = {
    version: "1.0.0",
    load: load,
    fromData: fromData,
    createStage: function (canvas, lib, opts) { return new Stage(canvas, lib, opts); },
    readSettings: readSettings,
    writeSettings: writeSettings,
    measure: measure,
    safeFile: safeFile,
    safeId: safeId,
    FALLBACK_FACTOR: FALLBACK_FACTOR,
    STRIDE_GUESS: STRIDE_GUESS
  };
})(typeof window !== "undefined" ? window : this);
