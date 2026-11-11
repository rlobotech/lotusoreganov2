import { describe, expect, it } from 'vitest';
import { trampleSets } from '../src/ai.ts';
import { runCombat } from '../src/combat.ts';
import { footprint, makeGrid } from '../src/grid.ts';
import * as samples from '../src/samples.ts';
import type {
  ArenaDef,
  CombatEvent,
  CombatInput,
  SkillDef,
  StatusDef,
  UnitDef,
} from '../src/types.ts';
import { canBeMoved } from '../src/stats.ts';
import { melee, openArena, squaresOverTime, stateOf, unitDef } from './helpers.ts';

const trample: StatusDef = { id: 'trample', kind: 'trample', duration: 1 };
const immobile: StatusDef = { id: 'immobile', kind: 'immobile', duration: 1 };

const forcedMoves = (events: CombatEvent[]) =>
  events.filter((e): e is Extract<CombatEvent, { t: 'move' }> => e.t === 'move' && !!e.forced);

/** Checks the log square by square: nobody overlaps, stands on a pillar or leaves the arena. */
function expectValid(events: CombatEvent[], arena: ArenaDef, label: string) {
  const g = makeGrid(arena);
  for (const units of squaresOverTime(events)) {
    const seen = new Set<number>();
    for (const u of units) {
      for (const t of footprint(u)) {
        const i = t.y * g.width + t.x;
        expect(t.x >= 0 && t.y >= 0 && t.x < g.width && t.y < g.height, label).toBe(true);
        expect(g.blocked[i], `${label}: pillar ${t.x},${t.y}`).toBe(0);
        expect(seen.has(i), `${label}: overlap ${t.x},${t.y}`).toBe(false);
        seen.add(i);
      }
    }
  }
}

/** The sample fight with the first enemy given a size and permanent statuses. */
function sampleWith(seed: number, enemy: Partial<UnitDef>, party?: Partial<UnitDef>): CombatInput {
  const base = samples.input(seed);
  const first = base.units.findIndex((u) => u.team === 'enemy');
  const firstParty = base.units.findIndex((u) => u.team === 'party');
  const units = base.units.map((u, i) => {
    if (i === first) return { ...u, ...enemy };
    if (party && i === firstParty) return { ...u, ...party };
    return u;
  });
  return { ...base, units };
}

describe('statuses that last the whole fight', () => {
  const dummy = (statuses?: StatusDef[]) =>
    unitDef('d', 'enemy', [], [], {
      attributes: { str: 1, dex: 1, int: 1, vit: 900, energy: 1 },
      ...(statuses ? { statuses } : {}),
    });

  it('are logged when the fight starts and never run out', () => {
    const r = runCombat({
      seed: 4,
      arena: openArena(9, 5),
      units: [unitDef('h', 'party', ['attack'], [{ skill: 'attack' }]), dummy([trample, immobile])],
      skills: { attack: melee },
    });
    const [start, ...rest] = r.events;
    expect(start!.t).toBe('start');
    expect(rest.slice(0, 2)).toEqual([
      { t: 'status', unit: 'd', status: 'trample', on: true },
      { t: 'status', unit: 'd', status: 'immobile', on: true },
    ]);
    const rounds = r.events.filter((e) => e.t === 'round').length;
    expect(rounds).toBeGreaterThan(5); // far longer than a duration of 1
    expect(r.events.some((e) => e.t === 'status' && !e.on)).toBe(false);
  });

  it('are not refreshed or shortened when a skill gives the same status', () => {
    const buff: SkillDef = {
      id: 'buff',
      name: 'Buff',
      kind: 'status',
      source: 'spell',
      attr: 'int',
      power: 0,
      range: 8,
      manaCost: 0,
      cooldown: 0,
      side: 'enemy',
      status: { id: 'immobile', kind: 'immobile', duration: 1 },
    };
    const r = runCombat({
      seed: 4,
      arena: openArena(9, 5),
      units: [
        unitDef('h', 'party', ['buff'], [{ skill: 'buff' }]),
        { ...dummy([immobile]), skills: [], ai: [] },
      ],
      skills: { buff },
    });
    // The target already has it for good: nothing is logged again, and it is never taken off.
    expect(r.events.filter((e) => e.t === 'status')).toHaveLength(1);
  });
});

describe('who can be moved', () => {
  it('is anyone alive without Immobile', () => {
    const u = stateOf(unitDef('u', 'party', [], []), 1, 1);
    expect(canBeMoved(u)).toBe(true);
    u.statuses.push({ def: immobile, remaining: 2, amount: 0, source: 'u' });
    expect(canBeMoved(u)).toBe(false);
    u.statuses = [];
    u.alive = false;
    expect(canBeMoved(u)).toBe(false);
  });

  it('is decided for a trampler: the units it cannot push, a big unit of its own side and a unit with nowhere to go are walls', () => {
    const g = makeGrid(openArena(3, 1));
    const boss = stateOf(unitDef('b', 'enemy', [], [], { size: 1 }), 0, 0);
    boss.statuses.push({ def: trample, remaining: Infinity, amount: 0, source: 'b' });
    const a = stateOf(unitDef('a', 'party', [], []), 1, 0);
    const c = stateOf(unitDef('c', 'party', [], []), 2, 0);
    // In a corridor of three the unit next to the boss has nowhere to go: a wall.
    const crowded = trampleSets(g, [boss, a, c], boss);
    expect([...crowded.wall].sort()).toEqual([1, 2]);
    expect(crowded.soft.size).toBe(0);
    // With room around it, it can be pushed.
    const open = makeGrid(openArena(8, 8));
    boss.x = 3;
    boss.y = 3;
    const near = stateOf(a.def, 4, 3);
    const free = trampleSets(open, [boss, near], boss);
    expect(free.soft.size).toBe(1);
    // Immobile: a wall even in the open. A big unit of the trampler's own side: a wall too.
    const fixed = stateOf(unitDef('f', 'party', [], []), 4, 3);
    fixed.statuses.push({ def: immobile, remaining: 3, amount: 0, source: 'f' });
    expect(trampleSets(open, [boss, fixed], boss).wall.size).toBe(1);
    const ally = stateOf(unitDef('g', 'enemy', [], [], { size: 2 }), 5, 4);
    expect(trampleSets(open, [boss, ally], boss).wall.size).toBe(4);
    const smallAlly = stateOf(unitDef('m', 'enemy', [], []), 5, 4);
    expect(trampleSets(open, [boss, smallAlly], boss).soft.size).toBe(1);
  });
});

describe('trampling', () => {
  it('moves units aside: forced moves are logged and nobody ever overlaps or ends on a pillar', () => {
    let fights = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const input = sampleWith(seed, { size: 2, statuses: [trample] });
      const r = runCombat(input);
      expectValid(r.events, samples.arena, `seed ${seed}`);
      if (forcedMoves(r.events).length > 0) fights++;
      const bossId = input.units.find((u) => u.size === 2)!.id;
      for (const m of forcedMoves(r.events)) expect(m.by).toBe(bossId);
    }
    expect(fights).toBeGreaterThan(5);
  });

  it('works for a unit of one tile too (a charging boar)', () => {
    let fights = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const r = runCombat(sampleWith(seed, { statuses: [trample] }));
      expectValid(r.events, samples.arena, `seed ${seed}`);
      if (forcedMoves(r.events).length > 0) fights++;
    }
    expect(fights).toBeGreaterThan(5);
  });

  it('never moves an Immobile unit, which stays put and blocks the way', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const input = sampleWith(seed, { size: 2, statuses: [trample] }, { statuses: [immobile] });
      const wallId = input.units.find((u) => u.team === 'party')!.id;
      const r = runCombat(input);
      expectValid(r.events, samples.arena, `seed ${seed}`);
      expect(forcedMoves(r.events).filter((m) => m.unit === wallId)).toEqual([]);
    }
  });

  it('is free: a pushed unit loses neither its turn nor its attack because of the push', () => {
    // Over many fights a unit that was pushed still acts later in the same fight.
    let acted = 0;
    let pushed = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const r = runCombat(sampleWith(seed, { size: 2, statuses: [trample] }));
      const first = forcedMoves(r.events)[0];
      if (!first) continue;
      pushed++;
      const at = r.events.indexOf(first);
      if (r.events.slice(at).some((e) => e.t === 'skill' && e.unit === first.unit)) acted++;
    }
    expect(pushed).toBeGreaterThan(5);
    expect(acted).toBeGreaterThan(pushed / 2);
  });

  it('gives the same log every time', () => {
    const a = JSON.stringify(runCombat(sampleWith(7, { size: 2, statuses: [trample] })).events);
    const b = JSON.stringify(runCombat(sampleWith(7, { size: 2, statuses: [trample] })).events);
    expect(a).toBe(b);
  });
});

describe('pushing skills', () => {
  const shove = (push: number, extra: Partial<SkillDef> = {}): SkillDef => ({
    id: 'shove',
    name: 'Shove',
    kind: 'damage',
    source: 'spell',
    damageType: 'fire',
    attr: 'int',
    power: 1,
    range: 12,
    manaCost: 0,
    cooldown: 0,
    side: 'enemy',
    push: { distance: push },
    ...extra,
  });
  const arena = (blocked: { x: number; y: number }[] = [], width = 12, height = 7): ArenaDef => ({
    id: 'push',
    width,
    height,
    blocked,
    spawns: {
      party: [
        { x: 3, y: 3 },
        { x: 5, y: 3 },
        { x: 4, y: 4 },
      ],
      enemy: [{ x: 11, y: 3 }],
    },
  });
  const caster = (skill: SkillDef) =>
    unitDef('caster', 'enemy', [skill.id], [{ skill: skill.id }], {
      attributes: { str: 5, dex: 5, int: 40, vit: 40, energy: 10 },
    });
  const target = (id: string, extra: Partial<UnitDef> = {}) =>
    unitDef(id, 'party', [], [], {
      attributes: { str: 1, dex: 1, int: 1, vit: 900, energy: 1 },
      ...extra,
    });
  const play = (skill: SkillDef, units: UnitDef[], a = arena()) =>
    runCombat({ seed: 1, arena: a, units, skills: { [skill.id]: skill } });
  const firstPush = (events: CombatEvent[], unit: string) =>
    forcedMoves(events).find((m) => m.unit === unit);

  it('slide the target away from the caster, tile by tile, and log it after the hit', () => {
    const skill = shove(3);
    const r = play(skill, [caster(skill), target('t')]);
    const move = firstPush(r.events, 't')!;
    expect(move.by).toBe('caster');
    // The caster is on the right, so the target slides left: from (3,3) three tiles.
    expect(move.path).toEqual([
      { x: 2, y: 3 },
      { x: 1, y: 3 },
      { x: 0, y: 3 },
    ]);
    const order = r.events.map((e) => e.t);
    const skillAt = order.indexOf('skill');
    expect(order.indexOf('damage')).toBeGreaterThan(skillAt);
    expect(r.events.indexOf(move)).toBeGreaterThan(order.indexOf('damage'));
    expectValid(r.events, arena(), 'slide');
  });

  it('stop at the first obstacle: a pillar, another unit or the edge', () => {
    const skill = shove(4);
    const pillar = play(skill, [caster(skill), target('t')], arena([{ x: 1, y: 3 }]));
    expect(firstPush(pillar.events, 't')!.path).toEqual([{ x: 2, y: 3 }]);
    const edge = play(skill, [caster(skill), target('t')]);
    expect(firstPush(edge.events, 't')!.path.length).toBe(3); // the edge is three tiles away
    // A second unit in the way: the party spawn list has (3,3) and (5,3); the caster is hit from the right
    // so the unit at (5,3) is pushed left into the one at (3,3)... which stands two tiles away.
    const crowd = play(skill, [caster(skill), target('a'), target('b')]);
    const moved = forcedMoves(crowd.events);
    // 'a' stands at (3,3) and 'b' at (5,3); the nearest is b, which can slide only one tile before a.
    const b = moved.find((m) => m.unit === 'b');
    expect(b?.path).toEqual([{ x: 4, y: 3 }]);
  });

  it('do nothing to an Immobile target, and the hit still counts', () => {
    const skill = shove(3);
    const r = play(skill, [caster(skill), target('t', { statuses: [immobile] })]);
    expect(forcedMoves(r.events)).toEqual([]);
    expect(r.events.some((e) => e.t === 'damage' && e.target === 't')).toBe(true);
  });

  it('push a big target as a block, and not at all when it has no room', () => {
    const skill = shove(3);
    // A big unit on the left edge (it takes x 0..1, rows 2..3) with the caster far to the right: it would
    // slide left off the arena, so it stays.
    const stuck = play(skill, [caster(skill), target('big', { size: 2 })]);
    expect(forcedMoves(stuck.events)).toEqual([]);
    // The caster in the top-left corner: away from it is down, and the whole square slides three tiles.
    const corner: ArenaDef = { ...arena(), spawns: { party: [], enemy: [{ x: 0, y: 0 }] } };
    const r = play(skill, [caster(skill), target('big', { size: 2 })], corner);
    const move = firstPush(r.events, 'big')!;
    expect(move.path).toEqual([
      { x: 0, y: 3 },
      { x: 0, y: 4 },
      { x: 0, y: 5 },
    ]);
    expectValid(r.events, corner, 'block');
  });

  it('push the other targets of an area skill away from the point of impact', () => {
    const skill = shove(2, { radius: 1 });
    const a: ArenaDef = {
      ...arena(),
      spawns: {
        party: [
          { x: 4, y: 3 },
          { x: 4, y: 4 },
        ],
        enemy: [{ x: 11, y: 3 }],
      },
    };
    const r = play(skill, [caster(skill), target('a'), target('b')], a);
    const first = forcedMoves(r.events).find((m) => m.unit === 'a')!;
    const second = forcedMoves(r.events).find((m) => m.unit === 'b')!;
    // 'a' (4,3) is the nearest to the caster and is pushed away from it (to the left); 'b' below it
    // is pushed away from 'a' (down).
    expect(first.path[0]).toEqual({ x: 3, y: 3 });
    expect(second.path).toEqual([
      { x: 4, y: 5 },
      { x: 4, y: 6 },
    ]);
    expectValid(r.events, a, 'area');
  });
});
