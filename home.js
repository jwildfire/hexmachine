// The Home page: a live Orange on a canvas (from his standard clips in characters-v1.json) and the counts of
// each kind of asset, read from the data files at load. Elements are built with createElement and textContent.
(function () {
  "use strict";
  var H = window.hexClips, el = H.el;
  function $(id) { return document.getElementById(id); }

  // ---------- counts and thumbnails ----------
  function setCount(key, n, detail) {
    var c = $("n-" + key), d = $("d-" + key);
    if (c) c.textContent = String(n);
    if (d && detail) d.textContent = detail;
  }
  function putThumb(key, node) {
    var box = $("t-" + key);
    if (!box || !node) return;
    box.textContent = "";
    box.appendChild(node);
  }
  function ofType(d, t) { return (d.catalog.assets || []).filter(function (a) { return a && a.type === t; }); }

  function showCounts(d) {
    var chars = (d.chars.characters || []).length, props = (d.chars.props || []).length, stills = ofType(d, "character").length;
    setCount("characters", chars + props, H.plural(chars, "character", "characters") + ", " + H.plural(props, "prop", "props") + ", " + H.plural(stills, "still picture", "still pictures"));
    var hexes = ofType(d, "hex");
    setCount("hexes", hexes.length, "Finished stickers, " + (hexes[0] ? hexes[0].width + " by " + hexes[0].height + " pixels" : "PNG"));
    var heads = ofType(d, "header"), feet = ofType(d, "footer");
    setCount("banners", heads.length + feet.length, H.plural(heads.length, "header", "headers") + ", " + H.plural(feet.length, "footer", "footers"));
    var scenes = ofType(d, "scene"), skits = d.catalog.skits || [];
    setCount("scenes", scenes.length + skits.length, H.plural(scenes.length, "animated GIF", "animated GIFs") + ", " + H.plural(skits.length, "skit", "skits"));
    var sheets = d.catalog.sheets || [];
    setCount("sheets", sheets.length, "One row of frames each, for any player");

    var o = d.byOwner.orange || d.owners[0], cover = o ? H.coverClip(o) : null, src = cover ? H.sourceOf(cover, d) : null;
    if (src) putThumb("characters", H.thumbCanvas(src));
    if (hexes[0]) putThumb("hexes", H.picture(hexes[0].file, ""));
    if (heads[0]) putThumb("banners", H.picture(heads[0].file, ""));
    if (scenes[0]) putThumb("scenes", H.picture(scenes[0].file, "", scenes[0].still));
    var sh = sheets.filter(function (s) { return s && s.id === "orange-walk"; })[0] || sheets[0], ssrc = sh ? H.sourceOf({ sheet: sh.id }, d) : null;
    if (ssrc) putThumb("sheets", H.thumbCanvas(ssrc));
  }
  function showBackgrounds(b) {
    var pics = b.pictures || [], recs = Array.isArray(b.recipes) ? b.recipes : [];
    setCount("backgrounds", pics.length + recs.length, H.plural(pics.length, "picture", "pictures") + " (light and dark), " + H.plural(recs.length, "recipe", "recipes"));
    if (pics[0] && pics[0].light) putThumb("backgrounds", H.picture(pics[0].light.file, ""));
  }

  // ---------- Orange on the stage ----------
  // He walks in, runs through his moves in place, then runs off and comes back. Each clip is drawn with its feet
  // on one ground line, so he does not jump between clips. Whole-number scale only.
  var W = 300, GROUND = 132;
  var PLAN = [
    { state: "walk", walk: [-70, 150], speed: 34 },
    { state: "sit", ms: 4200 }, { state: "wave" }, { state: "stand", ms: 3600 }, { state: "type", ms: 3600 },
    { state: "look-up", ms: 3000 }, { state: "sleep", ms: 5000 }, { state: "pounce" },
    { state: "run", walk: [150, 380], speed: 80 }
  ];
  var LABEL = { walk: "walking", run: "running", sit: "sitting", wave: "waving", stand: "standing", type: "typing",
                "look-up": "looking up", sleep: "asleep", pounce: "pouncing" };

  function startStage(d) {
    var cv = $("stage"), wrap = $("stagebox"), cap = $("stagecap"), o = d.byOwner.orange;
    if (!cv || !o) return;
    var g = cv.getContext("2d");
    function clipFor(state) {
      var c = (o.clips || []).filter(function (x) { return x.state === state && x.look === "plain" && x.sheet && Array.isArray(x.feet); })[0];
      var src = c ? H.sourceOf(c, d) : null;
      return src ? { clip: c, src: src } : null;
    }
    var steps = PLAN.map(function (p) { var c = clipFor(p.state); return c ? { p: p, c: c } : null; }).filter(Boolean);
    if (!steps.length) return;
    var imgs = Object.create(null);
    function fit() {
      var avail = wrap.clientWidth - 2, k = Math.max(1, Math.min(3, Math.floor(avail / W)));
      cv.style.width = avail < W ? "100%" : (W * k) + "px";
    }
    fit(); window.addEventListener("resize", fit);

    function draw(step, frame, x) {
      var img = imgs[step.c.src.file]; if (!img) return;
      var s = step.c.src, f = step.c.clip.feet;
      g.clearRect(0, 0, cv.width, cv.height);
      g.imageSmoothingEnabled = false;
      g.drawImage(img, frame * s.cw, 0, s.cw, s.ch, Math.round(x - f[0]), GROUND - f[1], s.cw, s.ch);
    }
    function say(step) { cap.textContent = "Orange, " + (LABEL[step.p.state] || step.p.state); }

    Promise.all(steps.map(function (st) { return H.loadImg(st.c.src.file).then(function (im) { imgs[st.c.src.file] = im; }, function () {}); })).then(function () {
      steps = steps.filter(function (st) { return !!imgs[st.c.src.file]; });
      if (!steps.length) return;
      var sit = steps.filter(function (st) { return st.p.state === "sit"; })[0] || steps[0];
      if (H.CALM) { draw(sit, 0, W / 2); say(sit); return; }

      var i = 0, t0 = performance.now(), skip = false;
      $("nextmove").hidden = false;
      $("nextmove").addEventListener("click", function () { skip = true; });
      function lengthOf(st) {
        var s = st.c.src, p = st.p;
        if (p.walk) return Math.abs(p.walk[1] - p.walk[0]) / p.speed * 1000;
        if (st.c.clip.play === "once") return s.frames / s.fps * 1000 + 900;
        return p.ms || 3000;
      }
      say(steps[0]);
      (function tick(now) {
        var st = steps[i], ms = now - t0;
        if (skip || ms >= lengthOf(st)) {
          skip = false; i = (i + 1) % steps.length; t0 = now; ms = 0; st = steps[i]; say(st);
        }
        var x = st.p.walk ? st.p.walk[0] + (st.p.walk[1] - st.p.walk[0]) * Math.min(1, ms / lengthOf(st)) : W / 2;
        draw(st, H.frameAt(st.c.src, st.c.clip.play, ms, 100000), x);
        requestAnimationFrame(tick);
      })(t0);
    });
  }

  // catalog-v1.json and characters-v1.json are required; backgrounds-v1.json and frames-v1.json are optional
  // (a release may ship without them), so what needs them stays hidden unless they load.
  H.load().then(function (d) { showCounts(d); startStage(d); }, function () {
    $("loadfail").hidden = false; $("stagebox").hidden = true;
  });
  H.loadBackgrounds().then(function (b) {
    if (!b || !Array.isArray(b.pictures)) return;
    showBackgrounds(b); $("k-backgrounds").hidden = false; $("li-backgrounds").hidden = false;
  }, function () {});
  H.loadFrames().then(function (f) { if (f && Array.isArray(f.frames)) $("li-frames").hidden = false; }, function () {});
})();
