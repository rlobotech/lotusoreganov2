import { findPath, hexKey, inWorld, isPassable, neighbors, sameHex, siteAt } from './hex.ts';
import type { Hex, WorldDef } from './types.ts';

/**
 * The hunting area: up to MAX_HUNT_TILES hexes the party hunts on. A single hex is a place to stay
 * and fight; several hexes are patrolled in a loop (the party keeps walking, and each step may
 * start a fight).
 */

export const MAX_HUNT_TILES = 10;

/** What is wrong with a set of hexes as a hunting area (empty when it can be used). */
export function huntAreaProblem(
  world: WorldDef,
  tiles: readonly Hex[],
  cleared: readonly string[],
): string | null {
  if (tiles.length === 0) return 'Pick at least one hex';
  if (tiles.length > MAX_HUNT_TILES) return `At most ${MAX_HUNT_TILES} hexes`;
  const seen = new Set<string>();
  for (const t of tiles) {
    if (!inWorld(world, t)) return 'A hex is outside the map';
    if (seen.has(hexKey(t))) return 'A hex was picked twice';
    seen.add(hexKey(t));
    if (!isPassable(world, t, cleared)) return 'The party cannot walk on one of the hexes';
    if (siteAt(world, t)) return 'A city or a dungeon is not a place to hunt';
  }
  if (!isConnected(world, tiles)) return 'The hexes must touch each other';
  return null;
}

/** Whether every hex of the set is reachable from the others through hexes of the set. */
export function isConnected(world: WorldDef, tiles: readonly Hex[]): boolean {
  if (tiles.length <= 1) return true;
  const inSet = new Set(tiles.map(hexKey));
  const seen = new Set<string>([hexKey(tiles[0]!)]);
  const stack: Hex[] = [tiles[0]!];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const n of neighbors(world, cur)) {
      const k = hexKey(n);
      if (inSet.has(k) && !seen.has(k)) {
        seen.add(k);
        stack.push(n);
      }
    }
  }
  return seen.size === tiles.length;
}

/**
 * The loop the party walks in an area with several hexes: a closed walk that visits every hex through
 * adjacent steps (out along each branch and back, in a fixed order), starting from `start`. The last
 * hex of the list is next to the first, so the party goes round for ever. One hex gives a loop of one.
 */
export function patrolLoop(world: WorldDef, tiles: readonly Hex[], start: Hex): Hex[] {
  const inSet = new Map(tiles.map((t) => [hexKey(t), t]));
  const root = inSet.get(hexKey(start)) ?? tiles[0]!;
  const seen = new Set<string>();
  const walk: Hex[] = [];
  const visit = (h: Hex) => {
    seen.add(hexKey(h));
    walk.push(h);
    for (const n of neighbors(world, h)) {
      const k = hexKey(n);
      if (!inSet.has(k) || seen.has(k)) continue;
      visit(inSet.get(k)!);
      walk.push(h); // back to where it came from
    }
  };
  visit(root);
  // The walk ends back on the root: drop that last step so the list is a cycle.
  if (walk.length > 1) walk.pop();
  return walk.map((h) => ({ col: h.col, row: h.row }));
}

/** The index of the first hex of a loop that is `hex`, or -1. */
export const loopIndexOf = (loop: readonly Hex[], hex: Hex): number =>
  loop.findIndex((h) => sameHex(h, hex));

/** The hex of the area nearest to `from` by walking, or null when none can be reached. */
export function nearestAreaHex(
  world: WorldDef,
  from: Hex,
  tiles: readonly Hex[],
  cleared: readonly string[],
  ticksPerHex: number,
): Hex | null {
  let best: Hex | null = null;
  let bestTicks = Infinity;
  for (const t of tiles) {
    const path = findPath(world, from, t, cleared, ticksPerHex);
    if (!path) continue;
    const ticks = path.reduce((s, st) => s + st.ticks, 0);
    if (ticks < bestTicks) {
      best = t;
      bestTicks = ticks;
    }
  }
  return best;
}
