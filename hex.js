/* Orange Hex Machine. Draws a hex sticker of Orange on a canvas from his cutout picture
   (cat.js holds it as a data URI so the canvas stays readable inside a sandboxed frame).
   No network, no libraries. State is a small "recipe" object; the same recipe always
   draws the same sticker. */
(function () {
  "use strict";
  var W = 600, H = 680, CX = 300, CY = 340, R = 328;
  var INK = "#2a1a0f";
  var cv = document.getElementById("c"), g = cv.getContext("2d");
  var out = document.getElementById("out");
  var cat = new Image();

  // ---------- options ----------
  var OPTS = {
    style: [["pixel", "Pixel Orange"], ["sticker", "Sticker"], ["toon", "Cartoon"]],
    cpose: [["stand", "Standing"], ["wave", "Waving"], ["cheer", "Cheering"], ["sit", "Sitting"], ["run", "Running"], ["jump", "Jumping"], ["loaf", "Loaf"], ["sleep", "Asleep"]],
    frame: [["hex", "Hex"], ["circle", "Circle"], ["square", "Square"], ["none", "No frame"]],
    outfit: [["none", "Just Orange"], ["astronaut", "Astronaut"], ["chef", "Chef"], ["hooper", "Point guard"], ["wizard", "Wizard"], ["hacker", "Hacker"],
             ["pirate", "Pirate"], ["detective", "Detective"], ["hero", "Caped hero"], ["doc", "Doctor"], ["king", "King"], ["golfer", "Disc golfer"]],
    face: [["normal", "Normal"], ["happy", "Happy"], ["wink", "Wink"], ["sleepy", "Sleepy"], ["wow", "Surprised"], ["grumpy", "Grumpy"], ["tongue", "Tongue out"]],
    // Pixel Orange: whole figures from sprites/ (one picture each, so pose, character and face cannot be mixed)
    ppose: [["sit", "Sitting"], ["stand", "Standing"], ["wave", "Waving"], ["cheer", "Cheering"], ["loaf", "Loaf"], ["sleep", "Asleep"], ["peek", "Peeking"], ["run", "Jumping"]],
    pchar: [["none", "None"], ["astronaut", "Astronaut"], ["chef", "Chef"], ["pointguard", "Point guard"], ["wizard", "Wizard"], ["hacker", "Hacker"], ["pirate", "Pirate"],
            ["detective", "Detective"], ["hero", "Caped hero"], ["doctor", "Doctor"], ["king", "King"], ["discgolfer", "Disc golfer"], ["santa", "Santa"], ["birthday", "Birthday"],
            ["elf", "Elf"], ["reindeer", "Reindeer"], ["winter", "Winter"], ["newyear", "New year"]],
    pface: [["normal", "Normal"], ["happy", "Happy"], ["wink", "Wink"], ["sleepy", "Sleepy"], ["surprised", "Surprised"], ["grumpy", "Grumpy"], ["tongue", "Tongue out"], ["heart", "Heart eyes"]],
    bg: [["kraft", "Kraft orange"], ["matrix", "Code rain"], ["burst", "Sunburst"], ["disco", "Disco hexes"],
         ["space", "Deep space"], ["sky", "Carolina sky"], ["blueprint", "Blueprint"], ["rainbow", "Rainbow"],
         ["confetti", "Confetti"], ["dots", "Comic dots"], ["court", "Hardwood"], ["grass", "Disc golf"], ["plain", "Plain cream"]],
    hat: [["none", "None"], ["antenna", "Bot antenna"], ["party", "Party hat"], ["crown", "Crown"], ["cap", "Flat cap"],
          ["wizard", "Wizard hat"], ["halo", "Halo"], ["chef", "Chef hat"], ["headband", "Headband"]],
    eyes: [["none", "None"], ["shades", "Shades"], ["monocle", "Monocle"], ["specs", "Round specs"], ["visor", "Laser visor"], ["hearts", "Heart eyes"]],
    prop: [["none", "None"], ["laptop", "Laptop"], ["plane", "Paper plane"], ["mug", "Coffee"], ["fish", "Fish"],
           ["glass", "Magnifier"], ["bolt", "Lightning"], ["ball", "Basketball"], ["disc", "Flying disc"], ["stars", "Sparkles"]],
    neck: [["none", "None"], ["bowtie", "Bow tie"], ["bell", "Bell collar"], ["scarf", "Scarf"], ["medal", "Medal"]],
    border: [["ink", "Ink"], ["orange", "Orange"], ["blue", "Carolina blue"], ["white", "White"], ["rainbow", "Rainbow"], ["gold", "Gold"]],
    pose: [["normal", "Normal"], ["flip", "Flipped"], ["big", "Close up"], ["peek", "Peeking"], ["tilt", "Tilted"]]
  };
  var LABELS = { cpose: "Pose", frame: "Frame", outfit: "Character", face: "Face", style: "Style", ppose: "Pose", pchar: "Character", pface: "Face", bg: "Background", hat: "On his head", eyes: "On his eyes", prop: "Prop", neck: "Round his neck", border: "Border", pose: "Pose" };
  // Daily figures: whole-body pictures of Orange made elsewhere, listed in figures.js. The style only shows when there are some.
  var FIGSRC = (window.ORANGE_FIGURES || []).filter(function (f) { return f && f.id && typeof f.src === "string" && f.src.indexOf("data:image/png;base64,") === 0; });
  var FIGS = {};
  if (FIGSRC.length) { OPTS.style.push(["fig", "Daily figure"]); OPTS.fig = FIGSRC.map(function (f) { return [String(f.id), String(f.label || f.id)]; }); LABELS.fig = "Figure"; }
  var ORDER = ["bg", "hat", "eyes", "prop", "neck", "border", "pose"];
  var SHOWN = ["style", "fig", "frame", "ppose", "pchar", "pface", "outfit", "cpose", "pose", "face", "bg", "hat", "eyes", "prop", "neck", "border"];   // the order of the controls
  var ONLY = { fig: "fig", hat: "sticker,pixel,toon", eyes: "sticker,pixel,toon", neck: "sticker,pixel,toon", pose: "sticker", ppose: "pixel", pchar: "pixel", pface: "pixel", cpose: "toon", outfit: "toon", face: "toon" };                                           // controls that belong to one style
  var CAPTIONS = ["", "", "", "v6", "v7", "ship it", "nope", "meow", "LGTM", "404", "beta", "sudo", "nap", "boss", "WIP", "hi", "ok fine"];
  var ADJ = ["Fearless", "Sleepy", "Suspicious", "Glorious", "Caffeinated", "Sneaky", "Majestic", "Unbothered", "Chaotic", "Diligent", "Radical", "Cosmic", "Certified", "Reluctant", "Turbo"];
  var NOUN = {
    antenna: "Bot", party: "Party Animal", crown: "King", cap: "Newsy", wizard: "Wizard", halo: "Angel", chef: "Chef", headband: "Point Guard",
    laptop: "Hacker", plane: "Sender", mug: "Morning Cat", fish: "Fisherman", glass: "Inspector", bolt: "Storm", ball: "Hooper", disc: "Disc Golfer", stars: "Star",
    shades: "Cool Guy", monocle: "Gentleman", specs: "Professor", visor: "Laser Cat", hearts: "Romantic",
    bowtie: "Host", bell: "House Cat", scarf: "Poet", medal: "Champion"
  };

  // ---------- helpers ----------
  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function pick(r, list) { return list[Math.floor(r() * list.length)]; }
  function hexPath(c, rad) {
    c.beginPath();
    for (var i = 0; i < 6; i++) { var a = Math.PI / 180 * (60 * i - 90); c[i ? "lineTo" : "moveTo"](CX + rad * Math.cos(a), CY + rad * Math.sin(a)); }
    c.closePath();
  }
  // The frame: a hex, a circle, a rounded square, or nothing at all (a bare figure on a clear background).
  var CAPY = { hex: 596, circle: 572, square: 580, none: 628 };
  function framePath(c, kind, inset) {
    if (kind === "circle") { c.beginPath(); c.arc(CX, CY, 292 - inset, 0, Math.PI * 2); c.closePath(); }
    else if (kind === "square") { c.beginPath(); c.roundRect(16 + inset, 56 + inset, 568 - inset * 2, 568 - inset * 2, Math.max(4, 40 - inset)); c.closePath(); }
    else hexPath(c, R - inset);
  }
  function ink(c, w) { c.strokeStyle = INK; c.lineWidth = w || 5; c.lineJoin = "round"; c.lineCap = "round"; }
  function star(c, x, y, r1, r2, n) {
    c.beginPath();
    for (var i = 0; i < n * 2; i++) { var a = Math.PI * i / n - Math.PI / 2, r = i % 2 ? r2 : r1; c[i ? "lineTo" : "moveTo"](x + r * Math.cos(a), y + r * Math.sin(a)); }
    c.closePath();
  }
  function heart(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y + s * .9);
    c.bezierCurveTo(x - s * 1.6, y - s * .2, x - s * .7, y - s * 1.2, x, y - s * .35);
    c.bezierCurveTo(x + s * .7, y - s * 1.2, x + s * 1.6, y - s * .2, x, y + s * .9); c.closePath();
  }
  var RAINBOW = ["#e8482a", "#e8862a", "#e8c52a", "#4caf6a", "#7bafd4", "#8a63d2"];

  // ---------- backgrounds ----------
  var BG = {
    plain: function (c) { c.fillStyle = "#fbeed9"; c.fillRect(0, 0, W, H); },
    kraft: function (c, r) {
      c.fillStyle = "#d98a2b"; c.fillRect(0, 0, W, H);
      for (var i = 0; i < 900; i++) { c.fillStyle = r() < .5 ? "rgba(255,225,170,.10)" : "rgba(120,60,10,.10)"; c.fillRect(r() * W, r() * H, 1 + r() * 26, 1.5); }
    },
    matrix: function (c, r) {
      c.fillStyle = "#04140a"; c.fillRect(0, 0, W, H); c.font = "bold 20px Menlo,monospace"; c.textAlign = "center";
      for (var x = 12; x < W; x += 22) {
        var head = r() * H, len = 6 + r() * 14;
        for (var k = 0; k < 34; k++) {
          var y = k * 21, d = (head - y) / 21;
          var a = d >= 0 && d < len ? 1 - d / len : .12;
          c.fillStyle = d >= 0 && d < 1 ? "rgba(200,255,210," + a + ")" : "rgba(60,220,90," + a + ")";
          c.fillText(r() < .5 ? "0" : "1", x, y + 18);
        }
      }
    },
    burst: function (c, r) {
      var cols = pick(r, [["#ffd166", "#f4a340"], ["#ffe9a8", "#f08a4b"], ["#bfe3f5", "#7bafd4"], ["#ffd1dc", "#f28ca3"]]);
      for (var i = 0; i < 24; i++) { c.fillStyle = cols[i % 2]; c.beginPath(); c.moveTo(CX, CY + 40); c.arc(CX, CY + 40, 700, i * Math.PI / 12, (i + 1) * Math.PI / 12); c.fill(); }
    },
    disco: function (c, r) {
      c.fillStyle = "#1a0f2e"; c.fillRect(0, 0, W, H);
      var s = 34, hh = s * Math.sqrt(3) / 2;
      for (var row = -1; row < 24; row++) for (var col = -1; col < 14; col++) {
        var x = col * s * 1.5, y = row * hh * 2 + (col % 2 ? hh : 0);
        c.beginPath(); for (var i = 0; i < 6; i++) { var a = Math.PI / 3 * i; c[i ? "lineTo" : "moveTo"](x + (s - 3) * Math.cos(a), y + (s - 3) * Math.sin(a)); } c.closePath();
        c.fillStyle = "hsla(" + Math.floor(r() * 360) + ",85%," + (35 + r() * 30) + "%," + (.35 + r() * .65) + ")"; c.fill();
      }
    },
    space: function (c, r) {
      var gr = c.createRadialGradient(CX, CY, 40, CX, CY, 420); gr.addColorStop(0, "#3a2a6a"); gr.addColorStop(1, "#070714"); c.fillStyle = gr; c.fillRect(0, 0, W, H);
      for (var i = 0; i < 170; i++) { c.fillStyle = "rgba(255,255,255," + (.3 + r() * .7) + ")"; var s = r() < .9 ? 1 + r() * 1.6 : 3; c.beginPath(); c.arc(r() * W, r() * H, s, 0, 7); c.fill(); }
      var px = 90 + r() * 80, py = 120 + r() * 60; c.fillStyle = "#e9b96e"; c.beginPath(); c.arc(px, py, 34, 0, 7); c.fill();
      c.strokeStyle = "rgba(255,240,200,.85)"; c.lineWidth = 6; c.beginPath(); c.ellipse(px, py, 58, 14, -.4, 0, 7); c.stroke();
    },
    sky: function (c, r) {
      var gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#7bafd4"); gr.addColorStop(1, "#d6ecfa"); c.fillStyle = gr; c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(255,255,255,.92)";
      for (var i = 0; i < 6; i++) { var x = r() * W, y = 60 + r() * 360, s = 26 + r() * 22; for (var k = 0; k < 5; k++) { c.beginPath(); c.arc(x + (k - 2) * s * .8, y - (k % 2) * s * .4, s, 0, 7); c.fill(); } }
    },
    blueprint: function (c, r) {
      c.fillStyle = "#1f4e8c"; c.fillRect(0, 0, W, H);
      for (var x = 0; x < W; x += 20) { c.strokeStyle = x % 100 ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.34)"; c.lineWidth = 1; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); c.beginPath(); c.moveTo(0, x); c.lineTo(W, x); c.stroke(); }
      for (var y = 600; y < H; y += 20) { c.strokeStyle = "rgba(255,255,255,.14)"; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 2; c.setLineDash([8, 6]);
      c.beginPath(); c.arc(CX, CY, 200 + r() * 40, 0, 7); c.stroke(); c.beginPath(); c.moveTo(60, 120 + r() * 60); c.lineTo(540, 520 + r() * 60); c.stroke(); c.setLineDash([]);
    },
    rainbow: function (c, r) {
      var off = Math.floor(r() * 6);
      c.save(); c.translate(CX, CY); c.rotate(-.5); for (var i = -8; i < 9; i++) { c.fillStyle = RAINBOW[((i + off) % 6 + 6) % 6]; c.fillRect(-600, i * 60, 1200, 61); } c.restore();
    },
    confetti: function (c, r) {
      c.fillStyle = "#fff6e6"; c.fillRect(0, 0, W, H);
      for (var i = 0; i < 260; i++) { c.save(); c.translate(r() * W, r() * H); c.rotate(r() * 6.3); c.fillStyle = pick(r, RAINBOW); if (r() < .5) c.fillRect(-7, -3, 14, 6); else { c.beginPath(); c.arc(0, 0, 4.5, 0, 7); c.fill(); } c.restore(); }
    },
    dots: function (c, r) {
      var cols = pick(r, [["#ffd23f", "#f6a21c"], ["#ff8fa3", "#e8486a"], ["#9be3c4", "#3aa37a"], ["#b9d8ee", "#5f9cc9"]]);
      c.fillStyle = cols[0]; c.fillRect(0, 0, W, H); c.fillStyle = cols[1];
      for (var y = 0; y < H + 20; y += 22) for (var x = (y / 22 % 2) * 11; x < W + 20; x += 22) { var s = 2 + 7 * Math.max(0, 1 - Math.hypot(x - CX, y - CY) / 420); c.beginPath(); c.arc(x, y, s, 0, 7); c.fill(); }
    },
    court: function (c, r) {
      for (var x = 0; x < W; x += 40) { c.fillStyle = "hsl(" + (30 + r() * 6) + ",62%," + (58 + r() * 9) + "%)"; c.fillRect(x, 0, 40, H); }
      c.strokeStyle = "rgba(90,45,10,.25)"; c.lineWidth = 1.5; for (var x2 = 0; x2 < W; x2 += 40) { c.beginPath(); c.moveTo(x2, 0); c.lineTo(x2, H); c.stroke(); }
      c.strokeStyle = "#fff"; c.lineWidth = 7; c.beginPath(); c.arc(CX, 120, 150, 0, Math.PI); c.stroke(); c.beginPath(); c.moveTo(0, 120); c.lineTo(W, 120); c.stroke();
    },
    grass: function (c, r) {
      var gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#bfe6ff"); gr.addColorStop(.42, "#e9f7ff"); gr.addColorStop(.43, "#6bbf59"); gr.addColorStop(1, "#3f8f3a"); c.fillStyle = gr; c.fillRect(0, 0, W, H);
      for (var i = 0; i < 7; i++) { var x = 30 + r() * 540, y = 250 + r() * 50, s = 26 + r() * 30; c.fillStyle = "#6b4a2b"; c.fillRect(x - 4, y, 8, 46); c.fillStyle = pick(r, ["#2f7d4f", "#3c9a5f", "#27693f"]); c.beginPath(); c.moveTo(x, y - s * 1.8); c.lineTo(x - s, y + 12); c.lineTo(x + s, y + 12); c.closePath(); c.fill(); }
      // a disc golf basket
      var bx = 470, by = 300; c.strokeStyle = "#d9d9d9"; c.lineWidth = 5; c.beginPath(); c.moveTo(bx, by - 70); c.lineTo(bx, by + 60); c.stroke();
      c.fillStyle = "#f2c230"; c.fillRect(bx - 26, by - 76, 52, 9); c.strokeStyle = "#c9c9c9"; c.lineWidth = 2;
      for (var k = -4; k <= 4; k++) { c.beginPath(); c.moveTo(bx + k * 6, by - 66); c.lineTo(bx + k * 3, by - 6); c.stroke(); }
      c.strokeStyle = "#bdbdbd"; c.lineWidth = 6; c.beginPath(); c.ellipse(bx, by, 30, 9, 0, 0, 7); c.stroke();
    }
  };

  // ---------- things drawn on Orange ----------
  // All in the picture's own pixels (355 x 360). His face tilts about 26 degrees; HEAD puts
  // the origin between his eyes with x along the eye line, so hats and glasses sit straight on him.
  var EYE = [170, 188], TILT = Math.atan2(45, 90), EYE_DX = 50;
  function HEAD(c, fn) { c.save(); c.translate(EYE[0], EYE[1]); c.rotate(TILT); fn(); c.restore(); }

  var HAT = {
    antenna: function (c) { HEAD(c, function () {
      ink(c, 7); c.beginPath(); c.moveTo(8, -88); c.lineTo(8, -160); c.stroke();
      c.fillStyle = "#f39a1e"; c.beginPath(); c.arc(8, -172, 17, 0, 7); c.fill(); ink(c, 5); c.stroke();
      c.fillStyle = "#555"; c.beginPath(); c.ellipse(8, -86, 20, 8, 0, 0, 7); c.fill(); c.stroke();
    }); },
    party: function (c, r) { HEAD(c, function () {
      var col = pick(r, ["#e8486a", "#7bafd4", "#8a63d2", "#4caf6a"]);
      c.beginPath(); c.moveTo(-52, -76); c.lineTo(14, -216); c.lineTo(68, -76); c.closePath(); c.fillStyle = col; c.fill();
      c.save(); c.clip(); c.strokeStyle = "#fff"; c.lineWidth = 9; for (var i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-70, -96 - i * 26); c.lineTo(90, -70 - i * 26); c.stroke(); } c.restore();
      ink(c, 5); c.beginPath(); c.moveTo(-52, -76); c.lineTo(14, -216); c.lineTo(68, -76); c.closePath(); c.stroke();
      c.fillStyle = "#ffd23f"; c.beginPath(); c.arc(14, -220, 14, 0, 7); c.fill(); c.stroke();
    }); },
    crown: function (c) { HEAD(c, function () {
      c.beginPath(); c.moveTo(-58, -74); c.lineTo(-66, -150); c.lineTo(-32, -112); c.lineTo(6, -166); c.lineTo(44, -112); c.lineTo(78, -150); c.lineTo(70, -74); c.closePath();
      c.fillStyle = "#f6c531"; c.fill(); ink(c, 5); c.stroke();
      [["#e8486a", -30], ["#7bafd4", 6], ["#4caf6a", 42]].forEach(function (j) { c.fillStyle = j[0]; c.beginPath(); c.arc(j[1], -92, 8, 0, 7); c.fill(); ink(c, 3); c.stroke(); });
    }); },
    cap: function (c) { HEAD(c, function () {
      c.fillStyle = "#6b6f7a"; c.beginPath(); c.moveTo(-74, -72); c.bezierCurveTo(-70, -140, 78, -150, 86, -76); c.closePath(); c.fill(); ink(c, 5); c.stroke();
      c.fillStyle = "#4b4f59"; c.beginPath(); c.moveTo(-96, -62); c.bezierCurveTo(-60, -86, 30, -84, 60, -70); c.bezierCurveTo(20, -58, -50, -50, -96, -62); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#4b4f59"; c.beginPath(); c.arc(8, -128, 7, 0, 7); c.fill(); ink(c, 3); c.stroke();
    }); },
    wizard: function (c) { HEAD(c, function () {
      c.fillStyle = "#4b3aa8"; c.beginPath(); c.moveTo(-66, -76); c.quadraticCurveTo(-10, -150, 40, -250); c.quadraticCurveTo(46, -150, 82, -76); c.closePath(); c.fill(); ink(c, 5); c.stroke();
      c.fillStyle = "#3a2c86"; c.beginPath(); c.ellipse(8, -76, 104, 18, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = "#ffd23f"; star(c, 10, -130, 15, 6, 5); c.fill(); star(c, 30, -190, 9, 4, 5); c.fill(); star(c, -24, -100, 7, 3, 5); c.fill();
    }); },
    halo: function (c) { HEAD(c, function () {
      c.strokeStyle = INK; c.lineWidth = 17; c.beginPath(); c.ellipse(8, -150, 62, 17, 0, 0, 7); c.stroke();
      c.strokeStyle = "#ffe066"; c.lineWidth = 9; c.beginPath(); c.ellipse(8, -150, 62, 17, 0, 0, 7); c.stroke();
    }); },
    chef: function (c) { HEAD(c, function () {
      c.fillStyle = "#fff"; ink(c, 5);
      c.beginPath(); c.arc(-40, -150, 36, 0, 7); c.arc(10, -170, 42, 0, 7); c.arc(58, -150, 36, 0, 7); c.fill();
      [[-40, -150, 36], [10, -170, 42], [58, -150, 36]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], b[2], Math.PI * .95, Math.PI * 2.05); c.stroke(); });
      c.beginPath(); c.rect(-50, -132, 118, 56); c.fill(); c.stroke();
      c.strokeStyle = "rgba(42,26,15,.25)"; c.lineWidth = 3; for (var x = -26; x < 60; x += 24) { c.beginPath(); c.moveTo(x, -124); c.lineTo(x, -84); c.stroke(); }
    }); },
    headband: function (c) { HEAD(c, function () {
      c.strokeStyle = INK; c.lineWidth = 27; c.lineCap = "butt"; c.beginPath(); c.moveTo(-86, -52); c.quadraticCurveTo(6, -82, 96, -52); c.stroke();
      c.strokeStyle = "#7bafd4"; c.lineWidth = 19; c.beginPath(); c.moveTo(-84, -52.5); c.quadraticCurveTo(6, -82, 94, -52.5); c.stroke();
      c.strokeStyle = "#fff"; c.lineWidth = 4; c.beginPath(); c.moveTo(-84, -52.5); c.quadraticCurveTo(6, -82, 94, -52.5); c.stroke();
    }); }
  };

  var EYES = {
    shades: function (c) { HEAD(c, function () {
      ink(c, 6); c.beginPath(); c.moveTo(-EYE_DX + 30, -6); c.lineTo(EYE_DX - 30, -6); c.stroke();
      c.beginPath(); c.moveTo(-EYE_DX - 36, -8); c.lineTo(-EYE_DX - 70, -22); c.moveTo(EYE_DX + 36, -8); c.lineTo(EYE_DX + 74, -18); c.stroke();
      [-EYE_DX, EYE_DX].forEach(function (x) {
        c.fillStyle = "#16161c"; c.beginPath(); c.roundRect(x - 37, -26, 74, 52, [10, 10, 26, 26]); c.fill(); c.stroke();
        c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 5; c.beginPath(); c.moveTo(x - 22, -12); c.lineTo(x - 6, -12); c.stroke(); ink(c, 6);
      });
    }); },
    monocle: function (c) { HEAD(c, function () {
      c.fillStyle = "rgba(190,230,255,.28)"; c.beginPath(); c.arc(EYE_DX, 2, 36, 0, 7); c.fill();
      c.strokeStyle = INK; c.lineWidth = 11; c.stroke(); c.strokeStyle = "#f6c531"; c.lineWidth = 5; c.stroke();
      c.strokeStyle = "#f6c531"; c.lineWidth = 3; c.beginPath(); c.moveTo(EYE_DX + 26, 26); c.quadraticCurveTo(EYE_DX + 60, 90, EYE_DX + 20, 150); c.stroke();
    }); },
    specs: function (c) { HEAD(c, function () {
      ink(c, 6); c.beginPath(); c.moveTo(-EYE_DX + 34, 0); c.quadraticCurveTo(0, -12, EYE_DX - 34, 0); c.stroke();
      [-EYE_DX, EYE_DX].forEach(function (x) { c.fillStyle = "rgba(190,230,255,.22)"; c.beginPath(); c.arc(x, 2, 35, 0, 7); c.fill(); c.stroke(); });
    }); },
    visor: function (c) { HEAD(c, function () {
      var gr = c.createLinearGradient(-90, 0, 90, 0); gr.addColorStop(0, "#ff2d55"); gr.addColorStop(.5, "#ffd23f"); gr.addColorStop(1, "#ff2d55");
      c.fillStyle = gr; c.beginPath(); c.roundRect(-92, -20, 186, 40, 18); c.fill(); ink(c, 6); c.stroke();
      c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 4; c.beginPath(); c.moveTo(-72, -6); c.lineTo(40, -6); c.stroke();
    }); },
    hearts: function (c) { HEAD(c, function () {
      [-EYE_DX, EYE_DX].forEach(function (x) { c.fillStyle = "#ff3b6b"; heart(c, x, 0, 26); c.fill(); ink(c, 5); c.stroke(); c.fillStyle = "rgba(255,255,255,.8)"; c.beginPath(); c.arc(x - 10, -8, 5, 0, 7); c.fill(); });
    }); }
  };

  var NECK = {
    bowtie: function (c, r) { HEAD(c, function () {
      var col = pick(r, ["#c0283a", "#1f4e8c", "#2a1a0f", "#4caf6a"]); c.fillStyle = col; ink(c, 5);
      c.beginPath(); c.moveTo(0, 138); c.lineTo(-50, 110); c.lineTo(-50, 166); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0, 138); c.lineTo(50, 110); c.lineTo(50, 166); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.arc(0, 138, 12, 0, 7); c.fill(); c.stroke();
    }); },
    bell: function (c) { HEAD(c, function () {
      c.strokeStyle = INK; c.lineWidth = 24; c.lineCap = "butt"; c.beginPath(); c.moveTo(-84, 112); c.quadraticCurveTo(0, 150, 84, 112); c.stroke();
      c.strokeStyle = "#c0283a"; c.lineWidth = 16; c.beginPath(); c.moveTo(-82, 113); c.quadraticCurveTo(0, 150, 82, 113); c.stroke();
      c.fillStyle = "#f6c531"; c.beginPath(); c.arc(0, 150, 17, 0, 7); c.fill(); ink(c, 4); c.stroke(); c.beginPath(); c.moveTo(-17, 150); c.lineTo(17, 150); c.moveTo(0, 150); c.lineTo(0, 166); c.stroke();
    }); },
    scarf: function (c, r) { HEAD(c, function () {
      var cols = pick(r, [["#7bafd4", "#fff"], ["#c0283a", "#f6c531"], ["#4caf6a", "#fff"]]);
      c.save(); c.beginPath(); c.moveTo(-100, 100); c.quadraticCurveTo(0, 138, 100, 100); c.lineTo(100, 142); c.quadraticCurveTo(0, 182, -100, 142); c.closePath();
      c.fillStyle = cols[0]; c.fill(); c.clip(); c.fillStyle = cols[1]; for (var x = -100; x < 100; x += 36) c.fillRect(x, 90, 16, 100); c.restore();
      ink(c, 5); c.beginPath(); c.moveTo(-100, 100); c.quadraticCurveTo(0, 138, 100, 100); c.lineTo(100, 142); c.quadraticCurveTo(0, 182, -100, 142); c.closePath(); c.stroke();
      c.fillStyle = cols[0]; c.beginPath(); c.rect(34, 150, 34, 60); c.fill(); c.stroke();
    }); },
    medal: function (c) { HEAD(c, function () {
      c.strokeStyle = INK; c.lineWidth = 15; c.beginPath(); c.moveTo(-60, 100); c.lineTo(0, 150); c.lineTo(60, 100); c.stroke();
      c.strokeStyle = "#7bafd4"; c.lineWidth = 9; c.beginPath(); c.moveTo(-60, 100); c.lineTo(0, 150); c.lineTo(60, 100); c.stroke();
      c.fillStyle = "#f6c531"; c.beginPath(); c.arc(0, 160, 22, 0, 7); c.fill(); ink(c, 4); c.stroke();
      c.fillStyle = INK; c.font = "bold 22px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("1", 0, 161);
    }); }
  };

  // ---------- props, in sticker coordinates ----------
  var PROP = {
    laptop: function (c) {
      c.save(); c.translate(150, 520); c.rotate(-.06);
      c.fillStyle = "#8d949e"; ink(c, 6); c.beginPath(); c.roundRect(-130, -90, 250, 170, 14); c.fill(); c.stroke();
      c.fillStyle = "#6c737d"; c.beginPath(); c.roundRect(-150, 80, 300, 34, 8); c.fill(); c.stroke();
      c.fillStyle = "#f39a1e"; c.beginPath(); c.arc(-5, -6, 18, 0, 7); c.fill(); ink(c, 4); c.stroke();
      c.restore();
    },
    plane: function (c) {
      c.save(); c.translate(468, 170); c.rotate(-.25);
      ink(c, 5); c.fillStyle = "#fff"; c.beginPath(); c.moveTo(-62, -4); c.lineTo(62, -40); c.lineTo(8, 44); c.lineTo(-8, 10); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(62, -40); c.lineTo(-8, 10); c.stroke();
      c.setLineDash([9, 9]); c.strokeStyle = "#fff"; c.lineWidth = 4; c.beginPath(); c.moveTo(-70, 20); c.quadraticCurveTo(-120, 70, -60, 110); c.stroke(); c.setLineDash([]);
      c.restore();
    },
    mug: function (c) {
      c.save(); c.translate(462, 508);
      ink(c, 6); c.strokeStyle = INK; c.lineWidth = 16; c.beginPath(); c.arc(48, 6, 26, -1.2, 1.2); c.stroke(); c.strokeStyle = "#fff"; c.lineWidth = 6; c.beginPath(); c.arc(48, 6, 26, -1.2, 1.2); c.stroke();
      c.fillStyle = "#fff"; ink(c, 6); c.beginPath(); c.roundRect(-50, -46, 100, 104, [6, 6, 22, 22]); c.fill(); c.stroke();
      c.fillStyle = "#5a3418"; c.beginPath(); c.ellipse(0, -44, 46, 11, 0, 0, 7); c.fill(); ink(c, 5); c.stroke();
      c.fillStyle = "#f39a1e"; heart(c, 0, 8, 15); c.fill();
      c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 6; [-18, 6, 28].forEach(function (x, i) { c.beginPath(); c.moveTo(x, -66); c.bezierCurveTo(x - 14, -84, x + 14, -98, x, -118 - i * 6); c.stroke(); });
      c.restore();
    },
    fish: function (c) {
      c.save(); c.translate(462, 180); c.rotate(.25);
      ink(c, 5); c.fillStyle = "#7bafd4"; c.beginPath(); c.moveTo(52, 0); c.lineTo(88, -30); c.lineTo(88, 30); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(0, 0, 60, 34, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(-30, -8, 10, 0, 7); c.fill(); ink(c, 3); c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(-32, -8, 4, 0, 7); c.fill();
      ink(c, 3); c.beginPath(); c.arc(8, 0, 18, -1, 1); c.stroke(); c.beginPath(); c.arc(26, 0, 14, -1, 1); c.stroke();
      c.restore();
    },
    glass: function (c) {
      c.save(); c.translate(468, 470); c.rotate(.5);
      c.strokeStyle = INK; c.lineWidth = 26; c.lineCap = "round"; c.beginPath(); c.moveTo(0, 56); c.lineTo(0, 150); c.stroke();
      c.strokeStyle = "#8a5a2b"; c.lineWidth = 16; c.beginPath(); c.moveTo(0, 60); c.lineTo(0, 148); c.stroke();
      c.fillStyle = "rgba(200,235,255,.45)"; c.beginPath(); c.arc(0, 0, 56, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 18; c.stroke(); c.strokeStyle = "#c9ced6"; c.lineWidth = 9; c.stroke();
      c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 38, 3.5, 4.5); c.stroke();
      c.restore();
    },
    bolt: function (c) {
      [[110, 150, 1, -.2], [486, 190, .8, .25]].forEach(function (b) {
        c.save(); c.translate(b[0], b[1]); c.rotate(b[3]); c.scale(b[2], b[2]);
        c.beginPath(); c.moveTo(14, -76); c.lineTo(-34, 10); c.lineTo(-2, 10); c.lineTo(-18, 76); c.lineTo(36, -16); c.lineTo(4, -16); c.closePath();
        c.fillStyle = "#ffd23f"; c.fill(); ink(c, 6); c.stroke(); c.restore();
      });
    },
    ball: function (c) {
      c.save(); c.translate(468, 500); c.rotate(-.3);
      c.fillStyle = "#e8762a"; c.beginPath(); c.arc(0, 0, 66, 0, 7); c.fill(); ink(c, 6); c.stroke(); c.save(); c.clip();
      ink(c, 4); c.beginPath(); c.moveTo(-70, 0); c.lineTo(70, 0); c.moveTo(0, -70); c.lineTo(0, 70); c.stroke();
      c.beginPath(); c.arc(-74, 0, 52, -1.2, 1.2); c.stroke(); c.beginPath(); c.arc(74, 0, 52, Math.PI - 1.2, Math.PI + 1.2); c.stroke(); c.restore();
      c.restore();
    },
    disc: function (c) {
      c.save(); c.translate(462, 176); c.rotate(-.3);
      c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 5; c.lineCap = "round"; [[-112, 6, -82, 2], [-120, 26, -90, 20], [-104, -14, -80, -14]].forEach(function (l) { c.beginPath(); c.moveTo(l[0], l[1]); c.lineTo(l[2], l[3]); c.stroke(); });
      c.fillStyle = "#e8486a"; c.beginPath(); c.ellipse(0, 0, 70, 24, 0, 0, 7); c.fill(); ink(c, 5); c.stroke();
      c.fillStyle = "#ff8fa3"; c.beginPath(); c.ellipse(0, -6, 46, 12, 0, 0, 7); c.fill(); ink(c, 3); c.stroke();
      c.restore();
    },
    stars: function (c, r) {
      for (var i = 0; i < 7; i++) {
        var left = i % 2, x = left ? 70 + r() * 90 : 440 + r() * 90, y = 130 + r() * 380, s = 12 + r() * 20;
        c.fillStyle = pick(r, ["#fff", "#ffd23f", "#ffe9a8"]); star(c, x, y, s, s * .32, 4); c.fill(); ink(c, 3.5); c.stroke();
      }
    }
  };


  // ---------- the old grid-drawn pixel Orange (24 Nov 2026) ----------
  // No longer shown: the "Pixel Orange" style draws the model-made figures (drawFig, below) instead.
  // Kept so the old look can be brought back by pointing draw() at drawPixel again.
  // Drawn here from scratch on a 20-pixel-wide grid; one art pixel is 16 sticker pixels.
  // K outline, O ginger, D stripe, L cream, P pink, G iris, E pupil, W white.
  var PPAL = { K: "#4a2410", O: "#ee8d2f", D: "#c4641a", L: "#fbe3bd", P: "#f4a0a8", G: "#b6c94a", E: "#1c110b", W: "#ffffff",
               Y: "#f6c531", R: "#e8486a", B: "#7bafd4", S: "#16161c", A: "#f39a1e", H: "#8a63d2", C: "#6b6f7a", X: "#4b4f59",
               V: "#4b3aa8", U: "#3a2c86", T: "#d9d9de" };
  var P_HEAD = [
    "..KK............KK..",
    ".KOOK..........KOOK.",
    ".KOPOK........KOPOK.",
    ".KOPOOKKKKKKKKOOPOK.",
    "KOOOOODOODDOODOOOOOK",
    "KOOOOOODOOOODOOOOOOK",
    "KDOOGGGOOOOOOGGGOODK",
    "KOOOGEWOOOOOOGEWOOOK",
    "KDOOGEEOOLLOOGEEOODK",
    "KOOOOOOLLPPLLOOOOOOK",
    ".KOOOOLLLKKLLLOOOOK.",
    "..KKOOOLLLLLLOOOKK.."];
  var P_BODY = [
    "....KODOLLLLODOK....",
    "...KOOOLLLLLLOOOK...",
    "...KDOOLLLLLLOODK...",
    "...KOOOLLLLLLOOOK...",
    "...KDOOOLLLLOOODK...",
    "...KOOOOOOOOOOOOK...",
    "...KOOOOKKKKOOOOK...",
    "...KOOOK....KOOOK...",
    "..KLLLLK....KLLLLK..",
    "...KKKK......KKKK..."];
  var P_AIR = ["...KOOOOKKKKOOOOK...", "....KOOK....KOOK....", "....KLLK....KLLK....", ".....KK......KK....."];
  var P_LOAF = [
    ".KOODOOLLLLLLOODOOK.",
    "KOOOOOOLLLLLLOOOOOOK",
    "KDOOOOOOLLLLOOOOOODK",
    "KOOOOOOOOOOOOOOOOOOK",
    "KOLLLOOOOOOOOOOLLLOK",
    ".KKKKKKKKKKKKKKKKKK."];
  var P_ARM = ["KK...", "KLK..", "KOOK.", ".KOOK", "..KOO"];                 // left arm up; mirrored for the right
  var P_TAIL = ["..KK", ".KOK", ".KDK", "KOK.", "KDK.", "OK.."];
  var P_TAIL_OUT = ["...KK", "..KOK", "KKDK.", "OOK..", "KK..."];
  var P_HAT = {
    crown: [5, -2, ["K...KK...K", "KY.KYYK.YK", "KYKYYYYKYK", "KYYRYYBYYK", "KKKKKKKKKK"]],
    party: [6, -6, ["...YY...", "...KK...", "..KHHK..", "..KWWK..", ".KHHHHK.", ".KWWWWK.", "KHHHHHHK", "KWWWWWWK", "KKKKKKKK"]],
    antenna: [8, -5, [".KK.", "KAAK", "KAAK", ".KK.", ".KK.", ".KK.", "KCCK", "KKKK"]],
    halo: [5, -4, [".YYYYYYYY.", "Y........Y", ".YYYYYYYY."]],
    headband: [0, 4, ["KBBBBBBBBBBBBBBBBBBK"]],
    cap: [3, 0, ["...KKKKKKKK...", "..KCCCCCCCCK..", ".KCCCCCCCCCCK.", "KXXXXXXXXXXXXK", ".KKKKKKKKKKKK."]],
    wizard: [3, -8, ["......KK......", ".....KVVK.....", ".....KVVK.....", "....KVYVVK....", "....KVVVVK....", "...KVVVVYVK...", "...KVYVVVVK...", "..KVVVVVVVVK..", "..KVVVVVVVVK..", "KKKKKKKKKKKKKK", "KUUUUUUUUUUUUK", "KKKKKKKKKKKKKK"]],
    chef: [4, -5, ["..KKK..KKK..", ".KWWWKKWWWK.", "KWWWWWWWWWWK", "KWWWWWWWWWWK", ".KWWWWWWWWK.", ".KWTWWTWWTK.", ".KWWWWWWWWK.", ".KKKKKKKKKK."]]
  };
  var P_EYES = {
    shades: [[0, 6, ["..KKKKKKKKKKKKKKKK..", "...KSWSSK..KSWSSK...", "....KKKK....KKKK...."]]],
    visor: [[2, 6, ["KKKKKKKKKKKKKKKK", "KRRYYYYYYYYYYRRK", "KKKKKKKKKKKKKKKK"]]],
    hearts: [[4, 6, ["ROR", "RRR", "ORO"]], [13, 6, ["ROR", "RRR", "ORO"]]],
    specs: [[3, 5, ["KKKKK", "K...K", "K...K", "K...K", "KKKKK"]], [12, 5, ["KKKKK", "K...K", "K...K", "K...K", "KKKKK"]], [8, 7, ["KKKK"]]],
    monocle: [[12, 5, ["YYYYY", "Y...Y", "Y...Y", "Y...Y", "YYYYY"]], [17, 10, ["Y.", ".Y", ".Y"]]]
  };
  var P_NECK = {
    bowtie: [6, 11, ["KRK..KRK", "KRRKKRRK", "KRK..KRK"]],
    bell: [3, 11, ["KRRRRRRRRRRRRK", ".....KYYK.....", "......KK......"]],
    scarf: [3, 11, ["KBWBWBWBWBWBWK", "KWBWBWBWBWBWBK", "..........KBWK", "..........KWBK", "..........KKKK"]],
    medal: [6, 11, ["B......B", ".B....B.", "..BYYB..", "..KYYK..", "...KK..."]]
  };
  var sp = document.createElement("canvas"), sg = sp.getContext("2d"), SOX = 10, SOY = 12; sp.width = 40; sp.height = 40;
  var lo = document.createElement("canvas"), lg = lo.getContext("2d"); lo.width = 150; lo.height = 170;
  function paint(rows, x, y, flip) {
    for (var j = 0; j < rows.length; j++) for (var i = 0; i < rows[j].length; i++) {
      var ch = rows[j][i]; if (ch === ".") continue;
      sg.fillStyle = PPAL[ch]; sg.fillRect(SOX + (flip ? x + rows[j].length - 1 - i : x + i), SOY + y + j, 1, 1);
    }
  }
  function lowres(fn) {            // draw with the sticker's own code at a quarter size, then blow it up blocky
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, 150, 170); lg.save(); lg.scale(.25, .25); fn(lg); lg.restore();
    g.imageSmoothingEnabled = false; g.drawImage(lo, 0, 0, W, H); g.imageSmoothingEnabled = true;
  }
  // Characters: clothes painted over his body, with a hat and something to hold.
  // top / chest / legs / boots are palette letters; rows of "top" may alternate (stripes).
  PPAL.M = "#8a5a2b"; PPAL.N = "#3cdc5a"; PPAL.h = "rgba(200,235,255,.38)"; PPAL.I = "#2f7d4f"; PPAL.J = "#c0283a";
  var OUTFIT = {
    astronaut: { top: "W", chest: "T", legs: "W", boots: "T", helmet: 1, extra: [[8, 13, ["RB", "..", "YY"]]] },
    chef: { top: "W", chest: "W", legs: "C", hat: "chef", extra: [[9, 13, ["K", ".", "K"]], [3, 11, ["KJJJJJJJJJJJJK"]]], held: [17, 12, ["TT.", "TT.", ".K.", ".K.", ".K."]] },
    hooper: { top: "B", chest: "W", legs: "B", shorts: 1, hat: "headband", held: [16, 15, [".KKK.", "KAKAK", "KKKKK", "KAKAK", ".KKK."]] },
    wizard: { top: "V", chest: "V", legs: "V", robe: 1, hat: "wizard", extra: [[9, 13, ["YY", "YY"]]], held: [-3, 5, [".Y.", "YYY", ".Y.", ".M.", ".M.", ".M.", ".M.", ".M.", ".M.", ".M.", ".M.", ".M.", ".M.", ".M.", ".M.", ".M.", ".M."]] },
    hacker: { top: "S", chest: "S", legs: "X", extra: [[8, 13, ["N.N.", ".N.N"]], [2, 3, ["KSSSSSSSSSSSSSSK"]], [1, 4, ["KS", "KS", "KS", "KS", "KS", "KS"]], [17, 4, ["SK", "SK", "SK", "SK", "SK", "SK"]]], held: [4, 16, ["KKKKKKKKKKKK", "KCCCCCCCCCCK", "KCCCCAACCCCK", "KCCCCCCCCCCK", "KKKKKKKKKKKK"]] },
    pirate: { top: "J", stripe: "W", chest: "", legs: "X", extra: [[3, 5, ["KKKKKKKKKKKKKK"]], [3, 6, ["SSSS", "SSSS", "SSSS"]]], hatGrid: [2, -3, ["......KKKK......", "....KKSSSSKK....", "..KKSSSWWSSSKK..", "KKSSSSSWWSSSSSKK", "KKKKKKKKKKKKKKKK"]], held: [17, 9, ["..T", "..T", ".T.", ".T.", "T..", "YYY", ".M."]] },
    detective: { top: "M", chest: "L", legs: "X", extra: [[9, 12, ["JJ", "JJ", "JJ", ".J"]]], hatGrid: [2, -1, ["....KKKKKKKK....", "...KMMMMMMMMK...", "...KXXXXXXXXK...", "KKKKMMMMMMMMKKKK", "KMMMMMMMMMMMMMMK", ".KKKKKKKKKKKKKK."]], held: [16, 12, [".KKK.", "KhhhK", "KhhhK", ".KKK.", "..K..", "..M..", "..M.."]] },
    hero: { top: "J", chest: "Y", legs: "B", boots: "J", cape: 1, extra: [[2, 6, ["KSSSSSSSSSSSSSSK"]], [2, 7, ["SS", "SS"]], [7, 7, ["SSSSSS"]], [16, 7, ["SS", "SS"]], [7, 8, ["SS"]], [11, 8, ["SS"]]] },
    doc: { top: "W", chest: "B", legs: "B", extra: [[6, 12, ["K......K", "K......K", ".K....K.", "..KKKK..", "...YY..."]]], hatGrid: [7, 1, ["KKKKKK", "KWJJWK", "KKKKKK"]] },
    king: { top: "H", chest: "H", legs: "H", robe: 1, hat: "crown", extra: [[4, 12, ["WKWWKWWKWWKW"]], [3, 20, ["KWWKWWKWWKWWKK"]]], held: [-2, 8, [".YY.", "YJJY", ".YY.", ".YY.", ".YY.", ".YY.", ".YY.", ".YY."]] },
    golfer: { top: "I", chest: "W", legs: "X", shorts: 1, hatGrid: [3, 1, ["...KKKKKKKK...", "..KIIIIIIIIK..", "KKKIIIIIIIIKKK", "KKKKKKKKKKKKKK"]], held: [15, 15, [".KKKKKK.", "KJJRRJJK", ".KKKKKK."]] }
  };
  function clothe(rows, o, air) {       // rows: the bare body (or the legs in the air); returns it dressed
    return rows.map(function (row, j) {
      var y = air ? j + 6 : j, out = "";
      for (var x = 0; x < row.length; x++) {
        var ch = row[x], c = ch;
        if (ch !== "." && ch !== "K") {
          var torso = y <= 5, foot = ch === "L" && y >= 8;
          if (torso) c = (o.chest && x >= 8 && x <= 11 && y >= 1 && y <= 4) ? o.chest : (o.stripe && y % 2 ? o.stripe : o.top);
          else if (foot) c = o.boots || ch;
          else if (o.shorts && y > 6) c = ch;
          else c = o.legs || ch;
        }
        out += c;
      }
      return out;
    });
  }
  var FACE = {       // each: what to paint over one eye (3 x 3 at the eye), and anything for the mouth
    happy: { eye: [".K.", "K.K", "..."] }, sleepy: { eye: ["...", "KKK", "GEE"], keep: 1 }, wow: { eye: ["WWW", "WEW", "WWW"], mouth: [[9, 10, ["EE", "EE"]]] },
    grumpy: { eye: ["KKK", "GEW", "GEE"], keep: 1 }, tongue: { mouth: [[9, 11, ["PP", "PP"]]] }, wink: { eye: ["...", "KKK", "..."], one: 1 }
  };
  function drawPixel(st, r, anim, bare) {
    var a = anim || {}, pose = anim ? "stand" : (st.ppose || "stand");
    var lying = pose === "loaf" || pose === "sleep", hop = a.hop || 0;
    var armL = a.armL || pose === "cheer", armR = a.armR || pose === "cheer" || pose === "wave";
    var happy = a.happy || pose === "cheer", shut = pose === "sleep";
    var behind = { plane: 1, fish: 1, bolt: 1, stars: 1, disc: 1 };
    var fit = OUTFIT[st.outfit], face = FACE[st.face];
    lowres(function (c) { if (!bare) (BG[st.bg] || BG.kraft)(c, r); if (behind[st.prop]) PROP[st.prop](c, rng(st.seed + 7)); });
    // the cat, on its own little canvas
    sg.clearRect(0, 0, 40, 40);
    if (!lying) {
      paint(hop > 0 ? P_TAIL_OUT : P_TAIL, 16, hop > 0 ? 14 : 12);
      if (fit && fit.cape) paint(["..JJJJJJJJJJJJJJ..", ".JJJJJJJJJJJJJJJJ.", ".JJJJJJJJJJJJJJJJ.", "JJJJJJJJJJJJJJJJJJ", "JJJJJJJJJJJJJJJJJJ", "JJJJJJJJJJJJJJJJJJ", "KJJJJJJJJJJJJJJJJK", ".KKJJJKKKKKKJJJKK."], 1, 12);
      var arm = fit ? P_ARM.map(function (row) { return row.replace(/O/g, fit.top); }) : P_ARM;
      if (armL) paint(arm, -2, 9); if (armR) paint(arm, 17, 9, true);
      paint(fit ? clothe(P_BODY, fit) : P_BODY, 0, 12);
      if (hop > 0) { sg.clearRect(SOX, SOY + 18, 20, 4); paint(fit ? clothe(P_AIR, fit, true) : P_AIR, 0, 18); }
      if (fit && fit.robe && hop <= 0) paint(["KKKKKKKK"], 6, 18), paint(["...." + fit.top + fit.top + fit.top + fit.top], 4, 18), paint([fit.top + fit.top + fit.top + fit.top + fit.top + fit.top + fit.top + fit.top + fit.top + fit.top + fit.top + fit.top], 4, 19);
    } else { paint(P_TAIL, 17, 11); paint(P_LOAF, 0, 12); }
    paint(P_HEAD, 0, 0);
    if (shut || happy) {
      [4, 13].forEach(function (x) { paint(["OOO", "OOO", "OOO"], x, 6); paint(shut ? ["...", "KKK", "..."] : [".K.", "K.K", "..."], x, 6); });
    } else if (face) {
      if (face.eye) (face.one ? [13] : [4, 13]).forEach(function (x) { if (!face.keep) paint(["OOO", "OOO", "OOO"], x, 6); else paint(["OOO"], x, 6); paint(face.eye, x, 6); });
      (face.mouth || []).forEach(function (m) { paint(m[2], m[0], m[1]); });
    }
    if (fit && !lying) (fit.extra || []).forEach(function (e) { if (e[1] >= 11) paint(e[2], e[0], e[1]); });
    if (fit) (fit.extra || []).forEach(function (e) { if (e[1] < 11) paint(e[2], e[0], e[1]); });
    if (P_NECK[st.neck]) paint(P_NECK[st.neck][2], P_NECK[st.neck][0], P_NECK[st.neck][1]);
    if (P_EYES[st.eyes] && !(shut && st.eyes === "hearts")) P_EYES[st.eyes].forEach(function (p) { paint(p[2], p[0], p[1]); });
    var hat = st.hat !== "none" ? P_HAT[st.hat] : fit && (fit.hatGrid || P_HAT[fit.hat]);
    if (hat) paint(hat[2], hat[0], hat[1]);
    if (fit && fit.helmet) { for (var hy = -4; hy <= 12; hy++) for (var hx = -2; hx <= 21; hx++) { var ex = hx === -2 || hx === 21, ey = hy === -4 || hy === 12; if (ex && ey) continue; sg.fillStyle = PPAL[ex || ey ? "W" : "h"]; sg.fillRect(SOX + hx, SOY + hy, 1, 1); } paint(["TTTTTTTTTTTTTTTTTTTTTT"], -1, 12); }
    if (fit && fit.held && !lying && !(armR && fit.held[0] > 10) && !(armL && fit.held[0] < 4)) paint(fit.held[2], fit.held[0], fit.held[1]);
    var U = 16, feet = pose === "peek" ? 726 : 548, rowsTall = lying ? 18 : 22;
    var dx = CX - (SOX + 10) * U + (a.sway || 0) * U, dy = feet - (SOY + rowsTall) * U - hop * U;
    g.save(); g.fillStyle = bare ? "rgba(0,0,0,0)" : "rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(CX + (a.sway || 0) * U, feet + 2, 150 - hop * 14, 20 - hop * 3, 0, 0, 7); g.fill(); g.restore();
    g.imageSmoothingEnabled = false; g.drawImage(sp, dx, dy, 40 * U, 40 * U); g.imageSmoothingEnabled = true;
    if (shut) { g.fillStyle = "#fff"; g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = "round"; [[430, 250, 30], [468, 206, 40], [514, 150, 52]].forEach(function (z) { g.font = "900 " + z[2] + "px Menlo,monospace"; g.strokeText("z", z[0], z[1]); g.fillText("z", z[0], z[1]); }); }
    if (PROP[st.prop] && !behind[st.prop]) lowres(function (c) { PROP[st.prop](c, rng(st.seed + 7)); });
  }

  // ---------- Pixel Orange: model-made figures (sprites/, 300 x 330 each, the cat at the same size and place) ----------
  // One whole picture per figure. Which one shows: a character if one is chosen, else a face other
  // than normal (both sitting), else the pose. figParts() applies that rule; the controls follow it too.
  var SPRITE_DIR = "sprites/", FIG_K = 2;                       // drawn at exactly twice size, unsmoothed, so it stays crisp
  var FIG_DY = { hex: -22, circle: -14, square: -18, none: -4 };  // feet land at about y 552 / 560 / 556 / 570
  // Head anchors measured on the pictures (figure pixels): eye midpoint x, eye line y, eye spacing, head tilt (radians),
  // and (optional) how far to move neck things down, in head units, when his mouth is wide open.
  // Hats, eye wear and neck things are drawn in "head units" (eyes 50 either side of the origin), as on the cartoon.
  var FA = { sit: [174, 122.2, 33.2, 0], stand: [162.4, 92.1, 31.9, 0], wave: [179, 123.6, 30.7, .11], cheer: [157.5, 121, 32, 0, 22], loaf: [199.3, 197.9, 31.2, 0] };
  var NECK_DY = -16;                                             // his chin sits a little higher than the cartoon's
  var SHADOW = { sit: 128, stand: 104, wave: 128, cheer: 128, loaf: 172, sleep: 176, run: 96 };
  var OLD_CHAR = { hooper: "pointguard", doc: "doctor", golfer: "discgolfer" }, OLD_FACE = { wow: "surprised" };
  var MASKED = { astronaut: "His helmet is in the way.", pirate: "He already wears an eye patch.", hero: "He already wears a mask." };
  var CHAR_NAME = { astronaut: "Astronaut", chef: "Chef", pointguard: "Point Guard", wizard: "Wizard", hacker: "Hacker", pirate: "Pirate", detective: "Detective",
                    hero: "Hero", doctor: "Doctor", king: "King", discgolfer: "Disc Golfer", santa: "Santa", birthday: "Birthday Cat",
                    elf: "Elf", reindeer: "Reindeer", winter: "Winter Cat", newyear: "New Year Cat" };
  function has(list, v) { return list.some(function (o) { return o[0] === v; }); }
  // Fill in pchar / pface for recipes saved before they existed (from the old outfit / face), then apply the rule.
  function fixFig(s) {
    if (s.pchar === undefined) s.pchar = OLD_CHAR[s.outfit] || s.outfit || "none";
    if (s.pface === undefined) s.pface = OLD_FACE[s.face] || s.face || "normal";
    if (!has(OPTS.pchar, s.pchar)) s.pchar = "none";
    if (!has(OPTS.pface, s.pface)) s.pface = "normal";
    if (!has(OPTS.ppose, s.ppose)) s.ppose = "sit";
    if (s.pchar !== "none") { s.ppose = "sit"; s.pface = "normal"; } else if (s.pface !== "normal") s.ppose = "sit";
    return s;
  }
  // What to draw for a recipe: the picture, where his head is, and which worn things fit (with a note when not).
  function figParts(s) {
    var o = fixFig({ pchar: s.pchar, pface: s.pface, ppose: s.ppose, outfit: s.outfit, face: s.face });
    if (o.pchar !== "none") return { file: "char-" + o.pchar, at: "sit", ch: o.pchar, plain: false, hat: 0, eyes: !MASKED[o.pchar], neck: 0,
      why: { hat: "Characters bring their own hat.", eyes: MASKED[o.pchar] || "", neck: "Characters come dressed." } };
    if (o.pface !== "normal") return { file: "face-" + o.pface, at: "sit", ch: "none", plain: false, hat: 1, eyes: 1, neck: 1, why: {} };
    var ok = !!FA[o.ppose], n = "Fits the sitting, standing, waving, cheering and loaf poses.";
    return { file: "pose-" + o.ppose, at: ok ? o.ppose : null, pose: o.ppose, ch: "none", plain: true, hat: ok, eyes: ok, neck: ok, why: ok ? {} : { hat: n, eyes: n, neck: n } };
  }
  // Preload. Pictures come from sprites/*.png; if the canvas cannot read them back (a sandboxed frame,
  // or the page opened as a file), the same pictures come from sprites/sprites.js as data addresses instead.
  var SPR = {}, SPRNAMES = [], sprDone = null, sprSoon = 0;
  ["ppose", "pchar", "pface"].forEach(function (k) { var pre = { ppose: "pose-", pchar: "char-", pface: "face-" }[k]; OPTS[k].forEach(function (o) { if (o[0] !== "none") SPRNAMES.push(pre + o[0]); }); });
  function loadSprites(done) {
    var finished = false; function fin() { if (!finished) { finished = true; done(); } }
    function all(src) {
      var left = SPRNAMES.length;
      function arrived() {              // after the page has started (the wait ran out), redraw as late pictures come in
        if (finished && !sprSoon) sprSoon = requestAnimationFrame(function () { sprSoon = 0; if (!raf) render(); });
        if (--left <= 0) fin();
      }
      SPRNAMES.forEach(function (n) { var im = new Image(), u = src(n); im.onload = function () { SPR[n] = im; arrived(); }; im.onerror = arrived; if (u) im.src = u; else arrived(); });
    }
    function data(n) { return (window.ORANGE_SPRITES || {})[n + ".png"] || ""; }
    function viaScript() {
      if (window.ORANGE_SPRITES) return all(data);
      var sc = document.createElement("script"); sc.src = SPRITE_DIR + "sprites.js"; sc.onload = function () { all(data); }; sc.onerror = fin; document.head.appendChild(sc);
    }
    var probe = new Image();
    probe.onload = function () {
      var ok = true; try { var t = document.createElement("canvas"); t.width = t.height = 1; var x = t.getContext("2d"); x.drawImage(probe, 0, 0); x.getImageData(0, 0, 1, 1); t.toDataURL(); } catch (e) { ok = false; }
      if (ok) all(function (n) { return SPRITE_DIR + n + ".png"; }); else viaScript();
    };
    probe.onerror = viaScript;
    probe.src = SPRITE_DIR + "pose-sit.png";
    setTimeout(fin, 6000);           // never hold the page up for long; late pictures redraw when they come
  }
  function drawFig(st, r, anim, bare) {
    var a = anim || {}, f = figParts(st), frame = st.frame || "hex";
    // The dance: plain Orange steps through standing, waving and cheering; a character or a face just bobs.
    if (anim && f.plain) f = figParts({ ppose: a.armL && a.armR ? "cheer" : a.armR ? "wave" : "stand", pchar: "none", pface: "normal" });
    var behind = { plane: 1, fish: 1, bolt: 1, stars: 1, disc: 1 };
    if (!bare) (BG[st.bg] || BG.kraft)(g, r);
    if (behind[st.prop]) { g.save(); PROP[st.prop](g, rng(st.seed + 7)); g.restore(); }
    var hop = (a.hop || 0) * 9, sway = (a.sway || 0) * 10;
    var ox = CX - 150 * FIG_K + sway, floor = (FIG_DY[frame] === undefined ? -22 : FIG_DY[frame]), oy = floor - hop;
    var pose = f.pose || "sit", sw = SHADOW[pose];
    if (!bare && sw && !st.nofig) { g.save(); g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.ellipse(CX + sway, floor + 287 * FIG_K - 4, sw - hop * .6, 16 - hop * .1, 0, 0, 7); g.fill(); g.restore(); }
    var im = st.nofig ? null : SPR[f.file];    // nofig: a recipe key with no builder row, for pictures without the cat
    if (im) { g.save(); g.imageSmoothingEnabled = false; g.drawImage(im, ox, oy, 300 * FIG_K, 330 * FIG_K); g.restore(); }
    var A = im && f.at && FA[f.at];
    if (A) {
      var u = FIG_K * A[2] / 100;
      g.save(); g.translate(ox + A[0] * FIG_K, oy + A[1] * FIG_K); g.rotate(A[3]); g.scale(u, u);
      var wear = function (dy) { g.save(); g.translate(0, dy); g.rotate(-TILT); g.translate(-EYE[0], -EYE[1]); };
      if (f.neck && NECK[st.neck]) { wear(NECK_DY + (A[4] || 0)); NECK[st.neck](g, rng(st.seed + 3)); g.restore(); }
      if (f.eyes && EYES[st.eyes]) { wear(0); EYES[st.eyes](g, rng(st.seed + 4)); g.restore(); }
      if (f.hat && HAT[st.hat]) { wear(0); HAT[st.hat](g, rng(st.seed + 5)); g.restore(); }
      g.restore();
    }
    if (pose === "sleep" && !anim) { g.save(); g.fillStyle = "#fff"; g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = "round"; [[206, 300, 30], [244, 256, 40], [292, 200, 52]].forEach(function (z) { g.font = "900 " + z[2] + "px 'Avenir Next',Arial,sans-serif"; g.strokeText("z", z[0], z[1]); g.fillText("z", z[0], z[1]); }); g.restore(); }
    if (PROP[st.prop] && !behind[st.prop]) { g.save(); PROP[st.prop](g, rng(st.seed + 7)); g.restore(); }
  }

  // ---------- cartoon Orange: a whole figure drawn from shapes ----------
  // Drawn in "head units": the origin is midway between his eyes, the eyes are 50 either side,
  // so the sticker's hats, glasses and neck things fit him without change.
  var FUR = "#f0902f", STRIPE = "#c9661b", CREAM = "#fde6c2", PINK = "#f4a0a8";
  var TOON_FIT = {
    astronaut: { top: "#ffffff", legs: "#ffffff", paws: "#d9d9de", helmet: 1, badge: "#7bafd4" },
    chef: { top: "#ffffff", legs: "#6b6f7a", hat: "chef", badge: null, kerchief: "#c0283a" },
    hooper: { top: "#7bafd4", legs: null, shorts: "#7bafd4", hat: "headband", badge: "#ffffff" },
    wizard: { top: "#4b3aa8", legs: "#4b3aa8", hat: "wizard", badge: "#f6c531", robe: 1 },
    hacker: { top: "#16161c", legs: "#4b4f59", hood: "#16161c", badge: "#3cdc5a" },
    pirate: { top: "#c0283a", stripes: "#ffffff", legs: "#4b4f59", bandana: "#c0283a", patch: 1 },
    detective: { top: "#8a5a2b", legs: "#4b4f59", hat: "cap", tie: "#c0283a" },
    hero: { top: "#c0283a", legs: "#7bafd4", cape: "#c0283a", mask: 1, badge: "#f6c531" },
    doc: { top: "#ffffff", legs: "#7bafd4", badge: "#7bafd4", scope: 1 },
    king: { top: "#8a63d2", legs: "#8a63d2", cape: "#8a63d2", hat: "crown", robe: 1, badge: "#f6c531" },
    golfer: { top: "#2f7d4f", legs: null, shorts: "#4b4f59", hat: "cap", badge: "#ffffff" }
  };
  function limb(c, x1, y1, x2, y2, w, col, paw) {
    c.lineCap = "round"; c.strokeStyle = INK; c.lineWidth = w + 10; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    if (paw) { c.fillStyle = paw; c.beginPath(); c.arc(x2, y2, w / 2 + 3, 0, 7); c.fill(); ink(c, 5); c.stroke(); }
  }
  var eyeInk = INK;      // white when he wears a dark mask, so closed and smiling eyes still show
  function toonEye(c, x, kind) {
    ink(c, 6); c.strokeStyle = eyeInk;
    if (kind === "happy") { c.beginPath(); c.arc(x, 10, 22, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); return; }
    if (kind === "shut") { c.beginPath(); c.arc(x, -8, 22, Math.PI * .15, Math.PI * .85); c.stroke(); return; }
    var big = kind === "wow";
    c.fillStyle = "#fff"; c.beginPath(); c.ellipse(x, 0, big ? 30 : 25, big ? 33 : 29, 0, 0, 7); c.fill(); ink(c, 5); c.stroke();
    if (!big) { c.fillStyle = "#b6c94a"; c.beginPath(); c.arc(x + 2, 3, 18, 0, 7); c.fill(); }
    c.fillStyle = "#1c110b"; c.beginPath(); c.ellipse(x + 2, 3, big ? 9 : 10, big ? 10 : 15, 0, 0, 7); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(x - 5, -7, 5.5, 0, 7); c.fill();
    if (kind === "sleepy" || kind === "grumpy") {
      c.fillStyle = FUR; c.beginPath(); c.rect(x - 34, -40, 68, kind === "sleepy" ? 40 : 30); c.fill();
      ink(c, 6); c.beginPath(); if (kind === "sleepy") { c.moveTo(x - 26, 0); c.lineTo(x + 26, 0); } else { var sgn = x < 0 ? 1 : -1; c.moveTo(x - 28, -10 - sgn * 8); c.lineTo(x + 28, -10 + sgn * 8); } c.stroke();
    }
  }
  function drawToon(st, r, anim, bare) {
    var a = anim || {}, pose = anim ? "stand" : (st.cpose || "stand"), fit = TOON_FIT[st.outfit] || null, c = g;
    var behind = { plane: 1, fish: 1, bolt: 1, stars: 1, disc: 1 };
    if (!bare) (BG[st.bg] || BG.kraft)(c, r);
    if (behind[st.prop]) { c.save(); PROP[st.prop](c, rng(st.seed + 7)); c.restore(); }
    var lying = pose === "loaf" || pose === "sleep", hop = (a.hop || 0) * 14 + (pose === "jump" ? 46 : 0);
    var up = 2.55, down = .32;
    var aL = a.armL || pose === "cheer" || pose === "jump" ? up : pose === "run" ? -.9 : down;
    var aR = a.armR || pose === "cheer" || pose === "jump" || pose === "wave" ? up : pose === "run" ? 1.1 : down;
    var face = a.happy || pose === "cheer" || pose === "jump" ? "happy" : pose === "sleep" ? "shut" : (st.face || "normal");
    var S = lying ? .92 : .86, eyeY = lying ? 372 : pose === "sit" ? 300 : 262, feet = eyeY + 300 * S;
    var top = fit ? fit.top : FUR, legCol = fit && fit.legs ? fit.legs : FUR, paw = fit && fit.paws ? fit.paws : CREAM;
    if (!bare) { c.fillStyle = "rgba(0,0,0,.2)"; c.beginPath(); c.ellipse(CX, (lying ? eyeY + 262 * S : feet) + 12, (lying ? 190 : 130) - hop * .5, 18, 0, 0, 7); c.fill(); }
    c.save(); c.translate(CX + (a.sway || 0) * 14, eyeY - hop); c.scale(S, S); c.lineJoin = "round";
    if (pose === "run") c.rotate(.1);
    // tail
    var tx = lying ? 120 : 55, ty = lying ? 240 : 262;
    c.lineCap = "round"; c.beginPath(); c.moveTo(tx, ty); c.bezierCurveTo(tx + 105, ty + 30, tx + 150, ty - 70, tx + 100, ty - 140);
    c.strokeStyle = INK; c.lineWidth = 42; c.stroke(); c.strokeStyle = FUR; c.lineWidth = 32; c.stroke();
    c.setLineDash([12, 30]); c.lineCap = "butt"; c.strokeStyle = STRIPE; c.lineWidth = 32; c.stroke(); c.setLineDash([]); c.lineCap = "round";
    if (lying) {
      c.fillStyle = FUR; c.beginPath(); c.ellipse(0, 205, 165, 78, 0, 0, 7); c.fill(); ink(c, 6); c.stroke();
      ink(c, 6); c.strokeStyle = STRIPE; [-110, -70, 70, 110].forEach(function (x) { c.beginPath(); c.moveTo(x, 138 + Math.abs(x) * .12); c.lineTo(x, 168 + Math.abs(x) * .1); c.stroke(); });
      [-62, 62].forEach(function (x) { c.fillStyle = CREAM; c.beginPath(); c.ellipse(x, 268, 34, 16, 0, 0, 7); c.fill(); ink(c, 5); c.stroke(); });
    } else {
      if (fit && fit.cape) { c.fillStyle = fit.cape; c.beginPath(); c.moveTo(-70, 110); c.lineTo(70, 110); c.lineTo(125, 300); c.quadraticCurveTo(0, 270, -125, 300); c.closePath(); c.fill(); ink(c, 6); c.stroke(); }
      // legs
      if (pose === "sit") {
        [-1, 1].forEach(function (k) { c.fillStyle = legCol; c.beginPath(); c.arc(k * 68, 262, 40, 0, 7); c.fill(); ink(c, 6); c.stroke(); });
      } else if (pose === "run") { limb(c, -30, 262, -100, 296, 34, legCol, paw); limb(c, 30, 262, 104, 276, 34, legCol, paw); }
      else if (pose === "jump" || hop > 20) { limb(c, -36, 262, -66, 300, 34, legCol, paw); limb(c, 36, 262, 66, 300, 34, legCol, paw); }
      else { limb(c, -40, 262, -42, 296, 36, legCol, null); limb(c, 40, 262, 42, 296, 36, legCol, null);
        [-1, 1].forEach(function (k) { c.fillStyle = paw; c.beginPath(); c.ellipse(k * 48, 302, 32, 16, 0, 0, 7); c.fill(); ink(c, 5); c.stroke(); }); }
      // body
      c.beginPath(); c.ellipse(0, 196, 82, 106, 0, 0, 7); c.fillStyle = FUR; c.fill();
      c.save(); c.clip();
      if (fit) {
        c.fillStyle = top; c.fillRect(-100, 80, 200, fit.robe ? 240 : 168);
        if (fit.stripes) { c.fillStyle = fit.stripes; for (var y = 110; y < 250; y += 36) c.fillRect(-100, y, 200, 16); }
        if (fit.shorts) { c.fillStyle = fit.shorts; c.fillRect(-100, 236, 200, 80); }
        else if (fit.legs && !fit.robe) { c.fillStyle = fit.legs; c.fillRect(-100, 248, 200, 80); }
        if (fit.badge) { c.fillStyle = fit.badge; c.beginPath(); c.arc(0, 178, 22, 0, 7); c.fill(); ink(c, 4); c.stroke(); }
        if (fit.tie) { c.fillStyle = CREAM; c.beginPath(); c.moveTo(-26, 96); c.lineTo(26, 96); c.lineTo(0, 150); c.closePath(); c.fill(); c.fillStyle = fit.tie; c.beginPath(); c.moveTo(-9, 104); c.lineTo(9, 104); c.lineTo(13, 190); c.lineTo(0, 208); c.lineTo(-13, 190); c.closePath(); c.fill(); ink(c, 4); c.stroke(); }
      } else {
        c.fillStyle = CREAM; c.beginPath(); c.ellipse(0, 214, 50, 78, 0, 0, 7); c.fill();
        c.strokeStyle = STRIPE; c.lineWidth = 9; [150, 186, 222].forEach(function (y) { c.beginPath(); c.moveTo(-84, y); c.lineTo(-58, y + 4); c.moveTo(84, y); c.lineTo(58, y + 4); c.stroke(); });
      }
      c.restore(); c.beginPath(); c.ellipse(0, 196, 82, 106, 0, 0, 7); ink(c, 6); c.stroke();
      if (pose === "sit") [-1, 1].forEach(function (k) { c.fillStyle = paw; c.beginPath(); c.ellipse(k * 52, 300, 36, 18, 0, 0, 7); c.fill(); ink(c, 5); c.stroke(); });
      // arms
      [[-1, aL], [1, aR]].forEach(function (p) { var sx = p[0] * 66, sy = 150, L = 92; limb(c, sx, sy, sx + p[0] * Math.sin(p[1]) * L, sy + Math.cos(p[1]) * L, 30, top, paw); });
      if (fit && fit.scope) { c.strokeStyle = "#4b4f59"; c.lineWidth = 6; c.beginPath(); c.moveTo(-40, 104); c.quadraticCurveTo(0, 190, 40, 104); c.stroke(); c.fillStyle = "#d9d9de"; c.beginPath(); c.arc(0, 150, 11, 0, 7); c.fill(); ink(c, 3); c.stroke(); }
      if (fit && fit.kerchief) { c.fillStyle = fit.kerchief; c.beginPath(); c.moveTo(-60, 96); c.lineTo(60, 96); c.lineTo(0, 142); c.closePath(); c.fill(); ink(c, 5); c.stroke(); }
    }
    // head
    if (fit && fit.hood) { c.fillStyle = fit.hood; c.beginPath(); c.ellipse(0, 4, 128, 112, 0, 0, 7); c.fill(); ink(c, 6); c.stroke(); }
    [-1, 1].forEach(function (k) {
      c.fillStyle = FUR; c.beginPath(); c.moveTo(k * 104, -36); c.lineTo(k * 100, -152); c.lineTo(k * 30, -84); c.closePath(); c.fill(); ink(c, 6); c.stroke();
      c.fillStyle = PINK; c.beginPath(); c.moveTo(k * 92, -62); c.lineTo(k * 90, -124); c.lineTo(k * 54, -84); c.closePath(); c.fill();
    });
    [-1, 1].forEach(function (k) { c.fillStyle = FUR; c.beginPath(); c.moveTo(k * 100, 10); c.lineTo(k * 132, 30); c.lineTo(k * 104, 40); c.lineTo(k * 126, 58); c.lineTo(k * 92, 60); c.closePath(); c.fill(); ink(c, 6); c.stroke(); });
    c.fillStyle = FUR; c.beginPath(); c.ellipse(0, 6, 112, 93, 0, 0, 7); c.fill(); ink(c, 6); c.stroke();
    c.strokeStyle = STRIPE; c.lineWidth = 10; c.lineCap = "round";
    [[0, -80, 0, -52], [-28, -76, -24, -52], [28, -76, 24, -52], [-106, -8, -84, -4], [106, -8, 84, -4], [-104, 14, -86, 16], [104, 14, 86, 16]].forEach(function (l) { c.beginPath(); c.moveTo(l[0], l[1]); c.lineTo(l[2], l[3]); c.stroke(); });
    c.fillStyle = CREAM; c.beginPath(); c.ellipse(0, 46, 50, 34, 0, 0, 7); c.fill();
    if (fit && fit.mask) { c.fillStyle = "#16161c"; c.beginPath(); c.roundRect(-98, -34, 196, 66, 30); c.fill(); }
    if (fit && fit.patch) { c.strokeStyle = "#16161c"; c.lineWidth = 7; c.beginPath(); c.moveTo(-108, -40); c.lineTo(96, 6); c.stroke(); }
    var wink = face === "wink"; eyeInk = fit && fit.mask ? "#ffffff" : INK;
    if (!(fit && fit.patch)) toonEye(c, -50, face === "wink" ? "normal" : face === "tongue" ? "normal" : face);
    if (fit && fit.patch) { c.fillStyle = "#16161c"; c.beginPath(); c.ellipse(-50, 0, 30, 32, 0, 0, 7); c.fill(); }
    toonEye(c, 50, wink ? "happy" : face === "tongue" ? "normal" : face);
    eyeInk = INK;
    c.fillStyle = PINK; c.beginPath(); c.moveTo(-11, 24); c.lineTo(11, 24); c.lineTo(0, 36); c.closePath(); c.fill(); ink(c, 4); c.stroke();
    ink(c, 5);
    if (face === "wow") { c.fillStyle = "#1c110b"; c.beginPath(); c.ellipse(0, 54, 11, 14, 0, 0, 7); c.fill(); }
    else { c.beginPath(); c.arc(-11, 38, 11, .1, Math.PI * .95); c.stroke(); c.beginPath(); c.arc(11, 38, 11, .05, Math.PI * .9); c.stroke(); }
    if (face === "tongue") { c.fillStyle = PINK; c.beginPath(); c.roundRect(-9, 46, 18, 22, 9); c.fill(); ink(c, 4); c.stroke(); }
    c.strokeStyle = "#fff"; c.lineWidth = 3.5; [-1, 1].forEach(function (k) { [[40, 20], [46, 44], [52, 66]].forEach(function (w) { c.beginPath(); c.moveTo(k * 44, w[0]); c.lineTo(k * 134, w[1]); c.stroke(); }); });
    if (fit && fit.bandana) { c.fillStyle = fit.bandana; c.beginPath(); c.moveTo(-108, -30); c.quadraticCurveTo(0, -120, 108, -30); c.quadraticCurveTo(0, -62, -108, -30); c.closePath(); c.fill(); ink(c, 6); c.stroke(); c.fillStyle = "#fff"; [[-40, -62], [0, -72], [40, -62]].forEach(function (d) { c.beginPath(); c.arc(d[0], d[1], 6, 0, 7); c.fill(); }); }
    // the sticker's own neck, eye and head things, lined up on this head
    c.save(); c.rotate(-TILT); c.translate(-EYE[0], -EYE[1]);
    if (NECK[st.neck] && !lying) NECK[st.neck](c, rng(st.seed + 3));
    if (EYES[st.eyes]) EYES[st.eyes](c, rng(st.seed + 4));
    var hat = st.hat !== "none" ? st.hat : fit && fit.hat;
    if (HAT[hat]) HAT[hat](c, rng(st.seed + 5));
    c.restore();
    if (fit && fit.helmet) { c.fillStyle = "rgba(200,235,255,.3)"; c.beginPath(); c.arc(0, -14, 168, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 16; c.stroke(); c.strokeStyle = "#fff"; c.lineWidth = 8; c.stroke(); c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 9; c.beginPath(); c.arc(0, -14, 140, 3.5, 4.3); c.stroke(); }
    if (pose === "sleep") { c.fillStyle = "#fff"; c.strokeStyle = INK; c.lineWidth = 7; [[150, -90, 34], [196, -140, 46], [250, -200, 60]].forEach(function (z) { c.font = "900 " + z[2] + "px 'Avenir Next',Arial,sans-serif"; c.strokeText("z", z[0], z[1]); c.fillText("z", z[0], z[1]); }); }
    c.restore();
    if (PROP[st.prop] && !behind[st.prop]) { c.save(); PROP[st.prop](c, rng(st.seed + 7)); c.restore(); }
  }

  var POSE = {
    normal: { s: 1.34, x: 300, y: 372, rot: 0, flip: false },
    flip: { s: 1.34, x: 300, y: 372, rot: 0, flip: true },
    big: { s: 1.78, x: 318, y: 420, rot: 0, flip: false },
    peek: { s: 1.3, x: 300, y: 500, rot: 0, flip: false },
    tilt: { s: 1.34, x: 300, y: 372, rot: -TILT, flip: false }
  };
  var BORDER = { ink: INK, orange: "#f39a1e", blue: "#7bafd4", white: "#ffffff", gold: "#f6c531" };

  // ---------- draw ----------
  function draw(st, anim, noUrl) {
    var r = rng(st.seed);
    g.clearRect(0, 0, W, H);
    var frame = st.frame || "hex", bare = frame === "none";
    g.save(); if (!bare) { framePath(g, frame, 0); g.clip(); }
    if (st.style === "pixel") drawFig(st, r, anim, bare); else if (st.style === "toon") drawToon(st, r, anim, bare); else {
    if (!bare) (BG[st.bg] || BG.kraft)(g, r);
    var behind = { plane: 1, fish: 1, bolt: 1, stars: 1, disc: 1 };
    if (behind[st.prop]) { g.save(); PROP[st.prop](g, rng(st.seed + 7)); g.restore(); }
    var fig = st.style === "fig" && (FIGS[st.fig] || FIGS[FIGSRC[0] && FIGSRC[0].id]);
    if (fig) {
      var bw = bare ? 570 : frame === "hex" ? 430 : 400, bh = bare ? 650 : frame === "hex" ? 500 : 420, k = Math.min(bw / fig.width, bh / fig.height);
      g.save(); g.imageSmoothingQuality = "high"; g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 18; g.shadowOffsetY = 8;
      g.drawImage(fig, CX - fig.width * k / 2, (bare ? CY : CY + 4) - fig.height * k / 2, fig.width * k, fig.height * k); g.restore();
    } else {
    var p = POSE[st.pose] || POSE.normal;
    g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(p.flip ? -p.s : p.s, p.s); g.translate(-177.5, -180);
    g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 18; g.shadowOffsetY = 8;
    g.drawImage(cat, 0, 0);
    g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0;
    if (NECK[st.neck]) NECK[st.neck](g, rng(st.seed + 3));
    if (EYES[st.eyes]) EYES[st.eyes](g, rng(st.seed + 4));
    if (HAT[st.hat]) HAT[st.hat](g, rng(st.seed + 5));
    g.restore();
    }
    if (PROP[st.prop] && !behind[st.prop]) { g.save(); PROP[st.prop](g, rng(st.seed + 7)); g.restore(); }
    }
    if (st.caption) {
      g.font = "800 " + (st.caption.length > 8 ? 44 : 58) + "px 'Avenir Next','Helvetica Neue',Arial,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineJoin = "round"; g.strokeStyle = INK; g.lineWidth = 12; g.strokeText(st.caption, CX, CAPY[frame]); g.fillStyle = "#fff"; g.fillText(st.caption, CX, CAPY[frame]);
    }
    g.restore();
    if (bare) return noUrl ? "" : cv.toDataURL("image/png");
    // border ring
    g.save(); g.lineJoin = "round";
    if (st.border === "rainbow") {
      var gr = g.createConicGradient(-Math.PI / 2, CX, CY); RAINBOW.concat(RAINBOW[0]).forEach(function (col, i) { gr.addColorStop(i / 6, col); }); g.strokeStyle = gr;
    } else g.strokeStyle = BORDER[st.border] || INK;
    g.lineWidth = 20; framePath(g, frame, 9); g.stroke();
    if (st.border !== "ink") { g.strokeStyle = INK; g.lineWidth = 3; framePath(g, frame, 20); g.stroke(); framePath(g, frame, -1); g.stroke(); }
    g.restore();
    return noUrl ? "" : cv.toDataURL("image/png");
  }

  // ---------- state and controls ----------
  var st = { style: "pixel", cpose: "stand", frame: "hex", outfit: "none", face: "normal", ppose: "sit", pchar: "none", pface: "normal", bg: "kraft", hat: "antenna", eyes: "none", prop: "plane", neck: "none", border: "ink", pose: "normal", caption: "v6", seed: 6 };
  function nameOf(s) {
    var who = { astronaut: "Astronaut", chef: "Chef", hooper: "Point Guard", wizard: "Wizard", hacker: "Hacker", pirate: "Pirate", detective: "Detective", hero: "Hero", doc: "Doctor", king: "King", golfer: "Disc Golfer" };
    if (s.style === "toon" && who[s.outfit]) return "Orange the " + pick(rng(s.seed + 99), ADJ) + " " + who[s.outfit];
    if (s.style === "pixel") {
      var f = figParts(s), adj = pick(rng(s.seed + 99), ADJ);
      if (f.ch !== "none") return "Orange the " + adj + " " + CHAR_NAME[f.ch];
      var w = f.hat && s.hat !== "none" ? s.hat : s.prop !== "none" ? s.prop : f.eyes && s.eyes !== "none" ? s.eyes : f.neck ? s.neck : "none";
      return "Orange the " + adj + " " + (NOUN[w] || "Cat");
    }
    if (s.style === "fig" && OPTS.fig) { var fl = OPTS.fig.filter(function (o) { return o[0] === s.fig; })[0] || OPTS.fig[0]; return "Orange the " + pick(rng(s.seed + 99), ADJ) + " " + fl[1]; }
    var r = rng(s.seed + 99), key = s.hat !== "none" ? s.hat : s.prop !== "none" ? s.prop : s.eyes !== "none" ? s.eyes : s.neck;
    return "Orange the " + pick(r, ADJ) + " " + (NOUN[key] || "Cat");
  }
  function render() {
    fixFig(st);
    var url = draw(st);
    out.src = url;
    document.getElementById("name").textContent = nameOf(st);
    document.querySelectorAll("#controls button").forEach(function (b) { b.classList.toggle("on", (st[b.dataset.k] || OPTS[b.dataset.k][0][0]) === b.dataset.v); });
    document.querySelectorAll("#controls fieldset").forEach(function (f) { f.hidden = !!f.dataset.only && f.dataset.only.split(",").indexOf(st.style || "sticker") < 0; });
    // Pixel Orange: hats, eye wear and neck things only where they fit the figure; say why when they do not.
    var fp = st.style === "pixel" ? figParts(st) : null;
    ["hat", "eyes", "neck"].forEach(function (k) {
      var fs = document.querySelector('#controls fieldset[data-k="' + k + '"]'); if (!fs) return;
      var off = !!fp && !fp[k];
      fs.querySelectorAll("button").forEach(function (b) { b.disabled = off; });
      var n = fs.querySelector(".fnote"); n.textContent = off ? fp.why[k] || "" : ""; n.hidden = !off;
    });
    document.getElementById("dance").hidden = !(st.style === "pixel" || st.style === "toon") || CALM;
    var cap = document.getElementById("caption"); if (cap.value !== st.caption) cap.value = st.caption;
    return url;
  }
  // The same number always gives the same sticker.
  function recipeFrom(n) {
    var r = rng(n), o = {};
    ORDER.forEach(function (k) { o[k] = pick(r, OPTS[k])[0]; });
    if (r() < .35) o.eyes = "none";
    if (r() < .3) o.neck = "none";
    if (r() < .5) o.pose = "normal";
    o.caption = pick(r, CAPTIONS);
    o.seed = Math.floor(r() * 1e9);
    o.style = r() < .4 ? "pixel" : "sticker"; o.ppose = pick(r, OPTS.ppose)[0];
    o.frame = r() < .6 ? "hex" : pick(r, OPTS.frame)[0];
    o.outfit = r() < .55 ? pick(r, OPTS.outfit)[0] : "none"; o.face = r() < .4 ? pick(r, OPTS.face)[0] : "normal";
    if (o.outfit !== "none" && r() < .7) o.hat = "none";
    if (o.style === "sticker" && r() < .4) o.style = "toon"; o.cpose = pick(r, OPTS.cpose)[0];
    if (OPTS.fig) { o.fig = pick(r, OPTS.fig)[0]; if (r() < .15) { o.style = "fig"; if (r() < .5) o.prop = "none"; } }   // drawn last, so every earlier pick stays as it was
    // Pixel Orange (13 Dec 2026): drawn after everything else; about six stickers in ten are this style.
    o.pchar = r() < .45 ? pick(r, OPTS.pchar.slice(1))[0] : "none";
    o.pface = r() < .35 ? pick(r, OPTS.pface.slice(1))[0] : "normal";
    if (r() < .3) o.ppose = "sit";
    if (o.style !== "pixel" && r() < .35) o.style = "pixel";
    return fixFig(o);
  }
  function surprise() {
    if (document.body.classList.contains("daily")) { dance(4); return; }
    stopDance();
    st = recipeFrom(Math.floor(Math.random() * 2147483647)); render();
  }
  // Sticker of the day: the date (this device's own, YYYY-MM-DD) picks it, so it is the same all day everywhere.
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function dailyRecipe(day) { var h = 2166136261; for (var i = 0; i < day.length; i++) { h ^= day.charCodeAt(i); h = Math.imul(h, 16777619); } var o = recipeFrom(h >>> 0); o.frame = "hex"; return o; }
  var box = document.getElementById("controls");
  var NOTE = { pchar: "One figure at a time: a character or a face sits Orange down; any other pose clears them." };
  // Picking one kind of figure clears the others, so the buttons always show what is drawn.
  function figRule(k) {
    if (k === "pchar" && st.pchar !== "none") { st.ppose = "sit"; st.pface = "normal"; }
    if (k === "pface" && st.pface !== "normal") { st.pchar = "none"; st.ppose = "sit"; }
    if (k === "ppose" && st.ppose !== "sit") { st.pchar = "none"; st.pface = "normal"; }
  }
  SHOWN.forEach(function (k) {
    if (!OPTS[k]) return;
    var fs = document.createElement("fieldset"), lg = document.createElement("legend"), ch = document.createElement("div");
    if (ONLY[k]) fs.dataset.only = ONLY[k];
    fs.dataset.k = k; lg.textContent = LABELS[k]; ch.className = "chips"; fs.appendChild(lg); fs.appendChild(ch);
    if (NOTE[k]) { var nt = document.createElement("p"); nt.className = "hint"; nt.textContent = NOTE[k]; fs.appendChild(nt); }
    if (k === "hat" || k === "eyes" || k === "neck") { var fn = document.createElement("p"); fn.className = "hint fnote"; fn.hidden = true; fs.appendChild(fn); }
    OPTS[k].forEach(function (o) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = o[1]; b.dataset.k = k; b.dataset.v = o[0];
      b.addEventListener("click", function () { stopDance(); if (st[k] === o[0] && k === "bg") st.seed++; st[k] = o[0]; figRule(k); render(); });
      ch.appendChild(b);
    });
    box.appendChild(fs);
  });
  document.getElementById("caption").addEventListener("input", function (e) { st.caption = e.target.value.slice(0, 14); render(); });
  document.getElementById("surprise").addEventListener("click", surprise);
  out.addEventListener("click", surprise);
  document.getElementById("save").addEventListener("click", function () {
    var a = document.createElement("a"); a.href = render();
    a.download = nameOf(st).toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".png";
    document.body.appendChild(a); a.click(); a.remove();
  });

  // ---------- the dance (Pixel Orange and cartoon): a hop on the beat, arms taking turns ----------
  var CALM = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  var BEAT = 60 / 124, danceEnd = 0, danceStart = 0, raf = 0;
  function stopDance() { if (!raf) return; cancelAnimationFrame(raf); raf = 0; cv.hidden = true; out.hidden = false; }
  function step(ms) {
    if (ms >= danceEnd || !(st.style === "pixel" || st.style === "toon")) { stopDance(); render(); return; }
    var beat = (ms - danceStart) / 1000 / BEAT, n = Math.floor(beat), ph = beat - n, both = n % 4 === 3;
    draw(st, { hop: Math.round(Math.sin(Math.PI * ph) * 2.4), armL: both || n % 2 === 0, armR: both || n % 2 === 1, sway: [0, 1, 0, -1][n % 4], happy: true }, true);
    raf = requestAnimationFrame(step);
  }
  function dance(sec) {
    if (CALM || !(st.style === "pixel" || st.style === "toon")) return;
    var now = performance.now(); danceEnd = now + sec * 1000;
    if (!raf) { danceStart = now; out.hidden = true; cv.hidden = false; raf = requestAnimationFrame(step); }
  }
  document.getElementById("dance").addEventListener("click", function () { dance(6); });
  window.addEventListener("message", function (e) { if (e.data && e.data.type === "orange-hex-dance") dance(Math.min(8, Math.max(1, +e.data.seconds || 4))); });

  // ---------- kept recipes (this device only; may be unavailable in a sandboxed frame) ----------
  var KEY = "orange-hex.kept.v1";
  function kept() { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return null; } }
  function showKept() {
    var el = document.getElementById("kept"), list = kept(); el.textContent = "";
    if (list === null) { el.innerHTML = '<span class="empty">Keeping is not available in this view. Save the PNG instead.</span>'; return; }
    if (!list.length) { el.innerHTML = '<span class="empty">Nothing kept yet. Press Keep on one you like.</span>'; return; }
    var cur = JSON.stringify(st);
    list.forEach(function (rec, i) {
      var d = document.createElement("div"), im = document.createElement("img"), x = document.createElement("button");
      d.className = "k"; im.src = draw(rec); im.alt = nameOf(rec); im.title = nameOf(rec);
      im.addEventListener("click", function () { st = JSON.parse(JSON.stringify(rec)); render(); });
      x.textContent = "x"; x.title = "Remove from kept"; x.addEventListener("click", function () { var l = kept() || []; l.splice(i, 1); try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {} showKept(); });
      d.appendChild(im); d.appendChild(x); el.appendChild(d);
    });
    draw(JSON.parse(cur));
  }
  document.getElementById("keep").addEventListener("click", function () {
    var l = kept(); if (l === null) return;
    l.unshift(JSON.parse(JSON.stringify(st))); l = l.slice(0, 12);
    try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {}
    showKept();
  });

  // ---------- sticker of the day (index.html#daily) ----------
  // A star keeps it: stored here when this view may store things, and always told to the page
  // that frames this one (the hub), which can keep its own list and tell us back what is starred.
  var STARKEY = "orange-hex.starred.v1", hubStars = null, day = today();
  function stars() { if (hubStars) return hubStars; try { return JSON.parse(localStorage.getItem(STARKEY) || "[]"); } catch (e) { return []; } }
  function showStar() { var on = stars().indexOf(day) >= 0, b = document.getElementById("star"); b.textContent = on ? "\u2605 Kept" : "\u2606 Keep this one"; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }
  document.getElementById("star").addEventListener("click", function () {
    var l = stars().slice(), i = l.indexOf(day), on = i < 0; if (on) l.push(day); else l.splice(i, 1);
    if (hubStars) hubStars = l; try { localStorage.setItem(STARKEY, JSON.stringify(l)); } catch (e) { hubStars = l; }
    try { if (window.parent !== window) window.parent.postMessage({ type: "orange-hex-star", starred: on, day: day, name: nameOf(st), recipe: st, png: on ? draw(st) : null }, "*"); } catch (e) {}
    showStar();
  });
  window.addEventListener("message", function (e) { var m = e.data; if (m && m.type === "orange-hex-starred" && Array.isArray(m.days)) { hubStars = m.days.map(String); showStar(); } });
  function route() {
    var daily = location.hash === "#daily"; document.body.classList.toggle("daily", daily);
    if (daily) { day = today(); st = dailyRecipe(day); document.getElementById("day").textContent = "Orange of the day, " + new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }); showStar(); }
    render();
  }
  window.addEventListener("hashchange", route);
  document.getElementById("savedaily").addEventListener("click", function () { document.getElementById("save").click(); });

  // Take the plain white away from a figure: flood in from the edges, soften the rim, crop to what is left.
  function cutout(img) {
    var w = img.naturalWidth, h = img.naturalHeight, c = document.createElement("canvas"); c.width = w; c.height = h;
    var x = c.getContext("2d"); x.drawImage(img, 0, 0);
    var d = x.getImageData(0, 0, w, h), p = d.data, gone = new Uint8Array(w * h), q = new Int32Array(w * h), qh = 0, qt = 0, i, xx, yy;
    function push(j) { if (!gone[j] && (p[j * 4 + 3] < 16 || (p[j * 4] > 232 && p[j * 4 + 1] > 232 && p[j * 4 + 2] > 232))) { gone[j] = 1; q[qt++] = j; } }
    for (xx = 0; xx < w; xx++) { push(xx); push(w * (h - 1) + xx); }
    for (yy = 0; yy < h; yy++) { push(yy * w); push(yy * w + w - 1); }
    while (qh < qt) { i = q[qh++]; xx = i % w; if (xx > 0) push(i - 1); if (xx < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); }
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (i = 0; i < w * h; i++) {
      if (gone[i]) { p[i * 4 + 3] = 0; continue; }
      xx = i % w; yy = (i - xx) / w;
      if ((xx > 0 && gone[i - 1]) || (xx < w - 1 && gone[i + 1]) || (yy > 0 && gone[i - w]) || (yy < h - 1 && gone[i + w])) {
        var m = Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]); if (m > 120) p[i * 4 + 3] = Math.round(p[i * 4 + 3] * Math.max(.15, (255 - m) / 135));
      }
      if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
    }
    if (x1 < x0) return c;
    x.putImageData(d, 0, 0);
    var o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext("2d").drawImage(c, -x0, -y0); return o;
  }
  var waiting = 2 + FIGSRC.length;     // the cutout, the Pixel Orange figures, each daily figure
  function loaded() { if (--waiting) return; start(); }
  FIGSRC.forEach(function (f) { var im = new Image(); im.onload = function () { try { FIGS[f.id] = cutout(im); } catch (e) {} loaded(); }; im.onerror = loaded; im.src = f.src; });
  cat.onload = loaded;
  loadSprites(loaded);
  function start() { route(); showKept(); try { if (window.parent !== window) window.parent.postMessage({ type: "orange-hex-ready" }, "*"); } catch (e) {} };
  cat.src = window.ORANGE_CUTOUT;
  window.orangeHex = { set: function (o) { Object.keys(o).forEach(function (k) { st[k] = o[k]; }); return render().length; }, state: function () { return st; }, surprise: surprise, dance: dance, dailyRecipe: dailyRecipe, draw: draw, nameOf: nameOf };
})();
