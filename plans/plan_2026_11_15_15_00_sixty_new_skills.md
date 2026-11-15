# 60 new skills across the classes

Status: done (phases 1-9), deployed r20261115-170121. Skill icons are still the initials (there is no icon art system yet); the ground is drawn in code (no tile art needed). Combat numbers are in packages/world/src/new-skills.ts and passives.ts. The places of the 60 skills (row, column, arrows) are `PLANNED_TREE` in packages/world/src/skill-tree.ts. Form art goes in sprites/enemies/<race>_druid_bear_se.png (or bear_se.png for every race). Names are proposals: rename any of them before or after.

## Decisions (from the chat)
- **60 new skills in total**, more for the thin trees, so every class ends with 10 to 13 skills.
- **New combat mechanics are allowed**, each built once and shared: movement (push, pull, hook,
  charge, leap, blink), shapes (cone, line, ring), ground effects that stay (burning ground, firewall,
  poison cloud, ice, holy ground, traps), new statuses, druid shapeshifting, and combos between them.
- **Spread evenly up to row 17** (class level 5 to 80). The strongest skill of each class sits on row 17.
- **About one passive per class.**

References used for the feel of each piece:
- **Baldur's Gate 3:** shove, Misty Step, Wild Shape, Hunger of Hadar and Cloud of Daggers (zones
  that stay), Spike Growth, Spiritual Weapon, surfaces from spells.
- **Path of Exile:** Leap Slam, Shield Charge, Ground Slam (cone), Firewall/Frost Wall, Corpse
  Explosion, totems, traps, Flame Dash, Earthquake (a second hit later), Molten Strike.
- **Divinity: Original Sin 2:** surfaces and their combos (water + electric stuns, oil + fire
  explodes, poison + fire explodes, water + cold freezes), Battering Ram, Bull Rush, Teleportation,
  Netherswap, Chicken Claw (turn an enemy into something harmless), Tentacle Lash.

| Class | Has | New | Ends with |
|---|---|---|---|
| Warrior | 10 | 4 | 14 |
| Barbarian | 5 | 6 | 11 |
| Paladin | 6 | 5 | 11 |
| Priest | 5 | 5 | 10 |
| Mage | 6 | 6 | 12 |
| Warlock | 3 | 7 | 10 |
| Necromancer | 2 | 7 | 9 |
| Shaman | 4 | 6 | 10 |
| Druid | 3 | 7 | 10 |
| Ranger | 6 | 4 | 10 |
| Rogue | 8 | 3 | 11 |
| **Total** | 58 | **60** | 118 |

## Rule change: rows may be empty
Today a tree may not skip a row. With 10 to 14 skills reaching row 17 some rows stay empty, so the
"no empty row" check goes (an empty row is drawn as a thin gap). Everything else stays: 1 to 3 per
row, arrows may not cross. A class skill level is still capped at 100.

## New mechanics
### Movement
| Mechanic | What it does |
|---|---|
| **Pull / hook** | Drags the target N tiles toward the caster (stops at a wall or unit). |
| **Charge** | The caster runs in a straight line to the target and hits it; with **push** it shoves the target back, and a target pushed into a wall or another unit is knocked down. |
| **Leap** | The caster jumps over units to a tile, then hits around where it lands. |
| **Blink** | The caster teleports to a free tile in range (no free hits on the way). Teleport and push already exist. |
| **Swap** | Caster and target trade places. |

### Shapes
| Shape | What it hits |
|---|---|
| **Cone** | A widening fan in front of the caster, N tiles long. |
| **Line** | Every unit in a straight line, N tiles (piercing shots, beams). |
| **Ring / self area** | Around the caster (area around a target already exists). |

### Ground effects (surfaces)
Tiles that keep an effect for N rounds. A unit that ends its turn on one, or walks in, gets its status.
They are drawn on the battle floor (a coloured tile overlay with a simple animation until art exists).

| Surface | Effect |
|---|---|
| **Burning** | Fire damage over time (the burn status). |
| **Poison cloud** | Poison over time; blocks nothing. |
| **Ice** | Slow (-2 move); a frozen unit on it shatters for extra damage. |
| **Water** | Wet status. |
| **Holy ground** | Heals allies, light damage to enemies. |
| **Thorns / vines** | Roots who walks in, cut damage. |
| **Smoke** | The enemies of whoever made it are blinded inside. |
| **Trap** | Hidden from enemies, triggers once on the first enemy that steps in. |

**Firewall** is a line of burning tiles.

### Combos (Divinity-style)
- **Wet + electric:** stun 1 turn.
- **Wet + cold:** freeze.
- **Burning on a poison cloud:** it explodes (fire damage around) and the cloud is gone.
- **Fire on ice:** the ice turns to water.
- **Electric on water:** the shock spreads to everyone standing in that water.

### New statuses
| Status | Effect |
|---|---|
| **Knockdown** | Loses the next turn (like stun); it comes from a push into a wall, slams and charges. |
| **Freeze** | Cannot act; breaks on taking damage, which deals extra damage (shatter). |
| **Slow / root** | -move, or no movement at all (both use the move stat). |
| **Blind** | -40 accuracy. |
| **Fear** | Walks away from the one who scared it and does nothing else. |
| **Wet / chilled** | No effect on their own: they set up the combos. |
| **Silence** | No spells (weapon skills still work). |
| **Taunt** | Must target the taunter. |
| **Shield** | Absorbs the next X damage. |
| **Thorns** | Melee attackers take a share of the damage back. |
| **Defense** | A stat: % damage taken (+ more, - less), for buffs and curses. |
| **Life steal** | Heals for a % of the damage dealt, on a skill or as a buff. |
| **Cleanse** | Removes the harmful statuses above. |

### Transform (druid)
**Shapeshift** puts a permanent status on the druid for the fight (until it changes back with the
same skill). The form changes its look (its own sprite, missing art falls back to the druid), gives
stat bonuses, and replaces the weapon attack with the form's attack:
- **Bear:** +50% health, -10% damage taken, swipes (smash, hits the target and beside it).
- **Wolf:** +3 move and +3 initiative, bites that bleed.

The druid's spells still work in a form; its AI rows say whether to change (a "not in a form"
condition).

### Other
**Corpses** (a unit that dies leaves one for a few rounds; Corpse Explosion uses it), **execute**
(more damage under a health %), **passive auras** (a passive gives a permanent status at fight start
to the hero or every ally) and **totems** (summons with move 0).

## The skills
Row = tree row (class level = (row - 1) x 5). Type: A active, P passive.

### Warrior (+4)
| Row | Name | Type | What it does |
|---|---|---|---|
| 6 | Shield Charge | A | Charge up to 4 tiles, hit the first enemy and push it 2: knockdown if it hits a wall or unit. |
| 9 | Taunting Shout | A | Cone of 3 tiles: taunts for 2 rounds. |
| 12 | Iron Skin | P | -10% damage taken. |
| 17 | Bladestorm | A | Cut hit on everyone in a line of 3 tiles. Cooldown 5. |

### Barbarian (+6)
| Row | Name | Type | What it does |
|---|---|---|---|
| 4 | Ground Slam | A | Cone of 3 tiles (smash), 40% knockdown. |
| 6 | Grappling Chain | A | Hook: pulls an enemy up to 5 tiles to the barbarian, then a cut hit. |
| 8 | Leap Slam | A | Leaps up to 4 tiles, hits around the landing and pushes them 1 tile. |
| 10 | Frenzy | P | 10% life steal on weapon hits. |
| 13 | Bloodlust | A | Self: 30% life steal on weapon hits for 3 rounds. |
| 17 | Berserk | A | Self, free action: +60% damage for 4 rounds. |

### Paladin (+5)
| Row | Name | Type | What it does |
|---|---|---|---|
| 4 | Holy Shield | A | Shield on an ally (absorbs damage, scales with power). |
| 6 | Challenge | A | Light hit, taunts the target and pulls it 1 tile. |
| 9 | Aura of Devotion | P | Every ally takes 5% less damage. |
| 12 | Consecrate | A | Holy ground around the paladin (radius 2, 3 rounds). |
| 17 | Hammer of Heaven | A | A hammer falls on a tile: light hit within 1 tile, stun 1 turn, leaves holy ground. Cooldown 6. |

### Priest (+5)
| Row | Name | Type | What it does |
|---|---|---|---|
| 3 | Renew | A | Healing over 4 rounds on an ally. |
| 5 | Purify | A | Cleanses an ally (and puts out burning on its tile). |
| 8 | Silence | A | Silences an enemy for 2 turns. |
| 12 | Inner Light | P | Every ally heals a little at the end of each round. |
| 17 | Sanctuary | A | Holy ground radius 3 for 4 rounds. Cooldown 8. |

### Mage (+6)
| Row | Name | Type | What it does |
|---|---|---|---|
| 4 | Firewall | A | A line of 5 burning tiles for 3 rounds. |
| 6 | Frost Nova | A | Ring of radius 2: water damage, chilled (wet targets freeze). |
| 8 | Blink | A | Free action: teleports to a free tile up to 4 away. |
| 11 | Arcane Mind | P | +50% mana regeneration. |
| 14 | Meteor | A | Big fire hit within 2 tiles of the target, leaves burning ground. Cooldown 6. |
| 17 | Blizzard | A | Ice ground radius 3 for 3 rounds; water damage each round, freezes chilled units. Cooldown 7. |

### Warlock (+7)
| Row | Name | Type | What it does |
|---|---|---|---|
| 3 | Curse of Weakness | A | Enemy deals -20% damage for 3 rounds. |
| 4 | Drain Life | A | Line of 4 (dark): heals the warlock for half the damage. |
| 6 | Summon Voidwalker | A | Calls a sturdy demon that taunts. |
| 8 | Howl of Terror | A | Enemies within 2 tiles are feared for 1 turn. Cooldown 5. |
| 10 | Soul Link | P | 10% life steal on spells. |
| 13 | Rain of Fire | A | Burning ground radius 2 on the target tile for 3 rounds. |
| 17 | Summon Infernal | A | An infernal (2x2) crashes down: fire hit and stun around it, then fights. Cooldown 10. |

### Necromancer (+7)
| Row | Name | Type | What it does |
|---|---|---|---|
| 2 | Bone Spear | A | Line of 5 (piercing): hits everyone in the line. |
| 4 | Bone Armor | A | Shield on self. |
| 6 | Corpse Explosion | A | A corpse explodes: fire damage around it (scales with the dead unit's health). |
| 8 | Raise Archers | A | Calls two skeleton archers. |
| 10 | Death Pact | P | Summons get +20% power. |
| 13 | Plague Cloud | A | Poison cloud radius 2 for 4 rounds (it explodes if set on fire). |
| 17 | Army of the Dead | A | Calls three risen skeletons at once. Cooldown 10. |

### Shaman (+6)
| Row | Name | Type | What it does |
|---|---|---|---|
| 4 | Chain Heal | A | Heals an ally and the allies within 2 tiles of it. |
| 6 | Rain Call | A | Water ground radius 2: everyone inside gets wet. |
| 8 | Totem of Wrath | A | Calls a totem (does not move) that throws storm bolts. |
| 10 | Elemental Focus | P | +10% damage. |
| 13 | Thunderstorm | A | Electric hit within 2 tiles of the target, 30% stun (wet ones always stun). |
| 17 | Avatar of Storms | A | Self: +40% damage for 4 rounds. |

### Druid (+7)
| Row | Name | Type | What it does |
|---|---|---|---|
| 3 | Regrowth | A | Healing over 4 rounds on an ally. |
| 4 | Entangling Vines | A | Vines ground radius 1 for 3 rounds: roots who walks in, cut damage. |
| 6 | Bear Form | A | Shapeshift into a bear (see Transform). |
| 9 | Wolf Form | A | Shapeshift into a wolf (see Transform). |
| 11 | Barkskin | P | -10% damage taken (also in a form). |
| 14 | Earthquake | A | Earth hit radius 3, knockdown 30%. Cooldown 6. |
| 17 | Tranquility | A | Big healing over 4 rounds on every ally, and cleanses them. Cooldown 9. |

### Ranger (+4)
| Row | Name | Type | What it does |
|---|---|---|---|
| 5 | Bear Trap | A | A trap on a tile within 3: roots for 2 rounds and makes it bleed. |
| 8 | Piercing Shot | A | Line of 6 (piercing): hits everyone in the line. |
| 12 | Eagle Eye | P | +10 accuracy and +5% critical chance. |
| 17 | Explosive Arrow | A | Fire hit within 1 tile of the target, pushes them 1, leaves burning ground. Cooldown 5. |

### Rogue (+3)
| Row | Name | Type | What it does |
|---|---|---|---|
| 6 | Smoke Bomb | A | Smoke ground radius 1 for 3 rounds; the rogue gets stealth. |
| 10 | Evasion | P | +10% evasion. |
| 17 | Assassinate | A | Huge piercing hit, double damage under 30% health. Cooldown 6. |

## Phases
1. **Statuses and stats:** knockdown, freeze, slow/root, blind, fear, wet, chilled, silence, taunt,
   shield, thorns, defense, life steal, cleanse, execute, passive auras. Tests for each; existing
   fights unchanged (golden hashes).
2. **Movement and shapes:** pull/hook, charge (with push and knockdown into walls), leap, blink, swap;
   cone, line and ring shapes; the replay shows the movement (slide, jump, flash).
3. **Ground effects and combos:** surfaces on tiles with durations, entering and end-of-turn
   effects, traps, smoke; the combos; corpses; the battle floor draws them; the AI avoids walking
   into harmful ground (a cost on those tiles when it picks a path).
4. **Transform:** forms as permanent statuses that change sprite, stats and the weapon attack; the
   "not in a form" AI condition.
5. **Tree rules:** allow empty rows; place the new nodes (some ask for an earlier skill of the same
   tree at level 3 to 5, drawn as arrows) so no arrows cross.
6. **Skills, half 1:** Warrior, Barbarian, Paladin, Priest, Mage, Ranger, Rogue (33 skills): combat
   definitions, tree nodes, descriptions, default AI rows.
7. **Skills, half 2:** Warlock, Necromancer, Shaman, Druid (27 skills), with the new summons
   (Voidwalker, Infernal, skeleton archers, totem) and forms.
8. **Balance:** the balance runner over every class at levels 10, 30, 50, 80; tune power, cost and
   cooldowns so no new skill beats the old ones of its row by far.
9. **README and art lists:** new icons, summons, druid forms (per race), surface tiles.

Each phase is committed on its own; deploy when asked.

## Balance pass (phase 8) results
Tool: `pnpm --filter @game/world balance:skills [--class x] [--levels 10,30,50,80]` (what one hero
deals and heals in 8 rounds with each skill, against dummies, compared with a plain attack). The
balance parties now rebuild their default AI after picking what to carry (before, a new skill could be
carried with no row, which made the new skills look harmful).

Changes:
- Ground Slam 13 -> 9 power; Bear Form swipe 14 -> 11 (both hit several enemies at once).
- Shield Charge 14 -> 21; Bladestorm 14 -> 20 and 4 tiles; Assassinate 24 -> 32, cooldown 4;
  Hammer of Heaven is a weapon blow (light) at 18, cooldown 5; Challenge a weapon blow too (paladins
  have little Intelligence); Blizzard 8 -> 12; Firewall 6 -> 8.
- The AI casts healing over time and shields only on hurt allies (like heals); ring skills (Frost Nova,
  Howl of Terror) only when an enemy is already next to the hero; cone taunts only once in melee.
- Smoke blinds only the enemies of whoever made it.

Win rate of full-gear parties against monsters 2 levels above (80 fights), without -> with the new skills:

| Party | L10 | L30 | L50 | L80 |
|---|---|---|---|---|
| Warrior, Mage, Priest, Rogue | 95 -> 95 | 94 -> 95 | 95 -> 96 | 98 -> 100 |
| Barbarian, Warlock, Shaman, Ranger | 100 -> 100 | 96 -> 100 | 96 -> 100 | 94 -> 100 |
| Paladin, Necromancer, Druid, Mage | 83 -> 83 | 51 -> 85 | 43 -> 84 | 49 -> 99 |

No party is worse with them; the weakest mix gains the most. At level 80 every mix wins almost
always against +2 monsters: the late monsters may need more strength (a separate tuning).
