/* party.js: the dance party demo (party.html). Uses hexmachine-stage.js. Plain JavaScript, one global: HexParty.
 *
 * A crowd of large Oranges, each in a costume, dances on a rooftop at night. Everything moves to one beat
 * (beats a minute from a short fixed list): the floor tiles, the bulbs, the banner letters and the cats.
 *   A look with its own "dance" clip plays it two frames a beat; each cat starts a frame or two apart.
 *   A look without one holds its own still and bobs and turns on the beat instead (never plain's dance clip,
 *   which would show the wrong costume).
 *   A click (or a cat's button) starts a move, picked at random and never the same twice running:
 *   hop, spin, double time, shimmy, big jump, bow, and for the plain cat also wave and cheer.
 *   A move is timed in beats and always ends with the cat back on his spot, back in his dance loop.
 * Reduced motion: no flashing, no beams, no confetti; cats hold a pose and a click shows one other pose and back.
 * No timers of its own: everything runs from the stage's frame loop, which stops while the page is hidden.
 */
(function (root) {
  "use strict";

  var TEMPOS = { slow: 96, party: 124, fast: 140 };
  var BANNER_DEF = "ORANGE PARTY!", BANNER_MAX = 28, MAX_CATS = 12;
  var FLOOR = [0.66, 0.95];          // where feet stand, as fractions of the stage height
  var ART_H = 250, ART_W = 220;      // the size of one large drawing at zoom 1, near enough, for the layout
  var FPB = 2;                       // dance frames a beat
  var LEN = { hop: 2, spin: 2, double: 8, shimmy: 2, jump: 2, bow: 2, wave: 2, cheer: 2, pose: 3 };   // beats
  var COMMON = ["hop", "spin", "double", "shimmy", "jump", "bow"];
  var NAMES = { discgolfer: "disc golfer", pointguard: "point guard", newyear: "New Year" };
  var GLOW = [[255, 63, 164], [255, 176, 0], [63, 224, 255], [155, 92, 255], [77, 255, 138], [255, 90, 60]];

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function hash(a, b) { var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }
  function flip(dir) { return dir === "left" ? "right" : "left"; }

  // The banner words: only A-Z, a-z, 0-9, space and ! ? ' . , - are kept, at most 28 characters.
  function cleanBanner(s) {
    return String(s == null ? "" : s).replace(/[^A-Za-z0-9 !?'.,-]/g, "").replace(/ +/g, " ").trim().slice(0, BANNER_MAX).trim();
  }
  function bannerOrDefault(s) { return cleanBanner(s) || BANNER_DEF; }

  // A costume: a large look with its own still or its own dance (the face-only looks are not costumes).
  function own(lib, look, state) { var c = lib.clip("orange", "large", look, state); return !!c && c.look === look; }
  function costumes(lib) { return lib.looks("orange", "large").filter(function (l) { return own(lib, l, "sit") || own(lib, l, "dance"); }); }
  function lookName(l) { return NAMES[l] || l; }
  function catLabel(l) { return l === "plain" ? "Orange" : "Orange the " + lookName(l); }

  // A repeatable shuffle, so a "mix" number in the address always gives the same costumes.
  function seeded(seed) {
    var s = (seed >>> 0) + 0x9e3779b9;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Costumes for n cats: everyone in one look, or a shuffle (all different while there are enough looks).
  function assign(list, n, look, mix) {
    var out = [], i;
    if (look !== "mix") { for (i = 0; i < n; i++) out.push(look); return out; }
    var r = seeded(mix), order = list.slice();
    for (i = order.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = order[i]; order[i] = order[j]; order[j] = x; }
    for (i = 0; i < n; i++) out.push(order[i % order.length]);
    return out;
  }
  // A mix number that gives every cat a costume other than the one he has on.
  function randomMix(list, n, current) {
    var m = Math.floor(Math.random() * 10000);
    for (var tries = 0; tries < 500 && list.length > 1; tries++) {
      var a = assign(list, n, "mix", m), ok = true;
      for (var i = 0; i < n; i++) if (a[i] === current[i]) ok = false;
      if (ok) return m;
      m = Math.floor(Math.random() * 10000);
    }
    return m;
  }

  // The settings a page address may carry, checked against the loaded files.
  function settingsSpec(lib) {
    var bgs = ["disco"].concat(lib.backgrounds().map(function (b) { return b.id; }));
    return {
      n: { min: 1, max: MAX_CATS, def: 7 },
      look: { ids: ["mix"].concat(costumes(lib)), def: "mix" },
      mix: { min: 0, max: 9999, def: 0 },
      bg: { ids: bgs, def: "disco" },
      tempo: { ids: Object.keys(TEMPOS), def: "party" },
      banner: { text: cleanBanner, def: BANNER_DEF }
    };
  }
  // How many cats to start with: fewer on a narrow stage (a phone). An address with a valid n still wins.
  function defaultCount(width) { return width < 480 ? 4 : 7; }
  function readSettings(lib, search) { return HexStage.readSettings(search, settingsSpec(lib)); }

  // ---------------------------------------------------------------------------------------------------------------
  // The party: the crowd, the beat, the moves and the scenery.

  function Party(stage, lib) {
    this.stage = stage; this.lib = lib;
    this.bpm = TEMPOS.party; this.beat = 0; this.clock = 0;
    this.banner = BANNER_DEF;
    this.cats = []; this.bits = []; this.lastAll = null; this.wasCalm = stage.calm;
    this.scene = makeScene();
    var self = this;
    stage.onupdate = function (dt) { self.update(dt); };
    stage.ondrawback = function (g) { self.drawBack(g); };
    stage.ondraw = function (g) { self.drawFront(g); };
    stage.onresize = function () { self.layout(); };
  }
  Party.prototype = {
    rate: function (a) { var c = a.clip(); return this.bpm / 60 * FPB / (c ? c.src.fps : 4); },
    // Costumes for the crowd, cat by cat; cats already on stage keep their place.
    setCast: function (looks) {
      var st = this.stage;
      for (var i = 0; i < looks.length; i++) {
        var a = this.cats[i];
        if (a) a.setLook(looks[i]);
        else if ((a = st.add("orange", { scale: "large", look: looks[i], zoom: 0.5 }))) { a.data.off = i % 3; a.data.phase = (i % 4) * 0.04; this.cats.push(a); }
        else continue;
        this.base(a);
      }
      while (this.cats.length > looks.length) st.remove(this.cats.pop());
      this.layout();
    },
    // Back to the resting loop: his own dance, else his own still (else whatever he has).
    base: function (a) {
      var d = a.data, lib = this.lib;
      d.move = null;
      d.dances = own(lib, a.look, "dance");
      if (d.dances) {
        a.play("dance", { restart: true });
        a.rate = this.rate(a);
        a.t = (FPB * this.beat + (d.off || 0)) / a.clip().src.fps;   // on the beat, a frame or two from his neighbors
      } else if (!(own(lib, a.look, "sit") && a.play("sit", { restart: true }))) a.play(a.states()[0], { restart: true });
      a.face(d.facing || "right");
    },
    // Rows from back to front: smaller and higher at the back. Every cat gets a home spot, a zoom and a depth.
    layout: function () {
      var st = this.stage, W = st.width, n = this.cats.length, rows, r, j, k = 0;
      if (!n) return;
      if (n <= 3) rows = [n];
      else if (n <= 7) rows = [Math.floor(n / 2), n - Math.floor(n / 2)];
      else { var back = Math.floor(n / 3), front = Math.ceil((n - back) / 2); rows = [back, n - back - front, front]; }
      var zoom = 0.46 * st.height / ART_H;
      for (r = 0; r < rows.length; r++) {
        var f = rows.length === 1 ? 1 : r / (rows.length - 1), s = 0.68 + 0.32 * f;
        zoom = Math.min(zoom, 1.25 * 0.94 * W / (rows[r] * ART_W * s));
      }
      for (r = 0; r < rows.length; r++) {
        var fr = rows.length === 1 ? 1 : r / (rows.length - 1), sc = 0.68 + 0.32 * fr, c = rows[r];
        var y = st.floor.top + (rows.length === 1 ? 0.75 : fr) * (st.floor.bottom - st.floor.top);
        // a row as long as the one in front of it stands in the gaps between those cats (outer ones step outward)
        var weave = r < rows.length - 1 && c === rows[r + 1] && (rows.length - 1 - r) % 2 === 1;
        var gap = weave ? Math.min(0.94 / (c + 1), 0.24) : Math.min(0.94 / c, 0.24);
        for (j = 0; j < c; j++, k++) {
          var a = this.cats[k], d = a.data, u = j - (c - 1) / 2;
          if (weave) u += j < c / 2 ? -0.5 : 0.5;
          d.hx = W * (0.5 + u * gap); d.hy = y;
          a.zoom = zoom * sc; a.smooth = true; d.L = ART_H * a.zoom;
          a.depth = y + j * 0.01;
          d.facing = Math.abs(d.hx - W / 2) < W * 0.03 ? (k % 2 ? "left" : "right") : (d.hx < W / 2 ? "right" : "left");
          a.face(d.facing); a.x = d.hx; a.y = d.hy;
        }
      }
    },
    movesFor: function (a) {
      var lib = this.lib;
      return COMMON.concat(a.look !== "plain" ? [] : ["wave", "cheer"].filter(function (m) { return own(lib, "plain", m); }));
    },
    // Start a move (a name, or a random one, not the last one again). delay: seconds before it starts.
    move: function (a, name, delay) {
      var d = a.data, calm = this.stage.calm, list = calm ? ["pose"] : this.movesFor(a);
      if (list.indexOf(name) < 0) {
        var fresh = list.filter(function (m) { return m !== d.last; });
        name = pick(fresh.length ? fresh : list);
      }
      this.base(a);
      d.move = { name: name, start: this.clock + (delay || 0), len: calm ? 1.6 : LEN[name] * 60 / this.bpm, begun: false, burst: false };
      d.last = name;
      return name;
    },
    // Everybody does the same move, in a wave from left to right.
    everybody: function () {
      var self = this, W = this.stage.width || 1, spb = 60 / this.bpm;
      var name = this.stage.calm ? "pose" : pick(COMMON.filter(function (m) { return m !== self.lastAll; }));
      this.lastAll = name;
      this.cats.forEach(function (a) { self.move(a, name, (a.data.hx / W) * spb * 1.5); });
      return name;
    },
    // First frame of a move: the clip changes a move needs.
    begin: function (a, m) {
      var d = a.data, lib = this.lib;
      m.begun = true;
      if (m.name === "double" && d.dances) a.rate = 2 * this.rate(a);
      else if ((m.name === "bow" || m.name === "pose") && d.dances && own(lib, a.look, "sit")) a.play("sit", { restart: true });
      else if (m.name === "pose" && a.look === "plain" && own(lib, "plain", "wave")) a.play("wave", { restart: true });
      else if (m.name === "wave" || m.name === "cheer") a.play(m.name, { restart: true });
      else if (m.name === "jump" && a.look === "plain" && own(lib, "plain", "jump")) a.play("jump", { restart: true });
    },
    update: function (dt) {
      var calm = this.stage.calm, i;
      this.clock += dt;
      if (!calm) this.beat += dt * this.bpm / 60;
      if (calm !== this.wasCalm) { this.wasCalm = calm; this.bits.length = 0; for (i = 0; i < this.cats.length; i++) this.base(this.cats[i]); }
      for (i = 0; i < this.cats.length; i++) this.pose(this.cats[i], calm);
      var g = 600 * this.stage.height / 400, H = this.stage.height;
      for (i = this.bits.length - 1; i >= 0; i--) {
        var b = this.bits[i];
        b.vy += g * dt; b.vx *= 1 - 1.5 * dt; b.vy = Math.min(b.vy, 90 * H / 400);
        b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; b.life -= dt;
        if (b.life <= 0 || b.y > H + 10) this.bits.splice(i, 1);
      }
    },
    // Where a cat is this frame: home, plus the beat's bob, plus his move.
    pose: function (a, calm) {
      var d = a.data, m = d.move, L = d.L || 100, dx = 0, dy = 0, face = d.facing || "right";
      if (m && this.clock >= m.start + m.len) { this.base(a); m = null; }
      var p = m && this.clock >= m.start ? (this.clock - m.start) / m.len : -1;
      if (p >= 0 && !m.begun) this.begin(a, m);
      if (!calm) {
        var beat = (this.beat + (d.phase || 0)) * (p >= 0 && m.name === "double" ? 2 : 1), fr = beat - Math.floor(beat);
        dy = -Math.sin(Math.PI * fr) * L * (d.dances ? 0.015 : 0.045);
        if (!d.dances) { dx = Math.sin(Math.PI * beat / 2) * L * 0.03; if (Math.floor(beat / 4) % 2) face = flip(face); }
      }
      if (p >= 0) {
        var n = m.name, arc = Math.sin(Math.PI * p);
        if (n === "hop") dy = -0.16 * L * Math.abs(Math.sin(2 * Math.PI * p));
        else if (n === "spin") { face = Math.floor(p * 8) % 2 ? flip(d.facing) : d.facing; dy = -0.06 * L * arc; }
        else if (n === "shimmy") dx = Math.sin(12 * Math.PI * p) * 0.07 * L * arc;
        else if (n === "jump") {
          dy = -0.55 * L * 4 * p * (1 - p); dx = 0;
          if (p >= 0.5 && !m.burst) { m.burst = true; this.burst(d.hx, d.hy - 1.1 * L, 36); }
        } else if (n === "bow") { dy = 0.04 * L * arc; dx = 0; }
        else if (n === "cheer") dy = -0.12 * L * Math.abs(Math.sin(2 * Math.PI * p));
        else if (n === "pose" && !(d.dances && own(this.lib, a.look, "sit")) && a.look !== "plain") face = flip(d.facing);
      }
      a.face(face);
      a.x = d.hx + dx; a.y = d.hy + dy;
    },
    // Confetti where something happened (none with reduced motion).
    burst: function (x, y, n) {
      if (this.stage.calm) return;
      var s = this.stage.height / 400;
      for (var i = 0; i < n && this.bits.length < 500; i++) {
        var ang = Math.random() * Math.PI * 2, sp = (60 + Math.random() * 200) * s;
        this.bits.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 140 * s, r: Math.random() * 6, vr: (Math.random() - 0.5) * 20,
          c: rgba(pick(GLOW), 1), w: (3.5 + Math.random() * 3) * s, h: (5 + Math.random() * 4) * s, life: 2 + Math.random() * 1.5 });
      }
    },

    // ---- drawing ----
    drawBack: function (g) {
      var st = this.stage, W = st.width, H = st.height, calm = st.calm, t = calm ? 0 : this.clock;
      var b = calm ? 0 : Math.floor(this.beat), pulse = calm ? 0.45 : Math.pow(1 - (this.beat - Math.floor(this.beat)), 2);
      var hz = st.floor.top - 0.05 * H, sc = this.scene, i;
      if (!st.pictureId) {
        drawSky(g, W, H, hz, sc, t);
        drawFloor(g, W, H, hz, b, pulse, calm);
      } else { g.fillStyle = "rgba(8,4,26,0.35)"; g.fillRect(0, 0, W, H); }
      var bx = W / 2, by = 0.22 * H, br = 0.05 * H;
      if (!calm) drawBeams(g, W, H, bx, by, t);
      drawBalloons(g, W, H, sc, t);
      drawBunting(g, W, H, t);
      drawBulbs(g, W, H, b, pulse, calm);
      drawBall(g, bx, by, br, t, b, calm);
      drawBanner(g, W, H, this.banner, this.beat, calm);
      for (i = 0; i < this.cats.length; i++) {   // shadows (and a pool of light) under every cat
        var a = this.cats[i], d = a.data, lift = Math.max(0, Math.min(0.6, (d.hy - a.y) / (d.L || 1))), rx = 0.2 * (d.L || 1) * (1 - lift);
        if (!calm) { g.fillStyle = rgba(GLOW[(i + b) % GLOW.length], 0.16 * pulse + 0.05); ellipse(g, d.hx, d.hy, 0.3 * d.L, 0.07 * d.L); }
        g.fillStyle = "rgba(0,0,0," + (0.5 - lift * 0.5) + ")"; ellipse(g, a.x, d.hy, rx, rx * 0.22);
      }
    },
    drawFront: function (g) {
      for (var i = 0; i < this.bits.length; i++) {
        var b = this.bits[i], w = Math.max(0.6, b.w * Math.abs(Math.cos(b.r)));
        g.globalAlpha = Math.min(1, b.life);
        g.fillStyle = b.c; g.fillRect(b.x - w / 2, b.y - b.h / 2, w, b.h);
      }
      g.globalAlpha = 1;
    }
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Scenery, drawn with the canvas only. Units are stage pixels; positions are fractions of the stage.

  function makeScene() {
    var r = seeded(2412), sc = { stars: [], towers: [], balloons: [] }, i, x = -0.02;
    for (i = 0; i < 80; i++) sc.stars.push([r(), r() * 0.8, 0.4 + r() * 1.1, r() * 6]);
    while (x < 1.02) {
      var w = 0.04 + r() * 0.07, h = 0.05 + r() * 0.16, win = [];
      for (var u = 0.15; u < 0.85; u += 0.22) for (var v = 0.12; v < 0.95; v += 0.13) if (r() < 0.35) win.push([u, v]);
      sc.towers.push([x, w, h, win, r() < 0.5 ? "#150d2e" : "#1b1236"]);
      x += w + r() * 0.01;
    }
    for (i = 0; i < 8; i++) sc.balloons.push([i % 2 ? 0.88 + r() * 0.1 : 0.02 + r() * 0.1, r(), 0.035 + r() * 0.03, GLOW[i % GLOW.length], 0.03 + r() * 0.012]);
    return sc;
  }
  function ellipse(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); g.fill(); }
  function sag(x0, y0, x1, y1, s, u) { return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + s * 4 * u * (1 - u)]; }

  function drawSky(g, W, H, hz, sc, t) {
    var gr = g.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, "#06051a"); gr.addColorStop(0.65, "#1d1145"); gr.addColorStop(1, "#47205f");
    g.fillStyle = gr; g.fillRect(0, 0, W, hz + 1);
    g.fillStyle = "#fff6d8";
    sc.stars.forEach(function (s) {
      g.globalAlpha = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.3 + s[3]));
      g.fillRect(s[0] * W, s[1] * hz * 0.8, s[2] * H / 400, s[2] * H / 400);
    });
    g.globalAlpha = 1;
    g.fillStyle = "#f6edc8"; ellipse(g, 0.84 * W, 0.34 * H, 0.04 * H, 0.04 * H);
    g.fillStyle = "#1d1145"; ellipse(g, 0.84 * W + 0.016 * H, 0.335 * H, 0.034 * H, 0.034 * H);
    sc.towers.forEach(function (tw) {
      var x = tw[0] * W, w = tw[1] * W, h = tw[2] * H, top = hz - h;
      g.fillStyle = tw[4]; g.fillRect(x, top, w, h + 1);
      g.fillStyle = "rgba(255,206,120,0.75)";
      tw[3].forEach(function (p) { g.fillRect(x + p[0] * w, top + p[1] * h, Math.max(1, 0.012 * H), Math.max(1, 0.014 * H)); });
    });
    g.fillStyle = "#2a1c40"; g.fillRect(0, hz - 0.012 * H, W, 0.05 * H);              // the parapet
    g.fillStyle = "#58407a"; g.fillRect(0, hz - 0.012 * H, W, Math.max(1, 0.004 * H));
  }
  function drawFloor(g, W, H, hz, b, pulse, calm) {
    var top = hz + 0.035 * H, gr = g.createLinearGradient(0, top, 0, H);
    gr.addColorStop(0, "#1b1130"); gr.addColorStop(1, "#0b0714");
    g.fillStyle = gr; g.fillRect(0, top, W, H - top);
    var R = 5, C = 8, tl = 0.18 * W, tr = 0.82 * W, bl = -0.14 * W, brr = 1.14 * W, y0 = top + 0.01 * H;
    function at(u, v) { var yy = y0 + (H - y0) * Math.pow(v, 1.25), l = tl + (bl - tl) * v, r = tr + (brr - tr) * v; return [l + (r - l) * u, yy]; }
    for (var i = 0; i < R; i++) for (var j = 0; j < C; j++) {
      var p = [at(j / C, i / R), at((j + 1) / C, i / R), at((j + 1) / C, (i + 1) / R), at(j / C, (i + 1) / R)];
      var lit = hash(i * 3 + j, b) > 0.45, col = GLOW[(i * 2 + j + b) % GLOW.length];
      g.fillStyle = rgba(col, lit ? (calm ? 0.22 : 0.18 + 0.45 * pulse) : 0.07);
      g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.lineTo(p[1][0], p[1][1]); g.lineTo(p[2][0], p[2][1]); g.lineTo(p[3][0], p[3][1]); g.closePath(); g.fill();
      g.strokeStyle = "rgba(10,5,20,0.9)"; g.lineWidth = Math.max(1, 0.005 * H); g.stroke();
    }
  }
  function drawBeams(g, W, H, bx, by, t) {
    g.save(); g.globalCompositeOperation = "lighter";
    for (var k = 0; k < 6; k++) {
      var ang = Math.PI / 2 + Math.sin(t * 0.55 + k * 1.7) * 1.05, sp = 0.06, len = 1.3 * H, col = GLOW[k];
      var ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len, gr = g.createLinearGradient(bx, by, ex, ey);
      gr.addColorStop(0, rgba(col, 0.32)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.beginPath(); g.moveTo(bx, by);
      g.lineTo(bx + Math.cos(ang - sp) * len, by + Math.sin(ang - sp) * len); g.lineTo(bx + Math.cos(ang + sp) * len, by + Math.sin(ang + sp) * len);
      g.closePath(); g.fill();
    }
    g.restore();
  }
  function drawBalloons(g, W, H, sc, t) {
    sc.balloons.forEach(function (bl, i) {
      var r = bl[4] * H, x = bl[0] * W + Math.sin(t * 0.9 + i) * 0.01 * W;
      var y = H * 1.15 - (((bl[1] + t * bl[2]) % 1.4) * H);
      g.strokeStyle = "rgba(255,255,255,0.45)"; g.lineWidth = Math.max(0.6, 0.002 * H);
      g.beginPath(); g.moveTo(x, y + r); g.quadraticCurveTo(x + r * 0.6, y + r * 2, x, y + r * 3.2); g.stroke();
      g.fillStyle = rgba(bl[3], 0.92); ellipse(g, x, y, r * 0.84, r);
      g.beginPath(); g.moveTo(x, y + r * 0.95); g.lineTo(x - r * 0.18, y + r * 1.2); g.lineTo(x + r * 0.18, y + r * 1.2); g.closePath(); g.fill();
      g.fillStyle = "rgba(255,255,255,0.45)"; ellipse(g, x - r * 0.3, y - r * 0.38, r * 0.18, r * 0.28);
    });
  }
  function drawBunting(g, W, H, t) {
    var cols = ["#ff4f9a", "#ffd23f", "#3fe0ff", "#9b5cff", "#4dff8a", "#ff7a3c"];
    [[0, 0.01, 0.5, 0.05], [0.5, 0.05, 1, 0.01]].forEach(function (s, si) {
      var x0 = s[0] * W, y0 = s[1] * H, x1 = s[2] * W, y1 = s[3] * H, dep = 0.16 * H, n = 9, k, prev = sag(x0, y0, x1, y1, dep, 0);
      g.strokeStyle = "#d9c9ef"; g.lineWidth = Math.max(0.8, 0.003 * H); g.beginPath(); g.moveTo(prev[0], prev[1]);
      for (k = 1; k <= 20; k++) { var q = sag(x0, y0, x1, y1, dep, k / 20); g.lineTo(q[0], q[1]); }
      g.stroke();
      for (k = 0; k < n; k++) {
        var a = sag(x0, y0, x1, y1, dep, (k + 0.15) / n), b = sag(x0, y0, x1, y1, dep, (k + 0.85) / n);
        var tip = [(a[0] + b[0]) / 2 + Math.sin(t * 3 + k + si) * 0.004 * H, (a[1] + b[1]) / 2 + 0.055 * H];
        g.fillStyle = cols[(k + si * 3) % cols.length];
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(tip[0], tip[1]); g.closePath(); g.fill();
      }
    });
  }
  function drawBulbs(g, W, H, b, pulse, calm) {
    var r = 0.011 * H, n = 7;
    for (var s = 0; s < 3; s++) {
      var x0 = s * W / 3, x1 = (s + 1) * W / 3, y = 0.02 * H, dep = 0.07 * H, k;
      g.strokeStyle = "#0e0a18"; g.lineWidth = Math.max(0.8, 0.003 * H); g.beginPath(); g.moveTo(x0, y);
      for (k = 1; k <= 16; k++) { var q = sag(x0, y, x1, y, dep, k / 16); g.lineTo(q[0], q[1]); }
      g.stroke();
      for (k = 0; k < n; k++) {
        var p = sag(x0, y, x1, y, dep, (k + 0.5) / n), col = GLOW[(k + s * 2) % GLOW.length], on = calm || (k + s * n + b) % 3 !== 0;
        if (on) {
          var gr = g.createRadialGradient(p[0], p[1] + r, 0, p[0], p[1] + r, r * 4);
          gr.addColorStop(0, rgba(col, calm ? 0.35 : 0.25 + 0.4 * pulse)); gr.addColorStop(1, rgba(col, 0));
          g.fillStyle = gr; g.fillRect(p[0] - r * 4, p[1] - r * 3, r * 8, r * 8);
        }
        g.fillStyle = "#2b2633"; g.fillRect(p[0] - r * 0.45, p[1] - r * 0.2, r * 0.9, r * 0.7);
        g.fillStyle = on ? rgba(col, 1) : rgba(col, 0.3); ellipse(g, p[0], p[1] + r * 1.2, r * 0.75, r);
      }
    }
  }
  function drawBall(g, bx, by, R, t, b, calm) {
    g.strokeStyle = "#cfc6dd"; g.lineWidth = Math.max(0.8, R * 0.05);
    g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx, by - R); g.stroke();
    g.save(); g.beginPath(); g.arc(bx, by, R, 0, Math.PI * 2); g.clip();
    g.fillStyle = "#3c3654"; g.fillRect(bx - R, by - R, 2 * R, 2 * R);
    var f = R / 4.5, rot = t * R * 0.5, shift = rot % f, base = Math.floor(rot / f);
    for (var row = -5; row < 5; row++) {
      var y = by + row * f, half = Math.sqrt(Math.max(0, R * R - (row * f + f / 2) * (row * f + f / 2)));
      for (var c = -6; c < 6; c++) {
        var x = bx + c * f + shift;
        if (x + f < bx - half || x > bx + half) continue;
        var h = hash(row, c - base), lit = calm ? h : (h + b * 0.37) % 1, v = Math.round(110 + 140 * lit * (1 - Math.abs(x - bx) / R * 0.4));
        g.fillStyle = "rgb(" + v + "," + v + "," + Math.min(255, v + 14) + ")";
        g.fillRect(x + 0.4, y + 0.4, f - 0.8, f - 0.8);
      }
    }
    var gr = g.createRadialGradient(bx - R * 0.35, by - R * 0.4, 0, bx, by, R);
    gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(0.5, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(10,0,30,0.45)");
    g.fillStyle = gr; g.fillRect(bx - R, by - R, 2 * R, 2 * R);
    g.restore();
    if (!calm) {   // a twinkle that hops round the ball on the beat
      var a = b * 2.4, sx = bx + Math.cos(a) * R * 0.6, sy = by + Math.sin(a) * R * 0.5, s = R * 0.5;
      g.fillStyle = "rgba(255,255,255,0.9)"; g.fillRect(sx - s, sy - 0.6, 2 * s, 1.2); g.fillRect(sx - 0.6, sy - s, 1.2, 2 * s);
    }
  }
  function drawBanner(g, W, H, words, beat, calm) {
    var cy = 0.105 * H, bh = 0.1 * H, fs = bh * 0.6, i;
    var font = function (px) { return "900 " + px.toFixed(1) + "px 'Arial Black', 'Avenir Next', system-ui, sans-serif"; };
    g.font = font(fs);
    var tw = g.measureText(words).width;
    if (tw > 0.66 * W) { fs *= 0.66 * W / tw; g.font = font(fs); tw = g.measureText(words).width; }
    var bw = tw + 2.2 * fs, x0 = W / 2 - bw / 2, tail = 0.9 * bh;
    g.fillStyle = "#a3255f";   // the folded tails
    [[x0 - tail * 0.7, x0 + tail * 0.3, -1], [x0 + bw + tail * 0.7, x0 + bw - tail * 0.3, 1]].forEach(function (s) {
      g.beginPath(); g.moveTo(s[1], cy - bh * 0.25); g.lineTo(s[0], cy - bh * 0.25); g.lineTo(s[0] + s[2] * tail * 0.3, cy + bh * 0.25);
      g.lineTo(s[0], cy + bh * 0.75); g.lineTo(s[1], cy + bh * 0.75); g.closePath(); g.fill();
    });
    var gr = g.createLinearGradient(x0, 0, x0 + bw, 0);
    gr.addColorStop(0, "#ff4f9a"); gr.addColorStop(0.5, "#ff7a3c"); gr.addColorStop(1, "#ff4f9a");
    g.fillStyle = gr; g.fillRect(x0, cy - bh / 2, bw, bh);
    g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(x0, cy - bh / 2, bw, bh * 0.12);
    g.textBaseline = "middle"; g.textAlign = "left"; g.lineJoin = "round"; g.lineWidth = fs * 0.16; g.strokeStyle = "#4a0d2c";
    var x = W / 2 - tw / 2, n = words.length;
    for (i = 0; i < n; i++) {
      var ch = words.charAt(i), w = g.measureText(ch).width;
      var dy = calm ? 0 : -Math.max(0, Math.sin(Math.PI * (beat - i / n * 2))) * 0.09 * bh;
      g.strokeText(ch, x, cy + dy + fs * 0.04); g.fillStyle = "#fff7e0"; g.fillText(ch, x, cy + dy + fs * 0.04);
      x += w;
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The page

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function options(select, list) {
    while (select.firstChild) select.removeChild(select.firstChild);
    list.forEach(function (o) { select.appendChild(el("option", { value: String(o[0]) }, o[1])); });
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function boot() {
    var canvas = document.getElementById("party-canvas"), form = document.getElementById("party-controls");
    var status = document.getElementById("party-status"), row = document.getElementById("party-cats");
    var f = function (name) { return form.elements[name]; };
    HexStage.load({ backgrounds: true }).then(function (lib) {
      var list = costumes(lib);
      if (!list.length) throw new Error("no costumes");
      var stage = HexStage.createStage(canvas, lib, { targetHeight: 600, floor: FLOOR, smooth: true });
      stage.setScheme("dark");   // the party is always at night
      var party = new Party(stage, lib), spec = settingsSpec(lib), cur = null;
      spec.n.def = defaultCount(canvas.clientWidth);   // so the address stays plain until the visitor picks another count

      var counts = [];
      for (var c = spec.n.min; c <= spec.n.max; c++) counts.push([c, String(c)]);
      options(f("n"), counts);
      options(f("look"), [["mix", "All different"]].concat(list.map(function (l) { return [l, "Everyone: " + lookName(l)]; })));
      options(f("bg"), [["disco", "Rooftop disco"]].concat(lib.backgrounds().map(function (b) { return [b.id, b.name + " at night"]; })));
      options(f("tempo"), Object.keys(TEMPOS).map(function (k) { return [k, cap(k) + " (" + TEMPOS[k] + " beats a minute)"]; }));

      function buttons() {
        while (row.firstChild) row.removeChild(row.firstChild);
        var seen = {}, count = {};
        party.cats.forEach(function (a) { count[a.look] = (count[a.look] || 0) + 1; });
        party.cats.slice().sort(function (a, b) { return a.data.hx - b.data.hx; }).forEach(function (a) {
          seen[a.look] = (seen[a.look] || 0) + 1;
          var label = catLabel(a.look) + (count[a.look] > 1 ? ", number " + seen[a.look] : "") + ": do a move";
          var btn = el("button", { type: "button", "class": "party-cat", "aria-label": label }, cap(lookName(a.look)));
          btn.addEventListener("click", function () { party.move(a); party.burst(a.x, a.y - a.data.L * 0.9, 18); });
          row.appendChild(btn);
        });
      }
      function apply(s, fromUser) {
        party.bpm = TEMPOS[s.tempo]; party.banner = s.banner;
        stage.setBackground(s.bg === "disco" ? null : s.bg);
        party.setCast(assign(list, s.n, s.look, s.mix));
        ["n", "look", "bg", "tempo", "banner"].forEach(function (k) { f(k).value = String(s[k]); });
        buttons();
        cur = s;
        if (fromUser) history.replaceState(null, "", location.pathname + HexStage.writeSettings(s, spec));
        status.textContent = (stage.calm ? "Reduced motion is on: the lights hold still and each cat shows one other pose when clicked. " : "") +
          s.n + " Orange" + (s.n > 1 ? "s" : "") + " dancing at " + TEMPOS[s.tempo] + " beats a minute, " +
          (s.bg === "disco" ? "on the rooftop disco." : "at " + lib.background(s.bg).name + ".");
      }
      function fromForm() {
        var s = readSettings(lib, "?" + ["n", "look", "bg", "tempo"].map(function (k) { return k + "=" + encodeURIComponent(f(k).value); }).join("&"));
        s.mix = cur ? cur.mix : 0;
        s.banner = bannerOrDefault(f("banner").value);
        return s;
      }
      form.addEventListener("change", function () { apply(fromForm(), true); });
      form.addEventListener("submit", function (e) { e.preventDefault(); apply(fromForm(), true); });
      document.getElementById("party-random").addEventListener("click", function () {
        var s = fromForm();
        s.look = "mix"; s.mix = randomMix(list, s.n, party.cats.map(function (a) { return a.look; }));
        apply(s, true);
        party.cats.forEach(function (a) { party.burst(a.x, a.y - a.data.L * 0.9, 8); });
      });
      document.getElementById("party-all").addEventListener("click", function () { party.everybody(); });
      stage.onclick = function (a, p) {
        if (a) party.move(a);
        party.burst(p.x, p.y, a ? 14 : 28);
      };

      apply(HexStage.readSettings(location.search, spec), false);   // spec.n.def is the screen-sized start
      canvas.parentNode.removeAttribute("data-loading");
      stage.start();
    }).catch(function () {
      canvas.parentNode.removeAttribute("data-loading");
      status.textContent = "The party could not be loaded. Try reloading the page.";
    });
  }

  root.HexParty = { defaultCount: defaultCount, settingsSpec: settingsSpec, readSettings: readSettings, cleanBanner: cleanBanner, bannerOrDefault: bannerOrDefault,
    costumes: costumes, assign: assign, randomMix: randomMix, Party: Party, TEMPOS: TEMPOS, COMMON: COMMON, LEN: LEN };
  if (typeof document !== "undefined" && document.getElementById) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }
})(typeof window !== "undefined" ? window : this);
