import { describe, expect, it } from 'vitest';
import { planTurn } from '../src/ai.ts';
import { runCombat } from '../src/combat.ts';
import {
  allowedTargets,
  conditionDef,
  CONDITIONS,
  defaultTarget,
  upgradeAi,
  upgradeRule,
} from '../src/gambit.ts';
import { distance, makeGrid } from '../src/grid.ts';
import { WAIT, WEAPON_ATTACK, type AIRule, type SkillDef } from '../src/types.ts';
import { bolt, bow, melee, openArena, stateOf, unitDef } from './helpers.ts';

const blast: SkillDef = { ...bolt, id: 'blast', range: 6, radius: 1, manaCost: 5 };
const guard: SkillDef = {
  ...bolt,
  id: 'guard',
  kind: 'status',
  side: 'self',
  range: 0,
  status: { id: 'guard', kind: 'buff', duration: 2 } as unknown as SkillDef['status'],
};
const skills: Record<string, SkillDef> = { attack: melee, bolt, shoot: bow, blast, guard };
const grid = makeGrid(openArena(14, 7));

/** One acting unit at (5,3) with the rows, against enemies at the given tiles (hp as a share of max). */
function setup(
  rows: AIRule[],
  enemies: Array<[number, number, number?]>,
  own = ['attack', 'bolt', 'blast', 'guard'],
) {
  const me = stateOf(unitDef('me', 'party', own, [], { ai: rows }), 5, 3);
  const foes = enemies.map(([x, y, hp], i) => {
    const f = stateOf(unitDef(`e${i}`, 'enemy', ['attack'], []), x, y);
    if (hp !== undefined) f.hp = Math.round(f.base.maxHp * hp);
    return f;
  });
  return { me, foes, units: [me, ...foes] };
}
const plan = (rows: AIRule[], enemies: Array<[number, number, number?]>) => {
  const { me, units, foes } = setup(rows, enemies);
  return { me, foes, plan: planTurn(grid, units, skills, me) };
};
const targetId = (p: ReturnType<typeof planTurn>) => (p.kind === 'act' ? p.target?.id : undefined);

describe('rows', () => {
  it('walk the list and do the first row that can be done', () => {
    const rows: AIRule[] = [{ skill: 'blast', on: false }, { skill: 'bolt' }, { skill: 'attack' }];
    const { plan: p } = plan(rows, [[8, 3]]);
    expect(p.kind === 'act' && p.skill.id).toBe('bolt');
  });

  it('skip a row that is off, a skill it does not carry, or one that costs more mana than it has', () => {
    const { me, units } = setup([{ skill: 'blast' }, { skill: 'attack' }], [[6, 3]]);
    // Only heroes have mana.
    me.def = { ...me.def, model: 'hero' };
    me.mana = 0;
    const p = planTurn(grid, units, skills, me);
    expect(p.kind === 'act' && p.skill.id).toBe('attack');
    const { plan: q } = plan([{ skill: 'shoot' }, { skill: 'bolt', on: false }], [[6, 3]]);
    expect(q.kind).toBe('wait');
  });

  it('do nothing when no row can be done: there is no hidden attack any more', () => {
    expect(plan([], [[6, 3]]).plan.kind).toBe('wait');
    expect(
      plan([{ skill: 'bolt', conditions: [{ kind: 'hp_below', value: 10 }] }], [[6, 3]]).plan.kind,
    ).toBe('wait');
  });

  it('a wait row ends the turn when its conditions hold, and is passed over when they do not', () => {
    const rows: AIRule[] = [
      { skill: WAIT, conditions: [{ kind: 'enemy_adjacent' }] },
      { skill: 'bolt' },
    ];
    expect(plan(rows, [[6, 3]]).plan.kind).toBe('wait');
    expect(plan(rows, [[9, 3]]).plan.kind).toBe('act');
  });

  it('a weapon attack row uses the basic attack', () => {
    const { plan: p } = plan([{ skill: WEAPON_ATTACK }], [[6, 3]]);
    expect(p.kind === 'act' && p.skill.id).toBe('attack');
  });
});

describe('conditions', () => {
  it('required filters drop the targets that fail them', () => {
    const rows: AIRule[] = [{ skill: 'bolt', conditions: [{ kind: 'hp_below', value: 50 }] }];
    expect(
      targetId(
        plan(rows, [
          [6, 3, 0.9],
          [9, 3, 0.4],
        ]).plan,
      ),
    ).toBe('e1');
    expect(plan(rows, [[6, 3, 0.9]]).plan.kind).toBe('wait');
  });

  it('not required ones only rank: with nobody matching the row still goes ahead', () => {
    const rows: AIRule[] = [
      { skill: 'bolt', conditions: [{ kind: 'hp_below', value: 50, required: false }] },
    ];
    expect(
      targetId(
        plan(rows, [
          [6, 3, 0.9],
          [9, 3, 0.4],
        ]).plan,
      ),
    ).toBe('e1');
    expect(
      targetId(
        plan(rows, [
          [6, 3, 0.9],
          [9, 3, 0.8],
        ]).plan,
      ),
    ).toBe('e0');
  });

  it('rank by the list in order: the first decides, the next breaks the tie', () => {
    const both: AIRule[] = [
      {
        skill: 'bolt',
        conditions: [
          { kind: 'closest', required: false },
          { kind: 'lowest_hp', required: false },
        ],
      },
    ];
    // Same distance: the weaker one. Closer but healthier: the closer one.
    expect(
      targetId(
        plan(both, [
          [7, 3, 0.9],
          [3, 3, 0.4],
        ]).plan,
      ),
    ).toBe('e1');
    expect(
      targetId(
        plan(both, [
          [6, 3, 0.9],
          [3, 3, 0.4],
        ]).plan,
      ),
    ).toBe('e0');
    const swapped: AIRule[] = [{ skill: 'bolt', conditions: [...both[0]!.conditions!].reverse() }];
    expect(
      targetId(
        plan(swapped, [
          [6, 3, 0.9],
          [9, 3, 0.4],
        ]).plan,
      ),
    ).toBe('e1');
  });

  it('a required ranking keeps only the best (ties stay) for the next conditions', () => {
    const rows: AIRule[] = [
      {
        skill: 'bolt',
        conditions: [{ kind: 'closest' }, { kind: 'hp_below', value: 50 }],
      },
    ];
    // The closest is healthy, so nothing is left once the filter runs on it.
    expect(
      plan(rows, [
        [6, 3, 0.9],
        [9, 3, 0.4],
      ]).plan.kind,
    ).toBe('wait');
    expect(
      targetId(
        plan(rows, [
          [6, 3, 0.4],
          [9, 3, 0.4],
        ]).plan,
      ),
    ).toBe('e0');
  });

  it('about the unit: a required one gates the row, one not required is ignored', () => {
    const gate: AIRule[] = [
      // A monster has no mana, so "mana above 10" never holds for it.
      { skill: 'bolt', conditions: [{ kind: 'self_mana_above', value: 10 }] },
    ];
    expect(plan(gate, [[6, 3]]).plan.kind).toBe('wait');
    const wish: AIRule[] = [
      { skill: 'bolt', conditions: [{ kind: 'self_mana_below', value: 10, required: false }] },
    ];
    expect(plan(wish, [[6, 3]]).plan.kind).toBe('act');
    const count: AIRule[] = [
      { skill: 'bolt', conditions: [{ kind: 'enemies_at_least', value: 2 }] },
    ];
    expect(plan(count, [[6, 3]]).plan.kind).toBe('wait');
    expect(
      plan(count, [
        [6, 3],
        [7, 3],
      ]).plan.kind,
    ).toBe('act');
  });

  it('distance conditions: within, at least, exactly', () => {
    const within: AIRule[] = [{ skill: 'bolt', conditions: [{ kind: 'within', value: 2 }] }];
    expect(
      targetId(
        plan(within, [
          [9, 3],
          [6, 3],
        ]).plan,
      ),
    ).toBe('e1');
    const exactly: AIRule[] = [{ skill: 'bolt', conditions: [{ kind: 'exactly', value: 4 }] }];
    expect(
      targetId(
        plan(exactly, [
          [6, 3],
          [9, 3],
        ]).plan,
      ),
    ).toBe('e1');
    const far: AIRule[] = [{ skill: 'bolt', conditions: [{ kind: 'at_least', value: 3 }] }];
    expect(
      targetId(
        plan(far, [
          [6, 3],
          [9, 3],
        ]).plan,
      ),
    ).toBe('e1');
  });

  it('a heal still needs someone hurt, and a self buff the status missing', () => {
    expect(plan([{ skill: 'guard' }], [[9, 3]]).plan.kind).toBe('act');
    const { me, units } = setup([{ skill: 'guard' }], [[9, 3]]);
    me.statuses.push({ def: skills.guard!.status!, remaining: 2, amount: 0, source: 'me' });
    expect(planTurn(grid, units, skills, me).kind).toBe('wait');
  });
});

describe('targets', () => {
  it('a skill allows the targets that fit it, and an area skill can also aim at the ground', () => {
    expect(allowedTargets(bolt)).toEqual(['enemy']);
    expect(allowedTargets(guard)).toEqual(['self']);
    expect(allowedTargets(blast)).toEqual(['ground', 'enemy']);
    expect(allowedTargets({ ...blast, side: 'ally' })).toEqual(['ground', 'ally', 'self']);
    expect(defaultTarget(blast)).toBe('ground');
    expect(defaultTarget(melee)).toBe('enemy');
  });

  it('a row aimed at a target its skill does not allow is skipped', () => {
    expect(plan([{ skill: 'bolt', target: 'ground' }], [[6, 3]]).plan.kind).toBe('wait');
    expect(plan([{ skill: 'bolt', target: 'self' }], [[6, 3]]).plan.kind).toBe('wait');
  });

  it('ground: picks the tile that reaches the most enemies', () => {
    const rows: AIRule[] = [
      { skill: 'blast', target: 'ground', conditions: [{ kind: 'most_targets', required: false }] },
    ];
    const { plan: p } = plan(rows, [
      [8, 3],
      [9, 3],
      [10, 3],
      [9, 5],
    ]);
    expect(p.kind).toBe('act');
    if (p.kind !== 'act') return;
    expect(p.target).toBeNull();
    // The tile below the middle one reaches all four.
    expect(p.ground).toEqual({ x: 9, y: 4 });
  });

  it('ground: a required count drops the spots that reach too few', () => {
    const rows: AIRule[] = [
      { skill: 'blast', target: 'ground', conditions: [{ kind: 'hits_at_least', value: 3 }] },
    ];
    expect(
      plan(rows, [
        [8, 3],
        [9, 3],
      ]).plan.kind,
    ).toBe('wait');
    expect(
      plan(rows, [
        [8, 3],
        [9, 3],
        [10, 3],
      ]).plan.kind,
    ).toBe('act');
  });

  it('ground: a fight plays out, the area hits what stands in it and the log names the tile', () => {
    const caster = unitDef('c', 'party', ['blast'], [], {
      ai: [
        {
          skill: 'blast',
          target: 'ground',
          conditions: [{ kind: 'most_targets', required: false }],
        },
      ],
    });
    const foes = [0, 1, 2].map((i) => unitDef(`f${i}`, 'enemy', ['attack'], [], { level: 1 }));
    const r = runCombat({ seed: 4, arena: openArena(12, 5), units: [caster, ...foes], skills });
    const cast = r.events.find((e) => e.t === 'skill' && e.skill === 'blast');
    expect(cast).toMatchObject({ t: 'skill', unit: 'c', target: '' });
    const hits = r.events.filter((e) => e.t === 'damage' && e.skill === 'blast');
    expect(hits.length).toBeGreaterThanOrEqual(1);
  });
});

describe('moves', () => {
  it('a move before the skill is walked first, then the unit walks into reach', () => {
    const rows: AIRule[] = [{ skill: 'bolt', before: { mode: 'toward', ignoreFreeHits: true } }];
    const { plan: p, me } = plan(rows, [[11, 3]]);
    expect(p.kind).toBe('act');
    if (p.kind !== 'act') return;
    expect(p.before.length).toBeGreaterThan(0);
    // Closing in, the bolt (range 5) is then in reach without a longer walk.
    const end = p.before[p.before.length - 1]!;
    expect(distance(end, { x: 11, y: 3 })).toBeLessThan(distance(me, { x: 11, y: 3 }));
    // The state is left as it was.
    expect([me.x, me.y]).toEqual([5, 3]);
  });

  it('keep range X: steps to the distance asked for', () => {
    const rows: AIRule[] = [
      { skill: 'bolt', before: { mode: 'keep_range', value: 5, ignoreFreeHits: true } },
    ];
    const { plan: p } = plan(rows, [[8, 3]]);
    expect(p.kind === 'act' && p.before.length).toBeGreaterThan(0);
    if (p.kind !== 'act') return;
    const end = p.before[p.before.length - 1]!;
    expect(distance(end, { x: 8, y: 3 })).toBe(5);
  });

  it('close in on the enemy with the least HP', () => {
    const rows: AIRule[] = [
      { skill: 'bolt', target: 'enemy', before: { mode: 'toward_weakest', ignoreFreeHits: true } },
    ];
    // The nearest (e0) is healthy; e1, far on the other side, is nearly dead.
    const { plan: p, me } = plan(rows, [
      [7, 3, 1],
      [5, 6, 0.1],
    ]);
    if (p.kind !== 'act') throw new Error('expected an act');
    const end = p.before[p.before.length - 1];
    expect(end).toBeDefined();
    expect(distance(end!, { x: 5, y: 6 })).toBeLessThan(distance(me, { x: 5, y: 6 }));
  });

  it('without ignoring free hits a path that gives an enemy one is not walked', () => {
    // An enemy stands beside the unit: moving away from it provokes a hit.
    const free: AIRule[] = [{ skill: 'bolt', before: { mode: 'away', ignoreFreeHits: true } }];
    const safe: AIRule[] = [{ skill: 'bolt', before: { mode: 'away' } }];
    const a = plan(free, [[6, 3]]).plan;
    const b = plan(safe, [[6, 3]]).plan;
    expect(a.kind === 'act' && a.before.length).toBeGreaterThan(0);
    expect(b.kind === 'act' && b.before.length).toBe(0);
  });

  it('stay before: the row only applies when the skill reaches from where the unit stands', () => {
    const rows: AIRule[] = [{ skill: 'bolt', before: { mode: 'stay' } }];
    expect(plan(rows, [[8, 3]]).plan.kind).toBe('act');
    expect(plan(rows, [[13, 3]]).plan.kind).toBe('wait');
  });

  it('a move after the skill uses the movement left once the skill is done', () => {
    const rows: AIRule[] = [
      { skill: 'bolt', after: { mode: 'keep_range', value: 5, ignoreFreeHits: true } },
    ];
    const caster = unitDef('c', 'party', ['bolt'], [], { ai: rows });
    const foe = unitDef('f', 'enemy', ['attack'], [], { level: 1, move: 0 });
    const r = runCombat({ seed: 2, arena: openArena(12, 5), units: [caster, foe], skills });
    const moves = r.events.filter((e) => e.t === 'move' && e.unit === 'c');
    expect(moves.length).toBeGreaterThan(0);
  });
});

describe('a hero walks only as the rows say', () => {
  const hero = (rows: AIRule[]) => {
    const me = stateOf(unitDef('me', 'party', ['bolt'], [], { ai: rows, model: 'hero' }), 5, 3);
    const foe = stateOf(unitDef('e0', 'enemy', ['attack'], []), 7, 3);
    return { me, foe, units: [me, foe] };
  };

  it('a ranged skill is used from where the hero stands, with no step back first', () => {
    const { me, units } = hero([{ skill: 'bolt', after: { mode: 'kite', ignoreFreeHits: true } }]);
    const p = planTurn(grid, units, skills, me);
    expect(p.kind).toBe('act');
    expect(p.kind === 'act' && p.before).toEqual([]);
    expect(p.kind === 'act' && p.path).toEqual([]);
  });
});

describe('the first AI as rows', () => {
  it('turns filters, conditions and an order into conditions, in the same terms', () => {
    const row = upgradeRule({
      skill: 'bolt',
      order: 'lowest_hp_pct',
      filter: { hpBelowPct: 40, lacksStatus: 'poison' },
      when: { selfManaAbovePct: 20, enemyAdjacent: false },
    });
    expect(row.conditions).toEqual([
      { kind: 'hp_below', value: 40 },
      { kind: 'lacks_status', value: 'poison' },
      { kind: 'self_mana_above', value: 20 },
      { kind: 'no_enemy_adjacent' },
      { kind: 'lowest_hp_pct', required: false },
    ]);
  });

  it('ends the list with the weapon attack the first AI always fell back on', () => {
    const rows = upgradeAi([{ skill: 'bolt' }]);
    expect(rows.map((r) => r.skill)).toEqual(['bolt', WEAPON_ATTACK]);
  });

  it('only knows conditions the planner understands', () => {
    for (const c of CONDITIONS) expect(conditionDef(c.kind)).toBe(c);
    expect(new Set(CONDITIONS.map((c) => c.kind)).size).toBe(CONDITIONS.length);
  });
});
