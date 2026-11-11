# Inventory: optional hero selection, swap dual-wield knives, level next to class

Status: done (deployed to lotusoregano.duckdns.org)

## Goal

Make the hero selection in the management screens optional (nobody selected at first, click again to unselect, click the figure to select or unselect), let a dual-wielding hero swap its two one-handed weapons by dragging, and show the level next to "Race Class" on each character panel.

Files: `apps/web/src/lib/manage/ManageMenu.svelte` (the shared selection), `InventoryTab.svelte`, `AttributesTab.svelte`, `SpellbookTab.svelte`, `AiTab.svelte`, `MemberChips.svelte`, `apps/web/src/lib/inventory/TeamStrip.svelte`, `CharacterPanel.svelte`, `itemUi.ts` (`canDrop`), `packages/world/src/actions.ts` (`moveItem`), tests in `packages/world/test` and `apps/web/test`.

## Decisions (from the user)

- **No hero selected by default** in all four tabs that use a selected hero (Inventory, Attributes, Spellbook, AI).
- **Click the selected hero's portrait again to unselect.**
- **Click the hero's figure** (the picture in the middle of the gear slots) **to select it, or unselect it when selected.**
- **Quick equip with nobody selected:** nothing happens on double or right click; the Equip buttons of the item popover are hidden. Wearing works by dragging an item onto a slot.
- **Swap by drag:** a hero wearing a one-handed weapon in each hand can drag one onto the other to swap them. It only works when both are one-handed weapons.
- **Level:** the level goes on the side of each "Race Class" line (same value for the whole party, shown on every panel).

## Findings

- The selected hero is one `memberId` in `ManageMenu` shared by four tabs; each tab falls back to the first hero when the id is missing, which is why something is always selected. Selecting also happens by itself in the Inventory: an `IntersectionObserver` picks whichever panel sits at the left edge of the scroller (for phones), which must stop, since it would select someone on load.
- The server ignores a move inside the same hero: `moveItem` returns OK without doing anything when the item comes from the same member's equipment (`from.kind === 'equip' && from.memberId === to.memberId`). So dragging a knife from the main hand to the off hand is accepted by the API but nothing changes. The web `canDrop` also has to accept an equipped weapon dropped on the other hand's slot.
- Dual wielding already exists in the rules: a one-handed weapon may sit in the off hand, and a weapon in the off hand needs a one-handed weapon in the main hand (`cannotWear`, `dual_wield`).
- Level: `PartySummary.level` is the party's level, the same for all members (the user knows).

## Design

1. **Selection state:** `memberId: string | null` in `ManageMenu`, starting at `null`. Each tab's `m` becomes `member | null`.
   - Inventory: with nobody selected no panel is highlighted; the `IntersectionObserver` auto-selection is removed (selection is by click only); popover buttons and double-click equip use the selected hero and do nothing when there is none.
   - Attributes, Spellbook and AI: show a short "Pick a hero" message (and the portrait strip or chips) until a hero is selected.
   - Quests, Caravan, Trade, City do not use a hero and are not affected.
2. **Toggling:** `TeamStrip` and `MemberChips` call `onselect(null)` when the clicked hero is already selected. `CharacterPanel` makes its figure a button (`aria-pressed`, pointer cursor, focus ring) that toggles the same selection. The active panel keeps its gold border.
3. **Swap rule (world):** in `moveItem`, when the item comes from the same member's equipment: if it moves between `weapon` and `offhand`, both slots hold one-handed weapons, then swap them (`weapon <-> offhand`), else return OK as before (no change). New failure kept out: no new error codes needed because other combinations stay no-ops. Tests: swap works for two one-handed weapons; refused (no change) for a two-handed weapon in the main hand, for an off-hand shield, and for an empty off hand; items keep their ids; another player's hero still cannot be touched.
4. **Drag UI:** `canDrop` allows an equipped weapon to be dropped on the other hand's slot when both hold one-handed weapons (a hint on the target: "Swap hands"). Moving onto an empty off hand stays disallowed by the same rule.
5. **Level:** `CharacterPanel` header shows `Orc Warrior` on the left and `Lvl 8` on the right, muted, same line (the line already has room); the character's own `level` comes from the party.

## Phases

1. **Swap hands (done):** world `moveItem` + tests; web `canDrop`, drop hint, test; check with a rogue with two knives.
2. **Optional selection (done; tabs use a function binding that turns a click on the selected hero into "nobody", and a small `PickHero` view for the empty state):** `ManageMenu` and the four tabs, strip/chips toggle, figure click, no auto-select, no quick-equip without a hero, "Pick a hero" messages; tests where there is logic (a small selection helper).
3. **Level and docs (done):** level on the panels, README note (inventory screen), plan done, deploy with `scripts/deploy.sh`.

## Open points

- Phone layout: the level has to fit beside "Elf Mage"/"Dwarf Necromancer" in the panel width (about 270 px); if it does not, it wraps under the class.
- Who may swap: only the owner of that hero, same as all other moves.
