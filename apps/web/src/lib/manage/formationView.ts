/** The formation grid: 2 columns (0 front, 1 back) by 5 rows. */
export const FORMATION_COLS = 2;
export const FORMATION_ROWS = 5;

export interface Spot {
  col: number;
  row: number;
}
export type Formation = Record<string, Spot>;

/** Who stands on a tile, or null. */
export function standing(f: Formation, col: number, row: number): string | null {
  for (const [id, s] of Object.entries(f)) if (s.col === col && s.row === row) return id;
  return null;
}

/**
 * What to send to move a hero onto a tile: just the hero for a free tile, both heroes when another
 * stands there (they swap). Nothing when the hero is already there.
 */
export function moveSpots(
  f: Formation,
  memberId: string,
  col: number,
  row: number,
): Array<{ memberId: string } & Spot> {
  const from = f[memberId];
  if (!from || (from.col === col && from.row === row)) return [];
  const other = standing(f, col, row);
  const out = [{ memberId, col, row }];
  if (other) out.push({ memberId: other, col: from.col, row: from.row });
  return out;
}

/** "Front" or "Back". */
export const sideName = (col: number): string => (col === 0 ? 'Front' : 'Back');

/**
 * Where each hero started a fight, from the start of its log: the back column is the party's edge
 * (x 0), the front column the next one (x 1). Units that started elsewhere are left out.
 */
export function startSides(
  events: ReadonlyArray<{ t: string; units?: Array<{ id: string; team: string; x: number }> }>,
): Record<string, string> {
  const start = events.find((e) => e.t === 'start');
  const out: Record<string, string> = {};
  for (const u of start?.units ?? []) {
    if (u.team === 'party' && (u.x === 0 || u.x === 1)) out[u.id] = sideName(u.x === 0 ? 1 : 0);
  }
  return out;
}
