import type { ArenaDef, Point } from '@game/engine';

/** Six party spawns on the left edge, six enemy spawns on the right, skipping blocked tiles. */
function makeArena(id: string, width: number, height: number, blocked: Point[]): ArenaDef {
  const isBlocked = (x: number, y: number) => blocked.some((b) => b.x === x && b.y === y);
  const spawnsAt = (cols: number[]): Point[] => {
    const out: Point[] = [];
    for (const x of cols) {
      for (let y = 1; y < height - 1 && out.length < 6; y++) {
        if (!isBlocked(x, y) && out.length < 6) out.push({ x, y });
      }
    }
    return out;
  };
  return {
    id,
    width,
    height,
    blocked,
    spawns: {
      party: spawnsAt([1, 0]),
      enemy: spawnsAt([width - 2, width - 1]),
    },
  };
}

const pillars = (...pts: Array<[number, number]>): Point[] => pts.map(([x, y]) => ({ x, y }));

export const ARENAS: Record<string, ArenaDef> = {
  clearing: makeArena('clearing', 10, 8, pillars([5, 2], [5, 3], [5, 4])),
  forest: makeArena('forest', 9, 8, pillars([3, 2], [3, 5], [4, 3], [5, 4], [6, 2], [6, 5])),
  crypt: makeArena('crypt', 12, 8, pillars([4, 2], [4, 5], [7, 2], [7, 5], [5, 3], [6, 4])),
  keep: makeArena('keep', 12, 9, pillars([5, 3], [6, 3], [5, 5], [6, 5], [3, 1], [8, 7])),
  fen: makeArena('fen', 11, 8, pillars([3, 3], [4, 5], [5, 2], [6, 4], [7, 6], [8, 3])),
  // The two outer pillars of the third column sit on the edge rows so a 2x2 unit can pass.
  ice: makeArena('ice', 12, 8, pillars([4, 1], [4, 6], [5, 3], [6, 4], [7, 0], [7, 7])),
  dunes: makeArena('dunes', 13, 8, pillars([5, 2], [6, 5], [8, 3], [9, 6])),
  spire: makeArena('spire', 12, 9, pillars([4, 2], [4, 6], [7, 2], [7, 6], [5, 4], [6, 4])),
};

/** How many columns a hidden room adds on the party's side of an arena. */
export const ROOM_SHIFT = 3;

/**
 * The same arena with a walled room behind the party: three columns are added on the left, two of
 * them rock with a room of six tiles in the middle rows, the third a wall with a door in the middle.
 * Everything else moves three columns right. The room is `vault` (see `HiddenRoom`).
 */
export function withHiddenRoom(a: ArenaDef): ArenaDef {
  const s = ROOM_SHIFT;
  const mid = Math.floor(a.height / 2);
  const rows = [mid, mid - 1, mid + 1];
  const shift = (p: Point): Point => ({ x: p.x + s, y: p.y });
  const walls: Point[] = [];
  for (let y = 0; y < a.height; y++) {
    if (y !== mid) walls.push({ x: 2, y });
    if (!rows.includes(y)) walls.push({ x: 0, y }, { x: 1, y });
  }
  return {
    id: a.id,
    width: a.width + s,
    height: a.height,
    blocked: [...walls, ...a.blocked.map(shift)],
    spawns: { party: a.spawns.party.map(shift), enemy: a.spawns.enemy.map(shift) },
    rooms: [
      {
        id: 'vault',
        // Nearest the door first.
        tiles: [...rows.map((y) => ({ x: 1, y })), ...rows.map((y) => ({ x: 0, y }))],
        door: [{ x: 2, y: mid }],
      },
    ],
  };
}
