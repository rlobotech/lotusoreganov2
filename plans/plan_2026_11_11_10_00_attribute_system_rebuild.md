# Attribute system rebuild and the new Attributes tab

Status: in progress (phase 1 done)

## Goal

Replace the class-based attribute system with one set of rules for every hero (attributes start at 10, percent bonuses, a fixed 100 mana, flat combat stats), and rebuild the Attributes tab so all heroes are shown side by side in stacked squares, with points placed there.

## Decisions (from the user)

- **Level growth:** keep the level scaling of HP and weapon damage; the attribute percents are added on top. Monsters keep their stat tables (their world balance is not redone).
- **Attribute start and counting:** every attribute starts at **10 for every hero of every class**, and the **whole value counts**: each point is +1% (Energy +0.5%). So a fresh hero has +10% from Strength, Dexterity, Intelligence and Vitality. Base HP is **100**, so a new hero has **110 HP**.
- **The five attributes** (Wisdom is replaced by Energy everywhere):
  - **Strength:** +1% damage per point to axe, sword, mace (and hammer).
  - **Dexterity:** +1% damage per point to bow and dagger.
  - **Intelligence:** +1% damage per point to magical attacks (spells, a staff's weapon attack and healing).
  - **Vitality:** +1% health per point.
  - **Energy:** +0.5% of max mana regenerated per round, per point (10 Energy = 5% of max mana each round).
- **Mana:** max mana is **100** for everybody plus what gear gives (flat). No mana growth with level or attributes. Spell mana costs are rewritten for the 100 scale.
- **Fixed values for every hero:** health 100 (before percents and level scaling), evasion 5%, critical chance 5%, move 3, initiative 10, all resistances 0 (gear and statuses change them).
- **Points:** **1 point per level**, no class growth. **Maximum attribute value 100.**
- **Races:** no attribute modifiers for now; the user will define race passives later.
- **Hit chance:** hit = 100% minus the target's evasion %, kept between 5% and 95%; accuracy becomes an optional bonus from gear and skills (0 by default); initiative is a flat 10 changed only by gear and statuses.
- **Saves:** keep levels, gear, skills, gold and progress; reset every hero's attributes to 10 and give the points their level earns (level minus 1) to place again in the new tab.
- **Tab:** all five heroes side by side; selecting a portrait highlights that hero's column (and scrolls it into view on small screens; click again to unselect); worn gear is view-only with the usual item card; points are placed with + buttons.

## What the tab looks like

Same shape as the Inventory screen: portrait strip on top, then one column per hero (the same width as an inventory panel, about 274 px, so five fit in 1920 px with smaller type). No bags. From top to bottom, aligned across heroes row by row so the squares line up:

1. **Header:** name, race, class, level, and the worn items (a doll, view-only, hover or tap for the item card).
2. **Main info:** health, mana, weapon damage (min to max and its damage type).
3. **Attributes:** Strength, Dexterity, Intelligence, Vitality, Energy, each with its value (10 start, points, gear), what it gives in words ("+23% damage with axe, sword, mace"), and a + button when the hero has unspent points; points left, "spend new points automatically" and "reset spent points".
4. **Combat info:** evasion, critical chance, initiative, move, accuracy bonus, mana regeneration per round.
5. **Class skills:** every class tree, ordered by name (the same order for all heroes), with the hero's level in each (n / 100).
6. **Resistances:** physical and magical, in two columns to save height.

## Findings

- Characters today: `memberBreakdown` = class base + class growth per level + race mod + spent points + gear for five attributes (str, dex, int, vit, wis); `derive` in `packages/engine/src/scaling.ts` turns them into HP (3.5 per Vitality, times a level multiplier), mana (wis and int), speed, accuracy, evasion, crit and mana regeneration from Dexterity and Wisdom. Skills scale by their own `attr` at 2% per point (`attrMult`). Level gives 1 point (`pointsPerLevel`) plus the automatic class growth (about 2 a level), so 1 point per level is a big slowdown to be seen in balance.
- Monsters use the same `derive` through `UnitDef.attributes` (`monsterAttributes`, scaled up with level and `monsterPower`), so the hero model must not change theirs: the engine needs two stat paths (hero model and the current monster model) chosen by the unit definition.
- Summons take shares of the caster's attributes (`shares`); they follow the monster path, fed by the new hero values.
- Dexterity currently feeds speed, accuracy, evasion and crit; these become fixed hero values and the combat code reads evasion as a percent.
- Saved parties are JSON (`parties.state`), with `alloc` per member and `wis` inside item bonuses and requirements, so the rename needs a data migration, like the earlier `0003_reset_for_continent`.
- The world map, class skill levels (`classLevelOf`), skill books and gear requirements are not changed except that requirements on Wisdom become Energy.

## Design

1. **Engine (`packages/engine`):**
   - `Attributes`: `wis` becomes `energy`.
   - New hero stat model in `scaling.ts`: `maxHp = round(100 x hpMult(level) x (1 + vit/100))`, `maxMana = 100 + gearMana`, `manaRegen = round(maxMana x 0.005 x energy)`, evasion 5, crit 5, move 3, initiative 10, accuracy bonus 0, plus gear. The curves `hpMult` and `damageMult` are retuned so level 100 stays where monsters expect it (the old target was 5,000 to 10,000 HP at level 100; with a base of 100 it will need a higher per-level growth).
   - Damage multiplier by group instead of `skill.attr`: Strength group (sword, axe, mace, hammer), Dexterity group (dagger, bow), Intelligence group (spells, staff attacks, heals). `attrMult` becomes `1 + 0.01 x value` for heroes; the old 2% path stays for monsters.
   - Hit chance from evasion %: heroes dodge by their evasion %; monsters get an evasion % converted from their current numbers.
   - `UnitDef` gets a marker for the model (hero or monster) and the extra mana from gear.
   - Skill mana costs rewritten for 100 mana (no level growth).
   - Tests: derived values for known inputs, group scaling, hit chance, mana regeneration, monsters unchanged (their fights keep the same logs, as the golden hashes show).
2. **World (`packages/world`):** classes lose `base`, `growth` and `move` differences (kept: starting skills, AI, kit, point order for auto-spend); race mods removed; `memberBreakdown` becomes 10 + spent points + gear with the cap of 100 on 10 + spent points; 1 point per level; `unmetRequirements` and item generation use Energy; gear that gave Wisdom gives Energy; items that give mana get a mana bonus; hit and mana numbers go to the engine through the member's unit. Tests for the breakdown, caps, grants and requirements.
3. **Shared and server:** `MemberInfo` carries the new numbers (breakdown per attribute, percent effects, weapon damage range and type, evasion, crit, initiative, move, accuracy bonus, mana regeneration, class skill levels for every class). A migration rewrites saved parties: `wis` to `energy` in items and requirements, every member's `alloc` reset, unspent points set to level minus 1. Server tests for the migration and the API.
4. **Web (`apps/web`):** a new `AttributesTab` built from the inventory's column layout (portrait strip with select/unselect, a per-hero header with a view-only doll, then one grid row per square so heights match). A small type scale for 274 px columns, tested at 1920 px; on narrow screens the columns scroll sideways with snapping and selection scrolls to the hero. The old tab's pieces that still apply (points, auto-spend, reset) are reused.
5. **Balance and docs:** re-run the balance tools (`balance`, `balance:levels`, `balance:encounters`, `balance:rates`) and tune hero curves and mana costs until fights land where they did; update the README (attributes, mana, hit chance, the tab) and `PLAN.md`; deploy with `scripts/deploy.sh` after the migration is tested.

## Phases

1. **Engine model (done: Wisdom renamed to Energy everywhere in code; `UnitDef.model: "hero"` and `bonus`, `deriveHero`, group scaling, `hitChanceBetween`, flat hero mana costs; monsters untouched; the balance check waits for phase 2 because the world does not use the hero model yet):** `energy`, the hero stat model, group scaling, hit chance, mana, monster path kept; tests and balance check. (Fight logs of heroes change on purpose: the golden hashes for hero fights are replaced after checking by eye.)
2. **World and saved data:** members, points, caps, items and requirements, migration; tests.
3. **API and the new tab:** `MemberInfo`, the tab layout and squares, point placement, selection, responsive behavior; browser check at 1920 and phone width.
4. **Balance, docs, deploy:** retune with the balance tools, README, plan done, deploy and a live pass.

## Risks and open points

- **Balance is the big risk:** 1 point per level and no class growth lower hero power next to monsters tuned for the old curve; hero and mana curves will need tuning (phase 1 and phase 4) and the first results may need your eye.
- **Max 100:** I read it as the cap on 10 + points placed (gear can add on top). Tell me if gear must be capped too.
- **Classes differ only by skills now** (move 3 for all: the Barbarian's 4 and the Rogue's 5 go; the Rogue keeps Dash).
- **Healing and statuses:** statuses that scaled with Vitality or Wisdom (for example the item opening status) get a fixed source when the code is changed; checked case by case with tests.
- **Summons:** warlock and necromancer summons scale from the caster's attributes; with 10 to 109 instead of old class bases they will be weaker or stronger and need a pass in balance.
- **Gear and books** that required Wisdom now require Energy; item names and tooltips say Energy.
- **Existing replays** (old fights) keep working; nothing in the log format changes.
