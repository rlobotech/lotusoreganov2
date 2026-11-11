# AI rebuild: gambit lists for every hero

Status: **phases 1 to 4 done** (engine, world/server, overview tab, editor); phase 5 (polish, README, deploy) waiting for the go-ahead.

## Goal

A new AI tab after the Spellbook, in the style of Final Fantasy XII gambits, and an AI model in the engine that
follows exactly what the player wrote. Every hero has an ordered list of rows. In combat the hero walks the list
top to bottom and does the first row that can be done; if none can, it does nothing.

## What exists today

- `AIRule` (engine `types.ts`, shared `AiRuleInfo`): `skill`, `order` (target pick), `filter` (target conditions),
  `when` (self/battlefield conditions), `move` (one move, before or after). Max 16 rules, validated in
  `world/actions.ts` (`validateAiRules`, `setMemberAi`, `resetMemberAi`).
- `planTurn` (engine `ai.ts`) walks the rules, then falls back to a free basic attack on the nearest enemy.
  Implicit filters: heals need a hurt target, status skills need a target without the status.
- Monsters use the same `AIRule` through `def.ai`, so the engine change must keep monsters working.
- The old `AiTab.svelte` is a form per rule (360 lines). Class default rules live in `CLASSES[cls].ai`.

## New rule model

```
AiRow {
  on: boolean                       // On/Off switch
  action: skill id | 'weapon_attack' | 'wait'
  target: 'self' | 'ally' | 'enemy' | 'ground'
  conditions: Condition[]           // up to 5, in order
  moveBefore?: Movement             // optional
  moveAfter?: Movement              // optional
}
Condition { kind, value?, required: boolean }   // required defaults to true
Movement { mode, value?, provoke: boolean }
```

- **Conditions** are an ordered list. `required` ones filter: no candidate that fails them. Not required ones only
  rank: candidates are sorted by the optional conditions in list order (first one decides, the next breaks the tie),
  and when none matches the row still goes ahead with the best it has. This is the "closest, then lowest HP" example.
- **Catalog** of conditions, per target kind (self, ally, enemy, ground), searchable in the editor. Started set:
  - Enemy/ally targets: nearest, farthest, lowest HP, highest HP, lowest HP %, HP < X %, HP > X %, at X distance,
    within X tiles, has status, lacks status, most allies/enemies around (crowded), strongest, least armor,
    in line of sight, is casting/hidden is excluded by default.
  - Self: my HP < X %, my HP > X %, my mana < X %, my mana > X %, I have/lack a status, an enemy is adjacent,
    no enemy is adjacent, at least X enemies, at most X enemies, skill off cooldown is implicit.
  - Ground: the spot with the most enemies in the radius, the spot with the most allies, the spot at X distance,
    the spot hitting no ally.
- **Targets and defaults**: choosing a skill sets the target (self buff = self, single target attack = enemy,
  heal = ally, area = ground); the player may change it where the skill allows. Changing the skill clears target,
  conditions and movement.
- **Movement** (hidden in the overview, shown in the row's editor): one before, one after, both optional.
  Modes: keep range of X from the enemy, close in on the enemy, close in on the enemy with least HP, move away from
  enemies, stay put. A "move even if it provokes a free hit" toggle (name to decide). After the before-move the hero
  still walks into skill range if the row's conditions hold; moves only use movement points left.
- **Fall through**: a row is skipped when its conditions fail, the skill is on cooldown, mana is short, a weapon
  is missing, or no target exists. If every row is skipped the hero waits. No hidden fallback attack any more
  (the default list ends with a weapon attack on the nearest enemy, but the player may delete it).
- **Set default AI** button: one row per available skill (attack skills on the nearest enemy, heals on the lowest HP %
  ally, self buffs on self), last row weapon attack on the nearest enemy.

## Engine

- New rule shape in the engine, `planTurn` rewritten around rows: pick candidates, apply required conditions, rank by
  optional ones, plan walking (before-move, walk into range, use, after-move). Ground targets need an engine notion
  of a target tile for area skills (today an area skill always centres on a unit).
- Old `AIRule` mapped to the new one at load (`normalizeParty`) so saved heroes and the class defaults keep working;
  monsters either keep the old shape through the same mapper or move to the new one (see questions).
- Golden hashes and balance tests will move; re-run the balance sweep (92-100% wins at levels 1-100 now).

## Server and API

- `AiRuleInfo` replaced by the row shape, `PUT /ai` saves one hero's whole list (the save is per hero).
- Validation: skill carried or basic, target allowed for the skill, at most 5 conditions, values in range, row count
  limit (raise from 16 to be decided).
- `MemberInfo` gets what the editor needs to list skill icons and condition catalogs.

## Web (AI tab, after Spellbook)

- Same portrait strip and character-with-items row as the other tabs (`TeamStrip`, compact `CharacterPanel`).
- Below, one AI box per hero in the same columns. Each box: header with an **Edit** button at the top right, then
  one line per row: On/Off, skill icon (hover = skill card), target, conditions (first few, the rest in a hover).
- **Edit**: the other heroes' AI boxes hide (their sprites and items stay, greyed out) and the chosen box widens
  over all columns. Rows keep the one-line look with an Edit button at the end of each row.
  - Row editor opens under the row: skill picker (icons, includes Wait and Weapon attack), target picker,
    conditions (up to 5, each with required toggle, searchable list, value inputs), movement before/after.
  - V saves that row, X cancels it; both collapse the row. Several rows can be open at once; saving is per row.
  - Reorder rows (drag), add row, delete row, On/Off toggle, **Set default AI** button at the bottom.
- Touch/phone layout considered (columns scroll like the other tabs).

## Phases

1. Model and engine: new row/condition/movement types, planTurn rewrite, migration of old rules, tests, balance check.
2. World/server/API: validation, save, default AI generator, summary data.
3. Web overview: tab, portrait + character rows, one AI box per hero with the one-line rows and hovers.
4. Web editor: Edit mode, row editor (skill, target, conditions, movement), V/X, drag reorder, default button.
5. Polish, README, deploy on go-ahead.

## Phase 1 notes (engine, done)

- New row shape in the engine (`AIRule`: skill, on, target, conditions, before, after) with a condition catalog (`CONDITIONS`, `gambit.ts`: rankings, target filters and conditions about the unit). Same file: `allowedTargets`, `defaultTarget`, `MAX_CONDITIONS` (5).
- `planTurn` is rewritten around rows: gate on the unit's own conditions, pick targets (units, or tiles for the ground), required filters drop, required rankings keep the best, optional ones sort in list order, then the before-move, the walk into reach, the skill, the after-move. No hidden fallback: no row possible means wait. A wait row ends the turn.
- Ground is real: the `skill` event carries the tile (target is empty), the area lands there, no ricochet/summon/teleport/dash on the ground.
- Moves: toward, toward_weakest, away, keep_range X, range, kite (step away only from adjacent enemies, ranged skills only) and stay; `ignoreFreeHits` off drops any path that gives an enemy a free hit. The before-move is planned from the spot the unit would be in (state restored afterwards).
- The first AI's shape stays as `LegacyAIRule` (monster data, class defaults, saved heroes, summons) and `upgradeAi` turns a list into rows, ending with the weapon attack the first AI always fell back on, and `kite` for rules without a move. Heroes' saved lists are still in that shape until phase 2 resets them.
- One behavior change: a unit that healed itself walked away first and healed from where it had stood; it now heals in place (engine and world golden hashes retaken). Balance sweep after: 92-100% wins at levels 1-100, as before.
- Tests: `packages/engine/test/gambit.test.ts` (rows, conditions, targets, ground, moves, legacy mapping); old tests moved to `LegacyAIRule`.

## Phase 2 notes (world, server, API, done)

- Heroes keep their rows in `Member.ai: AIRule[]` (new shape) with `aiModel: 2`. A hero saved without it (the first AI) starts over with the default AI when the party is loaded; new heroes get it at creation. Class `ai` data is gone.
- `defaultAi` (`world/src/ai-default.ts`): a row for every learned active skill (buffs and summons, then heals on the lowest HP % ally, then attacks on the closest enemy, later tree rows first; area skills aim at the ground spot that hits the most), ending with the weapon attack on the closest enemy. Ranged rows keep the step back (`kite`) the first AI had; Dash keeps its "no enemy next to me" condition.
- Validation (`validateAiRules`): up to 20 rows, a learned skill (or weapon attack / wait), a target the skill allows, up to 5 conditions that fit the target (values checked), moves with a range for keep_range; saving drops unknown fields. Put-down of a skill is no longer blocked by AI rows: rows of a skill that is not carried are skipped.
- Shared (`shared/src/ai.ts`): row types, `CONDITION_CATALOG`, `MOVE_CATALOG`, `MAX_AI_ROWS`, `MAX_AI_CONDITIONS`; `SkillInfo.targets` lists what a skill can aim at. A server test keeps the catalogs equal to the engine's.
- The web AI tab is a plain list with a "Set default AI" button until phases 3 and 4 (the old form is gone). Not deployed.
- Balance after the default AI: 92-100% wins at levels 1-100. World golden hashes retaken.

## Phase 3 notes (AI tab overview, done)

- The AI tab follows the Spellbook: the portrait strip, a character-with-items row (compact panels), and below one AI box per hero in the same 264 px columns (500+ px tall, the rows scroll inside). No hero needs to be picked first; clicking a portrait highlights and scrolls to a column.
- A row is one line: number, On/Off switch (saves at once for your own heroes), skill icon (two letters; hover for the skill card; the weapon attack and wait have their own glyphs and short tips), target (Self, Ally, Enemy, Ground, or a dash for wait) and the first two conditions as chips (not required ones in italics and dashed), then "+N" with a hover that lists them all.
- Moves are not shown in the overview (editor only), as asked.
- The Edit button, the expanded editor and everything inside it are phase 4. `aiView.ts` holds the wording helpers (condition text, target, hover text, toggle) with tests in `aiView.test.ts`. The unused "pick a hero" screen was removed.
- Checked in the browser with a throwaway account: columns line up, hovers and the switch work. Not deployed.

## Phase 4 notes (editor, done)

- Each hero's AI box has an Edit button (own heroes only). Edit mode: the other AI boxes hide, the other heroes' panels grey out, the edited box takes every column. The box header then also has "+ Row", "Set default AI" (asks twice: "Replace all rows?") and "Done".
- Each row has Edit (opens its editor under the row; several can be open at once), up/down arrows and delete. An open row shows V (save this row alone) and X (cancel); both close it. A new row opens at the end and is only added when V is pressed. Switch, reorder, delete and default save at once.
- The row editor: skill list (weapon attack, wait, learned active skills; changing the skill clears the rest and aims at the skill's first target), target buttons (only when the skill allows more than one; changing it drops conditions that do not fit), up to 5 conditions (Required / If possible toggle, value inputs, status list, earlier/later arrows, searchable list grouped as About me / The target must / Picks the target), and a before and an after move (modes from the catalog, range value, "Ignore free hits").
- Code: `AiBox.svelte` (box, rows, per-row drafts), `AiRowEditor.svelte`, helpers and tests in `aiView.ts` / `aiEdit.test.ts`. Checked in the browser (edit, V, X, two rows open, add condition with search, new row with Wait, default AI) with a throwaway account, since deleted. Not deployed.

## Decisions (from the user)

- **Ground** is a real target: the engine picks a tile for area skills (conditions like most enemies in radius, hits no ally).
- **Monsters** run on the same new engine; their existing rules are mapped to the new rows automatically, no data rewrite.
- **Saved heroes** are reset to the new default AI (old lists are dropped, no conversion).
- **Rows**: at most 20 per hero. The movement toggle is called **Ignore free hits** (off: avoid paths that give enemies opportunity attacks).

## Open questions

None left. Phase 5 (polish, README, deploy) waits for the go-ahead.
