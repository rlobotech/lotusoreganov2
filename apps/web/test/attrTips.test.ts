import type { MemberInfo } from '@game/shared';
import { describe, expect, it } from 'vitest';
import {
  attributeTip,
  combatTip,
  healthTip,
  manaTip,
  plusTip,
  resistTip,
  weaponAttribute,
  weaponTip,
} from '../src/lib/manage/attrTips.ts';

const attr = (str: number, dex: number, int: number, vit: number, energy: number) => ({
  str,
  dex,
  int,
  vit,
  energy,
});

const hero = (over: Partial<MemberInfo> = {}): MemberInfo =>
  ({
    id: 'm1',
    name: 'Brann',
    alive: true,
    hp: 500,
    maxHp: 745,
    mana: 80,
    maxMana: 120,
    mine: true,
    points: 2,
    attributes: {
      base: attr(10, 10, 10, 10, 10),
      alloc: attr(9, 0, 0, 9, 0),
      gear: attr(18, 0, 1, 19, 1),
      total: attr(37, 10, 11, 38, 11),
    },
    derived: { speed: 12, move: 3, accuracy: 0, evasion: 8, crit: 5, manaRegen: 7 },
    combat: {
      gains: { health: 440, physical: 22, magical: 22 },
      weapon: { type: 'cut', min: 59, max: 79 },
      offWeapon: null,
      extra: [],
      resist: {},
    },
    equipment: { weapon: { name: 'Great Axe', kind: 'axe' } },
    ...over,
  }) as unknown as MemberInfo;

describe('hover card texts', () => {
  it('explain health from its parts', () => {
    const t = healthTip(hero());
    expect(t.split('\n')[0]).toBe('Health');
    expect(t).toContain('100 + 440 from levels');
    expect(t).toContain('+38% health');
    expect(t).toContain('= 745');
  });

  it('explain mana, with gear mana and the regeneration', () => {
    const t = manaTip(hero());
    expect(t).toContain('80 of 120');
    expect(t).toContain('+20 from gear');
    expect(t).toContain('Regenerates 7');
  });

  it('show the weapon, the level gain and the attribute that powers it', () => {
    const t = weaponTip(hero(), 'weapon', (x) => x);
    expect(t).toContain('Main hand: Great Axe');
    expect(t).toContain('59-79 cut');
    expect(t).toContain('+ 22 from levels');
    expect(t).toContain('= 81-101');
    expect(t).toContain('Strength 37: +37% on top');
    expect(weaponTip(hero(), 'offhand', (x) => x)).toContain('Nothing');
  });

  it('pick the attribute by weapon kind', () => {
    expect(weaponAttribute('hammer')).toBe('str');
    expect(weaponAttribute('bow')).toBe('dex');
    expect(weaponAttribute('staff')).toBe('int');
    expect(weaponAttribute(undefined)).toBeNull();
  });

  it('break an attribute into base, points and gear and say what it gives', () => {
    const t = attributeTip(hero(), 'str');
    expect(t).toContain('10 base + 9 points + 18 gear = 37');
    expect(t).toContain('+37% damage with sword, axe, mace and hammer');
    expect(t).toContain('+22 physical damage');
    expect(attributeTip(hero(), 'int')).toContain('+22 magical damage');
    expect(attributeTip(hero(), 'vit')).toContain('+440 health');
    expect(attributeTip(hero(), 'energy')).toContain('5.5% of max mana');
  });

  it('say why a + button is off', () => {
    expect(plusTip(hero(), 'str')).toContain('Spend a point on Strength');
    expect(plusTip(hero({ points: 0 }), 'str')).toContain('No points to spend');
    expect(plusTip(hero({ mine: false }), 'str')).toContain('Another player');
  });

  it('give gear’s share of the fixed combat numbers', () => {
    expect(combatTip(hero(), 'evasion')).toContain('+3 from gear');
    expect(combatTip(hero(), 'initiative')).toContain('+2 from gear');
    expect(combatTip(hero(), 'move')).not.toContain('from gear');
  });

  it('describe a resistance with and without armor', () => {
    expect(resistTip('Fire', { points: 120, pct: 18 })).toContain('18% less fire damage');
    expect(resistTip('Water', undefined)).toContain('No worn armor');
  });
});
