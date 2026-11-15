import type { Point } from '@game/engine';
import type { ActionResult } from './actions.ts';
import type { PartyState } from './types.ts';

/**
 * The party's formation: where each hero starts a fight, on a grid of 2 columns by 5 rows at the
 * party's edge of the arena. Column 0 is the front (facing the enemy), column 1 the back. With no
 * formation set every hero stands in the front column in party order, as fights always started.
 */

export const FORMATION_COLS = 2;
export const FORMATION_ROWS = 5;

export interface FormationSpot {
  col: number;
  row: number;
}

const key = (s: FormationSpot) => `${s.col},${s.row}`;

/** The tiles in the order a hero without a spot takes them: front column top to bottom, then back. */
const ORDER: FormationSpot[] = Array.from({ length: FORMATION_COLS * FORMATION_ROWS }, (_, i) => ({
  col: Math.floor(i / FORMATION_ROWS),
  row: i % FORMATION_ROWS,
}));

const valid = (s: FormationSpot | undefined): s is FormationSpot =>
  !!s &&
  Number.isInteger(s.col) &&
  Number.isInteger(s.row) &&
  s.col >= 0 &&
  s.col < FORMATION_COLS &&
  s.row >= 0 &&
  s.row < FORMATION_ROWS;

/**
 * Every member's spot. Saved spots are kept (a member who left is dropped, a clash goes to the
 * first member); anyone without one takes the first free tile, front column first.
 */
export function formationOf(
  p: Pick<PartyState, 'members' | 'formation'>,
): Record<string, FormationSpot> {
  const out: Record<string, FormationSpot> = {};
  const used = new Set<string>();
  for (const m of p.members) {
    const s = p.formation?.[m.id];
    if (valid(s) && !used.has(key(s))) {
      out[m.id] = { col: s.col, row: s.row };
      used.add(key(s));
    }
  }
  for (const m of p.members) {
    if (out[m.id]) continue;
    const free = ORDER.find((s) => !used.has(key(s)));
    if (!free) continue;
    out[m.id] = { ...free };
    used.add(key(free));
  }
  return out;
}

/** The arena tile of a spot: the front column is one tile in from the party's edge, rows start at 1. */
export const spawnTile = (s: FormationSpot): Point => ({ x: s.col === 0 ? 1 : 0, y: 1 + s.row });

/** Is the formation the default line (every hero in the front column, party order)? */
export function isDefaultFormation(p: Pick<PartyState, 'members' | 'formation'>): boolean {
  if (!p.formation) return true;
  const spots = formationOf(p);
  return p.members.every((m, i) => spots[m.id]?.col === 0 && spots[m.id]?.row === i);
}

const fail = (code: string, error: string): ActionResult => ({ ok: false, code, error });

/**
 * Sets where heroes stand. `spots` may name some heroes only: the others keep their spots, and a
 * hero whose tile is taken by a moved one is not moved by it (send both to swap). Every player of
 * the party may change it.
 */
export function setFormation(
  p: PartyState,
  spots: Array<{ memberId: string } & FormationSpot>,
): ActionResult {
  const seen = new Set<string>();
  for (const s of spots) {
    if (!p.members.some((m) => m.id === s.memberId)) return fail('no_member', 'No such hero');
    if (seen.has(s.memberId)) return fail('bad_formation', 'A hero is listed twice');
    seen.add(s.memberId);
    if (!valid(s)) return fail('bad_formation', 'That tile is not in the formation');
  }
  const next = formationOf(p);
  for (const s of spots) next[s.memberId] = { col: s.col, row: s.row };
  const tiles = new Set(Object.values(next).map(key));
  if (tiles.size !== Object.keys(next).length) {
    return fail('bad_formation', 'Two heroes cannot stand on the same tile');
  }
  p.formation = next;
  return { ok: true };
}

/** Back to the default line: every hero in the front column, party order. */
export function resetFormation(p: PartyState): ActionResult {
  delete p.formation;
  return { ok: true };
}
