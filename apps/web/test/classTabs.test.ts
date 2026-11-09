import { describe, expect, it } from 'vitest';
import {
  classTreeView,
  missingFor,
  orderedClassTabs,
  stepTab,
} from '../src/lib/manage/classTabs.ts';

const cs = (id: string, level: number) => ({ id, name: id, level });

describe('class tabs of a character', () => {
  const all = [cs('warrior', 5), cs('mage', 0), cs('rogue', 12), cs('priest', 5), cs('ranger', 0)];

  it('go from the highest class level down and hide the trees at level 0', () => {
    expect(orderedClassTabs(all, 'warrior').map((t) => t.id)).toEqual([
      'rogue',
      'warrior',
      'priest',
    ]);
  });

  it('put the own class first on a tie, then follow the game order', () => {
    expect(orderedClassTabs(all, 'priest').map((t) => t.id)).toEqual([
      'rogue',
      'priest',
      'warrior',
    ]);
  });

  it('never leave a character without a tab', () => {
    expect(orderedClassTabs([cs('mage', 0), cs('rogue', 0)], 'rogue').map((t) => t.id)).toEqual([
      'rogue',
    ]);
    expect(orderedClassTabs([], 'rogue')).toEqual([]);
  });

  it('turn like a wheel: after the last tab comes the first, before the first the last', () => {
    const ids = ['a', 'b', 'c'];
    expect(stepTab(ids, 'a', 1)).toBe('b');
    expect(stepTab(ids, 'c', 1)).toBe('a');
    expect(stepTab(ids, 'a', -1)).toBe('c');
    expect(stepTab(ids, 'zzz', 1)).toBe('a');
    expect(stepTab([], 'a', 1)).toBe('a');
  });
});

describe('the tree of one class', () => {
  const sk = (id: string, home: string, requires = {}) => ({ id, home, requires });
  const skills = [
    sk('start1', 'mage'),
    sk('start2', 'mage'),
    sk('child', 'mage', { skills: { start1: 2 } }),
    sk('deep', 'mage', { skills: { child: 2 }, classes: { mage: 25 } }),
    sk('late', 'mage', { classes: { mage: 80 } }),
    sk('other', 'rogue'),
    sk('crossed', 'mage', { skills: { other: 3 } }),
  ];
  const view = classTreeView(skills, 'mage');
  const tier = (id: string) => view.nodes.find((n) => n.id === id)!.tier;

  it('holds only the skills of that class, starters at the top and harder ones lower', () => {
    expect(view.nodes.map((n) => n.id).sort()).toEqual([
      'child',
      'crossed',
      'deep',
      'late',
      'start1',
      'start2',
    ]);
    expect(tier('start1')).toBe(0);
    expect(tier('start2')).toBe(0);
    expect(tier('child')).toBe(1);
    expect(tier('deep')).toBe(2);
    expect(tier('late')).toBe(4); // class level 80
    // A skill needed from another tree does not move it down (it is shown as text).
    expect(tier('crossed')).toBe(0);
    expect(view.tiers).toBe(5);
  });

  it('draws lines only to skills of the same tree', () => {
    expect(view.edges).toEqual([
      { from: 'start1', to: 'child' },
      { from: 'child', to: 'deep' },
    ]);
  });

  it('keeps a child under its parent and survives a loop', () => {
    const a = view.nodes.find((n) => n.id === 'start1')!;
    const c = view.nodes.find((n) => n.id === 'child')!;
    expect(c.col / c.cols).toBeGreaterThanOrEqual(0);
    expect(a.tier).toBeLessThan(c.tier);
    const loop = classTreeView(
      [sk('x', 'mage', { skills: { y: 1 } }), sk('y', 'mage', { skills: { x: 1 } })],
      'mage',
    );
    expect(loop.nodes).toHaveLength(2);
  });
});

describe('what a skill still needs', () => {
  const names = (id: string) => id.replace('_', ' ');
  const state = (level: number, levels: Record<string, number>, classLevel = 0) => ({
    level,
    skillLevels: Object.fromEntries(Object.entries(levels).map(([k, v]) => [k, { level: v }])),
    classLevel: () => classLevel,
  });
  const wall = {
    home: 'mage',
    requires: { charLevel: 15, classes: { mage: 20 }, skills: { ice_shard: 5, rain: 3 } },
  };

  it('lists everything missing, and nothing once it is met', () => {
    expect(missingFor(wall, names, state(10, { ice_shard: 2 }, 8))).toEqual([
      'character level 15 (have 10)',
      'Mage level 20 (have 8)',
      'ice shard level 5 (have 2)',
      'rain level 3 (have 0)',
    ]);
    expect(missingFor(wall, names, state(15, { ice_shard: 5, rain: 3 }, 20))).toEqual([]);
  });

  it('names the class of a required skill that is in another tree', () => {
    const skill = { home: 'necromancer', requires: { skills: { fire_aura: 3, summon_x: 1 } } };
    const out = missingFor(skill, names, {
      ...state(1, {}),
      homeOf: (id) => (id === 'fire_aura' ? 'mage' : 'necromancer'),
    });
    expect(out).toEqual(['fire aura (Mage) level 3 (have 0)', 'summon x level 1 (have 0)']);
  });
});
