# Battle viewer polish: turn-order flicker, summons, full screen, enemy list

Status: done (deployed to lotusoregano.duckdns.org)

## Goal

Fix the flickering turn-order icons, make dead summons leave the battle completely, add a full screen button, and add a right-hand enemy list (strongest first, expandable).

Files: `apps/web/src/lib/ReplayView.svelte` (HUD), `apps/web/src/viewer/state.ts` (view state), `viewer/wheel.ts` (turn wheel), `viewer/scene.ts` (the drawn battle).

## Decisions (from the user)

- **Dead enemies:** move to the bottom of the enemy list, greyed. Alive enemies first, strongest at the top.
- **Strongest:** higher level first, ties broken by max HP.
- **Enemy list size:** fit the window height. As many icons as fit in one column; "More" adds columns (toward the middle of the map) until everyone shows; the button then reads "Less" and goes back to the default.
- **Full screen:** the battle plus the control bar (play, speed, scrub, zoom). The top-left button becomes "Exit full screen"; Esc also exits.
- **Summons (my default, not asked):** applies to every summoned unit, party or enemy. Regular party members and regular enemies keep their greyed body and icon.

## Findings

- **Flicker (likely cause):** on a new round the `round` event sets the round and turn order but leaves `active` on the last unit of the previous round. The wheel centres on that unit's slot in the new round, then jumps again at the first `turn` event. Also the wheel keys items `round:unit`, so a unit moving from "next round" to "this round" is destroyed and recreated (pops in instead of sliding). Fix by clearing `active` at the round start and keying the units of the wheel by unit plus round offset (stable across round changes). To be confirmed in the browser while fixing.
- **Skeleton stays in the left list:** the party list only drops `hidden` units. Summoned units are built hidden up front but nothing marks them as summons afterwards.
- **Body stays in the battle:** `scene.ts` draws dead units at alpha 0.35, squashed. Dead summons should finish the death animation and then not be drawn.

## Design

1. **State:** add `summoned: true` to units built from `summon` events (`state.ts`). A summon that dies: `alive=false`.
2. **Left list and wheel:** the party list drops summoned units that are dead (regular members stay greyed). The wheel already skips dead units.
3. **Battle:** in `scene.ts`, a dead summoned unit plays the death fade, then its sprite, shadow, ring and bars are not shown. Scrubbing back before the death shows it again (state-driven, no extra memory).
4. **Flicker fix:** `applyEvent('round')` sets `active = null`; wheel keys made stable; a unit test on `buildWheel` for the round change (the centre never jumps between the `round` and the first `turn`).
5. **Enemy list (right):** `enemies` derived in `ReplayView`: all enemy units not hidden, sorted alive first, then level desc, max HP desc, stable by id. Column height from the stage height (icon + bar rows), recalculated on resize and full screen change. Collapsed: one column. Expanded: extra columns to the left of the first, all enemies visible. Button "More" (shows the count hidden, for example "+7") under the last visible icon, "Less" when expanded. Dead summoned enemies vanish; other dead enemies are greyed and sorted last. Same card style as the party list (portrait, name, HP bar); click selects the unit like clicking it in the battle.
6. **Full screen:** a button at the top left of the stage (the "Round x / y" chip moves right). Uses the browser Fullscreen API on the whole replay block (stage plus controls) so the controls remain usable; the label and icon switch to "Exit full screen"; listens to `fullscreenchange` so Esc keeps the button in sync; the stage's pixi canvas is resized (the scene already follows its container). Fallback for browsers without the API (iPhone Safari): a fixed full-window overlay with the same button.

## Phases

1. **Flicker and summons (done):** state flag, round start fix, stable wheel keys, left list, battle drawing; unit tests for the state and the wheel; check in the browser by playing a replay with skeletons.
2. **Full screen (done):** the button, API and fallback, canvas resize; check on desktop and a phone-sized window.
3. **Enemy list (done):** sorted list, height-fit column, More/Less expansion, selection; check with a fight of 2 enemies and one of 10+.
4. **Docs and deploy (done):** README note for the viewer, plan done, deploy to the Lightsail server with `scripts/deploy.sh`.

## Open points

- Enemy list and the existing unit card (bottom left) and chip: check they do not overlap on a phone width; if tight, collapsed list shows icons only.
- A "strength" tie that is still equal keeps log order.

## Follow-up (after the first deploy)

- Enemy list is centred vertically (it keeps room above and below so it never touches the full screen button) and rows show the health bar and the numbers (the bar was invisible because of a CSS slip); mana is not shown.
- **Icon flicker, real cause:** every time an icon was drawn again (turn wheel items appearing, lists changing) its `Portrait` restarted at the first picture, a file that does not exist for most units, so each time it showed the unit's name as alt text, then a front sprite, then the cropped face (or the initial). `Portrait` now remembers the addresses that failed (shared across all icons) and starts from one that works, and no longer shows alt text while loading.

- Icons made bigger (40px in the turn bar and both side lists); health and mana numbers sit inside the bars for the party, health numbers inside the bar for enemies.
