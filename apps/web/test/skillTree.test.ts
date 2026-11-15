import type { MemberInfo, SkillInfo } from '@game/shared';
import { describe, expect, it } from 'vitest';
import {
  iconState,
  initials,
  rowLevels,
  rowTops,
  treeLayout,
} from '../src/lib/manage/skillTree.ts';

const sk = (
  id: string,
  home: string,
  row: number,
  col: number,
  skills: Record<string, number> = {},
  name = id,
): SkillInfo => ({ id, name, home, row, col, requires: { skills } }) as unknown as SkillInfo;

const CATALOG = [
  sk('slash', 'warrior', 1, 2),
  sk('stance', 'warrior', 2, 1),
  sk('power', 'warrior', 3, 2, { slash: 2 }),
  sk('lunge', 'warrior', 4, 2, { power: 2 }),
  sk('ember', 'mage', 1, 0),
  // A skill that needs a skill of another class gets no arrow in this tree.
  sk('hybrid', 'mage', 2, 0, { slash: 1 }),
];

const hero = (over: Partial<MemberInfo> = {}): MemberInfo =>
  ({
    skills: ['slash'],
    equipped: [],
    classSkills: [
      { id: 'warrior', name: 'Warrior', level: 1, max: 100, open: true },
      { id: 'mage', name: 'Mage', level: 0, max: 100, open: false },
    ],
    ...over,
  }) as MemberInfo;

describe('the layout of a class tree', () => {
  it('puts every skill of the class in its row and column, top to bottom', () => {
    const l = treeLayout(CATALOG, 'warrior');
    expect(l.rows).toBe(4);
    expect(l.cells.map((c) => [c.skill.id, c.row, c.col])).toEqual([
      ['slash', 0, 2],
      ['stance', 1, 1],
      ['power', 2, 2],
      ['lunge', 3, 2],
    ]);
  });

  it('draws an arrow for each skill a skill needs inside the tree, with the level it needs', () => {
    expect(treeLayout(CATALOG, 'warrior').arrows).toEqual([
      { from: 'slash', to: 'power', level: 2 },
      { from: 'power', to: 'lunge', level: 2 },
    ]);
    expect(treeLayout(CATALOG, 'mage').arrows).toEqual([]);
  });

  it('is empty for a class without skills', () => {
    expect(treeLayout(CATALOG, 'rogue')).toEqual({ rows: 0, cells: [], arrows: [] });
  });

  it('labels the rows with the class level they open at, 5 more each', () => {
    expect(rowLevels(4)).toEqual([0, 5, 10, 15]);
    expect(rowLevels(0)).toEqual([]);
  });
});

describe('icons', () => {
  it('are carried, learned, reachable (row open) or locked (row not open yet)', () => {
    const m = hero({ skills: ['slash', 'stance'], equipped: ['slash'] });
    expect(iconState(CATALOG[0]!, m)).toBe('carried');
    expect(iconState(CATALOG[1]!, m)).toBe('learned');
    // Row 3 asks for class level 10: the hero has 1.
    expect(iconState(CATALOG[2]!, m)).toBe('locked');
    const high = hero({
      classSkills: [{ id: 'warrior', name: 'Warrior', level: 12, max: 100, open: true }],
    });
    expect(iconState(CATALOG[2]!, high)).toBe('reachable');
    expect(iconState(CATALOG[3]!, high)).toBe('locked');
  });

  it('have two letters until the real icons exist', () => {
    expect(initials('Fire Bolt')).toBe('FB');
    expect(initials('Slash')).toBe('SL');
    expect(initials('Sword One Hand Mastery')).toBe('SO');
  });
});

describe('empty rows', () => {
  it('are thin gaps: only rows with skills are full height', () => {
    const layout = { rows: 4, cells: [{ row: 0 }, { row: 3 }] as never };
    expect(rowTops(layout, 60, 10)).toEqual({
      tops: [0, 60, 70, 80],
      heights: [60, 10, 10, 60],
      total: 140,
    });
  });
});
