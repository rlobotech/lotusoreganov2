import { describe, expect, it } from 'vitest';
import { enemyColumns, enemyColumnSize, enemyList } from '../src/viewer/enemyList.ts';
import type { UnitView, ViewState } from '../src/viewer/state.ts';

const u = (id: string, level: number, maxHp: number, extra: Partial<UnitView> = {}): UnitView =>
  ({ id, name: id, team: 'enemy', level, maxHp, hp: maxHp, alive: true, ...extra }) as UnitView;

const state = (units: UnitView[]): ViewState =>
  ({
    units: Object.fromEntries(units.map((x) => [x.id, x])),
    order: units.map((x) => x.id),
  }) as unknown as ViewState;

describe('enemyList', () => {
  it('puts the strongest first: level, then max HP, then log order', () => {
    const list = enemyList(
      state([u('a', 5, 20), u('b', 8, 10), u('c', 5, 30), u('d', 5, 20), u('e', 8, 50)]),
    );
    expect(list.map((x) => x.id)).toEqual(['e', 'b', 'c', 'a', 'd']);
  });

  it('puts defeated enemies last, but drops defeated summons and unborn ones', () => {
    const list = enemyList(
      state([
        u('a', 9, 90, { alive: false }),
        u('b', 1, 5),
        u('s', 9, 90, { alive: false, summoned: true }),
        u('h', 9, 90, { hidden: true }),
        { ...u('p', 9, 90), team: 'party' } as UnitView,
      ]),
    );
    expect(list.map((x) => x.id)).toEqual(['b', 'a']);
  });
});

describe('enemyColumns', () => {
  const ids = Array.from({ length: 12 }, (_, i) => i);
  it('shows one column collapsed and everybody expanded', () => {
    const c = enemyColumns(ids, 5, false);
    expect(c.columns).toEqual([[0, 1, 2, 3, 4]]);
    expect(c.hidden).toBe(7);
    expect(c.canToggle).toBe(true);
    const e = enemyColumns(ids, 5, true);
    expect(e.columns.map((x) => x.length)).toEqual([5, 5, 2]);
    expect(e.hidden).toBe(0);
  });
  it('needs no button when everybody fits', () => {
    const c = enemyColumns([1, 2, 3], 5, false);
    expect(c.canToggle).toBe(false);
    expect(c.columns).toEqual([[1, 2, 3]]);
  });
  it('fits rows to the window height, at least one', () => {
    expect(enemyColumnSize(600)).toBeGreaterThan(8);
    expect(enemyColumnSize(40)).toBe(1);
  });
});
