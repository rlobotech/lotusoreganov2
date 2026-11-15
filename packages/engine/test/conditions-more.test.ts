import { describe, expect, it } from 'vitest';
import { runCombat } from '../src/combat.ts';
import { pickAims, type Aim } from '../src/gambit.ts';
import type { AIRule, CombatEvent, SkillDef, UnitDef } from '../src/types.ts';
import { bolt, melee, openArena, stateOf, unitDef } from './helpers.ts';

const arena = openArena(8, 5);
const zap: SkillDef = { ...bolt, id: 'zap', cooldown: 1 };

/** The skill a unit used on each of its turns. */
function usedPerTurn(events: CombatEvent[], id: string): string[] {
  const out: string[] = [];
  let mine = false;
  for (const e of events) {
    if (e.t === 'turn') {
      if (mine) out.push('-');
      mine = e.unit === id;
    }
    if (mine && e.t === 'skill' && e.unit === id) {
      out.push(e.skill);
      mine = false;
    }
  }
  return out;
}

function fight(rules: AIRule[], extra: Partial<UnitDef> = {}) {
  return runCombat({
    seed: 1,
    arena,
    units: [
      {
        ...unitDef('a', 'party', ['zap', 'attack'], [], { spawn: { x: 1, y: 2 }, ...extra }),
        ai: rules,
      },
      unitDef('e', 'enemy', [], [], {
        spawn: { x: 2, y: 2 },
        attributes: { str: 1, dex: 1, int: 1, vit: 500, energy: 1 },
      }),
    ],
    skills: { attack: melee, zap },
  }).events;
}

describe('row timing', () => {
  it('a row waits its first rounds, then keeps its gap between uses', () => {
    const rules: AIRule[] = [{ skill: 'zap', wait: 2, every: 4 }, { skill: 'weapon_attack' }];
    const used = usedPerTurn(fight(rules), 'a').slice(0, 8);
    // Rounds 1-2: waiting; round 3: zap; then not before round 7.
    expect(used).toEqual([
      'attack',
      'attack',
      'zap',
      'attack',
      'attack',
      'attack',
      'zap',
      'attack',
    ]);
  });
});

describe('more conditions', () => {
  it('a row can wait for a round number', () => {
    const rules: AIRule[] = [
      { skill: 'zap', conditions: [{ kind: 'round_at_least', value: 3 }] },
      { skill: 'weapon_attack' },
    ];
    expect(usedPerTurn(fight(rules), 'a').slice(0, 3)).toEqual(['attack', 'attack', 'zap']);
  });

  it('target filters: summons, big ones, casters, the one that hit me, weak to the skill', () => {
    const me = stateOf(unitDef('me', 'party', [], []), 0, 0);
    const big = stateOf(unitDef('big', 'enemy', [], [], { size: 2 }), 4, 0, { size: 2 });
    const caster = stateOf(unitDef('mage', 'enemy', [], []), 3, 3, { casts: true, reach: 5 });
    const summon = stateOf(unitDef('pet', 'enemy', [], []), 2, 2, { owner: 'x' });
    const weak = stateOf(unitDef('weak', 'enemy', [], [], { resist: { fire: -10 } }), 1, 3, {
      resist: { fire: -10 },
    });
    me.lastAttacker = 'mage';
    const units = [me, big, caster, summon, weak];
    const all: Aim[] = units.slice(1).map((u) => ({ unit: u, box: u, victims: 1 }));
    const ids = (kind: string) =>
      pickAims(units, me, all, [{ kind }], 'enemy', bolt).map((a) => a.unit!.id);
    expect(ids('is_big')).toEqual(['big']);
    expect(ids('is_caster')).toEqual(['mage']);
    expect(ids('is_ranged')).toEqual(['mage']);
    expect(ids('is_summon')).toEqual(['pet']);
    expect(ids('attacked_me')).toEqual(['mage']);
    expect(ids('weak_to_skill')).toEqual(['weak']);
  });
});
