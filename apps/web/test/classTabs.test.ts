import { describe, expect, it } from 'vitest';
import { orderedClassTabs, stepTab } from '../src/lib/manage/classTabs.ts';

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
