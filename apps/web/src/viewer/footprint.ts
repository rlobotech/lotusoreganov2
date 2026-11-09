import { gridToScreen, TILE_H, TILE_W, type Vec } from './iso.ts';

/**
 * Where a unit that covers a square of `size` by `size` tiles (its position is the top-left tile) is
 * drawn. Everything is in world (unzoomed) pixels. For a single tile these are the old numbers.
 */

export interface Sized {
  x: number;
  y: number;
  size?: number;
}

export const sizeOf = (u: { size?: number }): number => u.size ?? 1;

/** The middle of the square's floor: where the feet of its sprite are. */
export function footCentre(x: number, y: number, size = 1): Vec {
  return gridToScreen(x + (size - 1) / 2, y + (size - 1) / 2);
}

/** How far below the middle of the square its front tile's centre is, for sorting by depth. */
export const frontOffset = (size: number): number => ((size - 1) * TILE_H) / 2;

/** The height of a unit's sprite above its feet: 28 pixels for a 32 pixel picture, 56 for a 64 one. */
export const bodyHeight = (size: number): number => 28 * size;

/** Half the width and height of the diamond a unit stands on. */
export const footHalf = (size: number): Vec => ({ x: (TILE_W / 2) * size, y: (TILE_H / 2) * size });

/**
 * How close a point is to a unit for tapping it, or null when it is not on the unit. A single tile
 * is tapped near its chest (as before); a bigger unit anywhere on its diamond or on its body.
 */
export function hitDistance(u: Sized, wx: number, wy: number): number | null {
  const n = sizeOf(u);
  const c = footCentre(u.x, u.y, n);
  const chest = { x: c.x, y: c.y - 12 * n };
  const d = Math.hypot(wx - chest.x, wy - chest.y);
  if (n === 1) return d < 16 ? d : null;
  const half = footHalf(n);
  const onFloor = Math.abs(wx - c.x) / half.x + Math.abs(wy - c.y) / half.y <= 1;
  const onBody = Math.abs(wx - c.x) <= 12 * n && wy <= c.y && wy >= c.y - bodyHeight(n);
  return onFloor || onBody ? d : null;
}

/**
 * Room needed above the arena for a unit of this size standing on the back corner: a big unit's feet
 * are lower (the middle of its square) and its sprite taller, which nearly cancel out.
 */
export const headroom = (size: number): number => 32 + (size - 1) * 4;
