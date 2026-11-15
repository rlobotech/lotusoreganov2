import { describe, expect, it } from 'vitest';
import { skillCost } from '../src/ai.ts';
import { runCombat } from '../src/combat.ts';
import {
  deriveHero,
  deriveUnit,
  hpMult,
  physicalFlat,
  unitSpellBase,
  scalingAttr,
  skillAttrMult,
  skillOutput,
  summonPower,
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
      manaRegen: 9,
    });
  });

  it('adds 1% health per point of Vitality and 20 health per level above 1', () => {
    expect(deriveHero({ ...ten, vit: 40 }, 1).maxHp).toBe(140);
    expect(deriveHero(ten, 2).maxHp).toBe(132);
    expect(deriveHero(ten, 11).maxHp).toBe(330);
    expect(deriveHero({ ...ten, vit: 100 }, 100).maxHp).toBe(Math.round((100 + 99 * 20) * 2));
  });

  it('regenerates 4% of max mana a round plus 0.5% per Energy point, and gear adds flat mana and other bonuses', () => {
    expect(deriveHero({ ...ten, energy: 30 }, 1).manaRegen).toBe(19);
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
      manaRegen: 14,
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
  it('stay as written for heroes; monsters and summons pay nothing', () => {
    const skill: SkillDef = { ...bolt, manaCost: 10 };
    expect(skillCost(stateOf(hero({ level: 50 }), 0, 0), skill)).toBe(10);
    const m = stateOf(unitDef('m', 'enemy', [], [], { level: 11 }), 0, 0);
    expect(skillCost(m, skill)).toBe(0);
  });
});

describe('flat gains per level', () => {
  const none = { str: 0, dex: 0, int: 0, vit: 10, energy: 0 };
  const duelAt = (
    level: number,
    skill: SkillDef,
    weapon = { type: 'cut' as const, min: 20, max: 20 },
  ) => {
    const events = runCombat({
      seed: 3,
      arena: {
        id: 'a',
        width: 6,
        height: 1,
        blocked: [],
        spawns: { party: [{ x: 0, y: 0 }], enemy: [{ x: 1, y: 0 }] },
      },
      skills: { x: { ...skill, id: 'x' } },
      units: [
        unitDef('h', 'party', ['x'], [{ skill: 'x' }], {
          model: 'hero',
          level,
          attributes: none,
          weapon,
          weaponKind: 'sword',
        }),
        unitDef('t', 'enemy', ['x'], [], {
          attributes: { str: 1, dex: 1, int: 1, vit: 90, energy: 1 },
        }),
      ],
    }).events;
    const hit = events.find(
      (e): e is Extract<(typeof events)[number], { t: 'damage' }> =>
        e.t === 'damage' && !e.crit && e.source === 'h',
    )!;
    return hit.amount;
  };

  it('adds 1 physical damage per level to a weapon hit', () => {
    expect(physicalFlat({ model: 'hero', level: 1 })).toBe(0);
    expect(physicalFlat({ model: 'hero', level: 11 })).toBe(10);
    expect(physicalFlat({ level: 11 })).toBe(0);
    const level1 = duelAt(1, { ...melee, power: 10 });
    const level2 = duelAt(2, { ...melee, power: 10 });
    const level11 = duelAt(11, { ...melee, power: 10 });
    expect(level2 - level1).toBe(1);
    expect(level11 - level1).toBe(10);
  });

  it('adds 1 magical damage per level to a spell, and not the older level multiplier', () => {
    expect(unitSpellBase({ model: 'hero', level: 1 })).toBe(6);
    expect(unitSpellBase({ model: 'hero', level: 11 })).toBe(16);
    expect(unitSpellBase({ level: 11 })).toBeCloseTo(6 * (1 + 10 * 0.5));
    const spell: SkillDef = { ...bolt, power: 10, source: 'spell' };
    const a = duelAt(1, spell);
    const b = duelAt(11, spell);
    // the spread of the roll makes it approximate: 10 more on a base of 6
    expect(b - a).toBeGreaterThanOrEqual(8);
    expect(b - a).toBeLessThanOrEqual(12);
  });
});

describe('summon power', () => {
  it('weakens the health and damage of a hero’s summons, and leaves monsters’ summons alone', () => {
    expect(summonPower(1)).toBeLessThan(1);
    expect(summonPower(100)).toBeLessThan(summonPower(1));
    const d = deriveUnit(unitDef('s', 'party', [], [], { level: 10 }));
    const half = deriveUnit(unitDef('s', 'party', [], [], { level: 10, power: 0.5 }));
    expect(half.maxHp).toBe(Math.round(d.maxHp * 0.5));
    expect(deriveUnit(hero({ power: 0.5 })).maxHp).toBe(deriveUnit(hero()).maxHp);
  });
});

describe('what a skill deals, for the character sheet', () => {
  it('a weapon skill is the weapon range plus the level gain, times the power and the attribute', () => {
    const h = hero({ level: 11, weapon: { min: 10, max: 15, type: 'cut' } });
    // +10 flat from 10 levels, Strength 10 is +10%
    const o = skillOutput(h, melee)!;
    expect(o).toEqual({
      min: Math.round(20 * 1.1),
      max: Math.round(25 * 1.1),
      type: 'cut',
      heal: false,
    });
    // A stronger skill (power 15) and skill level strength 1.2 scale it
    const strong = skillOutput(h, { ...melee, power: 15 }, 1.2)!;
    expect(strong.min).toBe(Math.round(20 * 1.5 * 1.2 * 1.1));
  });

  it('a spell uses the spell base with its 15% spread, and a heal has no damage type', () => {
    const h = hero({ level: 1 });
    const o = skillOutput(h, bolt)!;
    expect(o.type).toBe('fire');
    expect(o.min).toBe(Math.round(unitSpellBase(h) * 0.85 * 1.1));
    expect(o.max).toBe(Math.round(unitSpellBase(h) * 1.15 * 1.1));
    const heal = skillOutput(h, { ...bolt, kind: 'heal', side: 'ally' })!;
    expect(heal).toMatchObject({ type: null, heal: true });
  });

  it('is nothing for a skill that neither hurts nor heals', () => {
    expect(skillOutput(hero(), { ...bolt, kind: 'status' })).toBeNull();
  });
});
