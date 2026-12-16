#!/usr/bin/env python3
"""Reference validator for a Hex Machine characters file, version 1 (characters-v1.json).

    python3 -I validate-characters.py CHARACTERS.json CATALOG.json

Checks the characters file against the catalog it was built with (a weirdmode catalog, version 1):
the catalog's sha256, every sheet and asset id a clip names, the file's own state list, the plain-look rule,
id rules, then-targets, feet inside the picture, the cast map, and that every sheet and every character
picture in the catalog is classified. It never opens a picture: everything it needs is in the two files.
contract/characters-v1.schema.json describes the shape; this file is the oracle.
Standard library only. Exit 0 when valid, 1 when not (one line per problem), 2 on bad usage.
"""
import hashlib, json, re, sys

FORMAT = "hexmachine-characters"
ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
DATE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$")
SHA = re.compile(r"^[0-9a-f]{64}$")
JSON_NAME = re.compile(r"^[a-z0-9][a-z0-9._-]{0,59}\.json\Z")
CTRL = re.compile(r"[\x00-\x1f\x7f]")
UNSAFE = re.compile(r"[<>\\/@]|://")    # no HTML, path, address or email in any text (home aside)
MAX_DOC = 65536
MAX_CLIPS = 128
MAX_CAST = 16

# The shared list of state names this folder builds with. "walk" means the same for the cat and the frog. The build
# refuses a state that is not here and writes this list, in this order, as the file's "states". A reader (and this
# validator) takes the file's own "states" as the authority (weirdmode 0.16.1): 1 to MAX_STATES words, each a NAME,
# none twice, no trap word; order does not matter. Add a name here at the end, then use it.
MAX_STATES = 64
STATES = (
    "sit", "stand", "wave", "cheer", "loaf", "sleep", "peek", "jump",          # poses
    "walk", "run", "march", "cast", "fish", "look-up", "lift",                # Orange's sheets
    "face",                                                                   # faces: the look is the face
    "roll", "hover", "beam", "shine", "leap",                                 # props
    "rise", "light", "glow", "topple", "sink",                                # scene pieces
    "pounce", "type",                                                         # v0.3, appended (the order is stable)
    "dance",
    "reach",                                                                  # v0.7, appended
)
PLAYS = ("still", "loop", "once")
SCALES = ("small", "large")
FACES = ("right", "left")
CAST_KINDS = ("assets", "skits", "sheets")
# Object-key traps: an id that is also a name every JavaScript object already has. Lower case only, because ids
# are lower case; the ones with underscores fail the id pattern anyway and are listed to be plain about it.
TRAPS = {"constructor", "prototype", "tostring", "tolocalestring", "valueof", "hasownproperty", "isprototypeof",
         "propertyisenumerable", "__proto__", "__definegetter__", "__definesetter__", "__lookupgetter__",
         "__lookupsetter__", "toJSON".lower(), "then"}
DOC_KEYS = ("format", "version", "name", "title", "home", "updated", "credit", "license", "catalog", "states",
            "characters", "props", "cast", "unclassified")
OWNER_KEYS = ("id", "name", "alt", "clips")
CLIP_KEYS = ("state", "look", "sheet", "asset", "play", "scale", "faces", "travels", "then", "feet", "stride")


def key_text(k):
    """A key for a message: as it is when plain, else quoted."""
    return k if isinstance(k, str) and re.match(r"^[A-Za-z0-9_-]{1,40}$", k) else repr(k)


def id_ok(v):
    return isinstance(v, str) and bool(ID.match(v)) and v not in TRAPS


def text_ok(s, lo, hi):
    return isinstance(s, str) and lo <= len(s) <= hi and not CTRL.search(s) and not UNSAFE.search(s)


def is_int(v, lo, hi):
    return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi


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


def catalog_index(cat):
    """(sheets by id, assets by id, skit ids) of a catalog document; empty when it is not one."""
    if not isinstance(cat, dict):
        return {}, {}, set()
    def items(key):
        v = cat.get(key)
        return v if isinstance(v, list) else []
    sheets = dict((s["id"], s) for s in items("sheets") if isinstance(s, dict) and isinstance(s.get("id"), str))
    assets = dict((a["id"], a) for a in items("assets") if isinstance(a, dict) and isinstance(a.get("id"), str))
    skits = set(k["id"] for k in items("skits") if isinstance(k, dict) and isinstance(k.get("id"), str))
    return sheets, assets, skits


def word_ok(v):
    """A state word: a NAME (lower case letters, digits and dashes, 32 at most) that is not an object-key name."""
    return isinstance(v, str) and bool(NAME.match(v)) and v not in TRAPS


def check_states(states, errs):
    """The document's own state list. Returns the set of its good words, or None when there is no list to go by."""
    if not isinstance(states, list) or not 1 <= len(states) <= MAX_STATES:
        errs.append("document: states must be a list of 1 to %d words" % MAX_STATES)
        return set(w for w in states if word_ok(w)) or None if isinstance(states, list) else None
    bad = [w for w in states if not word_ok(w)]
    if bad:
        errs.append("document: states: %s %s not lower case letters, digits and dashes (32 at most), or an object-key name"
                    % (", ".join(repr(w) for w in bad[:4]), "is" if len(bad) == 1 else "are"))
    good = [w for w in states if word_ok(w)]
    twice = sorted(set(w for w in good if good.count(w) > 1))
    if twice:
        errs.append("document: states: %s given twice" % ", ".join(twice))
    return set(good)


def check_clip(where, c, sheets, assets, errs, states=None):
    """One clip on its own, read against the document's state words (None: no list to go by).
    Returns (state, look, scale, picture id) or None."""
    if not isinstance(c, dict):
        errs.append(where + ": not an object")
        return None
    for k in c:
        if k not in CLIP_KEYS:
            errs.append(where + ": unknown field " + key_text(k))
    st, look = c.get("state"), c.get("look")
    st_ok = isinstance(st, str)
    if not st_ok:
        errs.append(where + ": state must be a word from the file's states")
    elif states is not None and st not in states:
        errs.append(where + ": state %r is not in the file's states" % (st,))
        st_ok = False
    look_ok = id_ok(look) and bool(NAME.match(look))
    if not look_ok:
        errs.append(where + ": look must be lower case letters, digits and dashes (32 at most), not an object-key name")
    has_sheet, has_asset = "sheet" in c, "asset" in c
    if has_sheet == has_asset:
        errs.append(where + ": exactly one of sheet or asset")
        return None
    pic = c["sheet"] if has_sheet else c["asset"]
    if not id_ok(pic):
        errs.append(where + ": bad picture id %r" % (pic,))
        return None
    ref = sheets.get(pic) if has_sheet else assets.get(pic)
    if ref is None:
        errs.append(where + ": %s %s is not in the catalog" % ("sheet" if has_sheet else "asset", pic))
    play = c.get("play")
    if play not in PLAYS:
        errs.append(where + ": play must be still, loop or once")
    elif ref is not None:
        if has_sheet:
            want = "loop" if ref.get("loop") is True else "once"
        elif "frames" in ref:
            want = "loop" if ref.get("loop") is True else "once"
        else:
            want = "still"
        if play != want:
            errs.append(where + ": play is %s but the catalog's %s is %s" % (play, pic, want))
    scale_ok = isinstance(c.get("scale"), str) and c.get("scale") in SCALES
    if not scale_ok:
        errs.append(where + ": scale must be small or large")
    if "faces" in c and c["faces"] not in FACES:
        errs.append(where + ": faces must be right or left")
    if not isinstance(c.get("travels"), bool):
        errs.append(where + ": travels must be true or false")
    if "then" in c:
        if not isinstance(c["then"], str):
            errs.append(where + ": then must be a word from the file's states")
        elif states is not None and c["then"] not in states:
            errs.append(where + ": then %r is not in the file's states" % (c["then"],))
        elif c["then"] == st:
            errs.append(where + ": then names its own state")
        if play != "once":
            errs.append(where + ": then is only for a clip that plays once")
    if "feet" in c:
        f = c["feet"]
        if ref is not None:
            w, h = (ref.get("cellWidth"), ref.get("cellHeight")) if has_sheet else (ref.get("width"), ref.get("height"))
        else:
            w = h = 2048
        if not (isinstance(f, list) and len(f) == 2 and is_int(w, 1, 4096) and is_int(h, 1, 4096)
                and is_int(f[0], 0, w - 1) and is_int(f[1], 0, h - 1)):
            errs.append(where + ": feet must be [x, y] inside the picture's cell")
    if "stride" in c:
        if not is_int(c["stride"], 1, 2048):
            errs.append(where + ": stride must be a whole number of pixels, 1 to 2048")
        if c.get("travels") is not True:
            errs.append(where + ": stride is only for a clip that travels")
    if not (st_ok and look_ok and scale_ok):
        return None, None, None, pic        # the picture is still this clip's; the rest is not compared further
    return st, look, c.get("scale"), pic


def check_owners(kind, owners, sheets, assets, seen_ids, used, errs, states=None):
    """Characters or props. Returns {id: set of states}."""
    out = {}
    if not isinstance(owners, list):
        errs.append("document: %s must be a list" % kind)
        return out
    for i, o in enumerate(owners):
        where = "%s[%d]" % (kind, i)
        if not isinstance(o, dict):
            errs.append(where + ": not an object")
            continue
        for k in o:
            if k not in OWNER_KEYS:
                errs.append(where + ": unknown field " + key_text(k))
        oid = o.get("id")
        if not id_ok(oid):
            errs.append(where + ": id must be lower case letters, digits and dashes (64 at most), not an object-key name")
            continue
        where = "%s %s" % (kind[:-1], oid)
        if oid in seen_ids:
            errs.append(where + ": id used twice (characters and props share one set of ids)")
        seen_ids.add(oid)
        if not text_ok(o.get("name"), 1, 60):
            errs.append(where + ": name must be plain text, 1 to 60 characters")
        if not text_ok(o.get("alt"), 1, 200):
            errs.append(where + ": alt must be plain text, 1 to 200 characters")
        clips = o.get("clips")
        if not isinstance(clips, list) or not 1 <= len(clips) <= MAX_CLIPS:
            errs.append(where + ": clips must be a list of 1 to %d" % MAX_CLIPS)
            continue
        keys, by_state = set(), {}
        for j, c in enumerate(clips):
            r = check_clip("%s clip %d" % (where, j), c, sheets, assets, errs, states)
            if r is None:
                continue
            st, look, scale, pic = r
            if pic in used:
                errs.append("%s clip %d: %s is already used by %s" % (where, j, pic, used[pic]))
            else:
                used[pic] = oid
            if st is None:
                continue
            if (st, look, scale) in keys:
                errs.append("%s clip %d: a second %s, %s, %s clip" % (where, j, st, look, scale))
            keys.add((st, look, scale))
            by_state.setdefault(st, set()).add(look)
        for st in sorted(s for s in by_state if isinstance(s, str)):
            if "plain" not in by_state[st]:
                errs.append(where + ": state %s has no clip in look plain (every state must)" % st)
        for j, c in enumerate(clips):
            if isinstance(c, dict) and isinstance(c.get("then"), str) and (states is None or c["then"] in states):
                if c["then"] not in by_state:
                    errs.append("%s clip %d: then %s is not a state of %s" % (where, j, c["then"], oid))
        out[oid] = set(by_state)
    return out


def validate(doc, catalog, catalog_raw=None, raw_len=0):
    """Problems with doc (a characters document) read against catalog (the catalog document it names).

    catalog_raw: the catalog file's bytes; when given, doc's catalog.sha256 must be theirs.
    raw_len: the characters file's size in bytes.
    """
    errs = []
    if raw_len > MAX_DOC:
        errs.append("document is over %d bytes" % MAX_DOC)
    if not isinstance(doc, dict):
        return ["document is not an object"]
    for k in doc:
        if k not in DOC_KEYS:
            errs.append("document: unknown field " + key_text(k))
    for k in DOC_KEYS:
        if k not in doc:
            errs.append("document: %s is missing" % k)
    if doc.get("format") != FORMAT:
        errs.append("document: format must be " + FORMAT)
    if doc.get("version") != 1 or isinstance(doc.get("version"), bool):
        errs.append("document: version must be 1")
    if not isinstance(doc.get("name"), str) or not NAME.match(doc["name"]):
        errs.append("document: name")
    for k, hi in (("title", 80), ("credit", 120), ("license", 40)):
        if not text_ok(doc.get(k), 1, hi):
            errs.append("document: " + k)
    if not isinstance(doc.get("home"), str) or not re.match(r"^https://[^\s\"'<>@]{1,192}$", doc["home"]):
        errs.append("document: home must be an https address")
    if not isinstance(doc.get("updated"), str) or not DATE.match(doc["updated"]):
        errs.append("document: updated")
    for path, s in strings(dict((k, v) for k, v in doc.items() if k != "home"), ""):
        if CTRL.search(s) or UNSAFE.search(s):
            errs.append("document: %s holds HTML, a path, an address or a control character" % (path or "a key"))
    cref = doc.get("catalog")
    if not isinstance(cref, dict) or set(cref) != {"file", "sha256"} or not isinstance(cref.get("file"), str) \
            or not JSON_NAME.match(cref["file"]) or not isinstance(cref.get("sha256"), str) or not SHA.match(cref["sha256"]):
        errs.append("document: catalog must be {\"file\": a bare .json name, \"sha256\": 64 hex digits}")
    elif catalog_raw is not None and hashlib.sha256(catalog_raw).hexdigest() != cref["sha256"]:
        errs.append("document: catalog.sha256 is not the catalog's (built against another catalog)")
    if not isinstance(catalog, dict) or catalog.get("format") != "weirdmode-catalog":
        errs.append("catalog: not a weirdmode catalog")
        return errs
    states = check_states(doc.get("states"), errs)
    sheets, assets, skits = catalog_index(catalog)
    seen_ids, used = set(), {}
    chars = check_owners("characters", doc.get("characters"), sheets, assets, seen_ids, used, errs, states)
    check_owners("props", doc.get("props"), sheets, assets, seen_ids, used, errs, states)
    # every sheet is classified (a clip or unclassified), every character picture is a clip
    unc = doc.get("unclassified")
    unc_ids = set()
    if not isinstance(unc, list):
        errs.append("document: unclassified must be a list")
        unc = []
    for i, u in enumerate(unc):
        where = "unclassified[%d]" % i
        if not isinstance(u, dict) or set(u) != {"sheet", "reason"}:
            errs.append(where + ": must be {\"sheet\": id, \"reason\": a short word or two joined by dashes}")
            continue
        if not id_ok(u["sheet"]) or u["sheet"] not in sheets:
            errs.append(where + ": sheet %r is not in the catalog" % (u["sheet"],))
        elif u["sheet"] in used or u["sheet"] in unc_ids:
            errs.append(where + ": sheet %s is classified twice" % u["sheet"])
        if isinstance(u["sheet"], str):
            unc_ids.add(u["sheet"])
        if not id_ok(u["reason"]):
            errs.append(where + ": reason must be lower case words joined by dashes")
    for sid in sheets:
        if sid not in used and sid not in unc_ids:
            errs.append("catalog sheet %s is neither a clip nor unclassified" % sid)
    for aid, a in assets.items():
        if a.get("type") == "character" and aid not in used:
            errs.append("catalog character picture %s is not a clip" % aid)
    # cast: who appears in which picture or skit
    cast = doc.get("cast")
    if not isinstance(cast, dict):
        errs.append("document: cast must be an object")
        return errs
    lists = {"assets": assets, "skits": skits, "sheets": sheets}
    for kind, m in cast.items():
        if kind not in CAST_KINDS:
            errs.append("cast: unknown kind %r (assets, skits or sheets)" % (kind,))
            continue
        if not isinstance(m, dict):
            errs.append("cast.%s: must be an object" % kind)
            continue
        for cid, who in m.items():
            where = "cast.%s.%s" % (kind, cid if id_ok(cid) else repr(cid))
            if not id_ok(cid):
                errs.append(where + ": bad id (lower case, digits, dashes; not an object-key name)")
            elif cid not in lists[kind]:
                errs.append(where + ": not in the catalog's " + kind)
            elif kind == "assets" and assets[cid].get("type") == "character":
                errs.append(where + ": a character picture is cast by its clip, not here")
            if not isinstance(who, list) or not 1 <= len(who) <= MAX_CAST or len(set(map(repr, who))) != len(who):
                errs.append(where + ": must be a list of 1 to %d different character ids" % MAX_CAST)
                continue
            for c in who:
                if not isinstance(c, str) or c not in chars:
                    errs.append(where + ": %r is not a character" % (c,))
    return errs


def no_duplicate_keys(pairs):
    keys = [k for k, _ in pairs]
    if len(set(keys)) != len(keys):
        raise ValueError("a key is given twice in one object")
    return dict(pairs)


def main(argv):
    args = list(argv[1:])
    if len(args) != 2:
        print(__doc__.strip().splitlines()[2].strip())
        return 2
    try:
        with open(args[0], "rb") as f:
            raw = f.read()
        with open(args[1], "rb") as f:
            craw = f.read()
    except OSError as e:
        print("cannot read a file: %s" % (e.strerror or "unreadable"))
        return 1
    try:
        doc = json.loads(raw.decode("utf-8"), object_pairs_hook=no_duplicate_keys)
        cat = json.loads(craw.decode("utf-8"), object_pairs_hook=no_duplicate_keys)
    except Exception as e:
        print("not JSON: " + str(e))
        return 1
    errs = validate(doc, cat, craw, len(raw))
    for e in errs:
        print(e)
    if not errs:
        clips = sum(len(o["clips"]) for o in doc["characters"] + doc["props"])
        print("valid: %d characters, %d props, %d clips, %d cast entries, %d unclassified sheets" % (
            len(doc["characters"]), len(doc["props"]), clips, sum(len(m) for m in doc["cast"].values()),
            len(doc["unclassified"])))
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
