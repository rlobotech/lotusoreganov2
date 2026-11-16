# Level zones, dungeon crawls, hidden rooms and a clean replay view

Status: done (all phases); not deployed yet

## Decisions (from the user)
- **Wild level comes from the zone**: a random level inside the zone's band, not the party's level.
- **Every dungeon reopens 24 hours after a clear**, boss dungeons too. A boss dungeon unlocks its region only once; repeat runs give the chest, gold and XP.
- **Room kinds**: fight, treasure, trap, shrine, curio and the boss room (all four extra kinds).
- **Hidden rooms**: in every boss room and some normal dungeon fights. Wild fights stay plain.
- **Region difficulty** (added later, see phase 2b): starts at 1.0, +0.05 per won fight (max 2.0), -0.10 per lost fight (min 0.7), scales how many monsters a fight has, and resets to 1.0 when the party enters another region.

## What the user asked
- Rebuild the world map so every region is split into smaller **zones with their own level band** (around Oakhaven 1-2, further north 5-7; a 1-10 region holds bands like 1-2, 1-3, 2-4 ...), spread over the region.
- **More dungeons**, each ending in **epic loot**.
- Dungeons shown like **Darkest Dungeon**: the party walks through corridors from room to room; a room can give rewards or hurt the party.
- A cleared dungeon is **locked for 24 hours**, then can be run again.
- Replay: an **eye button** left of the full screen button (top right) that hides all the UI.
- Battles with **hidden rooms** that open when something happens (for example a boss fight: when some enemies die, a room behind the party opens with more enemies).
- Ideas (below).

## Where things stand today
- The map is 40x40 hexes with 9 regions (53 to 176 hexes each): Greenwood 1-5, East Moors 6-20, then the seven `TIERS` regions up to 100. A region is one zone with one level range.
- A wild fight's level follows the **party** (party level +-1, clamped to the region's range), so the land itself has no level: walking north does not make fights harder.
- Every region has a city, one dungeon (3 stages) and a boss dungeon (4-5 stages); Greenwood and the East Moors have hand-made ones (Goblin Warren, Goblin King's Keep, Old Crypt, Smoke Hollow). About 22 dungeons in all.
- A dungeon is a list of fight stages. Clearing one pays gold and XP and puts it in `party.cleared` **forever** (it can never be run again).
- The replay shows a turn wheel, the party and enemy lists, the round chip, unit cards and the full screen button.
- Arenas are a grid with blocked tiles and spawn tiles; every unit is on the field from round 1.

## Phases

### Phase 1. Replay: hide the UI (done)
Done: the eye button sits left of full screen; it (or `H`) hides the turn wheel, party and enemy lists, round chip, unit cards, full screen button, controls and the health bars over units. The eye stays, dimmed until hovered. Stored per device (`lotus.replay.clean`). Listed on the Controls page.
- An eye button just left of the full screen button. Clicking it hides everything over the battle (turn wheel, party and enemy lists, round chip, unit cards, skill row, the controls bar); only the eye button stays (dimmed, shows on hover/tap) to bring it all back. Works in and out of full screen, keyboard `H` too. Remembered per device.

### Phase 2. Level zones inside every region (world)
- New `SubZone` data: id, name, region, level band (min-max), hexes. A region's hexes are split into 4 to 10 zones (bigger regions get more), grown from seeds so each zone is a connected patch.
- Bands rise with the walking distance from where the region is entered (Oakhaven for Greenwood, the gate for the others) towards the gate to the next region, and they overlap: Greenwood 1-5 becomes about 1-2 (around Oakhaven), 1-3, 2-4, 3-5, 4-5 near the Goblin King's Keep. The East Moors (6-20) get about 6 to 8 bands, and so on.
- Names: a short name list per region (for example "Oakhaven Fields", "Mossy Hollow", "Wolfrun Thicket").
- **Wild fights take their level from the zone**, not from the party: a random level inside the band. The XP penalty for hunting far below your level stays, and a zone above your level is dangerous.
- Hunting spot search and hunting area orders prefer zones that fit the party's level (the existing scoring, per zone instead of per region).
- Encounters stay per region, with the region's three monsters; low bands pick the smaller packs more often.
- Tests: every passable hex is in exactly one zone, bands rise from entry to exit, bands cover the region range, zones are connected. Balance run at each zone's own levels.

Phase 2 notes (done):
- `level-zones.ts` builds the zones from the map: walkable hexes of a region are ranked by `steps from entry / (steps from entry + steps to the onward gate)` (the onward gate is the one to the region that opens soonest), cut into k equal runs, blocked hexes join a neighbour and stray pieces join the zone they touch most, so every zone is one patch. k = 4 to 10 (one per level of span, at most one per 5 walkable hexes). Bands overlap like 1-2, 1-3, 2-4, 3-5, 4-5 and are at most 5 levels wide (`MAX_BAND`). `WorldDef.levelZones` / `levelZoneOf`; `bandAt(world, hex)` falls back to the region range.
- Result: Greenwood 1-2, 1-3, 2-4, 3-5, 4-5; East Moors 6-10, 8-12, 11-15, 14-18, 16-20; the bigger regions 8 to 10 zones of 2-3 levels each (Ashen Volcano 8 zones of 4 levels).
- Wild fights: a random level in the band; the fight title is the zone name ("Mossy Hollow: Goblin pack"); the XP penalty starts above the band's top.
- Hunting: `levelMismatch` scores a band against the party level (best when the band tops out one level above the party); an idle party that stands on a site or in a zone that does not fit (`bandFits`: top of band from party-2 to party+1) looks 12 hexes around for a zone that fits. Kill-quest hunts also leave a zone whose band does not fit for one in the same region that does.
- Balance (20 parties x 48 h, `pnpm --filter @game/world balance`): 29 defeats in 742 fights, against 43 in 708 before (wide bands first sent level 9-10 parties into level 11-12 monsters; the fit rule fixed that). The remaining defeats at level 11 are mostly the Old Crypt (no rest).
- Golden hashes retaken (all eight). The two longest sim tests got 90 s timeouts (they look for defeats, and there are fewer now).
- Not done: low bands do not pick smaller packs (phase 2b's difficulty covers pack sizes). Phase 3 shows the zones on the map.

### Phase 2b. Difficulty that grows inside a region (world + web)
- New `party.difficulty` (number) and `party.difficultyRegion` (the region it belongs to). Starts at **1.0**.
- Every **won** fight: +0.05, up to **2.0**. Every **lost** fight (party defeated): -0.10, down to **0.7**. A draw changes nothing.
- It scales **how many monsters** a wild fight has: each spawn's min and max are multiplied by the difficulty and rounded with the seeded RNG (so 1.5 x a 2-3 pack gives 3-4.5, i.e. 3 to 5 with the fraction as a chance). At least 1 monster always; at 0.7 a 1-monster spawn stays 1, but a pack of 3 can drop to 2. Huge (2x2) monsters count as more room, and a cap per arena keeps fights from overflowing the spawn tiles.
- **Entering another region** (a hex of a different region, not a different level zone) resets it to 1.0 and logs a feed line ("New region: difficulty back to x1.0"). A defeat that sends the party to a city in another region also resets it.
- **Wild fights only** (the user's choice): dungeon fights always stay at x1.0, but a dungeon fight still counts as a win or a loss for the difficulty.
- XP and loot of a fight already grow with the number of monsters, so a higher difficulty pays more without extra rules.
- Shown on the party screen and the map ("Difficulty x1.35") with a tooltip explaining the rule.
- Tests: the steps and caps, the reset on region change and on defeat respawn, monster counts at 0.7 / 1.0 / 2.0, determinism. Balance run at x1.0, x1.5 and x2.0 so x2.0 is hard but winnable at the zone's band.

Phase 2b notes (done):
- `PartyState.difficulty` / `difficultyRegion`; `nextDifficulty` (rounded to two decimals, so 20 wins are exactly x2.0) runs after every won or lost fight, dungeon fights included; a draw changes nothing. `syncDifficultyRegion` runs on every travel step, after a defeat respawn, at the start of every sim step (covers teleports) and before a wild fight; the feed says "New region (East Moors): difficulty back to x1.0 from x1.60." when it had moved.
- Wild fights only: each spawn's count (after the party-size adjustment) is multiplied, the fraction a chance for one more (`scaledCount`, no extra roll at x1.0), at least 1; a fight holds at most 6 monsters at x1.0 and up to 10 at higher difficulty. Fight payloads carry `difficulty`.
- Engine: a unit with no spawn tile left now stands on the free tile nearest its edge in any fight (before, only fights with big units), since arenas have 6 enemy spawns.
- UI: "Difficulty x1.35" under the party name, coloured above or below x1.0, with a tooltip of the rules (the summary has `difficulty`). Checked in the browser.
- Balance (20 parties x 48 h): the difficulty settles where the party wins most fights. Defeats by difficulty: x1.0 21/181, x1.25 13/152, x1.5 13/146, x1.75 8/106, x2.0 0/63; x0.7-0.95 9/17 (parties pushed down by a hard spot). Overall 64 defeats in 665 fights (about 10%, the old 8-12% target), against 29 in 742 without it. Fewer fights fit in the time (longer fights), level after 48 h 9.4 against 9.7.
- Golden hashes retaken (all eight).

### Phase 3. Level zones on the map (web)
- The world map draws thin zone borders and a level tag ("2-4") in each zone, dimmed when far above the party; the hex tooltip shows the zone name and band; the hunting area picker shows the band of the hexes picked.
- The region view (Cities tab and map legend) lists the zones of the region with their bands.

Phase 3 notes (done):
- `WorldInfo` carries `levelZoneOf` and `levelZones` (id, name, region, band).
- Map: thin light lines between level zones, stronger dark lines between regions; each zone's band ("2-4") on the hex nearest the middle of its land, shown when hexes are at least 26 px wide (hidden on the whole-continent view): white when it fits the party (top of band at most one above), red when its monsters outlevel the party, grey when far below; dimmed in closed regions.
- The hex popup reads "Goblin Ridge, Greenwood · monsters level 4-5" (red or grey the same way); the hunting area popup lists the level zones picked and the levels they span.
- Checked in the browser at level 1 (1-2 white around Oakhaven, 1-3, 2-4, 4-5 red; popup text and colour).
- Not done: the Cities tab has no region view to list the zones in, so the list was left out (the map tags cover it).

### Phase 4. Dungeons as rooms and corridors, epic loot, 24 hour lockout (world + server)
- A dungeon becomes a **path of rooms joined by corridors**. Room kinds:
  - **Fight**: an encounter (as today's stages).
  - **Treasure**: gold and an item roll.
  - **Trap**: hurts the party (a share of max health, a type that resistances reduce), sometimes avoided (chance from the party's best Dexterity).
  - **Shrine**: heals, restores mana, or gives a buff for the next fight.
  - **Curio**: a random outcome, good or bad (Darkest Dungeon style: a chest that may be a mimic fight, an altar that heals or curses).
  - **Boss**: the last fight, then the **reward chest**.
- Corridors can hold a small event too (a trap or an ambush fight).
- **Reward chest**: at least one **epic** item at the dungeon's level (plus gold, XP and a chance for a second item); boss dungeons also roll a caravan accessory or a rare book.
- **Lockout**: `party.cleared` keeps the first clear (unlocks and quests do not change), and a new `party.dungeonCooldowns` holds when each dungeon reopens (clear time + 24 hours). Orders to a locked dungeon are refused with "reopens in 5h 20m"; the map shows the timer.
- **More dungeons**: about 2 more per region at different zone bands (so every region has a low, a middle and a high one, plus its boss dungeon), each with its own theme, room list and arena. That is about 18 new dungeons, around 40 in all.
- Feed events: `dungeon_room` (kind, outcome, damage, loot), `dungeon_chest`.
- Tests: room outcomes are deterministic from the seed, traps never kill (leave at least 1 health), the lockout, the chest rarity, every dungeon is reachable and its level fits its zone.

Phase 4 notes (done):
- `StageDef.kind` (fight by default, or treasure, trap, shrine, curio); `withRooms` (dungeon-rooms.ts) puts a room after every fight but the last two and one before the boss, kinds and names from the dungeon id, applied to every dungeon (also the quest hideout). A 3-fight dungeon has 5 rooms, a 4-fight one 7.
- Rooms without a fight are a `room` activity (3 ticks): the outcome is rolled on entering (`resolveRoom`) and applied at the end; feed event `dungeon_room` with one line of text. Treasure: 6x monster gold and an uncommon-or-better piece (50% a second). Trap: 20% of max health of one damage type (piercing, fire, earth, electric), less the member's resistance, never below 1 health; each member may dodge (`dodgeChance`: 10% to 45% from Dexterity against the level). Shrine: heal 40%, mana 50% or both 25%. Curio: 30% mimic (the room's encounter one level up, fought like a fight room), 25% loot, 20% blessing (30% heal and mana), 25% curse (12% dark damage, no dodge).
- Chest (`rollChest`): one epic at the last room's level, 30% a second piece (rare or better), boss dungeons 35% a caravan accessory; it goes to `pendingItems` so it is never lost. `dungeon_cleared` lists the chest and `reopensAt`.
- Lockout: `party.dungeonLocks` (site id -> reopen time, `cfg.dungeonLockTicks` 1440). `setDestination` refuses a locked dungeon ("reopens in 22h 59m"); a destination order to a cleared, reopened dungeon goes in again; a cleared boss dungeon needs no quest; zone unlock lines only on the first clear. The summary has `dungeonLocks`; the map popup shows "N rooms", the epic chest line, "reopens in" (Go there disabled) and "Go in again" when standing at an open one. Activity label "Exploring: ...".
- 18 new dungeons (`extra-dungeons.ts`), two per region (names in `EXTRA_DUNGEON_NAMES`), in the level zone about a third and two thirds along (or the nearest zone with a free hex), on the walkable hex farthest from other places, off the road. Level = the zone's lowest level, 3 fights (the region's vanguard, warband, then a warden mixing two packs), limited rests (2), rewards like the normal dungeons. 36 dungeons in all with the quest hideout.
- Balance (`bd.ts` in the scratchpad, 6-8 runs per dungeon with the harness party): rooms do not make the old dungeons harder (shrines even help: Sunken Barrow 0/6 -> 3/6 at its level). At their level the new dungeons clear 0 to 8 of 8 runs; three levels above, 6-8 of 8 in Greenwood, East Moors, Northern Woods and the Wastes, 1-4 of 8 in the Southern Fen, Western Highlands, Southwest Coast and the Volcano, the same regions where the old dungeons are hardest too (their monsters, not the rooms). Region monster tuning is left open.
- Tests: `dungeon-rooms.test.ts` (layout, traps never kill, treasure, shrine caps, mimics, chest, 18 new dungeons at fitting levels, the lockout and repeat runs, boss repeat without quest); sim test updated for rooms.
- Not done: shrine buffs for the next fight (only heal and mana), corridor events apart from rooms, the dungeon view (phase 5).

### Phase 5. The dungeon crawl view (web)
- A side-on Pixi scene in the Darkest Dungeon style: the party (4-5 sprites in a line) walks right through a corridor, the camera follows, doors open into rooms. Each room shows what happened (chest opens with the loot, trap sparks with damage numbers, shrine glow with heals, a fight room hands over to the normal replay and comes back after).
- A progress strip on top: the rooms as icons, the current one lit, the cleared ones checked.
- Shown in the return slideshow (one crawl per dungeon run, fights inside it) and on the party screen while the party is in a dungeon (where it is now, live).
- Placeholder art (dark stone corridor, wooden door, chest, trap and shrine icons) so it works before the real art; an art list in `docs/art/dungeon_art.md` (one corridor background and one room background per dungeon theme, door, chest, props).

Phase 5 notes (done):
- Data: `enter_dungeon` carries the room list (`roomList`), room events carry `effect` (hurt, heal, loot, none), and `WorldInfo` dungeons have `rooms`.
- Feed (`feedItems.ts`): a dungeon run seen from its entrance becomes `crawl` items between its fights: the walk from the entrance (or the room of the fight just won) through the rooms that resolved on their own (and rests), to the next fight's door, the chest (with its items) or a defeat. A run whose start was already seen stays as cards and fights.
- Scene (`viewer/crawlScene.ts`, Pixi, drawn in code): brick wall and floor, an arch per room with its mark (crossed swords, skull, coin, spikes, cross, question mark), torches that flicker, the chest at the end; the heroes' own sprites walk with a bob, the camera follows; traps throw sparks, shrines and blessings glow, words rise (gold, items, Ouch!, Healed), a fight door flashes "Fight!", the chest glows and its items rise in rarity colours.
- `DungeonCrawl.svelte`: the room strip on top (done rooms dimmed, the current one lit), the scene, a caption coloured by what happened, and 1x/3x speed. In the slideshow a crawl moves on by itself 1.5 s after it has played; on the party screen it is a still view of the party at its room ("room 4 of 5").
- Checked in the browser with a real run (time scale 120): the live view inside Mossy Barrow, the lock refusal ("reopens in 12m" at that speed), and Old Watchtower in the slideshow: entrance walk, hand-over to the fight replay, the curio's curse, and the chest with an epic war hammer.
- Art list: `docs/art/dungeon_art.md` (wall, floor, doors, torch, chest, room marks, per theme). The scene does not load art yet; it is drawn in code.
- Tests: crawl grouping in `feedItems.test.ts`.

### Phase 6. Hidden rooms in battles (engine + viewer)
- Arenas can have **hidden rooms**: a walled area (blocked tiles) with a door. Units placed there are not on the field until the room opens.
- **Triggers** (data on the encounter): N enemies dead, an enemy (the boss) below X% health, round N. When it fires, the door tiles open, the units step in and get turns from the next round.
- New log event `room_open` (additive, the format version stays) and the viewer draws the walls, opens the door with a shake and dust, and adds the new units to the lists.
- Used in boss rooms of every boss dungeon (for example the Goblin King: when two guards fall, a room behind the party opens with archers) and in some normal dungeon fights.
- Tests: units in a closed room never act or get hit, each trigger kind, AI and pathing after the door opens, golden hashes retaken.

Phase 6 notes (done):
- Engine: `ArenaDef.rooms` (`HiddenRoom`: tiles where units wait, door), `UnitDef.room`, `CombatInput.roomTriggers` (`deaths` count of enemies, `hp_below` pct of the enemy with the most health at the start, `round` n). A closed room's tiles and door are walls in the grid; its units are kept out of the fight (not in the start snapshot, no turns, no targeting). Rooms are checked at the start of each round and after every turn; when every enemy in sight is dead and enemies still wait, their room opens instead of the fight ending. New event `room_open` (room id, unit snapshots); `start.arena.rooms` lists the closed rooms. Additive: the log format stays, and fights without rooms are unchanged (golden hashes unchanged).
- A unit that runs out of spawn tiles (phase 2b) and the rooms share the placement code; waiting units cannot be bigger than one tile.
- World: `withHiddenRoom(arena)` adds three columns on the party side (rock, a six-tile room in the middle rows, a wall with a door) and shifts everything right (formation tiles too). `StageDef.ambush` (`withAmbushes`, applied to every dungeon): the last boss room hides one of its court (the last spawn of a tile-sized monster), trigger the boss below 50%; the second fight of about half the dungeons hides one of its first pack, trigger two deaths.
- Balance: adding the ambush monster on top of the fight cut clear rates by 20 to 40 points (e.g. 7/24 -> 0/24), so the hidden monster is now taken from the fight instead (a weaker one, two levels down, is added only when the fight has a single monster). Over 24 runs three levels above: 19/24 vs 21/24 without ambush, 8 vs 7, 10 vs 12 (within noise).
- Viewer: closed rooms drawn as brick walls with a wooden door, the waiting units built hidden; on `room_open` the screen shakes, the wall fades, dust rises over the room and rings mark the newcomers. Checked in the browser on a real Goblin Warren boss replay (the Orc Brute waits in the room and steps out).
- Tests: `engine/test/rooms.test.ts` (waiting and not acting, no walking through, each trigger, forced opening, determinism), world `ambushes` test (every boss room has one, and it opens in a real run).
- Not done: rooms on the flanks or in front, more than one room per arena, wild fight ambushes (the user chose dungeons only), auras of waiting units (they start without the team's auras).

### Phase 7. Balance, README and art lists
- Balance runs: wild zones at their own bands, every dungeon end to end (rooms + fights), boss fights with hidden rooms.
- README, `PLAN.md`, art docs (`dungeon_art.md`, zone names for the map art).

Phase 7 notes (done):
- Wild encounters at each zone's own levels (`balance:encounters --own`): Greenwood, East Moors, Northern Woods, Frozen North, Sand Wastes and Ashen Volcano lose 0-10%. Three were far worse: the Western Highlands vanguard (two Stone Gargoyles whirlwinding beside a Storm Caller, 17-40%), the Southwest Coast pack (Shade Archers volleying, 17-30%, two thirds of the health lost in a win) and the Southern Fen warband at 35 (the Fen Witch healing it, 30%).
- Tuning: `MONSTER_POWER_TUNING` in monsters.ts (a per-monster multiplier on health, damage and healing): Stone Gargoyle 0.85, Shade Archer 0.8, Fen Witch 0.9, Fen Wisp 0.9. After: Highlands vanguard 3-13%, Coast pack 0%, Fen pack 0-3%.
- Dungeons, 12 runs each with a party three levels above: 26 of the 35 clear 8-12 times; the hardest are Drowned Chapel 5/12, Shipwreck Hold 6/12, Frostgiant Keep 6/12 and the last boss, The Dragon's Maw, 5/12. Before this pass several dungeons cleared 0-2 of 6.
- The whole-party run (`balance`, levels 1-11) and the golden hashes do not change (the tuned monsters live above level 20).
- Art: `docs/art/dungeon_art.md` lists every dungeon with its theme (one per arena). The level zones need no art (drawn on the map in code).

## Ideas for later (for the user to pick)
1. **Light/torch meter** (Darkest Dungeon): torches bought in the city; bright = safer, dark = more traps and ambushes but better loot.
2. **Dungeon difficulty after the first clear**: Normal, then Heroic (+5 levels, better chest) and Nightmare.
3. **Weekly dungeon affixes**: "monsters explode on death", "traps deal double", "shrines are cursed", for variety on repeat runs.
4. **Keys and sealed rooms**: rare keys from wild drops open a sealed vault room in a dungeon.
5. **Elite and champion monsters in the wild**: rare enemies with affixes (fast, vampiric, shielded) and a better drop.
6. **Wandering world bosses**: a boss that moves on the map across zones for a few hours; the first party to reach it gets the fight.
7. **Bestiary and zone mastery**: kill counts per monster and per zone give small permanent bonuses and lore.
8. **Item sets from dungeon bosses**: 2-3 piece sets with set bonuses, each dungeon dropping its own set.
9. **Dungeon records**: fastest clear and fewest rests per dungeon on the leaderboard.
10. **Camping in dungeons** (Darkest Dungeon): a camp spot mid-dungeon with camp skills instead of free rests.
