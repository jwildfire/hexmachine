#!/usr/bin/env python3
"""Reference validator for a weirdmode catalog, version 1 (see SPEC.md, section 3).

    python3 -I validate-catalog.py CATALOG.json [--root DIR] [--strict]

Checks the document against the contract. With --root, also opens every file the catalog
names under DIR and checks its type, size, dimensions, sha256 and GIF timing.
Sheets and skits (top-level "sheets", "skits", "limits"; see catalog-v1.schema.json) are checked
too when present; --strict also refuses unknown fields in them (the builder always uses it).
The folder given with --root is your own choice; inside it the validator refuses a picture folder or picture file that is a
symbolic link, and it does not test the root folder itself.
Standard library only. Exit 0 when valid, 1 when not (one line per problem), 2 on bad usage.
This file is the oracle: hexmachine's `build-catalog.py --validate-export` must accept and
refuse exactly what this accepts and refuses.
"""
import hashlib, json, math, os, re, struct, sys

ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
TYPE = re.compile(r"^[a-z][a-z0-9-]{0,23}$")
NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
TAG = re.compile(r"^[a-z0-9][a-z0-9-]{0,23}$")
SEG = re.compile(r"^[a-z0-9][a-z0-9._-]*$")
DATE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$")
SHA = re.compile(r"^[0-9a-f]{64}$")
CTRL = re.compile(r"[\x00-\x1f\x7f]")
MAX_BYTES = 1572864
MAX_ASSETS = 500
MAX_DOC = 262144
DOC_KEYS = {"format", "version", "name", "title", "home", "updated", "credit", "license", "types", "assets",
            "sheets", "skits", "limits"}
ASSET_KEYS = {"id", "type", "name", "alt", "public", "file", "width", "height", "bytes", "sha256", "frames", "ms",
              "loop", "still", "added", "tags", "on", "dark", "months", "crop", "tile"}
DARK_KEYS = {"file", "width", "height", "bytes", "sha256", "frames", "ms", "loop", "still"}

# Sprite sheets and skits (added 14 Dec 2026). Readers of "assets" never see these: they sit under their own
# top-level keys. The limits live once, here; a catalog that has sheets or skits carries the same numbers under
# "limits", and contract/catalog-v1.schema.json repeats them as constants (a test keeps the three equal).
LIMITS = {
    "maxSheets": 64, "maxSheetBytes": 200000, "maxSheetWidth": 2048, "maxSheetHeight": 2048,
    "minFrames": 1, "maxFrames": 32, "minFps": 1, "maxFps": 30,
    "maxSkits": 24, "maxActors": 6, "maxSteps": 12, "maxSkitMs": 60000,
    "minHeight": 16, "maxHeight": 200, "maxLift": 300, "maxZ": 10,
    "minX": -0.2, "maxX": 1.2, "maxGap": 1000, "maxOffset": 500,
    "maxName": 60, "maxAlt": 200, "maxTags": 8,
}
SHEET_DIRS = ("skits",)                 # the only folder a sheet's file may be in
# Where a picture may sit: exactly one of these folders, then a bare name of at most 64 characters (extension included).
FILE_DIRS = ("sprites", "stickers", "gifs", "headers", "skits")
FILE_NAME = re.compile(r"^[a-z0-9][a-z0-9._-]{0,59}\.(png|gif)\Z")
SHEET_KEYS = {"id", "name", "alt", "file", "width", "height", "cellWidth", "cellHeight", "frames", "fps", "loop",
              "bytes", "sha256", "added", "tags"}
SKIT_KEYS = {"id", "format", "name", "alt", "direction", "maxMs", "tags", "actors"}
ACTOR_KEYS = {"id", "sheet", "height", "lift", "z", "x", "delay", "follow", "attach", "steps"}
STEP_KEYS = {"move": {"do", "from", "to", "ms"}, "hold": {"do", "ms"}, "sheet": {"do", "sheet"}, "once": {"do"}}
DIRECTIONS = ("ltr", "rtl", "random")
UNSAFE = re.compile(r"[<>\\/]|://")     # no HTML, path or address in any sheet or skit text (a sheet's file aside)


def path_ok(p, ext, dirs=FILE_DIRS):
    """One of dirs, a slash, then a bare name that ends in ext (no second folder, no "..", no backslash)."""
    if not isinstance(p, str) or not p.endswith(ext) or "\\" in p:
        return False
    segs = p.split("/")
    return (len(segs) == 2 and segs[0] in dirs and bool(FILE_NAME.match(segs[1])) and ".." not in segs[1]
            and segs[1].endswith(ext))


def text_ok(s, lo, hi):
    return isinstance(s, str) and lo <= len(s) <= hi and not CTRL.search(s)


def is_int(v, lo, hi):
    return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi


def label(v):
    """An id for a message: as it is when it is a good id, else quoted (so nothing odd reaches the output)."""
    return v if isinstance(v, str) and ID.match(v) else repr(v)


def key_text(k):
    """A key for a message: as it is when plain, else quoted."""
    return k if isinstance(k, str) and re.match(r"^[A-Za-z0-9_-]{1,40}$", k) else repr(k)


def read_under(root, rel):
    """(bytes, None) of the file rel (folder/name) under root, or (None, why) when it is a link or cannot be read."""
    folder = os.path.join(root, rel.split("/")[0])
    full = os.path.join(root, *rel.split("/"))
    if os.path.islink(folder) or os.path.islink(full):
        return None, "the folder or the file is a symbolic link: " + rel
    if not os.path.isfile(full):
        return None, "not found under root: " + rel
    try:
        with open(full, "rb") as fh:
            return fh.read(), None
    except OSError as e:
        return None, "cannot read %s: %s" % (rel, e.strerror or "unreadable")


def png_info(b):
    if len(b) < 24 or b[:8] != b"\x89PNG\r\n\x1a\n" or b[12:16] != b"IHDR":
        return None
    w, h = struct.unpack(">II", b[16:24])
    return {"width": w, "height": h}


def gif_info(b):
    try:
        return gif_info_raw(b)
    except (IndexError, struct.error):      # a cut-off or garbled file is not a GIF
        return None


def gif_info_raw(b):
    if b[:6] not in (b"GIF87a", b"GIF89a"):
        return None
    w, h = struct.unpack("<HH", b[6:10])
    i, flags = 13, b[10]
    if flags & 0x80:
        i += 3 * (2 ** ((flags & 7) + 1))
    frames, ms, loop, delay = 0, 0, None, 0
    while i < len(b):
        c = b[i]
        if c == 0x3B:
            break
        if c == 0x21:
            label = b[i + 1]
            i += 2
            if label == 0xF9:
                delay = struct.unpack("<H", b[i + 2:i + 4])[0]
            if label == 0xFF and b[i + 1:i + 12] == b"NETSCAPE2.0":
                loop = struct.unpack("<H", b[i + 14:i + 16])[0]
            while b[i]:
                i += b[i] + 1
            i += 1
        elif c == 0x2C:
            f = b[i + 9]
            i += 10
            if f & 0x80:
                i += 3 * (2 ** ((f & 7) + 1))
            i += 1
            while b[i]:
                i += b[i] + 1
            i += 1
            frames += 1
            ms += delay * 10 if delay >= 2 else 100
            delay = 0
        else:
            return None
    out = {"width": w, "height": h}
    if frames >= 2:
        out.update(frames=frames, ms=ms, loop=(loop == 0))
    return out


def check_file_fields(where, d, errs, root, still_dims=None):
    """Fields shared by an asset and its dark variant."""
    f = d.get("file")
    if not path_ok(f, ".png") and not path_ok(f, ".gif"):
        errs.append(where + ": file is not an allowed path")
        return
    for k, hi in (("width", 4096), ("height", 4096), ("bytes", MAX_BYTES)):
        if not is_int(d.get(k), 1, hi):
            errs.append(where + ": " + k + " missing or out of range")
    if not isinstance(d.get("sha256"), str) or not SHA.match(d["sha256"]):
        errs.append(where + ": sha256 missing or malformed")
    anim = [k for k in ("frames", "ms", "loop") if k in d]
    if anim and len(anim) != 3:
        errs.append(where + ": frames, ms and loop come together")
    if "frames" in d:
        if not f.endswith(".gif"):
            errs.append(where + ": only a GIF can be animated")
        if not is_int(d["frames"], 2, 10000) or not is_int(d.get("ms"), 1, 600000) or not isinstance(d.get("loop"), bool):
            errs.append(where + ": frames, ms or loop out of range")
    if "still" in d:
        if "frames" not in d:
            errs.append(where + ": still is only for animated files")
        if not path_ok(d["still"], ".png"):
            errs.append(where + ": still is not an allowed .png path")
    if root:
        b, why = read_under(root, f)
        if b is None:
            errs.append(where + ": file " + why)
            return
        info = png_info(b) if f.endswith(".png") else gif_info(b)
        if info is None:
            errs.append(where + ": file content does not match its extension")
            return
        want = dict(info, bytes=len(b), sha256=hashlib.sha256(b).hexdigest())
        for k, v in want.items():
            if d.get(k) != v:
                errs.append(where + ": " + k + " is " + repr(d.get(k)) + ", file says " + repr(v))
        for k in ("frames", "ms", "loop"):
            if k in d and k not in want:
                errs.append(where + ": " + k + " given but the file is not animated")
        if "still" in d and path_ok(d["still"], ".png"):
            sb, _ = read_under(root, d["still"])
            si = png_info(sb) if sb is not None else None
            if si is None or si["width"] != info["width"] or si["height"] != info["height"]:
                errs.append(where + ": still missing, not a PNG, or not the same size")


def is_num(v, lo, hi):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and (isinstance(v, int) or math.isfinite(v)) \
        and lo <= v <= hi


def unsafe_strings(v, path, skip=()):
    """Paths (a.b[2].c) of string values under v that hold HTML, a path, an address or a control character."""
    out = []
    if isinstance(v, str):
        if UNSAFE.search(v) or CTRL.search(v):
            out.append(path)
    elif isinstance(v, dict):
        for k, x in v.items():
            if not (path == "" and k in skip):
                out.extend(unsafe_strings(x, (path + "." if path else "") + key_text(k)))
    elif isinstance(v, list):
        for i, x in enumerate(v):
            out.extend(unsafe_strings(x, path + "[" + str(i) + "]"))
    return out


def tags_ok(tags):
    return isinstance(tags, list) and len(tags) <= LIMITS["maxTags"] and len(set(map(repr, tags))) == len(tags) and \
        all(isinstance(t, str) and TAG.match(t) for t in tags)


def check_limits(doc, errs, strict):
    lim = doc.get("limits")
    if not isinstance(lim, dict):
        errs.append("document: limits must be an object when there are sheets or skits")
        return
    for k, v in LIMITS.items():
        if lim.get(k) != v or isinstance(lim.get(k), bool):
            errs.append("document: limits." + k + " must be " + repr(v))
    if strict:
        for k in lim:
            if k not in LIMITS:
                errs.append("document: limits: unknown field " + key_text(k))


def check_sheets(sheets, errs, root, strict):
    """The sheets list. Returns {id: sheet} of the well-formed ones (for the skits' references)."""
    L, out = LIMITS, {}
    if not isinstance(sheets, list) or len(sheets) > L["maxSheets"]:
        errs.append("document: sheets must be a list of at most " + str(L["maxSheets"]))
        return out
    for n, s in enumerate(sheets):
        where = "sheet " + str(n) + " (" + (label(s.get("id")) if isinstance(s, dict) else "?") + ")"
        if not isinstance(s, dict):
            errs.append(where + ": not an object")
            continue
        bad = len(errs)
        if strict:
            for k in s:
                if k not in SHEET_KEYS:
                    errs.append(where + ": unknown field " + key_text(k))
        if not isinstance(s.get("id"), str) or not ID.match(s["id"]):
            errs.append(where + ": id")
        elif s["id"] in out:
            errs.append(where + ": duplicate id")
        if not text_ok(s.get("name"), 1, L["maxName"]):
            errs.append(where + ": name")
        if not text_ok(s.get("alt"), 1, L["maxAlt"]):
            errs.append(where + ": alt")
        for k in unsafe_strings(s, "", skip=("file",)):
            errs.append(where + ": " + k + " holds <, >, /, \\ or an address (plain text only)")
        f = s.get("file")
        if not path_ok(f, ".png", SHEET_DIRS):
            errs.append(where + ": file must be a .png path under " + " or ".join(d + "/" for d in SHEET_DIRS))
            f = None
        for k, lo, hi in (("width", 1, L["maxSheetWidth"]), ("height", 1, L["maxSheetHeight"]),
                          ("cellWidth", 1, L["maxSheetWidth"]), ("cellHeight", 1, L["maxSheetHeight"]),
                          ("frames", L["minFrames"], L["maxFrames"]), ("fps", L["minFps"], L["maxFps"]),
                          ("bytes", 1, L["maxSheetBytes"])):
            if not is_int(s.get(k), lo, hi):
                errs.append(where + ": " + k + " missing or out of range (" + str(lo) + " to " + str(hi) + ")")
        if is_int(s.get("cellWidth"), 1, 10 ** 6) and is_int(s.get("frames"), 1, 10 ** 6) and \
                s.get("width") != s["cellWidth"] * s["frames"]:
            errs.append(where + ": width must be cellWidth x frames (one row of frames)")
        if s.get("height") != s.get("cellHeight"):
            errs.append(where + ": height must equal cellHeight (one row of frames)")
        if not isinstance(s.get("loop"), bool):
            errs.append(where + ": loop must be true or false")
        if not isinstance(s.get("sha256"), str) or not SHA.match(s["sha256"]):
            errs.append(where + ": sha256 missing or malformed")
        if not isinstance(s.get("added"), str) or not DATE.match(s["added"]):
            errs.append(where + ": added")
        if not tags_ok(s.get("tags", [])):
            errs.append(where + ": tags")
        if root and f:
            b, why = read_under(root, f)
            info = png_info(b) if b is not None else None
            if info is None:
                errs.append(where + ": file " + why if b is None and not why.startswith("not found")
                            else where + ": file missing under root or not a PNG: " + f)
            else:
                for k, v in dict(info, bytes=len(b), sha256=hashlib.sha256(b).hexdigest()).items():
                    if s.get(k) != v:
                        errs.append(where + ": " + k + " is " + repr(s.get(k)) + ", file says " + repr(v))
        if len(errs) == bad and isinstance(s.get("id"), str):
            out[s["id"]] = s
        elif isinstance(s.get("id"), str) and ID.match(s["id"]):
            out.setdefault(s["id"], None)       # known id, broken sheet: a skit naming it is not also "unknown"
    return out


def check_skits(skits, sheets, errs, strict):
    """The skits list, against the sheets ({id: sheet or None}) of the same document."""
    L = LIMITS
    if not isinstance(skits, list) or len(skits) > L["maxSkits"]:
        errs.append("document: skits must be a list of at most " + str(L["maxSkits"]))
        return
    seen = set()
    for n, k in enumerate(skits):
        where = "skit " + str(n) + " (" + (label(k.get("id")) if isinstance(k, dict) else "?") + ")"
        if not isinstance(k, dict):
            errs.append(where + ": not an object")
            continue
        if strict:
            for x in k:
                if x not in SKIT_KEYS:
                    errs.append(where + ": unknown field " + key_text(x))
        if not isinstance(k.get("id"), str) or not ID.match(k["id"]):
            errs.append(where + ": id")
        elif k["id"] in seen:
            errs.append(where + ": duplicate id")
        else:
            seen.add(k["id"])
        if k.get("format") != 1 or isinstance(k.get("format"), bool):
            errs.append(where + ": format must be 1")
        if not text_ok(k.get("name"), 1, L["maxName"]):
            errs.append(where + ": name")
        if not text_ok(k.get("alt"), 1, L["maxAlt"]):
            errs.append(where + ": alt")
        for x in unsafe_strings(k, ""):
            errs.append(where + ": " + x + " holds <, >, /, \\ or an address (plain text only)")
        if k.get("direction") not in DIRECTIONS:
            errs.append(where + ": direction must be ltr, rtl or random")
        max_ms = k.get("maxMs")
        if not is_int(max_ms, 1, L["maxSkitMs"]):
            errs.append(where + ": maxMs missing or out of range (1 to " + str(L["maxSkitMs"]) + ")")
            max_ms = L["maxSkitMs"]
        if not tags_ok(k.get("tags", [])):
            errs.append(where + ": tags")
        actors = k.get("actors")
        if not isinstance(actors, list) or not 1 <= len(actors) <= L["maxActors"]:
            errs.append(where + ": actors must be a list of 1 to " + str(L["maxActors"]))
            continue
        ids = [a.get("id") for a in actors if isinstance(a, dict)]
        links, good = {}, True
        for m, a in enumerate(actors):
            aw = where + " actor " + str(m) + " (" + (label(a.get("id")) if isinstance(a, dict) else "?") + ")"
            if not isinstance(a, dict):
                errs.append(aw + ": not an object")
                good = False
                continue
            bad = len(errs)
            if strict:
                for x in a:
                    if x not in ACTOR_KEYS:
                        errs.append(aw + ": unknown field " + key_text(x))
            aid_ok = isinstance(a.get("id"), str) and bool(ID.match(a["id"])) and len(a["id"]) <= 32
            if not aid_ok:
                errs.append(aw + ": id")
            elif ids.count(a["id"]) > 1:
                errs.append(aw + ": duplicate actor id")
            if not isinstance(a.get("sheet"), str) or a["sheet"] not in sheets:
                errs.append(aw + ": sheet " + repr(a.get("sheet")) + " is not a sheet of this catalog")
            if not is_num(a.get("height"), L["minHeight"], L["maxHeight"]):
                errs.append(aw + ": height missing or out of range (" + str(L["minHeight"]) + " to " + str(L["maxHeight"]) + ")")
            for x, lo, hi in (("lift", 0, L["maxLift"]), ("z", 0, L["maxZ"]), ("x", L["minX"], L["maxX"]),
                              ("delay", 0, max_ms)):
                if x in a and not (is_int(a[x], lo, hi) if x in ("z", "delay") else is_num(a[x], lo, hi)):
                    errs.append(aw + ": " + x + " out of range (" + str(lo) + " to " + str(hi) + ")")
            if "follow" in a and "attach" in a:
                errs.append(aw + ": follow and attach do not go together")
            if "follow" in a:
                f = a["follow"]
                if not isinstance(f, dict) or (strict and set(f) - {"actor", "gap"}) or \
                        not is_num(f.get("gap"), 0, L["maxGap"]):
                    errs.append(aw + ": follow must be {\"actor\": id, \"gap\": 0 to " + str(L["maxGap"]) + "}")
                elif not isinstance(f.get("actor"), str) or f["actor"] not in ids or f["actor"] == a.get("id"):
                    errs.append(aw + ": follow must name another actor of this skit")
                elif aid_ok:
                    links[a["id"]] = f["actor"]
            if "attach" in a:
                t = a["attach"]
                ok = isinstance(t, dict) and not (strict and set(t) - {"actor", "dx", "dy", "at", "ms"}) and \
                    is_num(t.get("dx", 0), -L["maxOffset"], L["maxOffset"]) and \
                    is_num(t.get("dy", 0), -L["maxOffset"], L["maxOffset"]) and (("at" in t) != ("ms" in t)) and \
                    (is_num(t["at"], 0, 1) if "at" in t else is_int(t.get("ms"), 0, max_ms))
                if not ok:
                    errs.append(aw + ": attach must be {\"actor\": id, \"dx\", \"dy\" (-" + str(L["maxOffset"]) + " to " +
                                str(L["maxOffset"]) + "), and one of \"at\" (0 to 1) or \"ms\"}")
                elif not isinstance(t.get("actor"), str) or t["actor"] not in ids or t["actor"] == a.get("id"):
                    errs.append(aw + ": attach must name another actor of this skit")
                elif aid_ok:
                    links[a["id"]] = t["actor"]
            steps = a.get("steps")
            if not isinstance(steps, list) or len(steps) > L["maxSteps"] or (not steps and "follow" not in a):
                errs.append(aw + ": steps must be a list of up to " + str(L["maxSteps"]) + " (empty only for a follower)")
                steps = []
            for i, s in enumerate(steps):
                sw = aw + " step " + str(i)
                if not isinstance(s, dict) or not isinstance(s.get("do"), str) or s["do"] not in STEP_KEYS:
                    errs.append(sw + ": do must be move, hold, sheet or once")
                    continue
                need = STEP_KEYS[s["do"]]
                if set(s) != need and (strict or not need <= set(s)):
                    errs.append(sw + ": a " + s["do"] + " step has exactly " + ", ".join(sorted(need)))
                if s["do"] == "move" and not (is_num(s.get("from"), L["minX"], L["maxX"]) and
                                              is_num(s.get("to"), L["minX"], L["maxX"])):
                    errs.append(sw + ": from and to must be " + str(L["minX"]) + " to " + str(L["maxX"]))
                if s["do"] in ("move", "hold") and not is_int(s.get("ms"), 1, max_ms):
                    errs.append(sw + ": ms out of range (1 to " + str(max_ms) + ")")
                if s["do"] == "sheet" and (not isinstance(s.get("sheet"), str) or s["sheet"] not in sheets):
                    errs.append(sw + ": sheet " + repr(s.get("sheet")) + " is not a sheet of this catalog")
            if "follow" not in a and "attach" not in a and "x" not in a and \
                    not any(isinstance(s, dict) and s.get("do") == "move" for s in steps):
                errs.append(aw + ": an actor that never moves needs x (where it stands)")
            if len(errs) != bad:
                good = False
        for start in links:                     # follow and attach must not loop back
            at, path = start, [start]
            while at in links:
                at = links[at]
                if at in path:
                    errs.append(where + ": follow or attach goes round in a circle: " + " -> ".join(path + [at]))
                    good = False
                    break
                path.append(at)
            if not good:
                break
        if good:
            check_timing(where, k, actors, links, sheets, max_ms, errs)


def check_timing(where, k, actors, links, sheets, max_ms, errs):
    """Every actor must finish by maxMs. "once" lasts frames / fps of the sheet in use at that step."""
    by_id = dict((a["id"], a) for a in actors)
    memo = {}

    def own(a):
        sheet, total = a["sheet"], 0.0
        for s in a["steps"]:
            if s["do"] in ("move", "hold"):
                total += s["ms"]
            elif s["do"] == "sheet":
                sheet = s["sheet"]
            elif sheets.get(sheet):
                total += 1000.0 * sheets[sheet]["frames"] / sheets[sheet]["fps"]
        return total

    def span(aid):                              # (start, end) in ms from the skit's start
        if aid not in memo:
            a = by_id[aid]
            start = float(a.get("delay", 0))
            if "attach" in a:
                ps, pe = span(a["attach"]["actor"])
                t = a["attach"]
                start += ps + (t["ms"] if "ms" in t else t["at"] * (pe - ps))
            elif "follow" in a:
                ps, pe = span(a["follow"]["actor"])
                start += ps
                memo[aid] = (start, max(start + own(a), pe))
                return memo[aid]
            memo[aid] = (start, start + own(a))
        return memo[aid]

    for a in actors:
        end = span(a["id"])[1]
        if end > max_ms:
            errs.append(where + " actor " + a["id"] + ": ends at " + str(int(round(end))) + " ms, after maxMs " + str(max_ms))


def validate(doc, root=None, raw_len=0, strict=False):
    errs = []
    if raw_len > MAX_DOC:
        errs.append("document is over 262144 bytes")
    if not isinstance(doc, dict):
        return ["document is not an object"]
    for k in doc:
        if k not in DOC_KEYS:
            errs.append("document: unknown field " + key_text(k))
    if doc.get("format") != "weirdmode-catalog":
        errs.append("document: format must be weirdmode-catalog")
    if doc.get("version") != 1 or isinstance(doc.get("version"), bool):
        errs.append("document: version must be 1")
    if not isinstance(doc.get("name"), str) or not NAME.match(doc["name"]):
        errs.append("document: name")
    for k, hi in (("title", 80), ("credit", 120), ("license", 40)):
        if not text_ok(doc.get(k), 1, hi):
            errs.append("document: " + k)
    if not isinstance(doc.get("home"), str) or not re.match(r"^https://[^\s\"'<>]{1,192}$", doc["home"]):
        errs.append("document: home must be an https address")
    if not isinstance(doc.get("updated"), str) or not DATE.match(doc["updated"]):
        errs.append("document: updated")
    types = doc.get("types")
    if not isinstance(types, dict) or not types:
        errs.append("document: types must be a non-empty object")
        types = {}
    for k, v in types.items():
        if not TYPE.match(k) or not text_ok(v, 1, 32):
            errs.append("document: types entry " + repr(k))
    assets = doc.get("assets")
    if not isinstance(assets, list) or not (1 <= len(assets) <= MAX_ASSETS):
        return errs + ["document: assets must be a list of 1 to 500"]
    seen, last_added = set(), ""
    for n, a in enumerate(assets):
        where = "asset " + str(n) + " (" + (label(a.get("id")) if isinstance(a, dict) else "?") + ")"
        if not isinstance(a, dict):
            errs.append(where + ": not an object")
            continue
        for k in a:
            if k not in ASSET_KEYS:
                errs.append(where + ": unknown field " + key_text(k))
        if not isinstance(a.get("id"), str) or not ID.match(a["id"]):
            errs.append(where + ": id")
        elif a["id"] in seen:
            errs.append(where + ": duplicate id")
        else:
            seen.add(a["id"])
        if not isinstance(a.get("type"), str) or a.get("type") not in types:
            errs.append(where + ": type must be a key of types")
        if not text_ok(a.get("name"), 1, 60):
            errs.append(where + ": name")
        if not text_ok(a.get("alt"), 1, 200):
            errs.append(where + ": alt")
        if a.get("public") is not True:
            errs.append(where + ": public must be true")
        if not isinstance(a.get("added"), str) or not DATE.match(a["added"]):
            errs.append(where + ": added")
        else:
            last_added = max(last_added, a["added"])
        if not tags_ok(a.get("tags", [])):
            errs.append(where + ": tags")
        if a.get("on", "any") not in ("any", "light", "dark"):
            errs.append(where + ": on")
        if "months" in a:
            m = a["months"]
            if not isinstance(m, list) or not m or not all(is_int(x, 1, 12) for x in m) or len(set(m)) != len(m):
                errs.append(where + ": months")
        if "tile" in a and not isinstance(a["tile"], bool):
            errs.append(where + ": tile")
        check_file_fields(where, a, errs, root)
        if "crop" in a:
            c = a["crop"]
            ok = isinstance(c, list) and len(c) == 4 and all(is_int(x, 0, 4096) for x in c)
            cw, ch = a.get("width"), a.get("height")
            if not ok or (is_int(cw, 0, 4096) and is_int(ch, 0, 4096) and not (c[0] < c[2] <= cw and c[1] < c[3] <= ch)):
                errs.append(where + ": crop")
        if "dark" in a:
            d = a["dark"]
            if not isinstance(d, dict):
                errs.append(where + ": dark must be an object")
            else:
                for k in d:
                    if k not in DARK_KEYS:
                        errs.append(where + ": dark: unknown field " + key_text(k))
                if a.get("on", "any") == "dark":
                    errs.append(where + ": an asset with on=dark has no dark variant")
                check_file_fields(where + " dark", d, errs, root)
    if "sheets" in doc or "skits" in doc:
        check_limits(doc, errs, strict)
        known = check_sheets(doc.get("sheets", []), errs, root, strict)
        for s in known.values():
            if s is not None:
                last_added = max(last_added, s["added"])
        if "skits" in doc:
            check_skits(doc["skits"], known, errs, strict)
    elif "limits" in doc:
        errs.append("document: limits without sheets or skits")
    if last_added and doc.get("updated") != last_added:
        errs.append("document: updated must equal the latest added (" + last_added + ")")
    return errs


def no_duplicate_keys(pairs):
    keys = [k for k, _ in pairs]
    if len(set(keys)) != len(keys):
        raise ValueError("a key is given twice in one object")
    return dict(pairs)


def no_constant(name):
    raise ValueError("%s is not JSON" % name)


def main(argv):
    args, root, strict = list(argv[1:]), None, False
    if "--strict" in args:
        args.remove("--strict")
        strict = True
    if len(args) == 3 and args[1] == "--root":
        root = args[2]
        args = args[:1]
    if len(args) != 1:
        print(__doc__.strip().splitlines()[2].strip())
        return 2
    try:
        with open(args[0], "rb") as fh:
            raw = fh.read()
    except OSError as e:
        print("cannot read the document: %s" % (e.strerror or "unreadable"))
        return 1
    try:
        doc = json.loads(raw.decode("utf-8"), object_pairs_hook=no_duplicate_keys, parse_constant=no_constant)
    except Exception as e:
        print("not JSON: " + str(e))
        return 1
    errs = validate(doc, root, len(raw), strict)
    for e in errs:
        print(e)
    if not errs:
        counts = {}
        for a in doc["assets"]:
            counts[a["type"]] = counts.get(a["type"], 0) + 1
        extra = "".join(", " + str(len(doc[k])) + " " + k for k in ("sheets", "skits") if k in doc)
        print("valid: " + str(len(doc["assets"])) + " assets (" + ", ".join(k + " " + str(v) for k, v in counts.items()) + ")" + extra)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
