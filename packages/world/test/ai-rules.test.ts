import { describe, expect, it } from 'vitest';
import { defaultAi } from '../src/ai-default.ts';
import {
  equipMemberSkill,
  setMemberAi,
  unequipMemberSkill,
  validateAiRules,
} from '../src/actions.ts';
import { normalizeMember, CLASSES } from '../src/progression.ts';
import { createParty } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';

const known = ['attack', 'ember', 'fireball', 'frost_shard'];
const ok = (r: unknown) => validateAiRules([r], known);

describe('AI row validation', () => {
  it('accepts targets, conditions, moves, wait and the weapon attack', () => {
    expect(ok({ skill: 'weapon_attack', target: 'enemy' })).toBeNull();
    expect(ok({ skill: 'wait', conditions: [{ kind: 'self_hp_below', value: 20 }] })).toBeNull();
    expect(
      ok({
        skill: 'ember',
        on: false,
        target: 'enemy',
        conditions: [
          { kind: 'closest', required: false },
          { kind: 'hp_below', value: 50 },
          { kind: 'lacks_status', value: 'burn' },
          { kind: 'self_mana_above', value: 10 },
        ],
        before: { mode: 'keep_range', value: 4 },
        after: { mode: 'away', ignoreFreeHits: true },
      }),
    ).toBeNull();
  });

  it('knows which targets a skill can aim at', () => {
    expect(ok({ skill: 'ember', target: 'self' })).toMatch(/cannot aim/);
    expect(ok({ skill: 'weapon_attack', target: 'ground' })).toMatch(/cannot aim/);
    expect(ok({ skill: 'wait', target: 'enemy' })).toMatch(/cannot aim/);
    expect(ok({ skill: 'ember', target: 'sky' })).toMatch(/unknown target/);
  });

  it('rejects bad conditions and moves with a message', () => {
    expect(ok({ skill: 'ember', conditions: [{ kind: 'nope' }] })).toMatch(/unknown condition/);
    expect(ok({ skill: 'ember', conditions: [{ kind: 'hp_below', value: 120 }] })).toMatch(
      /0 to 100/,
    );
    expect(ok({ skill: 'ember', conditions: [{ kind: 'has_status' }] })).toMatch(/needs a status/);
    expect(ok({ skill: 'ember', conditions: [{ kind: 'closest', required: 'yes' }] })).toMatch(
      /bad condition/,
    );
    expect(
      ok({ skill: 'ember', conditions: Array.from({ length: 6 }, () => ({ kind: 'closest' })) }),
    ).toMatch(/at most 5/);
    // A filter on a target needs a target that has the thing: not the ground.
    expect(
      ok({ skill: 'ember', target: 'enemy', conditions: [{ kind: 'hits_at_least', value: 2 }] }),
    ).toMatch(/does not fit/);
    expect(ok({ skill: 'ember', before: { mode: 'fly' } })).toMatch(/unknown move/);
    expect(ok({ skill: 'ember', before: { mode: 'keep_range' } })).toMatch(/1 to 12/);
    expect(ok({ skill: 'wait', before: { mode: 'toward' } })).toMatch(/does not move/);
    expect(ok({ skill: 'heal' })).toMatch(/unknown skill|not active/);
  });

  it('saving keeps the known fields and drops anything unknown', () => {
    const p = createParty({
      id: 'p',
      name: 'T',
      seed: 1,
      now: 0,
      world: W,
      members: [
        { name: 'M', race: 'elf', cls: 'mage' },
        { name: 'W', race: 'human', cls: 'warrior' },
      ],
    });
    const rules = [
      {
        skill: 'ember',
        target: 'enemy',
        conditions: [{ kind: 'lowest_hp', required: false, junk: 1 }],
        before: { mode: 'toward', value: 9, ignoreFreeHits: false, extra: 1 },
        hacked: true,
      },
    ];
    expect(setMemberAi(p, 'm1', rules)).toEqual({ ok: true });
    expect(p.members[0]!.ai).toEqual([
      {
        skill: 'ember',
        target: 'enemy',
        conditions: [{ kind: 'lowest_hp', required: false }],
        before: { mode: 'toward' },
      },
    ]);
  });
});

describe('the default AI', () => {
  it('is valid for every class and ends with a weapon attack on the closest enemy', () => {
    for (const id of Object.keys(CLASSES)) {
      const p = createParty({
        id: 'p',
        name: 'T',
        seed: 1,
        now: 0,
        world: W,
        members: [
          { name: 'X', race: 'human', cls: id as keyof typeof CLASSES },
          { name: 'Y', race: 'human', cls: 'warrior' },
        ],
      });
      const m = p.members[0]!;
      expect(validateAiRules(m.ai, m.skills), id).toBeNull();
      const last = m.ai[m.ai.length - 1]!;
      expect(last).toMatchObject({ skill: 'weapon_attack', target: 'enemy' });
      expect(m.ai).toEqual(defaultAi(m));
    }
  });

  it('has a row for every active skill: buffs first, then heals, then attacks', () => {
    const rows = defaultAi({ equipped: ['attack', 'ember', 'frost_shard', 'heal', 'summon_imp'] });
    expect(rows.map((r) => r.skill)).toEqual([
      'summon_imp',
      'heal',
      expect.stringMatching(/ember|frost_shard/),
      expect.stringMatching(/ember|frost_shard/),
      'weapon_attack',
    ]);
    expect(rows[1]).toMatchObject({ target: 'ally' });
  });

  it('aims area skills at the ground', () => {
    const rows = defaultAi({ equipped: ['fireball'] });
    expect(rows[0]).toMatchObject({
      skill: 'fireball',
      target: 'ground',
      conditions: [{ kind: 'most_targets', required: false }],
    });
  });
});

describe('heroes saved with the first AI', () => {
  it('start over with the default rows', () => {
    const p = createParty({
      id: 'p',
      name: 'T',
      seed: 1,
      now: 0,
      world: W,
      members: [
        { name: 'W', race: 'human', cls: 'warrior' },
        { name: 'Y', race: 'human', cls: 'mage' },
      ],
    });
    const m = p.members[0]!;
    // What an old save looks like: a rule in the first shape and no model number.
    (m as unknown as { ai: unknown[] }).ai = [{ skill: 'sword_slash', order: 'lowest_hp' }];
    delete m.aiModel;
    normalizeMember(m, p.level);
    expect(m.aiModel).toBe(3);
    expect(m.ai).toEqual(defaultAi(m));
    // Saved again with the new rows, they stay.
    m.ai = [{ skill: 'weapon_attack' }];
    normalizeMember(m, p.level);
    expect(m.ai).toEqual([{ skill: 'weapon_attack' }]);
  });
});

describe('the AI follows the carried skills', () => {
  const mk = () =>
    createParty({
      id: 'p',
      name: 'T',
      seed: 1,
      now: 0,
      world: W,
      members: [
        { name: 'M', race: 'elf', cls: 'mage' },
        { name: 'W', race: 'human', cls: 'warrior' },
      ],
    });
  const uses = (m: { ai: Array<{ skill: string }> }, id: string) =>
    m.ai.some((r) => r.skill === id);

  it('the default AI has a row for each carried skill and the weapon attack last', () => {
    const m = mk().members[0]!;
    for (const id of m.equipped) expect(uses(m, id)).toBe(true);
    expect(m.ai[m.ai.length - 1]!.skill).toBe('weapon_attack');
    expect(uses(m, 'attack')).toBe(false);
  });

  it('the AI cannot use a skill that is not carried, nor the basic attack skill', () => {
    expect(validateAiRules([{ skill: 'ember' }], ['ember'])).toBeNull();
    expect(validateAiRules([{ skill: 'ember' }], [])).toMatch(/not active/);
    expect(validateAiRules([{ skill: 'attack' }], ['attack'])).toMatch(/weapon attack/);
  });

  it('putting a skill away removes its rows; carrying it adds a row above the last weapon attack', () => {
    const p = mk();
    const m = p.members[0]!;
    expect(uses(m, 'ember')).toBe(true);
    expect(unequipMemberSkill(p, m.id, 'ember')).toEqual({ ok: true });
    expect(uses(m, 'ember')).toBe(false);
    expect(equipMemberSkill(p, m.id, 'ember')).toEqual({ ok: true });
    expect(uses(m, 'ember')).toBe(true);
    expect(m.ai[m.ai.length - 1]!.skill).toBe('weapon_attack');
    expect(m.ai[m.ai.length - 2]!.skill).toBe('ember');
  });

  it('with auto-add off carrying a skill adds nothing, and the switch is saved with the rows', () => {
    const p = mk();
    const m = p.members[0]!;
    expect(setMemberAi(p, m.id, [{ skill: 'weapon_attack' }], undefined, false)).toEqual({
      ok: true,
    });
    expect(m.aiAutoAdd).toBe(false);
    unequipMemberSkill(p, m.id, 'ember');
    equipMemberSkill(p, m.id, 'ember');
    expect(m.ai).toEqual([{ skill: 'weapon_attack' }]);
    // Left out, the switch stays as it was.
    setMemberAi(p, m.id, [{ skill: 'weapon_attack' }]);
    expect(m.aiAutoAdd).toBe(false);
  });
});

describe('row timing and the new conditions', () => {
  it('a row keeps its wait and gap, within 0 to 20 rounds', () => {
    expect(validateAiRules([{ skill: 'weapon_attack', wait: 2, every: 4 }], [])).toBeNull();
    expect(validateAiRules([{ skill: 'weapon_attack', every: 25 }], [])).toMatch(/0 to 20/);
    expect(validateAiRules([{ skill: 'weapon_attack', wait: -1 }], [])).toMatch(/0 to 20/);
  });

  it('checks the values of the new conditions', () => {
    const row = (kind: string, value?: number | string) => [
      { skill: 'weapon_attack', conditions: [{ kind, ...(value !== undefined ? { value } : {}) }] },
    ];
    expect(validateAiRules(row('round_at_least', 30), [])).toBeNull();
    expect(validateAiRules(row('round_at_least', 60), [])).toMatch(/1 to 50/);
    expect(validateAiRules(row('on_ground', 'water'), [])).toBeNull();
    expect(validateAiRules(row('on_ground', 'lava'), [])).toMatch(/needs a ground/);
    expect(validateAiRules(row('is_caster'), [])).toBeNull();
  });
});
