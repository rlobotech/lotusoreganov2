import type { AiRuleInfo } from '@game/shared';
import { describe, expect, it } from 'vitest';
import {
  blankCondition,
  conditionsFor,
  dropDraft,
  swapDrafts,
  swapped,
  targetsOf,
  withSkill,
  withTarget,
} from '../src/lib/manage/aiView.ts';

const skills = [
  { id: 'slash', targets: ['enemy' as const] },
  { id: 'fireball', targets: ['enemy' as const, 'ground' as const] },
  { id: 'war_cry', targets: ['self' as const] },
];

describe('the row editor helpers', () => {
  it('lists what a row can aim at', () => {
    expect(targetsOf('wait', skills)).toEqual([]);
    expect(targetsOf('weapon_attack', skills)).toEqual(['enemy']);
    expect(targetsOf('fireball', skills)).toEqual(['enemy', 'ground']);
  });

  it('a new skill clears the row but keeps the switch and aims at the first target', () => {
    const row: AiRuleInfo = {
      skill: 'slash',
      on: false,
      conditions: [{ kind: 'closest' }],
      after: { mode: 'kite' },
    };
    expect(withSkill(row, 'fireball', skills)).toEqual({
      skill: 'fireball',
      on: false,
      target: 'enemy',
    });
    expect(withSkill({ skill: 'slash' }, 'wait', skills)).toEqual({ skill: 'wait' });
  });

  it('a new target drops the conditions that do not fit it', () => {
    const row: AiRuleInfo = {
      skill: 'fireball',
      target: 'enemy',
      conditions: [
        { kind: 'lowest_hp' },
        { kind: 'closest' },
        { kind: 'self_hp_below', value: 40 },
      ],
    };
    const ground = withTarget(row, 'ground');
    expect(ground.target).toBe('ground');
    expect(ground.conditions?.map((c) => c.kind)).toEqual(['closest', 'self_hp_below']);
    expect(conditionsFor('ground').some((c) => c.kind === 'most_targets')).toBe(true);
    expect(conditionsFor('enemy').some((c) => c.kind === 'most_targets')).toBe(false);
  });

  it('a new condition starts with its value', () => {
    expect(blankCondition('closest')).toEqual({ kind: 'closest' });
    expect(blankCondition('hp_below')).toEqual({ kind: 'hp_below', value: 50 });
    expect(blankCondition('has_status')).toEqual({ kind: 'has_status', value: 'poison' });
  });

  it('keeps open editors with their rows when rows move or go', () => {
    expect(swapped(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(swapped(['a', 'b'], 1, 2)).toEqual(['a', 'b']);
    expect(swapDrafts({ 0: 'x' }, 0, 1)).toEqual({ 1: 'x' });
    expect(dropDraft({ 0: 'a', 1: 'b', 2: 'c' }, 1)).toEqual({ 0: 'a', 1: 'c' });
  });
});
