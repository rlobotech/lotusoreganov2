import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { occupiedTiles, summonTile } from '../src/ai.ts';
import { runCombat } from '../src/combat.ts';
import { footprint, makeGrid, squareFits } from '../src/grid.ts';
import * as samples from '../src/samples.ts';
import { ENGINE_VERSION, type CombatEvent, type CombatInput, type UnitDef } from '../src/types.ts';
import { openArena, squaresOverTime, stateOf, unitDef } from './helpers.ts';

/** A hash of a log, without the engine version and the units' skill lists (both are allowed to change: they do not change how the fight plays). */
const hashOf = (events: CombatEvent[]): string =>
  createHash('sha1')
    .update(
      JSON.stringify(
        events.map((e) =>
          e.t === 'start'
            ? { ...e, engineVersion: '', units: e.units.map(({ skills: _skills, ...u }) => u) }
            : e,
        ),
      ),
    )
    .digest('hex')
    .slice(0, 12);

describe('fights of single tiles', () => {
  // The logs of thirty sample fights, first recorded before units could be bigger than a tile (a
  // fight where nobody is big must be played out exactly as it always was) and recorded again when
  // air and poison became damage types (the sample armor and poison changed), and again when a
  // cooldown of N began to skip the user's next N turns (one turn longer than before), and again
  // when monsters lost their mana (their skills cost nothing).
  const GOLDEN = [
    '50551a7af954,ee89c4dba06a,9f1ee7141234,9de701e3b5c1,a6f98d11089f,9925cf301a45,20856dc26373,fc44e99b14d5,98c1b95bf5ac,06eb5ef55ce2',
    'b4e3e112c21d,f74774318745,481df4b7858a,798b85185288,dbf02759f054,7ecb0a83b6af,2bc2732ee28f,93c0415c76a1,07a8c9789215,45125788c3b9',
    'f8bcf7866f6d,1818d82b66fa,b1173b0b8399,074c2f12a524,27afea0c77f3,06ca7181484d,75c85dcae621,0ab5ee8fb957,eaef0efc9e46,95d2b0ba6e2a',
  ]
    .join(',')
    .split(',');

  it('give the same logs as before the sizes existed', () => {
    const now = Array.from({ length: 30 }, (_, i) =>
      hashOf(runCombat(samples.input(i + 1)).events),
    );
    expect(now).toEqual(GOLDEN);
  });

  it('leave the size out of the log, and the engine version says what wrote it', () => {
    const [start] = runCombat(samples.input(1)).events;
    expect(start).toMatchObject({ t: 'start', engineVersion: ENGINE_VERSION });
    if (start!.t !== 'start') throw new Error('no start');
    for (const u of start.units) expect('size' in u).toBe(false);
  });
});

function hugeInput(seed: number, size = 2): CombatInput {
  const base = samples.input(seed);
  // The first enemy is a huge one.
  const first = base.units.findIndex((u) => u.team === 'enemy');
  const units = base.units.map((u, i): UnitDef => (i === first ? { ...u, size } : u));
  return { ...base, units };
}

describe('a fight with a huge enemy', () => {
  const grid = makeGrid(samples.arena);

  it('runs to the end, and no two squares ever overlap, hit a pillar or leave the arena', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { events, outcome } = runCombat(hugeInput(seed));
      expect(events[events.length - 1]!.t, `seed ${seed}`).toBe('end');
      expect(['victory', 'defeat', 'draw']).toContain(outcome);
      for (const units of squaresOverTime(events)) {
        const seen = new Set<number>();
        for (const u of units) {
          for (const t of footprint(u)) {
            const i = t.y * grid.width + t.x;
            expect(
              t.x >= 0 && t.y >= 0 && t.x < grid.width && t.y < grid.height,
              `seed ${seed}`,
            ).toBe(true);
            expect(grid.blocked[i], `seed ${seed}: pillar at ${t.x},${t.y}`).toBe(0);
            expect(seen.has(i), `seed ${seed}: overlap at ${t.x},${t.y}`).toBe(false);
            seen.add(i);
          }
        }
      }
    }
  });

  it('logs the size of the huge unit and only of it', () => {
    const [start] = runCombat(hugeInput(3)).events;
    if (start!.t !== 'start') throw new Error('no start');
    const sized = start.units.filter((u) => u.size !== undefined);
    expect(sized).toHaveLength(1);
    expect(sized[0]!.size).toBe(2);
  });

  it('is deterministic', () => {
    expect(hashOf(runCombat(hugeInput(5)).events)).toBe(hashOf(runCombat(hugeInput(5)).events));
  });
});

describe('where big units start', () => {
  const arena = openArena(12, 8);
  const mk = (defs: UnitDef[]): CombatInput => ({
    seed: 1,
    arena,
    units: defs,
    skills: samples.skills,
  });
  const attack = { skill: 'attack' };
  const unit = (id: string, team: 'party' | 'enemy', size?: number) =>
    unitDef(id, team, ['attack'], [attack], size === undefined ? {} : { size });
  const startOf = (input: CombatInput) => {
    const [e] = runCombat(input).events;
    if (e!.t !== 'start') throw new Error('no start');
    return e.units;
  };

  it('puts a huge enemy at the edge of its side, in the middle rows, and the others around it', () => {
    const units = startOf(
      mk([
        unit('h1', 'party'),
        unit('b', 'enemy', 2),
        unit('e1', 'enemy'),
        unit('e2', 'enemy'),
        unit('e3', 'enemy'),
      ]),
    );
    const big = units.find((u) => u.id === 'b')!;
    expect(big.x + 2).toBe(12); // touching the right edge
    expect(big.y).toBe(3); // 8 rows: rows 3-4 are the middle (the upper of the two middles)
    const tiles = new Set(
      units.flatMap((u) => footprint({ ...u, size: u.size ?? 1 })).map((t) => `${t.x},${t.y}`),
    );
    expect(tiles.size).toBe(2 * 2 + 4); // no overlap
    // The small enemies took the spawn tiles that were left.
    for (const u of units.filter((x) => x.id.startsWith('e'))) {
      expect(u.x).toBe(11);
      expect([3, 4]).not.toContain(u.y);
    }
  });

  it('places two huge units in turn, the first one given first', () => {
    const units = startOf(
      mk([unit('h1', 'party'), unit('b1', 'enemy', 2), unit('b2', 'enemy', 2)]),
    );
    const b1 = units.find((u) => u.id === 'b1')!;
    const b2 = units.find((u) => u.id === 'b2')!;
    expect(b1.x).toBe(10);
    expect(b2.x).toBe(10);
    expect(Math.abs(b1.y - b2.y)).toBeGreaterThanOrEqual(2);
  });

  it('puts a huge unit of the party on the left edge', () => {
    const units = startOf(mk([unit('p', 'party', 2), unit('e1', 'enemy')]));
    expect(units.find((u) => u.id === 'p')!.x).toBe(0);
  });

  it('fails clearly when a unit has no room or a bad size', () => {
    expect(() => runCombat(mk([unit('h1', 'party'), unit('b', 'enemy', 9)]))).toThrow(/no room/);
    expect(() => runCombat(mk([unit('h1', 'party'), unit('b', 'enemy', 0)]))).toThrow(/Bad size/);
    expect(() => runCombat(mk([unit('h1', 'party'), unit('b', 'enemy', 1.5)]))).toThrow(/Bad size/);
  });
});

describe('tiles taken by units', () => {
  const g = makeGrid(openArena(8, 8));

  it('count every tile of a big unit', () => {
    const big = stateOf(unitDef('b', 'enemy', ['attack'], [], { size: 2 }), 3, 3);
    const small = stateOf(unitDef('s', 'party', ['attack'], []), 0, 0);
    const taken = occupiedTiles(g, [big, small], null);
    expect([...taken].sort((a, b) => a - b)).toEqual([
      0,
      3 * 8 + 3,
      3 * 8 + 4,
      4 * 8 + 3,
      4 * 8 + 4,
    ]);
    expect(occupiedTiles(g, [big, small], big).has(3 * 8 + 3)).toBe(false);
    big.alive = false;
    expect(occupiedTiles(g, [big, small], null).size).toBe(1);
  });

  it('keep a summon beside the whole square of a big caster', () => {
    const big = stateOf(unitDef('b', 'enemy', ['attack'], [], { size: 2 }), 5, 3);
    const foe = stateOf(unitDef('p', 'party', ['attack'], []), 0, 3);
    const tile = summonTile(g, [big, foe], big)!;
    expect(tile).toBeDefined();
    const covers = footprint(big).some((t) => t.x === tile.x && t.y === tile.y);
    expect(covers).toBe(false);
    expect(
      Math.max(...[tile].map((t) => Math.max(Math.abs(t.x - 5.5), Math.abs(t.y - 3.5)))),
    ).toBeLessThanOrEqual(2);
    // It lands on the side of the square that faces the enemy (the left side).
    expect(tile.x).toBe(4);
    expect(squareFits(g, tile.x, tile.y, 1, new Set())).toBe(true);
  });
});

describe('a huge enemy takes part in the fight', () => {
  it('walks up and hits in nearly every fight, and is hit in return', () => {
    let attacked = 0;
    let wasHit = 0;
    const seeds = 30;
    for (let seed = 1; seed <= seeds; seed++) {
      const input = hugeInput(seed);
      const bossId = input.units.find((u) => u.size === 2)!.id;
      const { events } = runCombat(input);
      if (events.some((e) => e.t === 'damage' && e.source === bossId)) attacked++;
      if (events.some((e) => e.t === 'damage' && e.target === bossId)) wasHit++;
    }
    expect(attacked).toBeGreaterThanOrEqual(seeds - 3);
    expect(wasHit).toBeGreaterThanOrEqual(seeds - 3);
  });
});

describe('skills in the start event', () => {
  it('lists each unit’s skills with their cooldowns, and leaves the field out when it has none', () => {
    const input = samples.input(1);
    const [start] = runCombat(input).events;
    if (start!.t !== 'start') throw new Error('no start');
    for (const snap of start.units) {
      const def = input.units.find((u) => u.id === snap.id)!;
      const expected = def.skills
        .filter((id) => input.skills[id])
        .map((id) => ({ id, cooldown: input.skills[id]!.cooldown }));
      if (expected.length > 0) expect(snap.skills).toEqual(expected);
      else expect('skills' in snap).toBe(false);
    }
    expect(start.units.some((u) => (u.skills?.length ?? 0) > 0)).toBe(true);
  });
});
