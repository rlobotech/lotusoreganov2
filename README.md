# Lotus Oregano

An idle party RPG for the web. A party of 4 or 5 adventurers explores a hex world, hunts monsters, clears dungeons and does quests on its own, around the clock. Players check in once or a few times a day to watch what happened, adjust their characters and give the party a destination, a hunting area or quests.

All combat is calculated on the backend server. The client only plays it back as a replay.

## Overview

- Idle, asynchronous and always running: the world keeps going whether or not anyone is logged in.
- Solo or multiplayer. The party always acts together.
- Players manage their characters in the UI: equipment, attributes, skills, combat AI, quests, a destination and the hunting area.
- Dark, D&D-flavoured pixel art, playable on desktop and on a phone browser.
- A user account is required to play.

### Parties

- A party has 4 or 5 characters (the game is balanced for both sizes).
- Solo: each account has 2 save slots. New Game picks a party name, 4 heroes (name, race, class each) and optionally a 5th. The slots screen shows each save's party name, level and heroes; the trash icon deletes a save after a confirmation and removes every trace of it (characters, replays, feed, seen marks) from the database.
- Multiplayer: each player creates their own character and adds it to the group.
- The party shares its level, experience and bag.
- Each player also has a personal bag of 5 slots that other players cannot access (in solo you can use it freely).

## How the game works

### The idle loop

The party goes through the world exploring, hunting and doing quests. When it has no destination, quest or hunting area, it hunts automatically.

The server advances every party in small time steps. These show where the party is in the world, whether it is travelling, fighting or resting, and whether an event happens.

Players are expected to log in once a day or a few times a day. They watch the replays of everything that happened, adjust their AI, equip new items, spend attribute points, pick new quests or send the party somewhere. The idea is that a few quests and a hunting area keep the party busy for hours (around 10), and when the players come back the party is stronger and they set new goals.

### The world

- The world map is divided into small hexagons. Each one is either empty or holds something to visit.
- It is rich with cities, dungeons, forests and other places.
- The map is divided into regions, and every region into 4 to 10 level zones (for example Greenwood, levels 1-5: Oakhaven Fields 1-2, Millbrook Meadows 1-3, Mossy Hollow 2-4, Wolfrun Thicket 3-5, Goblin Ridge 4-5). Bands rise from where the region is entered towards the gate to the next region, and wild monsters are a random level inside the band of the zone they live in. An idle party walks to a zone whose band tops out about one level above it.
- Region difficulty: each party has a difficulty that starts at x1.0, rises by 0.05 with every won fight (up to x2.0) and drops by 0.10 with every lost one (down to x0.7). It multiplies how many monsters a wild fight brings (up to 10), and goes back to x1.0 when the party enters another region.
- Cities are spread across the regions. Players can teleport from one city to another by paying gold.
- Regions are unlocked by defeating boss dungeons, which the party does by taking the boss quests.
- The world will be huge, with many monsters, encounters, skills and events.

### Quests, destination and hunting area

- Quests are taken in cities. Each city has its own board; a quest unlocks when its conditions are met (level, earlier quests, dungeons cleared). A carrier pet can also take quests from the board of the city it goes to.
- Up to 5 quests can be taken. Each can be switched off (the party then ignores it). A new quest from the carrier starts switched on.
- A finished quest pays nothing yet: it waits ("done") until it is handed in at any city, or by the carrier when it reaches one. A quest is handed in whole: gold, XP and items together, and only if its items fit in the bag that receives them. A quest that does not fit just waits.
- Some quests point at a spot on the map (reach it), or make a dungeon appear for the party while the quest is taken.
- What the party does, in order: rest when it has to, finish the dungeon it is in, go to the **destination** if one is set (a single place that beats everything), work on the switched-on quests (the closest objective first, by walking time), hunt in the **hunting area**, and otherwise hunt on its own.
- The hunting area is up to 10 hexes that touch each other. With one hex the party stays and fights there; with several it walks a loop through them and may fight on each step.
- Fights start on the way: rarely on roads, more in the wild and most when hunting (see `pnpm --filter @game/world balance:rates`).
- When the party is defeated it is taken to the last city it visited, rests to full, and then goes back to its last goal. If the hunting area is too strong for it, it keeps dying: the player has to pick another one.
- Multiplayer: the group shares the quests, destination and hunting area.

### Resting, defeat and survival

- After a fight in the wild, the party can rest to regain health.
- Inside a dungeon, resting is not always possible. Fights come one after another.
- A dungeon is a path of rooms joined by corridors. Between the fights are rooms that resolve on their own: treasure (gold and gear), traps (they hurt the party but never kill; Dexterity helps to dodge), shrines (heal or restore mana) and curios (loot, a blessing, a curse, or a mimic to fight). The last room is the boss, then a chest that always holds an epic piece at the dungeon's level (boss dungeons sometimes add a caravan accessory). Chest items wait for bag room, never lost.
- Hidden rooms: every boss room, and the second fight of about half the dungeons, has a walled room behind the party. One monster of the fight waits inside (so the fight has as many monsters as before) and breaks in when the boss drops below half its health (boss rooms) or after two monsters fall (other fights), or as soon as the last monster in sight falls. The replay shows the wall and door, a shake and dust when it breaks open, and the monster stepping out.
- A cleared dungeon is locked for 24 hours, then the party can run it again (boss dungeons too, without their quest; a region opens only once). Every region has its normal dungeon, its boss dungeon and two more in its lower and higher level zones.
- Resting can be a configuration that the party sets.
- If the whole party is defeated, it goes back to the last city it visited and loses gold, and maybe items from the bag.
- If at least one member survives, the party survives: it rests to recover before carrying on.

### Pacing and seasons

- The maximum level is 100.
- The game is played in seasons of 3 months.
- Players who play a lot and optimize should be able to reach level 100 in about 45 days.

### PvP

- Rare PvP events take two groups of the same level and make them fight. The loser does not go back to the city; it stops to rest.
- There will also be an arena in the cities, which the group can order the party to go and fight in.

### Modes and leaderboard

A leaderboard is planned. There is one game mode; hardcore was removed, so a party is never lost for good.

## Combat

- Combat is turn based and fully calculated on the server. Players decide nothing during a fight. What they control is outside of combat: AI, equipment, attributes, skills, orders.
- Each character and monster follows its own AI configuration. Players configure their characters; every monster has its own hand-written rows (`packages/world/src/monster-ai.ts`): healers heal the hurt, archers step back and pick off casters, brutes stun casters and hit the hardest hitters, beasts go for archers and the wounded, bosses use their big skills from round 2 on a timer. Monsters have no mana and use any of their skills whatever their weapon; when everything cools down they fall back on a plain attack, shot or bolt.
- Every character acts at least once per turn. When the turn ends, end-of-turn effects happen.
- Combat takes place on a square grid, drawn in 2.5D. There are different arenas, all with a size limit but with different shapes.
- The whole fight is written to a combat log. The UI uses it to display a replay, like watching a movie, and the log is saved in the database so players can watch it again.
- In a replay you see every action: monsters and characters moving around and using skills until one side is defeated.

### Combat AI

Combat AI works like Final Fantasy XII: the player chooses which skill has priority under which conditions. Example: priority 1, cast heal on a nearby ally with 50% health or less; priority 2, cast a lesser heal on an ally with 80% health or less; priority 3, use skill X to buff the ally with the highest maximum health; priority 4, melee attack on a close enemy; and so on. There will be many actions, conditions and targets to choose from. In the game: each hero has a list of up to 20 rows (skill or weapon attack or wait, target, up to 5 conditions, optional moves before and after), edited in the AI tab; the hero does the first row that can be done, and nothing if none can.

- **Conditions** (58 in all): about the hero and the fight (HP, mana, statuses, enemies next to me, enemies or allies left, round X or later/earlier, one of us has fallen, X of us under half HP, standing on harmful ground, in a form, hidden, fewer than X summons out, hit since my last turn), filters on the target (HP, statuses, distance, how many an area hits, is a summon, is big, fights from afar or up close, casts spells, has a harmful or helpful effect, is wet/chilled/burning, stands on a kind of ground, is next to one of us, hit me last, is weak to this skill) and rankings (closest, farthest, lowest HP, lowest HP %, highest HP, strongest, hits hardest, least armor, least resistance to this skill, most of its side around it, hits the most targets).
- **Timing** of a row: "wait first X rounds" (the row is not used before round X+1) and "then every X rounds at most" (at least X rounds between two uses, on top of the skill's cooldown). A cooldown-1 skill set to every 4 is used at most every 4 rounds by that row.

### Skills

- Players have skills and can put any of them in their AI priority list.
- Skills consume mana and have a cooldown: cooldown N means the skill skips its user's next N turns (cooldown 1: used on turn 1, ready again on turn 3). Every skill has at least 1, except the plain attacks (the weapon attack, and the plain shot and bolt that monsters and summons fall back on), which are always ready.
- Skills are acquired based on the skills a character already uses, like in Skyrim: a mage who specializes in fire gets more fire skills. The more you use a skill family, the greater the chance to acquire skills from that tree.
- Every class tree reaches row 17 (class level 80); a row can be empty (drawn as a thin gap). Each class has 10 to 14 skills, a passive among them (always on: Iron Skin, Frenzy, Aura of Devotion, Inner Light, Arcane Mind, Soul Link, Death Pact, Elemental Focus, Barkskin, Eagle Eye, Evasion). The full list and the numbers are in `plans/plan_2026_11_15_15_00_sixty_new_skills.md`, `packages/world/src/new-skills.ts` and `passives.ts`.

### What skills can do

- **Hits, heals and statuses:** damage over time, healing over time, stat changes, stun, stealth, and also **knockdown**, **freeze** (no turns; the next hit breaks it for +50%), **slow** and **root**, **blind**, **fear** (only runs away), **silence** (no spells), **taunt** (must attack the taunter), **shield** (absorbs damage), **thorns** (melee attackers take some back), **life steal**, **cleanse** (removes the harmful ones), **execute** (more damage on a weak target) and a **defense** stat (damage taken).
- **Movement:** push (with a knockdown when slammed into a wall or a unit), **pull/hook**, **charge** (a straight run, then the hit), **leap** (jump beside the target, hit around), **blink** (to the safest tile in reach), **swap** places, dash and step-beside teleports.
- **Shapes:** a single target, an area around a target or a tile, a **cone**, a **line** (everyone in a row) or a **ring** around the caster.
- **Ground that stays** for a few rounds: burning, poison cloud, ice (slow, chilled), water (wet), holy ground (heals allies, burns enemies), vines (root enemies), smoke (blinds enemies), hidden traps. A unit gets it when it walks in and at the end of its turn on it; the AI avoids harmful ground when it can. **Combos:** fire on poison explodes, fire on ice leaves water, water puts out fire, wet and chilled freeze, lightning stuns the wet and runs through the water they stand in.
- **Corpses:** a dead unit (not a summon) leaves a corpse for 3 rounds; Corpse Explosion blows one up.
- **Summons:** imp, skeletons, Voidwalker (taunts), Infernal (2x2, lands with fire and a stun), skeleton archers and the Risen (several per cast), Totem of Wrath (does not move). Death Pact makes them stronger. A summon takes shares of its caster's best attribute (a necromancer's Intelligence makes its skeletons).
- **Forms:** the druid's Bear (more health, less damage taken, swipes that hit beside the target) and Wolf (faster, bites that bleed). One at a time; the picture changes (see `docs/art/enemy_art.md`).
- **Balance:** `pnpm --filter @game/world balance:skills` shows what one hero deals and heals with each skill it knows; `balance:levels` plays whole parties against the encounters.

## Presentation

- Pixel art. Characters and monsters use just a few sprites with no animation: idle, in combat, death, and a few others.
- Movement is a "South Park" style slide: the sprite swings from one square to the next instead of animating.
- Attacks use visual effects: a sword slash on the enemy, a fireball that flies from the caster to the enemy and explodes.

## Characters and items

### Races and classes

- Races: Human, Elf, Dwarf and Orc (more later).
- Classes: Warrior, Barbarian, Paladin, Mage, Necromancer, Priest, Ranger, Rogue and Druid (more later).

### Attributes and equipment

A character has attributes, equipment, skills and a combat AI. Every hero of every class and race follows the same rules (classes differ only by their skills; race passives come later):

- **Attributes** start at **1** for everyone, and the whole value counts. Each level gives **1 point** to place (up to **100** in one attribute, not counting gear; auto-spend follows the class's usual pattern). Gear adds to the totals.
  - **Strength:** +1% damage per point with sword, axe, mace and hammer.
  - **Dexterity:** +1% damage per point with bow and dagger.
  - **Intelligence:** +1% damage per point for spells, a staff's attack and healing.
  - **Vitality:** +1% health per point.
  - **Energy:** each point regenerates 0.5% of max mana at the end of every round.
- **Health:** 100 at level 1 plus **20 per level**, times the Vitality bonus (a new hero has 101).
- **Damage by level:** every level above 1 adds **+1 physical** damage to each weapon hit and **+1 magical** damage to a spell's base (and to healing), before the percent bonuses and the skill's power. A weapon of 10 to 15 hits for 11 to 16 at level 2.
- **Mana:** 100 for every hero (gear can add more); it does not grow with level. Every round a hero gets back 4% of its max mana plus 0.5% per Energy point. Skills cost by their row in the tree: rows 1-3 4 to 8, rows 4-8 10 to 20, rows 9-13 20 to 30, rows 14-17 30 to 50 (areas, summons, ground and strong ones at the top of their band). Monsters and summons have no mana: their skills are paced by cooldowns.
- **Fixed for every hero:** evasion 5%, critical chance 5%, move 3, initiative 10, no resistances (gear and statuses change them). A hit lands with 100% minus the target's evasion (between 5% and 95%).
- Monsters keep their own older stat tables.

### Bags

- The party has a shared bag of 40 slots. Items can be sold in cities.
- Nothing is thrown away automatically. When the bag is full the party simply stops picking up loot (a "bag full" line appears in the feed), so players must discard, sell in a city, or use the carrier pet.
- Any player can mark an item as a favorite so it cannot be sold, discarded or lost on defeat.
- Gold belongs to each character. Battle, quest and sale money is shared evenly among them.

### Choosing a hero in the management screens

- Nobody is selected when a screen opens. Click a hero's portrait (or, in the Inventory, the picture in the middle of its gear) to select it; click the selected hero again to unselect. The Attributes and AI tabs show everybody; the selection carries over between tabs.
- With nobody selected, double or right click on a bag item does nothing and the item card has no "Equip" button; drag the item onto a slot instead.
- A hero that dual wields (two one-handed weapons) can swap them by dragging one onto the other hand's slot. Only two one-handed weapons swap; a two-handed weapon or a shield does not.
- Each character panel shows the party level next to its race and class.
- Each player also has a personal bag of 5 slots (see Parties).

---

# Development

See [PLAN.md](PLAN.md) for the architecture and milestones, and `docs/art/` for the sprite and tile prompts.

## Requirements
- Node.js 24+ (the server runs TypeScript directly, no build step)
- pnpm (`npm install -g pnpm`)
- Docker Desktop (for Postgres)

## First-time setup
```bash
pnpm install
```

```bash
cp .env.example .env
```

## Everyday commands
Start / stop the database (Postgres 17, plus a separate `game_test` database for tests):
```bash
pnpm db:up
```

```bash
pnpm db:down
```

Run the API (applies pending migrations on start, listens on port 3000):
```bash
pnpm --filter @game/server dev
```

Apply migrations only:
```bash
pnpm --filter @game/server migrate
```

Create a beta invite code (arguments: uses, days valid, optional custom code):
```bash
pnpm --filter @game/server invite:create 5 30
```

Checks (the same ones CI runs; tests need the database up):
```bash
pnpm typecheck
```

```bash
pnpm lint
```

```bash
pnpm test
```

```bash
pnpm format
```

## Combat engine
Run one sample fight and print the readable log (change the seed to get a different fight):
```bash
pnpm --filter @game/engine simulate --seed 1
```

Print the raw JSON event log instead (this is what gets stored as a replay):
```bash
pnpm --filter @game/engine simulate --seed 1 --json
```

Balance simulator: run N fights and print win rate, average rounds and survivors:
```bash
pnpm --filter @game/engine balance --fights 2000
```

## World simulation (idle loop)
`packages/world` is the pure game simulation: hex map, starter world (2 regions, 2 cities, 3 dungeons), party state machine (travel, hunt, rest, dungeons, defeat), XP and loot. The server's scheduler calls it for every party whose activity has finished.

Play a party through time and print its feed (a 12 hour absence by default; `--order` sends it to a place):
```bash
pnpm --filter @game/world simulate --hours 12 --order goblin_warren
```

Balance report: many parties over 48 hours, win and defeat rate by party level, level reached after 6/12/24/48h:
```bash
pnpm --filter @game/world balance --parties 40 --hours 48
```

Watch it run for real: set `TIME_SCALE=60` in `.env` (dev only, one tick per second instead of per minute), start the database and the API (`pnpm --filter @game/server dev`), then use the API below. The server refuses `TIME_SCALE` other than 1 in production.

API (needs the login cookie from `/auth/login`, except `/world`):
- `GET /world` map, zones and sites
- `GET /parties` your 2 save slots (each empty or `{id, name, level, members}`)
- `POST /parties` create a save `{name, slot?, members:[{name, race, cls}]}` (4 or 5 members; 409 `slot_taken` / `slots_full`)
- `DELETE /parties/:id` delete a save and all its data (204; owner only)
- `GET /parties/:id` status, members, bag, quests, destination, hunting area
- `GET /parties/:id/feed` events since you last watched (`?after=` to choose), `POST /parties/:id/feed/seen {upTo}`
- `GET /parties/:id/replays`, `GET /replays/:id` stored fight logs (last 100 plus 20 pinned boss/defeat/epic fights)
- `PUT /parties/:id/destination {siteId}`, `DELETE /parties/:id/destination` send the party to a city or dungeon
- `PUT /parties/:id/hunt {tiles}` (1-10 touching hexes), `DELETE /parties/:id/hunt` set or clear the hunting area
- Management (every call answers with the fresh party): `POST /parties/:id/equip`, `/unequip`, `/items/:itemId/favorite`, `DELETE /items/:itemId`, `POST /members/:memberId/allocate`, `/auto-alloc`, `/reset-points`, `PUT /members/:memberId/ai`, `POST /members/:memberId/ai/reset`
- Quests: `GET /parties/:id/quests` (all quests with status, objectives, progress and rewards), `POST /parties/:id/quests/:questId/accept` (in the giver city), `POST /parties/:id/quests/:questId/enabled {enabled}`, `POST /parties/:id/quests/handin` (in a city), `DELETE /parties/:id/quests/:questId`; `POST /parties/:id/pet/send` takes `questIds`
- City (only while the party is in one): `GET /parties/:id/city`, `POST /parties/:id/city/sell`, `/city/buy`, `/city/teleport`, `POST /parties/:id/town/leave`
- `GET /content/skills` skill definitions (public)

## Playing it (web app)
The web app talks to the API through the same origin: the Vite dev server forwards `/api/*` to the API on port 3000, so the login cookie just works. In production a reverse proxy (Caddy) does the same mapping.

To play locally, start the database, then the API, then the web app (three terminals, or background them):
```bash
pnpm db:up
```

```bash
pnpm --filter @game/server dev
```

```bash
pnpm --filter @game/web dev
```

### Sharing a test over the internet (Cloudflare quick tunnel)

Serve the built game from the API so only one port is exposed (no Vite dev server):

```bash
pnpm --filter @game/web build
# .env: WEB_DIST=../web/dist, COOKIE_SECURE=true, ALLOWED_ORIGIN=<the tunnel address>
cd apps/server && pnpm start
cloudflared tunnel --url http://127.0.0.1:3000
```

The tunnel prints a new `https://....trycloudflare.com` address each time; put it in `ALLOWED_ORIGIN` and restart the API (state-changing requests from any other origin are refused). Sign-up still needs an invite code. This runs only while your PC does; for anything lasting, use a real server.

Open http://127.0.0.1:5173. Create an invite code first (see above), then **Create account** with it, choose **Play Solo**, start a New Game in a slot (4 or 5 adventurers), and watch the hex map. Set `TIME_SCALE=60` in `.env` to see things happen in seconds instead of minutes.

What you get:
- **Return slideshow:** whenever you come back, the fights and events since your last visit play one at a time (skip this / skip all). Long absences roll routine victories into summaries and keep the notable fights (bosses, defeats, rare loot, anyone falling). What you watched or skipped is remembered on the server, so it works across devices.
- **Party screen:** the hex world map (pan and zoom, tap a place to send the party there, tap touching hexes to pick a hunting area), what the party is doing and when it finishes, members' health, the bag, the destination and hunting area, and a list of stored replays to rewatch.
- **Manage party menu** (button on the party screen):
  - **Attributes:** every hero side by side, one column each (portraits on top select and scroll to a hero), with squares that line up across the party: the worn gear and level, main info (health, mana, weapon damage with the level gain), the five attributes (and + buttons to place points, auto-spend, reset), combat info (evasion, critical chance, initiative, move, accuracy bonus, mana per round), class skill levels ordered by name, and resistances in one list (Physical and Magic). Hover or tap any number or label for a card that explains it: where it comes from (base, level gains, points, gear) and what it does.
  - **Skill trees and class books** (rows, phase 1 of the spellbook rebuild; the tab itself is not rebuilt yet): every class has a tree in rows of 1 to 3 skills. Row 1 asks for no class skill level, every next row asks for 5 more (row 2 is 5, row 3 is 10...). A hero starts with row 1 of its own class. Reading a class book (bought in any city, 11 of them always on sale, never dropped by monsters) teaches row 1 of that class to any hero; from then on the later skills of that tree are learned by themselves when their requirements are met (the class level of the row, plus skills at a level where an arrow in the tree says so). Saved single-skill books turn into the book of the skill's class. Books are read in the Inventory tab, not in the Spellbook: open the book's card and press `Read: <hero>` (one button per hero you control, or only the selected hero's), or drag the book onto a hero's picture (the portraits on top and the figure in the middle light up green). A hero that already knows the whole first row cannot read it again; the message says so. The green line above the panels says what the hero learned.
  - **Spellbook** (new layout, like the Attributes tab): portraits on top, then one column per hero with its gear, a skill box of a fixed size and the skill tree box. The skill box has the **active skills** on top (six boxes, a locked seventh that opens at level 30 and a locked eighth at level 60) and the **available skills** below as icons like the active ones (four to a row), by class, in a list twice as tall as it first was (only classes the hero has a skill of; passive skills are not listed), which is the only part that scrolls. Hover an icon for its card. Click an available skill to carry it into the first free box (carried ones are dimmed) (nothing happens when all are full), click an active skill to put it away, or drag either way. Putting a skill away is always allowed and removes the AI rows that use it. Every box, skill and heading has a hover card; skills get a card styled like an item card (icon, name, level bar, a description of what the skill does and what its buff or effect changes, the damage or healing range it deals now, type, range, mana, cooldown, power split into skill level and class level, what the next level gives, and what it still needs). The mouse wheel scrolls the menu from anywhere on the screen, not only over the centre. The list view and the books list are gone (books are read in the Inventory).
  - **Skill tree box** (Diablo 2 style): the tree of one class in rows of up to three skills, one row for every 5 class skill levels (the number at the left of a row is the class level it opens at). Arrows join a skill to the skill it needs; a small number on an arrow is the level of that skill that is asked for, and the arrow lights up when it is met. A skill that only asks for the class level has no arrow. There is no text: icons show two letters (or the level once learned) until the real icons exist, passive masteries are diamonds, learned skills are lit, carried ones have a white ring, and skills whose row is not open yet are dim. Hover an icon for its card (name, level, requirements, what it does, what the next level gives). A hero with more than one open tree has arrows at the top (highest class level first) to change tree, and none with only one; the class name and its level out of 100 are in the middle. Trees are learned by reading the class book in the Inventory; later skills are learned on their own.
  - **AI** (between the Spellbook and the Quests): the portrait strip, a row with each hero and its gear, then one AI box per hero. A row is one line: number, On/Off, skill icon (hover for its card), target (Self, Ally, Enemy, Ground) and its conditions (the first two, "+N" for more; hover lists all; "if possible" ones are dashed). Rows run top to bottom and the hero does the first one that can be done; if none can, it does nothing (no hidden fallback). **Edit** on a hero's box hides the other boxes and opens it wide: each row has Edit (opens its editor, several at once; V saves that row, X cancels), arrows to reorder and delete; "+ Row" (below the last row) adds one (up to 20), "Set default AI" rebuilds the list from the carried skills (attacks on the closest enemy, ending with the weapon attack), "Auto-add" decides whether carrying a skill adds a row for it (just above the last weapon attack row; on by default) and "Cancel" (asks first) puts the list back as it was when Edit was pressed. The AI can only use carried (active) skills, the weapon attack and wait. The row editor picks the skill from icons (hover shows the Spellbook card; Weapon attack shows the weapon damage; Wait; changing it clears the rest), the target in a dropdown (locked when there is one; Ground aims at a tile and fits area skills), up to 5 conditions (Required: the row is used only when true; "If possible": ranks the targets in list order and is ignored when nothing matches; some take a value such as HP %, a distance or a status) and one optional move before and one after (close in, close in on the enemy with the least HP, keep a range, as far as the skill reaches, get away, step back from adjacent enemies, hold) with the "Ignore free hits" switch (off: avoid paths that give enemies a free hit). Edit mode shows each row's moves too. A hero walks only as far as the row needs to reach its target: stepping back is a move the player writes (monsters still look for a safe tile). Rows are checked on the server. Monsters use the same engine with their data mapped to rows.
  - **Formation** (in the AI tab): the **Formation** button on the right of the portraits swaps the heroes' gear row for the formation (the button then reads **Gear**; remembered in the browser). It is where the heroes start a fight: 2 columns by 5 rows at the party's edge of the battlefield, the back column on the left and the front one on the right, facing the enemies. Drag a hero to another tile (onto another hero: they swap), or click a hero and then a tile; it is saved at once, and any player of the party may change it. **Reset** puts everyone back in the front column in party order, which is also where a party starts (fights then play exactly as they did before formations). In a fight the front column stands one tile in from the edge and the back column on the edge, so enemies reach the front first. The hero list of a replay says front or back in each hero's tooltip.
  - **Caravan** (in the Inventory; there is no Caravan tab): the **Caravan** button on the right of the portraits swaps the hero cards for the caravan (the button then reads **Heroes**; the choice is remembered in the browser). The shared bag stays below. Four slots, Mount, Carrier, Bag and Tent, each an item square beside a picture of what is worn, with its tier and what it does. Drag an accessory from the shared bag onto its own slot (dropping on a filled slot swaps them), or open its card and press **Equip in caravan**; drag it back to the bag, or press **Take off**, to unequip it. Double click does either. The carrier cannot be taken off while it is out or holds goods; its trip ("Out to Silverford, back in 2 min") shows under its slot and a blue dot on the Caravan button means it is out. Item cards of accessories say what they do at their tier. Pictures come from `apps/web/public/sprites/caravan/<kind>_<tier>.png` (kind is mount, pet, bag or tent; tier 1 to 5), else the nearest lower tier, else `<kind>.png`, else an outline (see `docs/art/caravan_art.md`).
  - **Party:** every member's stats and gear side by side.
  - **Bag:** the shared 40-slot bag, favorite stars, equip for any member, discard.
  - **Cities** (replaces the Quests and City tabs): on the left every city of the world, A to Z, with a Here tag where the party is, the number of quests it offers, and a teleport button with its price from where the party is (only visited cities; it works only while the party waits in a city, otherwise it is greyed out with the reason on hover). Unvisited cities are dimmed. Leave town sits on top while the party waits in town. On the right: **Taken** (n/5), one line per quest: on/off, name (hover: description and objectives), a progress bar, the reward, the city that gave it and × to abandon (asks first); finished ones say Done and a Hand in button appears in a city. Under it the board of the selected city: available quests with Take (only in that city), locked ones dimmed with what they need, and Completed (n) folded. On a phone the city list is a dropdown with the teleport button under it.
- **Replay lab:** a developer tool that runs any seed of the sample fight, or loads a log made with `simulate --json`, without needing the API.

Replay controls: play/pause, 1x/2x/4x, previous/next turn, scrub bar, End. Camera: drag to pan, mouse wheel or pinch or the +/- buttons to zoom (whole-number steps), Fit to see the whole arena. Tap a unit to see its HP and statuses.

Battle window extras: the **Full screen** button (top right) fills the screen with the battle and the controls (on browsers without full screen, such as iPhone Safari, it fills the window instead); Esc or the same button exits. The **enemy list** on the right shows the strongest enemies first (level, then max HP) and as many as fit the height; "+N more" adds columns until everyone shows, "Less" folds it back. Defeated enemies go to the bottom, greyed. Summoned units (skeletons and so on) disappear from the lists and the battle when they die.

**Unit cards:** the bars in both side lists show health and mana as percents. Click a hero (left list) or an enemy (right list, or the unit on the map) to open its card: a hero card bottom left, an enemy card bottom right (one of each can be open; clicking empty map closes both). A card shows name, level, health and mana numbers and, above it, small icons for active statuses (hover or tap one for its name and effect). A hero card also shows the hero's carried skills as icons to its right: a skill on cooldown is darkened with the rounds left over it, and hovering or tapping a skill shows its details. The skill list and cooldowns come from the fight log (an optional `skills` list on each unit in the `start` event), so fights recorded before this change show no skill row.

Sprites: units are drawn as placeholders until a PNG with the sprite's name exists in `apps/web/public/sprites/` (for example `human_warrior.png`, `goblin.png`; the names come from each unit's `sprite` field). A 32x32 image facing south-east is expected, the west-facing version is the same image flipped.

Build for production:
```bash
pnpm --filter @game/web build
```

## Deploying to Lightsail

The game runs on an AWS Lightsail Ubuntu 24.04 server (512 MB, static IP) at `https://lotusoregano.duckdns.org`. Caddy handles HTTPS and forwards to the API on port 3000, which also serves the built web app. Postgres 16 runs on the same machine (localhost only), and a 2 GB swap file helps with the small memory.

**Deploy a new version** (from Git Bash in the project folder; first time, copy `deploy.config.example` to `deploy.config`):
```bash
scripts/deploy.sh                 # type check, build, upload, install, switch, restart, health check
scripts/deploy.sh --skip-checks   # same without the type check
scripts/deploy.sh --rollback      # go back to the previous release
```
A deploy opens several SSH connections in a row; if SSH then times out, the firewall's rate limit is blocking you for a minute or two (stop retrying and wait). The script keeps the last 5 releases in `/opt/lotus/releases`; `/opt/lotus/current` points to the live one. If the new release does not answer `/health`, it switches back by itself.

**On the server** (`ssh -i ~/.ssh/rafael-lobo-key.pem ubuntu@54.232.41.126`):
```bash
sudo journalctl -u lotus -f                 # live game logs
sudo systemctl restart lotus                # restart the game
sudo systemctl status lotus caddy postgresql
sudo -u lotus nano /opt/lotus/.env          # settings (then restart lotus)
sudo -u lotus bash -c 'cd /opt/lotus/current/apps/server && node --env-file=/opt/lotus/.env src/scripts/create-invite.ts 5 30'   # invite code: 5 uses, 30 days
```

**Settings** live only in `/opt/lotus/.env` (never in git, never uploaded by the deploy). It currently has `NODE_ENV=development` because the server refuses `TIME_SCALE` other than 1 in production mode, plus `COOKIE_SECURE=true`, `ALLOWED_ORIGIN=https://lotusoregano.duckdns.org` and `WEB_DIST`. To go to real speed, set `NODE_ENV=production`, delete the `TIME_SCALE` line and restart. `TIME_SCALE=10` means 10 times faster than real time.

**Backups:** a nightly dump (03:17 server time) goes to `/var/backups/lotus/`, kept 7 days. Run one by hand with `sudo -u postgres /usr/local/bin/lotus-backup`. To restore:
```bash
sudo systemctl stop lotus
sudo -u postgres dropdb game && sudo -u postgres createdb -O game game
sudo gunzip -c /var/backups/lotus/game-YYYYMMDD-HHMMSS.sql.gz | sudo -u postgres psql game
sudo systemctl start lotus
```
Also take Lightsail snapshots (instance page, Snapshots) before big changes. To move to a bigger plan, snapshot, then create a new instance from the snapshot and move the static IP.

**Security:** SSH accepts the key only (no passwords, no root) and is rate-limited by the firewall, fail2ban bans addresses that keep failing SSH logins (1 hour), the firewall allows only 22, 80 and 443, the game listens on 127.0.0.1 only (`HOST` in the server `.env`), Postgres is localhost-only, Caddy adds security headers (HSTS, no framing, no sniffing), caps request bodies at 256 KB and times out slow clients, the API limits each address to 600 requests a minute and logins to 10 a minute, and security updates install by themselves. A small server cannot absorb a large flood of traffic; if that ever matters, put a free Cloudflare proxy in front (needs your own domain, DuckDNS names cannot use it). Keep the `.pem` out of the project (it is git-ignored) and back it up somewhere safe.

## Project layout
```
apps/server/      Fastify API, migrations (src/db/migrations), tests
packages/shared/  zod schemas and types shared by server and client
packages/engine/  deterministic combat engine (pure TypeScript, no I/O), CLI simulator
packages/world/   world map, party simulation, progression and loot (pure, deterministic)
apps/web/         Svelte + PixiJS client: replay viewer, return slideshow
docs/art/         AI prompts for character and tile sprites
assets/raw/       original generated sprites (characters, monsters, tiles, vfx, ui)
infra/            database init scripts
```

## Notes
- `TIME_SCALE` in `.env` speeds up game time for development only (60 = one tick per second). The server refuses to start with it in production.
- Health check: `GET http://localhost:3000/health`.





