import { describe, expect, it } from 'vitest';
import { moveSpots, standing, startSides } from '../src/lib/manage/formationView.ts';

const f = { a: { col: 0, row: 0 }, b: { col: 0, row: 1 } };

describe('the formation view', () => {
  it('finds who stands on a tile', () => {
    expect(standing(f, 0, 1)).toBe('b');
    expect(standing(f, 1, 1)).toBeNull();
  });

  it('moves a hero to a free tile, swaps with a hero, and does nothing in place', () => {
    expect(moveSpots(f, 'a', 1, 2)).toEqual([{ memberId: 'a', col: 1, row: 2 }]);
    expect(moveSpots(f, 'a', 0, 1)).toEqual([
      { memberId: 'a', col: 0, row: 1 },
      { memberId: 'b', col: 0, row: 0 },
    ]);
    expect(moveSpots(f, 'a', 0, 0)).toEqual([]);
    expect(moveSpots(f, 'x', 0, 0)).toEqual([]);
  });

  it('reads front and back from where the heroes started', () => {
    const events = [
      {
        t: 'start',
        units: [
          { id: 'm1', team: 'party', x: 1 },
          { id: 'm2', team: 'party', x: 0 },
          { id: 'e0', team: 'enemy', x: 9 },
        ],
      },
    ];
    expect(startSides(events)).toEqual({ m1: 'Front', m2: 'Back' });
  });
});
