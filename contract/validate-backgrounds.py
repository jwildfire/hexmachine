#!/usr/bin/env python3
"""Reference validator for a Hex Machine backgrounds file, version 1 (backgrounds-v1.json).

    python3 -I validate-backgrounds.py BACKGROUNDS.json [--root DIR]

Checks the shape: the fixed head, the engine list, picture backgrounds (light and dark PNG files, fit, drift, an
optional second layer) and recipes (an engine from the document's own engine list, light and dark colors, speed,
density, an optional direction "down" or "up" for the fall engine only, an optional small pattern). With --root
it also opens every picture under DIR and re-measures it: PNG magic, only the chunks IHDR, PLTE, tRNS, IDAT and IEND, at most 1572864 bytes, and width, height, bytes and sha256
equal to what the file says. Without --root the picture files are not opened.
No picture file is named twice anywhere in the document. A file over 65536 bytes is not read.
contract/backgrounds-v1.schema.json describes the shape; this file is the oracle.
Standard library only. Exit 0 when valid, 1 when not (one line per problem), 2 on bad usage.
"""
import hashlib, json, os, re, struct, sys

FORMAT = "hexmachine-backgrounds"
ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}\Z")
NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}\Z")
TAG = re.compile(r"^[a-z0-9][a-z0-9-]{0,23}\Z")
ENGINE = re.compile(r"^[a-z][a-z-]{0,19}\Z")
DATE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\Z")
SHA = re.compile(r"^[0-9a-f]{64}\Z")
COLOR = re.compile(r"^#[0-9a-f]{6}\Z")
DIRECTIONS = ("down", "up")             # a recipe's optional direction; the fall engine only, and down when absent
FILE_DIR = "backgrounds"
FILE_NAME = re.compile(r"^[a-z0-9][a-z0-9._-]{0,59}\.png\Z")
CTRL = re.compile(r"[\x00-\x1f\x7f]")
UNSAFE = re.compile("[<>\\\\/@\uff20]|://")  # no HTML, path, address or email (nor the full-width at sign) in name, alt,
                                          # title, credit or license
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
PNG_CHUNKS = (b"IHDR", b"PLTE", b"tRNS", b"IDAT", b"IEND")
MAX_DOC = 65536
MAX_BYTES = 1572864
MAX_PICTURES = 64
MAX_RECIPES = 128
MAX_ENGINES = 12
MAX_TAGS = 8
MAX_SIDE = 2048                         # any picture, before the tighter limit of its fit
MAX_DRIFT = 60
FITS = {"tile": (512, 512), "cover": (1280, 720)}      # largest width and height for each fit
COLORS_MIN, COLORS_MAX = 2, 8
PATTERN_MAX = 16
TRAPS = {"constructor", "prototype", "tostring", "tolocalestring", "valueof", "hasownproperty", "isprototypeof",
         "propertyisenumerable", "__proto__", "__definegetter__", "__definesetter__", "__lookupgetter__",
         "__lookupsetter__", "tojson", "then"}
# Keys, in the one order they appear in (a key that is present must come in this order).
DOC_KEYS = ("format", "version", "name", "title", "home", "updated", "credit", "license", "engines", "pictures",
            "recipes")
PICTURE_KEYS = ("id", "name", "alt", "fit", "light", "dark", "drift", "layer", "tags", "months", "added")
PICTURE_REQUIRED = ("id", "name", "alt", "fit", "light", "dark", "tags", "added")
LAYER_KEYS = ("light", "dark", "drift")
FILE_KEYS = ("file", "width", "height", "bytes", "sha256")
DRIFT_KEYS = ("x", "y")
RECIPE_KEYS = ("id", "name", "alt", "engine", "light", "dark", "speed", "density", "direction", "pattern",
               "tags", "months", "added")
RECIPE_REQUIRED = ("id", "name", "alt", "engine", "light", "dark", "speed", "density", "tags", "added")


def id_ok(v):
    return isinstance(v, str) and bool(ID.match(v)) and v not in TRAPS


def text_ok(s, lo, hi):
    return isinstance(s, str) and lo <= len(s) <= hi and not CTRL.search(s) and not UNSAFE.search(s)


def is_int(v, lo, hi):
    return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi


def path_ok(p):
    """backgrounds/, then a bare PNG name (no second folder, no "..", no backslash, nothing but .png)."""
    if not isinstance(p, str) or "\\" in p:
        return False
    segs = p.split("/")
    return len(segs) == 2 and segs[0] == FILE_DIR and bool(FILE_NAME.match(segs[1])) and ".." not in segs[1]


def png_measure(b):
    """(fields, problem): the measured width, height, bytes and sha256 of PNG bytes, or None and why not."""
    if len(b) > MAX_BYTES:
        return None, "is %d bytes, over %d" % (len(b), MAX_BYTES)
    if b[:8] != PNG_MAGIC or b[12:16] != b"IHDR" or len(b) < 33:
        return None, "is not a PNG inside"
    i, seen = 8, []
    while i < len(b):
        if i + 12 > len(b):
            return None, "has a broken chunk"
        n = struct.unpack(">I", b[i:i + 4])[0]
        kind = b[i + 4:i + 8]
        if kind not in PNG_CHUNKS:
            return None, "has a %r chunk (only IHDR, PLTE, tRNS, IDAT and IEND)" % kind.decode("latin-1")
        seen.append(kind)
        i += 12 + n
        if kind == b"IEND":
            break
    if i != len(b) or not seen or seen[-1] != b"IEND":
        return None, "does not end with IEND"
    w, h = struct.unpack(">II", b[16:24])
    return {"width": w, "height": h, "bytes": len(b), "sha256": hashlib.sha256(b).hexdigest()}, None


def read_png(root, rel):
    """(fields, problem) for rel under root, refusing a symbolic link or a path that leaves root."""
    full = os.path.join(root, *rel.split("/"))
    want = os.path.join(os.path.realpath(root), *rel.split("/"))
    if not os.path.isfile(full):
        return None, "not found"
    if os.path.realpath(full) != want:
        return None, "is a symbolic link"
    with open(full, "rb") as f:
        return png_measure(f.read())


def keys_in_order(where, d, order, required, errs):
    for k in d:
        if k not in order:
            errs.append("%s: unknown field %s" % (where, k))
    for k in required:
        if k not in d:
            errs.append("%s: %s is missing" % (where, k))
    known = [k for k in d if k in order]
    if known != [k for k in order if k in d]:
        errs.append("%s: fields are not in the fixed order (%s)" % (where, ", ".join(order)))


def check_drift(where, d, errs):
    if not isinstance(d, dict):
        errs.append(where + ": drift must be {\"x\": ..., \"y\": ...}")
        return
    keys_in_order(where + " drift", d, DRIFT_KEYS, DRIFT_KEYS, errs)
    if not (is_int(d.get("x"), -MAX_DRIFT, MAX_DRIFT) and is_int(d.get("y"), -MAX_DRIFT, MAX_DRIFT)):
        errs.append(where + ": drift x and y must be whole numbers, %d to %d pixels a second" % (-MAX_DRIFT, MAX_DRIFT))
    elif d["x"] == 0 and d["y"] == 0:
        errs.append(where + ": drift of 0, 0 (leave drift out instead)")


def check_file(where, f, fit, root, errs, files):
    """One {file, width, height, bytes, sha256}. Returns (width, height) or None. files: names seen so far."""
    if not isinstance(f, dict):
        errs.append(where + ": must be {file, width, height, bytes, sha256}")
        return None
    keys_in_order(where, f, FILE_KEYS, FILE_KEYS, errs)
    ok = True
    if not path_ok(f.get("file")):
        errs.append(where + ": file must be backgrounds/ and a bare lower case .png name: %r" % (f.get("file"),))
        ok = False
    elif f["file"] in files:
        errs.append(where + ": %s is already named by %s (each picture file once in the whole file)"
                    % (f["file"], files[f["file"]]))
    else:
        files[f["file"]] = where
    mw, mh = FITS.get(fit, (MAX_SIDE, MAX_SIDE))
    w, h = f.get("width"), f.get("height")
    if not (is_int(w, 1, mw) and is_int(h, 1, mh)):
        errs.append(where + ": width and height must be whole numbers, at most %dx%d for %s" % (mw, mh, fit))
        ok = False
    if not is_int(f.get("bytes"), 1, MAX_BYTES):
        errs.append(where + ": bytes must be 1 to %d" % MAX_BYTES)
    if not isinstance(f.get("sha256"), str) or not SHA.match(f["sha256"]):
        errs.append(where + ": sha256 must be 64 lower case hex digits")
    if root is not None and path_ok(f.get("file")):
        got, why = read_png(root, f["file"])
        if got is None:
            errs.append("%s: %s %s" % (where, f["file"], why))
        else:
            for k in ("width", "height", "bytes", "sha256"):
                if f.get(k) != got[k]:
                    errs.append("%s: %s is %r in the file, %r here" % (where, k, got[k], f.get(k)))
    return (w, h) if ok else None


def check_pair(where, d, fit, root, errs, files):
    """light and dark of a picture or its layer; they must be the same size."""
    a = check_file(where + " light", d.get("light"), fit, root, errs, files) if "light" in d else None
    b = check_file(where + " dark", d.get("dark"), fit, root, errs, files) if "dark" in d else None
    if a and b and a != b:
        errs.append(where + ": light and dark must be the same size")
    return a or b


def check_common(where, e, errs):
    if not text_ok(e.get("name"), 1, 40):
        errs.append(where + ": name must be plain text, 1 to 40 characters")
    if not text_ok(e.get("alt"), 1, 120):
        errs.append(where + ": alt must be plain text, 1 to 120 characters")
    tags = e.get("tags")
    if not isinstance(tags, list) or len(tags) > MAX_TAGS or len(set(map(repr, tags))) != len(tags) or \
            not all(isinstance(t, str) and TAG.match(t) for t in tags):
        errs.append(where + ": tags must be a list of up to %d different tags (lower case, digits, dashes)" % MAX_TAGS)
    if "months" in e:
        m = e["months"]
        if not isinstance(m, list) or not m or not all(is_int(x, 1, 12) for x in m) or m != sorted(set(m)):
            errs.append(where + ": months must be a sorted list of different months, 1 to 12")
    if not isinstance(e.get("added"), str) or not DATE.match(e["added"]):
        errs.append(where + ": added must be a date, YYYY-MM-DD")


def check_picture(where, e, root, errs, files):
    keys_in_order(where, e, PICTURE_KEYS, PICTURE_REQUIRED, errs)
    check_common(where, e, errs)
    fit = e.get("fit")
    if not isinstance(fit, str) or fit not in FITS:      # a list or object is not hashable: check the type first
        errs.append(where + ": fit must be tile or cover")
        if not isinstance(fit, str):
            fit = None
    size = check_pair(where, e, fit, root, errs, files)
    if "drift" in e:
        check_drift(where, e["drift"], errs)
    if "layer" in e:
        lay = e["layer"]
        if not isinstance(lay, dict):
            errs.append(where + ": layer must be {light, dark, drift}")
            return
        keys_in_order(where + " layer", lay, LAYER_KEYS, ("light", "dark"), errs)
        lsize = check_pair(where + " layer", lay, fit, root, errs, files)
        if fit == "cover" and size and lsize and size != lsize:
            errs.append(where + ": a cover's layer must be the size of the cover")
        if "drift" in lay:
            check_drift(where + " layer", lay["drift"], errs)


def check_colors(where, d, errs):
    if not isinstance(d, dict) or list(d) != ["colors"]:
        errs.append(where + ": must be {\"colors\": [...]}")
        return None
    c = d["colors"]
    if not isinstance(c, list) or not COLORS_MIN <= len(c) <= COLORS_MAX or \
            not all(isinstance(x, str) and COLOR.match(x) for x in c):
        errs.append(where + ": colors must be %d to %d lower case #rrggbb" % (COLORS_MIN, COLORS_MAX))
        return None
    return len(c)


def check_recipe(where, e, engines, errs):
    keys_in_order(where, e, RECIPE_KEYS, RECIPE_REQUIRED, errs)
    check_common(where, e, errs)
    if e.get("engine") not in engines:
        errs.append(where + ": engine %r is not in the document's engines" % (e.get("engine"),))
    nl = check_colors(where + " light", e.get("light"), errs)
    nd = check_colors(where + " dark", e.get("dark"), errs)
    if nl and nd and nl != nd:
        errs.append(where + ": light and dark must have the same number of colors")
    for k in ("speed", "density"):
        if not is_int(e.get(k), 0, 10):
            errs.append(where + ": %s must be a whole number, 0 to 10" % k)
    if "direction" in e:
        if e.get("engine") != "fall":
            errs.append(where + ": direction is only for the fall engine")
        elif not isinstance(e["direction"], str) or e["direction"] not in DIRECTIONS:
            errs.append(where + ": direction must be \"down\" or \"up\"")
    if "pattern" in e:
        pat, n = e["pattern"], min(nl or COLORS_MAX, nd or COLORS_MAX)
        if not isinstance(pat, list) or not 1 <= len(pat) <= PATTERN_MAX or \
                not all(isinstance(r, str) and 1 <= len(r) <= PATTERN_MAX for r in pat):
            errs.append(where + ": pattern must be 1 to %d rows of 1 to %d characters" % (PATTERN_MAX, PATTERN_MAX))
        elif len(set(len(r) for r in pat)) != 1:
            errs.append(where + ": pattern rows must all be the same length")
        else:
            allowed = "." + "".join(str(i) for i in range(n))
            bad = sorted(set(ch for r in pat for ch in r if ch not in allowed))
            if bad:
                errs.append(where + ": pattern may hold only . and digits below %d (the color count): %r"
                            % (n, "".join(bad)))


def validate(doc, root=None, raw_len=0):
    """Problems with doc (a backgrounds document). root: the folder its pictures sit in (None: not opened)."""
    errs = []
    if raw_len > MAX_DOC:
        errs.append("document is over %d bytes" % MAX_DOC)
    if not isinstance(doc, dict):
        return errs + ["document is not an object"]
    if list(doc) != [k for k in DOC_KEYS if k in doc] or set(doc) != set(DOC_KEYS):
        for k in doc:
            if k not in DOC_KEYS:
                errs.append("document: unknown field " + str(k))
        for k in DOC_KEYS:
            if k not in doc:
                errs.append("document: %s is missing" % k)
        if set(doc) == set(DOC_KEYS):
            errs.append("document: fields are not in the fixed order (%s)" % ", ".join(DOC_KEYS))
    if doc.get("format") != FORMAT:
        errs.append("document: format must be " + FORMAT)
    if doc.get("version") != 1 or isinstance(doc.get("version"), bool):
        errs.append("document: version must be 1")
    if not isinstance(doc.get("name"), str) or not NAME.match(doc["name"]):
        errs.append("document: name")
    for k, hi in (("title", 80), ("credit", 120), ("license", 40)):
        if not text_ok(doc.get(k), 1, hi):
            errs.append("document: " + k)
    if not isinstance(doc.get("home"), str) or not re.match("^https://[^\\s\"'<>@\uff20\\\\]{1,192}\\Z", doc["home"]):
        errs.append("document: home must be an https address")
    if not isinstance(doc.get("updated"), str) or not DATE.match(doc["updated"]):
        errs.append("document: updated")
    engines = doc.get("engines")
    if not isinstance(engines, list) or not 1 <= len(engines) <= MAX_ENGINES or len(set(map(repr, engines))) != len(engines) \
            or not all(isinstance(x, str) and ENGINE.match(x) and x not in TRAPS for x in engines):
        errs.append("document: engines must be 1 to %d different words of 1 to 20 lower case letters and dashes"
                    % MAX_ENGINES)
        engines = [x for x in engines if isinstance(x, str) and ENGINE.match(x)] if isinstance(engines, list) else []
    root = None if root is None else os.path.abspath(root)
    seen, files = set(), {}
    for kind, cap in (("pictures", MAX_PICTURES), ("recipes", MAX_RECIPES)):
        lst = doc.get(kind)
        if not isinstance(lst, list) or len(lst) > cap:
            errs.append("document: %s must be a list of at most %d" % (kind, cap))
            continue
        for i, e in enumerate(lst):
            where = "%s[%d]" % (kind, i)
            if not isinstance(e, dict):
                errs.append(where + ": not an object")
                continue
            if not id_ok(e.get("id")):
                errs.append(where + ": id must be lower case letters, digits and dashes (64 at most), not an object-key name")
            else:
                where = "%s %s" % (kind[:-1], e["id"])
                if e["id"] in seen:
                    errs.append(where + ": id used twice (pictures and recipes share one set of ids)")
                seen.add(e["id"])
            if kind == "pictures":
                check_picture(where, e, root, errs, files)
            else:
                check_recipe(where, e, engines, errs)
    return errs


def no_duplicate_keys(pairs):
    keys = [k for k, _ in pairs]
    if len(set(keys)) != len(keys):
        raise ValueError("a key is given twice in one object")
    return dict(pairs)


def no_constant(name):
    raise ValueError("%s is not JSON" % name)


def loads(raw):
    """The document in raw (bytes): refuses a key given twice, NaN and Infinity."""
    return json.loads(raw.decode("utf-8"), object_pairs_hook=no_duplicate_keys, parse_constant=no_constant)


def main(argv):
    args = list(argv[1:])
    root = None
    if "--root" in args:
        i = args.index("--root")
        if i + 1 >= len(args):
            print(__doc__.strip().splitlines()[2].strip())
            return 2
        root = args[i + 1]
        del args[i:i + 2]
    if len(args) != 1:
        print(__doc__.strip().splitlines()[2].strip())
        return 2
    try:
        with open(args[0], "rb") as f:
            raw = f.read(MAX_DOC + 1)
    except OSError as e:
        print("cannot read the document: %s" % (e.strerror or "unreadable"))
        return 1
    if len(raw) > MAX_DOC:
        print("document is over %d bytes; not read" % MAX_DOC)
        return 1
    try:
        doc = loads(raw)
    except Exception as e:
        print("not JSON: " + str(e))
        return 1
    errs = validate(doc, root, len(raw))
    for e in errs:
        print(e)
    if not errs:
        print("valid: %d engines, %d pictures, %d recipes, %d bytes%s" % (
            len(doc["engines"]), len(doc["pictures"]), len(doc["recipes"]), len(raw),
            "" if root is not None else " (pictures not opened; give --root to check them)"))
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
