# Quests, orders and hunting areas rebuild

Status: in progress (phase 1 done, phase 2 next)

Source: the user's request of 2026-11-09. The party gets **quests** (taken in cities or through the carrier, with a bag-space rule), a **hunting area** of up to 10 adjacent hexes, and a clear order of priority. The old order queue goes away.

## The gameplay this has to give (the user's story)

In a city the player takes 3 quests, selects 3 hexes to hunt on (two of level 5-7, one of 7-9) and disables one of the quests. The party walks to the first quest, then the second (closest first), meeting enemies on the way, resting when hurt and moving on. When both are done it walks to the hunting area and hunts there until told otherwise. Hours later: two quests are done but not handed in, the party has levelled twice. The player enables the third quest (the party goes for it) and sends the carrier to the city, which sells items, hands in the two finished quests, buys an item and takes a new quest. The carrier walks back. When the party finishes the third quest the carrier arrives with the rewards and the new quest; the new quest starts enabled, so the party goes to it; when it is done the party goes back to the hunting area.

## Decisions (from the user)

- **Rewards wait for the turn-in.** A finished quest pays nothing (gold, XP and items alike) until it is handed in, at a city or by the carrier, and only if there is room for its items. Otherwise it stays on the list as "done, not delivered" and is tracked. The party does not go to a city on its own to hand in: the player sends the party there ("Go there") or sends the carrier.
- **Quest givers:** **each city has its own list of quests.** A quest appears on a city's board when it is unlocked: by finishing other quests (the tasks that lead to it), by clearing a dungeon, or by level. A quest can be taken only at the city that offers it (or by the carrier, from that city's board); it can be handed in at any city (or by the carrier at the nearest one).
- **Quests can mark the map:** a quest can ask the party to reach a specific point on the map, and can make dungeons appear on the map for the party to clear.
- **Hunting area:** one tile means the party stays there and hunts, as it does today. Several tiles mean the party **patrols them in a fixed loop** and keeps moving; it does not stop for one fight per tile: each step may trigger a fight, as usual.
- **Priorities:** 1) a "Go there" destination (a city or a dungeon, one at a time, as today's go-to order), 2) enabled quests, the closest first, 3) the hunting area. The order queue and the "hunt on this hex" order of the last rebuild go away.
- **Limits:** at most 10 hexes in the area (a setting, 10 for now). New quests start enabled. A quest can be disabled and enabled again by the player; a disabled quest is kept, not worked on, and not abandoned.

## What exists today (and what changes)

- Quests are listed and accepted anywhere (`GET /parties/:id/quests`, `POST .../accept`), each acceptance also queues a 'quest' order; the active list is capped at 5. Objectives (kill, visit, clear) are tracked per quest; when all are done `settleQuests` pays at once: gold and XP immediately, reward items to the bag or to `pendingItems` when the bag is full.
- The order queue (`PartyState.orders`: goto, quest, hunt) decides what the party does; the first order drives, with a "hunt on this hex" order from the last rebuild and an automatic hunting spot when there are no orders (`startHunting`).
- Travel is a series of timed hex steps with **no fights on the way**; fights happen only when the party hunts (`startWildFight`) or enters a dungeon.
- The carrier pet's trip (`sendPet`) sells items, buys a shopping list, comes back with the goods; goods wait in `pet.waiting` until the shared bag has room.

## The new rules

1. **Quest states.** Each taken quest is `taken` (being worked on or waiting), with `enabled` (default true), and when its objectives are done it becomes `done` (awaiting turn-in): progress stops, nothing is paid, the party stops working on it. A handed-in quest moves to `completed` (repeatable quests can be taken again). The player can enable or disable a taken quest at any time; a done quest cannot be disabled or abandoned.
2. **Taking quests.** At a city (the party is on it or beside it, the same range as trading) the player sees that city's board: its quests that are unlocked and that the party could take (level, requirements and reachability, as `questAvailability` decides today, plus what the city unlocks by finished quests and cleared dungeons) and takes any of them while fewer than 5 are taken (done ones count until handed in). The carrier takes quests too: the player picks them when sending it, from the board of the city it will visit; they reach the party when the carrier is back and start enabled.
3. **Turn-in.** A done quest is handed in when the party is at a city and the player asks, or automatically when the party arrives at a city on a "Go there"; or by the carrier when it reaches a city (all quests that are done at that moment). Handing in pays gold (shared), XP (with its level-ups), and delivers the items (reward item, accessory). **Room rule:** a quest is handed in only if every item it gives fits: the shared bag for the party, the carrier's bag for the carrier (its capacity less what it carries). If not, that quest stays done and tracked, and the next one is tried (one that fits can go through). Gold and XP are never blocked by room, but they are paid with the items: a quest is handed in whole or not at all.
4. **Carrier timing.** The carrier hands in at the city when it arrives there and carries the rewards back; gold, XP and items reach the party when it is back (and the items still wait for room in the shared bag if it is full, as the goods do today). New quests also reach the party when it is back.
5. **The hunting area.** A set of up to 10 hexes, every one connected to another by adjacency, all walkable and in open regions. Selecting a new area replaces the old one; the player can clear it. One tile: the party walks there and hunts in place. Several tiles: the party walks the area as a **loop**: a closed walk that visits every tile through adjacent steps (a walk around a spanning tree of the area, so it goes out along each branch and back), starting from the tile of the area nearest to it, repeated for ever.
6. **Fights on the way and when hunting (new; today travel has no fights).** Every step has a chance to start a wild fight, with the encounters of that hex's region. The chance depends on where the party is walking: **on a road** it is low, **in the wild** it is higher, and **inside its hunting area** it is higher still (see "Encounter chance" below). One hunting tile means fights back to back, as today. Cities and dungeon hexes have none. After a fight the party rests if it needs to and goes on.
7. **Priority, each time the party decides what to do** (after every step, fight or rest): rest if hurt (as now) > inside a dungeon, continue it > a "Go there" destination > enabled quests that are not done, the one whose next target is **closest** (by walking time) first > the hunting area > the automatic hunting spot (as today, when nothing is set). A quest's next target is its first unfinished objective: the hex of a place to visit or clear, or the nearest hunting ground of a monster to kill (as `huntFor` finds it today).
8. **Dungeons.** "Go there" on a dungeon enters it as today. A boss dungeon still needs its quest to be *taken* (enabled or not).

## Encounter chance (my proposal, to be tuned)

The user wants fewer fights on roads, more in the wild, the most when hunting, and is not sure how to compute it. A simple way that stays fair across terrain: give each situation a **rate**, in expected fights per 10 ticks of walking (a plains hex costs 10 ticks, a road hex 5, a mountain more), and turn it into a chance for each step from the time the step takes: `p = 1 - (1 - rate) ^ (stepTicks / 10)`. A slow, rough hex therefore has more chances than a quick road hex, and the encounter rate per hour of walking is the same in any terrain of the same kind.

| Where the party walks | Rate (first guess) | About one fight every |
|---|---|---|
| On a road or a bridge | 0.06 | 17 plains hexes |
| In the wild (any other hex outside the area) | 0.25 | 4 plains hexes |
| Inside its hunting area (several tiles, patrolling) | 0.60 | 1.7 plains hexes |
| A single hunting tile | a fight after another, as today | |
| A city or a dungeon hex | 0 | |

A hex is "road" when its overlay is a road or a bridge, "hunting" when the party is on a tile of its area (also on a road inside the area, since that is where the player wants fights), otherwise "wild". The three rates are settings, tuned with a balance script that walks a party along each kind of route and counts fights per game hour. The level of the fight comes from the hex it happens on (`startWildFight`), as when hunting.

## Death

Unchanged in the rules and kept in the new flow: a defeated party is teleported to the last city it visited, loses its share of gold and some items as now, **rests to full health there**, and then decides again with the usual priority, so it **goes back to its last objective** (the destination, the quest, or the hunting area) on its own. Nothing protects a party from an area that is too strong for it: it will keep dying and walking back. The player has to notice and change the area. To help with that, the party card and the away summary say how many times the party was defeated since the current area (or destination) was set ("Defeated 3 times in this area"). A hardcore party is still lost for good.

## Quests that mark the map (new content rules)

- **Per-city boards:** `QuestDef.giver` (a city id) says whose board it is on; `requires` (quests) and a new `requiresCleared` (dungeon sites) unlock it; `minLevel` as today. Every existing quest is given a city (the one in the region of its first objective, or the starting city).
- **Points on the map:** a new objective `{ type: 'reach', hex, label }`: the party must stand on that hex (the hex is not a site). It is drawn on the map as a marker while the quest is taken (dimmed while it is disabled) and counts as the quest's next target for "closest first".
- **Dungeons that appear:** `QuestDef.spawns?: SiteDef[]` (dungeons, with their own stages and level). They appear on the map for that party when the quest is taken and stay until the quest is handed in or abandoned; a `clear` objective can name one. They are party-specific (`PartyState.questSites`), so the world data is never changed: a helper builds the world the party sees by adding its quest sites to the shared one, and every rule that looks up a site uses it.

## Data model

- `QuestProgress` gets `enabled: boolean` and `doneAt?: number` (when its objectives were met). `PartyState.quests`: `{ active, completed }` stays, with `active` holding taken and done quests.
- `PartyState.orders` is removed. New: `destination?: { siteId }` (the "Go there" target) and `hunt?: { tiles: Hex[]; patrol: Hex[]; at: number }` (the area, its loop and the position in it). Old saved parties are reset (the game is not released), as in the earlier rebuilds.
- `PetTrip` gets `takeQuests: string[]` (what to take at the city), `delivered: Array<{ questId, ... }>` (quests handed in at the city, with their rewards held) and `newQuests: string[]` (to start when it is back).
- `QuestDef` gets `giver`, `requiresCleared` and `spawns`; `Objective` gets the `reach` type; `PartyState` gets `questSites` (dungeons the quests made appear) and `lastDeaths` (defeats since the area or destination was set).
- Config: `MAX_TAKEN_QUESTS = 5`, `MAX_HUNT_TILES = 10`, and the three encounter rates (road, wild, hunting).

## Phases

1. **World rules** (`packages/world`): the new quest states, taking and handing in with the room rule, enable/disable, the hunting area and its loop, the new priority in `decide`, fights on the way with the three rates, death resuming the last objective, removal of the order queue. Tests for every rule above (a scripted version of the user's story as one long test).
2. **Quest content rules** (`quests.ts`, `types.ts`, the world data): per-city boards (`giver`, `requiresCleared`), the `reach` objective, quest dungeons that appear (`questSites` and the world-as-the-party-sees-it helper), every existing quest given a city and its unlocks; the balance script for the encounter rates. Tests.
3. **The carrier** (`caravan.ts`): taking quests and handing in at the city, rewards carried back, room in the carrier's bag, new quests started on return; feed events. Tests.
4. **Server and API:** routes to take a quest at a city, enable or disable it, hand in at a city, set and clear the hunting area, set a destination; the party summary (taken/done/disabled quests, the area and loop, the destination, the city board); the carrier send request with quests; the old order routes go away; saved parties are reset by a migration. Tests.
5. **Web:** the world map: tapping tiles adds or removes them from a selection (adjacent only, up to 10), the popup shows the levels of the selected tiles and a **Hunt** button, the active area is drawn on the map (with the patrol loop faintly); "Go there" for cities and dungeons stays as a single destination. A quests screen: the city board (only at a city), the taken list with an enable switch, "done, not delivered" with the reason (no room), hand in. The carrier form gets the quest picks. Quest markers (points and quest dungeons) on the map. The old Orders tab and its tests go. The away summary and cards mention quests done and waiting for delivery.
6. **Cleanup and docs:** remove dead order code and text, update the README/design notes, balance scripts for the travel fight chance, notes in this plan.

## Assumptions (please correct)

- **Closest first** is by walking time from where the party stands, recomputed after each step. (Confirmed.)
- **A done quest that cannot be handed in** just waits; the party does not stop or go anywhere because of it. (Confirmed.)
- **The loop** starts from the tile of the area nearest the party and walks each branch out and back; one tile means no loop. (Confirmed.)
- **The carrier** hands in only the quests done when it reaches the city; gold, XP and items arrive when it is back. (Confirmed.)
- **Existing saves** are reset. (Confirmed.)
- **Encounter rates** are the table above, for the user to change.
- **A quest dungeon** stays on the map until its quest is handed in (so a cleared one is still shown); abandoning the quest removes it. A `reach` point is done the moment the party stands on it, wherever it stands (as a visit objective is).
- **Hand-in in any city** stays as the user answered, even though boards are per city.
- **Defeats** keep their current cost (gold share and some items, as now).

## Phase 1 notes (what exists now)

- **Model (`packages/world`):** `PartyState.orders` and the `Order` type are gone (old saves lose the field in `normalizeParty`). New: `destination` ("Go there": a city or a dungeon), `hunt` (the area: `tiles`, the `patrol` loop and `at`, the place in it) and `defeatsHere`. `QuestProgress` has `enabled` (missing means on) and `doneAt`.
- **Hunting area (`hunting.ts`):** `MAX_HUNT_TILES = 10`, `huntAreaProblem` (empty, too many, repeated, off the map, not walkable, a city or dungeon, not touching), `isConnected`, `patrolLoop` (a closed walk over the area: out along each branch and back, in a fixed order, starting at a given hex), `nearestAreaHex`. One hex: the party walks there and fights in place, fight after fight. Several: it takes one hex of the loop at a time, going round for ever; a party outside the area first walks to its nearest hex.
- **Priority (`decide` in `sim.ts`):** forced rest, rest when hurt, a dungeon in progress, then the **destination**, then **enabled quests that are not done, the one with the closest next target first** (walking time from where the party stands, recomputed at every decision; a kill objective counts as 0 when the party is already in a region where the monster lives, otherwise the walk to the nearest hunting spot; unreachable quests are skipped), then the **hunting area**, then the old automatic hunting spot when nothing is set.
- **Quests wait to be handed in:** when the objectives are done the quest gets `doneAt` and a `quest_done` event; nothing is paid. `delivery.ts` (`handInQuests`, `rewardItems`, `doneQuests`) hands in whole quests only, in the order taken, only when every item fits in the bag it is given (`room`); one that does not fit stays done (a `quest_waiting` event with `no_room`) and the next is tried. It pays gold (shared), XP (with level points) and the items, and emits the old `quest_completed` and `level_up`. The party hands in when it arrives at, or already stands in, a city it was sent to (the destination), or when the player asks (`handInAtCity`, which needs the party in or beside a city). `pendingItems` is no longer used for quests.
- **Actions (`actions.ts`):** `setDestination`, `clearDestination`, `setHuntArea`, `clearHuntArea`, `grantQuest` (no place check: for the carrier, phase 3), `takeQuest` (needs a city: the party in it or beside it), `setQuestEnabled`, `abandonQuest` (not for a done quest), `handInAtCity`. `addGotoOrder`, `addHuntOrder`, `moveOrder`, `acceptQuest` and `MAX_ORDERS` are gone. Per-city boards are phase 2 (today every city offers every available quest).
- **Fights on the way:** every travel step ends with a chance of a wild fight (`meetsEnemies`): `encounterRoad` 0.06, `encounterWild` 0.25, `encounterHunt` 0.6 fights per 10 ticks of walking (a hex counts as road when its overlay is a road or a bridge, as hunting when it is in the area), turned into a chance per step by the ticks the step takes. None in a city or at a dungeon. A fight on the way interrupts the walk; the party then decides again and re-plans. These are first guesses; the balance script for them is phase 2. The golden test values changed because travel now has fights.
- **Death:** unchanged (back to the last city, forced rest) and the party resumes by the usual priority; `defeatsHere` counts the defeats since the area or destination was set and is in the `defeat` event.
- **Server and web kept working:** `orders` in the party summary is now built from the new state (the destination as id `destination`, each enabled unfinished quest as `quest:<id>`, the area as `hunt`); `POST /orders` sets a destination (a place) or a one-hex area (a hex); `DELETE /orders/:id` clears the destination or the area or switches a quest off; new `POST /quests/:id/enabled` and `POST /quests/handin`; the quest accept route now needs the party in a city; quest info has `enabled` and `done`. The proper routes (a multi-hex area, boards) are phase 4 and the screens phase 5.
- **Tests:** world `hunting-quests.test.ts` (area rules and loop, setting an area, hunting one hex and many, encounter rates, done quests and hand-in with the room rule, taking in a city, disabling, closest first, priority, defeats, and the story: three quests, one disabled, an area, hours later two done, enable the third, hand in), updated `quests`, `sim`, `gold`, `actions` tests; server tests for the new routes.

## Phase 2 notes (what exists now)

- `QuestDef.giver` (a city id, required), `requiresCleared` (dungeon ids that must be cleared), `spawns` (dungeons that appear for the party while the quest is taken). `questBoard(world, cityId)` lists a city's quests by level.
- `takeQuest` only works in the giver city (`wrong_city` otherwise); `grantQuest` (carrier, phase 3) is place-free.
- `reach` objective: a point on the map; done when the party stands on it (checked after every travel step). The party walks there like to a site.
- Quest dungeons live in `PartyState.questSites`; `syncQuestSites` adds them when a quest is taken and removes them when it is handed in or abandoned. `worldFor(world, party)` is the world as the party sees it (the shared world is never changed); `advance`, destination and hunting-area actions and the server summary use it.
- Content: every quest has a giver (Oakhaven or Stonebridge; high regions use their city); new quests `the_old_well` (reach) and `smoke_on_the_hill` (needs the Goblin Warren cleared, spawns Smoke Hollow).
- `pnpm --filter @game/world balance:rates`: fights per hour on roads, in the wild and hunting.
- Server: `QuestInfo` has `giver`/`giverName`; the objective label handles `reach`. Still to do in phase 4: expose `questSites` and reach points in the public data for the map.

## Phase 3 notes (what exists now)

- `sendPet(..., viewer, questIds)`: the pet can take quests from the board of the city it goes to (checked when sent: giver, availability, the 5-quest limit). A trip with only quests or only done quests to hand in is allowed.
- On reaching the city the pet hands in the quests that are done at that moment, in the order they were taken, as long as their items fit in the carrier's bag (its size minus the shopping); the others wait (`quest_waiting`). Handed-in quests leave the list at once.
- Gold, XP (with level-up points) and items arrive when the pet is back (`quest_completed` with `by: 'pet'`; items wait for room in the shared bag like other goods). New quests start enabled then (`quest_taken`, or `quest_missed` if no longer possible). Quest dungeons are synced both times.
- `PetTrip.takeQuests` and `PetTrip.delivered` hold this. The API/route for sending quests comes in phase 4.

## Phase 4 notes (what exists now)

- New routes: `PUT/DELETE /parties/:id/hunt` (body `{ tiles }`, 1-10 hexes; a bad area is 409 `invalid_area`), `PUT/DELETE /parties/:id/destination` (`{ siteId }`). `POST /pet/send` takes `questIds`. Taking a quest at the wrong city is 409 `wrong_city`.
- Party summary: `destination`, `hunt` (tiles, loop, position), `questSites` (the dungeons the quests made appear), `defeatsHere`; quest objectives carry `hex`/`siteId` for map markers; quests carry `giver`/`giverName`. `siteInfo()` is shared by the public world and the quest sites.
- Saved parties need no SQL migration: loading drops the old `orders` and quests default to enabled.
- The old `/orders` routes and the `orders` summary field stay until the web is moved to the new ones in phase 5; they are removed in phase 6.

## Phase 5 notes (what exists now)

- Map: tapping a place selects it (popup: Go there / Cancel). Tapping wild hexes builds a hunting area: a tapped hex touching the picked ones is added (up to 10), a tapped picked hex is removed (only if the rest still touches), a hex that does not touch starts a new pick. The popup shows the regions and level range, and **Hunt** sets the area (`PUT /hunt`). The active area is drawn with a faint fill and its patrol loop; places that taken quests are about get a ring, reach points get a gold marker with the quest name, and quest dungeons are drawn like others (they come from `party.questSites`).
- Quests tab: the "Orders" tab is gone. The tab shows the taken quests (On switch, objectives, "Done, paid when handed in at a city", Abandon), a hand-in button when a city is near, and the board of the city the party is in or beside (available and locked quests with their reasons). Elsewhere it says to go to a city.
- Home: the Orders card became "Doing" (destination, hunting area with cancel buttons, and a note after two or more defeats in the same area).
- Trade tab (carrier mode): the board of the pet's city as checkboxes, a note when it will hand in done quests, and the send request carries `questIds`.
- Feed and away summary: texts for `quest_done`, `quest_waiting`, `quest_taken`, `quest_missed` and pet hand-ins; the overview page lists quests finished (waiting to be handed in) and quests with no room for the reward.
- Not checked in the running app. The old server `/orders` routes and `orders` summary field are no longer used by the web; they go in phase 6 with their tests.

## Phase 6 notes (cleanup, done)

- Removed the old order API: `POST/DELETE /orders`, `/orders/:id/move`, the `orders` field of the party summary, `OrderInfo`, `orderInfo()`, `addOrderSchema` and `questTargetSite`. The server tests that used them now use `PUT/DELETE /destination` and `PUT/DELETE /hunt`.
- README: the "Orders and quests" section is now "Quests, destination and hunting area"; the API list and the screen descriptions follow the new routes and tabs.
- Unused imports (lint) cleaned up in the files touched.
- The feed event `order_failed` keeps its name so stored feeds still read; it now means "could not follow the destination".
- Still open: the huge-boss stat multiplier question; nothing in this rebuild has been played in the running app.
