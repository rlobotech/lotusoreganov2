# Inventory layout, item tooltips and item effects

Status: done

## What the user asked

Inventory screen (shared bag):
- "Shared bag" text above, on the same line as **Sort**, with the **40 / 40** count right after the text.
- 10 slots per row, centered in the panel; more rows go down with a vertical scroll. Slots stay 40 px.
- Hovering a bag item shows its card and, next to it, the card of what the selected character wears in the same slot (both hands when it is a weapon). No difference numbers.
- A nicer card, BG3 style, with more spacing: name, piece type (Body Armor, Two Handed Axe...), damage (plus extra damage), damage type (Physical or Magical, then the type), attributes, resistances, special effect, requirements/properties, rarity and value.
- Item **special effects are added to the game** (new content, not only display).
- Damage types: Physical = piercing, smash, cut, blood. Magical = fire, water, electric, air, earth, poison, dark, light.

## What exists today

- Tooltip: `ItemPopover.svelte` + `ItemCard.svelte` (one card, with a "better/worse" compare line and `(+n)` differences), used by the Inventory tab and the Inventory lab.
- Bag: `BagGrid.svelte` (title row with count, `columns={40}` in `InventoryTab.svelte`, Sort button in its own row).
- Items carry `kind`, `hands`, `weapon`, `extra`, `resist`, `requires`, `bonuses`; skill books `teaches`; caravan items abilities. No other special effects.
- Engine damage types: piercing, smash, cut, blood (physical); fire, water, electric, earth, dark, light (magical). **No air and no poison.**
- Engine statuses: dot, hot, mod (damage/accuracy/evasion/speed/move), stun, stealth, trample, immobile. Derived stats: maxHp, maxMana, move, speed (initiative), accuracy, evasion, crit, manaRegen.

## Phases (draft)

1. **Layout** (web only): header row "Shared bag  40 / 40" left and Sort right; a 10-column centered grid with a max height and vertical scroll.
2. **Card and hover**: new `ItemCard` sections in the order the user listed; the hover shows the bag item and the worn item(s) side by side (weapon slot plus off hand for weapons; ring and charm by slot), no differences; the tap sheet on touch keeps both too. Piece type from slot, kind and hands. BG3-like styling: header with icon, rarity color bar, section separators, spacing.
3. **Damage types**: add air and poison to the engine (types, resistances, labels, colors), the grouping Physical/Magical in the card, and decide where they appear (monsters, skills, item prefixes).
4. **Item effects**: a data-driven effect on gear (see questions), the engine hook, loot rules (which rarities roll one), text for the card, tests, balance check.
5. **Docs, notes, tests**, live check.

## Decisions (from the user)

- Air and poison become real damage types (engine, resistances, monsters, skills, UI).
- Item effects: on hit apply a status, life/mana steal, and reactive/start-of-fight effects (thorns, shield or buff at the start of a fight). Stat boosts are not effects: they stay in the attribute lines.
- Effects roll on rare (one effect) and epic (one stronger effect) gear; common and uncommon stay plain.
- Slots stay 40 px; the worn item(s) of the same slot show beside the hovered item, both hands for weapons.

## Phase 1 notes (done)

- Shared bag: title and count on the left of the header row, Sort on the right; 10 columns of 40 px slots centered, vertical scroll when there are more rows (`BagGrid` has a `center` option).
- Hover and tap sheet show the item card with the cards of what the selected character wears in the same slot(s) beside it (a weapon: weapon and off hand), with an "Equipped by" tag and no difference numbers. `compareItems` is gone; `wornInSameSlot`, `pieceType` and `damageGroup` are in `itemUi.ts` with tests.
- New card: name in the rarity color, piece type (Two Handed Axe, Body Armor, Skill Book), damage with Physical or Magical group and type (plus extra damage), attributes, resistances, a "Special" section (for now only the skill a book teaches), requirements and properties, rarity, level and value. Phase 3 adds air and poison to the type lists; phase 4 fills the Special section.
- Checked in the browser with the real game and the inventory lab (`?lab=inventory`).

## Phase 3 notes (done)

- `DamageType` has 12 values: physical piercing, smash, cut, blood; magical fire, water, electric, air, earth, poison, dark, light. Same list in `@game/shared`, the web labels and colors (cards, battle scene) and the attributes tab.
- Poison used to be Earth. Now: the poison status and Poison Dart deal Poison; gear with extra Poison damage is "Venomous", Earth is "Stonebound", Air is "Gusting". Stone Spike and the earth monsters stay Earth.
- Content: Bog Lurker, Fen Witch and Bog Hag resist Poison; Fen Wisp and Storm Caller resist Air. Cloth and caster gear (Spell Tome, Cloth Hood, Cloth Robe) now spread their resistances over seven magical types instead of five, so each single resistance is a little smaller. Gear can roll extra Air or Poison damage. Elemental masteries train on Air and Poison spells.
- No new Air skill yet: Air comes from items and monsters for now (a skill would be a class-tree content change of its own).
- Golden hashes re-recorded on purpose: all 30 engine sample fights (the sample armor and poison changed) and 3 of the 8 world runs. The other 5 are unchanged. New test file `damage-types.test.ts`.

## Phase 4 notes (done)

- Engine (version 1.3.0): `ItemEffect` on `UnitDef.effects`. Four kinds: **on_hit** (chance of burn, poison, bleed, chill or stun on a weapon hit), **steal** (health or mana as a share of the damage a weapon hit deals), **thorns** (sends back a share of a weapon hit from the next tile; never kills) and **opening** (a status the wearer starts every fight with: might, haste, evasive or regen, for a few rounds). Logged with the existing events: statuses as `status`, life steal as `heal` (skill `item_steal`), thorns as `damage` (skill `item_thorns`). Units without effects fight exactly as before, so the 30 sample-fight hashes did not change.
- World: `GearStats.effect` (one per item, kept by `gearOf`); only drops roll one, and only rare (weaker) and epic (stronger) ones; shop items and common/uncommon gear have none. Weapons roll on-hit or life steal; off hand and armor roll thorns, regeneration, evasion or might; rings and charms roll mana steal, might or haste. `memberGear` gathers the effects of everything worn and `memberUnit` passes them to combat.
- Shared and web: `ItemEffectInfo`, the card's Special section words each effect (`effectText`), the battle scene colors the new statuses. The inventory lab has one sword with a burn effect to look at.
- Re-recorded on purpose: 2 of the 8 world golden runs (loot rolls draw one more number, and worn effects change fights). Tests: engine `item-effects.test.ts` (6), world `item-effects.test.ts` (4), web `effectText`.
- Not done: a shield that absorbs damage (the engine has no absorb mechanic; the start-of-fight effects are evasion, regeneration, damage and speed instead), shop-sold effects, and balance runs of the effect strengths over long play. Two 48 hour simulations ran fine.
