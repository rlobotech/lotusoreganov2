import { describe, expect, it } from 'vitest';
import type { UnitView, ViewState } from '../src/viewer/state.ts';
import { buildWheel, WHEEL_SEP, WHEEL_SLOT, wheelOpacity } from '../src/viewer/wheel.ts';

const unit = (id: string, alive = true): UnitView =>
  ({ id, name: id, team: 'party', sprite: null, alive, hidden: false }) as UnitView;

function state(
  round: number,
  active: string | null,
  order: string[],
  dead: string[] = [],
): ViewState {
  const ids = ['a', 'b', 'c'];
  return {
    units: Object.fromEntries(ids.map((id) => [id, unit(id, !dead.includes(id))])),
    order: ids,
    round,
    turnOrder: order,
    active,
  } as unknown as ViewState;
}

const orders = new Map([
  [1, ['a', 'b', 'c']],
  [2, ['b', 'a', 'c']],
]);

describe('buildWheel', () => {
  it('centres the unit whose turn it is and shows the next round after an icon', () => {
    const w = buildWheel(state(1, 'b', ['a', 'b', 'c']), orders);
    expect(w.map((i) => (i.kind === 'sep' ? '|' : i.id))).toEqual([
      'a',
      'b',
      'c',
      '|',
      'b',
      'a',
      'c',
    ]);
    const b = w.find((i) => i.kind === 'unit' && i.id === 'b' && i.round === 1)!;
    expect(b.x).toBe(0);
    expect(w[0]!.x).toBe(-WHEEL_SLOT);
    expect(w[3]!.x).toBe(WHEEL_SLOT + WHEEL_SLOT / 2 + WHEEL_SEP / 2);
  });

  it('waits on the first unit of a new round instead of jumping to last round’s unit', () => {
    // Round 2 just began: nobody is active yet, so the wheel sits on the first unit, b.
    const w = buildWheel(state(2, null, ['b', 'a', 'c']), orders);
    expect(w.find((i) => i.kind === 'unit' && i.round === 2 && i.id === 'b')!.x).toBe(0);
  });

  it('shows the round before on the left', () => {
    const w = buildWheel(state(2, 'b', ['b', 'a', 'c']), orders);
    expect(w.map((i) => (i.kind === 'sep' ? '|' : i.id))).toEqual([
      'a',
      'b',
      'c',
      '|',
      'b',
      'a',
      'c',
    ]);
    expect(w.find((i) => i.kind === 'unit' && i.round === 2 && i.id === 'b')!.x).toBe(0);
  });

  it('leaves out defeated units', () => {
    const w = buildWheel(state(1, 'a', ['a', 'b', 'c'], ['b']), orders);
    expect(w.some((i) => i.kind === 'unit' && i.id === 'b')).toBe(false);
  });

  it('waits on the first unit before the round has a turn', () => {
    const w = buildWheel(state(0, null, []), orders);
    expect(w[0]).toMatchObject({ kind: 'unit', id: 'a', x: 0 });
  });
});

describe('wheelOpacity', () => {
  it('is solid in the middle and gone at the edge', () => {
    expect(wheelOpacity(0, 100)).toBe(1);
    expect(wheelOpacity(100, 100)).toBe(0);
    expect(wheelOpacity(-70, 100)).toBeGreaterThan(0);
    expect(wheelOpacity(-70, 100)).toBeLessThan(1);
  });
});
