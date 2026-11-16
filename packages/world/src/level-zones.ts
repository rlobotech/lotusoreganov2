import { costAt, neighbors, tileIndex, zoneAt } from './hex.ts';
import type { Hex, LevelZone, WorldDef } from './types.ts';
import type { Gate } from './world-map.ts';

/**
 * Level zones: every region is split into patches with their own level band. The bands rise with
 * the walking distance from where the region is entered (the first city, or the gate from the
 * region before) towards the gate that leads on, and they overlap: Greenwood (1-5) becomes
 * 1-2, 1-3, 2-4, 3-5 and 4-5.
 */

/** Names per region, from the entry outwards. A region with more zones than names numbers the rest. */
export const ZONE_NAMES: Record<string, string[]> = {
  greenwood: [
    'Oakhaven Fields',
    'Millbrook Meadows',
    'Mossy Hollow',
    'Wolfrun Thicket',
    'Goblin Ridge',
    'Fernglade',
    'Thornback Woods',
    'Crowfoot Hills',
    'Old Mill Road',
    'Kingsway Edge',
  ],
  east_moors: [
    'Stonebridge Moor',
    'Heather Downs',
    'Grey Barrows',
    'Windmoor',
    'Cairn Fields',
    'Orcfang Heath',
    'Bleakfell',
    'Gallows Rise',
    'Ashen Tor',
    'Crypt Moor',
  ],
  southern_fen: [
    'Reedhollow Banks',
    'Mirewater',
    'Willow Sink',
    'Frogsong Marsh',
    'Rotting Causeway',
    'Lurker Pools',
    'Witchlight Bog',
    'Drowned Grove',
    'Mistfen',
    "Hag's Reach",
  ],
  northern_woods: [
    'Thornwick Glade',
    'Pinewatch',
    'Elkhorn Wood',
    'Mossveil',
    'Howling Pines',
    "Stalker's Copse",
    'Deepbough',
    'Rootmaze',
    'Old Oaks',
    "Elder's Shade",
  ],
  western_highlands: [
    'Crag Hold Slopes',
    'Goatpath',
    'Windy Steppe',
    'Eagle Bluffs',
    'Gargoyle Perch',
    'Stormcrest',
    'Rockfall Pass',
    'Golem Quarry',
    'Thunder Heights',
    "Guardian's Rise",
  ],
  frozen_north: [
    'Rimewatch Shore',
    'Frostbite Flats',
    'Snowdrift Vale',
    'Wolfwinter',
    'Icefang Ridge',
    'Glacier Foot',
    'Hoarfrost Fields',
    'Shiverpeak',
    'White Waste',
    "Giant's Step",
  ],
  sand_wastes: [
    'Dustport Oasis',
    'Shifting Dunes',
    'Scorpion Flats',
    'Sunbleached Road',
    'Raider Hollows',
    'Glass Sands',
    'Dust Devil Plain',
    'Tomb Valley',
    'Burning Mesa',
    "Warden's Reach",
  ],
  southwest_coast: [
    'Gloamgate Docks',
    'Grey Strand',
    "Wrecker's Cove",
    'Mourning Woods',
    'Shade Marsh',
    'Bonewater',
    'Wraith Fields',
    'Black Tide',
    'Dusk Barrows',
    'Throne Road',
  ],
  ashen_volcano: [
    'Cinderhold Gate',
    'Ashfall Plain',
    'Smoke Vents',
    'Ember Fields',
    "Hound's Run",
    'Obsidian Flats',
    'Magma Rifts',
    'Knightsway',
    'Burning Steps',
    "Dragon's Shadow",
  ],
};

/** How many zones a region gets: one per level of its span, at most one per 5 walkable hexes, 4 to 10. */
export function zoneCount(span: number, hexes: number): number {
  return Math.max(4, Math.min(10, span + 1, Math.floor(hexes / 5)));
}

/** The widest a band may be, in levels above its lowest (so 4 means at most five levels: 9-13). */
export const MAX_BAND = 4;

/** The band of zone `i` of `k` in a region of levels `min` to `max` (neighbouring bands overlap). */
export function bandFor(i: number, k: number, min: number, max: number): [number, number] {
  const span = max - min;
  const lo = Math.round(min + (span * (i - 0.5)) / k);
  const hi = Math.round(min + (span * (i + 1.5)) / k);
  let a = Math.max(min, Math.min(max, lo));
  let b = Math.max(a, Math.min(max, hi));
  // A band never spans more than MAX_BAND levels: a wide region gets narrow steps, not wide ones.
  if (b - a > MAX_BAND) {
    const mid = Math.round((a + b) / 2);
    a = Math.max(min, mid - MAX_BAND / 2);
    b = Math.min(max, a + MAX_BAND);
  }
  return [a, b];
}

/** Step counts from the sources over the hexes `inside` lets through (sources always count). */
function stepsFrom(world: WorldDef, sources: Hex[], inside: (i: number) => boolean): number[] {
  const dist = new Array<number>(world.width * world.height).fill(Infinity);
  const queue: Hex[] = [];
  for (const s of sources) {
    dist[tileIndex(world, s)] = 0;
    queue.push(s);
  }
  for (let q = 0; q < queue.length; q++) {
    const h = queue[q]!;
    const d = dist[tileIndex(world, h)]!;
    for (const n of neighbors(world, h)) {
      const i = tileIndex(world, n);
      if (dist[i] !== Infinity || !inside(i)) continue;
      dist[i] = d + 1;
      queue.push(n);
    }
  }
  return dist;
}

/**
 * Splits every region of the world into level zones. `start` is the first city (the entry of the
 * first region); `gates` are the map's crossings between regions and `regions` the map's region
 * rows ('0' marks the sea, which belongs to no zone).
 */
export function buildLevelZones(
  world: WorldDef,
  start: Hex,
  gates: Gate[],
  regions: string[],
): { levelZones: Record<string, LevelZone>; levelZoneOf: string[] } {
  const size = world.width * world.height;
  const levelZoneOf = new Array<string>(size).fill('');
  const levelZones: Record<string, LevelZone> = {};
  const hexAt = (i: number): Hex => ({ col: i % world.width, row: Math.floor(i / world.width) });
  const regionOf = (i: number) => zoneAt(world, hexAt(i));
  const open = (i: number) => costAt(world, hexAt(i)) !== Infinity;
  const isSea = (i: number) => regions[Math.floor(i / world.width)]?.[i % world.width] === '0';
  const first = zoneAt(world, start);

  for (const region of Object.values(world.zones)) {
    // Every land hex of the region (blocked ground too, so the map shows whole patches).
    const land: number[] = [];
    for (let i = 0; i < size; i++) if (regionOf(i) === region.id && !isSea(i)) land.push(i);
    if (land.length === 0) continue;
    const walk = (i: number) => regionOf(i) === region.id && open(i);

    const entries =
      region.id === first ? [start] : gates.filter((g) => g.to === region.id).map((g) => g as Hex);
    // Onward: the gate to the region that opens soonest after this one.
    const onward = gates
      .filter((g) => g.from === region.id && world.zones[g.to])
      .sort((a, b) => world.zones[a.to]!.minLevel - world.zones[b.to]!.minLevel)[0];
    const fromEntry = stepsFrom(world, entries, walk);
    const toExit = onward ? stepsFrom(world, [onward], walk) : null;
    const reach = land.map((i) => fromEntry[i]!).filter((d) => d !== Infinity);
    const far = Math.max(1, ...reach);
    const progress = (i: number): number => {
      const a = fromEntry[i]!;
      if (a === Infinity) return Infinity;
      const b = toExit?.[i] ?? Infinity;
      return b === Infinity ? a / far : a / (a + b);
    };

    // Walkable hexes split into k equal runs by how far along the region they are.
    const ranked = land
      .filter((i) => progress(i) !== Infinity)
      .sort((a, b) => progress(a) - progress(b) || a - b);
    const k = zoneCount(region.maxLevel - region.minLevel, ranked.length);
    const ids = Array.from({ length: k }, (_, z) => `${region.id}_${z + 1}`);
    ranked.forEach((i, n) => (levelZoneOf[i] = ids[Math.floor((n * k) / ranked.length)]!));
    // Blocked or cut-off hexes take the zone of a neighbour, spreading outwards.
    fillFromNeighbours(world, land, levelZoneOf, hexAt, ids[0]!);
    joinPieces(world, land, levelZoneOf, hexAt);

    const names = ZONE_NAMES[region.id] ?? [];
    ids.forEach((id, z) => {
      const [minLevel, maxLevel] = bandFor(z, k, region.minLevel, region.maxLevel);
      levelZones[id] = {
        id,
        name: names[z] ?? `${region.name} ${z + 1}`,
        region: region.id,
        minLevel,
        maxLevel,
      };
    });
  }
  // A zone that lost all its hexes to its neighbours is dropped.
  const used = new Set(levelZoneOf);
  for (const id of Object.keys(levelZones)) if (!used.has(id)) delete levelZones[id];
  return { levelZones, levelZoneOf };
}

function fillFromNeighbours(
  world: WorldDef,
  land: number[],
  of: string[],
  hexAt: (i: number) => Hex,
  fallback: string,
) {
  const inLand = new Set(land);
  for (let changed = true; changed;) {
    changed = false;
    for (const i of land) {
      if (of[i]) continue;
      const n = neighbors(world, hexAt(i))
        .map((h) => tileIndex(world, h))
        .find((j) => inLand.has(j) && of[j]);
      if (n !== undefined) {
        of[i] = of[n]!;
        changed = true;
      }
    }
  }
  for (const i of land) if (!of[i]) of[i] = fallback;
}

/** Keeps every zone in one piece: smaller pieces join the neighbouring zone they touch most. */
function joinPieces(world: WorldDef, land: number[], of: string[], hexAt: (i: number) => Hex) {
  const inLand = new Set(land);
  const near = (i: number) =>
    neighbors(world, hexAt(i))
      .map((h) => tileIndex(world, h))
      .filter((j) => inLand.has(j));
  for (let round = 0; round < 20; round++) {
    const seen = new Set<number>();
    const pieces = new Map<string, number[][]>();
    for (const i of land) {
      if (seen.has(i)) continue;
      const piece = [i];
      seen.add(i);
      for (let q = 0; q < piece.length; q++) {
        for (const j of near(piece[q]!)) {
          if (seen.has(j) || of[j] !== of[i]) continue;
          seen.add(j);
          piece.push(j);
        }
      }
      const list = pieces.get(of[i]!) ?? [];
      list.push(piece);
      pieces.set(of[i]!, list);
    }
    let moved = false;
    for (const list of pieces.values()) {
      if (list.length < 2) continue;
      list.sort((a, b) => b.length - a.length || a[0]! - b[0]!);
      for (const piece of list.slice(1)) {
        const touch = new Map<string, number>();
        for (const i of piece)
          for (const j of near(i))
            if (of[j] !== of[i]) touch.set(of[j]!, (touch.get(of[j]!) ?? 0) + 1);
        const best = [...touch.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
        if (!best) continue;
        for (const i of piece) of[i] = best[0];
        moved = true;
      }
    }
    if (!moved) return;
  }
}

/** The level band of a hex: its level zone, or its region's whole range. */
export function bandAt(
  world: WorldDef,
  h: Hex,
): { id: string; name: string; minLevel: number; maxLevel: number } {
  const id = world.levelZoneOf?.[tileIndex(world, h)];
  const lz = id ? world.levelZones?.[id] : undefined;
  if (lz) return lz;
  const region = world.zones[zoneAt(world, h)]!;
  return { id: region.id, name: region.name, minLevel: region.minLevel, maxLevel: region.maxLevel };
}
