# Caravan in the Inventory, and the party formation

Status: phases 1 (caravan in the Inventory) and 2 (formation rules and API) done, not deployed. Phase 3 (formation view) not started.

## Decisions (from the chat)
- The Caravan tab is removed. The caravan lives in the Inventory tab as a second view of the hero area.
- The pet's trip status sits under the pet slot in the caravan view.
- The Formation button is in the AI tab only.
- Default formation = today's line: every hero in the front column, party order. Fights do not change
  until a player moves someone (golden hashes stay as they are).
- Extras wanted: caravan hover cards, drag out to unequip, a pet badge on the Caravan button, and
  front/back shown in the replay.

## Phase 1: caravan view in the Inventory
- Inventory tab: a **Caravan** toggle button on the right of the hero strip (the red square). Pressed,
  the five hero cards are swapped for the caravan view; pressed again (it reads "Heroes"), they come
  back. The shared bag stays where it is, under the swapped area. The choice is remembered per
  browser (localStorage, try/catch).
- Caravan view: one wide panel with four slots in a row: **Mount, Carrier pet, Bag, Tent**. Each slot
  is an item square (like the gear slots) next to a reserved sprite area (portrait-like box, roughly
  3:4). Until the sprites exist the area shows a muted outline with the slot name.
- Sprites change with the tier, so an upgrade is visible: the area loads
  `/sprites/caravan/<kind>_<tier>.png` (tiers 1 to 5, e.g. `mount_3.png`), then falls back to the
  nearest lower tier that exists, then `<kind>.png`, then the outline. Dropping art in later needs no
  code; one picture per kind is enough to start, and tiers can be drawn one by one. The art list
  (20 sprites: 4 kinds x 5 tiers, with size and palette notes) goes in the art docs next to the enemy
  and tile tables.
- Drag and drop: a new drop target `{ kind: 'caravan', slot: CaravanKind }`. A caravan item from the
  shared bag can be dropped only on its own kind (the slot lights green, others stay dim). Dropping on
  a filled slot swaps (the old one goes back to the bag, as `equipCaravan` already does). Clicking an
  item in the bag still opens its card; the card gets an "Equip" button for caravan items.
- Drag out: a slotted item dragged onto the shared bag is unequipped (`unequipCaravan`). Blocked for
  the pet while it is out or holds goods (same rule as today; the slot says why).
- Pet status under the pet slot: "Out to Silverford, back in 2 min 10 s", or "Holding 3 goods for the
  bag", or nothing when idle. The "send it from the Trade tab" hint stays.
- Hover cards on the four slots and on caravan items: name, tier, what it does now (travel speed, bag
  slots, rest speed, pet sale rate and capacity), from `caravanEffect`.
- Caravan button badge: a small dot while the pet is out.
- Remove `CaravanTab.svelte` and its menu entry; README's Caravan section moves under Inventory.

## Phase 2: formation (world + engine)
- `PartyState.formation?: Record<memberId, { col: 0 | 1; row: 0..4 }>` (col 0 = front, facing the
  enemy). Missing or partial = the default line. A member who leaves loses its spot; a new member takes
  the first free front tile, then back.
- Engine: `UnitDef.spawn?: Point`. `spawnUnits` uses it when set and free (else falls back to the
  arena spawns as now). Big units and summons are unchanged.
- World: when building the party units for a fight, front col → x = 1, back col → x = 0, row r →
  y = 1 + r (every arena has those tiles free; a test checks it for all arenas).
- Action `setFormation(p, positions)` + `PUT /parties/:id/formation`, validated (5x2 grid, one hero a
  tile, only party members). Any player in the party may change it, like the caravan.
- Tests: default formation gives the same fights (golden hashes unchanged); a back-row mage spawns at
  x = 0; validation errors; members joining/leaving.

## Phase 3: formation view in the AI tab
- AI tab: a **Formation** toggle button on the right of the hero strip (the blue square). Pressed, the
  hero cards (gear row) are swapped for the formation view; the AI boxes stay under it.
- The view: a 2 x 5 grid of battlefield tiles, front column on the right with an arrow "enemies this
  way", back column on the left. Each hero stands on its tile as its front sprite. Drag a hero onto
  another tile to move it; onto a hero to swap. Saved at once (no Done button), with a "Reset" button
  back to the default line.
- Hover a hero: name, class, front or back.
- Replay: the start of a fight shows heroes where they stood (it already draws positions); the hero
  strip tooltip in the replay adds "front" or "back".

## Checks and release
- `pnpm -r exec tsc --noEmit`, svelte-check, eslint, `pnpm -r test`; browser check at 1400x900 of
  both views (drag a caravan item in and out, move a hero, run a fight and see the back-row spawn).
- Commit each phase; deploy when asked.

## Suggestions (not in scope unless you say so)
- Formation presets per hero role ("tanks front") as a one-click button.
- A rows-matter rule later: back column takes less melee damage, or ranged skills get +1 range from
  the back, to make the formation a real choice beyond who gets reached first.
- Show on the world map which accessory slots are empty (a faint icon), to remind players.
