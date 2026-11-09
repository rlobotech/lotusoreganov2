import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { occupiedTiles, summonTile } from '../src/ai.ts';
import { runCombat } from '../src/combat.ts';
import { footprint, makeGrid, squareFits } from '../src/grid.ts';
import * as samples from '../src/samples.ts';
import { ENGINE_VERSION, type CombatEvent, type CombatInput, type UnitDef } from '../src/types.ts';
import { openArena, stateOf, unitDef } from './helpers.ts';

/** A hash of a log, without the engine version (which is allowed to change). */
const hashOf = (events: CombatEvent[]): string =>
  createHash('sha1')
    .update(JSON.stringify(events.map((e) => (e.t === 'start' ? { ...e, engineVersion: '' } : e))))
    .digest('hex')
    .slice(0, 12);

describe('fights of single tiles', () => {
  // The logs of thirty sample fights, recorded before units could be bigger than a tile: a fight
  // where nobody is big must be played out exactly as it always was.
  const GOLDEN = [
    '4fe7272620ee,a0568af90f3b,1950a85ce862,909f6c31d1c6,5abb43af1f2a,89e175c81015,6fbefdfa728d,7060266ddd6e,3ff2959dba6a,1f8cf59e7d57',
    'f7eb93f25b97,a60144374ed0,fe6f6faa2958,1b1fd9eef846,0bd06ff4a17b,b15cdd0c95cc,7cfcf52e5986,678848974563,f313936b67eb,ee0c485a7514',
    '5dc95da14c5c,e2992b8785e5,9f8c469f4ebf,0de65c1f2416,1d43e670d125,ed327a93608b,63e398fffa96,6fdf1db2ef42,481866e90429,08cbf65db49f',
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

/** The state of every unit square after each event of a log, rebuilt from the log alone. */
function* squaresOverTime(events: CombatEvent[]) {
  const at = new Map<string, { x: number; y: number; size: number; alive: boolean }>();
  for (const e of events) {
    if (e.t === 'start') {
      for (const u of e.units) at.set(u.id, { x: u.x, y: u.y, size: u.size ?? 1, alive: true });
    } else if (e.t === 'summon') {
      at.set(e.unit, { x: e.x, y: e.y, size: e.size ?? 1, alive: true });
    } else if (e.t === 'move') {
      const u = at.get(e.unit)!;
      const last = e.path[e.path.length - 1]!;
      u.x = last.x;
      u.y = last.y;
    } else if (e.t === 'death') {
      at.get(e.unit)!.alive = false;
    }
    yield [...at.values()].filter((u) => u.alive);
  }
}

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
