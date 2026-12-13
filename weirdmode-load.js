/* Weird mode for the Hex Machine pages: loads weirdmode.js (the Normal | Weird switch at the bottom).
 * Put it in the <head>, as an ordinary script (no defer): it only adds a deferred script tag.
 *
 *   <script src="weirdmode-load.js" data-panel="main"></script>
 *
 * Any data-* attribute on this tag is passed on to weirdmode.js (see its README), over the defaults below.
 * Defaults: the switch on, default Normal, all three control levels, and this folder's own catalog-v1.json
 * for the picture slots.
 *
 * Which copy of weirdmode.js:
 *   - normally the public one, SRC below. To use another copy, change that one line.
 *   - add ?weirdmode-src=local to the page address to load ../weirdmode/weirdmode.js instead (the tests do this;
 *     it is the only other copy this accepts, and on jwildfire.github.io it is the same public file).
 *     In local mode titles use system fonts (data-fonts="off"), so a test makes no request to another host.
 *   - ?weirdmode-src=broken (tests only) asks for a file that does not exist, to check the fall-back below.
 *
 * It also adds the rainbow hex theme's web fonts (Instrument Serif, Instrument Sans, IBM Plex Mono, from Google
 * Fonts, the theme's own two lines) for the Normal look; not in local or broken mode.
 * If weirdmode.js fails to load, the page goes back to Normal (a saved Weird choice would otherwise stay on with
 * no switch to undo it).
 *
 * It never throws: in a sandboxed frame without storage Weird still works, and the choice is not remembered.
 */
(function () {
  "use strict";
  var SRC = "https://jwildfire.github.io/weirdmode/weirdmode.js";
  var LOCAL = "../weirdmode/weirdmode.js";
  var BROKEN = "weirdmode-missing.js"; // tests only: a file that does not exist, to check the fall-back to Normal
  var FONTS = "https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=Instrument+Serif&family=IBM+Plex+Mono:wght@400;500&display=swap";
  try {
    var me = document.currentScript, q = String(location.search || "");
    var local = /[?&]weirdmode-src=local(?:&|$)/.test(q);
    var broken = /[?&]weirdmode-src=broken(?:&|$)/.test(q);

    // The rainbow hex theme's own typefaces (Normal look), as its README gives them. Not in tests (no other host).
    if (!local && !broken) {
      var pc = document.createElement("link"); pc.rel = "preconnect"; pc.href = "https://fonts.googleapis.com";
      var fl = document.createElement("link"); fl.rel = "stylesheet"; fl.href = FONTS; fl.setAttribute("data-rainbow-hex-fonts", "");
      (document.head || document.documentElement).appendChild(pc);
      (document.head || document.documentElement).appendChild(fl);
    }
    // Before the first paint: the saved choice (or ?weirdmode=weird), so a reader who chose Weird does not see Normal first.
    var want = /[?&]weirdmode=weird(?:&|$)/.test(q) ? "weird" : /[?&]weirdmode=normal(?:&|$)/.test(q) ? "normal" : null;
    if (!want) { try { want = localStorage.getItem("weirdmode.mode"); } catch (e) { want = null; } }
    if (want === "weird") document.documentElement.setAttribute("data-weirdmode", "weird");

    var s = document.createElement("script");
    s.src = local ? LOCAL : (broken ? BROKEN : SRC);
    s.defer = true;
    // If weirdmode.js cannot load (offline, blocked) there is no switch to undo Weird: go back to Normal.
    function fallBack() { if (!window.weirdmode) document.documentElement.removeAttribute("data-weirdmode"); }
    s.onerror = fallBack;
    s.onload = fallBack;
    var opts = { "data-switch": "on", "data-controls": "full", "data-catalog": "catalog-v1.json" };
    if (local) opts["data-fonts"] = "off";
    if (me) Array.prototype.forEach.call(me.attributes, function (a) { if (/^data-/.test(a.name)) opts[a.name] = a.value; });
    Object.keys(opts).forEach(function (k) { s.setAttribute(k, opts[k]); });
    (document.head || document.documentElement).appendChild(s);
  } catch (e) { /* no Weird mode on this page view; Normal is untouched */ }
})();
