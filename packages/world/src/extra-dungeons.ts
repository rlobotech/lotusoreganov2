import { withRooms } from './dungeon-rooms.ts';
import { costAt, hexDistance, shortestPaths, tileIndex } from './hex.ts';
import { xpToNext } from './progression.ts';
import type { EncounterDef, Hex, LevelZone, SiteDef, WorldDef } from './types.ts';

/**
 * Two more dungeons in every region: one in a low level zone (about a third of the way from the
 * entry) and one in a high one (about two thirds), each with three fights (the last one its warden)
 * and the rooms between them. They use the region's wild encounters, so they need no new monsters.
 */
export const EXTRA_DUNGEON_NAMES: Record<string, [string, string]> = {
  greenwood: ['Mossy Barrow', 'Old Watchtower'],
  east_moors: ['Sunken Cairn', 'Gallows Cellar'],
  southern_fen: ['Drowned Chapel', 'Leech Warrens'],
  northern_woods: ['Thornroot Den', "Hunter's Lodge"],
  western_highlands: ['Windcarved Halls', 'Quarry Depths'],
  frozen_north: ['Icebound Vault', 'Frostfang Lair'],
  sand_wastes: ['Sunken Oasis', 'Scorpion Nest'],
  southwest_coast: ["Smugglers' Grotto", 'Shipwreck Hold'],
  ashen_volcano: ['Ember Forge', 'Obsidian Sanctum'],
};

const ROOM_NAMES = ['Entrance', 'Deep chamber', "Warden's lair"];

/** Where the new dungeons stand and what they hold. `start` is the first city. */
export function extraDungeons(world: WorldDef, start: Hex): Record<string, SiteDef> {
  const out: Record<string, SiteDef> = {};
  const zones = Object.values(world.levelZones ?? {});
  const of = world.levelZoneOf ?? [];
  // Every hex the party could ever walk to (all regions open).
  const reach = shortestPaths(world, start, Object.keys(world.sites), 10).dist;
  const taken: Hex[] = Object.values(world.sites).map((s) => ({ col: s.col, row: s.row }));

  for (const region of Object.values(world.zones)) {
    const names = EXTRA_DUNGEON_NAMES[region.id];
    if (!names) continue;
    const list = zones
      .filter((z) => z.region === region.id)
      .sort((a, b) => Number(a.id.split('_').pop()) - Number(b.id.split('_').pop()));
    if (list.length < 3) continue;
    const picks = [
      Math.max(1, Math.round((list.length - 1) * 0.3)),
      Math.round((list.length - 1) * 0.7),
    ];
    picks.forEach((zi, n) => {
      // The zone picked, or the nearest one beside it that has a free hex.
      let zone: LevelZone | undefined;
      let hex: Hex | null = null;
      for (const k of [zi, zi + 1, zi - 1, zi + 2, zi - 2]) {
        const z = list[k];
        if (!z || k < 1) continue;
        hex = placeIn(world, z, of, reach, taken);
        if (hex) {
          zone = z;
          break;
        }
      }
      if (!hex || !zone) return;
      taken.push(hex);
      const id = `${region.id}_extra_${n + 1}`;
      // The zone's lowest level: fights in a row with few rests are harder than the wild.
      const level = zone.minLevel;
      out[id] = {
        id,
        name: names[n]!,
        kind: 'dungeon',
        col: hex.col,
        row: hex.row,
        dungeon: withRooms(
          {
            level,
            restPolicy: 'limited',
            restLimit: 2,
            rewardGold: level * 25,
            rewardXp: Math.round(xpToNext(level) * 0.3),
            stages: stagesFor(id, names[n]!, region.encounters),
          },
          id,
        ),
      };
    });
  }
  return out;
}

/** The free walkable hex of a zone farthest from every other place (but reachable). */
function placeIn(
  world: WorldDef,
  zone: LevelZone,
  of: string[],
  reach: Float64Array,
  taken: Hex[],
): Hex | null {
  let best: { hex: Hex; score: number } | null = null;
  for (let i = 0; i < of.length; i++) {
    if (of[i] !== zone.id) continue;
    const hex = { col: i % world.width, row: Math.floor(i / world.width) };
    if (costAt(world, hex) === Infinity || reach[tileIndex(world, hex)] === Infinity) continue;
    const away = Math.min(99, ...taken.map((t) => hexDistance(t, hex)));
    if (away < 2) continue;
    // Away from other places, but not on a road (dungeons hide off the beaten track).
    const score = Math.min(away, 4) * 10 - (world.overlay[i] === 'road' ? 15 : 0) - i * 1e-6;
    if (!best || score > best.score) best = { hex, score };
  }
  return best?.hex ?? null;
}

/** Two fights from the region's wild encounters, then a warden fight that mixes two of them. */
function stagesFor(id: string, name: string, pool: EncounterDef[]) {
  const pick = (k: number) => pool[k % pool.length]!;
  const a = pick(0);
  const b = pick(1);
  const warden: EncounterDef = {
    id: `${id}_warden`,
    name: `${name} warden`,
    arena: b.arena,
    weight: 1,
    monsters: [a.monsters[0]!, ...b.monsters.slice(0, 1)],
  };
  return [
    { name: ROOM_NAMES[0]!, encounter: a, levelOffset: 0 },
    { name: ROOM_NAMES[1]!, encounter: pick(2), levelOffset: 0 },
    { name: ROOM_NAMES[2]!, encounter: warden, levelOffset: 0, boss: true },
  ];
}
