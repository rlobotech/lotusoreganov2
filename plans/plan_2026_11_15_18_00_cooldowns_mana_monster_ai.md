# Cooldowns, mana, attributes from 1, monster AI and more AI conditions

Status: done (phases 1-6), deployed r20261115-212228. Monsters no longer need the weapon a skill names (a hero rule). "X of us under half HP" uses a fixed 50%; "Farthest" already existed. Mana: `manaFor` in world skills.ts; hero regen 4% a round + 0.5% per Energy. Monsters up to level 11 are eased (EARLY_EASE 0.2 in monsters.ts, gone by level 12). Monsters and summons that fought only with skills got a plain fallback that is always ready: a shot (archers), a bolt (casters) or the weapon attack.

## Decisions (from the chat)
- **Cooldown N** = after the skill is used, it is not ready for the next N turns of its user (cooldown 1:
  used on turn 1, not on turn 2, ready on turn 3). Every skill has at least 1; the plain weapon attack
  (and the monsters' basic attack) stays at 0, the fallback that is always ready.
- **Attributes start at 1** (not 10). Heroes are weaker at the start; early monsters get weaker to match.
- **Mana by tier:** rows 1-3 about x2 (4-8), middle rows x3 (10-20), top rows and capstones 30-50, so
  a big skill takes a third to a half of the 100 mana.
- **Monsters have no mana**: their skills cost nothing and are paced by cooldowns. Every monster gets
  its own hand-written AI rows.
- **More AI conditions**, and two timing settings on every row: wait X rounds before the first use, and
  at least X rounds between uses.

## Phase 1: cooldowns
- Engine: using a skill sets its counter to `cooldown + 1`, counted down at the end of every round, so
  cooldown N skips exactly N of the user's next turns. Turn-based (stun) skips do not speed it up.
- Data: every skill with cooldown 0 except the basic attack gets 1 (today 1 skill; the others are 1 to
  6 and keep their numbers under the new meaning, which makes each one wait one turn longer). Summons'
  skills too.
- The skill card says "Cooldown: 2 turns (ready again on the 3rd)"; the replay's skill icons count turns.
- Golden hashes retaken; the balance tools rerun.

## Phase 2: attributes from 1
- `BASE_ATTRIBUTE` 10 -> 1. Saved heroes: their base drops by 9 in each attribute (no points given
  back); the points they placed stay.
- Auto-spend and class patterns unchanged; the attribute screen shows 1 + points + gear.
- Monsters of the first zones (levels 1-10) get weaker so a new party wins as often as today; checked
  with `balance:levels` at levels 1-10.

## Phase 3: mana
- Hero mana costs by tier (rule, then each skill set by hand where it matters):
  - rows 1-3: 4-8; rows 4-8: 10-20; rows 9-13: 20-30; rows 14-17 and capstones 30-50;
  - areas, summons and big heals at the top of their band; plain single hits at the bottom.
- Mana stays 100 + gear; Energy regenerates it as today. Balance rerun so casters are not starved
  (the regen per Energy point may go up a little).
- Monsters: `skillCost` is 0 for non-heroes, they start with 0 mana and no mana bar is drawn.

## Phase 4: more AI conditions
New conditions (each with a short label, a hover text and a test):

| Scope | Condition | Meaning |
|---|---|---|
| self | **Round at least X** / **Round at most X** | the fight's round number |
| self | **An ally has fallen** | someone of the party is down |
| self | **X allies under Y% HP** | several hurt at once (for group heals) |
| self | **Standing on harmful ground** | burning, poison, an enemy's vines... |
| self | **In a form** / **Not in a form** | druid forms |
| self | **Hidden** / **Not hidden** | stealth |
| self | **Fewer than X summons out** | for summoners |
| self | **Was hit last turn** | something hurt me since my last turn |
| filter | **Is a summon** / **Not a summon** | |
| filter | **Is big** (2x2) | bosses and giants |
| filter | **Is ranged** / **Is melee** | by its attack reach |
| filter | **Is a caster** | uses spells (for Silence) |
| filter | **Has a harmful effect** / **Has a helpful effect** | debuffed / buffed |
| filter | **Is wet** / **Is chilled** / **Is burning** | combo setups (shortcuts of "has status") |
| filter | **Stands on ground X** | water, burning, ice... |
| filter | **Next to an ally of mine** | an enemy threatening my party |
| filter | **Attacked me** | the last one that hit me |
| filter | **Weak to the skill's damage** | its resistance to the skill's damage type is negative |
| rank | **Farthest** | |
| rank | **Highest damage** | the strongest hitter |
| rank | **Lowest resistance to the skill** | |

Row timing (in every row's editor, next to the moves):
- **Wait X rounds before the first use** (the row does nothing before round X+1).
- **At least X rounds between uses** (on top of the skill's own cooldown): a cooldown-1 skill set to 4
  is used at most every 4 rounds by that row.
- Shown on the row in edit view ("from round 3", "every 4 rounds").

## Phase 5: monster AI
- Monsters move from the old skill lists to full rows (the same format as heroes). Each of the ~41
  monsters gets its own rows by hand, for example:
  - Goblin: attack the lowest-health enemy next to it, else close in.
  - Goblin Archer: shoot the lowest-health enemy; step back when an enemy is next to it.
  - Goblin Shaman: heal an ally under 50%; else bolt the closest; keep range.
  - Hobgoblin / tanks: their big hit on the strongest hitter, attack otherwise.
  - Casters: the area spell when 2+ enemies are within reach, the bolt otherwise, keep range.
  - Bosses: their big skills from round 2 every 3 rounds, on the most crowded spot.
- A test plays every monster's AI once (all rows valid; every skill gets used in some fight).

## Phase 6: checks and release
- Balance runs (`balance:levels`, `balance:skills`), golden hashes, README (cooldown meaning,
  attributes, mana, conditions, timing), commit each phase; deploy when asked.

## Answered
- Saved heroes take the drop (no free points).
- The new costs show on the skill card and in the AI editor at once.

## Balance pass (phase 6) results
- Monster strength by level (`monsters.ts`): eased up to level 11 (`EARLY_EASE` 0.25), +22% from level
  10 to 20 (`MID_BOOST`) and +30% more from level 60 to 80 (`LATE_BOOST`).
- Damage spells of the class trees x1.3 (`SPELL_POWER` in skills.ts): with cooldowns a bolt every
  other turn was worth less than a staff blow. Bone Spear 12 -> 16.
- Summons take shares of the caster's best attribute (not each attribute on its own), so a summoner
  with attributes from 1 does not call paper summons.

Win rate against monsters 2 levels above (80 fights, warrior/mage/priest/rogue): L1 71, L2 83, L3 88,
L5 95, L8 88, L10 88, L15 95, L20 81, L30 95, L40 81, L50 83, L60 81, L70 89, L80 94, L90 95,
L100 81. Same level: 92-100 everywhere. Other mixes at L10/30/50/80: barbarian/warlock/shaman/ranger
93/95/100/98; paladin/necromancer/druid/mage 85/52/63/95 (73/78 at L30/50 against same-level
monsters): three casters and one fighter is the hard mix, the monsters go for casters on purpose.
