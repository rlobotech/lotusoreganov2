import type { MemberInfo, SkillInfo } from '@game/shared';
import { describe, expect, it } from 'vitest';
import {
  availableGroups,
  clickAction,
  dropAction,
  hasRoom,
  SLOT_COUNT,
  slotsOf,
} from '../src/lib/manage/skillBox.ts';
import { doesLine, powerPct, skillTip, slotTip } from '../src/lib/manage/skillTips.ts';

const skill = (id: string, home: string, row: number, col: number, over = {}): SkillInfo =>
  ({
    id,
    name: id.toUpperCase(),
    home,
    row,
    col,
    kind: 'damage',
    source: 'spell',
    damageType: 'fire',
    range: 4,
    manaCost: 6,
    cooldown: 2,
    side: 'enemy',
    measure: 'damage',
    needs: [],
    requires: {},
    usable: true,
    attr: 'int',
    power: 1,
    ...over,
  }) as SkillInfo;

const CATALOG = [
  skill('ember', 'mage', 1, 0),
  skill('fireball', 'mage', 3, 0, { needs: ['Mage level 10', 'Fire Bolt level 2'] }),
  skill('arcane', 'mage', 1, 2, { passive: true }),
  skill('dash', 'rogue', 1, 2, { kind: 'status', damageType: null, range: 1, side: 'self' }),
  skill('nick', 'rogue', 1, 1),
];

const hero = (over: Partial<MemberInfo> = {}): MemberInfo =>
  ({
    name: 'Lyra',
    mine: true,
    skills: ['attack', 'ember', 'arcane', 'dash', 'nick'],
    skillLevels: { ember: { level: 3, xp: 5, next: 40 }, arcane: { level: 1, xp: 0, next: 12 } },
    equipped: ['ember'],
    equipLimit: 6,
    skillIssues: {},
    locked: [],
    classSkills: [
      { id: 'mage', name: 'Mage', level: 4, max: 100, open: true },
      { id: 'rogue', name: 'Rogue', level: 7, max: 100, open: true },
      { id: 'warrior', name: 'Warrior', level: 0, max: 100, open: false },
    ],
    ...over,
  }) as MemberInfo;

describe('the active skill boxes', () => {
  it('draw eight boxes: the carried skills, empty ones, then locked ones', () => {
    const slots = slotsOf(hero());
    expect(slots).toHaveLength(SLOT_COUNT);
    expect(SLOT_COUNT).toBe(8);
    expect(slots.map((s) => s.skill)).toEqual(['ember', null, null, null, null, null, null, null]);
    expect(slots.map((s) => s.locked)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
  });

  it('open the seventh box at level 30 and the eighth at level 60', () => {
    expect(slotsOf(hero({ equipLimit: 7 })).filter((s) => s.locked)).toHaveLength(1);
    expect(slotsOf(hero({ equipLimit: 8 })).filter((s) => s.locked)).toHaveLength(0);
    expect(slotTip(6, hero())).toMatch(/level 30/);
    expect(slotTip(7, hero())).toMatch(/level 60/);
    expect(slotTip(2, hero())).toMatch(/Empty/);
  });

  it('know when the set is full', () => {
    expect(hasRoom(hero())).toBe(true);
    expect(hasRoom(hero({ equipped: ['a', 'b', 'c', 'd', 'e', 'f'] }))).toBe(false);
  });
});

describe('the available skills', () => {
  it('are the learned skills that are not passive, by class, the highest class level first', () => {
    const groups = availableGroups(hero(), CATALOG);
    expect(groups.map((g) => g.name)).toEqual(['Rogue', 'Mage']);
    expect(groups[0]!.skills.map((s) => s.id)).toEqual(['nick', 'dash']);
    // The passive mastery and the skill that is not learned yet are left out; so is a class with nothing.
    expect(groups[1]!.skills.map((s) => s.id)).toEqual(['ember']);
  });

  it('list no class heading for a hero with nothing to carry', () => {
    expect(availableGroups(hero({ skills: ['attack'] }), CATALOG)).toEqual([]);
  });
});

describe('moving skills', () => {
  it('carries from the list to the boxes and puts away from the boxes to the list, nothing else', () => {
    expect(dropAction('available', 'active')).toBe('carry');
    expect(dropAction('active', 'available')).toBe('putdown');
    expect(dropAction('active', 'active')).toBeNull();
    expect(dropAction('available', 'available')).toBeNull();
  });

  it('click: an active skill is put away, an available one is carried unless it already is', () => {
    expect(clickAction('active', true)).toBe('putdown');
    expect(clickAction('available', false)).toBe('carry');
    expect(clickAction('available', true)).toBeNull();
  });
});

describe('skill cards', () => {
  it('say the level, the power and what the next level gives', () => {
    const tip = skillTip(CATALOG[0]!, hero()).split('\n');
    expect(tip[0]).toBe('EMBER');
    expect(tip[1]).toBe('Mage · row 1 (class level 0)');
    expect(tip[2]).toBe('Level 3 of 10 · 5/40 to the next level');
    // Level 3 is +10% over level 1, and 4 class levels add 4%.
    expect(tip.join('\n')).toMatch(/Power \+14%/);
    expect(tip.join('\n')).toMatch(/Next level: \+5% power/);
    expect(powerPct(1, 0)).toBe(0);
    expect(powerPct(10, 100)).toBe(145);
  });

  it('say what a skill that is not learned yet still needs', () => {
    const m = hero({ locked: [{ skill: 'fireball', missing: 'Mage level 10 (have 4)' }] });
    const text = skillTip(CATALOG[1]!, m);
    expect(text).toMatch(/Not learned yet/);
    expect(text).toMatch(/Needs: Mage level 10 \(have 4\)/);
    expect(text).toMatch(/row 3 \(class level 10\)/);
  });

  it('mark the top level and passive skills', () => {
    const m = hero({ skillLevels: { ember: { level: 10, xp: 0, next: null } } });
    expect(skillTip(CATALOG[0]!, m)).toMatch(/Maximum level/);
    expect(doesLine(CATALOG[2]!)).toMatch(/Passive/);
    expect(doesLine(CATALOG[0]!)).toBe('Fire damage · range 4 · 6 mana · cooldown 2');
    expect(doesLine(CATALOG[3]!)).toBe('Gives an effect · self · 6 mana · cooldown 2');
  });
});
