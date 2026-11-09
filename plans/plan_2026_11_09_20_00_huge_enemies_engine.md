# Huge enemies in the combat engine

Status: planned (waiting for the user's review)

Source: the user's request for `docs/art/enemy_art.md`: some enemies (Goblin King, Ogre, Dragon...) are **huge**, take **4 tiles (2x2)** and have a **64x64** sprite. Today every unit takes exactly one tile, in the engine, the world and the battle scene. This plan makes the unit's footprint a property of the unit.

## Decisions (from the user)

- **Speed:** a huge unit moves like any other, with the Move stat of its monster (no special rule; the monster's stats say whether it is slow).
- **Allies:** design the rules for any unit, enemy or ally, but build and test enemy spawning first. Huge summons come later as a small addition (placement around the caster, limits).
- **Sizes:** any square size, `size` 1, 2, 3... The rules work for all; only 1 and 2 are drawn and tested now.
- **Placement:** a huge enemy starts at the front of the enemy side (the first free block at the enemy edge); the other enemies take the remaining spawn tiles around and behind it. Arena data does not change.

## How it works (the rules)

A unit has a `size` (default 1). Its position `(x, y)` is the **top-left tile of its square**; it covers `x..x+size-1` by `y..y+size-1`. Everything that used to say "the tile of the unit" now says "the tiles of the unit".

1. **Distance** between two things is the gap between their squares, in tiles with diagonals counting one (the existing rule, extended): a unit touching a huge enemy on any side, corner included, is at distance 1. A huge enemy therefore has up to 12 tiles around it to be attacked from (8 for a normal unit). `distance(a, b)` takes `{x, y, size?}` so almost every call site keeps working unchanged.
2. **Occupancy:** a unit blocks every tile of its square. Nothing walks through a unit (as now).
3. **Movement:** a unit of size n moves its whole square. A step to a new top-left is allowed when all its tiles are inside the arena, not blocked and not occupied by another unit (itself excluded). A diagonal step also needs both orthogonal steps free (the existing no-corner-cutting rule, for the whole square). A step costs 1, the same as for a normal unit. Two pillars one tile apart are a wall for a huge unit.
4. **Line of sight:** between the closest pair of tiles of the two squares; the squares' own tiles never block. Blocked tiles strictly between still stop the line.
5. **Area skills** (radius): a unit is hit once if any of its tiles is within the radius of the target point (the target's nearest tile), not once per tile.
6. **Opportunity attacks:** moving out of an enemy's reach is judged on squares: the walker's square before and after a step against the enemy's square.
7. **Called-up and moved units** (summons, teleport "step beside", retreat, dash) look for a free square of their own size around the caster or target (the ring of tiles around a square, 12 for 2x2).
8. **Start of the fight:** the huge units are placed first, each at the first free square at the enemy edge (scanning from the far edge inward and from the top); the other enemies then take the remaining spawn tiles. An encounter that does not fit is an error caught by a test, not at play time.
9. **The log:** `start` and `summon` snapshots get an optional `size` (left out when 1). `move` paths are top-left tiles. A `skill` event's `x,y` is still the target's top-left tile; the viewer finds the middle from the target's size. The log format number stays 3 (only optional fields are added; old logs have no size and mean 1); the engine version goes up. Fights where every unit is 1x1 must produce **exactly the same logs as before** (a test compares them).

## Phases

1. **Geometry** (`packages/engine/src/grid.ts`). A `Box` type (`{x, y, size?}`), `footprint`, `distance` between boxes, `reach(grid, from, occupied, size)` for squares, `hasLineOfSight` between squares, a helper that lists the free squares around a box. Tests for each (including that size 1 behaves exactly as before and that a huge unit cannot pass between two pillars).
2. **Units, spawns and the log.** `UnitDef.size`, `UnitState.size`, `size` in the snapshots, spawn placement (huge first), occupancy of the whole square everywhere (`occupiedTiles`, the grid checks), engine version. Test: a fight with a huge enemy runs to the end; a property test over many seeds that no two squares ever overlap, none touches a blocked tile and all stay in the arena at every step of the log; all-1x1 fights give identical logs to before.
3. **Rules in combat and AI** (`combat.ts`, `ai.ts`): targeting and range with box distance, area skills, line of sight, opportunity attacks (`provokers`), walking (`walk`) and planning (`planTurn`, approach, retreat, dash), teleport (`stepBeside`), summons (`summonTile`, `canSummon`, `callUp`) for any size. Tests for each rule, plus: a melee hero can hit a huge enemy from every side, a huge enemy approaches and attacks, a huge archer keeps its range, a blast hits a huge unit once.
4. **World content** (`packages/world`). `MonsterTemplate.size`; `monsterUnit` passes it; mark the huge ones (Goblin King, Frost Giant, Elder Treant, Ancient Guardian, Void Lord, The Eternal, Dragon Wyrm now; Ogre, Dragon, Wyvern, King Slime when they are added). A test that every encounter fits its arena (spawns without error) and that its huge units can reach the party in that arena (the pillar layouts allow a 2x2 to pass). Run the balance scripts: huge bosses should not change much since stats decide, but the space they take changes the fights.
5. **Battle scene** (`apps/web`). `UnitView.size` from the log; the scene draws a unit of size n centered on its square: the 64x64 sprite (or a placeholder twice as big) with its feet on the square's diamond, health bar and statuses above the taller sprite, the selection/active ring as a diamond of the square's size, effects (arrows, bolts, hits) aimed at the middle of the target's square, depth sorting by the front row of the square, moves animated along top-left paths, tapping any tile of the square selects the unit. The turn wheel and the team panel need nothing but a portrait (the 32x32 portrait file, as for any enemy). Replay Lab gets a sample fight with a huge enemy. Checked in the browser.
6. **Docs and notes.** `docs/art/enemy_art.md` engine note updated (the footprint rule and the feet diamond), plan notes, and a list of what is left (huge allies and summons, a third size).

## Risks and assumptions

- **Narrow arenas:** some arenas have pillars one tile apart (the forest and the fen especially). A huge enemy there may be unable to reach the party. Phase 4 checks every arena; if one fails, the pillar layout of that arena is loosened (data only) rather than special rules added to movement.
- **No swapping or squeezing:** units never swap places or pass through each other, huge or not, so a huge unit surrounded by its own minions can be stuck. The AI already waits when nothing is reachable.
- **Corner rule:** diagonal steps follow the existing rule for the whole square.
- **Hero and summon sizes:** `UnitDef.size` is read for any unit, so a huge summon only needs a skill that asks for it and a placement test later.
- **Old saved replays:** play as before (no size = 1).
- **Art:** the 64x64 sprite does not exist yet; until it does the placeholder (a drawn figure twice the size) is used, as for every missing sprite.
