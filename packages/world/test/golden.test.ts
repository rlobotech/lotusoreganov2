import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { advance, createParty, defaultConfig } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';

/**
 * Six hours of play for eight parties of mixed classes (summoners, a rogue with Dash, casters...),
 * hashed: the events and every fight log. The hashes were taken before units could be bigger than a
 * tile, so a change that alters how single-tile fights play out shows up here. (The engine version
 * and the units’ skill lists inside the logs are left out: they are allowed to change.) All eight values changed when the party began to meet enemies on the way (quests rebuild, phase 1): travel now has fights, so the logs differ; the engine fights themselves were checked unchanged before that (and, earlier, two values moved because the Warrior got Stand Firm). Three values moved when air and poison became damage types (the poison status, Poison Dart, loot and resistances), and again when rare and epic drops began to roll a special effect (the loot rolls draw one more number, and worn effects change fights). All eight values changed again when heroes moved to the new attribute model (10 in every attribute, percent bonuses, 110 starting health, evasion-based hits) and again when heroes got flat gains per level (+20 health, +1 physical, +1 magical) and monster power was retuned, and again when summons of heroes got their own power knob (six of the eight parties have summoners); fights of monsters alone are unchanged (see the engine golden test). If a change of the rules is meant to alter
 * the fights, run the test, check the new values by eye and replace them.
 */
const GOLDEN = [
  '90405234edef:10',
  '3ec34e9854a0:10',
  'c59817e8b447:6',
  '6bd3709636b0:14',
  '3fabf289c3c8:9',
  '3d834b84d9a7:7',
  '35f1bfb0a315:11',
  '82666f12c107:9',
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
