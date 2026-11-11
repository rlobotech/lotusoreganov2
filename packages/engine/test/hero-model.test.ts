import { describe, expect, it } from 'vitest';
import { skillCost } from '../src/ai.ts';
import {
  deriveHero,
  deriveUnit,
  HERO,
  hpMult,
  scalingAttr,
  skillAttrMult,
  weaponAttr,
} from '../src/scaling.ts';
import { hitChanceBetween } from '../src/stats.ts';
import type { SkillDef } from '../src/types.ts';
import { melee, bolt, stateOf, unitDef } from './helpers.ts';

const ten = { str: 10, dex: 10, int: 10, vit: 10, energy: 10 };
const hero = (over: Parameters<typeof unitDef>[4] = {}) =>
  unitDef('h', 'party', ['attack'], [{ skill: 'attack' }], {
    model: 'hero',
    level: 1,
    attributes: ten,
    ...over,
  });

describe('the hero stat model', () => {
  it('gives every fresh hero the same numbers: 110 health, 100 mana, 5% evasion and crit', () => {
    const d = deriveHero(ten, 1);
    expect(d).toMatchObject({
      maxHp: 110,
      maxMana: 100,
      move: 3,
      speed: 10,
      evasion: 5,
      crit: 5,
      accuracy: 0,
      manaRegen: 5,
    });
  });

  it('adds 1% health per point of Vitality and scales with level', () => {
    expect(deriveHero({ ...ten, vit: 40 }, 1).maxHp).toBe(140);
    expect(deriveHero(ten, 11).maxHp).toBe(Math.round(100 * (1 + 10 * HERO.hpPerLevel) * 1.1));
  });

  it('regenerates 0.5% of max mana per Energy point, and gear adds flat mana and other bonuses', () => {
    expect(deriveHero({ ...ten, energy: 30 }, 1).manaRegen).toBe(15);
    const d = deriveHero(ten, 1, {
      mana: 50,
      evasion: 3,
      crit: 2,
      initiative: 4,
      accuracy: 6,
      move: 1,
    });
    expect(d).toMatchObject({
      maxMana: 150,
      manaRegen: 8,
      evasion: 8,
      crit: 7,
      speed: 14,
      accuracy: 6,
      move: 4,
    });
  });

  it('is picked by the unit definition; everything else keeps the older formulas', () => {
    expect(deriveUnit(hero()).maxHp).toBe(110);
    const monster = unitDef('m', 'enemy', ['attack'], [], { level: 5 });
    expect(deriveUnit(monster).maxHp).toBe(
      Math.round((18 + 3.5 * monster.attributes.vit) * hpMult(5)),
    );
  });
});

describe('what an attribute powers', () => {
  const spell: SkillDef = { ...bolt, source: 'spell' };
  const heal: SkillDef = { ...bolt, kind: 'heal', source: 'spell', side: 'ally' };

  it('maps weapons to Strength, Dexterity or Intelligence', () => {
    for (const k of ['sword', 'axe', 'mace', 'hammer'] as const) expect(weaponAttr(k)).toBe('str');
    for (const k of ['dagger', 'bow'] as const) expect(weaponAttr(k)).toBe('dex');
    expect(weaponAttr('staff')).toBe('int');
    expect(weaponAttr(undefined)).toBeUndefined();
  });

  it('scales a weapon skill by the weapon held, and spells and heals by Intelligence', () => {
    expect(scalingAttr({ weaponKind: 'dagger' }, melee)).toBe('dex');
    expect(scalingAttr({ weaponKind: 'axe' }, melee)).toBe('str');
    expect(scalingAttr({ weaponKind: 'staff' }, melee)).toBe('int');
    expect(scalingAttr({ weaponKind: 'axe' }, spell)).toBe('int');
    expect(scalingAttr({ weaponKind: 'axe' }, heal)).toBe('int');
  });

  it('gives a hero +1% per point (10 points = 1.10) and others the older 2% of the skill attribute', () => {
    const h = hero({ attributes: { ...ten, str: 33 }, weaponKind: 'sword' });
    expect(skillAttrMult(h, melee)).toBeCloseTo(1.33);
    const dag = hero({ attributes: { ...ten, dex: 50 }, weaponKind: 'dagger' });
    expect(skillAttrMult(dag, melee)).toBeCloseTo(1.5);
    const monster = unitDef('m', 'enemy', ['attack'], [], { attributes: { ...ten, str: 20 } });
    expect(skillAttrMult(monster, melee)).toBeCloseTo(1 + 20 * 0.02);
  });
});

describe('hit chance with the hero model', () => {
  it('is 100% minus the hero’s evasion, between 5% and 95%', () => {
    const monster = stateOf(unitDef('m', 'enemy', ['attack'], []), 0, 0);
    const h = stateOf(hero(), 1, 0);
    expect(hitChanceBetween(monster, h)).toBe(95);
    const nimble = stateOf(hero({ bonus: { evasion: 30 } }), 1, 0);
    expect(hitChanceBetween(monster, nimble)).toBe(65);
    const ghost = stateOf(hero({ bonus: { evasion: 200 } }), 1, 0);
    expect(hitChanceBetween(monster, ghost)).toBe(5);
  });

  it('adds the attacker’s accuracy bonus and statuses add percent points of evasion', () => {
    const target = stateOf(hero({ bonus: { evasion: 20 } }), 1, 0);
    const sharp = stateOf(hero({ bonus: { accuracy: 10 } }), 0, 0);
    expect(hitChanceBetween(sharp, target)).toBe(85);
    target.statuses.push({
      def: { id: 'fortify', kind: 'mod', duration: 3, stat: 'evasion', amount: 20 },
      remaining: 3,
      source: 'x',
      amount: 0,
    });
    expect(hitChanceBetween(sharp, target)).toBe(65);
  });

  it('turns a monster’s evasion into a percent (its own accuracy against its evasion)', () => {
    const m = stateOf(unitDef('m', 'enemy', ['attack'], []), 1, 0);
    const h = stateOf(hero(), 0, 0);
    const chance = hitChanceBetween(h, m);
    expect(chance).toBeGreaterThanOrEqual(5);
    expect(chance).toBeLessThanOrEqual(95);
    // a monster against another monster keeps the older duel
    const m2 = stateOf(unitDef('m2', 'party', ['attack'], []), 0, 0);
    expect(hitChanceBetween(m2, m)).toBeGreaterThanOrEqual(5);
  });
});

describe('mana costs', () => {
  it('stay as written for heroes and grow with level for the others', () => {
    const skill: SkillDef = { ...bolt, manaCost: 10 };
    expect(skillCost(stateOf(hero({ level: 50 }), 0, 0), skill)).toBe(10);
    const m = stateOf(unitDef('m', 'enemy', [], [], { level: 11 }), 0, 0);
    expect(skillCost(m, skill)).toBe(20);
  });
});
