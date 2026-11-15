import type { AiRuleInfo } from '@game/shared';
import { describe, expect, it } from 'vitest';
import {
  blankCondition,
  carriedSkills,
  moveChips,
  moveText,
  weaponAttackTip,
  conditionsFor,
  dropDraft,
  swapDrafts,
  swapped,
  targetsOf,
  timingText,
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

describe('carried skills, weapon tip and moves in words', () => {
  const catalog = [
    { id: 'ember', targets: ['enemy' as const], passive: false },
    { id: 'mastery', targets: [] as never[], passive: true },
    { id: 'heal', targets: ['ally' as const] },
  ] as unknown as Parameters<typeof carriedSkills>[1];

  it('lists only carried skills that can be aimed, in the order carried', () => {
    expect(
      carriedSkills({ equipped: ['heal', 'mastery', 'ember', 'gone'] }, catalog).map((s) => s.id),
    ).toEqual(['heal', 'ember']);
  });

  it('the weapon attack tip shows the weapon damage with the flat gains', () => {
    const armed = {
      combat: { weapon: { type: 'Physical', min: 4, max: 8 }, gains: { physical: 2 } },
    } as unknown as Parameters<typeof weaponAttackTip>[0];
    expect(weaponAttackTip(armed)).toBe(
      'Weapon attack\nThe basic attack of the weapon in hand.\nDamage 6-10 physical',
    );
    const bare = { combat: { weapon: null, gains: { physical: 0 } } } as unknown as typeof armed;
    expect(weaponAttackTip(bare)).toMatch(/bare hands/);
  });

  it('moves read as sentences', () => {
    expect(moveText({ mode: 'keep_range', value: 4 })).toBe('Keep a range of 4 from the enemy');
    expect(moveText({ mode: 'kite', ignoreFreeHits: true })).toMatch(/\(ignores free hits\)$/);
    expect(moveChips({ skill: 'x', after: { mode: 'away' } })).toEqual([
      { when: 'After', text: 'Get away from enemies' },
    ]);
    expect(moveChips({ skill: 'x' })).toEqual([]);
  });
});

describe('row timing text', () => {
  it('says from which round and how often', () => {
    expect(timingText({})).toBe('');
    expect(timingText({ wait: 2 })).toBe('From round 3');
    expect(timingText({ every: 4 })).toBe('Every 4 rounds at most');
    expect(timingText({ wait: 1, every: 3 })).toBe('From round 2 · every 3 rounds at most');
  });
});
