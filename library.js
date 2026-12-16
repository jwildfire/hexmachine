// The Library page: every asset in catalog-v1.json (assets, sheets, skits), characters-v1.json and
// backgrounds-v1.json, grouped by kind, with a text filter. Counts are read from the files at load.
// Elements are built with createElement and textContent; file paths are used only after hexClips.safeFile.
(function () {
  "use strict";
  var H = window.hexClips, el = H.el, CALM = H.CALM;
  function $(id) { return document.getElementById(id); }

  // The kinds, in order. A group is part of a kind; every group's cards count toward its kind.
  var KINDS = [
    { key: "characters", title: "Characters", blurb: "Who acts, and the props they act with. Each has a page with all its states and looks. Below them, every still picture of a character.",
      groups: [{ key: "owners", label: "Characters and props" }, { key: "stills", label: "Still pictures" }] },
    { key: "hexes", title: "Hexes", blurb: "Finished stickers: a picture in a hexagon frame.", groups: [{ key: "hexes" }] },
    { key: "banners", title: "Banners", blurb: "Wide strips of art for the top (headers) or bottom (footers) of a page.",
      groups: [{ key: "headers", label: "Headers" }, { key: "footers", label: "Footers" }] },
    { key: "scenes", title: "Scenes", blurb: "Small animated pictures as GIFs, and skits: short scripted scenes that play sprite sheets across a page.",
      groups: [{ key: "gifs", label: "Animated GIFs" }, { key: "skits", label: "Skits" }] },
    { key: "sheets", title: "Sprite sheets", blurb: "One row of frames each, drawn facing right. A player draws one cell at a time.", groups: [{ key: "sheets" }] },
    { key: "backgrounds", title: "Backgrounds", blurb: "Picture backgrounds in a light and a dark version, and background recipes.",
      groups: [{ key: "pictures", label: "Pictures" }, { key: "recipes", label: "Recipes", note: "A recipe is only numbers, words and colors: the reader draws it with its own program, so recipes are shown here as their colors and cannot be animated on this page." }] }
  ];
  var KIND_KEYS = KINDS.map(function (k) { return "sec-" + k.key; });
  var G = Object.create(null);         // group key -> group
  var cards = [];

  function kb(n) { n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " bytes"; }
  function size(w, h) { return (w | 0) + "×" + (h | 0); }
  function text(v) { return typeof v === "string" ? v : ""; }

  // ---------- pixel thumbnails at whole-number scales ----------
  // A picture is shown at the largest whole-number scale that fits its box. When even 1x does not fit, it is
  // shrunk to fit and drawn smooth (a shrunk picture cannot keep every pixel).
  var fitted = [];
  function fitInt(node, w, h, box) {
    fitted.push([node, w, h, box]);
    fitOne(node, w, h, box);
  }
  function fitOne(node, w, h, box) {
    var bw = box.clientWidth - 8, bh = box.clientHeight - 8;
    if (!w || !h || bw <= 0) return;
    if (bh <= 0) bh = Infinity;
    var k = Math.floor(Math.min(bw / w, bh / h));
    if (k >= 1) { node.style.width = (w * k) + "px"; node.style.height = (h * k) + "px"; node.classList.add("crisp"); }
    else { var s = Math.min(bw / w, bh / h); node.style.width = Math.floor(w * s) + "px"; node.style.height = Math.floor(h * s) + "px"; node.classList.remove("crisp"); }
  }
  var resizeT = 0;
  window.addEventListener("resize", function () { clearTimeout(resizeT); resizeT = setTimeout(function () { fitted.forEach(function (f) { fitOne(f[0], f[1], f[2], f[3]); }); }, 120); });

  // ---------- animated sheets: one loop for every visible sheet canvas ----------
  var anims = [], t0 = performance.now(), running = false;
  var seen = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { var a = e.target._anim; if (a) a.visible = e.isIntersecting; });
  }) : null;
  function sheetCanvas(src, play, box) {
    var c = el("canvas", "crisp"); c.width = src.cw; c.height = src.ch;
    var a = { c: c, src: src, play: play || "loop", img: null, frame: -1, visible: !seen };
    c._anim = a;
    H.loadImg(src.file).then(function (im) { a.img = im; paintSheet(a, 0); }, function () {});
    if (box) fitInt(c, src.cw, src.ch, box);
    if (!CALM && src.frames > 1) { anims.push(a); if (seen) seen.observe(c); if (!running) { running = true; requestAnimationFrame(tick); } }
    return c;
  }
  function paintSheet(a, f) {
    var g = a.c.getContext("2d");
    g.clearRect(0, 0, a.c.width, a.c.height); g.imageSmoothingEnabled = false;
    g.drawImage(a.img, f * a.src.cw, 0, a.src.cw, a.src.ch, 0, 0, a.src.cw, a.src.ch);
    a.frame = f;
  }
  function tick(now) {
    anims.forEach(function (a) {
      if (!a.img || !a.visible || a.c.offsetParent === null) return;
      var f = H.frameAt(a.src, a.play, now - t0, 1200);
      if (f !== a.frame) paintSheet(a, f);
    });
    requestAnimationFrame(tick);
  }

  // ---------- building ----------
  function buildShell() {
    var root = $("kinds"), jump = $("jump");
    KINDS.forEach(function (k) {
      var sec = el("section", "kind"); sec.id = "sec-" + k.key;
      var h = el("h2"); h.appendChild(document.createTextNode(k.title)); k.cnt = el("span", "count", "0"); h.appendChild(k.cnt);
      sec.appendChild(h); sec.appendChild(el("p", "blurb", k.blurb));
      var a = el("a"); a.href = "#" + sec.id; a.appendChild(document.createTextNode(k.title)); k.jb = el("b", "", "0"); a.appendChild(k.jb); jump.appendChild(a);
      k.el = sec; k.jl = a;
      k.groups.forEach(function (g) {
        var box = el("div", "grp");
        if (g.label) { var h3 = el("h3"); h3.appendChild(document.createTextNode(g.label)); g.cnt = el("span", "count", "0"); h3.appendChild(g.cnt); box.appendChild(h3); }
        if (g.note) box.appendChild(el("p", "blurb", g.note));
        g.grid = el("div", "grid"); box.appendChild(g.grid);
        g.box = box; g.kind = k; G[g.key] = g; sec.appendChild(box);
      });
      root.appendChild(sec);
    });
  }

  // One card. opts: { group, name, href (name link), id, meta: [..], files: [[label, path], ..], search, wide }
  function card(o) {
    var g = G[o.group], f = el("figure", "acard" + (o.wide ? " wide" : ""));
    var th = el("div", "thumb"); f.appendChild(th);
    var cap = el("figcaption");
    var nm = el("div", "nm");
    var link = o.href ? el("a", "", o.name) : null;
    if (link) { link.href = o.href; nm.appendChild(link); } else nm.textContent = o.name;
    cap.appendChild(nm);
    cap.appendChild(el("div", "id", o.id));
    if (o.meta && o.meta.length) cap.appendChild(el("div", "meta", o.meta.join(" · ")));
    var files = (o.files || []).filter(function (p) { return H.safeFile(p[1]); });
    if (files.length) {
      var fl = el("div", "files");
      files.forEach(function (p) { var a = el("a", "", p[0]); a.href = H.safeFile(p[1]); fl.appendChild(a); });
      cap.appendChild(fl);
    }
    f.appendChild(cap);
    g.grid.appendChild(f);
    cards.push({ el: f, g: g, text: (o.search || "").toLowerCase() + " " + o.id.toLowerCase() + " " + o.name.toLowerCase() });
    return th;
  }
  function addPicture(th, file, alt, w, h, still) {
    var im = H.picture(file, alt, still);
    if (!im) { th.appendChild(el("span", "wait", "no picture")); return; }
    th.appendChild(im); fitInt(im, w, h, th);
  }
  function srch(a) { return [text(a.name), text(a.alt), text(a.type), (Array.isArray(a.tags) ? a.tags : []).join(" ")].join(" "); }

  function fillCatalog(d) {
    // characters and props
    d.owners.forEach(function (o) {
      var n = H.counts(o), clip = H.coverClip(o), src = clip ? H.sourceOf(clip, d) : null;
      var th = card({ group: "owners", name: text(o.name) || o.id, href: "character.html?id=" + encodeURIComponent(o.id), id: o.id,
                      meta: [o.isProp ? "prop" : "character", H.plural(n.states, "state", "states"), H.plural(n.looks, "look", "looks"), H.plural((o.clips || []).length, "clip", "clips")],
                      search: text(o.name) + " " + text(o.alt) + (o.isProp ? " prop" : " character") });
      if (!src) { th.appendChild(el("span", "wait", "no picture")); return; }
      var reg = H.region(src), c = H.thumbCanvas(src); c.setAttribute("role", "img"); c.setAttribute("aria-label", text(o.alt) || text(o.name));
      th.appendChild(c); var sz = Math.max(reg.w, reg.h); fitInt(c, sz, sz, th);
    });
    // catalog assets by type
    var place = { character: "stills", hex: "hexes", header: "headers", footer: "footers", scene: "gifs" };
    (d.catalog.assets || []).forEach(function (a) {
      if (!a || typeof a.id !== "string" || !place[a.type]) return;
      var meta = [size(a.width, a.height), kb(a.bytes)];
      if (a.frames) meta.push(H.plural(a.frames, "frame", "frames"));
      var files = [["File", a.file]];
      if (a.dark && a.dark.file) files.push(["Dark version", a.dark.file]);
      if (a.still) files.push(["Still", a.still]);
      var th = card({ group: place[a.type], name: text(a.name) || a.id, id: a.id, meta: meta, files: files, search: srch(a), wide: a.type === "header" || a.type === "scene" });
      addPicture(th, a.file, text(a.alt), a.width, a.height, a.still);
    });
    // skits
    (d.catalog.skits || []).forEach(function (k) {
      if (!k || typeof k.id !== "string") return;
      var actors = Array.isArray(k.actors) ? k.actors : [], sheets = [];
      actors.forEach(function (ac) { if (ac && typeof ac.sheet === "string" && sheets.indexOf(ac.sheet) < 0) sheets.push(ac.sheet); });
      var th = card({ group: "skits", name: text(k.name) || k.id, id: k.id,
                      meta: [H.plural(actors.length, "actor", "actors"), Math.round((+k.maxMs || 0) / 1000) + " s at most", "sheets: " + sheets.join(", ")],
                      search: srch(k) + " skit " + sheets.join(" ") });
      th.classList.add("strip");
      th.setAttribute("role", "img"); th.setAttribute("aria-label", text(k.alt) || text(k.name));
      sheets.slice(0, 4).forEach(function (sid) {
        var src = H.sourceOf({ sheet: sid }, d); if (!src) return;
        var c = H.thumbCanvas(src); c.style.height = "48px"; c.style.width = "auto"; th.appendChild(c);
      });
    });
    // sprite sheets, animated
    (d.catalog.sheets || []).forEach(function (s) {
      if (!s || typeof s.id !== "string") return;
      var src = H.sourceOf({ sheet: s.id }, d);
      var th = card({ group: "sheets", name: text(s.name) || s.id, id: s.id,
                      meta: [size(s.cellWidth, s.cellHeight) + " cells", H.plural(s.frames, "frame", "frames"), (s.fps | 0) + " fps", s.loop === false ? "plays once" : "loops", kb(s.bytes)],
                      files: [["Sheet", s.file]].concat(FRAMES[s.id] ? [["Frame data", FRAMES[s.id]]] : []), search: srch(s) + " sheet" });
      th.dataset.sheet = s.id;
      if (!src) { th.appendChild(el("span", "wait", "no picture")); return; }
      var c = sheetCanvas(src, s.loop === false ? "once" : "loop", th);
      c.setAttribute("role", "img"); c.setAttribute("aria-label", text(s.alt) || text(s.name));
      th.appendChild(c);
    });
  }

  var HEX6 = /^#[0-9a-fA-F]{6}$/;
  function chips(label, colors) {
    var row = el("div", "chips"); row.appendChild(el("span", "chl", label));
    (Array.isArray(colors) ? colors : []).forEach(function (c) {
      if (typeof c !== "string" || !HEX6.test(c)) return;
      var sw = el("span", "sw"); sw.style.background = c; sw.title = c; row.appendChild(sw);
    });
    return row;
  }
  function fillBackgrounds(b) {
    (Array.isArray(b.pictures) ? b.pictures : []).forEach(function (p) {
      if (!p || typeof p.id !== "string" || !p.light || !p.dark) return;
      var files = [["Light", p.light.file], ["Dark", p.dark.file]];
      if (p.layer && p.layer.light && p.layer.dark) files.push(["Light layer", p.layer.light.file], ["Dark layer", p.layer.dark.file]);
      var th = card({ group: "pictures", name: text(p.name) || p.id, id: p.id, wide: true,
                      meta: [size(p.light.width, p.light.height), p.fit === "tile" ? "repeats as a tile" : "covers the page", kb((+p.light.bytes || 0) + (+p.dark.bytes || 0)) + " both"],
                      files: files, search: srch(p) + " background picture" });
      th.classList.add("pair");
      [["light", "Light: "], ["dark", "Dark: "]].forEach(function (v) {
        var half = el("div", "half " + v[0]); th.appendChild(half);
        var im = H.picture(p[v[0]].file, v[1] + text(p.alt));
        if (im) { im.className = "bgpic"; half.appendChild(im); }
      });
    });
    (Array.isArray(b.recipes) ? b.recipes : []).forEach(function (r) {
      if (!r || typeof r.id !== "string") return;
      var meta = ["engine: " + text(r.engine), "speed " + (r.speed === undefined ? 5 : +r.speed), "density " + (r.density === undefined ? 5 : +r.density)];
      if (Array.isArray(r.months) && r.months.length) meta.push("months " + r.months.join(", "));
      var th = card({ group: "recipes", name: text(r.name) || r.id, id: r.id, meta: meta, search: srch(r) + " recipe " + text(r.engine) });
      th.classList.add("recipe");
      th.setAttribute("role", "img"); th.setAttribute("aria-label", "Colors of " + (text(r.name) || r.id) + ": " + text(r.alt));
      th.appendChild(chips("Light", r.light && r.light.colors));
      th.appendChild(chips("Dark", r.dark && r.dark.colors));
    });
  }

  // ---------- filter and counts ----------
  function filter() {
    var q = $("q").value.trim().toLowerCase(), words = q ? q.split(/\s+/) : [], any = false;
    Object.keys(G).forEach(function (k) { G[k].n = 0; });
    cards.forEach(function (c) { var ok = words.every(function (w) { return c.text.indexOf(w) >= 0; }); c.el.hidden = !ok; if (ok) c.g.n++; });
    KINDS.forEach(function (k) {
      var n = 0;
      k.groups.forEach(function (g) { n += g.n; if (g.cnt) g.cnt.textContent = String(g.n); g.box.hidden = !g.n; });
      k.cnt.textContent = String(n); k.jb.textContent = String(n);
      k.el.hidden = !n || !!k.off; k.jl.hidden = !n || !!k.off;
      if (n && !k.off) any = true;
    });
    $("none").hidden = any || !cards.length;
  }
  function goToHash() {
    var h = location.hash.slice(1);
    if (KIND_KEYS.indexOf(h) < 0) return;
    var t = $(h); if (t && !t.hidden) t.scrollIntoView({ block: "start" });
  }

  // ---------- start ----------
  // catalog-v1.json and characters-v1.json are required. frames-v1.json and backgrounds-v1.json are optional:
  // a release may ship without them, and then what needs them is left out.
  var FRAMES = Object.create(null);
  function optional(p) { return p.then(function (x) { return x; }, function () { return null; }); }
  buildShell();
  Promise.all([H.load(), optional(H.loadBackgrounds()), optional(H.loadFrames())]).then(function (r) {
    var d = r[0], b = r[1], fr = r[2];
    if (fr && Array.isArray(fr.frames)) fr.frames.forEach(function (f) { if (f && typeof f.sheet === "string" && H.safeFile(f.file)) FRAMES[f.sheet] = f.file; });
    fillCatalog(d);
    if (b && (Array.isArray(b.pictures) || Array.isArray(b.recipes))) fillBackgrounds(b);
    else KINDS.forEach(function (k) { if (k.key === "backgrounds") k.off = true; });
    $("loading").hidden = true;
    filter(); goToHash();
    document.documentElement.setAttribute("data-ready", "1");
  }, function () {
    $("loading").textContent = "The catalog could not be loaded just now.";
    $("kinds").hidden = true; $("jump").hidden = true;
  });
  $("q").addEventListener("input", filter);
  window.addEventListener("hashchange", goToHash);
})();
