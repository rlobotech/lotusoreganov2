import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { advance, createParty, defaultConfig } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';

/**
 * Six hours of play for eight parties of mixed classes (summoners, a rogue with Dash, casters...),
 * hashed: the events and every fight log. The hashes were taken before units could be bigger than a
 * tile, so a change that alters how single-tile fights play out shows up here. (The engine version
 * and the units’ skill lists inside the logs are left out: they are allowed to change.) All eight values changed when the party began to meet enemies on the way (quests rebuild, phase 1): travel now has fights, so the logs differ; the engine fights themselves were checked unchanged before that (and, earlier, two values moved because the Warrior got Stand Firm). Three values moved when air and poison became damage types (the poison status, Poison Dart, loot and resistances), and again when rare and epic drops began to roll a special effect (the loot rolls draw one more number, and worn effects change fights). All eight values changed again when heroes moved to the new attribute model (10 in every attribute, percent bonuses, 110 starting health, evasion-based hits) and again when heroes got flat gains per level (+20 health, +1 physical, +1 magical) and monster power was retuned, and again when summons of heroes got their own power knob (six of the eight parties have summoners); and again when the skill trees became rows (heroes start with row 1 of their tree only, class books replace skill books and monsters no longer drop books); and again when the AI became rows (a unit that wanted to heal itself walked away first and then healed from the old spot; it now heals in place); and again when heroes moved to the default gambit AI (a row for every active skill; saved heroes start over with it); and again when the AI used only carried skills and heroes stopped stepping back before a ranged skill unless a row says so (heroes walk to the nearest tile that reaches); and three values again when the Warlock, Necromancer, Shaman and Druid got their new skills (Bone Spear, Curse of Weakness and the like are learned early and carried); and all eight when a cooldown of N began to skip the user's next N turns and every skill but the plain attacks got at least 1 (fights last longer, so fewer fit in the six hours); and all eight when attributes began at 1 and the first monsters were eased to match; and all eight when mana costs went up by tree row and monsters lost their mana; and all eight when every monster got its own AI rows (and monsters stopped needing the weapon a skill names); and all eight in the balance pass (monsters by level, stronger damage spells, summons from the caster's best attribute); and all eight when wild monsters began to take their level from the level zone they live in (a random level in its band) instead of the party's level; fights of monsters alone are unchanged but for the self-heal change (see the engine golden test). If a change of the rules is meant to alter
 * the fights, run the test, check the new values by eye and replace them.
 */
const GOLDEN = [
  'b18a53626951:13',
  '7caf110dc4e8:13',
  '30033cf6f71e:13',
  'b19af701b134:16',
  '7001bc448c49:12',
  '6e951068fb04:15',
  'b5a2aa89e726:11',
  'ba927b0713da:12',
];

const classes = [
  'warlock',
  'necromancer',
  'rogue',
  'shaman',
  'warrior',
  'priest',
  'mage',
  'ranger',
  'barbarian',
  'paladin',
  'druid',
] as const;

describe('long runs of single-tile fights', () => {
  it('play out exactly as they did before big units existed', () => {
    const cfg = { ...defaultConfig(60_000), maxSteps: 3000 };
    const now: string[] = [];
    for (let seed = 1; seed <= 8; seed++) {
      const p = createParty({
        id: 'p',
        name: 'T',
        seed,
        now: 0,
        world: W,
        members: [0, 1, 2, 3].map((i) => ({
          name: `M${i}`,
          race: 'human' as const,
          cls: classes[(seed + i * 3) % classes.length]!,
        })),
      });
      p.activity = { kind: 'start' } as never;
      p.nextAt = 0;
      const r = advance(p, 6 * 3600_000, W, cfg);
      const logs = r.replays.map((x) =>
        x.events.map((e) =>
          e.t === 'start'
            ? { ...e, engineVersion: '', units: e.units.map(({ skills: _skills, ...u }) => u) }
            : e,
        ),
      );
      const text = JSON.stringify([r.events, logs]);
      now.push(`${createHash('sha1').update(text).digest('hex').slice(0, 12)}:${r.replays.length}`);
    }
    expect(now).toEqual(GOLDEN);
  });
});
