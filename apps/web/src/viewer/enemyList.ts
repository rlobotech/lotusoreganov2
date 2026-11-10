import type { UnitView, ViewState } from './state.ts';

/** Height one enemy row takes in the list (about 36px plus the gap), and the height of the More button. */
export const ENEMY_ROW = 42;
export const ENEMY_MORE = 30;
/** Vertical space the list leaves free at the bottom of the battle window and below the full screen button at the top. */
export const ENEMY_MARGIN = 52;

/**
 * The enemies for the right-hand list: alive ones first, strongest at the top (higher level, then
 * higher max HP, then the order of the log). Defeated ones sit at the bottom; a defeated summon is
 * gone and not listed. Units not called up yet are left out.
 */
export function enemyList(state: ViewState): UnitView[] {
  const index = new Map(state.order.map((id, i) => [id, i]));
  return state.order
    .map((id) => state.units[id]!)
    .filter((u) => u.team === 'enemy' && !u.hidden && !(u.summoned && !u.alive))
    .sort(
      (a, b) =>
        Number(b.alive) - Number(a.alive) ||
        b.level - a.level ||
        b.maxHp - a.maxHp ||
        index.get(a.id)! - index.get(b.id)!,
    );
}

/** How many rows fit in one column of a window `height` tall, leaving room for the More button. */
export function enemyColumnSize(height: number): number {
  return Math.max(1, Math.floor((height - ENEMY_MARGIN - ENEMY_MORE) / ENEMY_ROW));
}

/**
 * Splits the list into columns of `size`. Collapsed shows only the first column; expanded shows
 * everybody. `hidden` is how many are not shown, `canToggle` whether the More/Less button is needed.
 */
export function enemyColumns<T>(
  list: readonly T[],
  size: number,
  expanded: boolean,
): { columns: T[][]; hidden: number; canToggle: boolean } {
  const canToggle = list.length > size;
  const shown = expanded || !canToggle ? list : list.slice(0, size);
  const columns: T[][] = [];
  for (let i = 0; i < shown.length; i += size) columns.push(shown.slice(i, i + size));
  return { columns, hidden: list.length - shown.length, canToggle };
}
