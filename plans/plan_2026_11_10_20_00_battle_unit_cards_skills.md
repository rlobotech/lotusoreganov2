# Battle unit cards: percent bars, click a hero, skills with cooldowns

Status: done (deployed to lotusoregano.duckdns.org)

## Goal

In the battle window: show percentages on the side-list bars, make the health and mana bars the same size, let the player click a hero (like an enemy) to open an info card, and show a hero's carried skills beside its card with cooldowns and a hover/tap tooltip.

Files: `apps/web/src/lib/ReplayView.svelte`, `apps/web/src/viewer/state.ts`, `packages/engine/src/types.ts` and `combat.ts` (log), a new `apps/web/src/lib/UnitCard.svelte` and `viewer/cooldowns.ts`, `apps/web/src/lib/labels.ts` (status names).

## Decisions (from the user)

- **Bars:** show **percent** (not numbers) for health and mana, for heroes and enemies. Health and mana bars the same height; the enemy health bar a little taller.
- **Selecting:** a hero card bottom left and an enemy card bottom right can both be open at once; selecting another hero replaces the hero card, another enemy replaces the enemy card. Clicking works from the lists and from the map.
- **Card content:** name, level, health and mana numbers, statuses. Nothing else (no attributes).
- **Heroes only:** skill icons to the right of the hero card, one next to the other.
- **Cooldown:** a skill on cooldown is darkened with the rounds left over it.
- **Tooltip:** hover on desktop, tap on touch (tap elsewhere to close).
- **Skill source:** recorded in the fight log (optional, non-breaking). Fights made before this change show no skill row.

## Findings

- The log has no skill list per unit; `UnitState.skills` exists in the engine (carried skills) and the `start` event's `UnitSnapshot` does not carry it. Adding an optional `skills` field keeps `LOG_FORMAT_VERSION` 3 and old logs valid.
- Cooldowns are not in the log, but the rules are: a non-reaction `skill` event sets the skill's cooldown, and every unit's cooldowns drop by 1 at the end of each round (`combat.ts`). So the viewer can compute "rounds left" from the events and the skill's `cooldown`, no new events needed. The skill's cooldown value goes in the same snapshot field so the viewer does not depend on content that may change later.
- Skill details (kind, damage type, power, range, mana cost) come from `session.skills` (`/content/skills`), already loaded; the replay lab has no session, so it falls back to the id and cooldown only.
- The side-list bars look uneven because the mana bar and the health bar are styled apart; they will share one bar component.
- No skill icon art exists. Placeholder badge: the skill's initials on a colour chosen by kind (damage, heal, status, summon). Art can replace it later (`public/skills/<id>.png` with fallback to the badge, the same way portraits work).
- The status ids come from the log (`status` events); names via `STATUS_LABELS`. Turns left are not in the log, so the card lists names only.

## Design

1. **Log (engine):** `UnitSnapshot.skills?: Array<{ id: string; cooldown: number }>` filled for the units that carry skills (heroes; enemies too, harmless). Tests: the `start` event lists the carried skills; a log without it still plays.
2. **Viewer state:** a pure `cooldownsAt(steps, upToIndex, unitId, skills)` in `viewer/cooldowns.ts`, derived from the events seen so far and the round count (so scrubbing back and forth is correct). Tests: used in round 1 with cooldown 3 shows 3, 2, 1, gone by round 4; reaction attacks do not start a cooldown; two uses.
3. **Bars:** one `Bar` markup for health and mana, same height (13px), percent text inside (`100%`), enemy health bar slightly taller (16px). Round up, 0% when dead.
4. **Selection:** `selectedHero` and `selectedEnemy` (replace the single `selectedId`). Scene `onSelect` routes by team; list clicks do the same; the scene highlight ring follows the last selection. Clicking the selected unit again keeps it selected (selecting another replaces it).
5. **Unit card** (`UnitCard.svelte`): bottom left for a hero, bottom right for an enemy (the current bottom-left card moves). Shows name, level, "HP 120 / 120", "MP 30 / 40", status names, "(defeated)". For a hero, the skill row sits to the right of the card (wraps under it on narrow windows).
6. **Skill icons:** square badges (about 36px), dark overlay with the number of rounds left when on cooldown, a small mana-cost corner; tooltip (name, kind, damage type, power, range, mana cost, cooldown) on hover and on tap, closed by tapping elsewhere or Esc. Free and passive skills (no slot) are not listed.
7. **Full screen and small windows:** cards keep clear of the lists, the control bar and the Full screen button; below 640px the skill row wraps under the card.

## Phases

1. **Log and cooldown logic (done; the cooldown counting lives in the view state reducer, `viewer/state.ts`, instead of a separate `cooldowns.ts`):** `skills` in the snapshot, `cooldowns.ts`, tests (engine, web).
2. **Bars (done; the uneven sizes came from a stray `.hp` rule that also matched the bars):** percent, equal sizes, taller enemy health, tests where logic exists, check in the browser.
3. **Selection and cards (done; a click on empty map clears both cards):** two selections, `UnitCard`, bottom left / right, statuses, numbers; check clicks from lists and map.
4. **Skill row and tooltip (done):** icons, cooldown overlay, hover and tap tooltip; check with a replay that uses cooldown skills.
5. **Docs and deploy (done):** README viewer note, plan done, deploy to Lightsail (`scripts/deploy.sh`); new fights record skills from then on.

## Open points

- Skill icons are placeholders until art exists.
- A fight made before this change has no skill list: the card shows without the row.
- Summoned units have no skill row (they carry none in the log).

- Cards: the Status line was replaced by small status icons above the card (green good, red bad); hovering or tapping one shows its name and effect (`STATUS_INFO` in `labels.ts`, with a fallback for unknown ids).
