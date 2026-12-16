/* chase.js: the laser pointer demo (chase.html). Uses hexmachine-stage.js. Plain JavaScript, one global: HexChase.
 *
 * How a cat behaves (distances in body lengths, L = the width of the character's walk drawing at its size):
 *   notices a moving dot after 0.25 to 0.6 s (a sleeping cat after 0.9 to 1.5 s), standing up to look;
 *   about one time in eight it loses interest instead and sits for 1.5 to 3 s;
 *   walks to a near dot; runs when it is farther than 1.6 L, or farther than 1 L and moving at over 3 times the
 *     walk speed; aims again every 0.3 to 0.55 s, so a fast dot gets overshot (a running cat aims 0.4 L past
 *     where it means to stop);
 *   each cat keeps its own lane on the floor and stops 0.6 to 1.1 L short of the dot, then crouches and pounces
 *     when the dot is 0.35 to 1.3 L ahead; the leap covers the gap, less the reach of its front paws and its own
 *     0 to 0.4 L of caution, and counts a catch when the paws land within 0.45 L of the dot;
 *   one pounce at a dot that holds still, then it watches;
 *   a dot high above the floor: goes under it and looks up;
 *   sits and watches once the dot holds still for 0.8 s; after 6 s waves or types; after 12 s goes to sleep.
 * Characters without a state use what they have (no run: a faster walk; no pounce: walking onto the dot catches).
 * With reduced motion the cats sit, and a click or Enter makes the nearest one wave (or turn to look).
 */
(function (root) {
  "use strict";

  var DOTS = { red: "#ff2b2b", green: "#2bff6a", blue: "#3fa4ff", violet: "#c855ff" };
  var SPEEDS = { min: 50, max: 200 };   // percent of the natural speed
  var SIZES = [400, 240, 150];          // stage height to aim for at size 1, 2, 3 (sprites stay whole-number scaled)
  var T = {
    notice: [0.25, 0.6], wake: [0.9, 1.5], ignoreChance: 0.12, ignore: [1.5, 3],
    runFar: 1.6, runFast: 3, aim: [0.3, 0.55], overshoot: 0.4, standOff: [0.6, 1.1], short: [0, 0.4],
    pounceNear: 0.35, pounceFar: 1.3, catchBy: 0.3, still: 0.8, bored: 6, sleep: 12
  };

  function rnd(r) { return r[0] + Math.random() * (r[1] - r[0]); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  // The settings a page address may carry, checked against the loaded files. who decides which looks are valid.
  function settingsSpec(lib, who) {
    var chars = lib.characters({ can: "walk" }).map(function (c) { return c.id; });
    var w = chars.indexOf(who) >= 0 ? who : (chars.indexOf("orange") >= 0 ? "orange" : chars[0]);
    var bgs = lib.backgrounds().map(function (b) { return b.id; }).concat(["plain"]);
    return {
      who: { ids: chars, def: chars.indexOf("orange") >= 0 ? "orange" : chars[0] },
      look: { ids: lib.looks(w, lib.scaleFor(w, "walk")), def: "plain" },
      n: { min: 1, max: 5, def: 1 },
      speed: { min: SPEEDS.min, max: SPEEDS.max, def: 100 },
      size: { min: 1, max: 3, def: 1 },
      bg: { ids: bgs, def: bgs.indexOf("orange-grove") >= 0 ? "orange-grove" : "plain" },
      dot: { ids: Object.keys(DOTS), def: "red" }
    };
  }
  function readSettings(lib, search) {
    var first = HexStage.readSettings(search, settingsSpec(lib, null));
    return HexStage.readSettings(search, settingsSpec(lib, first.who));
  }
  function randomSettings(lib) {
    var ids = lib.characters({ can: "walk" }).map(function (c) { return c.id; });
    var who = ids.indexOf("orange") >= 0 && Math.random() < 0.5 ? "orange" : pick(ids), spec = settingsSpec(lib, who), n = 1 + Math.floor(Math.random() * 5);
    return {
      who: who, look: pick(spec.look.ids), n: n, speed: pick([75, 100, 125, 150]),
      size: n > 2 ? pick([1, 2]) : pick([1, 2, 3]), bg: pick(spec.bg.ids), dot: pick(spec.dot.ids)
    };
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The game: a stage, a dot and a brain per actor.

  function Game(stage, lib) {
    this.stage = stage; this.lib = lib;
    this.dot = { on: false, x: 0, y: 0, lastX: 0, lastY: 0, speed: 0, still: 99, color: DOTS.red, parkAt: 0 };
    this.catches = 0; this.oncatch = null;
    this.speed = 1;
    var self = this;
    stage.onupdate = function (dt) { self.update(dt); };
    stage.ondraw = function (g) { self.drawDot(g); };
  }
  Game.prototype = {
    setCast: function (who, look, n) {
      var st = this.stage, self = this, scale = this.lib.scaleFor(who, "walk");
      st.clear();
      for (var i = 0; i < n; i++) {
        var a = st.add(who, { scale: scale, look: look, x: st.width * (i + 1) / (n + 1), y: st.floor.top + Math.random() * (st.floor.bottom - st.floor.top) });
        if (!a) continue;
        a.face(Math.random() < 0.5 ? "left" : "right");
        a.data.offY = (Math.random() - 0.5) * (st.floor.bottom - st.floor.top);   // each keeps its own lane
        a.data.standOff = rnd(T.standOff);                                       // and its own distance
        a.data.short = rnd(T.short);                                             // and lands a little short
        this.rest(a, "idle");
        a.onarrive = function (x) { self.arrived(x); };
        a.onend = function (x, state) { self.ended(x, state); };
      }
    },
    // Body length of an actor, measured from its walk drawing when the picture has loaded.
    L: function (a) {
      var c = this.lib.clip(a.id, a.scale, a.look, "walk"), fr = c && c.m && c.m.frames[0];
      return (fr ? fr.box[2] - fr.box[0] + 1 : (c ? c.src.cw * 0.9 : 60)) * a.zoom;
    },
    // A resting pose: sit, else stand, else the first frame of the walk held still.
    rest: function (a, mode, state) {
      var b = a.data;
      b.mode = mode; b.wait = 0;
      a.stop();
      if (state && a.play(state)) return;
      if (!a.play("sit") && !a.play("stand")) a.play("walk", { rate: 0 });
    },
    update: function (dt) {
      var d = this.dot, st = this.stage;
      if (d.parkAt && st.time >= d.parkAt) { d.on = false; d.parkAt = 0; }
      var moved = Math.abs(d.x - d.lastX) + Math.abs(d.y - d.lastY);
      d.speed = d.speed * 0.8 + (dt > 0 ? moved / dt : 0) * 0.2;
      d.still = d.on && moved > 1.5 ? 0 : d.still + dt;
      d.lastX = d.x; d.lastY = d.y;
      if (st.calm) return;
      for (var i = 0; i < st.actors.length; i++) this.think(st.actors[i], dt);
    },
    think: function (a, dt) {
      var b = a.data, d = this.dot, L = this.L(a), fl = this.stage.floor;
      b.wait -= dt;
      var resting = b.mode === "idle" || b.mode === "watch" || b.mode === "bored" || b.mode === "sleep";
      var dotMoving = d.on && d.still < 0.1 && d.speed > 30;
      if (dotMoving && Math.abs(d.x - a.x) > L) b.tries = 0;   // the dot got away: worth another try
      if (b.mode === "pounce") { this.checkCatch(a, L); return; }
      if (b.mode === "ignore") { if (b.wait <= 0) b.mode = "idle"; return; }
      if (!d.on) {
        if (b.mode === "go" || b.mode === "notice" || b.mode === "under") this.rest(a, "idle");
        this.idle(a, b, d);
        return;
      }
      if (resting && dotMoving) {
        if (Math.random() < T.ignoreChance && b.mode !== "sleep") { this.rest(a, "ignore"); b.wait = rnd(T.ignore); return; }
        var wasAsleep = b.mode === "sleep";
        a.stop();
        if (!a.play("stand")) this.rest(a, "notice");
        b.mode = "notice"; b.wait = rnd(wasAsleep ? T.wake : T.notice);
        a.face(d.x > a.x ? "right" : "left");
        return;
      }
      if (b.mode === "notice" || b.mode === "go" || b.mode === "under") {
        if (b.wait > 0) return;
        b.wait = rnd(T.aim);
        this.decide(a, b, d, L, fl);
        return;
      }
      this.idle(a, b, d);
    },
    // The dot holds still or is gone: sit and watch, then something to pass the time, then sleep.
    idle: function (a, b, d) {
      if (b.mode === "go") return;
      if (b.mode !== "watch" && b.mode !== "bored" && b.mode !== "sleep" && d.still > T.still && !a.target) {
        this.rest(a, "watch");
        if (d.on) a.face(d.x > a.x ? "right" : "left");
      }
      if (b.mode === "watch" && d.still > T.bored + (b.extra || 0)) {
        var fun = ["wave", "type"].filter(function (s) { return a.can(s); });
        b.mode = "bored";
        if (fun.length) a.play(pick(fun), { restart: true });
      }
      if (b.mode === "bored" && d.still > T.sleep + (b.extra || 0)) {
        if (a.can("sleep")) { b.mode = "sleep"; a.play("sleep"); } else b.mode = "bored";
      }
    },
    decide: function (a, b, d, L, fl) {
      var high = d.y < fl.top - L * 0.4, ty = Math.min(fl.bottom, Math.max(fl.top, d.y + (b.offY || 0)));
      var dx = d.x - a.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1, ahead = a.facing === "right" ? dx : -dx;
      if (d.still > T.still && (b.tries > 0 || (adx < T.pounceNear * L && !high))) {   // one try at a still dot, then watch
        this.rest(a, "watch");
        a.face(dir > 0 ? "right" : "left");
        return;
      }
      if (high) {
        if (adx < L * 0.3) {
          if (b.mode !== "under") { a.stop(); if (!a.play("look-up") && !a.play("stand")) this.rest(a, "under"); b.mode = "under"; }
          return;
        }
        this.go(a, b, d.x + (b.offY || 0), ty, adx > T.runFar * L);
        return;
      }
      var close = Math.abs(ty - a.y) < L * 0.25;
      if (close && ahead >= T.pounceNear * L && ahead <= T.pounceFar * L && a.can("pounce") && !a.target) {
        var reach = this.reach(a, L);
        b.mode = "pounce"; b.checked = false; b.tries = (b.tries || 0) + 1;
        a.stop();
        a.play("pounce", { leap: Math.max(0, Math.min(1.2 * L, ahead - reach - (b.short || 0) * L)) });
        return;
      }
      if (close && adx < T.pounceNear * L) {
        if (!a.can("pounce")) { if (!b.tries) this.caught(a); b.tries = 1; this.rest(a, "watch"); }
        else { a.face(dx >= 0 ? "right" : "left"); if (b.mode === "go") this.rest(a, "notice", "stand"); b.mode = "notice"; }
        return;
      }
      var run = adx > T.runFar * L || (adx > L && d.speed > T.runFast * a.speedOf("walk"));
      var stopAt = d.x - dir * (b.standOff || 0.8) * L + (run ? dir * T.overshoot * L : 0);
      if (!a.can("pounce")) stopAt = d.x;
      this.go(a, b, stopAt, ty, run);
    },
    go: function (a, b, x, y, run) {
      var hasRun = a.can("run"), state = run && hasRun ? "run" : "walk";
      var rate = this.speed * (run && !hasRun ? 1.6 : 1);
      b.mode = "go";
      a.moveTo(Math.max(0, Math.min(this.stage.width, x)), y, { state: state, rate: rate });
    },
    arrived: function (a) {
      var b = a.data, d = this.dot;
      if (b.mode !== "go") return;
      this.rest(a, "notice", "stand");
      if (d.on) a.face(d.x > a.x ? "right" : "left");   // it may have stopped past the dot: turn to it
      b.mode = "notice"; b.wait = rnd([0.1, 0.35]);
    },
    // How far the front paws reach past the feet point when the pounce lands.
    reach: function (a, L) {
      var c = this.lib.clip(a.id, a.scale, a.look, "pounce"), m = c && c.m;
      if (!m || !m.air || !m.frames[m.air[1] + 1]) return 0.4 * L;
      return (m.frames[m.air[1] + 1].box[2] - m.anchor[0]) * a.zoom;
    },
    checkCatch: function (a, L) {
      var b = a.data, c = a.clip(), m = c && c.m, d = this.dot;
      if (b.checked || !m || !m.air || a.frame() <= m.air[1]) return;
      b.checked = true;
      var box = a.bounds(), front = a.facing === "right" ? box.x + box.w : box.x;
      var ty = Math.min(this.stage.floor.bottom, Math.max(this.stage.floor.top, d.y));
      if (d.on && Math.abs(d.x - front) < T.catchBy * L * 1.5 && Math.abs(ty - a.y) < T.catchBy * L * 2 && d.y > this.stage.floor.top - L * 0.4) this.caught(a);
    },
    caught: function (a) {
      this.catches++;
      a.data.extra = 2;   // a happy cat stays awake a little longer
      if (this.oncatch) this.oncatch(this.catches, a);
    },
    ended: function (a, state) {
      var b = a.data;
      if (state === "pounce") { this.rest(a, "notice", a.state); b.wait = rnd([0.4, 0.8]); }
    },
    // Reduced motion: the nearest actor answers a click with one calm move.
    hello: function (p) {
      var best = null, bd = 1e9;
      this.stage.actors.forEach(function (a) { var dd = Math.abs(a.x - p.x); if (dd < bd) { bd = dd; best = a; } });
      if (!best) return;
      best.face(p.x > best.x ? "right" : "left");
      if (best.can("wave")) best.play("wave", { restart: true });
    },
    // The dot: a few pixels of light with a soft ring, drawn on whole stage pixels.
    drawDot: function (g) {
      var d = this.dot;
      if (!d.on) return;
      var x = Math.round(d.x), y = Math.round(d.y);
      g.fillStyle = d.color;
      g.globalAlpha = 0.3; g.fillRect(x - 6, y - 3, 13, 7); g.fillRect(x - 3, y - 6, 7, 13); g.fillRect(x - 5, y - 5, 11, 11);
      g.globalAlpha = 1; g.fillRect(x - 2, y - 3, 5, 7); g.fillRect(x - 3, y - 2, 7, 5);
      g.fillStyle = "#fff"; g.fillRect(x - 1, y - 1, 2, 2);
    }
  };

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

  function boot() {
    var canvas = document.getElementById("chase-canvas"), form = document.getElementById("chase-controls");
    var status = document.getElementById("chase-status"), count = document.getElementById("chase-count");
    var f = function (name) { return form.elements[name]; };
    HexStage.load({ backgrounds: true }).then(function (lib) {
      var stage = HexStage.createStage(canvas, lib, { targetHeight: SIZES[0], floor: [0.8, 0.96] });
      var game = new Game(stage, lib), cur = null;
      var dark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
      function scheme() { stage.setScheme(dark && dark.matches ? "dark" : "light"); }
      scheme();
      if (dark && dark.addEventListener) dark.addEventListener("change", scheme);

      options(f("who"), lib.characters({ can: "walk" }).map(function (c) { return [c.id, c.name]; }));
      options(f("n"), [1, 2, 3, 4, 5].map(function (n) { return [n, String(n)]; }));
      options(f("size"), [[1, "Small"], [2, "Medium"], [3, "Large"]]);
      options(f("bg"), lib.backgrounds().map(function (b) { return [b.id, b.name]; }).concat([["plain", "Plain floor"]]));
      options(f("dot"), Object.keys(DOTS).map(function (k) { return [k, k.charAt(0).toUpperCase() + k.slice(1)]; }));
      f("speed").min = SPEEDS.min; f("speed").max = SPEEDS.max;

      function apply(s, fromUser) {
        var spec = settingsSpec(lib, s.who);
        if (spec.look.ids.indexOf(s.look) < 0) s.look = spec.look.def;
        var recast = !cur || cur.who !== s.who || cur.n !== s.n || cur.look !== s.look;
        options(f("look"), spec.look.ids.map(function (l) { return [l, l.charAt(0).toUpperCase() + l.slice(1)]; }));
        document.getElementById("chase-look").hidden = spec.look.ids.length < 2;
        ["who", "look", "n", "speed", "size", "bg", "dot"].forEach(function (k) { f(k).value = String(s[k]); });
        f("speed-out").value = s.speed + "%";
        if (!cur || cur.size !== s.size) stage.setTargetHeight(SIZES[s.size - 1]);
        stage.setBackground(s.bg === "plain" ? null : s.bg);
        game.dot.color = DOTS[s.dot];
        game.speed = s.speed / 100;
        if (recast) game.setCast(s.who, s.look, s.n);
        cur = s;
        if (fromUser) history.replaceState(null, "", location.pathname + HexStage.writeSettings(s, spec));
        status.textContent = (stage.calm ? "Reduced motion is on: the cats sit still. Click or press Enter and one says hello. " : "") +
          s.n + " " + lib.name(s.who) + (s.n > 1 ? "s" : "") + " on the " + (s.bg === "plain" ? "plain floor" : lib.background(s.bg).name) + ".";
      }
      function fromForm() {
        return readSettings(lib, "?" + ["who", "look", "n", "speed", "size", "bg", "dot"].map(function (k) {
          return k + "=" + encodeURIComponent(f(k).value);
        }).join("&"));
      }
      form.addEventListener("change", function () { apply(fromForm(), true); });
      form.addEventListener("input", function (e) { if (e.target === f("speed")) f("speed-out").value = f("speed").value + "%"; });
      form.addEventListener("submit", function (e) { e.preventDefault(); });
      document.getElementById("chase-random").addEventListener("click", function () { apply(randomSettings(lib), true); });
      game.oncatch = function (n) { count.textContent = String(n); };

      // The dot follows the pointer over the stage, parks when it leaves.
      function at(e) { var p = stage.toStage(e.clientX, e.clientY); game.dot.x = p.x; game.dot.y = p.y; game.dot.on = true; game.dot.parkAt = 0; }
      canvas.addEventListener("pointermove", at);
      canvas.addEventListener("pointerdown", function (e) { at(e); if (stage.calm) game.hello(game.dot); });
      canvas.addEventListener("pointerup", function (e) { if (e.pointerType !== "mouse") game.dot.parkAt = stage.time + 1.5; });
      canvas.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") game.dot.on = false; });
      canvas.addEventListener("pointercancel", function () { game.dot.on = false; });
      canvas.addEventListener("keydown", function (e) {
        var step = e.shiftKey ? 24 : 6, d = game.dot, k = e.key;
        var mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[k];
        if (k === "Enter" || k === " ") { if (stage.calm) game.hello(d.on ? d : { x: stage.width / 2 }); e.preventDefault(); return; }
        if (!mv) return;
        e.preventDefault();
        if (!d.on) { d.on = true; d.x = stage.width / 2; d.y = stage.floor.top + 10; }
        d.x = Math.max(0, Math.min(stage.width - 1, d.x + mv[0])); d.y = Math.max(0, Math.min(stage.height - 1, d.y + mv[1]));
        d.parkAt = 0;
      });
      canvas.addEventListener("blur", function () { game.dot.on = false; });
      document.addEventListener("visibilitychange", function () { if (document.hidden) game.dot.on = false; });

      apply(readSettings(lib, location.search), false);
      canvas.parentNode.removeAttribute("data-loading");
      stage.start();
    }).catch(function () {
      canvas.parentNode.removeAttribute("data-loading");
      status.textContent = "The characters could not be loaded. Try reloading the page.";
    });
  }

  root.HexChase = { settingsSpec: settingsSpec, readSettings: readSettings, randomSettings: randomSettings, Game: Game, T: T, DOTS: DOTS };
  if (typeof document !== "undefined" && document.getElementById) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }
})(typeof window !== "undefined" ? window : this);
