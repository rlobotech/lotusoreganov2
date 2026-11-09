import type { ViewState } from './state.ts';

/** Space one portrait takes in the turn wheel, and the round-change icon between rounds. */
export const WHEEL_SLOT = 38;
export const WHEEL_SEP = 18;

type DistributiveOmit<T, K extends string> = T extends unknown ? Omit<T, K> : never;

export type WheelItem =
  | { kind: 'unit'; key: string; id: string; round: number; x: number }
  | { kind: 'sep'; key: string; round: number; x: number };

/**
 * The turn wheel: the units of the round before, this round and the next, in turn order, with a
 * round-change icon between rounds. `x` is each item's centre, measured from the centre of the unit
 * whose turn it is (which is 0). Defeated units are left out.
 */
export function buildWheel(
  state: ViewState,
  roundOrders: ReadonlyMap<number, string[]>,
): WheelItem[] {
  const cur = state.round;
  const groups: Array<{ round: number; ids: string[] }> = [];
  for (const round of [cur - 1, cur, cur + 1]) {
    const logged = round === cur ? state.turnOrder : (roundOrders.get(round) ?? []);
    const ids = logged.filter((id) => {
      const u = state.units[id];
      return !!u && u.alive && !u.hidden;
    });
    if (ids.length > 0) groups.push({ round, ids });
  }

  // Lay everything out from x = 0 at the first item, then shift so the current unit is at 0.
  const flat: Array<{ item: DistributiveOmit<WheelItem, 'x'>; width: number }> = [];
  groups.forEach((g, gi) => {
    if (gi > 0)
      flat.push({ item: { kind: 'sep', key: `sep:${g.round}`, round: g.round }, width: WHEEL_SEP });
    for (const id of g.ids) {
      flat.push({
        item: { kind: 'unit', key: `${g.round}:${id}`, id, round: g.round },
        width: WHEEL_SLOT,
      });
    }
  });

  let centre = flat.findIndex(
    (f) => f.item.kind === 'unit' && f.item.key === `${cur}:${state.active}`,
  );
  // Between turns (before the round's first turn) the wheel waits on the first unit of the round.
  if (centre < 0) centre = flat.findIndex((f) => f.item.kind === 'unit' && f.item.round >= cur);
  if (centre < 0) centre = 0;

  const starts: number[] = [];
  let at = 0;
  for (const f of flat) {
    starts.push(at + f.width / 2);
    at += f.width;
  }
  const shift = starts[centre] ?? 0;
  return flat.map((f, i) => ({ ...f.item, x: starts[i]! - shift }) as WheelItem);
}

/** How see-through an item is: full near the centre, fading to nothing at `half` pixels. */
export function wheelOpacity(x: number, half: number): number {
  const d = Math.abs(x);
  if (d >= half) return 0;
  const solid = half * 0.35;
  return d <= solid ? 1 : 1 - (d - solid) / (half - solid);
}
