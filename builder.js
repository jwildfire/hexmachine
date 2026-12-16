// The Builder page: make a hex sticker or a wide header (banner) from the pictures in catalog.js.
// Drawing is done by hex.js (stickers) and banner.js (headers); this file is the controls and the picker.
// Nothing from a data file is put into the page as markup: elements are built with createElement and textContent.
(function () {
  "use strict";
  var H = window.hexClips, B = window.orangeBanner;
  var CAT = (window.ORANGE_CATALOG || []).filter(function (e) { return e && typeof e.id === "string" && typeof e.type === "string"; });
  var CALM = H.CALM;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function merge(a, b) { var o = clone(a); Object.keys(b || {}).forEach(function (k) { o[k] = b[k]; }); return o; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function narrow() { return window.matchMedia("(max-width:899px)").matches; }
  var byId = Object.create(null); CAT.forEach(function (e) { byId[e.id] = e; });
  function ofType(t) { return CAT.filter(function (e) { return e.type === t; }); }

  // The picker: what each mode can use. "both" groups show in either mode.
  var GROUPS = [
    { key: "hexes", title: "Start from a hex", mode: "hex", types: ["hex"], blurb: "A finished sticker: click one to load it, then change anything." },
    { key: "headers", title: "Start from a header", mode: "header", types: ["header"], blurb: "A finished header: click one to load it, with its little live touches." },
    { key: "characters", title: "Characters", mode: "both", types: ["character"], blurb: "In Hex mode a click makes it the sticker's figure. In Header mode it joins the scene (up to 4)." },
    { key: "backgrounds", title: "Backgrounds", mode: "hex", types: ["background"], blurb: "What goes behind him on a hex." }
  ];

  // ---------- state ----------
  var BASE = { style: "pixel", cpose: "stand", frame: "hex", outfit: "none", face: "normal", ppose: "sit", pchar: "none", pface: "normal", bg: "kraft",
               hat: "none", eyes: "none", prop: "none", neck: "none", border: "orange", pose: "normal", caption: "", seed: 7 };
  var BORDERS = [["orange", "Orange"], ["ink", "Ink"], ["blue", "Blue"], ["white", "White"], ["gold", "Gold"], ["rainbow", "Rainbow"]];
  var S = { mode: "hex", hex: merge(BASE, { pchar: "wizard", bg: "space", border: "gold", seed: 11 }), hexFrom: null, lastFrame: "hex", header: null, headerFrom: null };
  var hexOk = false, live = null, byHand = false;
  var firstHeader = ofType("header")[0];
  S.header = B ? B.normalize(firstHeader ? firstHeader.recipe : B.random(20261213)) : null;
  S.headerFrom = firstHeader ? firstHeader.id : null;

  // ---------- small helpers ----------
  var toastT = 0;
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2200); }
  function crispIfUp(node, naturalW) {
    var show = node.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    node.classList.toggle("crisp", !show || show >= naturalW * 0.98);
  }
  // A character picture, cropped to the figure, on a small square canvas.
  function cropCanvas(e, pad) {
    var c = el("canvas", "crisp"), cr = Array.isArray(e.crop) && e.crop.length === 4 ? e.crop : [0, 0, 299, 329], file = H.safeFile(e.file); pad = pad || 6;
    var x0 = Math.max(0, cr[0] - pad), y0 = Math.max(0, cr[1] - pad), w = Math.min(300, cr[2] + pad + 1) - x0, h = Math.min(330, cr[3] + pad + 1) - y0, sz = Math.max(w, h);
    c.width = sz; c.height = sz;
    if (file) H.loadImg(file).then(function (im) { var g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(im, x0, y0, w, h, Math.round((sz - w) / 2), sz - h, w, h); }, function () {});
    return c;
  }
  // hex.js draws on its own canvas (#c, 600 x 680); copy from there.
  function full(rc) { return merge(BASE, rc); }
  function hexInto(rc, target) {
    if (!hexOk || !window.orangeHex) return false;
    try { window.orangeHex.draw(full(rc), undefined, true); } catch (e) { return false; }
    var g = target.getContext("2d"); g.clearRect(0, 0, target.width, target.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage($("c"), 0, 0, target.width, target.height); return true;
  }
  function figId(rc) { var r = full(rc); return r.pchar !== "none" ? "char-" + r.pchar : r.pface !== "normal" ? "face-" + r.pface : "pose-" + r.ppose; }

  // ---------- the picker ----------
  var cards = [], hexQueue = [], headerQueue = [];
  function thumbFor(e, box) {
    if (e.type === "character") { box.appendChild(cropCanvas(e)); return; }
    if (e.type === "hex") { var im = H.picture(e.file, ""); if (im) { box.classList.add("hexy"); box.appendChild(im); } return; }
    if (e.type === "background") { box.classList.add("hexy"); var c2 = el("canvas"); c2.width = 240; c2.height = 272; box.appendChild(c2); box.appendChild(el("span", "wait", "drawing...")); hexQueue.push([e, c2]); return; }
    if (e.type === "header") { box.appendChild(el("span", "wait", "drawing...")); headerQueue.push([e, box]); }
  }
  function thumbRecipe(e) { return e.type === "background" ? { bg: e.recipe.bg, ppose: "peek", pchar: "none", pface: "normal", border: "ink", seed: 3 } : e.recipe; }
  function drainHex() {
    var job = hexQueue.shift(); if (!job) return;
    if (hexInto(thumbRecipe(job[0]), job[1])) { var w = job[1].parentNode.querySelector(".wait"); if (w) w.remove(); }
    setTimeout(drainHex, 0);
  }
  function drainHeaders() {
    var job = headerQueue.shift(); if (!job || !B) return;
    B.draw(job[0].recipe, { scale: 1 }).then(function (c) {
      job[1].textContent = ""; job[1].appendChild(c); crispIfUp(c, c.width);
    }, function () { var w = job[1].querySelector(".wait"); if (w) w.textContent = "could not draw"; }).then(drainHeaders);
  }
  function tagLine(e) {
    if (e.type === "hex" && e.recipe && byId["bg-" + e.recipe.bg]) return byId["bg-" + e.recipe.bg].name;
    return (e.tags || []).filter(function (t) { return t !== "hex"; }).slice(0, 2).join(", ");
  }
  function buildPicker() {
    var root = $("picker"), jump = $("jump");
    GROUPS.forEach(function (g) {
      var sec = el("section", "sec" + (g.mode === "both" ? "" : " only-" + g.mode)); sec.id = "pick-" + g.key;
      var h = el("h2"); h.appendChild(document.createTextNode(g.title + " "));
      var list = CAT.filter(function (e) { return g.types.indexOf(e.type) >= 0 && e.recipe && typeof e.recipe === "object"; });
      h.appendChild(el("span", "count", String(list.length)));
      sec.appendChild(h); sec.appendChild(el("p", "blurb", g.blurb));
      var a = el("a", g.mode === "both" ? "" : "only-" + g.mode, g.title); a.href = "#pick-" + g.key; jump.appendChild(a);
      var grid = el("div", "grid"); sec.appendChild(grid);
      list.forEach(function (e) {
        var c = el("button", "card"); c.type = "button";
        if (e.type === "header") c.classList.add("wide");
        c.dataset.id = e.id;
        c.title = e.name + (e.caption ? ": " + e.caption : "");
        var box = el("span", "thumb"); c.appendChild(box); thumbFor(e, box);
        c.appendChild(el("span", "nm", e.name));
        var tl = tagLine(e); if (tl) c.appendChild(el("span", "tg", tl));
        c.addEventListener("click", function () { act(e); });
        grid.appendChild(c);
        cards.push({ e: e, el: c });
      });
      root.appendChild(sec);
    });
  }

  // ---------- the workbench ----------
  function setMode(m) {
    S.mode = m; document.body.classList.toggle("m-hex", m === "hex"); document.body.classList.toggle("m-header", m === "header");
    $("m-hex").classList.toggle("on", m === "hex"); $("m-hex").setAttribute("aria-pressed", String(m === "hex"));
    $("m-header").classList.toggle("on", m === "header"); $("m-header").setAttribute("aria-pressed", String(m === "header"));
    $("words").maxLength = m === "hex" ? 14 : 40;
    $("png").hidden = true;
    if (m === "header" && !live && B) live = B.mount($("hdrpv"), S.header);
    update();
  }
  function optLabel(list, id) { var o = list.filter(function (x) { return x.id === id; })[0]; return o ? o.label : String(id); }
  function update() {
    if (S.mode === "hex") {
      hexInto(S.hex, $("hexpv"));
      var nm = ""; try { nm = hexOk && window.orangeHex ? window.orangeHex.nameOf(full(S.hex)) : ""; } catch (e) { nm = ""; }
      $("bname").textContent = nm || "Warming up the machine...";
      var w = $("words"); if (document.activeElement !== w) w.value = S.hex.caption || "";
    } else if (B) {
      if (live) live.set(S.header);
      var from = S.headerFrom && byId[S.headerFrom];
      $("bname").textContent = from ? from.name : "Your header: " + optLabel(B.options().scenes, S.header.scene);
      var w2 = $("words"); if (document.activeElement !== w2) w2.value = S.header.words || "";
      figChips();
    }
    tools(); markSelected();
  }
  function markSelected() {
    var on = Object.create(null);
    if (S.mode === "hex") { on[figId(S.hex)] = 1; if (S.hex.frame !== "none") on["bg-" + S.hex.bg] = 1; if (S.hexFrom) on[S.hexFrom] = 1; }
    else { (S.header.figures || []).forEach(function (f) { on[f.sprite] = 1; }); if (S.headerFrom) on[S.headerFrom] = 1; }
    cards.forEach(function (c) { var s = !!on[c.e.id]; c.el.classList.toggle("sel", s); c.el.setAttribute("aria-pressed", String(s)); });
  }
  function chipRow(box, list, cur, set) {
    box.textContent = "";
    list.forEach(function (o) {
      var b = el("button", "site-btn sm" + (cur === o[0] ? " on" : ""), o[1]); b.type = "button"; b.setAttribute("aria-pressed", String(cur === o[0]));
      b.addEventListener("click", function () { set(o[0]); S.hexFrom = S.mode === "hex" ? null : S.hexFrom; update(); });
      box.appendChild(b);
    });
  }
  var DRIFT_NAME = { snow: "Snow", fireflies: "Fireflies", confetti: "Confetti", leaves: "Leaves", petals: "Petals", dust: "Dust" };
  function touchLabel(t, sc) {
    if (t === "drift") return DRIFT_NAME[sc.drift] || "Drift";
    if (t === "comet") return sc.id === "den" ? "Blinking cursor" : "Shooting star";
    return t === "twinkle" ? "Twinkle" : t === "bob" ? "A figure bobs" : t;
  }
  function hdr(fn) { return function (v) { fn(v); S.header = B.normalize(S.header); S.headerFrom = null; }; }
  function tools() {
    if (S.mode === "hex") {
      var bgOn = S.hex.frame !== "none";
      chipRow($("frames"), [["hex", "Hex"], ["circle", "Circle"], ["square", "Square"]], bgOn ? S.hex.frame : "", function (v) { S.hex.frame = S.lastFrame = v; });
      chipRow($("borders"), BORDERS, S.hex.border, function (v) { S.hex.border = v; });
      chipRow($("bgonoff"), [[true, "On"], [false, "Off (just Orange)"]], bgOn, function (v) { S.hex.frame = v ? S.lastFrame : "none"; });
      return;
    }
    if (!B) return;
    var O = B.options(), sc = O.scenes.filter(function (s) { return s.id === S.header.scene; })[0];
    chipRow($("bgonoff"), [[true, "Scene"], [false, "Off (clear)"]], S.header.background, hdr(function (v) { S.header.background = v; }));
    chipRow($("scene"), O.scenes.map(function (s) { return [s.id, s.label]; }), S.header.scene, hdr(function (v) {
      if (v !== S.header.scene) { S.header.scene = v; var n = O.scenes.filter(function (s) { return s.id === v; })[0]; if (n) S.header.touches = n.defaultTouches.slice(); }
    }));
    chipRow($("shape"), O.shapes.map(function (s) { return [s, s + ":1"]; }), S.header.shape, hdr(function (v) { S.header.shape = v; }));
    chipRow($("palette"), O.palettes.map(function (p) { return [p.id, p.label]; }), S.header.palette, hdr(function (v) { S.header.palette = v; }));
    chipRow($("wordsAt"), [["left", "Left"], ["center", "Middle"], ["right", "Right"]], S.header.wordsAt, hdr(function (v) { S.header.wordsAt = v; }));
    chipRow($("placing"), [[false, "Place them for me"], [true, "Place by hand"]], byHand, hdr(function (v) {
      byHand = v; S.header.figures.forEach(function (f, i) { f.x = v ? Math.round((i + 1) / (S.header.figures.length + 1) * 100) / 100 : null; });
    }));
    var tb = $("touches"); tb.textContent = "";
    (sc ? sc.touches : []).forEach(function (t) {
      var onNow = S.header.touches.indexOf(t) >= 0, b = el("button", "site-btn sm" + (onNow ? " on" : ""), touchLabel(t, sc)); b.type = "button"; b.setAttribute("aria-pressed", String(onNow));
      b.addEventListener("click", function () {
        S.header.touches = onNow ? S.header.touches.filter(function (x) { return x !== t; }) : S.header.touches.concat([t]);
        S.header = B.normalize(S.header); S.headerFrom = null; update();
      });
      tb.appendChild(b);
    });
  }
  function figChips() {
    var box = $("figs"); box.textContent = "";
    if (!S.header.figures.length) { box.appendChild(el("span", "bhint", "No figures yet: pick a character below.")); return; }
    S.header.figures.forEach(function (f, i) {
      var e = byId[f.sprite] || { name: f.sprite, file: "sprites/" + f.sprite + ".png" };
      var chip = el("span", "fchip");
      var rm = el("button"); rm.type = "button"; rm.title = "Take " + e.name + " out"; rm.setAttribute("aria-label", "Take " + e.name + " out");
      rm.appendChild(cropCanvas(e, 2)); rm.appendChild(document.createTextNode(e.name + " ×"));
      rm.addEventListener("click", function () { S.header.figures.splice(i, 1); S.headerFrom = null; update(); });
      var fl = el("button", "fl" + (f.flip ? " on" : ""), "Flip"); fl.type = "button"; fl.setAttribute("aria-pressed", String(!!f.flip)); fl.title = "Turn " + e.name + " around";
      fl.addEventListener("click", function () { f.flip = !f.flip; S.headerFrom = null; update(); });
      chip.appendChild(rm); chip.appendChild(fl);
      if (byHand) {
        var rg = el("input"); rg.type = "range"; rg.min = "0"; rg.max = "100"; rg.value = String(Math.round((f.x === null || f.x === undefined ? 0.5 : f.x) * 100));
        rg.setAttribute("aria-label", "Where " + e.name + " stands");
        rg.addEventListener("input", function () { f.x = rg.value / 100; S.header = B.normalize(S.header); S.headerFrom = null; if (live) live.set(S.header); });
        chip.appendChild(rg);
      }
      box.appendChild(chip);
    });
  }

  // What a click on a picker card does.
  function act(e) {
    $("png").hidden = true;
    switch (e.type) {
      case "character":
        if (S.mode === "hex") { S.hex = merge(S.hex, e.recipe || {}); S.hexFrom = null; }
        else {
          if (S.header.figures.length >= 4) { toast("Four is the most a header holds: take one out first."); return; }
          S.header.figures.push({ sprite: e.sprite || e.id, flip: S.header.figures.length % 2 === 1, x: byHand ? 0.5 : null }); S.header = B.normalize(S.header); S.headerFrom = null;
        }
        break;
      case "background":
        if (S.mode !== "hex") { S.mode = "hex"; toast("Backgrounds are for hexes: switched to Hex."); }
        S.hex.bg = e.recipe.bg; if (S.hex.frame === "none") S.hex.frame = S.lastFrame; S.hexFrom = null;
        break;
      case "hex":
        S.mode = "hex"; S.hex = full(e.recipe); S.hexFrom = e.id; if (S.hex.frame !== "none") S.lastFrame = S.hex.frame;
        break;
      case "header":
        if (!B) return;
        S.mode = "header"; S.header = B.normalize(clone(e.recipe)); S.headerFrom = e.id; byHand = false;
        break;
      default: return;
    }
    if (!document.body.classList.contains("m-" + S.mode)) setMode(S.mode); else update();
    if (!narrow()) return;
    var cs = getComputedStyle(document.documentElement), acc = cs.getPropertyValue("--accent").trim(), sh = cs.getPropertyValue("--shadow").trim();
    if ($("bench").animate && !CALM && acc) $("bench").animate([{ boxShadow: "0 0 0 3px " + acc }, { boxShadow: "0 10px 22px " + (sh || "transparent") }], { duration: 500 });
  }

  // ---------- controls ----------
  $("m-hex").addEventListener("click", function () { setMode("hex"); });
  $("m-header").addEventListener("click", function () { setMode("header"); });
  $("toolsbtn").addEventListener("click", function () { var o = $("bench").classList.toggle("open"); $("toolsbtn").setAttribute("aria-expanded", String(o)); });
  $("words").addEventListener("input", function (ev) {
    if (S.mode === "hex") { S.hex.caption = ev.target.value.slice(0, 14); S.hexFrom = null; update(); }
    else { S.header.words = ev.target.value.slice(0, 40); S.header = B.normalize(S.header); S.headerFrom = null; update(); }
  });
  $("jump").addEventListener("click", function (ev) {
    var a = ev.target.closest ? ev.target.closest("a") : null; if (!a) return;
    var t = $(a.getAttribute("href").slice(1)); if (!t) return;
    ev.preventDefault();
    var off = narrow() ? $("bench").getBoundingClientRect().height : 0;
    window.scrollTo({ top: t.getBoundingClientRect().top + window.pageYOffset - off - 10, behavior: CALM ? "auto" : "smooth" });
  });
  var CAPS = ["", "", "", "meow", "ship it", "hi", "LGTM", "nap", "v6", "boss"];
  $("wb-surprise").addEventListener("click", function () {
    $("png").hidden = true;
    if (S.mode === "hex") {
      var who = pick(ofType("character")), bg = pick(ofType("background").filter(function (b) { return b.public !== false; }));
      var fr = Math.random() < 0.75 ? "hex" : pick(["circle", "square"]);
      S.hex = full(merge(who ? who.recipe : BASE, { bg: bg ? bg.recipe.bg : "kraft", border: pick(BORDERS)[0], frame: fr, caption: pick(CAPS), seed: Math.floor(Math.random() * 1e9) }));
      S.lastFrame = fr; S.hexFrom = null;
    } else if (B) { S.header = B.random(); S.headerFrom = null; byHand = false; }
    update();
  });
  function showPng(url, name) {
    $("pngimg").src = url; $("png").hidden = false;
    try { var a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { /* downloads blocked: the picture can be saved by hand */ }
  }
  function cannotSave() { $("png").hidden = false; $("pngnote").textContent = "This page cannot save the picture here."; $("pngimg").removeAttribute("src"); }
  $("wb-save").addEventListener("click", function () {
    $("pngnote").textContent = "Your PNG. If no file was saved, press and hold (or right-click) the picture and save it.";
    if (S.mode === "hex") {
      var url = "", nm = "orange";
      try { var r = full(S.hex); url = window.orangeHex.draw(r); nm = window.orangeHex.nameOf(r); } catch (e) { url = ""; }
      if (!url) { cannotSave(); return; }
      showPng(url, String(nm).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".png");
      hexInto(S.hex, $("hexpv"));
    } else if (B) {
      B.draw(S.header, { scale: 4 }).then(function (c) {
        var u = ""; try { u = c.toDataURL("image/png"); } catch (e) { u = ""; }
        if (!u) { cannotSave(); return; }
        showPng(u, "orange-header-" + String(S.header.scene).replace(/[^a-z0-9-]/g, "") + "-" + (S.header.seed | 0) + ".png");
      }, cannotSave);
    }
  });

  // ---------- start ----------
  // Link helper: builder.html?pick=a,b,c applies these in order once the machine is ready. Each must be
  // "mode-hex", "mode-header", "tools", or the id of a picture in the catalog; anything else is ignored.
  function picksFromAddress() {
    var raw = new URLSearchParams(location.search).get("pick");
    return (raw ? raw.split(",") : []).slice(0, 8).filter(function (id) { return id === "mode-hex" || id === "mode-header" || id === "tools" || !!byId[id]; });
  }
  function runPicks() {
    picksFromAddress().forEach(function (id) {
      if (id === "mode-header" || id === "mode-hex") setMode(id.slice(5));
      else if (id === "tools") $("toolsbtn").click();
      else act(byId[id]);
    });
    document.documentElement.setAttribute("data-ready", "1");
  }
  buildPicker();
  var early = picksFromAddress().filter(function (id) { return id === "mode-header"; }).length;
  setMode(early ? "header" : "hex"); drainHeaders();
  var tries = 0;
  (function waitHex() {       // hex.js is ready when it has drawn its first sticker (pictures loaded, or its 6 second wait ran out)
    if (!(window.orangeHex && $("out").getAttribute("src")) && tries++ < 100) { setTimeout(waitHex, 100); return; }
    hexOk = !!window.orangeHex; update(); drainHex(); runPicks();
  })();
})();
