# Main menu, two save slots, new game and delete

Status: done (all five phases)

## What the user asked

Main menu: **Play Solo**, **Play in Group** (coming soon), **Shop** (coming soon), **Options**, **Log Out**.

**Play Solo** shows 2 save slots.
- Empty slot: a **New Game** button. It opens a screen with 4 default heroes; each hero's race and class can be switched and each one gets a name. A 5th hero slot is available. The party maximum drops from 6 to 5, so the game is balanced for 4 and 5 heroes.
- Slot with a save: shows every member with name and class, and the party level. Clicking it opens the game. A **trash icon** sits at the top left of the slot; deleting asks for confirmation and removes every trace of the save from the database.

## Decisions (from the user)

- Party size: **4 or 5** heroes only (4 by default, a 5th can be added).
- Existing parties are **reset** (a migration deletes them, as in earlier rebuilds).
- New Game asks for a **party name**. **Hardcore mode is removed** completely (no mode choice, no lost parties). Because of this a saved party never ends: the "Fallen" slot state is not needed.

## What exists today

- One active party per account (unique index `parties_one_active_solo`), created with `POST /parties` (2 to 6 heroes, name, mode). `GET /parties/me` returns it; the web app keeps it in `session.party` and every management call uses `/parties/:id`.
- `CreateParty.svelte` is the create form (name, mode, 4 heroes with race and class selects); `MainMenu.svelte` has Play solo, Play in group (disabled) and Log out; Options is a button in the top bar.
- Deleting rows from `parties` already cascades to `combat_replays`, `party_events` and `user_party_seen` (all reference `parties` with ON DELETE CASCADE).
- Hardcore lives in: `PartyState.mode`, the defeat branch in `sim.ts` (`party_lost`), `format.ts`, the simulate CLI (`--hardcore`), `createPartySchema`, `PartySummary.mode`, the home screen badge, the `mode` column and some tests.

## Design

- **Slots:** a `slot` column (1 or 2, NOT NULL) with a unique index on `(owner_user_id, slot)`; the old one-active-party index goes. The `mode` column goes too.
- **API:** `GET /parties` returns both slots (`{ slots: [{ slot, party: { id, name, level, members: [{ name, race, cls }] } | null }, ...] }`); `POST /parties` takes `slot` (409 `slot_taken` when it is already used); `DELETE /parties/:id` deletes the party row (the cascade removes replays, feed events and "seen" marks) and answers 204; `GET /parties/:id` already exists and opens a save. `GET /parties/me` is removed. The create schema becomes `members` 4 to 5 and no `mode`. The world's `createParty` keeps accepting 2 to 5 so tests and tools can use small parties; the 4 to 5 rule lives in the API schema.
- **Web:** Main menu with the five entries (Options opens the same options panel as the top bar). A **Play Solo** screen with two slot cards and a back button. Filled card: portraits, names, races/classes, "Level N", the party name, trash icon at the top left; click opens (news from the road first, as now). Empty card: New Game. **New Game** screen: party name, 4 hero rows (portrait, name, race, class), an "Add a 5th hero" button that adds a row (removable again), Create and Back. Delete: a confirm dialog naming the party and saying it removes the characters, replays and history for good (Delete / Cancel).
- **Hardcore removal:** all places listed above; `party_lost` stays understood by the feed formatter so old events (none after the reset) cannot break it.

## Phases

1. **Server and rules:** migration (reset, `slot`, indexes, drop `mode`), routes (list, create with slot, delete, remove `/me`), max 5 / min 4, hardcore removed from world, shared types and tests (slot rules, delete removes rows from every table, another user cannot delete).
2. **Menu and slots (web):** main menu entries, slots screen, slot cards, opening a save, `session` and `App` flow changes, Coming soon buttons.
3. **New Game screen (web):** party name, 4 default heroes, 5th hero add/remove, race and class selects, names, create into the chosen slot.
4. **Delete (web):** trash icon, confirm dialog, refresh of the slots; live check that the rows are gone.
5. **Docs and live check:** README (party size, menu, API), plan notes, a full live pass (create in both slots, open, delete, create again).

## Open points I will settle while building (tell me if you disagree)

- The Options entry in the main menu opens the same panel as the top bar button; the top bar button stays.
- Hero names must be filled and different from each other are not required (only 1 to 20 characters, as now).
- The slot card shows the party name, level, and each hero's portrait, name, race and class.

## Phase 1 notes (done)

- Migration `0004_save_slots.sql`: deletes every party (replays, events and "seen" marks go with them), drops the one-active-party index and the `mode` column, adds `slot` (1 or 2) with a unique index on `(owner_user_id, slot)`. Applied to the dev database too (the old test party is gone).
- API: `GET /parties` (the two slots, each empty or with id, name, level, members), `POST /parties` (4 or 5 heroes; `slot` optional, the first free one by default; 409 `slot_taken` or `slots_full`), `DELETE /parties/:id` (204, owner only, 404 otherwise). `GET /parties/me` is gone.
- Hardcore is gone from the world (`mode`, the defeat branch, `--hardcore` of the simulate tool), the shared types and the home screen. The feed formatter still understands `party_lost`. The world's `createParty` accepts 2 to 5 heroes; the 4 to 5 rule is in the API (`MIN_PARTY`, `MAX_PARTY`, `MAX_SLOTS` in `@game/shared`).
- Web bridge until phase 2: `api.myParty()` opens the first saved party through the new routes, so the current one-party screens keep working; `CreateParty` no longer has the mode choice. `api.slots`, `api.party` and `api.deleteParty` are ready for the slots screen.
- Server tests: slots in order and a third refused, a chosen slot and a taken one, 4 or 5 heroes, delete removes the rows from every table and only for the owner. The old `GET /parties/me` calls in the tests go through a `getMe` helper.

## Phase 2 notes (done)

- Main menu: Play Solo, Play in Group (soon), Shop (soon), Options (same panel as the top bar), Log Out. Play Solo opens `SoloSlots.svelte`: two cards in slot order, back button; a filled card shows party name, level and every hero (portrait, name, race and class) and opens the save (news from the road first); an empty card has New Game.
- `session.party` is set by `openParty(id)`; `refreshParty` re-reads the open save; the `myParty` bridge is gone. Exit to Main Menu clears the open save.
- New Game (phase 3 content done early): `CreateParty` takes the chosen slot, party name, 4 default heroes, a removable 5th hero, Back. Live-checked: created a 5-hero save in slot 2, it shows on the slots screen.
- Left: trash icon and delete confirmation (phase 4), README and a full live pass (phase 5).

## Phase 4 notes (done)

- Slot cards have a trash icon at the top left; it opens a confirm dialog naming the party ("removes the characters, replays and history for good", Cancel / Delete). Delete calls `DELETE /parties/:id` and reloads the slots.
- Live check: deleted a 5-hero save from the UI; the slots screen showed both slots empty and `parties`, `combat_replays`, `party_events` and `user_party_seen` all had 0 rows.
- Left: README and a full live pass (phase 5).

## Phase 5 notes (done)

- README updated (party size 4 to 5, two save slots, menu and delete behaviour, new API routes, hardcore removed, simulate tool); PLAN.md MVP row too.
- Live pass: slot 2 created from the UI with 4 heroes and opened; a third save is refused (`slots_full`); 3 heroes refused (400); both saves deleted (204) leaving 0 rows in `combat_replays`, `party_events`, `user_party_seen`; a new save then went into the freed slot. Test saves were removed afterwards.
- All checks pass: tsc, svelte-check, eslint, engine 143, world 412, web 83, server 68.
