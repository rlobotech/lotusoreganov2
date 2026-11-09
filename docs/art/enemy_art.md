# Enemy Art: Monsters and Bosses

## Where the game looks for the pictures

Enemy pictures go in `apps/web/public/sprites/<id>.png` (for example `goblin.png`, `goblin_king.png`). The id is the monster's `sprite` field in `packages/world/src/monsters.ts` (it is the same as the monster id). Summons use the same folder (`imp.png`, `skeleton.png`). A missing file is skipped: the scene draws a placeholder figure, so art can be added one enemy at a time.

Like the heroes, an enemy is drawn **facing south-east**. The scene flips it to face west (enemies stand on the right of the arena and look left), so draw it once, looking down and to the right.

An optional portrait (the picture in the turn order and the battle HUD) goes in `apps/web/public/portraits/<id>.png`, 32x32. Without one the HUD shows a badge with the first letter of the name.

## Sizes

| Size | Sprite | Space in the arena | Used for |
|---|---|---|---|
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
- Color palette: paste the **Palette** hint of the enemy if given. Max colours: No limit.

Prompts only describe the creature (look, stance, gear, color identity). Style, size, view and palette come from the settings above. Enemies should read at a glance on the green arena floor and next to each other: strong silhouette, one clear color identity each, and a **different color or shape from the heroes' side**. Avoid green for enemies that stand on grass (goblins are the exception, make them a darker, yellower green than the floor).

All prompts start with "Pixel art fantasy RPG monster of" or "Pixel art fantasy RPG character of" and end with the color identity, like the heroes' prompts.

## How to read the tables

- **In game** = the monster exists in `monsters.ts` today and its sprite file is waiting.
- **Proposed** = not in the game yet; I made up the name and the look so there is something to draw. Rename or drop freely: the id is only used when the monster is added to the game.
- **Size** is 32 or 64 (huge).

---

## Goblins

| id | Name | Size | Status |
|---|---|---|---|
| `goblin` | Goblin | 32 | In game |
| `goblin_archer` | Goblin Archer | 32 | In game |
| `hobgoblin` | Hobgoblin | 32 | Proposed |
| `goblin_shaman` | Goblin Shaman | 32 | Proposed |
| `goblin_king` | Goblin King | **64** | In game |

### Goblin (`goblin`)
```
Pixel art fantasy RPG monster of a goblin, small and hunched, big pointed ears, long nose, sharp teeth, idle stance. Wears a ragged leather vest and a patched loincloth, holds a rusty short blade in one hand. Color identity: sickly yellow-green skin, brown leather, rusty orange metal.
```

### Goblin Archer (`goblin_archer`)
```
Pixel art fantasy RPG monster of a goblin archer, small and lean, big pointed ears, sly grin, idle stance with a crude short bow held ready and a bundle of arrows on the back. Wears a hooded scrap-cloth cape and wrapped feet. Color identity: yellow-green skin, dull olive cloth, pale wood and bone arrows.
```

### Hobgoblin (`hobgoblin`)
```
Pixel art fantasy RPG monster of a hobgoblin, taller and broader than a goblin, muscular, flat nose and tusk-like teeth, disciplined stance. Wears dented iron plates and a studded leather cap, carries a notched sword and a battered round shield. Color identity: dull orange-brown skin, dark iron, red war paint.
```

### Goblin Shaman (`goblin_shaman`)
```
Pixel art fantasy RPG monster of a goblin shaman, small and thin, oversized pointed ears, bone and feather trinkets, holding a twisted staff topped with a skull that glows faintly. Wears a ragged robe of patched furs. Color identity: yellow-green skin, purple robe, pale teal glow.
```

### Goblin King (`goblin_king`) HUGE, 64x64
```
Pixel art fantasy RPG monster of a huge goblin king, twice the size of a goblin, bloated and powerful, large pointed ears, jagged crown of bent iron and bones, tusks, idle stance. Wears a heavy fur-trimmed cape over scavenged plate, holds a giant notched cleaver. Color identity: deep green skin, dark iron, red and gold stolen finery.
```

---

## Beasts

| id | Name | Size | Status |
|---|---|---|---|
| `wolf` | Wolf | 32 | In game |
| `dire_wolf` | Dire Wolf | 32 | In game |
| `frost_wolf` | Frost Wolf | 32 | In game |
| `magma_hound` | Magma Hound | 32 | In game |
| `giant_spider` | Giant Spider | 32 | Proposed |
| `giant_rat` | Giant Rat | 32 | Proposed |
| `boar` | Wild Boar | 32 | Proposed |
| `bear` | Cave Bear | 32 | Proposed |
| `sand_scorpion` | Sand Scorpion | 32 | In game |

### Wolf (`wolf`)
```
Pixel art fantasy RPG monster of a wolf, lean four-legged predator, grey fur with a lighter belly, bared teeth, low snarling stance. Color identity: cool grey fur, pale cream belly, red eyes.
```

### Dire Wolf (`dire_wolf`)
```
Pixel art fantasy RPG monster of a dire wolf, a wolf much larger and heavier than a normal one, shaggy near-black fur, scarred snout, glowing amber eyes, low menacing stance. Color identity: charcoal fur, dirty white mane, amber eyes.
```

### Frost Wolf (`frost_wolf`)
```
Pixel art fantasy RPG monster of a frost wolf, four-legged predator, white and ice-blue fur with frost crystals on the back, breath mist, bared teeth. Color identity: snow white fur, ice blue crystals, pale cyan eyes.
```

### Magma Hound (`magma_hound`)
```
Pixel art fantasy RPG monster of a magma hound, four-legged hound made of black cracked rock with glowing orange lava seams, smoking jaws, low charging stance. Color identity: basalt black, lava orange, ember yellow.
```

### Giant Spider (`giant_spider`)
```
Pixel art fantasy RPG monster of a giant spider, eight long legs, swollen dark body with a pale hourglass mark, glinting fangs, six small red eyes. Color identity: near-black body, dusty purple legs, pale bone mark, red eyes.
```

### Giant Rat (`giant_rat`)
```
Pixel art fantasy RPG monster of a giant rat, hunched, matted brown-grey fur, long bare tail, yellow buck teeth, one torn ear. Color identity: dirty brown-grey fur, pink tail, yellow teeth.
```

### Wild Boar (`boar`)
```
Pixel art fantasy RPG monster of a wild boar, four-legged, thick bristly fur, curved ivory tusks, head low ready to charge. Color identity: rust brown fur, dark mane ridge, ivory tusks.
```

### Cave Bear (`bear`)
```
Pixel art fantasy RPG monster of a cave bear, large four-legged bear, shaggy dark brown fur, heavy paws with pale claws, scarred muzzle, rearing slightly. Color identity: dark brown fur, tan muzzle, pale claws.
```

### Sand Scorpion (`sand_scorpion`)
```
Pixel art fantasy RPG monster of a sand scorpion, eight legs, two big pincers, curved stinger tail raised over the back, armored plates. Color identity: sand tan and ochre armor, dark brown joints, venom green stinger tip.
```

---

## Slimes

| id | Name | Size | Status |
|---|---|---|---|
| `slime` | Slime | 32 | Proposed |
| `poison_slime` | Poison Slime | 32 | Proposed |
| `fire_slime` | Fire Slime | 32 | Proposed |
| `ice_slime` | Ice Slime | 32 | Proposed |
| `slimes` | Slimes (a cluster of small ones) | 32 | Proposed |
| `king_slime` | King Slime | **64** | Proposed |

A slime is a blob with a simple face. The same shape in a different color is fine as a first version: they can share the silhouette and differ in color and one detail.

### Slime (`slime`)
```
Pixel art fantasy RPG monster of a slime, a wobbly translucent blob shaped like a rounded drop, two small dark eyes and a tiny mouth, a glossy highlight on top, a puddle at the base. Color identity: bright blue-teal jelly, lighter highlight, darker rim.
```

### Poison Slime (`poison_slime`)
```
Pixel art fantasy RPG monster of a poison slime, a wobbly translucent blob, two angry eyes, bubbles rising inside it, dripping thick globs, a faint skull-shaped shadow within. Color identity: toxic purple jelly with bright lime bubbles and drips.
```

### Fire Slime (`fire_slime`)
```
Pixel art fantasy RPG monster of a fire slime, a blob of glowing molten jelly, two fierce eyes, small flames licking from the top, embers floating off, a scorched puddle at its base. Color identity: orange and red jelly, yellow core, black scorched rim.
```

### Ice Slime (`ice_slime`)
```
Pixel art fantasy RPG monster of an ice slime, a stiff blob of frozen jelly with small icicles on the top and sides, two calm eyes, frost on the base. Color identity: pale ice blue jelly, white frost, deep blue shadow.
```

### Slimes (`slimes`)
```
Pixel art fantasy RPG monster of a cluster of five tiny slimes huddled together on one spot, different small sizes, each with two dot eyes, a few merging at the edges. Color identity: bright blue-teal jelly, lighter highlights.
```
Meant for encounters that field a swarm of weak slimes as one unit-sized picture.

### King Slime (`king_slime`) HUGE, 64x64
```
Pixel art fantasy RPG monster of a huge king slime, an enormous wobbling blob with a small golden crown sinking into its top, a bigger smug face, half-digested coins, a sword hilt and a helmet floating inside the jelly, dripping edges, a wide puddle. Color identity: royal blue jelly, gold crown and coins, dark blue shadow.
```
I assumed the King Slime is huge like the Goblin King. Make it 32x32 if you prefer.

---

## People

| id | Name | Size | Status |
|---|---|---|---|
| `bandit` | Bandit | 32 | Proposed |
| `bandit_archer` | Bandit Archer | 32 | Proposed |
| `bandit_leader` | Bandit Leader | 32 | Proposed |
| `mercenary` | Mercenary | 32 | Proposed |
| `witch` | Witch | 32 | Proposed |
| `cultist` | Cultist | 32 | Proposed |
| `dune_raider` | Dune Raider | 32 | In game |
| `fen_witch` | Fen Witch | 32 | In game |
| `dust_mage` | Dust Mage | 32 | In game |
| `storm_caller` | Storm Caller | 32 | In game |
| `frost_archer` | Frost Archer | 32 | In game |

### Bandit (`bandit`)
```
Pixel art fantasy RPG character of a human bandit, rough stubbled face, a dark cloth mask pulled down, wary stance. Wears a patched brown leather jerkin, a ragged red neckerchief, holds a curved short sword. Color identity: worn brown leather, faded red scarf, dull steel.
```

### Bandit Archer (`bandit_archer`)
```
Pixel art fantasy RPG character of a human bandit archer, hooded, narrow eyes, holding a short bow with an arrow nocked. Wears a dark green hooded cloak over leather, a quiver of arrows at the hip. Color identity: moss green cloak, brown leather, pale arrow feathers.
```

### Bandit Leader (`bandit_leader`)
```
Pixel art fantasy RPG character of a human bandit leader, scarred cheek, eye patch, confident stance. Wears a dark red coat over chain mail, a feathered hat, two curved daggers. Color identity: crimson coat, dark steel, black hat with a white feather.
```

### Mercenary (`mercenary`)
```
Pixel art fantasy RPG character of a human mercenary, weathered and battle-hardened, short cropped hair, steady stance. Wears mismatched steel plates over a grey tunic, a heavy two-handed sword resting on the shoulder. Color identity: scuffed steel, slate grey cloth, brown straps.
```

### Witch (`witch`)
```
Pixel art fantasy RPG character of a witch, hooked nose, long straggly dark hair under a tall crooked pointed hat, a crooked grin, idle stance holding a gnarled staff with a small green flame. Wears a ragged dark purple dress with a tattered shawl. Color identity: deep purple cloth, black hat, sickly green flame.
```

### Cultist (`cultist`)
```
Pixel art fantasy RPG character of a cultist, face hidden in a deep hood, hands raised in prayer with a dark glowing symbol between them. Wears a long black robe with a blood red sigil on the chest. Color identity: black robe, blood red sigil, violet glow.
```

### Dune Raider (`dune_raider`)
```
Pixel art fantasy RPG character of a desert raider, face wrapped in a sand colored scarf, only the eyes visible, curved scimitar in hand, light stance. Wears a loose tan robe with a dark leather belt and bracers. Color identity: sand tan cloth, indigo scarf trim, bright steel scimitar.
```

### Fen Witch (`fen_witch`)
```
Pixel art fantasy RPG character of a swamp witch, grey-green skin, long wet tangled hair with reeds in it, glowing pale eyes, holding a staff hung with bones and a lantern. Wears a tattered moss-green robe. Color identity: murky green robe, grey-green skin, pale cyan glow.
```

### Dust Mage (`dust_mage`)
```
Pixel art fantasy RPG character of a desert mage, a swirl of sand around the raised hand, face half hidden by a high collar, staff with a brown crystal. Wears an ochre robe with a wide sash. Color identity: ochre and burnt orange robe, brown crystal, pale sand swirls.
```

### Storm Caller (`storm_caller`)
```
Pixel art fantasy RPG character of a storm caller, windswept hair, arms spread wide, small lightning arcs jumping between the hands, staff topped with a blue spark. Wears a dark blue robe with silver trim. Color identity: deep blue robe, silver trim, electric yellow-white lightning.
```

### Frost Archer (`frost_archer`)
```
Pixel art fantasy RPG character of a northern archer, fur hood, frosted beard, holding a long bow with an ice-tipped arrow. Wears a white fur cloak over blue-grey leather. Color identity: white fur, steel-blue leather, icy cyan arrow tip.
```

---

## Undead

| id | Name | Size | Status |
|---|---|---|---|
| `skeleton` | Skeleton | 32 | In game |
| `bone_knight` | Bone Knight | 32 | In game |
| `shade_archer` | Shade Archer | 32 | In game |
| `shadow_wraith` | Shadow Wraith | 32 | In game |
| `death_knight` | Death Knight | 32 | In game |
| `bone_lich` | Bone Lich | 32 | In game |
| `zombie` | Zombie | 32 | Proposed |
| `ghoul` | Ghoul | 32 | Proposed |
| `ghost` | Ghost | 32 | Proposed |
| `the_eternal` | The Eternal | **64** | In game |

### Skeleton (`skeleton`)
```
Pixel art fantasy RPG monster of a skeleton warrior, bare yellowed bones with a few rusted scraps of armor, glowing blue points in the eye sockets, holding a chipped sword and a cracked shield. Color identity: bone white and yellow, rust, cold blue eyes.
```

### Bone Knight (`bone_knight`)
```
Pixel art fantasy RPG monster of a skeletal knight, a skeleton in dark battered plate armor with a plumed helmet, glowing teal eyes, a long rusted sword. Color identity: dark iron armor, bone white, teal glow, tattered purple plume.
```

### Shade Archer (`shade_archer`)
```
Pixel art fantasy RPG monster of a shade archer, a hooded ghostly figure fading into smoke below the waist, drawing a bow made of dark mist, two white glowing eyes. Color identity: near-black violet smoke, pale lilac highlights, white eyes.
```

### Shadow Wraith (`shadow_wraith`)
```
Pixel art fantasy RPG monster of a shadow wraith, a tall hooded figure of living darkness with a ragged torn edge, long thin clawed hands reaching forward, no face, two pale glowing eyes. Color identity: black and deep violet, pale lilac eyes and claws.
```

### Death Knight (`death_knight`)
```
Pixel art fantasy RPG monster of a death knight, a tall armored warrior in black spiked plate with a tattered cape, an empty helmet with green fire glowing inside, a huge cursed greatsword with a green glow. Color identity: black iron, dark crimson cape, toxic green fire.
```

### Bone Lich (`bone_lich`)
```
Pixel art fantasy RPG monster of a bone lich, a skeletal sorcerer in a tattered robe, a jeweled crown on the skull, hovering slightly above the ground, one hand raised with a floating skull-shaped flame, a staff in the other. Color identity: bone white, deep purple robe, gold crown, cold green flame.
```

### Zombie (`zombie`)
```
Pixel art fantasy RPG monster of a zombie, a shambling rotting human with grey-green skin, torn clothes, one arm hanging, jaw slack, a stiff lurching stance. Color identity: grey-green skin, brown rags, dark red wounds.
```

### Ghoul (`ghoul`)
```
Pixel art fantasy RPG monster of a ghoul, a thin hunched corpse-like creature with long claws, stretched pale skin over its ribs, hungry open mouth full of sharp teeth. Color identity: pale grey skin, dark sunken eyes, dirty yellow claws.
```

### Ghost (`ghost`)
```
Pixel art fantasy RPG monster of a ghost, a translucent floating figure in a flowing shroud ending in wisps, sad hollow eyes, one arm reaching out. Color identity: pale blue-white, soft cyan glow, darker blue shadow.
```

### The Eternal (`the_eternal`) HUGE, 64x64
```
Pixel art fantasy RPG monster of a colossal undead sovereign, a towering skeletal king in layered ancient armor and a crown of black spikes, seated posture rising from a throne of fused bones, empty sockets burning with pale white fire, a long spectral cape flowing behind. Color identity: aged ivory bone, tarnished gold, black iron, pale white fire.
```

---

## Orcs, giants and ogres

| id | Name | Size | Status |
|---|---|---|---|
| `orc_brute` | Orc Brute | 32 | In game |
| `orc_archer` | Orc Archer | 32 | Proposed |
| `troll` | Troll | 32 | Proposed |
| `ogre` | Ogre | **64** | Proposed |
| `frost_giant` | Frost Giant | **64** | In game |
| `ice_golem` | Ice Golem | 32 | In game |
| `rock_golem` | Rock Golem | 32 | In game |

### Orc Brute (`orc_brute`)
```
Pixel art fantasy RPG monster of an orc brute, broad and muscular, green-grey skin, two lower tusks, a scarred brow, a heavy spiked club on the shoulder. Wears a studded leather harness and a dented iron shoulder plate. Color identity: olive green skin, brown leather, dark iron, bone tusks.
```

### Orc Archer (`orc_archer`)
```
Pixel art fantasy RPG monster of an orc archer, lean and tall for an orc, olive skin, tusks, drawing a heavy horn bow, war paint stripes on the face. Wears a hide vest with a bone necklace. Color identity: olive skin, rust red paint, tan hide, pale horn.
```

### Troll (`troll`)
```
Pixel art fantasy RPG monster of a troll, tall, lanky arms down to the knees, mossy grey-green warty skin, a big drooping nose, a tree branch used as a club. Color identity: moss green-grey skin, brown wood, yellow eyes.
```

### Ogre (`ogre`) HUGE, 64x64
```
Pixel art fantasy RPG monster of a huge ogre, a hulking one-eyed brute with a huge belly and thick arms, a wide jaw with two crooked lower teeth, a small head on a thick neck. Wears a rough hide kilt and a rope belt hung with skulls, carries an uprooted tree trunk studded with iron spikes as a club. Color identity: sickly tan-green skin, brown hide, dark iron spikes.
```

### Frost Giant (`frost_giant`) HUGE, 64x64
```
Pixel art fantasy RPG monster of a frost giant, a towering bearded giant with blue-white skin, a braided white beard with ice beads, a horned fur helmet, heavy fur and iron armor frosted over, holding a gigantic two-handed ice axe. Color identity: pale blue skin, white fur, steel grey iron, glowing cyan ice.
```

### Ice Golem (`ice_golem`)
```
Pixel art fantasy RPG monster of an ice golem, a squat humanoid shape made of stacked blocks of blue ice, jagged shoulder crystals, two glowing cyan eyes, heavy fists. Color identity: translucent blue ice, white cracks, bright cyan eyes.
```

### Rock Golem (`rock_golem`)
```
Pixel art fantasy RPG monster of a rock golem, a stocky humanoid made of grey boulders held together by glowing orange runes, moss on the shoulders, big square fists. Color identity: warm grey stone, moss green, orange glowing runes.
```

---

## Swamp and forest

| id | Name | Size | Status |
|---|---|---|---|
| `bog_lurker` | Bog Lurker | 32 | In game |
| `fen_wisp` | Fen Wisp | 32 | In game |
| `bog_hag` | Bog Hag | 32 | In game |
| `treant` | Treant | 32 | In game |
| `forest_stalker` | Forest Stalker | 32 | In game |
| `elder_treant` | Elder Treant | **64** | In game |
| `giant_frog` | Giant Frog | 32 | Proposed |
| `werewolf` | Werewolf | 32 | Proposed |

### Bog Lurker (`bog_lurker`)
```
Pixel art fantasy RPG monster of a bog lurker, a hunched swamp creature covered in mud and weeds, long dripping arms, a wide mouth with thin teeth, two round yellow eyes just above the waterline. Color identity: dark mud brown, algae green, bright yellow eyes.
```

### Fen Wisp (`fen_wisp`)
```
Pixel art fantasy RPG monster of a fen wisp, a floating ball of cold light with a trailing wispy tail and two tiny dark eyes inside, a thin ring of swamp mist around it. Color identity: pale green-white glow, teal mist, dark eyes.
```

### Bog Hag (`bog_hag`)
```
Pixel art fantasy RPG monster of a bog hag, a stooped old swamp crone with green warty skin, long grey hair full of reeds, a crooked back, long fingers, a cackling mouth, holding a stained cauldron ladle. Wears a rotting dark shawl. Color identity: sick green skin, grey hair, dark brown rags, bright yellow eyes.
```

### Treant (`treant`)
```
Pixel art fantasy RPG monster of a treant, a walking tree with two thick root legs, branches for arms, a bark face with deep set glowing amber eyes, leaves and a bird nest in the crown. Color identity: dark bark brown, leaf green, amber eyes.
```

### Forest Stalker (`forest_stalker`)
```
Pixel art fantasy RPG monster of a forest stalker, a lean, antlered beast-man crouching low, covered in moss and twigs, long claws, pale eye glints between the leaves. Color identity: moss green and bark brown, bone antlers, pale yellow eyes.
```

### Elder Treant (`elder_treant`) HUGE, 64x64
```
Pixel art fantasy RPG monster of an ancient elder treant, an enormous gnarled tree walking on thick root legs, a deep carved bark face with long moss beard and glowing green eyes, wide twisted branch arms, a crown of dense leaves with hanging vines and a few glowing mushrooms on the trunk. Color identity: very dark bark brown, deep leaf green, glowing mushroom blue-green, golden eyes.
```

### Giant Frog (`giant_frog`)
```
Pixel art fantasy RPG monster of a giant frog, squatting, big bulging eyes, a wide mouth with a long pink tongue curling out, warty skin. Color identity: swamp green back, pale yellow belly, orange eyes.
```

### Werewolf (`werewolf`)
```
Pixel art fantasy RPG monster of a werewolf, a hunched muscular wolf-headed beast on two legs, tattered trousers, long claws, matted dark fur, bared fangs, a low aggressive stance. Color identity: dark grey-brown fur, tattered blue-grey cloth, yellow eyes.
```

---

## Desert, fire and drakes

| id | Name | Size | Status |
|---|---|---|---|
| `flame_elemental` | Flame Elemental | 32 | In game |
| `cinder_knight` | Cinder Knight | 32 | In game |
| `sand_warden` | Sand Warden | 32 | In game |
| `wyvern` | Wyvern | **64** | Proposed |
| `ash_drake` | Ash Drake | 32 | In game |
| `dragon_wyrm` | Dragon Wyrm | **64** | In game |
| `dragon` | Dragon | **64** | Proposed |

### Flame Elemental (`flame_elemental`)
```
Pixel art fantasy RPG monster of a flame elemental, a humanoid shape made entirely of living fire, a roaring head of flame, two bright white eyes, glowing embers drifting off the shoulders, no legs but a column of fire. Color identity: orange and red flames, yellow core, white eyes.
```

### Cinder Knight (`cinder_knight`)
```
Pixel art fantasy RPG monster of a cinder knight, a knight in blackened plate armor with glowing orange seams like cooling lava, a smoldering visor slit, a charred cape, a broad sword trailing sparks. Color identity: charcoal black armor, lava orange seams, ash grey cape.
```

### Sand Warden (`sand_warden`)
```
Pixel art fantasy RPG monster of a sand warden, an ancient armored guardian made of sandstone and bronze, a tall headdress with a gold face mask, a long curved blade, sand trickling off its body. Color identity: sandstone tan, bronze, gold mask, turquoise gems.
```

### Wyvern (`wyvern`) HUGE, 64x64
```
Pixel art fantasy RPG monster of a wyvern, a large two-legged dragon-like beast with leathery wings folded half open, a long barbed tail with a stinger tip, a long neck and a horned head, a hunting predator stance. Color identity: dusky green-brown scales, tan belly, red-orange wing membranes, bone horns.
```
Not as big as a dragon: if you want it smaller, 32x32 with the wings tucked.

### Ash Drake (`ash_drake`)
```
Pixel art fantasy RPG monster of an ash drake, a small young dragon, four limbs and two small wings, a snout with smoke curling from the nostrils, a crest of short horns, ash grey scales with glowing embers between them. Color identity: ash grey scales, ember orange glow, charcoal wings.
```

### Dragon Wyrm (`dragon_wyrm`) HUGE, 64x64
```
Pixel art fantasy RPG monster of a huge wyrm, a serpentine dragon with a long thick coiled body, small clawed forelegs, a spiked mane and a large horned head with a snarl, smoke pouring from its mouth, scales with glowing seams. Color identity: dark crimson scales, gold belly plates, orange glow.
```

### Dragon (`dragon`) HUGE, 64x64
```
Pixel art fantasy RPG monster of a huge dragon, a four-legged winged dragon with a long neck, large horned head, wings half spread, a thick spiked tail wrapped around its feet, a threatening roar with a glow in the throat, a hoard-sized presence. Color identity: deep red scales, gold belly plates, orange fire glow, bone horns.
```

---

## Frozen north, spire and void

| id | Name | Size | Status |
|---|---|---|---|
| `spire_seraph` | Spire Seraph | 32 | In game |
| `void_stalker` | Void Stalker | 32 | In game |
| `arcane_construct` | Arcane Construct | 32 | In game |
| `void_lord` | Void Lord | **64** | In game |
| `stone_gargoyle` | Stone Gargoyle | 32 | In game |
| `ancient_guardian` | Ancient Guardian | **64** | In game |

### Spire Seraph (`spire_seraph`)
```
Pixel art fantasy RPG monster of a fallen seraph, a tall winged angelic figure with cracked golden armor, six broken wings of pale light, a veiled face, floating slightly, a blade of white light. Color identity: white and gold, pale blue glow, cracked grey stone patches.
```

### Void Stalker (`void_stalker`)
```
Pixel art fantasy RPG monster of a void stalker, a lean, long-limbed creature crouching on four limbs, a smooth featureless head with a vertical glowing slit, a body that seems partly missing, drifting black particles. Color identity: black and deep purple, magenta glow.
```

### Arcane Construct (`arcane_construct`)
```
Pixel art fantasy RPG monster of an arcane construct, a metal and crystal automaton with floating hands, a glowing blue crystal core visible in the chest, runes on the plates, a faceplate with one bright eye. Color identity: bronze and steel plates, bright blue crystal and runes.
```

### Void Lord (`void_lord`) HUGE, 64x64
```
Pixel art fantasy RPG monster of a void lord, a towering robed figure of darkness with a crown of floating black shards, six long arms, a hole in the chest swirling with stars, no face, only two violet burning points. Color identity: black, deep indigo, violet and magenta light, small white stars.
```

### Stone Gargoyle (`stone_gargoyle`)
```
Pixel art fantasy RPG monster of a stone gargoyle, a crouching winged statue with a horned grinning face, bat-like stone wings half open, clawed hands gripping the ground, cracks and moss on the body. Color identity: cool grey stone, moss green, glowing red eyes.
```

### Ancient Guardian (`ancient_guardian`) HUGE, 64x64
```
Pixel art fantasy RPG monster of an ancient guardian, a giant stone and bronze warrior statue come to life, helmet with a narrow glowing visor, a huge tower shield carved with old runes and a giant mace, thick ruined armor with vines and cracks. Color identity: weathered grey stone, tarnished bronze, golden rune glow.
```

---

## Summons (heroes' allies; also 32x32)

| id | Name | Size | Status |
|---|---|---|---|
| `imp` | Imp | 32 | In game |
| `skeleton` | Skeleton (the necromancer's) | 32 | In game (shared with the enemy one) |

### Imp (`imp`)
```
Pixel art fantasy RPG monster of an imp, a small red demon with tiny bat wings, little horns, a pointed tail, a mischievous grin, hovering a little above the ground, a small flame in one hand. Color identity: bright red skin, dark red wings, orange flame, yellow eyes.
```
The summoned skeleton uses the same file as the enemy skeleton (`skeleton.png`); make it a bit paler or give it a blue tint if the two need to be told apart.

---

## To do and wishes

- Draw the **Goblin** first and use it as the style character for the rest.
- Make the first **64x64** one (the Goblin King) before the others so the size and the diamond footprint can be checked in the game.
- Say which ones you do not like and I will change the names, the sizes (32 or 64) and the prompts. Add any enemy you think of at the end of a table: an id (lowercase, underscores), a name, a size.
- When a proposed enemy gets a sprite it is also added to `packages/world/src/monsters.ts` with its stats, skills and the zones where it lives, so it shows up in the game.
