import { createRng } from '@game/engine';
import { describe, expect, it } from 'vitest';
import { formatFeedEvent } from '../src/format.ts';
import {
  advance,
  createParty,
  defaultConfig,
  DIFFICULTY,
  nextDifficulty,
  scaledCount,
} from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';

function party(seed = 3) {
  return createParty({
    id: 'p',
    name: 'P',
    seed,
    now: 0,
    world: W,
    members: [
      { name: 'A', race: 'human', cls: 'warrior' },
      { name: 'B', race: 'elf', cls: 'priest' },
      { name: 'C', race: 'elf', cls: 'mage' },
      { name: 'D', race: 'human', cls: 'rogue' },
    ],
  });
}

describe('region difficulty', () => {
  it('wins add 0.05 up to x2.0, losses take 0.10 down to x0.7', () => {
    expect(nextDifficulty(1, 'victory')).toBe(1.05);
    expect(nextDifficulty(1, 'defeat')).toBe(0.9);
    let d = 1;
    for (let i = 0; i < 40; i++) d = nextDifficulty(d, 'victory');
    expect(d).toBe(DIFFICULTY.max);
    for (let i = 0; i < 40; i++) d = nextDifficulty(d, 'defeat');
    expect(d).toBe(DIFFICULTY.min);
    // Twenty wins are exactly x2.0: the steps never drift.
    d = 1;
    for (let i = 0; i < 20; i++) d = nextDifficulty(d, 'victory');
    expect(d).toBe(2);
  });

  it('scales how many monsters a spawn brings', () => {
    const rng = createRng(1);
    expect(scaledCount(3, 1, rng)).toBe(3);
    expect(scaledCount(3, 2, rng)).toBe(6);
    expect(scaledCount(1, 0.7, rng)).toBe(1);
    // x1.5 on a pack of 3 gives 4 or 5, about half each.
    const counts = Array.from({ length: 400 }, () => scaledCount(3, 1.5, rng));
    expect(new Set(counts)).toEqual(new Set([4, 5]));
    const fives = counts.filter((c) => c === 5).length;
    expect(fives).toBeGreaterThan(150);
    expect(fives).toBeLessThan(250);
    // x0.7 on a pack of 3 gives 2 or 3.
    expect(new Set(Array.from({ length: 200 }, () => scaledCount(3, 0.7, rng)))).toEqual(
      new Set([2, 3]),
    );
  });

  it('rises with wins in wild fights and brings more monsters', () => {
    const p = party();
    const r = advance(p, 6 * 3600_000, W, { ...defaultConfig(0), maxSteps: 300 });
    const fights = r.events.filter((e) => e.kind === 'fight');
    const wins = fights.filter((e) => e.payload.outcome === 'victory').length;
    const losses = fights.filter((e) => e.payload.outcome === 'defeat').length;
    expect(wins).toBeGreaterThan(5);
    const expected = Math.min(2, Math.max(0.7, 1 + 0.05 * wins - 0.1 * losses));
    // No region change in the first hours: every result counts.
    if (!r.events.some((e) => e.kind === 'difficulty_reset')) {
      expect(r.party.difficulty).toBeCloseTo(expected, 5);
    }
    expect(fights.at(-1)!.payload.difficulty).toBe(r.party.difficulty);
  });

  it('goes back to x1.0 on entering another region, with a line in the feed', () => {
    const p = party();
    p.difficulty = 1.6;
    p.difficultyRegion = 'east_moors';
    p.nextAt = 0;
    // One step: the party wakes up in Greenwood with a difficulty earned in the East Moors.
    const r = advance(p, 0, W, { ...defaultConfig(0), jitterMs: 0, maxSteps: 1 });
    const reset = r.events.find((e) => e.kind === 'difficulty_reset');
    expect(reset).toBeDefined();
    expect(formatFeedEvent(reset!)).toContain('x1.0');
    expect(formatFeedEvent(reset!)).toContain('x1.60');
    expect(r.party.difficultyRegion).toBe('greenwood');
    expect(r.party.difficulty).toBe(1);
  });

  it('a new party starts at x1.0 in its first region without a reset line', () => {
    const r = advance(party(), 0, W, defaultConfig(0));
    expect(r.events.some((e) => e.kind === 'difficulty_reset')).toBe(false);
    expect(r.party.difficultyRegion).toBe('greenwood');
  });
});
