# Cities tab (quests + city) and UI clean-up

Status: phases 1 (clean-up) and 2 (city list API) done, not deployed. Phase 3 (Cities tab) not started. The Quests and City tabs keep their text until phase 3 replaces them.

## Decisions (from the chat)
- Quests and City become one tab, **Cities**: cities on the left, quests on the right.
- Cities the party has not visited are listed dimmed (no teleport).
- Away from a city the teleport buttons keep their cost but are disabled (hover: "Only from a city").
- No explaining text: titles, numbers and short hover tips only.

## Phase 1: clean-up (small, quick)
- **Portrait strip size:** the hero portraits shrink in the Inventory and AI tabs because the strip sits
  in an `auto` grid column next to the Caravan/Formation button. Give the strip members a fixed size
  (no shrinking below 64px) so every tab shows them the same; only on narrow screens do they shrink.
- **Caravan view:** remove the header sentence; under each slot only the name and the tier (no effect
  text). The effect stays in the item card.
- **Formation view:** remove the header sentence.
- **Caravan item card:** the effect of an accessory gets one line per fact, like item stats
  (Carries 30 items / Sells for 40% / Speed x1.5 / May find items; Travel speed +40%; Bag slots +20;
  Recovery +75%), as label and value rows.
- **Other popups:** plain hover tips that pack several facts into one line with " · " are split into
  rows (same look as the item card rows). Checked tab by tab: Inventory, Attributes, Spellbook, AI,
  Trade, map popups.
- **Explaining text removed** everywhere it only explains the screen, for example: the Quests intro,
  the City "resting in town" and "teleporting is only open..." paragraphs, "Switched off: the party
  does not go for it", "A quest is handed in whole...", the Trade/pet hints, the AI "No rows" line
  stays short. Errors and real states (empty bag, nothing to show) stay as a few words.

## Phase 2: server data for the Cities tab
- `GET /parties/:id/cities`: every city of the world with `id, name, here (the party is in or beside
  it), visited, teleportCost` (from where the party is; null when not visited or it is `here`), and
  counts of its quests: available, taken, locked.
- Teleport itself is unchanged (only from a city).

## Phase 3: the Cities tab
- Tab order: Inventory, Attributes, Spellbook, AI, **Cities**, Trade. The Quests and City tabs go.
- **Left column, cities** (narrow list): one row per city: name, a "here" marker, the number of
  quests it offers, and a teleport button with the cost (disabled away from a city or when gold is
  short). Not visited: dimmed, no button. The city the party is in is selected first, else the
  nearest visited one. Clicking a row selects it. When the party waits in town, a small "Leave town"
  button sits above the list.
- **Right column, quests**:
  - **Taken (n/5):** one compact row per quest: on/off switch, name, a thin progress bar with
    "3/10" (several objectives: the bars stacked small), reward (gold, xp, item icon), the giving
    city, and an × to abandon (asks first). Hover the name for the description and objectives.
    Finished ones show a "Done" tag; with any done and the party in a city, one "Hand in (n)" button
    on the section title.
  - **Board of <selected city>:** available quests as compact rows: name, level, reward, objectives
    on hover, "Take" button (only in that city; elsewhere disabled, hover "Take it in <city>").
    Locked ones below, dimmed, the reason on hover.
  - **Completed (n):** collapsed, a list of names when opened.
- Mobile: the city list becomes a dropdown above the quests.

## Checks and release
- tsc, svelte-check, eslint, tests (new: city list endpoint, teleport cost away from a city, the
  quest row helpers). Browser check at 1400x900: portraits same size in every tab, caravan and
  formation without the sentences, item card rows, the Cities tab (select a city, take a quest,
  switch one off, teleport disabled away from a city).
- Commit each phase; deploy when asked.
