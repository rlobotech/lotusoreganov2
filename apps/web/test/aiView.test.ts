import type { AiRuleInfo } from '@game/shared';
import { describe, expect, it } from 'vitest';
import {
  actionName,
  conditionsTip,
  conditionText,
  effectiveTarget,
  shownConditions,
  toggled,
} from '../src/lib/manage/aiView.ts';

const skills = [
  { id: 'slash', name: 'Slash', side: 'enemy' as const },
  { id: 'heal', name: 'Heal', side: 'ally' as const },
  { id: 'war_cry', name: 'War Cry', side: 'self' as const },
];

describe('conditions in words', () => {
  it('fills in the value: a percent, a distance, a count, a status', () => {
    expect(conditionText({ kind: 'hp_below', value: 50 })).toBe('Target HP below 50%');
    expect(conditionText({ kind: 'within', value: 3 })).toBe('Target within 3 tiles');
    expect(conditionText({ kind: 'enemies_at_least', value: 2 })).toBe(
      'At least 2 enemies are left',
    );
    expect(conditionText({ kind: 'lacks_status', value: 'poison' })).toBe(
      'Target lacks status Poison',
    );
    expect(conditionText({ kind: 'closest' })).toBe('Closest');
    expect(conditionText({ kind: 'mystery' })).toBe('mystery');
  });

  it('the overview shows the first two and counts the rest', () => {
    const row: AiRuleInfo = {
      skill: 'slash',
      conditions: [
        { kind: 'closest', required: false },
        { kind: 'hp_below', value: 40 },
        { kind: 'within', value: 2 },
        { kind: 'self_hp_above', value: 10 },
      ],
    };
    const { chips, more } = shownConditions(row);
    expect(chips.map((c) => c.text)).toEqual(['Closest', 'Target HP below 40%']);
    expect(chips.map((c) => c.optional)).toEqual([true, false]);
    expect(more).toBe(2);
    expect(conditionsTip(row).split('\n')).toEqual([
      'Conditions (4)',
      '1. Closest (if possible)',
      '2. Target HP below 40%',
      '3. Target within 2 tiles',
      '4. My HP above 10%',
    ]);
    expect(conditionsTip({ skill: 'slash' })).toMatch(/^No conditions/);
  });
});

describe('what a row does and aims at', () => {
  it('uses its own target, else the side of the skill, and nothing for wait', () => {
    expect(effectiveTarget({ skill: 'slash', target: 'ground' }, skills)).toBe('ground');
    expect(effectiveTarget({ skill: 'slash' }, skills)).toBe('enemy');
    expect(effectiveTarget({ skill: 'heal' }, skills)).toBe('ally');
    expect(effectiveTarget({ skill: 'war_cry' }, skills)).toBe('self');
    expect(effectiveTarget({ skill: 'weapon_attack' }, skills)).toBe('enemy');
    expect(effectiveTarget({ skill: 'wait' }, skills)).toBeNull();
  });

  it('names the actions', () => {
    expect(actionName('slash', skills)).toBe('Slash');
    expect(actionName('weapon_attack', skills)).toBe('Weapon attack');
    expect(actionName('wait', skills)).toBe('Wait');
  });
});

describe('the On/Off switch', () => {
  it('turns one row off and on again without touching the others', () => {
    const rows: AiRuleInfo[] = [{ skill: 'slash' }, { skill: 'heal', on: false }];
    const off = toggled(rows, 0);
    expect(off).toEqual([
      { skill: 'slash', on: false },
      { skill: 'heal', on: false },
    ]);
    expect(toggled(off, 1)).toEqual([{ skill: 'slash', on: false }, { skill: 'heal' }]);
    expect(rows[0]).toEqual({ skill: 'slash' });
  });
});
