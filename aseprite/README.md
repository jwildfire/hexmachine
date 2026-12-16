# Hex Machine in Aseprite

`hexmachine-import.lua` turns the catalog into Aseprite files: one `.aseprite` file for each character and prop.

## How the catalog's words map to Aseprite's

| Catalog | Aseprite |
|---|---|
| character or prop | one file (`orange-small.aseprite`, `frog.aseprite`) |
| state (walk, sit, rise) | a tag with that name |
| look (plain, chef, thanks) | a layer with that name |
| feet | a slice named `feet` (one pixel) |
| fps | frame time (1000 / fps, in milliseconds) |
| plays once | the tag plays once |

- A character with clips at both scales gets two files, `<id>-small` and `<id>-large`. Otherwise one file, `<id>`.
- Frames sit end to end, one run per state. Still pictures are one-frame tags.
- Every clip is placed so its feet land on the same canvas point (the `feet` slice).
  A clip without feet is placed bottom-centre.
- The canvas grows just enough to keep every pixel, so it can be a little larger than the biggest cell.

## Run it inside Aseprite

1. File > Scripts > Open Scripts Folder, put `hexmachine-import.lua` there (or run it from where it is).
2. File > Scripts > Rescan Scripts Folder, then pick it.
3. A dialog asks for two folders:
   - the catalog folder (the one holding `catalog-v1.json`; it fills in as the folder above this one),
   - the output folder (empty at first; the files go only here).

## Run it without a window

    aseprite -b --script-param dir=<folder holding catalog-v1.json> --script-param out=<output folder> --script aseprite/hexmachine-import.lua

## Permissions

- Aseprite asks before a script reads or writes files. Leave those prompts on.
  Answer them per file or per folder.
- Do not tick "give full trust to this script".
- The script will not replace files that already exist. Headless, it stops with an error before writing anything.
  In the window, it asks once ("Replace" or "Cancel", Cancel by default).

## What it touches

- Reads `catalog-v1.json`, `characters-v1.json` and the PNGs they name, from `skits/` and `sprites/` only.
- Writes `.aseprite` files in the output folder, nothing else.
- No network, no other programs.

## By hand

1. File > Import Sprite Sheet, pick a PNG from `skits/`.
2. Type: By Rows. Choose "Specify tile size" and use the cell width and height the catalog lists for that sheet
   (for example 174 by 96 for `orange-walk`).
3. Add a tag per state and set frame times from the sheet's fps if you want them.

Each sheet also has a frame-data file (`skits/<sheet>.frames.json`) in the layout Aseprite exports,
with the same rectangles, times, tag and feet.
