import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { advance, createParty, defaultConfig } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';

/**
 * Six hours of play for eight parties of mixed classes (summoners, a rogue with Dash, casters...),
 * hashed: the events and every fight log. The hashes were taken before units could be bigger than a
 * tile, so a change that alters how single-tile fights play out shows up here. (The engine version
 * inside the logs is left out: it is allowed to change.) Two of the values (seeds 3 and 8) changed when the Warrior got the new skill Stand Firm (warriors learn it, and the book pool grew), checked by running the old engine rules against the old content. If a change of the rules is meant to alter
 * the fights, run the test, check the new values by eye and replace them.
 */
const GOLDEN = [
  '081cf6a8e3ea:9',
  '64372baac95e:8',
  'f65d7e9ea50d:6',
  'eaae887b7d39:10',
  '09433578c92d:10',
  'c999893a4d83:4',
  '400fe7c859bb:11',
  '5b4ddba277e1:8',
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
        x.events.map((e) => (e.t === 'start' ? { ...e, engineVersion: '' } : e)),
      );
      const text = JSON.stringify([r.events, logs]);
      now.push(`${createHash('sha1').update(text).digest('hex').slice(0, 12)}:${r.replays.length}`);
    }
    expect(now).toEqual(GOLDEN);
  });
});
