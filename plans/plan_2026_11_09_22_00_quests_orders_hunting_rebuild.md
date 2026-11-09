`# Quests, orders and hunting areas rebuild
`
`Status: planned (waiting for the user's review of the assumptions at the end)
`
`Source: the user's request of 2026-11-09. The party gets **quests** (taken in cities or through the carrier, with a bag-space rule), a **hunting area** of up to 10 adjacent hexes, and a clear order of priority. The old order queue goes away.
`
`## The gameplay this has to give (the user's story)
`
`In a city the player takes 3 quests, selects 3 hexes to hunt on (two of level 5-7, one of 7-9) and disables one of the quests. The party walks to the first quest, then the second (closest first), meeting enemies on the way, resting when hurt and moving on. When both are done it walks to the hunting area and hunts there until told otherwise. Hours later: two quests are done but not handed in, the party has levelled twice. The player enables the third quest (the party goes for it) and sends the carrier to the city, which sells items, hands in the two finished quests, buys an item and takes a new quest. The carrier walks back. When the party finishes the third quest the carrier arrives with the rewards and the new quest; the new quest starts enabled, so the party goes to it; when it is done the party goes back to the hunting area.
`
`## Decisions (from the user)
`
`- **Rewards wait for the turn-in.** A finished quest pays nothing (gold, XP and items alike) until it is handed in, at a city or by the carrier, and only if there is room for its items. Otherwise it stays on the list as "done, not delivered" and is tracked. The party does not go to a city on its own to hand in: the player sends the party there ("Go there") or sends the carrier.
`- **Quest givers:** every city has a board; a quest can be taken at any city and handed in at any city (or by the carrier at the nearest one). The party takes quests while it is in or beside a city; the carrier brings back the ones the player picked.
`- **Hunting area:** one tile means the party stays there and hunts, as it does today. Several tiles mean the party **patrols them in a fixed loop** and keeps moving; it does not stop for one fight per tile: each step may trigger a fight, as usual.
`- **Priorities:** 1) a "Go there" destination (a city or a dungeon, one at a time, as today's go-to order), 2) enabled quests, the closest first, 3) the hunting area. The order queue and the "hunt on this hex" order of the last rebuild go away.
`- **Limits:** at most 10 hexes in the area (a setting, 10 for now). New quests start enabled. A quest can be disabled and enabled again by the player; a disabled quest is kept, not worked on, and not abandoned.
`
`## What exists today (and what changes)
`
`- Quests are listed and accepted anywhere (`GET /parties/:id/quests`, `POST .../accept`), each acceptance also queues a 'quest' order; the active list is capped at 5. Objectives (kill, visit, clear) are tracked per quest; when all are done `settleQuests` pays at once: gold and XP immediately, reward items to the bag or to `pendingItems` when the bag is full.
`- The order queue (`PartyState.orders`: goto, quest, hunt) decides what the party does; the first order drives, with a "hunt on this hex" order from the last rebuild and an automatic hunting spot when there are no orders (`startHunting`).
`- Travel is a series of timed hex steps with **no fights on the way**; fights happen only when the party hunts (`startWildFight`) or enters a dungeon.
`- The carrier pet's trip (`sendPet`) sells items, buys a shopping list, comes back with the goods; goods wait in `pet.waiting` until the shared bag has room.
`
`## The new rules
`
`1. **Quest states.** Each taken quest is \`taken\` (being worked on or waiting), with \`enabled\` (default true), and when its objectives are done it becomes \`done\` (awaiting turn-in): progress stops, nothing is paid, the party stops working on it. A handed-in quest moves to \`completed\` (repeatable quests can be taken again). The player can enable or disable a taken quest at any time; a done quest cannot be disabled or abandoned.
`2. **Taking quests.** At a city (the party is on it or beside it, the same range as trading) the player sees the board: the quests the party could take (level, requirements and reachability, as `questAvailability` decides today) and takes any of them while it has fewer than 5 taken (done ones count until handed in). The carrier takes quests too: the player picks them when sending it, from the board of the city it will visit; they reach the party when the carrier is back and start enabled.
`3. **Turn-in.** A done quest is handed in when the party is at a city and the player asks, or automatically when the party arrives at a city on a "Go there"; or by the carrier when it reaches a city (all quests that are done at that moment). Handing in pays gold (shared), XP (with its level-ups), and delivers the items (reward item, accessory). **Room rule:** a quest is handed in only if every item it gives fits: the shared bag for the party, the carrier's bag for the carrier (its capacity less what it carries). If not, that quest stays done and tracked, and the next one is tried (one that fits can go through). Gold and XP are never blocked by room, but they are paid with the items: a quest is handed in whole or not at all.
`4. **Carrier timing.** The carrier hands in at the city when it arrives there and carries the rewards back; gold, XP and items reach the party when it is back (and the items still wait for room in the shared bag if it is full, as the goods do today). New quests also reach the party when it is back.
`5. **The hunting area.** A set of up to 10 hexes, every one connected to another by adjacency, all walkable and in open regions. Selecting a new area replaces the old one; the player can clear it. One tile: the party walks there and hunts in place. Several tiles: the party walks the area as a **loop**: a closed walk that visits every tile through adjacent steps (a walk around a spanning tree of the area, so it goes out along each branch and back), starting from the tile of the area nearest to it, repeated for ever.
`6. **Fights on the road.** Every step the party takes on a wild hex (not a city or a dungeon) has a chance to start a wild fight there, with the level range of that hex's region (the same encounters as when hunting). After the fight the party rests if it needs to and goes on with the walk. This is the mechanic that makes quests, the road to the area and the patrol feel alive; it is **new** (today travel has no fights) and needs tuning: a setting (the chance per step) tested with the balance scripts.
`7. **Priority, each time the party decides what to do** (after every step, fight or rest): rest if hurt (as now) > inside a dungeon, continue it > a "Go there" destination > enabled quests that are not done, the one whose next target is **closest** (by walking time) first > the hunting area > the automatic hunting spot (as today, when nothing is set). A quest's next target is its first unfinished objective: the hex of a place to visit or clear, or the nearest hunting ground of a monster to kill (as \`huntFor\` finds it today).
`8. **Dungeons.** "Go there" on a dungeon enters it as today. A boss dungeon still needs its quest to be *taken* (enabled or not).
`
`## Data model
`
`- \`QuestProgress\` gets \`enabled: boolean\` and \`doneAt?: number\` (when its objectives were met). \`PartyState.quests\`: \`{ active, completed }\` stays, with \`active\` holding taken and done quests.
`- \`PartyState.orders\` is removed. New: \`destination?: { siteId }\` (the "Go there" target) and \`hunt?: { tiles: Hex[]; patrol: Hex[]; at: number }\` (the area, its loop and the position in it). Old saved parties are reset (the game is not released), as in the earlier rebuilds.
`- \`PetTrip\` gets \`takeQuests: string[]\` (what to take at the city), \`delivered: Array<{ questId, ... }>\` (quests handed in at the city, with their rewards held) and \`newQuests: string[]\` (to start when it is back).
`- Config: \`MAX_TAKEN_QUESTS = 5\`, \`MAX_HUNT_TILES = 10\`, \`travelFightChancePct\`.
`
`## Phases
`
`1. **World rules** (\`packages/world\`): the new quest states, taking and handing in with the room rule, enable/disable, the hunting area and its loop, the new priority in \`decide\`, fights on the road, removal of the order queue. Tests for every rule above (a scripted version of the user's story as one long test).
`2. **The carrier** (\`caravan.ts\`): taking quests and handing in at the city, rewards carried back, room in the carrier's bag, new quests started on return; feed events. Tests.
`3. **Server and API:** routes to take a quest at a city, enable or disable it, hand in at a city, set and clear the hunting area, set a destination; the party summary (taken/done/disabled quests, the area and loop, the destination, the city board); the carrier send request with quests; the old order routes go away; saved parties are reset by a migration. Tests.
`4. **Web:** the world map: tapping tiles adds or removes them from a selection (adjacent only, up to 10), the popup shows the levels of the selected tiles and a **Hunt** button, the active area is drawn on the map (with the patrol loop faintly); "Go there" for cities and dungeons stays as a single destination. A quests screen: the city board (only at a city), the taken list with an enable switch, "done, not delivered" with the reason (no room), hand in. The carrier form gets the quest picks. The old Orders tab and its tests go. The away summary and cards mention quests done and waiting for delivery.
`5. **Cleanup and docs:** remove dead order code and text, update the README/design notes, balance scripts for the travel fight chance, notes in this plan.
`
`## Assumptions (please correct)
`
`- **A city's board:** every city offers every quest the party can take (level, requirements and reachability as today). The user's "suited to its region and level" is covered by level; per-city region lists are not built unless you want them.
`- **Closest first** is by walking time from where the party stands, recomputed after each step, so the order can change when the party is blocked or rests.
`- **Fights on the road** use a chance per step (to be tuned, a first guess of about a third of the steps on wild hexes) and no fight on a city or dungeon hex.
`- **A done quest that cannot be handed in** (no room) just waits; the player sees why. The party does not stop or go anywhere because of it.
`- **The loop** starts from the tile of the area nearest the party and goes out along each branch and back; one tile means no loop.
`- **The carrier** hands in the quests that are done when it reaches the city (not the ones done later), and gold and XP of the delivered quests arrive when it is back, with the items.
`- **Existing saves** are reset.
