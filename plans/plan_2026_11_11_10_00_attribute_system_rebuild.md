# Attribute system rebuild and the new Attributes tab

Status: done (deployed to lotusoregano.duckdns.org)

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
- **Gains every level above 1 (added later, replacing the two tuning curves of phase 2):** **+20 health**, **+1 flat physical damage** (added to every weapon hit, before the percent bonuses and the skill power) and **+1 flat magical damage** (added to a spell's base value, damage over time and healing, replacing the older level multiplier of spells for heroes; monsters keep theirs). Order: flat first, then the attribute percents. Hero health = (100 + 20 per level above 1) x (1 + 1% per Vitality point): 110 at level 1, 330 at level 11, about 2,100 to 2,800 at level 100.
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
2. **World and saved data (done: see the notes below):** members, points, caps, items and requirements, migration; tests.
3. **API and the new tab (done: `MemberInfo` gains `derived.manaRegen`, `combat.gains` and `combat.offWeapon`; shared `BASE_ATTRIBUTE` and `MAX_ATTRIBUTE`; the tab is a grid with one column per hero, checked at 1920 px, a phone width, and with real point placement):** `MemberInfo`, the tab layout and squares, point placement, selection, responsive behavior; browser check at 1920 and phone width.
4. **Balance, docs, deploy (done):** retune with the balance tools, README, plan done, deploy and a live pass.

## Risks and open points

- **Balance is the big risk:** 1 point per level and no class growth lower hero power next to monsters tuned for the old curve; hero and mana curves will need tuning (phase 1 and phase 4) and the first results may need your eye.
- **Max 100:** I read it as the cap on 10 + points placed (gear can add on top). Tell me if gear must be capped too.
- **Classes differ only by skills now** (move 3 for all: the Barbarian's 4 and the Rogue's 5 go; the Rogue keeps Dash).
- **Healing and statuses:** statuses that scaled with Vitality or Wisdom (for example the item opening status) get a fixed source when the code is changed; checked case by case with tests.
- **Summons:** warlock and necromancer summons scale from the caster's attributes; with 10 to 109 instead of old class bases they will be weaker or stronger and need a pass in balance.
- **Gear and books** that required Wisdom now require Energy; item names and tooltips say Energy.
- **Existing replays** (old fights) keep working; nothing in the log format changes.

## Phase 2 notes (what was built and measured)

- Heroes now use the hero model: 10 in every attribute (class bases, class growth, race modifiers and class move are gone), gear bonuses on top, points placed up to 10 + points = 100, one point per level (a hero created at level 20 starts with 19). Gear can also carry flat hero bonuses (`Item.stats`: mana, evasion %, critical %, initiative, accuracy %, move); no item generates them yet.
- Item requirements were lowered to `floor(itemLevel x 0.25)` (25 at item level 100) because heroes now reach about 35 to 60 in their main attribute at level 100.
- Saved parties: migration `0005_energy_attribute.sql` renames `"wis"` to `"energy"` inside the saved JSON; a hero saved before the new rules is reset when it is next loaded (alloc to 0, points = level minus 1, spent in the class order for auto-spend heroes), once (`Member.attrModel = 2`). The worker normalizes a party before advancing it too.
- Tuning (balance tool `balance:levels`, 60 fights per level, same-level monsters, common gear). Old rules: wins 88 to 100% at every level, about 25% health lost per win. New hero model with only the 110-health start and 1%-per-point attributes: 100% wins up to level 10, falling to 10% at level 100. After adding two hero curves in the engine, `HERO.hpPerLevel = 0.3` (health per level, so 100 base health grows about 31x by level 100) and `HERO.damagePerLevel = 0.008` (attack grows 0.8% per level on top of the attribute bonus), the result is 100% wins up to level 15 (about 17% health lost: easier than before because a hero now starts with 110 health), then 88 to 98% at levels 40 to 90 and 90% at level 100.
- Open for phase 4: early levels are easier than before (the 110 starting health), so monster power (`MONSTER_POWER`) can rise a little; the other balance tools (`balance:encounters`, `balance:rates`) were not rerun yet; summons were not checked.
- A 6-hour run with a warlock, a warrior and a priest at level 1 now plays fewer fights in the summons test (it loses its first fights more easily because monsters hit a hero 95% of the time against 5% evasion, not about 85%); the test now expects more than one fight.

## Flat level gains (done after phase 2)

- Engine: `HERO.hpPerLevel = 20`, `physicalPerLevel = 1`, `magicalPerLevel = 1`; `physicalFlat` and `unitSpellBase` in `scaling.ts`; the two tuning curves (health 0.3 of base per level, attack 0.8% per level) were removed. Tests in `hero-model.test.ts`.
- Retuned monster power instead (`MONSTER_POWER = 1.5`, growth `-0.35`, so monsters get a little weaker relative to heroes as levels rise): `balance:levels` now gives 100% wins to level 5, then 92 to 98% at every level up to 100, with about 16 to 31% health lost per won fight (old rules: 88 to 100%, about 25%). Before the retune the flat gains alone gave 23% wins at level 100.
- `balance:encounters` was run and looks sane (most encounters 0 to 10% defeats, a few western highlands and fen encounters harder); `balance:rates` and the summons were not rechecked.
- The new hero health at level 100 (about 2,100 to 2,800) is below the old target of 5,000 to 10,000, which is why monsters were weakened rather than heroes strengthened; zone and boss tuning will need a pass later (the user said boss stats come later).

## Phase 4 notes

- `balance:rates` only prints encounter rates (no stats), unaffected. Parties of other class mixes at the new rules (40 fights per level): melee (warrior, barbarian, paladin, priest) 100% wins, 13 to 31% health lost; ranged and casters (mage, ranger, rogue, druid) 98 to 100% wins, 15 to 24% lost; **summoners (warlock, necromancer, warrior, priest) 100% wins with only 6 to 9% health lost: summons are clearly strong** and are the first thing to tune next.
- Deployed as release r20261111-111037 after a database backup. Migration 0005 ran (no `"wis"` left in the 3 saved parties) and the worker normalized them: every hero is on the new rules (attrModel 2) with its attribute points reset and spent in the class pattern (for example a level 23 party member has 22 points placed).
- The new rules lower hero health at level 100 to about 2,100 to 2,800 and make early levels easier; boss and zone tuning will need a pass later (the user said boss stats come later).

## Summons tuning (after the deploy)

- Cause: a hero's summons are built with the older level multipliers (health and spell growth), which outgrow the flat gains heroes now have, so they got stronger than their caster at high levels.
- Fix: a global knob for summons called by heroes only (\`UnitDef.power\`, \`summonPower(level)\` in the engine): health and all damage and healing of the summon are multiplied by 0.4 at level 1, easing to 0.3 at high levels. Monsters' own summons are unchanged.
- Result (60 fights per level): a mixed summoner party (warlock, necromancer, warrior, priest) wins 97 to 100% and loses 7 to 20% health per fight (it was 6 to 9%); the melee party loses 13 to 30%; a caster party (mage, druid, warrior, priest) loses 19 to 55%; four warlocks alone win only 48 to 100% and four necromancers 80 to 100%. Summoners in a mixed party are still a little easier than melee, which seems right for the class's role.

## Attributes tab polish (after the first deploy)

- Every text in the tab explains itself on hover (tap on touch) through a `data-tip` attribute and one card: health and mana (with their parts), weapons (with the level gain and the attribute that powers them), each attribute (base + points + gear, what it gives, the level gain), the + buttons, every combat number, class skills, each resistance, the headings, the points counter and the header (name, race, class, level). The card texts are in `manage/attrTips.ts` and tested.
- Attribute rows are bigger and show only name, value and the + button; the "from levels" row is gone from Combat (that detail is in the HP, weapon and attribute cards); resistances are one list with Physical and Magic written down the side, and the "from worn armor" line is gone.
