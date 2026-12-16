-- Hex Machine importer for Aseprite.
-- Builds one .aseprite file per character and prop from catalog-v1.json and characters-v1.json.
-- Menu: File > Scripts. Headless:
--   aseprite -b --script-param dir=FOLDER --script-param out=FOLDER --script hexmachine-import.lua
-- Reads only the two JSON files and the PNGs they name. Writes only .aseprite files under out.

local PICTURE_FOLDERS = { skits = true, sprites = true }
local SCALES = { small = true, large = true }
local MAX_JSON = 1048576
local MS_STILL = 100

local function fail(msg)
  error("hexmachine-import: " .. msg, 0)
end

local function join(a, b)
  if a:sub(-1) == "/" then return a .. b end
  return a .. "/" .. b
end

-- A bare file name: no folder marks, no "..".
local function bareName(s, ext)
  return type(s) == "string" and #s <= 64
    and s:match("^[a-z0-9][a-z0-9._-]*%." .. ext .. "$") ~= nil
    and not s:find("..", 1, true)
end

-- "folder/name.png" where folder is one of the known picture folders. Returns folder, name.
local function pictureParts(rel)
  if type(rel) ~= "string" then return nil end
  local folder, name = rel:match("^([a-z]+)/([^/\\]+)$")
  if not folder or not PICTURE_FOLDERS[folder] or not bareName(name, "png") then return nil end
  return folder, name
end

-- The owner whose clips are being read, so a bad value can be named in the message.
local who = "?"
local MAX_SIDE = 4096
local MAX_FRAMES = 1024

-- A whole number from lo to hi. what says which field it is.
local function int(v, lo, hi, what)
  local n = math.tointeger(v)
  if not n then fail(what .. " of " .. who .. ": expected a whole number") end
  if n < lo or n > hi then
    fail(what .. " of " .. who .. ": " .. n .. " is outside " .. lo .. " to " .. hi)
  end
  return n
end

-- A state or look becomes a tag or layer name, so it must have the tag-name shape.
local function tagName(v, what)
  if type(v) ~= "string" or #v > 64 or not v:match("^[a-z0-9][a-z0-9-]*$") then
    fail("bad " .. what .. " in a clip of " .. who)
  end
  return v
end

local function readJson(dir, name)
  local f = io.open(join(dir, name), "rb")
  if not f then fail("cannot open " .. name .. " in the catalog folder") end
  local text = f:read(MAX_JSON + 1)
  f:close()
  if not text or #text > MAX_JSON then fail(name .. " is empty or too big") end
  local ok, doc = pcall(json.decode, text)
  if not ok or (type(doc) ~= "table" and type(doc) ~= "userdata") then fail(name .. " is not JSON") end
  return doc
end

local function loadPicture(dir, rel)
  local folder, name = pictureParts(rel)
  if not folder then fail("refusing picture path " .. tostring(rel)) end
  local ok, pic = pcall(Sprite, { fromFile = join(join(dir, folder), name), oneFrame = true })
  if not ok or not pic then fail("cannot open picture " .. rel) end
  -- many of the PNGs are indexed: read them as full colour so every cell matches the new file
  local img = Image(pic.width, pic.height, ColorMode.RGB)
  if pic.colorMode == ColorMode.RGB then
    img:drawSprite(pic, 1)
  elseif pic.colorMode == ColorMode.INDEXED then
    local cel = pic.cels[1]
    local pal = pic.palettes[1]
    local skip = pic.transparentColor
    if cel then
      local at = cel.position
      for it in cel.image:pixels() do
        local idx = it()
        if idx ~= skip then
          local c = pal:getColor(idx)
          img:putPixel(at.x + it.x, at.y + it.y, app.pixelColor.rgba(c.red, c.green, c.blue, c.alpha))
        end
      end
    end
  else
    pic:close()
    fail("picture " .. rel .. " is not RGB or indexed")
  end
  pic:close()
  return img
end

-- What a clip needs from its picture: file, cell size, frame count, fps.
local function clipPicture(clip, sheets, assets)
  if clip.sheet ~= nil then
    local s = sheets[clip.sheet]
    if not s then fail("sheet " .. tostring(clip.sheet) .. " is not in the catalog") end
    return { file = s.file, w = int(s.cellWidth, 1, MAX_SIDE, "cellWidth"), h = int(s.cellHeight, 1, MAX_SIDE, "cellHeight"),
      n = int(s.frames, 1, MAX_FRAMES, "frames"), fps = int(s.fps, 1, 60, "fps") }
  end
  local a = assets[clip.asset]
  if not a then fail("asset " .. tostring(clip.asset) .. " is not in the catalog") end
  return { file = a.file, w = int(a.width, 1, MAX_SIDE, "width"), h = int(a.height, 1, MAX_SIDE, "height"), n = 1 }
end

local function anchorOf(clip, pic)
  local feet = clip.feet
  if feet ~= nil then
    if type(feet) ~= "table" and type(feet) ~= "userdata" then fail("bad feet in a clip of " .. who) end
    return int(feet[1], 0, MAX_SIDE, "feet x"), int(feet[2], 0, MAX_SIDE, "feet y"), true
  end
  return pic.w // 2, pic.h - 1, false
end

-- One file: the clips of one owner at one scale.
local function buildFile(dir, outPath, clips, sheets, assets)
  local pics, states, stateInfo, looks = {}, {}, {}, {}
  local left, right, top, bottom, anyFeet = 0, 0, 0, 0, false
  for i, clip in ipairs(clips) do
    local pic = clipPicture(clip, sheets, assets)
    local ax, ay, real = anchorOf(clip, pic)
    pic.ax, pic.ay = ax, ay
    anyFeet = anyFeet or real
    left = math.max(left, ax)
    right = math.max(right, pic.w - 1 - ax)
    top = math.max(top, ay)
    bottom = math.max(bottom, pic.h - 1 - ay)
    pics[i] = pic
    local st = clip.state
    if not stateInfo[st] then
      stateInfo[st] = { n = 0, ms = nil, once = false }
      states[#states + 1] = st
    end
    local info = stateInfo[st]
    info.n = math.max(info.n, pic.n)
    if info.ms == nil then
      info.ms = pic.fps and math.floor(1000 / pic.fps + 0.5) or MS_STILL
      info.once = (clip.play == "once")
    end
    if not looks[clip.look] then
      looks[clip.look] = true
      looks[#looks + 1] = clip.look
    end
  end
  -- the plain look is the bottom layer
  for i, look in ipairs(looks) do
    if look == "plain" and i > 1 then
      table.remove(looks, i)
      table.insert(looks, 1, "plain")
      break
    end
  end
  local W, H = left + right + 1, top + bottom + 1
  local spr = Sprite(W, H)
  local layers = {}
  for i, look in ipairs(looks) do
    local layer = (i == 1) and spr.layers[1] or spr:newLayer()
    layer.name = look
    layers[look] = layer
  end
  -- frames end to end, one run per state
  local total = 0
  for _, st in ipairs(states) do total = total + stateInfo[st].n end
  for _ = 2, total do spr:newFrame() end
  local at = 1
  for _, st in ipairs(states) do
    local info = stateInfo[st]
    info.first = at
    for f = at, at + info.n - 1 do spr.frames[f].duration = info.ms / 1000 end
    local tag = spr:newTag(at, at + info.n - 1)
    tag.name = st
    tag.aniDir = AniDir.FORWARD
    if info.once then pcall(function() tag.repeats = 1 end) end
    at = at + info.n
  end
  -- cels: the feet (or bottom-centre) of every clip land on the canvas point (left, top)
  local cache = {}
  for i, clip in ipairs(clips) do
    local pic = pics[i]
    if not cache[pic.file] then cache[pic.file] = loadPicture(dir, pic.file) end
    local sheet = cache[pic.file]
    local cols = math.max(1, sheet.width // pic.w)
    for k = 0, pic.n - 1 do
      local cell = Image(pic.w, pic.h, sheet.colorMode)
      cell:drawImage(sheet, Point(-(k % cols) * pic.w, -(k // cols) * pic.h))
      spr:newCel(layers[clip.look], stateInfo[clip.state].first + k, cell, Point(left - pic.ax, top - pic.ay))
    end
  end
  if anyFeet then
    local slice = spr:newSlice(Rectangle(left, top, 1, 1))
    slice.name = "feet"
  end
  spr:saveAs(outPath)
  spr:close()
  return W, H, total
end

local function run(dir, out)
  if type(dir) ~= "string" or dir == "" then fail("no catalog folder (dir)") end
  if type(out) ~= "string" or out == "" then fail("no output folder (out)") end
  local catalog = readJson(dir, "catalog-v1.json")
  local chars = readJson(dir, "characters-v1.json")
  local sheets, assets = {}, {}
  for _, s in ipairs(catalog.sheets or {}) do sheets[s.id] = s end
  for _, a in ipairs(catalog.assets or {}) do assets[a.id] = a end
  -- plan every target first, so nothing is written until all of them are known
  local jobs, existing = {}, 0
  for _, kind in ipairs({ "characters", "props" }) do
    for _, owner in ipairs(chars[kind] or {}) do
      if type(owner.id) ~= "string" or #owner.id > 64 or not owner.id:match("^[a-z0-9][a-z0-9-]*$") then
        fail("bad character id")
      end
      local byScale, scales = {}, {}
      for _, clip in ipairs(owner.clips or {}) do
        -- the scale becomes part of a file name, so only the two known words pass
        if not SCALES[clip.scale] then fail("bad scale in a clip of " .. owner.id) end
        -- check the numbers and names now, before any sprite is made
        who = owner.id
        tagName(clip.state, "state")
        tagName(clip.look, "look")
        anchorOf(clip, clipPicture(clip, sheets, assets))
        if not byScale[clip.scale] then
          byScale[clip.scale] = {}
          scales[#scales + 1] = clip.scale
        end
        table.insert(byScale[clip.scale], clip)
      end
      table.sort(scales)
      for _, scale in ipairs(scales) do
        local name = owner.id
        if #scales > 1 then name = name .. "-" .. scale end
        local target = join(out, name .. ".aseprite")
        if app.fs.isFile(target) then existing = existing + 1 end
        jobs[#jobs + 1] = { name = name, target = target, clips = byScale[scale] }
      end
    end
  end
  if existing > 0 then
    if not app.isUIAvailable then
      fail(existing .. " of the files already exist in the output folder; nothing was written. "
        .. "Use an empty folder, or move the old files away.")
    end
    local ask = Dialog("Files already exist")
    ask:label{ text = existing .. " of " .. #jobs .. " files already exist in the output folder." }
    ask:button{ id = "replace", text = "Replace" }
    ask:button{ id = "cancel", text = "Cancel", focus = true }
    ask:show()
    if not ask.data.replace then fail("cancelled; nothing was written") end
  end
  app.fs.makeAllDirectories(out)
  local made = {}
  for _, job in ipairs(jobs) do
    local W, H, n = buildFile(dir, job.target, job.clips, sheets, assets)
    made[#made + 1] = job.name .. ".aseprite"
    print(string.format("%s.aseprite  %dx%d  %d frames", job.name, W, H, n))
  end
  return made
end

local function parentOfScriptFolder()
  local src = debug and debug.getinfo and debug.getinfo(1, "S").source or ""
  local path = src:match("^@(.+)$")
  if not path then return "" end
  local folder = path:match("^(.*)/[^/]*$")
  if not folder then return "" end
  return folder:match("^(.*)/[^/]*$") or ""
end

local dir, out = app.params.dir, app.params.out
if not dir or dir == "" then dir = parentOfScriptFolder() end
if app.isUIAvailable and (not out or out == "") then
  local dlg = Dialog("Hex Machine import")
  dlg:entry{ id = "dir", label = "Catalog folder", text = dir }
  dlg:entry{ id = "out", label = "Output folder", text = "" }
  dlg:button{ id = "ok", text = "Import", focus = true }
  dlg:button{ id = "cancel", text = "Cancel" }
  dlg:show()
  local data = dlg.data
  if not data.ok then return end
  dir, out = data.dir, data.out
end
local made = run(dir, out)
print("made " .. #made .. " files in the output folder")
