import { describe, expect, it } from 'vitest';
import { hexAtPoint, hexCenter } from '../src/viewer/mapScene.ts';

describe('hexAtPoint', () => {
  it('finds the hex under the middle of every hex and under a point near its edge', () => {
    for (const [col, row] of [
      [0, 0],
      [3, 1],
      [5, 2],
      [7, 7],
    ] as const) {
      const c = hexCenter(col, row);
      expect(hexAtPoint(c, 20, 20)).toEqual({ col, row });
      expect(hexAtPoint({ x: c.x + 6, y: c.y - 5 }, 20, 20)).toEqual({ col, row });
    }
  });

  it('gives nothing outside the map', () => {
    expect(hexAtPoint({ x: -200, y: -200 }, 20, 20)).toBeNull();
    expect(hexAtPoint(hexCenter(25, 3), 20, 20)).toBeNull();
  });
});
