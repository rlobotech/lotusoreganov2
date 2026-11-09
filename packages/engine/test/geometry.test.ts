import { describe, expect, it } from 'vitest';
import {
  adjacent,
  distance,
  footprint,
  freeSquaresAround,
  hasLineOfSight,
  makeGrid,
  pathTo,
  reach,
  sizeOf,
  squareFits,
  type Grid,
} from '../src/grid.ts';
import { createRng } from '../src/rng.ts';
import type { Point } from '../src/types.ts';
import { openArena } from './helpers.ts';

/** The search as it was before units could be bigger than a tile, kept to prove size 1 is unchanged. */
function oldReach(g: Grid, from: Point, occupied: ReadonlySet<number>) {
  const DIRS = [
    [0, -1],
    [-1, 0],
    [1, 0],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const;
  const n = g.width * g.height;
  const dist = new Int32Array(n).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const start = from.y * g.width + from.x;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++]!;
    const cx = cur % g.width;
    const cy = Math.floor(cur / g.width);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= g.width || ny >= g.height) continue;
      if (dx !== 0 && dy !== 0 && (g.blocked[cy * g.width + nx] || g.blocked[ny * g.width + cx]))
        continue;
      const ni = ny * g.width + nx;
      if (dist[ni] !== -1 || g.blocked[ni] || occupied.has(ni)) continue;
      dist[ni] = dist[cur]! + 1;
      prev[ni] = cur;
      queue[tail++] = ni;
    }
  }
  return { dist, prev };
}

describe('footprints', () => {
  it('cover a square of tiles from the top-left, row by row', () => {
    expect(sizeOf({ x: 0, y: 0 })).toBe(1);
    expect(footprint({ x: 3, y: 4 })).toEqual([{ x: 3, y: 4 }]);
    expect(footprint({ x: 3, y: 4, size: 2 })).toEqual([
      { x: 3, y: 4 },
      { x: 4, y: 4 },
      { x: 3, y: 5 },
      { x: 4, y: 5 },
    ]);
    expect(footprint({ x: 0, y: 0, size: 3 })).toHaveLength(9);
  });
});

describe('distance between boxes', () => {
  it('is the usual tile distance for single tiles', () => {
    expect(distance({ x: 1, y: 1 }, { x: 4, y: 2 })).toBe(3);
    expect(distance({ x: 1, y: 1 }, { x: 1, y: 1 })).toBe(0);
    expect(adjacent({ x: 1, y: 1 }, { x: 2, y: 2 })).toBe(true);
  });

  it('is the gap between the squares: touching on a side or a corner is 1', () => {
    const big = { x: 4, y: 4, size: 2 }; // covers 4..5 by 4..5
    expect(distance(big, { x: 6, y: 4 })).toBe(1);
    expect(distance(big, { x: 6, y: 5 })).toBe(1);
    expect(distance(big, { x: 3, y: 3 })).toBe(1); // a corner
    expect(distance(big, { x: 5, y: 3 })).toBe(1);
    expect(distance(big, { x: 8, y: 4 })).toBe(3);
    expect(distance(big, { x: 5, y: 5 })).toBe(0); // inside it
    expect(adjacent(big, { x: 6, y: 6 })).toBe(true);
    expect(adjacent(big, { x: 7, y: 6 })).toBe(false);
  });

  it('is symmetric, and between two big boxes counts the gap of the squares', () => {
    const a = { x: 0, y: 0, size: 2 };
    const b = { x: 5, y: 1, size: 2 };
    expect(distance(a, b)).toBe(4);
    expect(distance(b, a)).toBe(4);
    expect(distance(a, { x: 2, y: 2, size: 2 })).toBe(1);
  });

  it('lets a huge unit be touched from twelve tiles, a normal unit from eight', () => {
    const touching = (box: { x: number; y: number; size?: number }) => {
      let n = 0;
      for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) if (adjacent(box, { x, y })) n++;
      return n;
    };
    expect(touching({ x: 4, y: 4 })).toBe(8);
    expect(touching({ x: 4, y: 4, size: 2 })).toBe(12);
    expect(touching({ x: 4, y: 4, size: 3 })).toBe(16);
  });
});

describe('line of sight between boxes', () => {
  const g = makeGrid(openArena(9, 7, [{ x: 4, y: 3 }]));

  it('is unchanged for single tiles', () => {
    expect(hasLineOfSight(g, { x: 0, y: 3 }, { x: 8, y: 3 })).toBe(false);
    expect(hasLineOfSight(g, { x: 0, y: 0 }, { x: 8, y: 0 })).toBe(true);
  });

  it('runs between the closest tiles, so a wall in the way blocks and one beside does not', () => {
    // The big unit covers 0..1 by 3..4; its closest tile to the target at (8,3) is (1,3), and the
    // line to it passes the wall at (4,3).
    expect(hasLineOfSight(g, { x: 0, y: 3, size: 2 }, { x: 8, y: 3 })).toBe(false);
    // The target in row 4 is reached from the tile (1,4), along a clear row.
    expect(hasLineOfSight(g, { x: 0, y: 3, size: 2 }, { x: 8, y: 4 })).toBe(true);
    expect(hasLineOfSight(g, { x: 8, y: 4 }, { x: 0, y: 3, size: 2 })).toBe(true);
  });

  it('is not stopped by the tiles of the boxes themselves', () => {
    expect(hasLineOfSight(g, { x: 0, y: 0, size: 2 }, { x: 2, y: 0, size: 2 })).toBe(true);
  });
});

describe('squares that fit', () => {
  const g = makeGrid(openArena(6, 5, [{ x: 3, y: 2 }]));
  const none = new Set<number>();

  it('need every tile in the arena, off blocked tiles and off occupied ones', () => {
    expect(squareFits(g, 0, 0, 2, none)).toBe(true);
    expect(squareFits(g, 5, 0, 2, none)).toBe(false); // off the right edge
    expect(squareFits(g, 0, 4, 2, none)).toBe(false); // off the bottom
    expect(squareFits(g, -1, 0, 2, none)).toBe(false);
    expect(squareFits(g, 2, 1, 2, none)).toBe(false); // covers the blocked (3,2)
    expect(squareFits(g, 0, 0, 2, new Set([1 * 6 + 1]))).toBe(false); // (1,1) is occupied
    expect(squareFits(g, 0, 0, 1, new Set([1 * 6 + 1]))).toBe(true);
  });

  it('list the free squares touching a box, in reading order', () => {
    const open = makeGrid(openArena(8, 8));
    expect(freeSquaresAround(open, { x: 3, y: 3 }, 1, none)).toHaveLength(8);
    expect(freeSquaresAround(open, { x: 3, y: 3, size: 2 }, 1, none)).toHaveLength(12);
    // A 2x2 unit beside a single tile: twelve positions in the open.
    expect(freeSquaresAround(open, { x: 3, y: 3 }, 2, none)).toHaveLength(12);
    const ring = freeSquaresAround(open, { x: 3, y: 3 }, 1, none);
    expect(ring[0]).toEqual({ x: 2, y: 2 });
    expect(ring[ring.length - 1]).toEqual({ x: 4, y: 4 });
    // Occupied tiles and the edge of the arena are skipped.
    const corner = freeSquaresAround(open, { x: 0, y: 0 }, 1, new Set([1]));
    expect(corner).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
  });
});

describe('reach for squares', () => {
  it('gives for single tiles exactly what the old search gave, on many random grids', () => {
    const rng = createRng(7);
    let checked = 0;
    for (let trial = 0; trial < 80; trial++) {
      const w = rng.int(4, 12);
      const h = rng.int(4, 10);
      const blocked: Point[] = [];
      for (let i = 0, n = rng.int(0, 14); i < n; i++) {
        blocked.push({ x: rng.int(0, w - 1), y: rng.int(0, h - 1) });
      }
      const g = makeGrid(openArena(w, h, blocked));
      const occupied = new Set<number>();
      for (let i = 0, n = rng.int(0, 8); i < n; i++) occupied.add(rng.int(0, w * h - 1));
      const from = { x: rng.int(0, w - 1), y: rng.int(0, h - 1) };
      if (g.blocked[from.y * w + from.x]) continue;
      const a = reach(g, from, occupied);
      const b = oldReach(g, from, occupied);
      expect([...a.dist]).toEqual([...b.dist]);
      expect([...a.prev]).toEqual([...b.prev]);
      checked++;
    }
    expect(checked).toBeGreaterThan(40);
  });

  it('moves a 2x2 square only where all four tiles are free', () => {
    const g = makeGrid(openArena(8, 6));
    const r = reach(g, { x: 0, y: 0 }, new Set(), 2);
    // The top-left of a 2x2 can go from 0 to 6 across and 0 to 4 down.
    expect(r.dist[4 * 8 + 6]).toBe(6);
    expect(r.dist[0 * 8 + 7]).toBe(-1); // would hang off the edge
    expect(r.dist[5 * 8 + 0]).toBe(-1);
    expect(pathTo(g, r, 1 * 8 + 1)).toEqual([{ x: 1, y: 1 }]);
  });

  it('cannot pass between two pillars that are one tile apart, but a single tile can', () => {
    // A wall in column 4 with a one-tile gap at (4,2).
    const wall = [0, 1, 3, 4].map((y) => ({ x: 4, y }));
    const g = makeGrid(openArena(9, 5, wall));
    const single = reach(g, { x: 0, y: 2 }, new Set(), 1);
    expect(single.dist[2 * 9 + 8]).toBeGreaterThan(0);
    const big = reach(g, { x: 0, y: 1 }, new Set(), 2);
    expect(big.dist[1 * 9 + 7]).toBe(-1);
    expect(big.dist[1 * 9 + 2]).toBeGreaterThan(0); // it reaches the wall, not beyond
  });

  it('is stopped by occupied tiles in any of its four tiles', () => {
    const g = makeGrid(openArena(7, 4));
    // Units stand on (3,0) and (3,2): a 2x2 in rows 0-1 or 1-2 cannot cross column 3.
    const occupied = new Set([0 * 7 + 3, 2 * 7 + 3]);
    const r = reach(g, { x: 0, y: 0 }, occupied, 2);
    expect(r.dist[0 * 7 + 5]).toBe(-1);
    // A single tile slips through at (3,1).
    expect(reach(g, { x: 0, y: 0 }, occupied, 1).dist[0 * 7 + 5]).toBeGreaterThan(0);
  });

  it('does not cut the corner of a blocked tile when stepping diagonally, for the whole square', () => {
    // A pillar at (2,1): from (0,0) the 2x2 cannot step right (it would cover the pillar), and a
    // diagonal step to (1,1) covers it too.
    const g = makeGrid(openArena(6, 5, [{ x: 2, y: 1 }]));
    const r = reach(g, { x: 0, y: 0 }, new Set(), 2);
    expect(r.dist[0 * 6 + 1]).toBe(-1);
    expect(r.dist[1 * 6 + 1]).toBe(-1);
    // A pillar at (2,0): the 2x2 at (0,0) may not step right (it would cover the pillar), and the
    // diagonal step to (1,1), whose own tiles are free, is refused because it is made of that step and
    // a step down: so it goes down first and then right.
    const g2 = makeGrid(openArena(6, 5, [{ x: 2, y: 0 }]));
    const r2 = reach(g2, { x: 0, y: 0 }, new Set(), 2);
    expect(r2.dist[0 * 6 + 1]).toBe(-1);
    expect(r2.dist[1 * 6 + 0]).toBe(1);
    expect(r2.dist[1 * 6 + 1]).toBe(2);
  });
});
