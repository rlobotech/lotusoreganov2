# Inventory layout, item tooltips and item effects

Status: in progress (phase 1 done)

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
