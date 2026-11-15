# Caravan Prompts: Mount, Carrier, Bag, Tent

## Where the game looks for the pictures

Caravan pictures go in `apps/web/public/sprites/caravan/`. The caravan view (Inventory, Caravan button) shows one picture per slot, beside the item square, in a box about 3:4 (up to 170 pixels high, scaled up with sharp pixels).

It tries, in order:
1. `<kind>_<tier>.png` for the tier that is worn (`mount_3.png`),
2. the lower tiers down to 1 (`mount_2.png`, `mount_1.png`),
3. `<kind>.png` (also used when the slot is empty),
4. a dashed outline with the slot name.

Kind is `mount`, `pet` (the carrier), `bag` or `tent`; tier is 1 to 5. So one `<kind>.png` per kind is enough to start, and tiers can be drawn one at a time.

## Generator settings
- Canvas: **48x64** (3:4), transparent background. Bigger is fine if it keeps 3:4.
- Camera: side view, three-quarter turned to the right, standing on the bottom edge (a little floor shadow).
- Style: the same style image as the characters (outline, 2-3 tone shading, no anti-aliasing, no gradients).
- Colour palette: the line of each entry below. Max colours: No limit.
- Keep every tier recognisably the same kind, and let it grow richer with the tier: tier 1 is shabby, tier 5 is legendary (gold trim, a glow, a rarer beast). The rarity colour of the tier (uncommon green, rare blue, epic purple) can show as a small accent.

## Mount

| File | Name in game | Prompt | Palette |
|---|---|---|---|
| `mount_1.png` | Old Nag | old thin brown horse, drooping head, patched blanket, rope bridle | #5a3e2b #7a5a3e #a88a5a #3a2a1f #c9b48a |
| `mount_2.png` | Riding Pony | sturdy small pony, shaggy mane, simple leather saddle | #6b4a2e #8a6a44 #c9a46a #2e2218 #5ab85a |
| `mount_3.png` | Steady Horse | strong chestnut horse, clean leather saddle and bags, blue saddle cloth | #7a3e1f #a8582e #d7a06a #2a1a10 #4a8ae0 |
| `mount_4.png` | Warhorse | armoured black warhorse, steel barding, blue and silver caparison | #1f1b22 #3a3446 #9aa4b0 #d7d2c4 #4a8ae0 |
| `mount_5.png` | Dire Stag | huge pale stag with glowing antlers, violet runes, ornate saddle | #d7d2c4 #a89a8a #5a4a6a #b070f0 #f2d04a |

## Carrier (pet)

| File | Name in game | Prompt | Palette |
|---|---|---|---|
| `pet_1.png` | Stray Dog | scruffy brown stray dog with a small cloth bundle on its back | #6b4a2e #8a6a44 #c9a46a #2e2218 #a88a5a |
| `pet_2.png` | Pack Donkey | grey donkey with two saddle baskets of goods | #6a6470 #8a8494 #c9c3b6 #2e2a33 #5ab85a |
| `pet_3.png` | Trained Hound | lean tan hound with a leather harness and side pouches | #a8582e #d7a06a #3a2a1f #f5ecb0 #4a8ae0 |
| `pet_4.png` | War Mule | big mule with steel-capped harness and a loaded pack frame | #4a3a2e #7a5a3e #9aa4b0 #2a1a10 #4a8ae0 |
| `pet_5.png` | Dire Wolf | huge grey dire wolf with glowing eyes and an ornate pack harness | #3a3446 #6a6470 #c9c3b6 #b070f0 #f2d04a |

## Bag

| File | Name in game | Prompt | Palette |
|---|---|---|---|
| `bag_1.png` | Canvas Satchel | small patched canvas satchel with a rope strap | #a89a7a #c9b48a #6b5a44 #3a2a1f #8a8494 |
| `bag_2.png` | Travel Pack | leather backpack with a bedroll tied on top | #6b4a2e #8a6a44 #c9a46a #2e2218 #5ab85a |
| `bag_3.png` | Deep Haversack | large haversack with many buckled pockets | #5a3e2b #7a5a3e #d7a06a #2a1a10 #4a8ae0 |
| `bag_4.png` | Wayfarer Pack | tall framed pack with lantern, pots and a blue cloth cover | #3a2a1f #6b4a2e #9aa4b0 #d7d2c4 #4a8ae0 |
| `bag_5.png` | Bag of Holding | ornate velvet bag with gold clasp, violet glow spilling from the mouth | #3a1f4a #6a3a8a #b070f0 #f2d04a #f5ecb0 |

## Tent

| File | Name in game | Prompt | Palette |
|---|---|---|---|
| `tent_1.png` | Patched Tent | small lopsided tent of patched hides, one stick pole | #6b5a44 #8a7a5a #c9b48a #2e2218 #8a8494 |
| `tent_2.png` | Canvas Tent | simple canvas A-frame tent with guy ropes | #a89a7a #c9c3b6 #6b5a44 #3a2a1f #5ab85a |
| `tent_3.png` | Cozy Tent | warm dyed tent with a rug at the door and a small lantern | #7a3e1f #a8582e #f08a3a #2a1a10 #4a8ae0 |
| `tent_4.png` | Fine Pavilion | striped blue and white pavilion with pennants | #2a3a6a #4a8ae0 #d7d2c4 #c9a24a #1f1b22 |
| `tent_5.png` | Royal Pavilion | grand purple pavilion with gold finials, banners and a glowing brazier | #3a1f4a #6a3a8a #b070f0 #f2d04a #f5ecb0 |
