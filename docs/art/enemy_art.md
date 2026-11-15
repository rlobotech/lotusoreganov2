# Enemy Art: Monsters and Bosses

## Where the game looks for the pictures

Enemy pictures go in `apps/web/public/sprites/enemies/<id>.png` (for example `goblin.png`, `goblin_king.png`). The id is the monster's `sprite` field in `packages/world/src/monsters.ts` (it is the same as the monster id). Summons use the same folder (`imp.png`, `skeleton.png`). A missing file is skipped: the scene draws a placeholder figure, so art can be added one enemy at a time.

Like the heroes, an enemy is drawn **facing south-east**. The scene flips it to face west (enemies stand on the right of the arena and look left), so draw it once, looking down and to the right.

Pose pictures (optional, one file each): `<id>_se_attack.png`, `_se_cast.png`, `_se_hurt.png` and `_se_dead.png`, next to the idle `<id>_se.png`. A pose is a bigger canvas than the idle picture (**40x40** for a 32x32 enemy, **80x80** for a 64x64 huge one) with the idle canvas **centred** in it: the same creature at the same scale and the same feet, only with room for the swing or the fall. The game anchors them so the feet stay where they are. A missing pose shows the idle picture. Weapon skills use the attack picture; spells (bolts, heals, buffs, summons) use the cast picture.

An optional portrait (the picture in the turn order and the battle HUD) goes in `apps/web/public/portraits/<id>.png`, 32x32. Without one the HUD shows a badge with the first letter of the name.

## Sizes

| Size | Sprite | Space in the arena | Used for |
|---|---|---|---|---|
| Normal | **32x32** | 1 tile | most monsters |
| Huge | **64x64** | 4 tiles (2x2) | bosses and giants: Goblin King, Ogre, Dragon... |

Notes for the huge ones:
- The 64x64 picture covers a 2x2 block of tiles. In the isometric view the block is a diamond twice as wide and twice as tall as one tile (a 60 pixel wide, 44 pixel high diamond), so draw the feet inside that diamond and the body rising above it, like the 32x32 ones rise above a single tile.
- Keep the same pixel scale as the 32x32 sprites: do not draw a 32x32 character at double size. A huge enemy has more pixels and more detail, not bigger pixels.
- **In the game now:** a huge monster is a monster with `size: 2` in `packages/world/src/monsters.ts`. It covers four tiles, blocks them, is touched from 12 tiles around it and walks as a block. Most huge monsters also carry the permanent statuses **Trample** (they walk through units and push them aside) and **Immobile** (nobody can push or pull them). Until the 64x64 picture exists, a huge monster is drawn as the placeholder figure at twice the size (Replay Lab > "Huge enemy (trample)" shows it).
- **The picture:** it stands with its feet on the middle of the 2x2 diamond; the sprite's bottom edge sits at 87.5% of the picture height (the same rule as the 32x32 ones: leave a little room under the feet for the shadow). Health bar and status dots are drawn above the top of the picture.

## Generator settings (same for every enemy)
- Character Type: **Humanoid** for goblins, bandits, orcs and other two-legged ones; **Quadruped** for wolves, hounds and other four-legged ones; for slimes, wisps, elementals and other shapeless ones use the closest type, or the custom/object generation if the type does not fit
- Generation Mode: Pro
- Character Size: **32px** (normal) or **64px** (huge)
- Camera View: High Top-Down (matches the 32x32 isometric tileset)
- Style Character: pick one finished enemy (the Goblin is a good one) so the whole bestiary shares a style, and keep the heroes' style: outline, 2-3 tone shading, no anti-aliasing, no gradients, transparent background
- Color palette: paste the **Palette** line under each enemy into the Color palette box. Max colours: No limit.

Prompts only describe the creature (look, stance, gear, color identity). Style, size, view and palette come from the settings above. Enemies should read at a glance on the green arena floor and next to each other: strong silhouette, one clear color identity each, and a **different color or shape from the heroes' side**. Avoid green for enemies that stand on grass (goblins are the exception, make them a darker, yellower green than the floor).

All prompts start with "Pixel art fantasy RPG monster of" or "Pixel art fantasy RPG character of" and end with the color identity, like the heroes' prompts.

## How to read the tables

- **In game** = the monster exists in `monsters.ts` today and its sprite file is waiting.
- **Proposed** = not in the game yet; I made up the name and the look so there is something to draw. Rename or drop freely: the id is only used when the monster is added to the game.
- **Size** is 32 or 64 (huge).
- **Type** is the Pixel Lab Character Type to pick: Humanoid, Quadruped, or Custom (shapeless, many-legged, serpentine or floating ones that fit neither; use the custom/object generation).

---

## Goblins

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `goblin` | Goblin | Humanoid | 32 | In game |
| `goblin_archer` | Goblin Archer | Humanoid | 32 | In game |
| `hobgoblin` | Hobgoblin | Humanoid | 32 | Proposed |
| `goblin_shaman` | Goblin Shaman | Humanoid | 32 | Proposed |
| `goblin_king` | Goblin King | Humanoid | **64** | In game |

### Goblin (`goblin`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a goblin drawn very small, a miniature creature the size of a small dog, with a big head and a very small body, crouched low with bent knees and arms held close to the body, in the middle of a mostly empty canvas with wide margins on every side, big pointed ears, long nose, sharp teeth. Wears a ragged leather vest and a patched loincloth, holds a rusty dagger close to the chest. Color identity: sickly yellow-green skin, brown leather, rusty orange metal.
```

Palette:
```
#1c1e14 #4b5222 #8c9a2c #c0c78b #3a2720 #6a4428 #ad9889 #613622 #b8622c #d8a98b #221d20 #3a3028 #938d89
```

### Goblin Archer (`goblin_archer`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a tiny goblin archer, much shorter than a human, only about 18 pixels tall in the 32x32 canvas with empty space around it, small and lean with short legs and a big head, big pointed ears, sly grin, idle stance with a crude short bow held ready and a bundle of arrows on the back. Wears a hooded scrap-cloth cape and wrapped feet. Color identity: yellow-green skin, dull olive cloth, pale wood and bone arrows.
```

Palette:
```
#1c1e14 #4b5222 #8c9a2c #c0c78b #3c3a22 #6e6a2c #afad8b #71695c #d8c8a0 #eae1cb #3a2720 #6a4428 #ad9889
```

### Hobgoblin (`hobgoblin`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a hobgoblin, taller and broader than a goblin, muscular, flat nose and tusk-like teeth, disciplined stance. Wears dented iron plates and a studded leather cap, carries a notched sword and a battered round shield. Color identity: dull orange-brown skin, dark iron, red war paint.
```

Palette:
```
#221817 #613f2a #b8743c #d8b394 #2a2c38 #4a4e58 #9b9ea3 #5d1a21 #b02a2a #d48a8a #3a2720 #6a4428 #ad9889
```

### Goblin Shaman (`goblin_shaman`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a tiny goblin shaman, much shorter than a human, only about 18 pixels tall in the 32x32 canvas (the staff may rise a little higher) with empty space around it, small and thin with short legs and a big head, oversized pointed ears, bone and feather trinkets, holding a twisted staff topped with a skull that glows faintly. Wears a ragged robe of patched furs. Color identity: yellow-green skin, purple robe, pale teal glow.
```

Palette:
```
#1c1e14 #4b5222 #8c9a2c #c0c78b #3a1c51 #6a2e8a #ad8cbf #427574 #7ae0d0 #b6eee5 #221730 #3a2448 #93879a
```

### Goblin King (`goblin_king`) HUGE, 64x64

Type: **Humanoid** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of a huge goblin king, twice the size of a goblin, bloated and powerful, large pointed ears, jagged crown of bent iron and bones, tusks, idle stance. Wears a heavy fur-trimmed cape over scavenged plate, holds a giant notched cleaver. Color identity: deep green skin, dark iron, red and gold stolen finery.
```

Palette:
```
#101915 #244224 #3e7a30 #95b68d #242632 #3e424c #95979d #5d1a21 #b02a2a #d48a8a #755d28 #e0b038 #eed492
```

---

## Beasts

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `wolf` | Wolf | Quadruped | 32 | In game |
| `dire_wolf` | Dire Wolf | Quadruped | 32 | In game |
| `frost_wolf` | Frost Wolf | Quadruped | 32 | In game |
| `magma_hound` | Magma Hound | Quadruped | 32 | In game |
| `giant_spider` | Giant Spider | Custom | 32 | Proposed |
| `giant_rat` | Giant Rat | Quadruped | 32 | Proposed |
| `wild_boar` | Wild Boar | Quadruped | 32 | Proposed |
| `cave_bear` | Cave Bear | Quadruped | 32 | Proposed |
| `sand_scorpion` | Sand Scorpion | Custom | 32 | In game |

### Wolf (`wolf`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a wolf, lean four-legged predator, grey fur with a lighter belly, bared teeth, low snarling stance. Color identity: cool grey fur, pale cream belly, red eyes.
```

Palette:
```
#191a23 #424653 #7a828e #b6bac1 #79736c #e8dcc0 #f2ecdc #651d24 #c03030 #dc8d8d #222430 #3a3e48 #93959a
```

### Dire Wolf (`dire_wolf`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a dire wolf, a wolf much larger and heavier than a normal one, shaggy near-black fur, scarred snout, glowing amber eyes, low menacing stance. Color identity: charcoal fur, dirty white mane, amber eyes.
```

Palette:
```
#101018 #22232e #3a3c44 #939498 #757374 #e0dcd0 #eeece5 #755121 #e0982a #eec68a #32333f #5a5c66 #a4a5ab
```

### Frost Wolf (`frost_wolf`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a frost wolf, four-legged predator, white and ice-blue fur with frost crystals on the back, breath mist, bared teeth. Color identity: snow white fur, ice blue crystals, pale cyan eyes.
```

Palette:
```
#2b2c33 #7d8089 #f0f6fa #f7fafc #426983 #7ac8ee #b6e1f6 #617d88 #b8f0f8 #d8f7fb #4a5568 #8aa0b8 #bfcbd8
```

### Magma Hound (`magma_hound`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a magma hound, four-legged hound made of black cracked rock with glowing orange lava seams, smoking jaws, low charging stance. Color identity: basalt black, lava orange, ember yellow.
```

Palette:
```
#0c0c14 #171621 #24222a #87858a #79351b #e8601e #f2a883 #846d31 #ffd04a #ffe59b #2a2228 #4a3a38 #9b9392
```

### Giant Spider (`giant_spider`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a giant spider, eight long legs, swollen dark body with a pale hourglass mark, glinting fangs, six small red eyes. Color identity: near-black body, dusty purple legs, pale bone mark, red eyes.
```

Palette:
```
#0b0a12 #12101b #1a161e #817f83 #3a324d #6a5a82 #ada4ba #797570 #e8e0c8 #f2eee1 #651a21 #c02a2a #dc8a8a
```

### Giant Rat (`giant_rat`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a giant rat, low to the ground, only about 12 pixels tall and 20 pixels long in the 32x32 canvas with empty space around it, hunched, matted brown-grey fur, long bare tail, yellow buck teeth, one torn ear. Color identity: dirty brown-grey fur, pink tail, yellow teeth.
```

Palette:
```
#19171c #423a3b #7a6a5e #b6ada6 #79555c #e8a0a0 #f2cbcb #756d44 #e0d070 #eee5b0 #2a2427 #4a3e36 #9b9590
```

### Wild Boar (`wild_boar`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a wild boar, four-legged, thick bristly fur, curved ivory tusks, head low ready to charge. Color identity: rust brown fur, dark mane ridge, ivory tusks.
```

Palette:
```
#1c1214 #4a2a21 #8a4a2a #bf9b8a #221719 #3a241a #938781 #7d7974 #f0e8d0 #f7f2e5 #59392a #a8683c #cfac94
```

### Cave Bear (`cave_bear`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a cave bear, large four-legged bear, shaggy dark brown fur, heavy paws with pale claws, scarred muzzle, rearing slightly. Color identity: dark brown fur, tan muzzle, pale claws.
```

Palette:
```
#141013 #32221e #5a3a24 #a49387 #695544 #c8a070 #e1cbb0 #797574 #e8e0d0 #f2eee5 #1c1518 #2e2018 #8c8480
```

### Sand Scorpion (`sand_scorpion`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a sand scorpion, eight legs, two big pincers, curved stinger tail raised over the back, armored plates. Color identity: sand tan and ochre armor, dark brown joints, venom green stinger tip.
```

Palette:
```
#26211e #6d5d44 #d0b070 #e5d4b0 #5d4221 #b07a2a #d4b68a #2a1d1c #4a3020 #9b8d84 #4a752c #8ae040 #bfee96
```

---

## Slimes

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `slime` | Slime | Custom | 32 | Proposed |
| `poison_slime` | Poison Slime | Custom | 32 | Proposed |
| `fire_slime` | Fire Slime | Custom | 32 | Proposed |
| `ice_slime` | Ice Slime | Custom | 32 | Proposed |
| `slimes` | Slimes (a cluster of small ones) | Custom | 32 | Proposed |
| `king_slime` | King Slime | Custom | **64** | Proposed |

A slime is a blob with a simple face. The same shape in a different color is fine as a first version: they can share the silhouette and differ in color and one detail.

### Slime (`slime`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a small slime, only about 14 pixels tall and 18 pixels wide in the 32x32 canvas with empty space around it, a wobbly translucent blob shaped like a rounded drop, two small dark eyes and a tiny mouth, a glossy highlight on top, a puddle at the base. Color identity: bright blue-teal jelly, lighter highlight, darker rim.
```

Palette:
```
#10242c #226570 #3ac0c8 #93dce1 #4a7983 #8ae8ee #bff2f6 #143248 #1e5a78 #83a4b5 #79848c #e8ffff #f2ffff
```

### Poison Slime (`poison_slime`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a small poison slime, only about 14 pixels tall and 18 pixels wide in the 32x32 canvas with empty space around it, a wobbly translucent blob, two angry eyes, bubbles rising inside it, dripping thick globs, a faint skull-shaped shadow within. Color identity: toxic purple jelly with bright lime bubbles and drips.
```

Palette:
```
#1c1028 #4a2264 #8a3ab0 #bf93d4 #617d2c #b8f040 #d8f796 #2a1441 #4a1e6a #9b83ad #75558c #e0a0ff #eecbff
```

### Fire Slime (`fire_slime`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a small fire slime, only about 14 pixels tall and 18 pixels wide in the 32x32 canvas with empty space around it, a blob of glowing molten jelly, two fierce eyes, small flames licking from the top, embers floating off, a scorched puddle at its base. Color identity: orange and red jelly, yellow core, black scorched rim.
```

Palette:
```
#2b1912 #7d421c #f07a20 #f7b684 #71221c #d83a20 #ea9384 #847131 #ffd84a #ffea9b #1a1218 #2a1a18 #8a8180
```

### Ice Slime (`ice_slime`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a small ice slime, only about 14 pixels tall and 18 pixels wide in the 32x32 canvas with empty space around it, a stiff blob of frozen jelly with small icicles on the top and sides, two calm eyes, frost on the base. Color identity: pale ice blue jelly, white frost, deep blue shadow.
```

Palette:
```
#202832 #597384 #a8dcf0 #cfecf7 #7d838c #f0fcff #f7fdff #1a325c #2a5aa0 #8aa4cb #3a5d7c #6ab0e0 #add4ee
```

### Slimes (`slimes`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a cluster of five tiny slimes huddled together on one spot, the whole cluster only about 22 pixels wide and 14 pixels tall in the 32x32 canvas with empty space around it, different small sizes, each with two dot eyes, a few merging at the edges. Color identity: bright blue-teal jelly, lighter highlights.
```

Palette:
```
#10242c #226570 #3ac0c8 #93dce1 #4a7983 #8ae8ee #bff2f6 #143248 #1e5a78 #83a4b5 #79848c #e8ffff #f2ffff
```
Meant for encounters that field a swarm of weak slimes as one unit-sized picture.

### King Slime (`king_slime`) HUGE, 64x64

Type: **Custom** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of a huge king slime, an enormous wobbling blob with a small golden crown sinking into its top, a bigger smug face, half-digested coins, a sword hilt and a helmet floating inside the jelly, dripping edges, a wide puddle. Color identity: royal blue jelly, gold crown and coins, dark blue shadow.
```

Palette:
```
#10172d #223a74 #3a6ad0 #93ade5 #755d28 #e0b038 #eed492 #121a41 #1a2a6a #818aad #4a5d84 #8ab0f0 #bfd4f7
```
I assumed the King Slime is huge like the Goblin King. Make it 32x32 if you prefer.

---

## People

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `bandit` | Bandit | Humanoid | 32 | Proposed |
| `bandit_archer` | Bandit Archer | Humanoid | 32 | Proposed |
| `bandit_leader` | Bandit Leader | Humanoid | 32 | Proposed |
| `mercenary` | Mercenary | Humanoid | 32 | Proposed |
| `witch` | Witch | Humanoid | 32 | Proposed |
| `cultist` | Cultist | Humanoid | 32 | Proposed |
| `dune_raider` | Dune Raider | Humanoid | 32 | In game |
| `fen_witch` | Fen Witch | Humanoid | 32 | In game |
| `dust_mage` | Dust Mage | Humanoid | 32 | In game |
| `storm_caller` | Storm Caller | Humanoid | 32 | In game |
| `frost_archer` | Frost Archer | Humanoid | 32 | In game |

### Bandit (`bandit`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a human bandit, rough stubbled face, a dark cloth mask pulled down, wary stance. Wears a patched brown leather jerkin, a ragged red neckerchief, holds a curved short sword. Color identity: worn brown leather, faded red scarf, dull steel.
```

Palette:
```
#191315 #422e25 #7a5232 #b6a08e #612229 #b83a3a #d89393 #4a4d59 #8a909a #bfc2c7 #221a1c #3a2a20 #938a84
```

### Bandit Archer (`bandit_archer`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a human bandit archer, hooded, narrow eyes, holding a short bow with an arrow nocked. Wears a dark green hooded cloak over leather, a quiver of arrows at the hip. Color identity: moss green cloak, brown leather, pale arrow feathers.
```

Palette:
```
#141916 #324229 #5a7a3a #a4b693 #422e25 #7a5232 #b6a08e #7d7974 #f0e8d0 #f7f2e5 #221a1c #3a2a20 #938a84
```

### Bandit Leader (`bandit_leader`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a human bandit leader, scarred cheek, eye patch, confident stance. Wears a dark red coat over chain mail, a feathered hat, two curved daggers. Color identity: crimson coat, dark steel, black hat with a white feather.
```

Palette:
```
#210d16 #5d1a29 #b02a3a #d48a93 #2a2d3a #4a505c #9b9fa5 #12101a #1a161c #817f82 #817f82 #f8f4ec #fbf9f5
```

### Mercenary (`mercenary`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a human mercenary, weathered and battle-hardened, short cropped hair, steady stance. Wears mismatched steel plates over a grey tunic, a heavy two-handed sword resting on the shoulder. Color identity: scuffed steel, slate grey cloth, brown straps.
```

Palette:
```
#1c1c25 #4a4d59 #8a909a #bfc2c7 #323643 #5a626e #a4a9af #422e25 #7a5232 #b6a08e #222430 #3a3e48 #93959a
```

### Witch (`witch`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a witch, hooked nose, long straggly dark hair under a tall crooked pointed hat, a crooked grin, idle stance holding a gnarled staff with a small green flame. Wears a ragged dark purple dress with a tattered shawl. Color identity: deep purple cloth, black hat, sickly green flame.
```

Palette:
```
#140d20 #321a49 #5a2a7a #a48ab6 #120f1b #1a141e #817e83 #3a7531 #6ae04a #adee9b #786355 #e6bc92 #f1dac3
```

### Cultist (`cultist`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a cultist, face hidden in a deep hood, hands raised in prayer with a dark glowing symbol between them. Wears a long black robe with a blood red sigil on the chest. Color identity: black robe, blood red sigil, violet glow.
```

Palette:
```
#0a0a12 #100e19 #16121a #7f7d81 #521221 #9a1a2a #c7818a #4a2a7c #8a4ae0 #bf9bee #322a40 #5a4a68 #a49bac
```

### Dune Raider (`dune_raider`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a desert raider, face wrapped in a sand colored scarf, only the eyes visible, curved scimitar in hand, light stance. Wears a loose tan robe with a dark leather belt and bracers. Color identity: sand tan cloth, indigo scarf trim, bright steel scimitar.
```

Palette:
```
#262120 #6d5d48 #d0b078 #e5d4b5 #222251 #3a3a8a #9393bf #717580 #d8e0e8 #eaeef2 #423228 #7a5a38 #b6a492
```

### Fen Witch (`fen_witch`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a swamp witch, grey-green skin, long wet tangled hair with reeds in it, glowing pale eyes, holding a staff hung with bones and a lantern. Wears a tattered moss-green robe. Color identity: murky green robe, grey-green skin, pale cyan glow.
```

Palette:
```
#121716 #2a3a29 #4a6a3a #9bad93 #4a5250 #8a9a88 #bfc7be #42797c #7ae8e0 #b6f2ee #1a2221 #2a3a2a #8a938a
```

### Dust Mage (`dust_mage`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a desert mage, a swirl of sand around the raised hand, face half hidden by a high collar, staff with a brown crystal. Wears an ochre robe with a wide sash. Color identity: ochre and burnt orange robe, brown crystal, pale sand swirls.
```

Palette:
```
#251d16 #694f29 #c8943a #e1c493 #693521 #c8602a #e1a88a #3a2720 #6a4428 #ad9889 #7b7160 #ecd8a8 #f5eacf
```

### Storm Caller (`storm_caller`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a storm caller, windswept hair, arms spread wide, small lightning arcs jumping between the hands, staff topped with a blue spark. Wears a dark blue robe with silver trim. Color identity: deep blue robe, silver trim, electric yellow-white lightning.
```

Palette:
```
#0d1022 #1a2451 #2a3e8a #8a95bf #696b78 #c8ccd8 #e1e3ea #817d3c #f8f060 #fbf7a8 #101531 #16204a #7f849b
```

### Frost Archer (`frost_archer`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG character of a northern archer, fur hood, frosted beard, holding a long bow with an ice-tipped arrow. Wears a white fur cloak over blue-grey leather. Color identity: white fur, steel-blue leather, icy cyan arrow tip.
```

Palette:
```
#2b2b33 #7d7f88 #f0f4f8 #f7f9fb #2a3a51 #4a6a8a #9badbf #4a7988 #8ae8f8 #bff2fb #4a3a31 #8a6a4a #bfad9b
```

---

## Undead

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `skeleton` | Skeleton | Humanoid | 32 | In game |
| `bone_knight` | Bone Knight | Humanoid | 32 | In game |
| `shade_archer` | Shade Archer | Humanoid | 32 | In game |
| `shadow_wraith` | Shadow Wraith | Humanoid | 32 | In game |
| `death_knight` | Death Knight | Humanoid | 32 | In game |
| `bone_lich` | Bone Lich | Humanoid | 32 | In game |
| `zombie` | Zombie | Humanoid | 32 | Proposed |
| `ghoul` | Ghoul | Humanoid | 32 | Proposed |
| `ghost` | Ghost | Custom | 32 | Proposed |
| `the_eternal` | The Eternal | Humanoid | **64** | In game |

### Skeleton (`skeleton`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a skeleton warrior, bare yellowed bones with a few rusted scraps of armor, glowing blue points in the eye sockets, holding a chipped sword and a cracked shield. Color identity: bone white and yellow, rust, cold blue eyes.
```

Palette:
```
#282728 #757164 #e0d8b0 #eeead4 #5d5749 #b0a47a #d4cdb6 #4a2a21 #8a4a2a #bf9b8a #326984 #5ac8f0 #a4e1f7
```

### Bone Knight (`bone_knight`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a skeletal knight, a skeleton in dark battered plate armor with a plumed helmet, glowing teal eyes, a long rusted sword. Color identity: dark iron armor, bone white, teal glow, tattered purple plume.
```

Palette:
```
#101019 #222431 #3a3e4a #93959b #797570 #e8e0c8 #f2eee1 #226d6c #3ad0c0 #93e5dc #3a1a51 #6a2a8a #ad8abf
```

### Shade Archer (`shade_archer`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a shade archer, a hooded ghostly figure fading into smoke below the waist, drawing a bow made of dark mist, two white glowing eyes. Color identity: near-black violet smoke, pale lilac highlights, white eyes.
```

Palette:
```
#0b0a15 #141024 #1e1630 #837f8d #322a4d #5a4a82 #a49bba #615980 #b8a8e8 #d8cff2 #81818c #f8f8ff #fbfbff
```

### Shadow Wraith (`shadow_wraith`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a shadow wraith, a tall hooded figure of living darkness with a ragged torn edge, long thin clawed hands reaching forward, no face, two pale glowing eyes. Color identity: black and deep violet, pale lilac eyes and claws.
```

Palette:
```
#090811 #0c0a17 #0e0a16 #7a787f #22163f #3a2266 #9385ab #615980 #b8a8e8 #d8cff2 #3a2a60 #6a4aa8 #ad9bcf
```

### Death Knight (`death_knight`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a death knight, a tall armored warrior in black spiked plate with a tattered cape, an empty helmet with green fire glowing inside, a huge cursed greatsword with a green glow. Color identity: black iron, dark crimson cape, toxic green fire.
```

Palette:
```
#0b0b12 #12121c #1a1a20 #818184 #420f20 #7a1428 #b67e89 #327524 #5ae030 #a4ee8d #2a2c38 #4a4e58 #9b9ea3
```

### Bone Lich (`bone_lich`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a bone lich, a skeletal sorcerer in a tattered robe, a jeweled crown on the skull, hovering slightly above the ground, one hand raised with a floating skull-shaped flame, a staff in the other. Color identity: bone white, deep purple robe, gold crown, cold green flame.
```

Palette:
```
#2a282c #797570 #e8e0c8 #f2eee1 #2a1a49 #4a2a7a #9b8ab6 #755d28 #e0b038 #eed492 #2a7950 #4ae888 #9bf2be
```

### Zombie (`zombie`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a zombie, a shambling rotting human with grey-green skin, torn clothes, one arm hanging, jaw slack, a stiff lurching stance. Color identity: grey-green skin, brown rags, dark red wounds.
```

Palette:
```
#191c1e #424a41 #7a8a6a #b6bfad #3a2a26 #6a4a34 #ad9b8f #4a1a21 #8a2a2a #bf8a8a #2a2e2c #4a5240 #9ba096
```

### Ghoul (`ghoul`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a ghoul, a thin hunched corpse-like creature with long claws, stretched pale skin over its ribs, hungry open mouth full of sharp teeth. Color identity: pale grey skin, dark sunken eyes, dirty yellow claws.
```

Palette:
```
#202028 #595a64 #a8aab0 #cfd0d4 #221e27 #3a3236 #938e90 #716540 #d8c068 #eadcac #3a3944 #6a6870 #adacb0
```

### Ghost (`ghost`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a ghost, a translucent floating figure in a flowing shroud ending in wisps, sad hollow eyes, one arm reaching out. Color identity: pale blue-white, soft cyan glow, darker blue shadow.
```

Palette:
```
#272a33 #717b88 #d8ecf8 #eaf5fb #4a7984 #8ae8f0 #bff2f7 #2a3d64 #4a70b0 #9bb0d4 #81848c #f8ffff #fbffff
```

### The Eternal (`the_eternal`) HUGE, 64x64

Type: **Humanoid** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of a colossal undead sovereign, a towering skeletal king in layered ancient armor and a crown of black spikes, seated posture rising from a throne of fused bones, empty sockets burning with pale white fire, a long spectral cape flowing behind. Color identity: aged ivory bone, tarnished gold, black iron, pale white fire.
```

Palette:
```
#282728 #756f63 #e0d4ae #eee7d2 #5d4a29 #b08a3a #d4bf93 #161621 #22222a #85858a #7f818c #f4f8ff #f9fbff
```

---

## Orcs, giants and ogres

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `orc_brute` | Orc Brute | Humanoid | 32 | In game |
| `orc_archer` | Orc Archer | Humanoid | 32 | Proposed |
| `troll` | Troll | Humanoid | 32 | Proposed |
| `ogre` | Ogre | Humanoid | **64** | Proposed |
| `frost_giant` | Frost Giant | Humanoid | **64** | In game |
| `ice_golem` | Ice Golem | Humanoid | 32 | In game |
| `rock_golem` | Rock Golem | Humanoid | 32 | In game |

### Orc Brute (`orc_brute`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of an orc brute, broad and muscular, green-grey skin, two lower tusks, a scarred brow, a heavy spiked club on the shoulder. Wears a studded leather harness and a dented iron shoulder plate. Color identity: olive green skin, brown leather, dark iron, bone tusks.
```

Palette:
```
#171916 #3a4229 #6a7a3a #adb693 #3a2a23 #6a4a2e #ad9b8c #2a2c38 #4a4e58 #9b9ea3 #797570 #e8e0c8 #f2eee1
```

### Orc Archer (`orc_archer`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of an orc archer, lean and tall for an orc, olive skin, tusks, drawing a heavy horn bow, war paint stripes on the face. Wears a hide vest with a bone necklace. Color identity: olive skin, rust red paint, tan hide, pale horn.
```

Palette:
```
#171916 #3a4229 #6a7a3a #adb693 #5d2521 #b0402a #d4968a #615241 #b89a6a #d8c7ad #797570 #e8e0c8 #f2eee1
```

### Troll (`troll`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a troll, tall, lanky arms down to the knees, mossy grey-green warty skin, a big drooping nose, a tree branch used as a club. Color identity: moss green-grey skin, brown wood, yellow eyes.
```

Palette:
```
#17191b #3a4239 #6a7a5a #adb6a4 #422d24 #7a5030 #b69f8d #796d29 #e8d03a #f2e593 #222526 #3a4034 #93968f
```

### Ogre (`ogre`) HUGE, 64x64

Type: **Humanoid** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of a huge ogre, a hulking one-eyed brute with a huge belly and thick arms, a wide jaw with two crooked lower teeth, a small head on a thick neck. Wears a rough hide kilt and a rope belt hung with skulls, carries an uprooted tree trunk studded with iron spikes as a club. Color identity: sickly tan-green skin, brown hide, dark iron spikes.
```

Palette:
```
#1e1e1b #525239 #9a9a5a #c7c7a4 #422e28 #7a5238 #b6a092 #222430 #3a3e48 #93959a #69696c #c8c8c0 #e1e1dc
```

### Frost Giant (`frost_giant`) HUGE, 64x64

Type: **Humanoid** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of a frost giant, a towering bearded giant with blue-white skin, a braided white beard with ice beads, a horned fur helmet, heavy fur and iron armor frosted over, holding a gigantic two-handed ice axe. Color identity: pale blue skin, white fur, steel grey iron, glowing cyan ice.
```

Palette:
```
#1c212e #4a5d78 #8ab0d8 #bfd4ea #7d7f88 #f0f4f8 #f7f9fb #3a3e4b #6a727e #adb1b8 #327988 #5ae8f8 #a4f2fb
```

### Ice Golem (`ice_golem`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of an ice golem, a squat humanoid shape made of stacked blocks of blue ice, jagged shoulder crystals, two glowing cyan eyes, heavy fists. Color identity: translucent blue ice, white cracks, bright cyan eyes.
```

Palette:
```
#192432 #426584 #7ac0f0 #b6dcf7 #7d838c #f0fcff #f7fdff #223d6c #3a70c0 #93b0dc #327d8c #5af0ff #a4f7ff
```

### Rock Golem (`rock_golem`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a rock golem, a stocky humanoid made of grey boulders held together by glowing orange runes, moss on the shoulders, big square fists. Color identity: warm grey stone, moss green, orange glowing runes.
```

Palette:
```
#1c1b20 #4a4748 #8a8478 #bfbbb5 #324229 #5a7a3a #a4b693 #7d421c #f07a20 #f7b684 #242226 #3e3a34 #95938f
```

---

## Swamp and forest

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `bog_lurker` | Bog Lurker | Humanoid | 32 | In game |
| `fen_wisp` | Fen Wisp | Custom | 32 | In game |
| `bog_hag` | Bog Hag | Humanoid | 32 | In game |
| `treant` | Treant | Humanoid | 32 | In game |
| `forest_stalker` | Forest Stalker | Humanoid | 32 | In game |
| `elder_treant` | Elder Treant | Humanoid | **64** | In game |
| `giant_frog` | Giant Frog | Quadruped | 32 | Proposed |
| `werewolf` | Werewolf | Humanoid | 32 | Proposed |

### Bog Lurker (`bog_lurker`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a bog lurker, a hunched swamp creature covered in mud and weeds, long dripping arms, a wide mouth with thin teeth, two round yellow eyes just above the waterline. Color identity: dark mud brown, algae green, bright yellow eyes.
```

Palette:
```
#121014 #2a2220 #4a3a28 #9b9389 #324221 #5a7a2a #a4b68a #7d7524 #f0e030 #f7ee8d #1a1718 #2a2418 #8a8780
```

### Fen Wisp (`fen_wisp`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a small fen wisp, only about 14 pixels tall in the 32x32 canvas with empty space around it, a floating ball of cold light with a trailing wispy tail and two tiny dark eyes inside, a thin ring of swamp mist around it. Color identity: pale green-white glow, teal mist, dark eyes.
```

Palette:
```
#272c2f #71817c #d8f8e0 #eafbee #22655c #3ac0a0 #93dccb #122229 #1a3a3a #819393 #597d70 #a8f0c8 #cff7e1
```

### Bog Hag (`bog_hag`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a bog hag, a stooped old swamp crone with green warty skin, long grey hair full of reeds, a crooked back, long fingers, a cackling mouth, holding a stained cauldron ladle. Wears a rotting dark shawl. Color identity: sick green skin, grey hair, dark brown rags, bright yellow eyes.
```

Palette:
```
#171c16 #3a4a29 #6a8a3a #adbf93 #595960 #a8a8a8 #cfcfcf #2a2120 #4a3828 #9b9289 #7d7524 #f0e030 #f7ee8d
```

### Treant (`treant`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a treant, a walking tree with two thick root legs, branches for arms, a bark face with deep set glowing amber eyes, leaves and a bird nest in the crown. Color identity: dark bark brown, leaf green, amber eyes.
```

Palette:
```
#141013 #32221d #5a3a22 #a49385 #2a4a21 #4a8a2a #9bbf8a #7d5921 #f0a82a #f7cf8a #1c1416 #2e1e14 #8c837e
```

### Forest Stalker (`forest_stalker`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a forest stalker, a lean, antlered beast-man crouching low, covered in moss and twigs, long claws, pale eye glints between the leaves. Color identity: moss green and bark brown, bone antlers, pale yellow eyes.
```

Palette:
```
#141916 #324229 #5a7a3a #a4b693 #3a2a21 #6a4a2a #ad9b8a #757168 #e0d8b8 #eeead8 #7d794c #f0e880 #f7f2b9
```

### Elder Treant (`elder_treant`) HUGE, 64x64

Type: **Humanoid** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of an ancient elder treant, an enormous gnarled tree walking on thick root legs, a deep carved bark face with long moss beard and glowing green eyes, wide twisted branch arms, a crown of dense leaves with hanging vines and a few glowing mushrooms on the trunk. Color identity: very dark bark brown, deep leaf green, glowing mushroom blue-green, golden eyes.
```

Palette:
```
#0d0b10 #1a1215 #2a1a12 #8a817d #1a3a21 #2a6a2a #8aad8a #227164 #3ad8b0 #93ead4 #7d6524 #f0c030 #f7dc8d
```

### Giant Frog (`giant_frog`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a giant frog, squatting, big bulging eyes, a wide mouth with a long pink tongue curling out, warty skin. Color identity: swamp green back, pale yellow belly, orange eyes.
```

Palette:
```
#121c16 #2a4a29 #4a8a3a #9bbf93 #7d7554 #f0e090 #f7eec2 #7d4a1c #f08a20 #f7bf84 #1a2a1e #2a4a24 #8a9b87
```

### Werewolf (`werewolf`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a werewolf, a hunched muscular wolf-headed beast on two legs, tattered trousers, long claws, matted dark fur, bared fangs, a low aggressive stance. Color identity: dark grey-brown fur, tattered blue-grey cloth, yellow eyes.
```

Palette:
```
#141218 #322a2d #5a4a42 #a49b97 #3a4255 #6a7a92 #adb6c3 #7d6d1c #f0d020 #f7e584 #1a171d #2a2422 #8a8785
```

---

## Desert, fire and drakes

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `flame_elemental` | Flame Elemental | Humanoid | 32 | In game |
| `cinder_knight` | Cinder Knight | Humanoid | 32 | In game |
| `sand_warden` | Sand Warden | Humanoid | 32 | In game |
| `wyvern` | Wyvern | Custom | **64** | Proposed |
| `ash_drake` | Ash Drake | Quadruped | 32 | In game |
| `dragon_wyrm` | Dragon Wyrm | Custom | **64** | In game |
| `dragon` | Dragon | Quadruped | **64** | Proposed |

### Flame Elemental (`flame_elemental`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a flame elemental, a humanoid shape made entirely of living fire, a roaring head of flame, two bright white eyes, glowing embers drifting off the shoulders, no legs but a column of fire. Color identity: orange and red flames, yellow core, white eyes.
```

Palette:
```
#2b1912 #7d421c #f07a20 #f7b684 #711a1c #d82a20 #ea8a84 #847739 #ffe45a #fff0a4 #84817c #fff8e0 #fffbee
```

### Cinder Knight (`cinder_knight`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a cinder knight, a knight in blackened plate armor with glowing orange seams like cooling lava, a smoldering visor slit, a charred cape, a broad sword trailing sparks. Color identity: charcoal black armor, lava orange seams, ash grey cape.
```

Palette:
```
#0c0c14 #171721 #24242a #87878a #7d3a1c #f06a20 #f7ad84 #4a4a54 #8a8a90 #bfbfc2 #2a2a35 #4a4a52 #9b9ba0
```

### Sand Warden (`sand_warden`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a sand warden, an ancient armored guardian made of sandstone and bronze, a tall headdress with a gold face mask, a long curved blade, sand trickling off its body. Color identity: sandstone tan, bronze, gold mask, turquoise gems.
```

Palette:
```
#262120 #6d5d48 #d0b078 #e5d4b5 #593a21 #a86a2a #cfad8a #7d6934 #f0c850 #f7e19f #22696c #3ac8c0 #93e1dc
```

### Wyvern (`wyvern`) HUGE, 64x64

Type: **Custom** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of a wyvern, a large two-legged dragon-like beast with leathery wings folded half open, a long barbed tail with a stinger tip, a long neck and a horned head, a hunting predator stance. Color identity: dusky green-brown scales, tan belly, red-orange wing membranes, bone horns.
```

Palette:
```
#171716 #3a3a29 #6a6a3a #adad93 #716550 #d8c088 #eadcbe #712d21 #d8502a #ea9f8a #797570 #e8e0c8 #f2eee1
```
Not as big as a dragon: if you want it smaller, 32x32 with the wings tucked.

### Ash Drake (`ash_drake`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of an ash drake, a small young dragon, four limbs and two small wings, a snout with smoke curling from the nostrils, a crest of short horns, ash grey scales with glowing embers between them. Color identity: ash grey scales, ember orange glow, charcoal wings.
```

Palette:
```
#1c1c23 #4a4a54 #8a8a90 #bfbfc2 #7d4220 #f07a28 #f7b689 #22222d #3a3a42 #939397 #171721 #24242a #87878a
```

### Dragon Wyrm (`dragon_wyrm`) HUGE, 64x64

Type: **Custom** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of a huge wyrm, a serpentine dragon with a long thick coiled body, small clawed forelegs, a spiked mane and a large horned head with a snarl, smoke pouring from its mouth, scales with glowing seams. Color identity: dark crimson scales, gold belly plates, orange glow.
```

Palette:
```
#1c0b13 #4a121e #8a1a24 #bf8187 #755d28 #e0b038 #eed492 #7d4220 #f07a28 #f7b689 #2a0c17 #4a0e16 #9b7a7f
```

### Dragon (`dragon`) HUGE, 64x64

Type: **Quadruped** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of a huge dragon, a four-legged winged dragon with a long neck, large horned head, wings half spread, a thick spiked tail wrapped around its feet, a threatening roar with a glow in the throat, a hoard-sized presence. Color identity: deep red scales, gold belly plates, orange fire glow, bone horns.
```

Palette:
```
#210d14 #5d1a21 #b02a2a #d48a8a #755d28 #e0b038 #eed492 #815221 #f89a2a #fbc78a #797570 #e8e0c8 #f2eee1
```

---

## Frozen north, spire and void

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `spire_seraph` | Spire Seraph | Humanoid | 32 | In game |
| `void_stalker` | Void Stalker | Quadruped | 32 | In game |
| `arcane_construct` | Arcane Construct | Humanoid | 32 | In game |
| `void_lord` | Void Lord | Custom | **64** | In game |
| `stone_gargoyle` | Stone Gargoyle | Custom | 32 | In game |
| `ancient_guardian` | Ancient Guardian | Humanoid | **64** | In game |

### Spire Seraph (`spire_seraph`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a fallen seraph, a tall winged angelic figure with cracked golden armor, six broken wings of pale light, a veiled face, floating slightly, a blade of white light. Color identity: white and gold, pale blue glow, cracked grey stone patches.
```

Palette:
```
#2b2b30 #7f7d7e #f4f0e4 #f9f7f0 #755d28 #e0b038 #eed492 #4a6988 #8ac8f8 #bfe1fb #4a4c57 #8a8e96 #bfc1c5
```

### Void Stalker (`void_stalker`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a void stalker, a lean, long-limbed creature crouching on four limbs, a smooth featureless head with a vertical glowing slit, a body that seems partly missing, drifting black particles. Color identity: black and deep purple, magenta glow.
```

Palette:
```
#090811 #0c0916 #0e0814 #7a777e #2a1249 #4a1a7a #9b81b6 #792278 #e83ad8 #f293ea #1a122b #2a1a3e #8a8195
```

### Arcane Construct (`arcane_construct`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of an arcane construct, a metal and crystal automaton with floating hands, a glowing blue crystal core visible in the chest, runes on the plates, a faceplate with one bright eye. Color identity: bronze and steel plates, bright blue crystal and runes.
```

Palette:
```
#211a16 #5d4529 #b0803a #d4b993 #4a4e5b #8a929e #bfc3ca #225288 #3a9af8 #93c7fb #242632 #3e424c #95979d
```

### Void Lord (`void_lord`) HUGE, 64x64

Type: **Custom** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of a void lord, a towering robed figure of darkness with a crown of floating black shards, six long arms, a hole in the chest swirling with stars, no face, only two violet burning points. Color identity: black, deep indigo, violet and magenta light, small white stars.
```

Palette:
```
#080811 #0a0816 #0a0614 #78767e #1a1a49 #2a2a7a #8a8ab6 #522a80 #9a4ae8 #c79bf2 #792278 #e83ad8 #f293ea
```

### Stone Gargoyle (`stone_gargoyle`)

Type: **Custom** · Size: **32x32**

```
Pixel art fantasy RPG monster of a stone gargoyle, a crouching winged statue with a horned grinning face, bat-like stone wings half open, clawed hands gripping the ground, cracks and moss on the body. Color identity: cool grey stone, moss green, glowing red eyes.
```

Palette:
```
#191a23 #424653 #7a828e #b6bac1 #324229 #5a7a3a #a4b693 #791d24 #e83030 #f28d8d #242632 #3e424c #95979d
```

### Ancient Guardian (`ancient_guardian`) HUGE, 64x64

Type: **Humanoid** · Size: **64x64 (huge)**

```
Pixel art fantasy RPG monster of an ancient guardian, a giant stone and bronze warrior statue come to life, helmet with a narrow glowing visor, a huge tower shield carved with old runes and a giant mace, thick ruined armor with vines and cracks. Color identity: weathered grey stone, tarnished bronze, golden rune glow.
```

Palette:
```
#19191f #424246 #7a7a74 #b6b6b3 #594529 #a8803a #cfb993 #816d30 #f8d048 #fbe59a #2a2a2e #4a4a44 #9b9b98
```

---

## Summons (heroes' allies; also 32x32)

| id | Name | Type | Size | Status |
|---|---|---|---|---|
| `imp` | Imp | Humanoid | 32 | In game |
| `skeleton` | Skeleton (the necromancer's) | Humanoid | 32 | In game (shared with the enemy one) |

### Imp (`imp`)

Type: **Humanoid** · Size: **32x32**

```
Pixel art fantasy RPG monster of a tiny imp, much smaller than a human, only about 16 pixels tall in the 32x32 canvas with empty space around it, a small red demon with tiny bat wings, little horns, a pointed tail, a mischievous grin, hovering a little above the ground, a small flame in one hand. Color identity: bright red skin, dark red wings, orange flame, yellow eyes.
```

Palette:
```
#270d14 #711a21 #d82a2a #ea8a8a #421219 #7a1a1a #b68181 #814d21 #f8902a #fbc28a #81752c #f8e040 #fbee96
```
The summoned skeleton uses the same file as the enemy skeleton (`skeleton.png`); make it a bit paler or give it a blue tint if the two need to be told apart. The Necromancer's **Army of the Dead** (the "Risen") uses `skeleton.png` too.

### Voidwalker (`voidwalker`)

Type: **Humanoid** · Size: **32x32** · Warlock's Summon Voidwalker (a tank that taunts)

```
Pixel art fantasy RPG monster of a voidwalker, a hulking shadow demon with broad shoulders and heavy arms, no legs, its lower body a swirl of dark smoke, glowing violet eyes, bracers of dark iron on its wrists, standing guard. Color identity: deep indigo body, violet glow, dark iron.
```

Palette:
```
#100c1c #22183a #3a2a66 #5a46a0 #8a6ad0 #b070f0 #d8b8ff #2a2630 #4a4652 #8a8494
```

### Infernal (`infernal`) HUGE, 64x64

Type: **Humanoid** · Size: **64x64** · Warlock's Summon Infernal (crashes down, fire and a stun around it)

```
Pixel art fantasy RPG monster of an infernal, a giant golem of black volcanic rock with molten cracks glowing through its body, fists like boulders, burning green-orange fire on its head and shoulders, standing in a small crater. Color identity: black rock, orange lava cracks, yellow-green flames.
```

Palette:
```
#120e0c #2a2420 #4a4038 #6a5a4a #8a2a10 #d0501a #f08a3a #f8c040 #a8d040 #f5ecb0
```

### Skeleton Archer (`skeleton_archer`)

Type: **Humanoid** · Size: **32x32** · Necromancer's Raise Archers (two at a time)

```
Pixel art fantasy RPG monster of a skeleton archer, thin bones, a tattered hood, a short bone bow drawn with an arrow ready, a quiver on the back, faint blue light in the eye sockets. Color identity: pale bone, grey cloth, cold blue glow.
```

Palette:
```
#1c1c22 #3a3a44 #6a6a74 #a8a49a #d7d2c4 #f5f0e0 #2a4a6a #5ab0f0 #6b4a2e
```

### Totem of Wrath (`totem`)

Type: **object** (custom generation) · Size: **32x32** · Shaman's Totem of Wrath (does not move, throws storm bolts)

```
Pixel art fantasy RPG object, a carved wooden totem pole about as tall as a person, three stacked fierce faces painted blue and white, small feathers on top, crackling blue lightning around the top face, planted in the ground. Color identity: brown wood, blue and white paint, bright electric blue.
```

Palette:
```
#2a1a10 #5a3e2b #8a6a44 #c9a46a #1a2a4a #3a7ad0 #9fc3ff #f0d84a #f5ecb0
```

## Druid forms (32x32)

Bear Form and Wolf Form change the druid's picture for the fight. The game looks for
`apps/web/public/sprites/enemies/<race>_druid_<form>_se.png` first (one per race, for example
`elf_druid_bear_se.png`), then a shared `<form>_se.png` (`bear_se.png`, `wolf_se.png`) for every race.
Without either, it draws the druid's own picture tinted (brown for the bear, grey for the wolf) and a
little bigger. A shared bear and wolf are enough to start; the race ones can come later (a bit of the
race's colours in the fur, a carved bone charm, a leaf crown).

### Bear form (`bear`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a big brown bear standing on all fours, heavy shoulders, thick fur, a few green leaves and a wooden charm tangled in its fur showing it is a shapeshifted druid, calm green eyes. Color identity: warm brown fur, moss green leaves, dark claws.
```

Palette:
```
#1f140c #3a2618 #5a3e2b #7a5a3e #a8825a #2a4a1f #4a7a2a #8ac04a #1c1e14 #d7d2c4
```

### Wolf form (`wolf`)

Type: **Quadruped** · Size: **32x32**

```
Pixel art fantasy RPG monster of a lean grey wolf in mid stride, long legs, pointed ears, a few green leaves and a small bone charm on a cord around the neck showing it is a shapeshifted druid, bright green eyes. Color identity: silver grey fur, moss green leaves, white muzzle.
```

Palette:
```
#1c1c22 #3a3a44 #6a6a74 #9aa4b0 #c9c3b6 #f5f0e0 #2a4a1f #4a7a2a #8ac04a
```

---

## To do and wishes

- Draw the **Goblin** first and use it as the style character for the rest.
- Make the first **64x64** one (the Goblin King) before the others so the size and the diamond footprint can be checked in the game.
- Say which ones you do not like and I will change the names, the sizes (32 or 64) and the prompts. Add any enemy you think of at the end of a table: an id (lowercase, underscores), a name, a size.
- When a proposed enemy gets a sprite it is also added to `packages/world/src/monsters.ts` with its stats, skills and the zones where it lives, so it shows up in the game.
