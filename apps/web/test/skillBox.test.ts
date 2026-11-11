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
import {
  cardAttr,
  describeSkill,
  doesLine,
  powerPct,
  skillCard,
  skillTip,
  slotTip,
  statusText,
} from '../src/lib/manage/skillTips.ts';

const skill = (id: string, home: string, row: number, col: number, over = {}): SkillInfo =>
  ({
    id,
    targets: ['enemy'],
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

describe('the skill card', () => {
  it('has the head, level bar, stats, power split and the next level of a learned skill', () => {
    const c = skillCard(CATALOG[0]!, hero(), { note: 'Click to carry it.' });
    expect(c.name).toBe('EMBER');
    expect(c.initials).toBe('EM');
    expect(c.levelText).toBe('Level 3 of 10');
    expect(c.progress).toBeCloseTo(5 / 40);
    expect(c.stats.map((s) => s.label)).toEqual(['Type', 'Range', 'Mana', 'Cooldown']);
    expect(c.power).toMatchObject({
      total: 14,
      fromLevel: 10,
      fromClass: 4,
      classLevel: 4,
      cls: 'Mage',
    });
    expect(c.next).toMatch(/Next level: \+5% power/);
    expect(c.needs).toEqual([]);
    expect(c.output).toBeNull();
    expect(c.description[0]).toMatch(/Hits one enemy with magic up to 4 tiles away/);
    expect(c.note).toBe('Click to carry it.');
  });

  it('lists what a skill that is not learned yet needs, and has no power', () => {
    const m = hero({
      locked: [{ skill: 'fireball', missing: 'Mage level 10 (have 4), Ember level 2 (have 1)' }],
    });
    const c = skillCard(CATALOG[1]!, m);
    expect(c.levelText).toBe('Not learned yet');
    expect(c.progress).toBeNull();
    expect(c.power).toBeNull();
    expect(c.needs).toEqual(['Mage level 10 (have 4)', 'Ember level 2 (have 1)']);
  });

  it('marks passive skills and the top level, and round-trips through the data-card attribute', () => {
    expect(skillCard(CATALOG[2]!, hero()).stats[0]).toEqual({
      label: 'Type',
      value: 'Passive, always on',
    });
    const top = hero({ skillLevels: { ember: { level: 10, xp: 0, next: null } } });
    expect(skillCard(CATALOG[0]!, top).next).toBe('Maximum level reached.');
    expect(JSON.parse(cardAttr(CATALOG[0]!, hero())).name).toBe('EMBER');
  });
});

describe('what a skill card says it does', () => {
  it('shows the damage range the server worked out, with its type', () => {
    const m = hero({ skillOutput: { ember: { min: 87, max: 109, type: 'fire', heal: false } } });
    expect(skillCard(CATALOG[0]!, m).output).toMatchObject({
      min: 87,
      max: 109,
      label: 'Fire damage',
      heal: false,
    });
    const heal = hero({ skillOutput: { ember: { min: 20, max: 26, type: null, heal: true } } });
    expect(skillCard(CATALOG[0]!, heal).output).toMatchObject({ label: 'healing', heal: true });
  });

  it('says what a buff does: the stat, the amount and how long', () => {
    const cry = skill('war_cry', 'warrior', 3, 0, {
      kind: 'status',
      damageType: null,
      range: 1,
      side: 'self',
      status: { id: 'war_cry', kind: 'mod', duration: 3, stat: 'damage', amount: 25 },
    });
    expect(statusText(cry)).toBe('You get +25% damage dealt for 3 rounds.');
    expect(describeSkill(cry)).toEqual(['You get +25% damage dealt for 3 rounds.']);
    const slow = skill('chill', 'mage', 1, 0, {
      side: 'enemy',
      status: { id: 'chill', kind: 'mod', duration: 2, stat: 'speed', amount: -4 },
      statusChance: 50,
    });
    expect(describeSkill(slow).at(-1)).toBe(
      '50% chance: The target gets -4 initiative for 2 rounds.',
    );
  });

  it('describes area, bounce, push, dash and retreat', () => {
    const big = skill('x', 'mage', 1, 0, {
      radius: 2,
      ricochet: 2,
      push: 1,
      retreat: 2,
      dash: 3,
      teleport: true,
    });
    const text = describeSkill(big).join(' ');
    expect(text).toMatch(/every unit within 2 tiles/);
    expect(text).toMatch(/bounces to up to 2 more enemies/);
    expect(text).toMatch(/Pushes each target back 1 tile/);
    expect(text).toMatch(/step back 2 tiles/);
    expect(text).toMatch(/3 more tiles of movement/);
    expect(text).toMatch(/appear beside the target/);
  });

  it('keeps the card free of click hints and has no footer line', () => {
    const c = skillCard(CATALOG[0]!, hero()) as unknown as Record<string, unknown>;
    expect(c.foot).toBeUndefined();
    expect(JSON.stringify(c)).not.toMatch(/Click to/);
  });
});
