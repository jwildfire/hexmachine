#!/usr/bin/env python3
"""Reference validator for a Hex Machine frames index, version 1 (frames-v1.json), and the frame files it lists.

    python3 -I validate-frames.py FRAMES.json [--root FOLDER]

FOLDER (default: the folder holding FRAMES.json) holds the catalog the index names, the skits/ folder with the
frame files, and the pictures. With --root every picture must be there and is measured; without it a missing
picture is read at the size the catalog gives (for the made-up fixture, which ships no pictures).
contract/frames-v1.schema.json describes the shape; this file is the oracle.
Standard library only. Exit 0 when valid, 1 when not (one line per problem), 2 on bad usage.
"""
import hashlib, json, os, re, struct, sys

FORMAT = "hexmachine-frames"
NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
DATE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$")
SHA = re.compile(r"^[0-9a-f]{64}$")
JSON_NAME = re.compile(r"^[a-z0-9][a-z0-9._-]{0,59}\.json\Z")
PNG_NAME = re.compile(r"^[a-z0-9][a-z0-9._-]{0,59}\.png\Z")
FRAME_FILE = re.compile(r"^[a-z0-9][a-z0-9._-]*\.frames\.json\Z")
TAG_NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
CTRL = re.compile(r"[\x00-\x1f\x7f]")
UNSAFE = re.compile(r"[<>\\/@]|://")
# No string anywhere (keys included) may hold a slash, backslash, colon, tilde or a home-folder name.
# Two exceptions, stated here and nowhere else: the index's "home" value (an https address, the rule
# validate-characters.py uses) and each index entry's "file" value (FILE_PATH below).
BANNED = re.compile(r"[/\\:~]|users", re.I)
FILE_PATH = re.compile(r"^skits/[a-z0-9][a-z0-9._-]{0,59}\.frames\.json\Z")
HOME = re.compile(r"^https://[^\s\"'<>@]{1,192}$")
MAX_DOC = 65536
MAX_PATH = 64
DOC_KEYS = ("format", "version", "name", "title", "home", "updated", "credit", "license", "catalog", "frames")
ENTRY_KEYS = ("sheet", "file", "bytes", "sha256")
FILE_KEYS = ("frames", "meta")
FRAME_KEYS = ("filename", "frame", "rotated", "trimmed", "spriteSourceSize", "sourceSize", "duration")
META_KEYS = ("image", "size", "frameTags")
TAG_KEYS = ("name", "from", "to", "direction")
DIRECTIONS = ("forward", "reverse", "pingpong", "pingpong_reverse")
MAX_DURATION = 60000


def is_int(v, lo, hi):
    return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi


def text_ok(s, lo, hi):
    return isinstance(s, str) and lo <= len(s) <= hi and not CTRL.search(s) and not UNSAFE.search(s)


def no_duplicate_keys(pairs):
    keys = [k for k, _ in pairs]
    if len(set(keys)) != len(keys):
        raise ValueError("a key is given twice in one object")
    return dict(pairs)


def no_constants(name):
    raise ValueError("not a JSON number: " + name)


def parse(raw):
    return json.loads(raw.decode("utf-8"), object_pairs_hook=no_duplicate_keys, parse_constant=no_constants)


def strings(v, path):
    """(path, string) for every string under v, keys included."""
    if isinstance(v, str):
        yield path, v
    elif isinstance(v, dict):
        for k, x in v.items():
            yield path + "{key}", k
            yield from strings(x, (path + "." if path else "") + str(k))
    elif isinstance(v, list):
        for i, x in enumerate(v):
            yield from strings(x, path + "[" + str(i) + "]")


def banned_strings(where, v, errs, skip=()):
    for path, s in strings(v, ""):
        if path in skip:
            continue
        if BANNED.search(s) or CTRL.search(s):
            errs.append("%s: %s holds a slash, backslash, colon, tilde, home-folder name or control character" % (
                where, path or "a key"))


def exact(where, o, keys, errs, optional=()):
    """True when o is an object with exactly these keys (and maybe the optional ones)."""
    if not isinstance(o, dict):
        errs.append(where + ": not an object")
        return False
    ok = True
    for k in o:
        if k not in keys and k not in optional:
            errs.append(where + ": unknown field " + str(k))
            ok = False
    for k in keys:
        if k not in o:
            errs.append(where + ": " + k + " is missing")
            ok = False
    return ok


def rect(where, r, errs, keys=("x", "y", "w", "h")):
    if not exact(where, r, keys, errs):
        return None
    if not all(is_int(r[k], 0, 65535) for k in keys):
        errs.append(where + ": whole numbers, 0 to 65535")
        return None
    return r


def png_size(data):
    if data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        return None
    return struct.unpack(">II", data[16:24])


def check_frame_file(where, doc, sheet, pw, ph, errs):
    banned_strings(where, doc, errs)
    if not exact(where, doc, FILE_KEYS, errs):
        return
    cw, ch, n = sheet.get("cellWidth"), sheet.get("cellHeight"), sheet.get("frames")
    if not (is_int(cw, 1, 4096) and is_int(ch, 1, 4096) and is_int(n, 1, 1024)):
        errs.append(where + ": the catalog's cell size or frame count is not usable")
        return
    cols = pw // cw
    frames = doc["frames"]
    if not isinstance(frames, list):
        errs.append(where + ": frames must be a list")
        return
    if len(frames) != n:
        errs.append(where + ": %d frames but the catalog says %d" % (len(frames), n))
    want = int(round(1000.0 / sheet["fps"])) if isinstance(sheet.get("fps"), (int, float)) and sheet["fps"] > 0 else None
    for i, f in enumerate(frames):
        w = "%s frame %d" % (where, i)
        if not exact(w, f, FRAME_KEYS, errs):
            continue
        if not text_ok(f["filename"], 1, 80):
            errs.append(w + ": filename must be plain text, 1 to 80 characters")
        if f["rotated"] is not False or f["trimmed"] is not False:
            errs.append(w + ": rotated and trimmed must be false")
        r = rect(w + " frame", f["frame"], errs)
        if r:
            if r["x"] + r["w"] > pw or r["y"] + r["h"] > ph:
                errs.append(w + ": frame rectangle is outside the picture (%dx%d)" % (pw, ph))
            if cols and i < n and (r["x"], r["y"], r["w"], r["h"]) != (i % cols * cw, i // cols * ch, cw, ch):
                errs.append(w + ": frame rectangle is not the catalog's cell %d" % i)
        s = rect(w + " spriteSourceSize", f["spriteSourceSize"], errs)
        if s and (s["x"], s["y"], s["w"], s["h"]) != (0, 0, cw, ch):
            errs.append(w + ": spriteSourceSize must be the whole cell")
        z = rect(w + " sourceSize", f["sourceSize"], errs, ("w", "h"))
        if z and (z["w"], z["h"]) != (cw, ch):
            errs.append(w + ": sourceSize must be the cell size")
        d = f["duration"]
        if not is_int(d, 1, MAX_DURATION):
            errs.append(w + ": duration must be a positive whole number of milliseconds")
        elif want is not None and d != want:
            errs.append(w + ": duration %d is not the catalog's %d" % (d, want))
    m = doc["meta"]
    if not exact(where + " meta", m, META_KEYS, errs, ("slices",)):
        return
    mw = where + " meta"
    img = m["image"]
    if not isinstance(img, str) or not PNG_NAME.match(img):
        errs.append(mw + ": image must be a bare .png file name, no folder")
    elif img != str(sheet.get("file", "")).split("/")[-1]:
        errs.append(mw + ": image is not the sheet's picture")
    sz = rect(mw + " size", m["size"], errs, ("w", "h"))
    if sz and (sz["w"], sz["h"]) != (pw, ph):
        errs.append(mw + ": size is not the picture's size")
    tags = m["frameTags"]
    if not isinstance(tags, list) or not 1 <= len(tags) <= 64:
        errs.append(mw + ": frameTags must be a list of 1 to 64")
    else:
        for i, t in enumerate(tags):
            w = "%s tag %d" % (mw, i)
            if not exact(w, t, TAG_KEYS, errs):
                continue
            if not (isinstance(t["name"], str) and TAG_NAME.match(t["name"])):
                errs.append(w + ": name must be lower case letters, digits and dashes")
            if not (is_int(t["from"], 0, n - 1) and is_int(t["to"], 0, n - 1) and t["from"] <= t["to"]):
                errs.append(w + ": from and to must be frame numbers in range, from first")
            if t["direction"] not in DIRECTIONS:
                errs.append(w + ": direction")
    if "slices" in m:
        sl = m["slices"]
        if not isinstance(sl, list) or not 1 <= len(sl) <= 16:
            errs.append(mw + ": slices must be a list of 1 to 16")
            return
        for i, s in enumerate(sl):
            w = "%s slice %d" % (mw, i)
            if not exact(w, s, ("name", "keys"), errs):
                continue
            if not (isinstance(s["name"], str) and TAG_NAME.match(s["name"])):
                errs.append(w + ": name must be lower case letters, digits and dashes")
            if not isinstance(s["keys"], list) or not 1 <= len(s["keys"]) <= n:
                errs.append(w + ": keys must be a list of 1 to the frame count")
                continue
            for j, k in enumerate(s["keys"]):
                kw = "%s key %d" % (w, j)
                if not exact(kw, k, ("frame", "bounds"), errs):
                    continue
                if not is_int(k["frame"], 0, n - 1):
                    errs.append(kw + ": frame out of range")
                b = rect(kw + " bounds", k["bounds"], errs)
                if b and not (b["w"] >= 1 and b["h"] >= 1 and b["x"] + b["w"] <= cw and b["y"] + b["h"] <= ch):
                    errs.append(kw + ": bounds are outside the cell")


def validate(doc, root, raw_len=0, strict=True):
    """Problems with doc (a frames index) read against the files under root."""
    errs = []
    if raw_len > MAX_DOC:
        errs.append("document is over %d bytes" % MAX_DOC)
    if not exact("document", doc, DOC_KEYS, errs):
        return errs
    if doc["format"] != FORMAT:
        errs.append("document: format must be " + FORMAT)
    if not is_int(doc["version"], 1, 1) or doc["version"] != 1:
        errs.append("document: version must be 1")
    if not isinstance(doc["name"], str) or not NAME.match(doc["name"]):
        errs.append("document: name")
    for k, hi in (("title", 80), ("credit", 120), ("license", 40)):
        if not text_ok(doc[k], 1, hi):
            errs.append("document: " + k)
    if not isinstance(doc["home"], str) or not HOME.match(doc["home"]):
        errs.append("document: home must be an https address")
    if not isinstance(doc["updated"], str) or not DATE.match(doc["updated"]):
        errs.append("document: updated")
    banned_strings("document", dict((k, v) for k, v in doc.items() if k != "home"), errs,
                   skip=["frames[%d].file" % i for i in range(len(doc["frames"]) if isinstance(doc["frames"], list) else 0)])
    cref = doc["catalog"]
    cat = None
    if not exact("document: catalog", cref, ("file", "sha256"), errs):
        return errs
    if not (isinstance(cref["file"], str) and JSON_NAME.match(cref["file"]) and isinstance(cref["sha256"], str)
            and SHA.match(cref["sha256"])):
        errs.append("document: catalog must be {\"file\": a bare .json name, \"sha256\": 64 hex digits}")
        return errs
    try:
        with open(os.path.join(root, cref["file"]), "rb") as f:
            craw = f.read()
        cat = parse(craw)
    except (OSError, ValueError) as e:
        errs.append("catalog: cannot read: %s" % e)
        return errs
    if hashlib.sha256(craw).hexdigest() != cref["sha256"]:
        errs.append("document: catalog.sha256 is not the catalog's")
    if not isinstance(cat, dict) or cat.get("format") != "weirdmode-catalog" or not isinstance(cat.get("sheets"), list):
        errs.append("catalog: not a weirdmode catalog")
        return errs
    sheets = dict((s["id"], s) for s in cat["sheets"] if isinstance(s, dict) and isinstance(s.get("id"), str))
    entries = doc["frames"]
    if not isinstance(entries, list):
        errs.append("document: frames must be a list")
        return errs
    seen, files = set(), set()
    for i, e in enumerate(entries):
        where = "frames[%d]" % i
        if not exact(where, e, ENTRY_KEYS, errs):
            continue
        sid = e["sheet"]
        if not isinstance(sid, str) or sid not in sheets:
            errs.append(where + ": sheet %r is not in the catalog" % (sid,))
            continue
        where = "frames %s" % sid
        if sid in seen:
            errs.append(where + ": listed twice")
            continue
        seen.add(sid)
        sheet = sheets[sid]
        path = e["file"]
        if isinstance(path, str) and path in files:
            errs.append(where + ": file %r is named by another entry" % (path,))
            continue
        if isinstance(path, str):          # a list or object is not hashable: add only a string
            files.add(path)
        pic = str(sheet.get("file", ""))
        if not (len(pic) <= MAX_PATH and pic.startswith("skits/") and PNG_NAME.match(pic[6:])):
            errs.append(where + ": the catalog's picture for this sheet is not skits/ and a bare .png name")
            continue
        if os.path.islink(os.path.join(root, "skits")) or os.path.islink(os.path.join(root, *pic.split("/"))):
            errs.append(where + ": skits or the picture is a symbolic link")
            continue
        if not (isinstance(path, str) and len(path) <= MAX_PATH and FILE_PATH.match(path)
                and FRAME_FILE.match(path[6:]) and ".." not in path):
            errs.append(where + ": file must be skits/ and a bare name ending .frames.json, 64 characters at most")
            continue
        if pic.startswith("skits/") and path != pic[:-4] + ".frames.json":
            errs.append(where + ": file is not the picture's name plus .frames.json")
        if not is_int(e["bytes"], 0, MAX_DOC) or not (isinstance(e["sha256"], str) and SHA.match(e["sha256"])):
            errs.append(where + ": bytes and sha256")
            continue
        if os.path.islink(os.path.join(root, *path.split("/"))):
            errs.append(where + ": %s is a symbolic link" % path)
            continue
        try:
            with open(os.path.join(root, *path.split("/")), "rb") as f:
                raw = f.read()
        except OSError as ex:
            errs.append(where + ": cannot read %s: %s" % (path, ex.strerror))
            continue
        if len(raw) > MAX_DOC:
            errs.append(where + ": file is over %d bytes" % MAX_DOC)
        if len(raw) != e["bytes"]:
            errs.append(where + ": bytes is %d, the file is %d" % (e["bytes"], len(raw)))
        if hashlib.sha256(raw).hexdigest() != e["sha256"]:
            errs.append(where + ": sha256 is not the file's")
        try:
            fdoc = parse(raw)
        except ValueError as ex:
            errs.append(where + ": not JSON: %s" % ex)
            continue
        pw, ph = sheet.get("width"), sheet.get("height")
        ppath = os.path.join(root, *pic.split("/"))
        if os.path.isfile(ppath):
            with open(ppath, "rb") as f:
                size = png_size(f.read(32))
            if size is None:
                errs.append(where + ": the picture is not a PNG")
                continue
            if size != (pw, ph):
                errs.append(where + ": the picture is %dx%d, the catalog says %sx%s" % (size + (pw, ph)))
            pw, ph = size
        elif strict:
            errs.append(where + ": picture %s is not there" % pic)
            continue
        if not (is_int(pw, 1, 65535) and is_int(ph, 1, 65535)):
            errs.append(where + ": no usable picture size")
            continue
        check_frame_file(where, fdoc, sheet, pw, ph, errs)
    for sid in sheets:
        if sid not in seen:
            errs.append("catalog sheet %s has no entry" % sid)
    return errs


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
    strict = root is not None
    if root is None:
        root = os.path.dirname(os.path.abspath(args[0]))
    try:
        with open(args[0], "rb") as f:
            raw = f.read()
        doc = parse(raw)
    except (OSError, ValueError) as e:
        print("not JSON: " + str(e))
        return 1
    errs = validate(doc, root, len(raw), strict)
    for e in errs:
        print(e)
    if not errs:
        print("valid: %d frame files, %d frames" % (len(doc["frames"]), sum(
            len(parse(open(os.path.join(root, *x["file"].split("/")), "rb").read())["frames"]) for x in doc["frames"])))
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
