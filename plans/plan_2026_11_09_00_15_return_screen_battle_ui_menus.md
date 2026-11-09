# Return screen, battle HUD, menus and map popups

Status: done (all six phases)

Source: the user's list of updates of 2026-11-09 (two screenshots: the current "While you were away" replay, and a turn-order bar from another game).

## Decisions (from the user)

- **Group play:** the main menu shows "Play in group" greyed out, "Coming soon". Play solo is the current game.
- **Go to a hex:** on a hex that is not a city or dungeon the party walks there and stays to hunt. If there are quests taken it goes after one hunt to do the quests; with no quests taken it keeps hunting there.
- **Portraits:** a crop of the hero's `_front.png` for now. Units without art get a coloured badge with their initial. The user will later draw one 32x32 portrait per character (it may be shrunk), so portraits get one place in the code and one folder (`apps/web/public/portraits/<sprite id>.png`, falling back to the crop, then the badge).
- **Away flow:** summary pages first, then the fight replays.

## Decisions I made (say if you disagree)

- **Options menu:** Sound has a music and an effects volume slider saved in the browser (there is no audio yet, the sliders are ready for it). Controls is a read-only list of the keys and taps the game uses. Exit to Main Menu goes to the main menu.
- **Main menu:** Play solo (continue or create the party), Play in group (greyed out), Log out. It is the first screen after login.
- **The summary pages** are built from the feed events of the time away, with no new server data: levels and XP, wins and losses, quests completed (names), skill-school level-ups, new skills. A page that has nothing to show is skipped.
- **Next / Pause / speed:** every page and every replay has Pause and Next. The automatic advance is slower (about 6 s per summary page). "Skip all" is a small link at the bottom right. The top "Skip this / Skip all" buttons and the "Continue" button go away (Next replaces Continue).
- **Pet shopping and the bag:** the shopping list can hold at most as many things as the shared bag will have room for once the sold goods are gone (and goods that wait with the pet count). The shop UI shows the limit and blocks adding more.
- **Bars:** party mini bars are always green, enemy mini bars always red (not by percentage).

## Phases

1. **Away summary pages.** A function that turns the feed events into the summary (levels gained, XP, fights won and lost, quests with names, "Bag is full" as a plain line instead of a count of left-behind items, school level-ups per character, skills learned per character). New Svelte pages in the return flow, with Pause, Next, slower auto-advance, a small Skip all. The replay page loses the top buttons, "Continue" becomes "Next". Tests for the summary function.
2. **Main menu, Options and top bar.** Main menu screen (Play solo, Play in group disabled, Log out). "Log out" in the top bar becomes "Options" with a popup: Sound, Controls, Exit to Main Menu. Settings kept in localStorage.
3. **Battle HUD.** Turn-order bar at the top (portraits left to right in turn order, the active unit highlighted, dead units greyed, enemies marked with a red frame and the party with a green one), a team panel on the right (portrait, health and mana of each party member), mini bars green for the party and red for enemies. Portrait helper with the three fallbacks. Fix the facing: when a unit attacks something behind it, it turns first, and only then do the attack animation and the damage play.
4. **World map: pick any hex.** Tap any hex: a popup on the map (not the side menu) with the area's name and level and a "Go there" button; tapping the same hex again hides it. Hexes that cannot be crossed show "Not accessible" with no button. The path the party would take is drawn as a line on the map while a hex is selected. World: a new order "go to this hex and hunt there" (quests first, one hunt then the quest, as decided above), with tests; server and API route for it.
5. **Carrier pet.** Shopping list limited by free bag space (world rule plus server check plus UI limit). The pet is drawn on the world map moving between the party and the city while a trip is out, from the trip's times (outward and back).
6. **Attributes window.** The school squares show every school with its level; the skills list is removed from the window (skills live in the Spellbook tab).

## Notes

- **Phase 1 (done):** `apps/web/src/lib/awaySummary.ts` builds the overview, school and new-skill pages from the feed events (tests in `awaySummary.test.ts`). `skill_level` feed events now carry `from` (the skill level before) and `schoolLevels` (each of the skill's schools after), so the schools page can show the points gained and the level now; old events without them still work (gain 1, no level shown). The cards between fights no longer repeat level-ups, quests, skills or "bag full", and the routine-hunting card no longer counts left-behind items. `Slideshow.svelte` shows the summary pages first (8 s each, the bar fills by CSS and Pause freezes it), then the cards and fights; every page has Next, a small Skip all at the bottom right, and the summary pages and cards also have Pause. The top buttons and "Continue" are gone. Looked at in the browser with a test party and made-up events (a real replay was not watched on this screen).

- **Phase 2 (done):** `MainMenu.svelte` (Play solo, Play in group greyed with "Coming soon", Log out) is the first screen after login; Play solo starts the news from the road (or party creation without a party). The top bar "Log out" is now "Options", opening `OptionsMenu.svelte` (Sound with music and effects sliders, Controls list, Exit to Main Menu). Settings and the controls list live in `settings.ts` (localStorage, tested). Checked in the browser.

- **Phase 3 (done):** battle HUD in `ReplayView.svelte`: a turn-order bar of portraits along the top (from the round event's `order`; a summon joins at the end; the active unit is lit, the dead are greyed, party frames green, enemy frames red) and a team panel on the right with each hero's health and mana. The engine now logs mana (`mana` on `skill` events and on `round` events) so the panel can follow it; older replays show start mana. Portraits come from `Portrait.svelte` / `portrait.ts`: `public/portraits/<sprite>.png`, then a crop of the hero front sprite, then an initial badge. Mini bars in the arena are always green for the party and red for enemies. An attack on something behind the attacker now plays a 260 ms turn-around first (`DURATION.flip`, `Playback.flips/turning`); the attack animation and the damage wait for it. Looked at in the browser on the sample fight; the turn-around itself is covered by tests, not watched.

- **Phase 3 follow-up (user request):** the turn order is now a wheel (`viewer/wheel.ts`, tested): centred at the top, the current unit in the middle with a gold frame, upcoming units to the right and units that just acted to the left, fading to transparent at the edges, a round-change icon between rounds, the next round's first units visible, defeated units removed, and it fits the width available (more portraits on wide screens). The Round chip is on the same line at the top left, the team panel is on the left edge, vertically centred, and the scene's "Round N" banner moved lower.

- **Phase 4 (done):** tapping any hex on the world map opens a popup on the map (bottom left of the map, `WorldMap.svelte`; the card in the side panel is gone). It shows what the hex is (city, dungeon, boss dungeon or the terrain), the region and its levels, the dungeon details, about how long the walk takes, and a "Go there" button; tapping the same hex again (or the x) hides it. A hex the party cannot walk to (water, mountains, a region still closed) says "Not accessible" and has no button. The route the party would take is drawn as a gold line from the party while a hex is selected (`GET /parties/:id/path?col=&row=`, which also says if the hex is accessible and the walking time). New order kind `hunt` (`addHuntOrder` in the world, `POST /parties/:id/orders` now takes `{col,row}` as well as `{siteId}`): the party walks to the hex and hunts there; after one hunt the order is done if another order waits (a quest, say), otherwise it keeps hunting on that hex. Hunt hexes pulse on the map. Tests: world (`sim.test.ts`), server (`game.test.ts`), web (`mapHex.test.ts`). Checked in the browser: popup, line, Go there, and the party walked there and kept hunting. Not watched: the "not accessible" popup on a water hex (only the closed-region one) and the hunt order giving way to a quest.

- **Phase 5 (done):** the carrier's shopping list is limited by the bag: `petShoppingRoom` (free slots in the shared bag once the sold items are gone, less the goods waiting with the pet, at most 20), checked in `sendPet` (`bag_too_small`) and in the Trade tab (the + buttons stop at the limit, a line shows the room left, Send is disabled over it; trading in a city also stops adding at the limit). The pet is drawn on the world map while a trip is out: it walks from where the party was to the city (out) and from the city to the party (back), placed from the trip's times (`from`, `sentAt`, `arriveAt`, `endsAt`, now sent by the API with the city's hex) with a small trail. Tests in `caravan.test.ts` and `mapHex.test.ts`. The pet was checked on the map with a hand-made trip in the database (older saved trips without `from`/`sentAt` fall back to the party's hex and a minute before arrival); the Trade tab limit was not clicked through in the browser.

- **Phase 6 (done):** the Attributes window shows a list of all 13 schools in ring order with their level (dimmed at 0), in a card to the right of Resistances, and the Skills list is gone from it (skills live in the Spellbook tab). The API now lists every school for each character (level 0 for ones not started); the Spellbook tab still shows only the started ones. Checked in the browser and in a server test.

## Open items for later

- Real 32x32 portraits for every hero, monster and summon (the user will draw them).
- Sound effects and music (the options menu is ready for them).
- Group play.
