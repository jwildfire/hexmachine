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
    style: [["sticker", "Sticker"], ["pixel", "Pixel art"]],
    ppose: [["stand", "Standing"], ["wave", "Waving"], ["cheer", "Cheering"], ["loaf", "Loaf"], ["sleep", "Asleep"], ["peek", "Peeking"]],
    bg: [["kraft", "Kraft orange"], ["matrix", "Code rain"], ["burst", "Sunburst"], ["disco", "Disco hexes"],
         ["space", "Deep space"], ["sky", "Carolina sky"], ["blueprint", "Blueprint"], ["rainbow", "Rainbow"],
         ["confetti", "Confetti"], ["dots", "Comic dots"], ["court", "Hardwood"], ["grass", "Disc golf"]],
    hat: [["none", "None"], ["antenna", "Bot antenna"], ["party", "Party hat"], ["crown", "Crown"], ["cap", "Flat cap"],
          ["wizard", "Wizard hat"], ["halo", "Halo"], ["chef", "Chef hat"], ["headband", "Headband"]],
    eyes: [["none", "None"], ["shades", "Shades"], ["monocle", "Monocle"], ["specs", "Round specs"], ["visor", "Laser visor"], ["hearts", "Heart eyes"]],
    prop: [["none", "None"], ["laptop", "Laptop"], ["plane", "Paper plane"], ["mug", "Coffee"], ["fish", "Fish"],
           ["glass", "Magnifier"], ["bolt", "Lightning"], ["ball", "Basketball"], ["disc", "Flying disc"], ["stars", "Sparkles"]],
    neck: [["none", "None"], ["bowtie", "Bow tie"], ["bell", "Bell collar"], ["scarf", "Scarf"], ["medal", "Medal"]],
    border: [["ink", "Ink"], ["orange", "Orange"], ["blue", "Carolina blue"], ["white", "White"], ["rainbow", "Rainbow"], ["gold", "Gold"]],
    pose: [["normal", "Normal"], ["flip", "Flipped"], ["big", "Close up"], ["peek", "Peeking"], ["tilt", "Tilted"]]
  };
  var LABELS = { style: "Style", ppose: "Pose", bg: "Background", hat: "On his head", eyes: "On his eyes", prop: "Prop", neck: "Round his neck", border: "Border", pose: "Pose" };
  var ORDER = ["bg", "hat", "eyes", "prop", "neck", "border", "pose"];
  var SHOWN = ["style", "bg", "hat", "eyes", "prop", "neck", "border", "pose", "ppose"];   // the order of the controls
  var ONLY = { pose: "sticker", ppose: "pixel" };                                           // controls that belong to one style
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


  // ---------- pixel Orange ----------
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
  function drawPixel(st, r, anim) {
    var a = anim || {}, pose = anim ? "stand" : (st.ppose || "stand");
    var lying = pose === "loaf" || pose === "sleep", hop = a.hop || 0;
    var armL = a.armL || pose === "cheer", armR = a.armR || pose === "cheer" || pose === "wave";
    var happy = a.happy || pose === "cheer", shut = pose === "sleep";
    var behind = { plane: 1, fish: 1, bolt: 1, stars: 1, disc: 1 };
    lowres(function (c) { (BG[st.bg] || BG.kraft)(c, r); if (behind[st.prop]) PROP[st.prop](c, rng(st.seed + 7)); });
    // the cat, on its own little canvas
    sg.clearRect(0, 0, 40, 40);
    if (!lying) {
      paint(hop > 0 ? P_TAIL_OUT : P_TAIL, 16, hop > 0 ? 14 : 12);
      if (armL) paint(P_ARM, -2, 9); if (armR) paint(P_ARM, 17, 9, true);
      paint(P_BODY, 0, 12); if (hop > 0) { sg.clearRect(SOX, SOY + 18, 20, 4); paint(P_AIR, 0, 18); }
    } else { paint(P_TAIL, 17, 11); paint(P_LOAF, 0, 12); }
    paint(P_HEAD, 0, 0);
    if (shut || happy) {
      [4, 13].forEach(function (x) { paint(["OOO", "OOO", "OOO"], x, 6); paint(shut ? ["...", "KKK", "..."] : [".K.", "K.K", "..."], x, 6); });
    }
    if (P_NECK[st.neck]) paint(P_NECK[st.neck][2], P_NECK[st.neck][0], P_NECK[st.neck][1]);
    if (P_EYES[st.eyes] && !(shut && st.eyes === "hearts")) P_EYES[st.eyes].forEach(function (p) { paint(p[2], p[0], p[1]); });
    if (P_HAT[st.hat]) paint(P_HAT[st.hat][2], P_HAT[st.hat][0], P_HAT[st.hat][1]);
    var U = 16, feet = pose === "peek" ? 726 : 548, rowsTall = lying ? 18 : 22;
    var dx = CX - (SOX + 10) * U + (a.sway || 0) * U, dy = feet - (SOY + rowsTall) * U - hop * U;
    g.save(); g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(CX + (a.sway || 0) * U, feet + 2, 150 - hop * 14, 20 - hop * 3, 0, 0, 7); g.fill(); g.restore();
    g.imageSmoothingEnabled = false; g.drawImage(sp, dx, dy, 40 * U, 40 * U); g.imageSmoothingEnabled = true;
    if (shut) { g.fillStyle = "#fff"; g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = "round"; [[430, 250, 30], [468, 206, 40], [514, 150, 52]].forEach(function (z) { g.font = "900 " + z[2] + "px Menlo,monospace"; g.strokeText("z", z[0], z[1]); g.fillText("z", z[0], z[1]); }); }
    if (PROP[st.prop] && !behind[st.prop]) lowres(function (c) { PROP[st.prop](c, rng(st.seed + 7)); });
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
    g.save(); hexPath(g, R); g.clip();
    if (st.style === "pixel") drawPixel(st, r, anim); else {
    (BG[st.bg] || BG.kraft)(g, r);
    var behind = { plane: 1, fish: 1, bolt: 1, stars: 1, disc: 1 };
    if (behind[st.prop]) { g.save(); PROP[st.prop](g, rng(st.seed + 7)); g.restore(); }
    var p = POSE[st.pose] || POSE.normal;
    g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(p.flip ? -p.s : p.s, p.s); g.translate(-177.5, -180);
    g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 18; g.shadowOffsetY = 8;
    g.drawImage(cat, 0, 0);
    g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0;
    if (NECK[st.neck]) NECK[st.neck](g, rng(st.seed + 3));
    if (EYES[st.eyes]) EYES[st.eyes](g, rng(st.seed + 4));
    if (HAT[st.hat]) HAT[st.hat](g, rng(st.seed + 5));
    g.restore();
    if (PROP[st.prop] && !behind[st.prop]) { g.save(); PROP[st.prop](g, rng(st.seed + 7)); g.restore(); }
    }
    if (st.caption) {
      g.font = "800 " + (st.caption.length > 8 ? 44 : 58) + "px 'Avenir Next','Helvetica Neue',Arial,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineJoin = "round"; g.strokeStyle = INK; g.lineWidth = 12; g.strokeText(st.caption, CX, 596); g.fillStyle = "#fff"; g.fillText(st.caption, CX, 596);
    }
    g.restore();
    // border ring
    g.save(); g.lineJoin = "round";
    if (st.border === "rainbow") {
      var gr = g.createConicGradient(-Math.PI / 2, CX, CY); RAINBOW.concat(RAINBOW[0]).forEach(function (col, i) { gr.addColorStop(i / 6, col); }); g.strokeStyle = gr;
    } else g.strokeStyle = BORDER[st.border] || INK;
    g.lineWidth = 20; hexPath(g, R - 9); g.stroke();
    if (st.border !== "ink") { g.strokeStyle = INK; g.lineWidth = 3; hexPath(g, R - 20); g.stroke(); hexPath(g, R + 1); g.stroke(); }
    g.restore();
    return noUrl ? "" : cv.toDataURL("image/png");
  }

  // ---------- state and controls ----------
  var st = { style: "sticker", ppose: "stand", bg: "kraft", hat: "antenna", eyes: "none", prop: "plane", neck: "none", border: "ink", pose: "normal", caption: "v6", seed: 6 };
  function nameOf(s) {
    var r = rng(s.seed + 99), key = s.hat !== "none" ? s.hat : s.prop !== "none" ? s.prop : s.eyes !== "none" ? s.eyes : s.neck;
    return "Orange the " + pick(r, ADJ) + " " + (NOUN[key] || "Cat");
  }
  function render() {
    var url = draw(st);
    out.src = url;
    document.getElementById("name").textContent = nameOf(st);
    document.querySelectorAll("#controls button").forEach(function (b) { b.classList.toggle("on", (st[b.dataset.k] || OPTS[b.dataset.k][0][0]) === b.dataset.v); });
    document.querySelectorAll("#controls fieldset").forEach(function (f) { f.hidden = !!f.dataset.only && f.dataset.only !== (st.style || "sticker"); });
    document.getElementById("dance").hidden = st.style !== "pixel" || CALM;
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
    return o;
  }
  function surprise() {
    if (document.body.classList.contains("daily")) { dance(4); return; }
    stopDance();
    st = recipeFrom(Math.floor(Math.random() * 2147483647)); render();
  }
  // Sticker of the day: the date (this device's own, YYYY-MM-DD) picks it, so it is the same all day everywhere.
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function dailyRecipe(day) { var h = 2166136261; for (var i = 0; i < day.length; i++) { h ^= day.charCodeAt(i); h = Math.imul(h, 16777619); } return recipeFrom(h >>> 0); }
  var box = document.getElementById("controls");
  SHOWN.forEach(function (k) {
    var fs = document.createElement("fieldset"), lg = document.createElement("legend"), ch = document.createElement("div");
    if (ONLY[k]) fs.dataset.only = ONLY[k];
    lg.textContent = LABELS[k]; ch.className = "chips"; fs.appendChild(lg); fs.appendChild(ch);
    OPTS[k].forEach(function (o) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = o[1]; b.dataset.k = k; b.dataset.v = o[0];
      b.addEventListener("click", function () { stopDance(); if (st[k] === o[0] && k === "bg") st.seed++; st[k] = o[0]; render(); });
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

  // ---------- the dance (pixel style only): a hop on the beat, arms taking turns ----------
  var CALM = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  var BEAT = 60 / 124, danceEnd = 0, danceStart = 0, raf = 0;
  function stopDance() { if (!raf) return; cancelAnimationFrame(raf); raf = 0; cv.hidden = true; out.hidden = false; }
  function step(ms) {
    if (ms >= danceEnd || st.style !== "pixel") { stopDance(); render(); return; }
    var beat = (ms - danceStart) / 1000 / BEAT, n = Math.floor(beat), ph = beat - n, both = n % 4 === 3;
    draw(st, { hop: Math.round(Math.sin(Math.PI * ph) * 2.4), armL: both || n % 2 === 0, armR: both || n % 2 === 1, sway: [0, 1, 0, -1][n % 4], happy: true }, true);
    raf = requestAnimationFrame(step);
  }
  function dance(sec) {
    if (CALM || st.style !== "pixel") return;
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

  cat.onload = function () { route(); showKept(); try { if (window.parent !== window) window.parent.postMessage({ type: "orange-hex-ready" }, "*"); } catch (e) {} };
  cat.src = window.ORANGE_CUTOUT;
  window.orangeHex = { set: function (o) { Object.keys(o).forEach(function (k) { st[k] = o[k]; }); return render().length; }, state: function () { return st; }, surprise: surprise, dance: dance, dailyRecipe: dailyRecipe, draw: draw, nameOf: nameOf };
})();
