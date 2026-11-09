# Class Skill System

Status: in progress (phases 1-5 done, phase 6 next)

Replaces the 13 skill schools of `plan_2026_11_07_16_16_skill_schools_rebuild.md` (phases 1 to 7 of that plan built the framework this plan reuses: skill levels, level-up by use, requirements, equipped slots, masteries, summons, dual wield and the rest stay as they are).

## Why

Schools made some trees very big (Dark, Sword) and others tiny (Staff, Water). Trees are now tied to the 11 classes, so each one is designed by hand around what the class is about, and the sizes are chosen by the user.

## The rules

1. **One tree per class** (Warrior, Barbarian, Paladin, Priest, Mage, Warlock, Necromancer, Shaman, Druid, Ranger, Rogue). A skill has exactly one home tree. There are no dual skills and no ring or adjacency any more.
2. **Class Skill level** (the old school level): the sum of the levels of the skills of that tree the character knows, capped at 100. Each point gives 1% power to every skill of that tree (damage, healing, status length and strength), exactly like the school rule. Skill levels (1 to 10) and level-up by use do not change.
3. **Every character has a level in every class tree**, not only its own. A Warrior who learns a Mage skill gets the power of the Mage tree for it, from the Mage skills the Warrior knows.
4. **Start skills:** a class begins with only the start skills of its own tree (the same skills the 11 classes start with today).
5. **Own class unlocks by requirements; other classes by books.** Inside its own tree a character unlocks skills by meeting the requirements (character level, own tree level, other skills at a level). Skills of another class, start skills included, are learned only from a book (the requirements still apply to read it).
6. **Requirements may point to other classes' trees**, so rare skills can mix: for example Fire Skeleton Warrior in the Necromancer tree needs Summon Skeleton Warrior level 5 (Necromancer) and Fire Aura level 3 (Mage). A requirement is a skill at a level, or a class tree level, whichever tree it is in.
7. **Skills that were shared between schools become one copy per class**, each with its own level and a name that fits the class (Slash becomes a different skill for the Warrior, Barbarian and Rogue; the Staff Mastery becomes a mastery per caster class).
8. **Unchanged:** 10 skill levels, the measures (damage, healing, uses), only equipped/AI skills earn experience, masteries are passive, 6/7/8 carried skills, the hardest requirement is level 80, books and gear weaken skills used with the wrong weapon.

## Proposed home of every skill that exists today (please review)

A skill id stays the same unless it is split in copies. New names for the copies are my proposals.

| Class | Start skills (today's) | Other skills of its tree (today's, with requirements as now) |
|---|---|---|
| Warrior | Sword One Hand Mastery, Sword Two Handed Mastery, Slash, Shield Mastery, Defensive Stance | Power Strike, War Cry, Lunge, Whirlwind |
| Barbarian | Axe Dual Wield Mastery, Axe Two Handed Mastery, Axe Slash (renamed **Savage Chop**) | Axe Chop, Rend |
| Paladin | Mace One Hand Mastery (**Paladin copy: Holy Mace Mastery**), Mace Two Handed Mastery, Blunt Strike (**Righteous Strike**), Less Heal (**Lay on Hands**) | Crushing Blow, Stun Bash |
| Priest | Mace One Hand Mastery, Blunt Strike, Less Heal, Holy Bolt | Greater Heal |
| Mage | Staff Mastery (**Arcane Focus**), Fire Bolt, Ice Bolt, Lightning Bolt | Fireball, Rain, Staff Strike |
| Warlock | Staff Mastery (**Dark Focus**), Demonology Mastery, Summon Imp, Void Bolt | (new skills from the user) |
| Necromancer | Staff Mastery (**Death Focus**), Necromancy Mastery, Summon Skeleton | (new skills from the user) |
| Shaman | Staff Mastery (**Spirit Focus**), Gust, Fire Bolt (**Spirit Flame**), Lightning Bolt (**Storm Bolt**) | Chain Lightning (book only today) |
| Druid | Staff Mastery (**Nature Focus**), Poison Dart, Fortify | Stone Spike (new skills from the user, e.g. the werewolf attack) |
| Ranger | Bow Mastery, Ricochet Arrow | Shoot, Poison Arrow, Backstep Shot, Volley |
| Rogue | Dagger Mastery, Dagger Slash (renamed **Nick**), Dash | Stab, Quick Cut, Vanish Strike, Throat Cut, Shadow Step (needs Dash 2 and Rogue level 10; no longer Dagger + Dark) |

Notes on the mapping:
- Summon Imp loses its "Fire + Dark" definition: it is a Warlock skill with the Demonology Mastery requirement it has now. A Mage Fire Bolt requirement can be added later if the user wants a crossing there.
- The copies that appear (Savage Chop, Nick, Holy Mace Mastery, Righteous Strike, Lay on Hands, the five focus masteries, Spirit Flame, Storm Bolt) need new combat definitions that copy the old skill and rename it. Their balance is the same as the original at first.
- Trees are small today (Warlock and Necromancer three skills, Druid three, Shaman four, Mage seven). They grow when the user sends the lists (the old "phase 8", now per class). A class level of 100 needs at least ten skills at level 10, so small trees cannot reach 100 until they are filled.
- The ids of copies are new, so any saved character's skills are reset (see Migration).

## What changes in the code (everything that mentions schools)

- `packages/world`: `skill-tree.ts` (ring, `RingSchool`, adjacency, `schools` on a node, `RING_NAMES`), `skill-levels.ts` (`schoolLevelOf`, `skillSchoolPower`, requirement checks), `learning.ts` (`memberSchools`, unlock and book rules), `sim.ts` (`skill_level` feed event carries `schoolLevels`), `progression.ts` (class start skills), `skills.ts` (copies).
- `packages/shared` and the server: `SchoolInfo` and `schools` on a member become `classSkills` (id is a class id, name, level, max); `SkillInfo.schools` becomes `home` (the class) and the requirement text names classes; feed event payloads.
- Web: the skill wheel and Spellbook, the Attributes list, the away summary page of school growth ("Class skills that grew").
- Docs: `docs/skill_schools_sheet.csv` becomes the class skill sheet.

## Skill screen (from the user: like Skyrim)

- Each class tree is a **tab**; each tab shows its tree from top (start skills) to bottom (hardest skills).
- For the selected character the tabs are ordered by that character's class level, **highest first, ties: its own class first; trees at level 0 are hidden**. A tree appears as soon as the character learns a skill of it (from a book).
- Selecting another character loads that character's tabs and starts on the tab where it has the most levels.
- Left and right arrows change the tab like a wheel: after the last one it goes back to the first (and before the first, to the last).
- A skill that needs other classes' skills or levels lists them as text on the skill ("Needs Fire Aura 3 (Mage)").
- The Attributes window lists the classes with their levels like the Resistances list (highest first, hidden at 0, same order as the tabs).

## Phases

1. **Rules and data model.** Class tree as the home of a node; class level = capped sum; 1% power per point; requirements on skills and class levels across trees; remove the ring, adjacency and dual skills; tests for each rule (sum and cap, a character with a level in a tree that is not its class, cross-tree requirement, power from the home tree).
2. **Catalogue remap.** Move the 53 skills to the tables above, split the shared skills in themed copies (new combat definitions), set each class's start skills, update AI rules and class kits that name skill ids, run the balance scripts.
3. **Learning and books.** Own tree by requirements, other trees by books only; books for the start skills of every class and for any skill; requirement checks when reading a book; the old loot tables and shop books follow the new ids.
4. **API and feed.** `classSkills`, `home`, requirement text with class names, feed event payload `classLevels`, away summary page "Class skills that grew".
5. **Skill screen and Attributes.** Tabs per class with arrows, order and hiding by level, cross-class requirements as text, the Attributes list.
6. **Migration and docs.** Saved parties are reset like in the schools plan (the game is not released); the class skill sheet replaces the schools sheet; the old schools plan is marked as replaced.

## Decisions (from the user)

- **Shared skills:** one copy per class with its own level, and different names that fit the class's theme.
- **Where skills live:** not one to one with the old schools. The Mage tree gets the elemental attack skills (Fireball, Ice Lance and so on), the Druid gets the werewolf attack, the Warlock Summon Imp, the Necromancer Summon Skeleton. I place the existing skills in the class that fits the theme; the user reviews. The user sends the new lists per class afterwards.
- **Other classes' skills:** books only.
- **Skill screen:** a tab per class like Skyrim, ordered by the character's class levels, level 0 hidden, left and right arrows as a wheel.

## Still open (my assumptions, say if wrong)

- The right arrow goes to the next tab and the left arrow to the previous one (the note said "right arrow go back"; I took it as a typo).
- The Attributes list also hides classes at level 0, to match the tabs.
- Each class tree has the 10-skill target of a school (so a class can reach level 100); smaller trees simply cannot yet.
- The cap of 100 and 1% per point stay as they are.
- Saved characters are reset, not migrated.

## Phase 1 notes (what exists now)

- **Tree:** `skill-tree.ts` has `CLASS_IDS`, `CLASS_NAMES`, and each `TreeNode` has a single `home` class instead of `schools`; `Requirements.classes` (class skill levels of any tree) replaces `schools`. The ring, adjacency, dual skills and `RingSchool` are gone. `skillsOfClass`, `startersOf(class)`, `MAX_CLASS_SKILL_LEVEL` (100) and `MAX_UNLOCK_CLASS_LEVEL` (80); `treeProblems` checks home classes and class requirements.
- **Rules:** `classLevelOf` (capped sum of the skills of a tree, for any character), `classPower` (1% a point), `skillClassPower`, class names in the requirement texts. `learning.ts`: `memberClassLevel`, `memberClassLevels`; `unlockProblem` refuses a skill whose home is not the member's class ("only a book teaches a skill of the X"); the book rule relaxes class levels named by the skill's requirements (`bookRequirement` returns class and level pairs). Cross-tree requirements (skills and class levels of another tree) work and are tested with the Fire Skeleton Warrior example.
- **Provisional homes (the mapping table, before the copies):** the existing ids keep their place in the table above: Staff Mastery is the Mage's; Mace One Hand Mastery, Blunt Strike, Less Heal and Holy Bolt are the Priest's, so the Paladin still *starts* with Priest-tree skills until phase 2 makes its own copies; Slash, the Staff Mastery of the other casters and the shared starters are not split yet. Requirement numbers are the old school numbers moved to the home class, except Power Strike (Warrior 6) and War Cry (Warrior 8), raised because the Warrior's five starting skills are already level 5.
- **API:** `classSkills` (all 11 trees with the character's level) replaces `schools`; `SkillInfo.home` replaces `schools`; `requires.classes`; the `skill_level` feed event carries `classLevels` (the skill's home tree). The "locked skills" list shows only the character's own tree.
- **Web (provisional until phase 5):** the skill wheel keeps its layout with eleven sectors (one per class, Warrior at the top) and class names; the Attributes window lists class skills (all 11, highest first; hiding level 0 comes with phase 5); the Spellbook list shows the started trees; the away summary page is "Class skills that grew".
- **Tests:** world (`skill-rules`, `learning`), server, web (`awaySummary`, `wheelLayout`) rewritten for classes: sums and cap, a level in a tree that is not the character's class, power from the home tree only, cross-tree requirements, books only for other classes, the feed event.
- **Not done on purpose:** the copies with themed names, the Paladin/Priest/caster splits, class start skills of the own tree only, books for every start skill (phases 2 and 3).

## Phase 2 notes (what exists now)

- **Copies with themed names:** Paladin: Holy Mace Mastery (`paladin_mace_mastery`), Righteous Strike (`righteous_strike`, a copy of Blunt Strike), Lay on Hands (`lay_on_hands`, a copy of Less Heal); the Priest keeps Mace One Hand Mastery, Blunt Strike and Less Heal. Shaman: Spirit Flame (`spirit_flame`, a copy of Fire Bolt) and Storm Bolt (`storm_bolt`, a copy of Lightning Bolt) beside Gust. Staff Mastery is now the Mage's **Arcane Focus** (id kept), with Dark Focus (Warlock), Death Focus (Necromancer), Spirit Focus (Shaman) and Nature Focus (Druid): all passive, trained by any elemental spell. The Barbarian's Slash is **Savage Chop** and the Rogue's is **Nick** (ids kept; the Warrior's stays Slash). The combat copies are made in `skills.ts` (`copyOf`), so they start with the balance of the original.
- **Class starts are the own tree only:** `CLASS_START_SKILLS` lists only skills whose home is that class (and `treeProblems` checks it). 41 starter skills now (the 32 of the sheet plus 9 copies). Crushing Blow now needs Righteous Strike 2 and Chain Lightning needs Storm Bolt 2; the Paladin and Shaman AI use their own skills.
- **Names agree:** a test checks that a combat skill's name equals its tree name (two old mismatches fixed: Chop, Stunning Bash).
- **Balance:** `balance:levels` after the remap gives about 88-100% wins from level 1 to 100 (92% at level 1, 90% at 10, 97% at 50), the same range as before. `balance:encounters` was not run.
- **Still to do on content:** the new skills the user will send for each class (small trees: Warlock, Necromancer, Druid and Shaman have three to six skills).

## Phase 3 notes (what exists now)

- **Rules (from phase 1, now tested end to end):** a character learns its own tree's skills by requirements; a skill of any other class only from a book, for starters and advanced skills alike ("only a book teaches a skill of the X"). Reading a book needs the class levels its skill asks for, relaxed by 5 above level 10 (`bookRequirement`, `bookProblem`); it does not ask for the skills the skill needs. A book for another class's skill gives the character a level in that tree (a Mage who reads Book of Dash has Rogue level 1).
- **Drops:** the book pool already covered every skill with a combat definition or a passive mastery, so the start skills of every class, the themed copies and the focus masteries drop as books (10% of drops, by monster level).
- **Shops sell books (new):** every city's rotating stock now has two skill books a day (same day and party level give the same books; `bookEntry`, price six times the value), chosen from the same pool, so another class's skills can be bought and not only found. `ShopItem.teaches` / `ShopEntry.teaches` carry the skill and `itemFromStock` keeps it on the bought book. There were no shop books before.
- **Tests:** world (`trade`: rotating books are deterministic, real and bought like other things; `learning`: a Mage reads a Rogue book, books for the copies and the focus masteries).
- **Not done:** a book for a Class that asks for another tree's *skills* does not check them (as before); if the user wants the Fire Skeleton Warrior book to ask for Fire Aura 3 too, that is a one-line rule change.

## Phase 4 notes (what exists now)

Most of the API and feed work was done with the data model in phase 1 (`classSkills` on every member, `SkillInfo.home`, `requires.classes`, the `classLevels` payload of `skill_level` events, the "Class skills that grew" away page). This phase added what was missing:
- **Requirement texts with class names:** `describeRequirements(node)` (world) lists what a skill needs in words ("Character level 20", "Necromancer level 30", "Fire Aura (Mage) level 3": the class is named when the required skill is in another tree). `unmetSkillRequirements` uses the same labels ("Fire Aura (Mage) level 3 (have 2)"), and so does the wheel's missing list (`missingFor` with `homeOf`).
- **API:** every entry of the skill catalogue (`GET /content/skills`) has `needs: string[]` with those texts, for the new skill screen. Whether a skill needs a book is decided by the viewer: it is a book when `home` is not the character's class.
- **Tests:** world (describing requirements, the label in the unmet list), server (the catalogue's `needs`), web (`missingFor` names the other tree).

## Phase 5 notes (what exists now)

- **Skill screen:** the wheel is gone (`SkillWheel.svelte` and `wheelLayout.ts` removed). The Spellbook tab shows `ClassTree.svelte`: a header with the class name, its class skill level and left and right arrows, a row of tab chips, and the tree of the selected class from top to bottom (starting skills at the top, a row lower for each skill of the same tree it needs and for every 20 class levels it asks for; lines join a skill to the skills of its tree it needs). The detail card below shows the level, what raises it, what is missing (other trees' skills named with their class: "Fire Aura (Mage)"), and Carry / Put down. A skill of another class is drawn dashed ("needs a book").
- **Tab order (`classTabs.ts`, tested):** the trees with a level, highest first; on a tie the character's own class, then the game order; level 0 hidden (a character with none still gets its own class). Changing character loads that character's tabs and starts on its highest. The arrows (and the left/right keys) go round like a wheel. I took right = next, left = previous.
- **Attributes window:** the Class skills list uses the same order and hides level 0.
- **Checked in the browser** with a Mage who got two Rogue skills from the database: tabs Rogue 7 then Mage 4, the arrows wrap, switching to a Warrior shows its own tree, the Attributes list is in the same order. Not checked: a phone-width screen, long trees (the tree area scrolls).
- **Tests:** `classTabs.test.ts` (order, hiding, wrap, tree tiers and lines, the missing list).
