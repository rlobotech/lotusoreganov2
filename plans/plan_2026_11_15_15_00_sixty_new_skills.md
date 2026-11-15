# 60 new skills across the classes

Status: planned, not started. Names are proposals: rename any of them before or after.

## Decisions (from the chat)
- **60 new skills in total**, more for the thin trees, so every class ends with 10 to 12 skills.
- **A few new combat mechanics**, each built once and shared (list below).
- **Spread evenly up to row 17** (class level 5 to 80). The strongest skill of each class sits on row 17.
- **About one passive per class.**

| Class | Has | New | Ends with |
|---|---|---|---|
| Warrior | 10 | 3 | 13 |
| Barbarian | 5 | 6 | 11 |
| Paladin | 6 | 5 | 11 |
| Priest | 5 | 6 | 11 |
| Mage | 6 | 5 | 11 |
| Warlock | 3 | 7 | 10 |
| Necromancer | 2 | 8 | 10 |
| Shaman | 4 | 6 | 10 |
| Druid | 3 | 7 | 10 |
| Ranger | 6 | 4 | 10 |
| Rogue | 8 | 3 | 11 |
| **Total** | 58 | **60** | 118 |

## Rule change: rows may be empty
Today a tree may not skip a row. With 10 to 13 skills reaching row 17 some rows stay empty, so the
"no empty row" check goes (the tree draws an empty row as a thin gap, or rows with nothing are
collapsed and only their level number stays). Everything else stays: 1 to 3 per row, arrows may not
cross. A class skill level is still capped at 100, so with 11+ skills a hero cannot max them all.

## New mechanics (phase 1, engine)
| Mechanic | What it does | Used by |
|---|---|---|
| **Taunt** | Status on enemies: they must target the taunter while it lasts. | Taunting Shout, Challenge, Voidwalker |
| **Shield** | Status that absorbs the next X damage, then breaks. | Holy Shield, Bone Armor |
| **Life steal** | A skill (or status) heals the user for a % of the damage it deals. | Bloodlust, Drain Life, Siphon Soul, Frenzy |
| **Silence** | Status: no spells (weapon skills still work). | Silence |
| **Cleanse** | Removes harmful statuses (dots, slows, stuns) from an ally. | Purify, Spirit Cleanse |
| **Thorns** | Status: melee attackers take a share of the damage back. | Thorns |
| **Defense** | New stat for buffs and debuffs: % damage taken (+ more, - less). | Iron Skin, Barkskin, Hunter's Mark, Curse of Weakness |
| **Passive auras** | A passive gives a permanent status at fight start to the hero, or to every ally (uses the existing permanent statuses). | the class passives |
| **Execute** | Extra damage against a target under a health %. | Assassinate |

Rooting uses the move stat (-99) and immobile totems are summons with move 0, so they need nothing new.

## The skills
Row = tree row (class level = (row - 1) x 5). Type: A active, P passive. Damage type in brackets.

### Warrior (+3)
| Row | Name | Type | What it does |
|---|---|---|---|
| 8 | Taunting Shout | A | Taunts every enemy within 2 tiles for 2 rounds. |
| 12 | Iron Skin | P | -10% damage taken, always. |
| 17 | Bladestorm | A | Weapon hit (cut) on every enemy within 2 tiles. Cooldown 5. |

### Barbarian (+6)
| Row | Name | Type | What it does |
|---|---|---|---|
| 4 | War Stomp | A | Smash hit on adjacent enemies, 50% chance to stun 1 turn. |
| 6 | Bloodlust | A | Self: +30% damage and 20% life steal for 3 rounds. |
| 8 | Leap | A | Jumps beside a target up to 4 tiles away and hits around it (smash). |
| 10 | Frenzy | P | 10% life steal on weapon hits. |
| 13 | Cleave | A | Cut hit on the target and the enemies beside it. |
| 17 | Berserk | A | Self, free action: +60% damage, -20% evasion for 4 rounds. |

### Paladin (+5)
| Row | Name | Type | What it does |
|---|---|---|---|
| 4 | Holy Shield | A | Shield on an ally that absorbs damage (scales with power). |
| 6 | Challenge | A | Light hit and taunts the target for 2 rounds. |
| 9 | Aura of Devotion | P | Every ally takes 5% less damage. |
| 12 | Consecrate | A | Light damage over 3 rounds to enemies within 2 tiles. |
| 17 | Divine Judgment | A | Big light weapon hit, stuns 1 turn. Cooldown 6. |

### Priest (+6)
| Row | Name | Type | What it does |
|---|---|---|---|
| 3 | Renew | A | Healing over 4 rounds on an ally. |
| 5 | Purify | A | Cleanses an ally. |
| 7 | Prayer of Healing | A | Heals every ally within 2 tiles. |
| 9 | Silence | A | Silences an enemy for 2 turns. |
| 12 | Inner Light | P | Every ally heals a little at the end of each round. |
| 17 | Divine Hymn | A | Big heal on every ally. Cooldown 8. |

### Mage (+5)
| Row | Name | Type | What it does |
|---|---|---|---|
| 5 | Frost Nova | A | Water hit on enemies within 2 tiles, -2 move for 2 rounds. |
| 7 | Blink | A | Free action: teleports 3 tiles away from enemies. |
| 9 | Arcane Mind | P | +50% mana regeneration. |
| 12 | Meteor | A | Big fire hit within 2 tiles of the target. Cooldown 6. |
| 17 | Blizzard | A | Water damage over 3 rounds within 3 tiles, slowing. Cooldown 7. |

### Warlock (+7)
| Row | Name | Type | What it does |
|---|---|---|---|
| 2 | Curse of Weakness | A | Enemy deals -20% damage for 3 rounds. |
| 4 | Drain Life | A | Dark hit that heals the warlock for all it deals. |
| 6 | Summon Voidwalker | A | Calls a sturdy demon that taunts. |
| 8 | Terrify | A | Stuns adjacent enemies 1 turn. Cooldown 5. |
| 10 | Soul Link | P | 10% life steal on spells. |
| 13 | Rain of Fire | A | Fire damage over 3 rounds within 2 tiles of the target. |
| 17 | Summon Infernal | A | Calls a big (2x2) fire demon. Cooldown 10. |

### Necromancer (+8)
| Row | Name | Type | What it does |
|---|---|---|---|
| 2 | Bone Spear | A | Ranged piercing hit. |
| 4 | Curse of Decay | A | Poison over 4 rounds. |
| 5 | Bone Armor | A | Shield on self. |
| 7 | Raise Archers | A | Calls skeleton archers (ranged summons). |
| 9 | Death Pact | P | Summons get +20% power. |
| 11 | Siphon Soul | A | Dark hit on the target and beside it, life steal 50%. |
| 14 | Plague | A | Poison over 4 rounds on enemies within 2 tiles. |
| 17 | Army of the Dead | A | Calls three skeletons at once. Cooldown 10. |

### Shaman (+6)
| Row | Name | Type | What it does |
|---|---|---|---|
| 4 | Healing Wave | A | Heals an ally. |
| 6 | Totem of Wrath | A | Calls a totem (does not move) that throws gusts. |
| 8 | Spirit Cleanse | A | Cleanses an ally. |
| 10 | Elemental Focus | P | +10% elemental spell damage. |
| 13 | Thunderstorm | A | Electric hit within 2 tiles, 30% chance to stun. |
| 17 | Avatar of Storms | A | Self: +40% damage and +3 initiative for 4 rounds. |

### Druid (+7)
| Row | Name | Type | What it does |
|---|---|---|---|
| 3 | Regrowth | A | Healing over 4 rounds on an ally. |
| 4 | Entangle | A | Roots an enemy (no move) for 2 rounds. |
| 6 | Thorns | A | Ally reflects 30% of melee damage for 3 rounds. |
| 8 | Summon Wolf | A | Calls a wolf. |
| 10 | Barkskin | P | -10% damage taken. |
| 13 | Earthquake | A | Earth hit within 3 tiles, 25% chance to stun. Cooldown 6. |
| 17 | Tranquility | A | Big healing over 4 rounds on every ally. Cooldown 9. |

### Ranger (+4)
| Row | Name | Type | What it does |
|---|---|---|---|
| 5 | Aimed Shot | A | Strong piercing shot. Cooldown 3. |
| 8 | Hunter's Mark | A | Target takes +20% damage for 3 rounds. |
| 12 | Eagle Eye | P | +10 accuracy and +5% critical chance. |
| 17 | Arrow Storm | A | Piercing hit within 2 tiles of the target. Cooldown 6. |

### Rogue (+3)
| Row | Name | Type | What it does |
|---|---|---|---|
| 6 | Envenom | A | Dagger hit plus poison over 3 rounds. |
| 10 | Evasion | P | +10% evasion. |
| 17 | Assassinate | A | Huge piercing hit, double damage under 30% health. Cooldown 6. |

## Phases
1. **Engine mechanics**: taunt, shield, life steal, silence, cleanse, thorns, the defense stat,
   execute, passive auras at fight start. Tests for each; existing fights unchanged (golden hashes).
2. **Tree rules**: allow empty rows; the skill tree box draws them as gaps. Columns of the new nodes
   chosen so no arrows cross (each new skill asks for its class row level; a few also ask for an
   earlier skill of the same tree at level 3 to 5, drawn as arrows).
3. **Skills, half 1**: Warrior, Barbarian, Paladin, Priest, Mage, Ranger, Rogue (32 skills): combat
   definitions, tree nodes, descriptions, default AI rows (new actives get a sensible default row:
   heals on the lowest-health ally, buffs on self, taunts when enemies are close).
4. **Skills, half 2**: Warlock, Necromancer, Shaman, Druid (28 skills), with the new summons
   (Voidwalker, Infernal, skeleton archers, totem, wolf) and their art list.
5. **Balance**: the balance runner over every class at levels 10, 30, 50, 80; tune power, cost and
   cooldowns so no new skill beats the old ones of its row by far; golden hashes retaken where a
   default AI changed.
6. **README** and the art list for the new icons and summons.

Each phase is committed on its own; deploy when asked.
