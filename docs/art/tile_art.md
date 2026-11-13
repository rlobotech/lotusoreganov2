# Tile Prompts: Arena (isometric) and World (hex)

## Where the game looks for the tiles

Battle floors are sheets in `apps/web/public/sprites/battle_tiles/<name>.png`, **4 by 4 tiles** (16 variations), each tile about 30 pixels wide with an isometric diamond top (about 15 to 16 pixels high) and a little thickness, tiles starting at x = 1, 34, 67, 100 and y = 5, 37, 70, 103. The scene scales a tile to the grid's 32 pixel width, picks a variation by position, and puts a plain grass colour under it so the seams stay green. `grass.png` is used for every arena for now; if the file is missing the floor is drawn in code. World (hex) tiles are not used yet: the map is drawn in code with flat biome colours.

32x32 tiles for the Pixel Lab "Tiles" tool. One generation (10 credits) makes a set of interchangeable variations of ONE material, which we pick between with the seeded RNG.

## Settings

### Arena tiles (combat grid)
- Tab: Tiles
- Tile shape: **Isometric**
- Tile size: 32px
- View angle: 45 (high top-down)
- Thickness: 0%
- Top/bottom pixels: 2px (classic)
- Outline mode: Outline (default)
- Color palette: paste the tile's line from "Palette per tile" below. Max colours: No limit.
- Style tiles: upload up to 6 finished tiles from the first biome you like, so the other biomes match.

### World tiles (hex map)
- Tab: Tiles
- Tile shape: **Hex pointy-top** (rows offset by half a tile; matches the "odd-r" offset grid in the engine)
- Tile size: 32px
- View angle: 45 (high top-down)
- Thickness: 0%
- Everything else as above.

The description should name only the material and mood. Keep every biome dark-fantasy: muted, slightly desaturated, a little ominous.

## Arena tiles (isometric)
Paste one line per generation into Description.

| File name prefix | Description |
|---|---|
| `arena_grass` | mossy forest floor, dark green grass, small leaves and roots, muted dark fantasy |
| `arena_dirt` | packed dark brown dirt, pebbles, a few dry twigs |
| `arena_forest_deep` | dense dark forest undergrowth, ferns, fallen leaves, shadowed |
| `arena_stone` | weathered gray dungeon flagstones, cracks, moss in the gaps |
| `arena_crypt` | dark crypt floor, cracked bluish stone slabs, scattered bone dust |
| `arena_cave` | rough cave floor, dark rock, small crystals and rubble |
| `arena_swamp` | murky swamp ground, dark mud, shallow green water, reeds |
| `arena_snow` | trampled snow, pale blue shadows, dirty ice patches |
| `arena_sand` | desert sand, wind ripples, small cracked rocks |
| `arena_lava` | volcanic black rock with glowing orange cracks |
| `arena_cobble` | old town cobblestones, worn, mossy, dark wet look |
| `arena_wood` | dark wooden plank floor, worn boards, nails and stains |

Special arena tiles (separate generations, same settings):
- `arena_road`: dirt road with wheel ruts (works as a Paths-tab item too)
- `arena_water_shallow`: shallow dark water, ripples
- `arena_blood_altar`: boss arena center, stone with faint glowing runes

## World tiles (hex pointy-top)
Same format, hex shape. Each hex is one terrain, so describe it as a readable map symbol.

| File name prefix | Description |
|---|---|
| `world_plains` | open grassland with scattered tufts, muted green |
| `world_forest` | dense dark pine and oak forest canopy |
| `world_hills` | rolling grassy hills with a few rocks |
| `world_mountain` | jagged gray mountains with snow caps and shadows |
| `world_swamp` | dark bog with dead trees and green water |
| `world_desert` | sand dunes, dry, a few rocks |
| `world_snow` | snowy tundra with frozen pines |
| `world_lake` | dark deep water with small waves |
| `world_road` | dirt road crossing grassland |
| `world_ruins` | crumbled stone ruins in overgrown grass |
| `world_wasteland` | cracked gray earth, dead trees, volcanic glow in the distance |

Site markers (cities, dungeons, boss dungeons) are not flat tiles. They are small 32x32 object sprites drawn on top of a terrain hex: `site_city`, `site_dungeon`, `site_boss_dungeon`, `site_camp`. Make them with the same palette, using the Building tab if it fits, or as a Custom 32px object.

## Obstacles in combat
Blocked tiles and line-of-sight blockers are objects, not floor tiles: `obj_rock`, `obj_pillar`, `obj_tree`, `obj_wall`, `obj_barrel`, `obj_bones`. They are 32x32 (taller ones 32x48) with feet anchored at the tile's centre, like units.

## Palette per tile

Paste the line of the tile you are generating into the Color palette box (Max colours: No limit). Each palette is 13 colors: an outline and a dark, base and light of four materials, so tiles of the same biome keep a matching look.

### arena_grass
```
#0e1213 #1c2a1f #2e4a26 #8c9b88 #2a4224 #4a7a30 #9bb68d #3a3228 #6a5a38 #ada492 #4a5931 #8aa84a #bfcf9b
```

### arena_dirt
```
#171214 #3a2a23 #6a4a2e #ad9b8c #4a3a2e #8a6a44 #bfad98 #2a2221 #4a3a2a #9b938a #595554 #a8a090 #cfcbc2
```

### arena_forest_deep
```
#0b1013 #12221e #1a3a24 #819387 #1c3224 #2e5a30 #8ca48d #32221f #5a3a26 #a49388 #3a4a2e #6a8a44 #adbf98
```

### arena_stone
```
#171720 #3a3c48 #6a6e78 #adafb5 #2a2c38 #4a4e58 #9b9ea3 #324229 #5a7a3a #a4b693 #525460 #9a9ea8 #c7cacf
```

### arena_crypt
```
#10111c #22283c #3a4660 #9399a8 #323a51 #5a6a8a #a4adbf #716d68 #d8d0b8 #eae5d8 #171929 #24283a #878993
```

### arena_cave
```
#100f18 #22212e #3a3844 #939298 #32303e #5a5664 #a4a2aa #3a2a60 #6a4aa8 #ad9bcf #4a4240 #8a7a68 #bfb6ac
```

### arena_swamp
```
#0d1014 #1a2221 #2a3a2a #8a938a #2a3223 #4a5a2e #9ba48c #223231 #3a5a4a #93a49b #322a24 #5a4a30 #a49b8d
```

### arena_snow
```
#2a2b33 #797d88 #e8f0f8 #f2f7fb #526178 #9ab8d8 #c7d8ea #3a4964 #6a88b0 #adbed4 #697584 #c8e0f0 #e1eef7
```

### arena_sand
```
#272422 #716550 #d8c088 #eadcbe #615139 #b8985a #d8c6a4 #4a3a29 #8a6a3a #bfad93 #3a3230 #6a5a48 #ada49a
```

### arena_lava
```
#0b0b12 #14121c #1e1a20 #838184 #221f2a #3a343c #938f94 #7d3a1b #f06a1e #f7ad83 #846929 #ffc83a #ffe193
```

### arena_cobble
```
#14151d #323440 #5a5e68 #a4a6ac #242632 #3e424c #95979d #324229 #5a7a3a #a4b693 #1a1c28 #2a2e38 #8a8c92
```

### arena_wood
```
#171113 #3a271f #6a4426 #ad9888 #2a1c19 #4a2e1a #9b8c81 #4a3628 #8a6238 #bfa992 #1a1214 #2a1a10 #8a817c
```

### arena_road
```
#191416 #423228 #7a5a38 #b6a492 #322520 #5a4028 #a49689 #4a4238 #8a7a58 #bfb6a3 #2a2220 #4a3a28 #9b9389
```

### arena_water_shallow
```
#0d121e #1a2a41 #2a4a6a #8a9bad #223a51 #3a6a8a #93adbf #4a6578 #8ac0d8 #bfdcea #121a2c #1a2a40 #818a96
```

### arena_blood_altar
```
#12121b #2a2c38 #4a4e58 #9b9ea3 #1a1c28 #2a2e38 #8a8c92 #611a21 #b82a2a #d88a8a #7d3a31 #f06a4a #f7ad9b
```

### world_plains
```
#141c16 #324a29 #5a8a3a #a4bf93 #4a5a31 #8aaa4a #bfd09b #223a21 #3a6a2a #93ad8a #69653c #c8c060 #e1dca8
```

### world_forest
```
#0b1214 #142a21 #1e4a2a #839b8a #1c3a26 #2e6a34 #8cad8f #2a221d #4a3a22 #9b9385 #3a4a29 #6a8a3a #adbf93
```

### world_hills
```
#171c16 #3a4a29 #6a8a3a #adbf93 #4a5236 #8a9a54 #bfc7a1 #424244 #7a7a70 #b6b6b0 #2a3a23 #4a6a2e #9bad8c
```

### world_mountain
```
#171821 #3a3e4c #6a7280 #adb1b9 #525764 #9aa4b0 #c7cdd4 #7d7f88 #f0f4f8 #f7f9fb #222633 #3a424e #93979e
```

### world_swamp
```
#0d1014 #1a2221 #2a3a2a #8a938a #243229 #3e5a3a #95a493 #223a35 #3a6a52 #93ada0 #322a24 #5a4a30 #a49b8d
```

### world_desert
```
#272320 #716349 #d8bc7a #eadab6 #796d58 #e8d098 #f2e5c6 #594a31 #a88a4a #cfbf9b #4a3a29 #8a6a3a #bfad93
```

### world_snow
```
#2b2c33 #7d8089 #f0f6fa #f7fafc #636f81 #bcd4ea #dae7f3 #3a4964 #6a88b0 #adbed4 #223a31 #3a6a4a #93ad9b
```

### world_lake
```
#0b101b #142239 #1e3a5a #8393a4 #1c324e #2e5a84 #8ca4bb #3a5774 #6aa4d0 #adcde5 #0e1629 #12223a #7d8593
```

### world_road
```
#1c1717 #4a3a2c #8a6a40 #bfad96 #324a29 #5a8a3a #a4bf93 #594d3c #a89060 #cfc2a8 #2a2220 #4a3a28 #9b9389
```

### world_ruins
```
#1c1c24 #4a4c57 #8a8e96 #bfc1c5 #324229 #5a7a3a #a4b693 #323440 #5a5e68 #a4a6ac #595554 #a8a090 #cfcbc2
```

### world_wasteland
```
#19181e #423f43 #7a746e #b6b3af #2a282b #4a463e #9b9995 #7d3a20 #f06a28 #f7ad89 #1c1a20 #2e2a28 #8c8a89
```

### site_city
```
#1c1c24 #4a4c57 #8a8e96 #bfc1c5 #612521 #b8402a #d8968a #423228 #7a5a38 #b6a492 #755d28 #e0b038 #eed492
```

### site_dungeon
```
#12121b #2a2c38 #4a4e58 #9b9ea3 #1a1c28 #2a2e38 #8a8c92 #12101c #1a1620 #817f84 #4a3a29 #8a6a3a #bfad93
```

### site_boss_dungeon
```
#0d0c15 #1a1724 #2a2430 #8a878d #420f20 #7a1428 #b67e89 #5d1a21 #b02a2a #d48a8a #755d28 #e0b038 #eed492
```

### site_camp
```
#252223 #696154 #c8b890 #e1d8c2 #3a271f #6a4426 #ad9888 #7d4220 #f07a28 #f7b689 #222224 #3a3a30 #93938d
```

### obj_rock
```
#191a23 #424653 #7a828e #b6bac1 #2a2c38 #4a4e58 #9b9ea3 #324229 #5a7a3a #a4b693 #5d606b #b0b6be #d4d7db
```

### obj_pillar
```
#1c1c24 #4a4c57 #8a8e96 #bfc1c5 #323440 #5a5e68 #a4a6ac #6d6f78 #d0d4d8 #e5e7ea #222430 #3a3e48 #93959a
```

### obj_tree
```
#120e13 #2a1e1d #4a3222 #9b8e85 #1c3a23 #2e6a2e #8cad8c #2a4a29 #4a8a3a #9bbf93 #14221e #1e3a24 #839387
```

### obj_wall
```
#171720 #3a3c48 #6a6e78 #adafb5 #2a2c38 #4a4e58 #9b9ea3 #4a4748 #8a8478 #bfbbb5 #222430 #3a3e48 #93959a
```

### obj_barrel
```
#191315 #422e24 #7a5230 #b6a08d #2a1c19 #4a2e1a #9b8c81 #4a4d59 #8a909a #bfc2c7 #59412a #a8783c #cfb594
```

### obj_bones
```
#282728 #757164 #e0d8b0 #eeead4 #5d5749 #b0a47a #d4cdb6 #4a4748 #8a8478 #bfbbb5 #322f30 #5a5448 #a4a19a
```

## Palettes
- The per-tile palettes above are the plan. Fallback: AAP-64 for all tiles, so they work together.
- Later: pick one shared base palette of ~32 colours for tiles, units and VFX, then add a few biome colours (swamp green, lava orange, snow blue). The character palettes in `docs/art/characters_art.md` are per character, so units will not exactly match tiles; the final fix is a palette-remap pass in the asset pipeline.

## Where files go
Save generated PNGs under `assets/raw/tiles/arena/` and `assets/raw/tiles/world/`, using the file name prefixes above and a variation number (`arena_grass_01.png`, `arena_grass_02.png`, ...).
