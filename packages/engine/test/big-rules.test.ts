import { describe, expect, it } from 'vitest';
import { canSummon, planMove, planKite, planRetreat, planTurn, provokers } from '../src/ai.ts';
import { runCombat } from '../src/combat.ts';
import { distance, footprint, makeGrid, squareFits } from '../src/grid.ts';
import type { ArenaDef, CombatEvent, SkillDef, UnitState } from '../src/types.ts';
import { bolt, bow, melee, openArena, stateOf, unitDef } from './helpers.ts';

const skills = { attack: melee, bolt, shoot: bow };
const grid = makeGrid(openArena(12, 9));
const big = (id: string, x: number, y: number, team: 'party' | 'enemy' = 'enemy', size = 2) =>
  stateOf(unitDef(id, team, ['attack'], [{ skill: 'attack' }], { size }), x, y);
const hero = (id: string, x: number, y: number, team: 'party' | 'enemy' = 'party') =>
  stateOf(unitDef(id, team, ['attack'], [{ skill: 'attack' }]), x, y);

describe('hitting a huge unit', () => {
  const boss = big('boss', 5, 3); // covers 5..6 by 3..4

  it('works from any of the twelve tiles around it, corners included', () => {
    const around = [];
    for (let y = 1; y <= 6; y++) {
      for (let x = 3; x <= 8; x++) if (distance({ x, y }, boss) === 1) around.push({ x, y });
    }
    expect(around).toHaveLength(12);
    for (const at of around) {
      const h = hero('h', at.x, at.y, 'party');
      const plan = planTurn(grid, [h, boss], skills, h);
      expect(plan, `${at.x},${at.y}`).toMatchObject({ kind: 'act', path: [] });
    }
  });

  it('is reached by walking up to it from the side where the hero is', () => {
    const h = hero('h', 1, 3, 'party');
    h.movesLeft = 5;
    const plan = planTurn(grid, [h, boss], skills, h);
    if (plan.kind !== 'act') throw new Error('no act');
    const last = plan.path[plan.path.length - 1]!;
    expect(distance(last, boss)).toBe(1);
    expect(last.x).toBe(4);
  });

  it('is shot from a range counted to the edge of its square', () => {
    const archer = (x: number) =>
      stateOf(unitDef('a', 'party', ['shoot'], [{ skill: 'shoot' }], { weaponKind: 'bow' }), x, 3);
    const short = { ...bow, range: 3 };
    const sk = { shoot: short, attack: melee };
    // The square starts at x = 5: from x = 2 the gap is 2 (it fires at once), from x = 0 it is 4.
    const near = archer(2);
    near.movesLeft = 0;
    expect(planTurn(grid, [near, boss], sk, near)).toMatchObject({ kind: 'act', path: [] });
    const far = archer(0);
    far.movesLeft = 0;
    expect(planTurn(grid, [far, boss], sk, far).kind).not.toBe('act');
  });
});

describe('a huge unit that attacks', () => {
  it('walks as a square, ending up touching its target, with every step on free tiles', () => {
    const boss = big('boss', 9, 3);
    boss.movesLeft = 6;
    const h = hero('h', 2, 5, 'party');
    const plan = planTurn(grid, [h, boss], skills, boss);
    if (plan.kind !== 'act' && plan.kind !== 'approach') throw new Error(`plan ${plan.kind}`);
    expect(plan.path.length).toBeGreaterThan(0);
    for (const p of plan.path) expect(squareFits(grid, p.x, p.y, 2, new Set())).toBe(true);
    if (plan.kind === 'act') {
      expect(distance({ ...plan.path[plan.path.length - 1]!, size: 2 }, h)).toBeLessThanOrEqual(1);
    }
  });

  it('does not walk through a hero or a pillar', () => {
    const blocked = makeGrid(
      openArena(12, 9, [
        { x: 6, y: 3 },
        { x: 6, y: 4 },
      ]),
    );
    const boss = big('boss', 9, 3);
    boss.movesLeft = 8;
    const blocker = hero('b', 7, 6, 'party');
    const h = hero('h', 2, 3, 'party');
    const plan = planTurn(blocked, [h, blocker, boss], skills, boss);
    if (plan.kind === 'wait') return;
    const taken = new Set<number>(footprint(blocker).map((t) => t.y * 12 + t.x));
    for (const p of plan.path) {
      expect(squareFits(blocked, p.x, p.y, 2, taken), `${p.x},${p.y}`).toBe(true);
    }
  });

  it('keeps a long reach when it is an archer: it shoots from range, not from the corner', () => {
    const boss = stateOf(
      unitDef('boss', 'enemy', ['shoot'], [{ skill: 'shoot' }], { size: 2, weaponKind: 'bow' }),
      8,
      3,
    );
    boss.movesLeft = 4;
    const h = hero('h', 1, 3, 'party');
    const plan = planTurn(grid, [h, boss], { shoot: bow, attack: melee }, boss);
    if (plan.kind !== 'act') throw new Error(`plan ${plan.kind}`);
    const end = plan.path.length ? plan.path[plan.path.length - 1]! : boss;
    expect(distance({ x: end.x, y: end.y, size: 2 }, h)).toBeLessThanOrEqual(5);
    expect(distance({ x: end.x, y: end.y, size: 2 }, h)).toBeGreaterThan(1);
  });
});

describe('moving near a huge unit', () => {
  const boss = big('boss', 3, 3); // covers 3..4 by 3..4
  const withReaction = (u: UnitState) => u;
  const sk = { attack: melee };

  it('provokes a hero that leaves its reach, but not one that stays touching it', () => {
    const h = withReaction(hero('h', 5, 3, 'party')); // touching the right side
    const stay = provokers([boss, h], sk, h, { x: 5, y: 3 }, { x: 5, y: 5 }); // still touches (a corner)
    expect(stay).toHaveLength(0);
    const leave = provokers([boss, h], sk, h, { x: 5, y: 3 }, { x: 7, y: 3 });
    expect(leave).toEqual([boss]);
  });

  it('judges a huge walker on its whole square: sliding along a hero is free, backing off is not', () => {
    const walker = big('w', 3, 3, 'enemy');
    const h = hero('h', 5, 3, 'party');
    // From touching on the right to a square that still touches (one row down): no attack.
    expect(provokers([walker, h], sk, walker, { x: 3, y: 3 }, { x: 3, y: 4 })).toHaveLength(0);
    expect(provokers([walker, h], sk, walker, { x: 3, y: 3 }, { x: 3, y: 2 })).toHaveLength(0);
    // Backing off two tiles leaves its reach.
    expect(provokers([walker, h], sk, walker, { x: 3, y: 3 }, { x: 1, y: 3 })).toEqual([h]);
  });

  it('lets a retreating or kiting huge unit pick only squares that fit', () => {
    const walker = big('w', 5, 3, 'enemy');
    walker.movesLeft = 4;
    const h = hero('h', 4, 3, 'party');
    const retreat = planRetreat(grid, [walker, h], walker, 3);
    for (const p of retreat ?? []) expect(squareFits(grid, p.x, p.y, 2, new Set())).toBe(true);
    const kite = planKite(grid, [walker, h], skills, walker);
    for (const p of kite ?? []) expect(squareFits(grid, p.x, p.y, 2, new Set())).toBe(true);
    const after = planMove(
      grid,
      [walker, h],
      skills,
      walker,
      { mode: 'away', ignoreFreeHits: true },
      melee,
      h,
      h,
    );
    for (const p of after ?? []) expect(squareFits(grid, p.x, p.y, 2, new Set())).toBe(true);
  });
});

/** An arena where the middle is fixed, so the positions of a fight can be told in advance. */
const arena: ArenaDef = {
  id: 'rules',
  width: 9,
  height: 8,
  blocked: [],
  spawns: { party: [{ x: 0, y: 3 }], enemy: [{ x: 6, y: 3 }] },
};

const blast: SkillDef = {
  id: 'blast',
  name: 'Blast',
  kind: 'damage',
  source: 'spell',
  damageType: 'fire',
  attr: 'int',
  power: 10,
  range: 8,
  radius: 1,
  manaCost: 0,
  cooldown: 0,
  side: 'enemy',
};

function damageOfFirstSkill(events: CombatEvent[], who: string): Map<string, number> {
  const out = new Map<string, number>();
  const i = events.findIndex((e) => e.t === 'skill' && e.unit === who);
  for (let k = i + 1; k < events.length; k++) {
    const e = events[k]!;
    if (e.t === 'skill' || e.t === 'turn') break;
    if (e.t === 'damage') out.set(e.target, (out.get(e.target) ?? 0) + 1);
  }
  return out;
}

describe('area skills and huge units', () => {
  it('hit a huge unit once, when any of its tiles is within the radius', () => {
    // The huge enemy fills the edge (x 7..8, rows 3..4); a small enemy stands next to it at (6,3).
    const r = runCombat({
      seed: 1,
      arena,
      units: [
        unitDef('mage', 'party', ['blast'], [{ skill: 'blast', order: 'nearest' }], {
          attributes: { str: 5, dex: 50, int: 30, vit: 10, energy: 10 },
        }),
        unitDef('small', 'enemy', ['attack'], [{ skill: 'attack' }]),
        unitDef('boss', 'enemy', ['attack'], [{ skill: 'attack' }], { size: 2 }),
      ],
      skills: { blast, attack: melee },
    });
    const hit = damageOfFirstSkill(r.events, 'mage');
    // The mage aims at the nearest enemy (the small one); the huge one is within one tile of it.
    expect(hit.get('small')).toBe(1);
    expect(hit.get('boss')).toBe(1);
  });

  it('do not reach a huge unit that is more than the radius away from the target', () => {
    const wide: ArenaDef = {
      ...arena,
      spawns: { party: [{ x: 0, y: 3 }], enemy: [{ x: 4, y: 3 }] },
    };
    const r = runCombat({
      seed: 1,
      arena: wide,
      units: [
        unitDef('mage', 'party', ['blast'], [{ skill: 'blast', order: 'nearest' }], {
          attributes: { str: 5, dex: 50, int: 30, vit: 10, energy: 10 },
        }),
        unitDef('small', 'enemy', ['attack'], [{ skill: 'attack' }]),
        unitDef('boss', 'enemy', ['attack'], [{ skill: 'attack' }], { size: 2 }),
      ],
      skills: { blast, attack: melee },
    });
    const hit = damageOfFirstSkill(r.events, 'mage');
    expect(hit.get('small')).toBe(1);
    expect(hit.has('boss')).toBe(false);
  });
});

describe('summons of any size', () => {
  const callBig: SkillDef = {
    id: 'call_big',
    name: 'Call Big',
    kind: 'summon',
    source: 'spell',
    attr: 'int',
    power: 0,
    range: 0,
    manaCost: 0,
    cooldown: 0,
    side: 'self',
    summon: {
      group: 'giant',
      name: 'Giant',
      shares: { str: 0.5, dex: 0.5, int: 0.5, vit: 0.5, energy: 0.5 },
      move: 2,
      skills: ['attack'],
      ai: [{ skill: 'attack' }],
      size: 2,
    },
  };

  it('need a free square of their own size beside the caster, and appear on it with their size logged', () => {
    const caster = hero('c', 4, 4, 'party');
    const foe = hero('f', 10, 4, 'enemy');
    expect(canSummon(grid, [caster, foe], caster, callBig)).toBe(true);
    // Boxed in on every side by pillars and units: no free 2x2 square, so no summon.
    const walls = makeGrid(
      openArena(12, 9, [
        { x: 3, y: 3 },
        { x: 4, y: 3 },
        { x: 5, y: 3 },
        { x: 3, y: 4 },
        { x: 5, y: 4 },
        { x: 3, y: 5 },
        { x: 4, y: 5 },
        { x: 5, y: 5 },
      ]),
    );
    expect(canSummon(walls, [caster, foe], caster, callBig)).toBe(false);

    const r = runCombat({
      seed: 2,
      arena: openArena(10, 7),
      units: [
        unitDef('c', 'party', ['call_big'], [{ skill: 'call_big' }]),
        unitDef('d', 'enemy', [], [], {
          attributes: { str: 1, dex: 1, int: 1, vit: 900, energy: 1 },
        }),
      ],
      skills: { call_big: callBig, attack: melee },
    });
    const summon = r.events.find((e) => e.t === 'summon');
    if (summon?.t !== 'summon') throw new Error('no summon');
    expect(summon.size).toBe(2);
    const casterTile = { x: 0, y: 1 };
    expect(distance({ x: summon.x, y: summon.y, size: 2 }, casterTile)).toBe(1);
  });

  it('are placed beside the whole square of a huge caster', () => {
    const boss = big('boss', 8, 3);
    const foe = hero('f', 0, 3, 'party');
    const tile = planSummonTile(boss, foe);
    expect(distance({ ...tile, size: 2 }, boss)).toBe(1);
    expect(
      squareFits(grid, tile.x, tile.y, 2, new Set(footprint(boss).map((t) => t.y * 12 + t.x))),
    ).toBe(true);
  });
});

import { summonTile } from '../src/ai.ts';
function planSummonTile(caster: UnitState, foe: UnitState) {
  const t = summonTile(grid, [caster, foe], caster, 2);
  if (!t) throw new Error('no tile');
  return t;
}
