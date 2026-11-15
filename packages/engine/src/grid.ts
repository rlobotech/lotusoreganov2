import type { ArenaDef, Point } from './types.ts';

/**
 * Anything with a place on the grid. A unit of `size` n (default 1) covers the square of n by n
 * tiles whose top-left tile is `(x, y)`.
 */
export interface Box extends Point {
  size?: number;
}

export const sizeOf = (b: Box): number => b.size ?? 1;

/** The tiles of a box, row by row from the top-left. */
export function footprint(b: Box): Point[] {
  const n = sizeOf(b);
  const out: Point[] = [];
  for (let dy = 0; dy < n; dy++)
    for (let dx = 0; dx < n; dx++) out.push({ x: b.x + dx, y: b.y + dy });
  return out;
}

export interface Grid {
  width: number;
  height: number;
  blocked: Uint8Array;
  /** Tiles with ground that hurts that side (burning, poison, an enemy's vines...), set during a fight. */
  hazards?: { party: Uint8Array; enemy: Uint8Array };
}

export function makeGrid(arena: ArenaDef): Grid {
  const blocked = new Uint8Array(arena.width * arena.height);
  for (const p of arena.blocked) {
    if (p.x < 0 || p.y < 0 || p.x >= arena.width || p.y >= arena.height) {
      throw new Error(`Blocked tile out of bounds: ${p.x},${p.y}`);
    }
    blocked[p.y * arena.width + p.x] = 1;
  }
  return { width: arena.width, height: arena.height, blocked };
}

export function tileIndex(g: Grid, x: number, y: number): number {
  return y * g.width + x;
}

export function inBounds(g: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < g.width && y < g.height;
}

/**
 * Distance in tiles with 8-direction movement: a diagonal step counts as one. For boxes bigger than
 * a tile it is the gap between the two squares, so touching on any side (a corner included) is 1 and
 * overlapping is 0. For two single tiles it is the usual distance.
 */
export function distance(a: Box, b: Box): number {
  const an = sizeOf(a);
  const bn = sizeOf(b);
  const gapX = Math.max(0, a.x - (b.x + bn - 1), b.x - (a.x + an - 1));
  const gapY = Math.max(0, a.y - (b.y + bn - 1), b.y - (a.y + an - 1));
  return Math.max(gapX, gapY);
}

/** Touching (a gap of exactly one step). A box is not adjacent to itself. */
export function adjacent(a: Box, b: Box): boolean {
  return distance(a, b) === 1;
}

/**
 * Bresenham line between tile centres; blocked tiles strictly between the two
 * endpoints stop the line. Symmetric: LOS(a, b) === LOS(b, a).
 */
export function hasLineOfSight(g: Grid, a: Box, b: Box): boolean {
  if (sizeOf(a) > 1 || sizeOf(b) > 1) {
    // Between bigger boxes the line runs between their closest tiles (ties: the first in reading order).
    const [p0, q0] = closestTiles(a, b);
    return tileLineOfSight(g, p0, q0);
  }
  return tileLineOfSight(g, a, b);
}

/** The pair of tiles, one from each box, that are nearest to each other. */
function closestTiles(a: Box, b: Box): [Point, Point] {
  let best: [Point, Point] | null = null;
  let bestD = Infinity;
  let bestE = Infinity;
  for (const p of footprint(a)) {
    for (const q of footprint(b)) {
      const d = distance(p, q);
      const e = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
      if (d < bestD || (d === bestD && e < bestE)) {
        best = [p, q];
        bestD = d;
        bestE = e;
      }
    }
  }
  return best!;
}

function tileLineOfSight(g: Grid, a: Point, b: Point): boolean {
  const aFirst = a.y < b.y || (a.y === b.y && a.x <= b.x);
  const p = aFirst ? a : b;
  const q = aFirst ? b : a;
  let x = p.x;
  let y = p.y;
  const dx = Math.abs(q.x - x);
  const dy = Math.abs(q.y - y);
  const sx = x < q.x ? 1 : -1;
  const sy = y < q.y ? 1 : -1;
  let err = dx - dy;
  while (x !== q.x || y !== q.y) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    if ((x !== q.x || y !== q.y) && g.blocked[y * g.width + x]) return false;
  }
  return true;
}

// Fixed neighbour order keeps pathfinding deterministic.
const DIRS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

export interface Reach {
  /** Steps from the start tile, or -1 if unreachable. */
  dist: Int32Array;
  prev: Int32Array;
}

/** Whether a square of `size` with its top-left at (x, y) is inside the arena, off blocked tiles and off `occupied` ones. */
export function squareFits(
  g: Grid,
  x: number,
  y: number,
  size: number,
  occupied: ReadonlySet<number>,
): boolean {
  if (x < 0 || y < 0 || x + size > g.width || y + size > g.height) return false;
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const i = (y + dy) * g.width + x + dx;
      if (g.blocked[i] || occupied.has(i)) return false;
    }
  }
  return true;
}

/** Whether the square at (x, y) has no blocked tile (units are not looked at). */
export function squareOpen(g: Grid, x: number, y: number, size: number): boolean {
  if (x < 0 || y < 0 || x + size > g.width || y + size > g.height) return false;
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) if (g.blocked[(y + dy) * g.width + x + dx]) return false;
  }
  return true;
}

/**
 * Breadth-first search over free squares (8 directions, every step costs 1) for a unit of `size`
 * (1 is a single tile). `occupied` tiles cannot be entered by any tile of the square. A diagonal
 * step may not cut the corner of a blocked tile: both steps it is made of must be open. The result
 * is indexed by the top-left tile of the square.
 */
export function reach(g: Grid, from: Point, occupied: ReadonlySet<number>, size = 1): Reach {
  const n = g.width * g.height;
  const dist = new Int32Array(n).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const start = tileIndex(g, from.x, from.y);
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++]!;
    const cx = cur % g.width;
    const cy = Math.floor(cur / g.width);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx + size > g.width || ny + size > g.height) continue;
      if (dx !== 0 && dy !== 0 && (!squareOpen(g, nx, cy, size) || !squareOpen(g, cx, ny, size)))
        continue;
      const ni = ny * g.width + nx;
      if (dist[ni] !== -1 || !squareFits(g, nx, ny, size, occupied)) continue;
      dist[ni] = dist[cur]! + 1;
      prev[ni] = cur;
      queue[tail++] = ni;
    }
  }
  return { dist, prev };
}

/**
 * Like `reach`, for a unit that walks through units: `wall` tiles cannot be entered, `soft` tiles
 * can (the unit in them is moved aside). Every step costs 1; among equally short ways to a square,
 * the one that covers the fewest soft tiles wins. The result is indexed by the top-left tile.
 */
export function reachThrough(
  g: Grid,
  from: Point,
  wall: ReadonlySet<number>,
  soft: ReadonlySet<number>,
  size = 1,
): Reach {
  const n = g.width * g.height;
  const dist = new Int32Array(n).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const cost = new Int32Array(n).fill(0);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const start = tileIndex(g, from.x, from.y);
  dist[start] = 0;
  queue[tail++] = start;
  const softIn = (x: number, y: number): number => {
    let c = 0;
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) if (soft.has((y + dy) * g.width + x + dx)) c++;
    }
    return c;
  };
  while (head < tail) {
    const cur = queue[head++]!;
    const cx = cur % g.width;
    const cy = Math.floor(cur / g.width);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx + size > g.width || ny + size > g.height) continue;
      if (dx !== 0 && dy !== 0 && (!squareOpen(g, nx, cy, size) || !squareOpen(g, cx, ny, size)))
        continue;
      if (!squareFits(g, nx, ny, size, wall)) continue;
      const ni = ny * g.width + nx;
      const total = cost[cur]! + softIn(nx, ny);
      if (dist[ni] === -1) {
        dist[ni] = dist[cur]! + 1;
        prev[ni] = cur;
        cost[ni] = total;
        queue[tail++] = ni;
      } else if (dist[ni] === dist[cur]! + 1 && total < cost[ni]!) {
        prev[ni] = cur;
        cost[ni] = total;
      }
    }
  }
  return { dist, prev };
}

/**
 * The squares of `size` that fit on free tiles and touch `around` (at distance 1), in reading
 * order of their top-left tile: the places a unit of that size can be put beside a box.
 */
export function freeSquaresAround(
  g: Grid,
  around: Box,
  size: number,
  occupied: ReadonlySet<number>,
): Point[] {
  const n = sizeOf(around);
  const out: Point[] = [];
  for (let y = around.y - size; y <= around.y + n; y++) {
    for (let x = around.x - size; x <= around.x + n; x++) {
      if (distance({ x, y, size }, around) !== 1) continue;
      if (squareFits(g, x, y, size, occupied)) out.push({ x, y });
    }
  }
  return out;
}

/** Squares to walk to from the search start to `to` (start excluded; each is a top-left tile). */
export function pathTo(g: Grid, r: Reach, to: number): Point[] {
  const path: Point[] = [];
  let cur = to;
  while (r.prev[cur] !== -1) {
    path.push({ x: cur % g.width, y: Math.floor(cur / g.width) });
    cur = r.prev[cur]!;
  }
  return path.reverse();
}

/** The centre of a box, doubled so it stays a whole number (a 2x2 box at 0,0 is 2,2). */
const centre2 = (b: Box): Point => ({ x: 2 * b.x + sizeOf(b) - 1, y: 2 * b.y + sizeOf(b) - 1 });

/**
 * The tiles of a straight line from `from` toward `toward`, `length` tiles long (the start not
 * included). It stops at the edge of the arena and at a blocked tile (which is not part of it).
 */
export function rayTiles(g: Grid, from: Box, toward: Box, length: number): Point[] {
  const a = centre2(from);
  const b = centre2(toward);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const m = Math.max(Math.abs(dx), Math.abs(dy));
  if (m === 0) return [];
  const out: Point[] = [];
  // Step one tile along the longer axis at a time (doubled coordinates move 2 per tile).
  for (let k = 1; out.length < length; k++) {
    const x = Math.round((a.x + (dx * 2 * k) / m - (sizeOf(from) - 1)) / 2);
    const y = Math.round((a.y + (dy * 2 * k) / m - (sizeOf(from) - 1)) / 2);
    const last = out[out.length - 1];
    if (last && last.x === x && last.y === y) continue;
    if (!inBounds(g, x, y) || g.blocked[tileIndex(g, x, y)]) break;
    out.push({ x, y });
    if (k > length * 4) break;
  }
  return out;
}

/**
 * The tiles of a cone from `from` toward `toward`: every tile up to `length` away whose direction
 * is within 45 degrees of the aim and that the caster can see.
 */
export function coneTiles(g: Grid, from: Box, toward: Box, length: number): Point[] {
  const a = centre2(from);
  const b = centre2(toward);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dl = Math.hypot(dx, dy);
  if (dl === 0) return [];
  const out: Point[] = [];
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const t = { x, y };
      const d = distance(from, t);
      if (d < 1 || d > length || g.blocked[tileIndex(g, x, y)]) continue;
      const vx = 2 * x - a.x;
      const vy = 2 * y - a.y;
      const cos = (vx * dx + vy * dy) / (Math.hypot(vx, vy) * dl);
      if (cos >= Math.SQRT1_2 - 1e-9 && hasLineOfSight(g, from, t)) out.push(t);
    }
  }
  return out;
}

/**
 * The straight run of a charge: tiles from `from` toward `target` until the charger stands beside
 * it. Null when something is in the way before that (a wall, a unit, the edge) or it is too far.
 */
export function chargePath(
  g: Grid,
  from: Box,
  target: Box,
  taken: ReadonlySet<number>,
  maxSteps: number,
): Point[] | null {
  if (distance(from, target) <= 1) return [];
  const n = sizeOf(from);
  const path: Point[] = [];
  for (const p of rayTiles(g, from, target, maxSteps)) {
    if (!squareFits(g, p.x, p.y, n, taken)) return null;
    path.push(p);
    if (distance({ x: p.x, y: p.y, size: n }, target) <= 1) return path;
  }
  return null;
}
