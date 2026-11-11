# Spellbook rebuild: skill rows, class books, all heroes at once

Status: phases 1 to 5 done (tree data, class books, shop, migration; API; reading books in the Inventory; the skill box; the skill tree); phase 6 (deploy) not started.

## Goal

Rebuild the Spellbook tab the way the Attributes tab was built: portraits on top, every hero in a column
at the same time, and inside each column the equipped items, a skill box (active slots and available
skills) and a Diablo 2 style skill tree. Skills are laid out in rows of up to 3, one row per 5 class
skill levels, and a skill book now opens a whole class tree instead of one skill.

## Decisions so far (from the request and the answers)

- Layout like the Attributes tab: portrait list, then one column per hero with its equipment, the skill
  box and the tree. The list view goes away.
- Skill box has a fixed height. Active skills on top never move; below them the available skills scroll.
  - Active: 6 boxes, plus locked boxes for the 7th (character level 30) and 8th (level 60), as today.
  - Available: grouped by class, a class heading only when the hero has a skill of that class. Passive
    skills are not listed here.
  - Click an available skill: it goes into the first empty active box (full: nothing happens). Click an
    active skill: it is removed. Drag works both ways. A skill an AI rule uses cannot be removed (the
    message says which rule).
- Skill tree: rows of 1 to 3 skills (never 0, never 4). Row 1 is class level 0, row 2 is 5, row 3 is 10
  and so on for every tree. Arrows show "needs the previous skill at level N"; skills that only need the
  class level have no arrow. Requirements on other classes stay possible.
- No text in the tree: hover an icon for name, level, requirements, what it does and what the next level
  adds (not shown at max level).
- Top of the tree: arrows left and right when the hero has more than one class; the class name in the
  middle with its class level and the maximum (100). Tabs/order stay as today (by class level).
- Passive masteries are normal tree nodes (different icon shape), leveled by use as today, but never in
  the active slots or the available list.
- Starters: a row holds at most 3, so classes with 4 or 5 starters spill into row 2. A class book teaches
  row 1 only.
- Books are only bought, never dropped: monsters stop dropping them (`BOOK_CHANCE` and the drop roll in
  `loot.ts` go). The shop is the only source; it sells one class book per class (not per skill).
  Books already in saved bags stay and are converted to class books.
- Every existing skill is re-placed into a row (layout below, for review).
- Skill books that teach a single middle skill are removed. A class book is read in the Inventory tab, not
  in the Spellbook.

## Assumptions I will build on unless told otherwise

- A hero knows row 1 of its own class from the start (today's starters). Other classes open only by
  reading a class book.
- Once a class tree is open, its later skills are learned on their own when the requirements are met, for
  any hero (no more "only your own class", no more `bookOnly`). Chain Lightning loses its book-only flag.
- A row's class level requirement is exactly (row - 1) x 5, so it is stored by the row, not typed twice.
- Reading a book in the Inventory: a "Read" button in the item popover plus dropping the book on a hero
  portrait or figure. Reading a book of a class the hero already opened is refused.
- Saved games: single-skill books in bags, shops and caravans become the class book of that skill's
  class; skills already learned stay learned.

## Proposed layout of the 11 trees (row = class level 0, 5, 10, 15, 20, 25...)

| Class | Row 1 (book) | Row 2 (5) | Row 3 (10) | Later |
|---|---|---|---|---|
| Warrior | Sword 1H Mastery, Sword 2H Mastery, Slash | Shield Mastery, Defensive Stance | Power Strike (Slash 2), Stand Firm (Stance 2), War Cry | Lunge (Power Strike 2) row 4, Whirlwind (Lunge 3) row 7 |
| Barbarian | Axe Dual Mastery, Axe 2H Mastery, Savage Chop | Chop (Savage Chop 2) | Rend (Chop 2) | |
| Paladin | Holy Mace Mastery, Mace 2H Mastery, Righteous Strike | Lay on Hands | Crushing Blow (Righteous Strike 2) | Stunning Bash (Crushing Blow 2) row 4 |
| Priest | Mace 1H Mastery, Blunt Strike, Less Heal | Holy Bolt | | Greater Heal (Less Heal 2) row 4 |
| Mage | Arcane Focus, Fire Bolt, Ice Bolt | Lightning Bolt, Staff Strike, Rain | Fireball (Fire Bolt 2) | |
| Warlock | Dark Focus, Demonology Mastery, Void Bolt | Summon Imp (Demonology 1) | | |
| Necromancer | Death Focus, Necromancy Mastery, Summon Skeleton | | | |
| Shaman | Spirit Focus, Spirit Flame, Gust | Storm Bolt | | Chain Lightning (Storm Bolt 2) row 5 |
| Druid | Nature Focus, Poison Dart, Fortify | Stone Spike | | |
| Rogue | Dagger Mastery, Nick, Dash | Stab (Nick 2), Quick Cut | Vanish Strike (Stab 2), Shadow Step (Dash 2) | Throat Cut (Vanish Strike 2) row 6 |
| Ranger | Bow Mastery, Ricochet Arrow | Shoot (Ricochet 2), Poison Arrow | Backstep Shot (Shoot 2) | Volley (Poison Arrow 2) row 6 |

Columns are chosen so that a parent sits straight above its child where possible and no two arrows cross;
a test checks this for every tree. Trees are small today and grow row by row as you send new skills.

## Phases

1. **Tree data and rules (world).** Add `row` and `col` to every tree node, derive the class level
   requirement from the row, add the validator (1 to 3 per row, no empty row between, row 1 has only
   starters, no crossing arrows, parent in an earlier row). Class books (`teachesClass`) replace skill
   books; shop stock sells class books, loot no longer drops books, and the bag, shop and caravan data are
   migrated. Own-tree-only learning and `bookOnly` go.
   Tests for the layout, books and unlocking.
2. **API and server.** Skill info carries row, col and requirements as data; member info carries what the
   tab needs (open classes, class levels, carried order). Learn endpoint reads a class book. Migration for
   saved books. Server and shared tests.
3. **Reading books in the Inventory.** Read button, drop on a hero, messages; the class book hover card.
4. **Spellbook tab, skill box.** Column per hero (portrait list, equipment header like the Attributes
   tab), active and available lists, click and drag, scrolling, locked slots, hover texts for every part.
5. **Spellbook tab, skill tree.** Rows and arrows (SVG), icon states (learned with level, carried, ready,
   locked, passive shape), hover card with next level gain, class arrows and header, scrolling inside the
   fixed box. Remove the old tree and list views.
6. **Docs and deploy.** README, plan notes, full checks, commit and deploy.

## Phase 1 notes (done)

- Nodes carry `row` and `col`; the class level of a row is derived from the row (`rowLevel`), and `treeProblems` checks 1 to 3 per row, no empty rows, row 1 free of requirements, arrows from a row above, no crossing arrows and none through another skill.
- The layout differs from the table above because rows cannot be empty: Whirlwind is row 5 (class level 20), Throat Cut row 4, Volley row 3, Chain Lightning row 3, Greater Heal row 2, Stunning Bash row 3. Mage: Fire Bolt, Ice Bolt, Arcane Focus in row 1; Lightning Bolt and Staff Strike in row 2; Fireball and Rain in row 3. Warlock: Demonology Mastery, Summon Imp (no longer needs the mastery) and Void Bolt in row 1, Dark Focus in row 2, so a warlock can summon from day one. Shaman: Storm Bolt is row 2.
- New heroes start with row 1 only, so the default AI rules of Warrior, Mage, Priest, Paladin and Shaman no longer name row 2 skills (Defensive Stance, Lightning Bolt, Holy Bolt, Lay on Hands, Storm Bolt); they come back to the AI through the AI tab once learned.
- `bookOnly` is gone. Learning by training works for any hero in an open tree (it knows a skill of that class).
- Books: `teachesClass` replaces `teaches`; the shop always sells all 11 class books (price follows the city level); `rollDrop` no longer drops books. Saves are migrated in `normalizeParty` (`migrateBook`).
- The old Spellbook tab and tree view still work with the new data until phases 4 and 5 replace them; golden fight hashes were retaken; balance:levels stays at 92 to 100% wins.

## Phase 2 notes (done)

- The skill catalogue (`/content/skills`) carries `row` and `col` for every skill, with its `requires` (the arrows come from `requires.skills` inside the same class) and `needs` in words.
- Each member has `classSkills[].open` (the hero knows a skill of that class) and `locked` lists the skills of every open tree that cannot be learned yet, with what is missing (row 1 and closed trees are left out).
- Shared constants for the tab (`MAX_SKILL_LEVEL`, `SKILL_LEVEL_POWER_PCT`, `CLASS_POINT_POWER_PCT`, `LEVELS_PER_ROW`, `MAX_CLASS_SKILL_LEVEL`, `SKILL_SLOT_LEVELS`) are kept equal to the world rules by a server test; the next-level text is built in the web from them.
- The learn endpoint already reads a class book (phase 1); the carried order (`equipped`) and `equipLimit` were already in the member info.

## Phase 3 notes (done)

- A `read` drop target (`{ kind: 'read', memberId }`) next to bag, personal bag and equip: only class books can be dropped on it, it never counts as a move, and the Inventory sends it to the learn endpoint. The hero portraits (team strip) and the figure in each panel are the targets and glow green while a book is dragged.
- The book card has `Read: <hero>` buttons (the selected hero, or every hero you control when nobody is selected), disabled with the reason when the hero already knows row 1 or belongs to another player. `inventory/books.ts` holds the checks (`readProblem`, `newSkillNames`), tested in `apps/web/test/books.test.ts`.
- The old Spellbook tab still has its own books list until phase 4 removes it.
- Checked in the browser with a throwaway account: Read button, drag onto a hero, the learned message and the book leaving the bag; the account and local servers were removed afterwards.

## Phase 4 notes (done)

- `SpellbookTab` is rebuilt like the Attributes tab (no hero is selected by default, the selection carries over between tabs). The hover cards moved into `hoverTips.svelte.ts` and `TipCard.svelte`, shared with the Attributes tab. The old `ClassTree`, the list view and the books list are removed.
- `manage/skillBox.ts` (slots, available groups by class sorted by class level, what a click or a drop does), `manage/skillDnd.svelte.ts` (pointer drag between the two zones of one hero, long press for a finger) and `manage/skillTips.ts` (skill card text with level, power, requirements and the next level) are tested in `apps/web/test/skillBox.test.ts`.
- The skill icons are placeholders: a box with the skill name, a border in the colour of its damage type and the level in the corner, until the real icons exist.
- Checked in the browser with a throwaway account (five heroes in 1920 px): click and drag both ways, the AI-rule refusal, the locked boxes and a hover card. The tree box is a list of the open classes and their levels until phase 5.

## Phase 5 notes (done)

- `SkillTree.svelte` draws one class tree per hero: header with arrows and the class name and level, tabs, then the rows with SVG arrows between icons. `manage/skillTree.ts` (`treeLayout`, `iconState`, `rowLevels`, `initials`) is tested in `apps/web/test/skillTree.test.ts`. The old layout code in `classTabs.ts` (`classTreeView`, `missingFor`) is gone; the tab order and the arrows' wheel stay.
- Icon states: carried (white ring), learned (lit, with its level), reachable (row open, dashed) and locked (row not open, dim); passive skills are diamonds. Icons are two letters until real icons exist.
- The available-skills list became icons like the active ones (same box, dimmed when carried).
- Checked in the browser with a throwaway account: five trees at 1920 px, the arrows and tabs of a hero with two trees, a hover card with its missing requirements.

## Open points to settle later (not blocking)

- Columns inside a tree when a parent has two children.
- Exact text for "what the next level gives" per skill: starts as +5% skill power and a line per skill
  that has something special (status rounds, summon limits, cooldown).
