// Animations view for the Orange Hex Machine. Shown at index.html#animations.
// No libraries, no network. Pictures are the GIFs in ./gifs/.
(function () {
  "use strict";
  var CALM = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  var LIST = [
    { f: "tree.gif", t: "By the tree", c: "Orange keeps watch over the Christmas tree." },
    { f: "fireside.gif", t: "Fireside", c: "A warm spot by the fire." },
    { f: "nap.gif", t: "Nap", c: "Orange asleep, which is most of the day." },
    { f: "high-five.gif", t: "High five", c: "A high five, wide screen." },
    { f: "high-five-once.gif", t: "High five, once", c: "The small version that plays one time." },
    { f: "menorah.gif", t: "Menorah", c: "Candles lit for Hanukkah." },
    { f: "menorah-thanks.gif", t: "Menorah, thank you", c: "Candles lit, with thanks." },
    { f: "walk.gif", t: "Walk", c: "Orange out for a stroll." },
    { f: "pounce.gif", t: "Pounce", c: "Wiggle, wiggle, pounce." },
    { f: "hacker.gif", t: "Hacker", c: "Orange at the keyboard." },
    { f: "hacker-small.gif", t: "Hacker, small", c: "The little looping one." },
    { f: "snowman.gif", t: "Snowman", c: "Orange meets a snowman." },
    { f: "cocoa.gif", t: "Cocoa", c: "Cocoa and gingerbread, just out of reach." },
    { f: "tangled-lights.gif", t: "Tangled lights", c: "Someone untangled most of them." },
    { f: "caroling.gif", t: "Caroling", c: "A carol under the street lamp." },
    { f: "sled.gif", t: "Sled", c: "Tree and gifts, ready to go." },
    { f: "snow-globe.gif", t: "Snow globe", c: "Watching the snow swirl." },
    { f: "cookies.gif", t: "Cookies for Santa", c: "The cookies were for Santa." },
    { f: "gingerbread-house.gif", t: "Gingerbread house", c: "Do not eat the roof." },
    { f: "northern-lights.gif", t: "Northern lights", c: "Lights over the snow." },
    { f: "ornament.gif", t: "Ornament", c: "It swings. He watches." },
    { f: "snowy-window.gif", t: "Snowy window", c: "Asleep while it snows." },
    { f: "gift-nap.gif", t: "Gift nap", c: "Guarding the gifts." }
  ];
  var cur = -1, timer = 0, auto = !CALM;

  var css = document.createElement("style");
  css.textContent =
    "#anim{display:none}body.anim #anim{display:block}body.anim .wrap>.grid,body.anim .wrap>.sub{display:none}" +
    "#anim .stagebox{background:var(--card);border:1.5px solid var(--line);border-radius:16px;padding:12px;text-align:center;min-height:200px;display:flex;align-items:center;justify-content:center}" +
    "#anim #astage{max-width:100%;max-height:60vh;height:auto;image-rendering:pixelated;display:block}" +
    "#anim #atitle{font-weight:700;font-size:18px;margin:10px 0 2px;text-align:center}" +
    "#anim #acap{color:var(--muted);margin:0;text-align:center}" +
    "#anim .btns a.btn{font:inherit;color:inherit;text-decoration:none;border:1.5px solid var(--line);background:var(--card);border-radius:999px;padding:7px 13px;display:inline-block}" +
    "#anim .btns a.btn:hover{border-color:var(--accent)}" +
    "#anim #athumbs{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:16px}" +
    "#anim #athumbs button{padding:6px;border-radius:12px;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12.5px;min-width:0}" +
    "#anim #athumbs img{width:100%;height:64px;object-fit:contain;image-rendering:pixelated}" +
    "a.animlink{display:inline-block;font:inherit;color:inherit;text-decoration:none;border:1.5px solid var(--line);background:var(--card);border-radius:999px;padding:7px 13px}" +
    "a.animlink:hover{border-color:var(--accent)}";
  document.head.appendChild(css);

  var root = document.getElementById("anim");
  if (!root) return;
  root.innerHTML =
    '<p class="sub">Orange, animated. Made with an image model and assembled in Aseprite.</p>' +
    '<div class="stagebox"><img id="astage" alt="" hidden><span class="empty" id="aempty"></span></div>' +
    '<div id="atitle"></div><p id="acap"></p>' +
    '<div class="btns"><button id="aprev" aria-label="Previous animation">&larr; Previous</button>' +
    '<button class="big" id="asurp">Surprise me</button>' +
    '<button id="anext" aria-label="Next animation">Next &rarr;</button>' +
    '<a class="btn" id="asave" download hidden>Save GIF</a></div>' +
    '<p class="hint" style="text-align:center">Arrow keys move between animations.' + (CALM ? " Motion is off because your device asked for less motion; pick one to play it." : "") + '</p>' +
    '<div id="athumbs"></div>' +
    '<p class="hint" style="text-align:center"><a href="#">Back to the sticker machine</a></p>';

  var $ = function (id) { return document.getElementById(id); };
  $("aempty").textContent = CALM ? "Pick an animation below to play it." : "";
  var thumbs = $("athumbs");
  LIST.forEach(function (a, i) {
    var b = document.createElement("button");
    if (!CALM) { var im = document.createElement("img"); im.loading = "lazy"; im.alt = ""; im.src = "gifs/" + a.f; b.appendChild(im); }
    var s = document.createElement("span"); s.textContent = a.t; b.appendChild(s);
    b.addEventListener("click", function () { auto = false; show(i); });
    thumbs.appendChild(b);
  });

  function show(i) {
    cur = (i + LIST.length) % LIST.length; var a = LIST[cur];
    var im = $("astage"); im.src = "gifs/" + a.f; im.alt = a.t + ": " + a.c; im.hidden = false; $("aempty").textContent = "";
    $("atitle").textContent = a.t; $("acap").textContent = a.c;
    var s = $("asave"); s.href = "gifs/" + a.f; s.setAttribute("download", "orange-" + a.f); s.hidden = false;
    Array.prototype.forEach.call(thumbs.children, function (b, j) { b.classList.toggle("on", j === cur); });
    clearTimeout(timer);
    if (auto && !CALM) timer = setTimeout(function () { show(cur + 1); }, 9000);
  }
  function stopAuto() { auto = false; clearTimeout(timer); }
  $("aprev").addEventListener("click", function () { stopAuto(); show(cur - 1); });
  $("anext").addEventListener("click", function () { stopAuto(); show(cur + 1); });
  $("asurp").addEventListener("click", function () { stopAuto(); var n; do { n = Math.floor(Math.random() * LIST.length); } while (n === cur && LIST.length > 1); show(n); });
  document.addEventListener("keydown", function (e) {
    if (!document.body.classList.contains("anim") || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowLeft") { stopAuto(); show(cur - 1); } else if (e.key === "ArrowRight") { stopAuto(); show(cur + 1); }
  });

  function route() {
    var on = location.hash === "#animations";
    document.body.classList.toggle("anim", on);
    if (!on) { clearTimeout(timer); return; }
    if (cur < 0 && !CALM) show(0); else if (cur >= 0) show(cur);
  }
  window.addEventListener("hashchange", route);
  route();
})();
