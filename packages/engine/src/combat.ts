import {
  occupiedTiles,
  opportunitySkill,
  pushable,
  planMove,
  summonLimit,
  summonTile,
  planRetreat,
  planTurn,
  provokers,
  skillCost,
} from './ai.ts';
import {
  chargePath,
  coneTiles,
  distance,
  footprint,
  freeSquaresAround,
  rayTiles,
  makeGrid,
  sizeOf,
  squareFits,
  squareOpen,
  tileIndex,
  type Box,
  type Grid,
} from './grid.ts';
import { effectStatus } from './effects.ts';
import { upgradeAi } from './gambit.ts';
import { createRng, type Rng } from './rng.ts';
import {
  deriveUnit,
  resistPct,
  SCALING,
  skillAttrMult,
  summonPower,
  physicalFlat,
  unitSpellBase,
  weaponRange,
} from './scaling.ts';
import {
  canBeMoved,
  canTrample,
  effectiveStat,
  hitChanceBetween,
  defenseMult,
  isFeared,
  isFrozen,
  isHarmful,
  isHidden,
  lifeStealPct,
  pctMult,
} from './stats.ts';
import {
  ENGINE_VERSION,
  LOG_FORMAT_VERSION,
  MAX_ROUNDS,
  type CombatEvent,
  type CombatInput,
  type CombatResult,
  type DamageType,
  type Outcome,
  type Point,
  type SkillDef,
  type StatusDef,
  type SurfaceKind,
  type Team,
  type UnitDef,
  type UnitState,
} from './types.ts';

/** The runtime state of a unit standing on a tile (a fight can start it hurt). */
function unitState(def: UnitDef, x: number, y: number): UnitState {
  const base = deriveUnit(def);
  return {
    def,
    id: def.id,
    team: def.team,
    x,
    y,
    size: def.size ?? 1,
    // Fights can start from partial health/mana (the party carries damage between fights).
    hp: Math.min(base.maxHp, Math.max(1, Math.round(def.hp ?? base.maxHp))),
    mana: Math.min(base.maxMana, Math.max(0, Math.round(def.mana ?? base.maxMana))),
    alive: true,
    base,
    weapon: def.weapon ?? weaponRange(def.level, 'smash'),
    extraDamage: def.extraDamage ?? [],
    resist: def.resist ?? {},
    cooldowns: {},
    statuses: [],
    reaction: true,
    movesLeft: 0,
  };
}

/**
 * Where a unit bigger than one tile starts: the first free square at its side's edge. The square
 * touches the edge of the arena, and among the squares of that column the one nearest the middle
 * row is taken (ties: the upper one), so a big unit stands in front of its side with the others
 * around it. Null when no square fits.
 */
function bigSpawn(
  grid: Grid,
  team: Team,
  size: number,
  taken: ReadonlySet<number>,
): { x: number; y: number } | null {
  const cols: number[] = [];
  for (let k = 0; k + size <= grid.width; k++)
    cols.push(team === 'enemy' ? grid.width - size - k : k);
  const middle = (grid.height - size) / 2;
  const rows = Array.from({ length: grid.height - size + 1 }, (_, y) => y).sort(
    (a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b,
  );
  for (const x of cols) {
    for (const y of rows) if (squareFits(grid, x, y, size, taken)) return { x, y };
  }
  return null;
}

/** The arena with its hidden rooms closed: their floor and doors are walls. */
function closedArena(arena: CombatInput['arena']): CombatInput['arena'] {
  if (!arena.rooms?.length) return arena;
  const walls = arena.rooms.flatMap((r) => [...r.tiles, ...r.door]);
  return { ...arena, blocked: [...arena.blocked, ...walls] };
}

/**
 * Places every unit. Units that wait in a hidden room stand on its tiles (in order) and are given
 * back apart: they are not in the fight until the room opens.
 */
function spawnUnits(input: CombatInput, grid: Grid): { units: UnitState[]; waiting: UnitState[] } {
  const { arena } = input;
  const taken = new Set<number>();
  const used = { party: 0, enemy: 0 };
  const ids = new Set<string>();
  const place = new Map<UnitDef, { x: number; y: number }>();
  const waitingDefs = input.units.filter((d) => d.room);
  const fighting = input.units.filter((d) => !d.room);
  const inRooms = new Set<number>();

  for (const def of waitingDefs) {
    if (ids.has(def.id)) throw new Error(`Duplicate unit id: ${def.id}`);
    ids.add(def.id);
    const room = arena.rooms?.find((r) => r.id === def.room);
    if (!room) throw new Error(`Arena ${arena.id} has no room ${def.room} for ${def.id}`);
    if ((def.size ?? 1) > 1) throw new Error(`${def.id} is too big to wait in a room`);
    const tile = room.tiles.find((t) => !inRooms.has(tileIndex(grid, t.x, t.y)));
    if (!tile) throw new Error(`Room ${room.id} has no free tile for ${def.id}`);
    inRooms.add(tileIndex(grid, tile.x, tile.y));
    place.set(def, tile);
  }

  for (const def of fighting) {
    if (ids.has(def.id)) throw new Error(`Duplicate unit id: ${def.id}`);
    ids.add(def.id);
    const size = def.size ?? 1;
    if (!Number.isInteger(size) || size < 1) throw new Error(`Bad size ${size} for ${def.id}`);
  }
  // Bigger units first (in the order they were given), then the single tiles take the spawns that are
  // left. A fight of single tiles places every unit exactly as it always did.
  const bigFirst = [...fighting]
    .filter((d) => (d.size ?? 1) > 1)
    .sort((a, b) => (b.size ?? 1) - (a.size ?? 1));
  for (const def of bigFirst) {
    const size = def.size ?? 1;
    const spot = bigSpawn(grid, def.team, size, taken);
    if (!spot) throw new Error(`Arena ${arena.id} has no room for ${def.id} (size ${size})`);
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) taken.add(tileIndex(grid, spot.x + dx, spot.y + dy));
    }
    place.set(def, spot);
  }
  // Units with a start tile of their own (the formation) stand there first, when it is free.
  for (const def of fighting) {
    if ((def.size ?? 1) > 1 || !def.spawn) continue;
    const { x, y } = def.spawn;
    if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) continue;
    const i = tileIndex(grid, x, y);
    if (grid.blocked[i] || taken.has(i)) continue;
    taken.add(i);
    place.set(def, { x, y });
  }
  for (const def of fighting) {
    if ((def.size ?? 1) > 1 || place.has(def)) continue;
    let spot = arena.spawns[def.team][used[def.team]++];
    // A spawn tile under a big unit is skipped.
    while (
      spot &&
      taken.has(tileIndex(grid, spot.x, spot.y)) &&
      !grid.blocked[tileIndex(grid, spot.x, spot.y)]
    ) {
      spot = arena.spawns[def.team][used[def.team]++];
    }
    // When the spawns run out (big units took some, or a harder fight brings more monsters than the
    // arena has spawn tiles), the unit stands on the free tile nearest to its own edge.
    if (!spot) spot = bigSpawn(grid, def.team, 1, taken) ?? undefined;
    if (!spot) throw new Error(`Arena ${arena.id} has no free ${def.team} spawn for ${def.id}`);
    const i = tileIndex(grid, spot.x, spot.y);
    if (grid.blocked[i] || taken.has(i)) throw new Error(`Bad spawn tile ${spot.x},${spot.y}`);
    taken.add(i);
    place.set(def, spot);
  }
  const build = (def: UnitDef) => {
    const spot = place.get(def)!;
    return unitState(def, spot.x, spot.y);
  };
  return { units: fighting.map(build), waiting: waitingDefs.map(build) };
}

/**
 * Runs one complete fight and returns the event log. Pure and deterministic:
 * the same input (including seed) always produces the same result.
 */
/** The `skills` field of a unit's start snapshot: its skills with their cooldowns (nothing when it has none). */
function snapshotSkills(ids: string[], defs: Record<string, SkillDef>) {
  const list = ids.flatMap((id) => (defs[id] ? [{ id, cooldown: defs[id]!.cooldown }] : []));
  return list.length > 0 ? { skills: list } : {};
}

/** Statuses the ground and the combos give. */
const WET: StatusDef = { id: 'wet', kind: 'mark', duration: 2 };
const CHILLED: StatusDef = { id: 'chilled', kind: 'mark', duration: 2 };
const SLOW: StatusDef = { id: 'slow', kind: 'mod', duration: 1, stat: 'move', amount: -2 };
const ROOT: StatusDef = { id: 'root', kind: 'mod', duration: 2, stat: 'move', amount: -99 };
const BLIND: StatusDef = { id: 'blind', kind: 'mod', duration: 1, stat: 'accuracy', amount: -40 };
const FREEZE: StatusDef = { id: 'freeze', kind: 'freeze', duration: 1 };
const SHOCK: StatusDef = { id: 'stun', kind: 'stun', duration: 1 };
/** How many rounds a corpse stays on its tile. */
const CORPSE_ROUNDS = 3;
/** Fire on a poison cloud: the blast it makes. */
const EXPLOSION: SkillDef = {
  id: 'explosion',
  name: 'Explosion',
  kind: 'damage',
  source: 'spell',
  damageType: 'fire',
  attr: 'int',
  power: 10,
  range: 0,
  manaCost: 0,
  cooldown: 0,
  side: 'enemy',
};
const SURFACE_SKILL = { attr: 'int' as const, id: 'surface' };

/**
 * The strength of a status a unit has all fight (a passive's healing over time, a shield): what the
 * unit's own spell base makes of its power, as if it cast it on itself.
 */
function wholeFightAmount(u: UnitState, def: StatusDef): number {
  if (def.kind !== 'dot' && def.kind !== 'hot' && def.kind !== 'shield') return 0;
  return Math.max(
    1,
    Math.round(
      (def.power / 10) *
        unitSpellBase(u.def) *
        skillAttrMult(u.def, { attr: 'int', source: 'spell' }),
    ),
  );
}

/** What a slam into a wall or a unit does. */
const KNOCKDOWN: StatusDef = { id: 'knockdown', kind: 'stun', duration: 1 };

export function runCombat(input: CombatInput): CombatResult {
  const rng: Rng = createRng(input.seed);
  const grid = makeGrid(closedArena(input.arena));
  const { units, waiting } = spawnUnits(input, grid);
  const events: CombatEvent[] = [];
  const skills = input.skills;
  /** Hidden rooms still closed, and how many enemies have died (for their triggers). */
  const closed = new Set((input.arena.rooms ?? []).map((r) => r.id));
  let enemyDeaths = 0;

  events.push({
    t: 'start',
    formatVersion: LOG_FORMAT_VERSION,
    engineVersion: ENGINE_VERSION,
    seed: input.seed,
    arena: {
      id: input.arena.id,
      width: input.arena.width,
      height: input.arena.height,
      blocked: input.arena.blocked.map((p) => ({ x: p.x, y: p.y })),
      ...(input.arena.rooms?.length
        ? {
            rooms: input.arena.rooms.map((r) => ({
              id: r.id,
              tiles: r.tiles.map((p) => ({ x: p.x, y: p.y })),
              door: r.door.map((p) => ({ x: p.x, y: p.y })),
            })),
          }
        : {}),
    },
    units: units.map(snapshot),
  });

  function snapshot(u: UnitState) {
    return {
      id: u.id,
      name: u.def.name,
      team: u.team,
      level: u.def.level,
      sprite: u.def.sprite ?? null,
      ...(u.size > 1 ? { size: u.size } : {}),
      x: u.x,
      y: u.y,
      hp: u.hp,
      maxHp: u.base.maxHp,
      mana: u.mana,
      maxMana: u.base.maxMana,
      ...snapshotSkills(u.def.skills, skills),
    };
  }

  // The enemy whose health an hp_below trigger watches: the one with the most health at the start.
  const strongest = units
    .filter((u) => u.team === 'enemy' && !u.owner)
    .reduce<UnitState | null>((a, b) => (!a || b.base.maxHp > a.base.maxHp ? b : a), null);

  /** Opens a hidden room: its walls go, and the units inside join the fight. */
  function openRoom(id: string) {
    const room = input.arena.rooms?.find((r) => r.id === id);
    if (!room || !closed.has(id)) return;
    closed.delete(id);
    for (const p of [...room.tiles, ...room.door]) grid.blocked[tileIndex(grid, p.x, p.y)] = 0;
    const coming = waiting.filter((u) => u.def.room === id);
    for (const u of coming) {
      profile(u);
      units.push(u);
    }
    events.push({ t: 'room_open', room: id, units: coming.map(snapshot) });
  }

  /** Opens every closed room whose trigger has fired. */
  function checkRooms(round: number) {
    for (const id of [...closed]) {
      const t = input.roomTriggers?.[id];
      if (!t) continue;
      const fire =
        (t.kind === 'deaths' && enemyDeaths >= t.count) ||
        (t.kind === 'round' && round >= t.n) ||
        (t.kind === 'hp_below' &&
          !!strongest &&
          (!strongest.alive || (strongest.hp / strongest.base.maxHp) * 100 < t.pct));
      if (fire) openRoom(id);
    }
  }

  for (const u of units) profile(u);

  // Statuses a unit has for the whole fight start with it and are logged like any other.
  for (const u of units) {
    for (const def of u.def.statuses ?? []) {
      u.statuses.push({
        def: { ...def, permanent: true },
        remaining: Infinity,
        amount: wholeFightAmount(u, def),
        source: u.id,
      });
      events.push({ t: 'status', unit: u.id, status: def.id, on: true });
    }
  }

  // Passive auras: every unit of the team (the one with the aura too) has the status all fight.
  for (const u of units) {
    for (const def of u.def.auras ?? []) {
      for (const ally of units) {
        if (ally.team !== u.team || ally.statuses.some((s) => s.def.id === def.id)) continue;
        ally.statuses.push({
          def: { ...def, permanent: true },
          remaining: Infinity,
          amount: wholeFightAmount(u, def),
          source: u.id,
        });
        events.push({ t: 'status', unit: ally.id, status: def.id, on: true });
      }
    }
  }

  // The opening effects of gear: a status the wearer starts the fight with.
  for (const u of units) {
    for (const e of u.def.effects ?? []) {
      if (e.kind === 'opening') {
        applyStatus(u, u, effectStatus(e), { attr: 'vit', id: 'item_opening' });
      }
    }
  }

  // A team has lost when its units are gone; summons do not keep it in the fight.
  const alive = (team: 'party' | 'enemy') =>
    units.some((u) => u.alive && u.team === team && !u.owner);

  function currentOutcome(): Outcome | null {
    if (!alive('party')) return 'defeat';
    if (!alive('enemy')) {
      // Enemies still waiting behind a wall: the room opens and the fight goes on.
      const rooms = [...closed].filter((id) =>
        waiting.some((w) => w.def.room === id && w.team === 'enemy'),
      );
      if (rooms.length === 0) return 'victory';
      for (const id of rooms) openRoom(id);
      return null;
    }
    return null;
  }

  function kill(u: UnitState) {
    u.alive = false;
    if (u.team === 'enemy' && !u.owner) enemyDeaths += 1;
    // Anyone but a summon leaves a corpse for a few rounds.
    if (!u.owner) u.corpse = CORPSE_ROUNDS;
    events.push({ t: 'death', unit: u.id });
  }

  /** Share of damage of `type` that the target's resistance takes off. */
  const resistOf = (target: UnitState, type: DamageType): number =>
    resistPct(target.resist[type] ?? 0, target.def.level);

  function applyStatus(
    target: UnitState,
    caster: UnitState,
    given: StatusDef,
    skill: Pick<SkillDef, 'attr' | 'id'>,
  ) {
    if (!target.alive) return;
    let def = given;
    const wet = target.statuses.find((x) => x.def.id === 'wet');
    const chilled = target.statuses.find((x) => x.def.id === 'chilled');
    // Water puts out fire: a wet unit does not catch fire, and is dry after.
    if (def.id === 'burn' && wet) {
      removeStatus(target, wet);
      return;
    }
    // Wet and chilled together freeze.
    if ((def.id === 'chilled' && wet) || (def.id === 'wet' && chilled)) {
      if (wet) removeStatus(target, wet);
      if (chilled) removeStatus(target, chilled);
      def = FREEZE;
    }
    const amount =
      def.kind === 'dot' || def.kind === 'hot' || def.kind === 'shield'
        ? Math.max(
            1,
            Math.round(
              (def.power / 10) * unitSpellBase(caster.def) * skillAttrMult(caster.def, skill),
            ),
          )
        : 0;
    const duration = def.duration + (caster.def.skillMods?.[skill.id]?.rounds ?? 0);
    // A form: one at a time, and taking the same one again ends it.
    if (def.kind === 'form') {
      const current = target.statuses.find((s) => s.def.kind === 'form');
      if (current) removeStatus(target, current);
      if (current?.def.id === def.id) return;
      const add = Math.round((target.base.maxHp * (def.maxHpPct ?? 0)) / 100);
      target.base.maxHp += add;
      target.hp += add;
      target.statuses.push({
        def: { ...def, permanent: true },
        remaining: Infinity,
        amount: add,
        source: caster.id,
      });
      events.push({
        t: 'status',
        unit: target.id,
        status: def.id,
        on: true,
        sprite: `${target.def.sprite ?? 'unit'}_${def.sprite}`,
        hp: target.hp,
        maxHp: target.base.maxHp,
      });
      return;
    }
    const existing = target.statuses.find((s) => s.def.id === def.id);
    // A status that lasts the whole fight is not shortened or refreshed.
    if (existing?.def.permanent) return;
    if (existing) {
      existing.remaining = duration;
      existing.amount = amount;
    } else {
      target.statuses.push({ def, remaining: duration, amount, source: caster.id });
      events.push({ t: 'status', unit: target.id, status: def.id, on: true });
    }
  }

  function targetsOf(
    caster: UnitState,
    skill: SkillDef,
    primary: UnitState | null,
    centre: Box,
  ): UnitState[] {
    const sideOk = (u: UnitState) =>
      u.alive &&
      (skill.side === 'ally'
        ? u.team === caster.team
        : skill.side === 'enemy'
          ? u.team !== caster.team
          : u === caster);
    if (skill.shape === 'ring') {
      const r = skill.radius ?? skill.range;
      return units.filter((u) => sideOk(u) && u !== caster && distance(u, caster) <= r);
    }
    if (skill.shape === 'line' || skill.shape === 'cone') {
      const aim = primary ?? centre;
      const tiles = (skill.shape === 'line' ? rayTiles : coneTiles)(grid, caster, aim, skill.range);
      const hit = new Set(tiles.map((t) => tileIndex(grid, t.x, t.y)));
      return units.filter(
        (u) =>
          sideOk(u) && u !== caster && footprint(u).some((t) => hit.has(tileIndex(grid, t.x, t.y))),
      );
    }
    if (!skill.radius) return primary ? [primary] : [];
    return units.filter((u) => sideOk(u) && distance(u, centre) <= skill.radius!);
  }

  const roll = (min: number, max: number) => min + rng.next() * (max - min);

  /** How far a unit's damage skills reach and whether it casts spells (for the AI's conditions). */
  function profile(u: UnitState) {
    let reach = 1;
    let casts = false;
    for (const id of u.def.skills) {
      const s = skills[id];
      if (!s) continue;
      if (s.kind === 'damage') reach = Math.max(reach, s.range);
      if (s.source === 'spell' && (s.kind === 'damage' || s.kind === 'heal')) casts = true;
    }
    u.reach = reach;
    u.casts = casts;
  }

  /** Takes a status off a unit and logs it. */
  function removeStatus(u: UnitState, st: UnitState['statuses'][number]) {
    const i = u.statuses.indexOf(st);
    if (i < 0) return;
    u.statuses.splice(i, 1);
    if (st.def.kind === 'form') {
      // Back to its own shape: the extra health goes (it keeps at least 1).
      u.base.maxHp -= st.amount;
      u.hp = Math.max(1, Math.min(u.hp, u.base.maxHp));
      events.push({
        t: 'status',
        unit: u.id,
        status: st.def.id,
        on: false,
        hp: u.hp,
        maxHp: u.base.maxHp,
      });
      return;
    }
    events.push({ t: 'status', unit: u.id, status: st.def.id, on: false });
  }

  // ---------- ground (surfaces) ----------

  interface Surface {
    kind: SurfaceKind;
    rounds: number;
    power: number;
    owner: UnitState;
  }
  const surfaces = new Map<number, Surface>();
  const cells = grid.width * grid.height;
  grid.hazards = { party: new Uint8Array(cells), enemy: new Uint8Array(cells) };
  const pointOf = (i: number): Point => ({ x: i % grid.width, y: Math.floor(i / grid.width) });
  const tilesUnder = (u: UnitState) => footprint(u).map((t) => tileIndex(grid, t.x, t.y));

  /** Does this ground hurt units of `team`? */
  function harmfulTo(sf: Surface, team: Team): boolean {
    switch (sf.kind) {
      case 'burning':
      case 'poison':
      case 'ice':
        return true;
      case 'smoke':
      case 'vines':
      case 'trap':
      case 'holy':
        return team !== sf.owner.team;
      default:
        return false;
    }
  }

  function syncHazards() {
    const h = grid.hazards!;
    h.party.fill(0);
    h.enemy.fill(0);
    for (const [i, sf] of surfaces) {
      if (harmfulTo(sf, 'party')) h.party[i] = 1;
      if (harmfulTo(sf, 'enemy')) h.enemy[i] = 1;
    }
  }

  /** Logs ground appearing or going: one event per kind (and duration). */
  function logSurfaces(
    on: boolean,
    changed: Array<{ i: number; kind: SurfaceKind; rounds?: number }>,
  ) {
    const groups = new Map<string, { kind: SurfaceKind; rounds?: number; tiles: Point[] }>();
    for (const c of changed) {
      const key = `${c.kind}:${c.rounds ?? ''}`;
      const g = groups.get(key) ?? { kind: c.kind, rounds: c.rounds, tiles: [] };
      g.tiles.push(pointOf(c.i));
      groups.set(key, g);
    }
    for (const g of groups.values()) {
      events.push({
        t: 'surface',
        kind: g.kind,
        tiles: g.tiles,
        on,
        ...(on && g.rounds !== undefined ? { rounds: g.rounds } : {}),
      });
    }
  }

  function clearSurface(tiles: number[]) {
    const gone: Array<{ i: number; kind: SurfaceKind }> = [];
    for (const i of tiles) {
      const old = surfaces.get(i);
      if (!old) continue;
      surfaces.delete(i);
      gone.push({ i, kind: old.kind });
    }
    if (gone.length) {
      logSurfaces(false, gone);
      syncHazards();
    }
  }

  /**
   * Lays ground on tiles, with the combos (fire on poison explodes, fire and ice make water, water
   * puts out fire); then everyone standing there gets it at once.
   */
  function placeSurface(
    tiles: number[],
    kind: SurfaceKind,
    rounds: number,
    power: number,
    owner: UnitState,
  ) {
    const added: Array<{ i: number; kind: SurfaceKind; rounds: number }> = [];
    const removed: Array<{ i: number; kind: SurfaceKind }> = [];
    const boom: number[] = [];
    for (const i of tiles) {
      if (grid.blocked[i]) continue;
      const old = surfaces.get(i);
      let k: SurfaceKind | null = kind;
      if (old) {
        if (kind === 'burning' && old.kind === 'poison') boom.push(i);
        else if (kind === 'burning' && old.kind === 'ice') k = 'water';
        else if (kind === 'ice' && old.kind === 'burning') k = 'water';
        else if (kind === 'water' && old.kind === 'burning') k = null;
        removed.push({ i, kind: old.kind });
        surfaces.delete(i);
      }
      if (k) {
        surfaces.set(i, { kind: k, rounds, power, owner });
        added.push({ i, kind: k, rounds });
      }
    }
    if (removed.length) logSurfaces(false, removed);
    if (added.length) logSurfaces(true, added);
    syncHazards();
    if (boom.length) explode(boom, owner);
    const set = new Set(tiles);
    for (const u of units) if (u.alive && tilesUnder(u).some((i) => set.has(i))) touch(u);
  }

  /** A fire skill on the ground: poison clouds there blow up, ice melts into water. */
  function fireOn(tiles: number[], by: UnitState) {
    const poison = tiles.filter((i) => surfaces.get(i)?.kind === 'poison');
    const ice = tiles.filter((i) => surfaces.get(i)?.kind === 'ice');
    if (poison.length) {
      clearSurface(poison);
      explode(poison, by);
    }
    if (ice.length) {
      const rounds = Math.max(...ice.map((i) => surfaces.get(i)!.rounds));
      placeSurface(ice, 'water', rounds, 0, by);
    }
  }

  /** A blast of fire on every unit within a tile of these tiles (each one hit once). */
  function explode(tiles: number[], by: UnitState) {
    const pts = tiles.map(pointOf);
    const hit = units.filter(
      (u) => u.alive && footprint(u).some((t) => pts.some((p) => distance(t, p) <= 1)),
    );
    const raw = unitSpellBase(by.def) * SCALING.explosionMultiplier;
    for (const u of hit) deal(u, by, EXPLOSION, raw, 'fire', false, undefined);
  }

  /** Lightning on a wet unit stuns it, and runs through the water it stands in. */
  function shock(target: UnitState, by: UnitState) {
    const struck = new Set<UnitState>([target]);
    const start = tilesUnder(target).filter((i) => surfaces.get(i)?.kind === 'water');
    const seen = new Set(start);
    const queue = [...start];
    while (queue.length) {
      const p = pointOf(queue.pop()!);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = p.x + dx;
          const y = p.y + dy;
          if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) continue;
          const i = tileIndex(grid, x, y);
          if (seen.has(i) || surfaces.get(i)?.kind !== 'water') continue;
          seen.add(i);
          queue.push(i);
        }
      }
    }
    for (const u of units) if (u.alive && tilesUnder(u).some((i) => seen.has(i))) struck.add(u);
    for (const u of struck) {
      const wet = u.statuses.find((x) => x.def.id === 'wet');
      if (!wet && !tilesUnder(u).some((i) => seen.has(i))) continue;
      if (wet) removeStatus(u, wet);
      applyStatus(u, by, SHOCK, SURFACE_SKILL);
    }
  }

  /** What the ground under a unit does to it (when it walks in, and at the end of its turn). */
  function touch(u: UnitState) {
    for (const i of tilesUnder(u)) {
      if (!u.alive) return;
      const sf = surfaces.get(i);
      if (!sf) continue;
      const friend = u.team === sf.owner.team;
      const give = (def: StatusDef) => applyStatus(u, sf.owner, def, SURFACE_SKILL);
      switch (sf.kind) {
        case 'burning':
          give({ id: 'burn', kind: 'dot', duration: 2, power: sf.power, damageType: 'fire' });
          break;
        case 'poison':
          give({ id: 'poison', kind: 'dot', duration: 2, power: sf.power, damageType: 'poison' });
          break;
        case 'ice':
          give(SLOW);
          give(CHILLED);
          break;
        case 'water':
          give(WET);
          break;
        case 'holy':
          give(
            friend
              ? { id: 'blessed', kind: 'hot', duration: 1, power: sf.power }
              : { id: 'holy_fire', kind: 'dot', duration: 1, power: sf.power, damageType: 'light' },
          );
          break;
        case 'vines':
          if (!friend) {
            give(ROOT);
            give({ id: 'thorn', kind: 'dot', duration: 2, power: sf.power, damageType: 'cut' });
          }
          break;
        case 'smoke':
          if (!friend) give(BLIND);
          break;
        case 'trap':
          if (!friend) {
            give(ROOT);
            give({ id: 'bleed', kind: 'dot', duration: 3, power: sf.power, damageType: 'blood' });
            clearSurface([i]);
          }
          break;
      }
    }
  }

  /** The tiles a skill covers: its shape, its area, or the tile(s) of its target. */
  function areaTiles(caster: UnitState, skill: SkillDef, primary: UnitState | null, centre: Box) {
    const disc = (c: Box, r: number) => {
      const out: number[] = [];
      for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
          if (distance(c, { x, y }) <= r && !grid.blocked[tileIndex(grid, x, y)]) {
            out.push(tileIndex(grid, x, y));
          }
        }
      }
      return out;
    };
    if (skill.surface?.radius !== undefined) return disc(centre, skill.surface.radius);
    if (skill.shape === 'ring') {
      return disc(caster, skill.radius ?? skill.range).filter(
        (i) => !tilesUnder(caster).includes(i),
      );
    }
    if (skill.shape === 'line' || skill.shape === 'cone') {
      const aim = primary ?? centre;
      return (skill.shape === 'line' ? rayTiles : coneTiles)(grid, caster, aim, skill.range).map(
        (t) => tileIndex(grid, t.x, t.y),
      );
    }
    if (skill.radius) return disc(centre, skill.radius);
    return footprint(centre).map((t) => tileIndex(grid, t.x, t.y));
  }

  /** Heals `u` by up to `amount` (never above its maximum), logged under `skill`. */
  function healBy(u: UnitState, amount: number, skill: string) {
    const gain = Math.min(Math.round(amount), u.base.maxHp - u.hp);
    if (gain <= 0 || !u.alive) return;
    u.hp += gain;
    events.push({ t: 'heal', target: u.id, source: u.id, skill, amount: gain, hp: u.hp });
  }

  /** Applies one part of a hit and returns false when the target died of it. */
  function deal(
    target: UnitState,
    caster: UnitState,
    skill: SkillDef,
    raw: number,
    type: DamageType,
    crit: boolean,
    chance: number | undefined,
    flags: { extra?: boolean; offhand?: boolean; ricochet?: boolean; ambush?: boolean } = {},
  ): boolean {
    const resist = resistOf(target, type);
    // A frozen unit shatters: the hit is stronger and the freeze is gone.
    const frozen = !flags.extra && isFrozen(target);
    if (frozen) {
      for (const st of [...target.statuses]) if (st.def.kind === 'freeze') removeStatus(target, st);
    }
    const mult = defenseMult(target) * (frozen ? SCALING.shatterMultiplier : 1);
    let amount = Math.max(1, Math.round(raw * mult * (1 - resist)));
    // Shields take the damage first.
    let absorbed = 0;
    for (const st of [...target.statuses]) {
      if (st.def.kind !== 'shield' || amount <= 0) continue;
      const take = Math.min(amount, st.amount);
      st.amount -= take;
      amount -= take;
      absorbed += take;
      if (st.amount <= 0) removeStatus(target, st);
    }
    target.hp = Math.max(0, target.hp - amount);
    if (caster !== target) {
      target.hitSinceTurn = true;
      target.lastAttacker = caster.id;
    }
    events.push({
      t: 'damage',
      target: target.id,
      source: caster.id,
      skill: skill.id,
      amount,
      crit,
      hp: target.hp,
      type,
      resist: Math.round(resist * 100),
      ...(chance !== undefined ? { chance: Math.round(chance) } : {}),
      ...(flags.extra ? { extra: true } : {}),
      ...(flags.offhand ? { offhand: true as const } : {}),
      ...(flags.ricochet ? { ricochet: true as const } : {}),
      ...(flags.ambush ? { ambush: true as const } : {}),
      ...(absorbed > 0 ? { absorbed } : {}),
      ...(frozen ? { shatter: true as const } : {}),
    });
    if (skill.source === 'weapon' && !flags.extra) itemEffects(target, caster, skill, amount, type);
    // Life steal from the skill itself and from the caster's statuses.
    const steal = (skill.lifeSteal ?? 0) + lifeStealPct(caster, skill.source);
    if (steal > 0 && amount > 0 && caster !== target) {
      healBy(caster, (amount * steal) / 100, 'lifesteal');
    }
    if (!flags.extra) thornsBack(target, caster, amount, type);
    if (target.hp === 0) {
      kill(target);
      return false;
    }
    if (type === 'electric' && !flags.extra && amount + absorbed > 0) shock(target, caster);
    return true;
  }

  /** What the gear of the attacker and of the one hit does when a weapon hit lands. */
  function itemEffects(
    target: UnitState,
    caster: UnitState,
    skill: SkillDef,
    amount: number,
    type: DamageType,
  ) {
    for (const e of caster.def.effects ?? []) {
      if (e.kind === 'steal') {
        const got = Math.max(1, Math.round((amount * e.pct) / 100));
        if (e.resource === 'hp') {
          const gain = Math.min(got, caster.base.maxHp - caster.hp);
          if (gain > 0) {
            caster.hp += gain;
            events.push({
              t: 'heal',
              target: caster.id,
              source: caster.id,
              skill: 'item_steal',
              amount: gain,
              hp: caster.hp,
            });
          }
        } else {
          caster.mana = Math.min(caster.base.maxMana, caster.mana + got);
        }
      } else if (e.kind === 'on_hit' && target.hp > 0 && rng.chance(e.chance)) {
        applyStatus(target, caster, effectStatus(e), skill);
      }
    }
    for (const e of target.def.effects ?? []) {
      if (e.kind !== 'thorns' || !caster.alive || caster.hp <= 1 || distance(target, caster) > 1) {
        continue;
      }
      const resist = resistOf(caster, type);
      const back = Math.max(1, Math.round(((amount * e.pct) / 100) * (1 - resist)));
      // Thorns hurt but never kill.
      caster.hp = Math.max(1, caster.hp - back);
      events.push({
        t: 'damage',
        target: caster.id,
        source: target.id,
        skill: 'item_thorns',
        amount: back,
        crit: false,
        hp: caster.hp,
        type,
        resist: Math.round(resist * 100),
      });
    }
  }

  /** Thorns statuses: a unit hit from the next tile sends a share back (it never kills). */
  function thornsBack(target: UnitState, caster: UnitState, amount: number, type: DamageType) {
    if (caster === target || !caster.alive || caster.hp <= 1 || distance(target, caster) > 1)
      return;
    let pct = 0;
    for (const st of target.statuses) if (st.def.kind === 'thorns') pct += st.def.pct;
    if (pct <= 0 || amount <= 0) return;
    const resist = resistOf(caster, type);
    const back = Math.max(1, Math.round(((amount * pct) / 100) * (1 - resist)));
    caster.hp = Math.max(1, caster.hp - back);
    events.push({
      t: 'damage',
      target: caster.id,
      source: target.id,
      skill: 'thorns',
      amount: back,
      crit: false,
      hp: caster.hp,
      type,
      resist: Math.round(resist * 100),
    });
  }

  /** How many of each kind a unit has called up in this fight (to give every summon its own id). */
  const called = new Map<string, number>();
  /** The turn order of the round being played: a summon joins the end of it and acts this round. */
  let roundOrder: UnitState[] | null = null;

  /** A summon appears on the free tile beside its caster and acts in the turn it was called, last in line. */
  /** A summoning skill: as many as it calls (`count`), within the limit and while there is room. */
  function callUp(caster: UnitState, skill: SkillDef) {
    const def = skill.summon!;
    for (let k = 0; k < (def.count ?? 1); k++) {
      const out = units.filter(
        (u) => u.alive && u.owner === caster.id && u.group === def.group,
      ).length;
      if (k > 0 && out >= summonLimit(caster, skill)) break;
      if (!callOne(caster, skill)) break;
    }
  }

  /** One summon beside its caster; false when there is no room. */
  function callOne(caster: UnitState, skill: SkillDef): boolean {
    const def = skill.summon!;
    const tile = summonTile(grid, units, caster, def.size ?? 1);
    if (!tile) return false;
    const n = (called.get(`${caster.id}~${def.group}`) ?? 0) + 1;
    called.set(`${caster.id}~${def.group}`, n);
    const power = caster.def.skillMods?.[skill.id]?.power ?? 1;
    // Shares of the caster's best attribute (a necromancer's Intelligence makes its skeletons), so
    // a summoner does not have to raise the attributes its summons fight with.
    const top = Math.max(...Object.values(caster.def.attributes));
    const attr = (k: 'str' | 'dex' | 'int' | 'vit' | 'energy') =>
      Math.max(1, Math.round(top * (def.shares[k] ?? 0.5) * power));
    const unitDef: UnitDef = {
      id: `${caster.id}~${def.group}${n}`,
      name: def.name,
      team: caster.team,
      level: caster.def.level,
      attributes: {
        str: attr('str'),
        dex: attr('dex'),
        int: attr('int'),
        vit: attr('vit'),
        energy: attr('energy'),
      },
      move: def.move,
      ...(caster.def.model === 'hero'
        ? {
            power: summonPower(caster.def.level) * (1 + (caster.def.summonBoostPct ?? 0) / 100),
          }
        : {}),
      skills: def.skills,
      ai: upgradeAi(def.ai),
      ...(def.size ? { size: def.size } : {}),
      ...(def.sprite ? { sprite: def.sprite } : {}),
      ...(def.weapon
        ? { weapon: weaponRange(caster.def.level, def.weapon.type, def.weapon.quality) }
        : {}),
    };
    const unit = unitState(unitDef, tile.x, tile.y);
    profile(unit);
    unit.owner = caster.id;
    unit.group = def.group;
    units.push(unit);
    // It acts in the turn it was called, last in line (after everyone already waiting for theirs).
    roundOrder?.push(unit);
    events.push({
      t: 'summon',
      unit: unit.id,
      caster: caster.id,
      skill: skill.id,
      name: unitDef.name,
      team: unit.team,
      level: unitDef.level,
      sprite: unitDef.sprite ?? null,
      ...(unit.size > 1 ? { size: unit.size } : {}),
      x: unit.x,
      y: unit.y,
      hp: unit.hp,
      maxHp: unit.base.maxHp,
      mana: unit.mana,
      maxMana: unit.base.maxMana,
    });
    // A heavy summon lands on the enemies around it.
    if (def.landing) {
      const l = def.landing;
      const raw = unitSpellBase(caster.def) * (l.power / 10);
      const hit = { ...skill, id: skill.id, source: 'spell' as const, damageType: l.damageType };
      for (const u of [...units]) {
        if (!u.alive || u.team === caster.team || distance(u, unit) > l.radius) continue;
        if (deal(u, caster, hit, raw, l.damageType, false, undefined) && l.status) {
          applyStatus(u, caster, l.status, skill);
        }
      }
    }
    return true;
  }

  function useSkill(
    caster: UnitState,
    skill: SkillDef,
    primary: UnitState | null,
    reaction = false,
    ground?: Point,
  ) {
    // Aimed at a tile: the area lands there and nobody is the primary target.
    let centre: Box = primary ?? { ...ground!, size: 1 };
    if (!reaction) {
      caster.mana -= skillCost(caster, skill);
      // Cooldown N: not ready on the user's next N turns (the counter runs down at the end of
      // every round, starting with this one).
      if (skill.cooldown > 0) caster.cooldowns[skill.id] = skill.cooldown + 1;
    }
    events.push({
      t: 'skill',
      unit: caster.id,
      skill: skill.id,
      target: primary?.id ?? '',
      x: centre.x,
      y: centre.y,
      vfx: skill.vfx ?? null,
      mana: caster.mana,
      ...(reaction ? { reaction: true } : {}),
    });

    if (skill.corpseBlast) {
      corpseBlast(caster, skill, primary ?? centre);
      return;
    }
    if (skill.summon) {
      callUp(caster, skill);
      return;
    }

    if (skill.dash) {
      caster.movesLeft += skill.dash;
      caster.noProvoke = true;
    }
    if (skill.blink) {
      blinkAway(caster, skill.range);
      touch(caster);
    }
    if (skill.charge && primary) {
      // A straight run to the target; it only hits if it got there.
      const path = chargePath(
        grid,
        caster,
        primary,
        occupiedTiles(grid, units, caster),
        skill.range,
      );
      if (path && path.length > 0) {
        const end = path[path.length - 1]!;
        caster.x = end.x;
        caster.y = end.y;
        events.push({ t: 'move', unit: caster.id, path, style: 'charge' });
        touch(caster);
      }
      if (distance(caster, primary) > 1) return;
    }
    if (skill.leap && primary) {
      stepBeside(caster, primary, 'leap');
      touch(caster);
      // The area lands around where the caster came down.
      if (skill.radius) centre = { x: caster.x, y: caster.y, size: caster.size };
    }
    if (skill.swap && primary) {
      swapPlaces(caster, primary);
      touch(caster);
      touch(primary);
    }
    if (skill.teleport) {
      stepBeside(caster, primary!);
      if (skill.status && caster.alive && rng.chance(skill.statusChance ?? 100)) {
        applyStatus(caster, caster, skill.status, skill);
      }
      return;
    }

    const attrBonus = skillAttrMult(caster.def, skill) * (caster.def.power ?? 1);
    // The unit's own skill and class skill levels make the skill stronger.
    const strength = caster.def.skillMods?.[skill.id]?.power ?? 1;
    // Hiding is broken by a damaging skill, and the first hit out of it is an ambush.
    const ambush = skill.kind === 'damage' && isHidden(caster);
    let firstHit = false;
    // Where an area skill landed, before anyone is pushed (the others are pushed away from here).
    const impact = { x: centre.x, y: centre.y, size: sizeOf(centre) };
    const victims = targetsOf(caster, skill, primary, centre);
    // Pulled from the nearest first, so the ones behind are not stopped by the ones in front.
    if (skill.pull) victims.sort((a, b) => distance(a, caster) - distance(b, caster));
    for (const target of victims) {
      if (skill.kind === 'damage') {
        const res = strike(caster, skill, target, strength, { ambush });
        if (target === primary) firstHit = res !== 'miss';
      } else if (skill.kind === 'heal') {
        const s = SCALING.rollSpread;
        const wanted = Math.max(
          1,
          Math.round(
            unitSpellBase(caster.def) *
              roll(1 - s, 1 + s) *
              (skill.power / 10) *
              strength *
              attrBonus,
          ),
        );
        const amount = Math.min(wanted, target.base.maxHp - target.hp);
        target.hp += amount;
        events.push({
          t: 'heal',
          target: target.id,
          source: caster.id,
          skill: skill.id,
          amount,
          hp: target.hp,
        });
      }
      if (skill.cleanse && target.alive) {
        for (const st of [...target.statuses]) if (isHarmful(st.def)) removeStatus(target, st);
      }
      if (skill.status && target.alive && rng.chance(skill.statusChance ?? 100)) {
        applyStatus(target, caster, skill.status, skill);
      }
      if (skill.push && target.alive) {
        // Away from the caster; the other targets of an area skill away from the point of impact.
        const from = skill.radius && target !== primary ? impact : caster;
        pushTarget(caster, target, from, skill.push.distance, skill.push.knockdown);
      }
      if (skill.pull && target.alive) pullTarget(caster, target, skill.pull.distance);
    }
    // A bouncing arrow goes on from the target it hit to the nearest other enemy, weaker each time.
    if (skill.kind === 'damage' && skill.ricochet && firstHit && primary) {
      const { bounces, falloff, reach } = skill.ricochet;
      const hit = new Set([primary.id]);
      let last = primary;
      for (let i = 1; i <= bounces; i++) {
        const next = units
          .filter(
            (u) =>
              u.alive &&
              u.team !== caster.team &&
              !hit.has(u.id) &&
              !isHidden(u) &&
              distance(u, last) <= reach,
          )
          .sort((a, b) => distance(a, last) - distance(b, last) || (a.id < b.id ? -1 : 1))[0];
        if (!next) break;
        hit.add(next.id);
        strike(caster, skill, next, strength, { mult: falloff ** i, ricochet: true, ambush });
        if (skill.status && next.alive && rng.chance(skill.statusChance ?? 100)) {
          applyStatus(next, caster, skill.status, skill);
        }
        last = next;
      }
    }
    if (ambush) {
      for (const st of [...caster.statuses]) {
        if (st.def.kind !== 'stealth') continue;
        caster.statuses.splice(caster.statuses.indexOf(st), 1);
        events.push({ t: 'status', unit: caster.id, status: st.def.id, on: false });
      }
    }
    // The ground: what the skill leaves, and fire meeting what is already there.
    const area = areaTiles(caster, skill, primary, centre);
    if (skill.surface) {
      const sf = skill.surface;
      placeSurface(area, sf.kind, sf.rounds, sf.power ?? skill.power, caster);
    } else if (skill.damageType === 'fire') {
      fireOn(area, caster);
    }
  }

  /** Blows up the corpse nearest to `near` within reach of the caster: fire around it. */
  function corpseBlast(caster: UnitState, skill: SkillDef, near: Box) {
    const blast = skill.corpseBlast!;
    const body = units
      .filter((u) => !u.alive && (u.corpse ?? 0) > 0 && distance(u, caster) <= skill.range)
      .sort((a, b) => distance(a, near) - distance(b, near) || (a.id < b.id ? -1 : 1))[0];
    if (!body) return;
    body.corpse = 0;
    events.push({ t: 'corpse', unit: body.id });
    const strength = caster.def.skillMods?.[skill.id]?.power ?? 1;
    const raw = ((body.base.maxHp * blast.pct) / 100) * strength;
    const type = skill.damageType ?? 'fire';
    for (const u of units) {
      if (!u.alive || u.team === caster.team || distance(u, body) > blast.radius) continue;
      deal(u, caster, skill, raw, type, false, undefined);
    }
    if (type === 'fire')
      fireOn(areaTiles(caster, { ...skill, radius: blast.radius }, null, body), caster);
  }

  // ---------- forced movement (a trample, a push) ----------

  /** Moves a unit that someone else moved: logged as a forced move, never an opportunity attack. */
  function forceMove(u: UnitState, path: Point[], by: UnitState) {
    const to = path[path.length - 1]!;
    u.x = to.x;
    u.y = to.y;
    events.push({ t: 'move', unit: u.id, path, forced: true, by: by.id });
    touch(u);
  }

  /** The free square for a unit of its size nearest to where it stands: smallest gap, then lowest tile. */
  function nearestFreeSquare(u: UnitState, taken: ReadonlySet<number>): Point | null {
    let best: Point | null = null;
    let bestScore = Infinity;
    for (let y = 0; y + u.size <= grid.height; y++) {
      for (let x = 0; x + u.size <= grid.width; x++) {
        if (!squareFits(grid, x, y, u.size, taken)) continue;
        const score = Math.max(Math.abs(x - u.x), Math.abs(y - u.y)) * 10_000 + y * grid.width + x;
        if (score < bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    return best;
  }

  /**
   * Where the units in the way of a trampling step end up: each (top row first) goes to the free square
   * nearest to where it stands, off the trampler's new square and off everyone else. Null when one of
   * them cannot be moved or has nowhere to go: the step cannot be taken.
   */
  function tramplePlan(unit: UnitState, step: Point): Array<{ u: UnitState; to: Point }> | null {
    const newTiles = new Set(
      footprint({ x: step.x, y: step.y, size: unit.size }).map((t) => t.y * grid.width + t.x),
    );
    const hit = units.filter(
      (u) =>
        u.alive && u !== unit && footprint(u).some((t) => newTiles.has(t.y * grid.width + t.x)),
    );
    if (hit.length === 0) return [];
    if (hit.some((u) => !pushable(unit, u))) return null;
    hit.sort((a, b) => a.y - b.y || a.x - b.x);
    const moving = new Set(hit);
    const tilesOf = (u: { x: number; y: number; size: number }) =>
      footprint(u).map((t) => t.y * grid.width + t.x);
    // The pushed units land clear of everyone else, of the trampler's new square and of the square it
    // is leaving (it moves after them, so the log never shows two units on one tile).
    const taken = occupiedTiles(
      grid,
      units.filter((u) => !moving.has(u)),
      unit,
    );
    for (const t of newTiles) taken.add(t);
    for (const t of tilesOf(unit)) taken.add(t);
    const out: Array<{ u: UnitState; to: Point }> = [];
    for (const u of hit) {
      // The others still to move are still standing where they are.
      const here = new Set(taken);
      for (const o of hit) {
        if (o !== u && !out.some((p) => p.u === o)) for (const t of tilesOf(o)) here.add(t);
      }
      const to = nearestFreeSquare(u, here);
      if (!to) return null;
      for (const t of tilesOf({ x: to.x, y: to.y, size: u.size })) taken.add(t);
      out.push({ u, to });
    }
    return out;
  }

  /** The direction (one of eight) from `origin` to `target`, from their centres; null when they coincide. */
  function pushDirection(
    origin: { x: number; y: number; size: number },
    target: UnitState,
  ): [number, number] | null {
    const dx = 2 * target.x + target.size - (2 * origin.x + origin.size);
    const dy = 2 * target.y + target.size - (2 * origin.y + origin.size);
    if (dx === 0 && dy === 0) return null;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    if (ay * 2 <= ax) return [sx, 0];
    if (ax * 2 <= ay) return [0, sy];
    return [sx, sy];
  }

  /** A pushing skill: the target slides up to `distance` tiles away from `origin`, stopping at the first obstacle. */
  function pushTarget(
    caster: UnitState,
    target: UnitState,
    origin: { x: number; y: number; size: number },
    distance: number,
    knockdown = false,
  ) {
    if (target === caster || !target.alive || !canBeMoved(target)) return;
    const dir = pushDirection(origin, target);
    if (!dir) return;
    const taken = occupiedTiles(grid, units, target);
    let at: Point = { x: target.x, y: target.y };
    const path: Point[] = [];
    for (let i = 0; i < distance; i++) {
      const nx = at.x + dir[0];
      const ny = at.y + dir[1];
      if (!squareFits(grid, nx, ny, target.size, taken)) break;
      if (
        dir[0] !== 0 &&
        dir[1] !== 0 &&
        (!squareOpen(grid, nx, at.y, target.size) || !squareOpen(grid, at.x, ny, target.size))
      ) {
        break;
      }
      at = { x: nx, y: ny };
      path.push(at);
    }
    if (path.length > 0) forceMove(target, path, caster);
    // Slammed into a wall or a unit before the push was over: it falls down.
    if (knockdown && path.length < distance && target.alive) {
      applyStatus(target, caster, KNOCKDOWN, { attr: 'str', id: 'knockdown' });
    }
  }

  /** A pull: the target is dragged toward the caster, up to `steps` tiles, stopping beside it or at an obstacle. */
  function pullTarget(caster: UnitState, target: UnitState, steps: number) {
    if (target === caster || !target.alive || !canBeMoved(target)) return;
    const taken = occupiedTiles(grid, units, target);
    const path: Point[] = [];
    let at: Point = { x: target.x, y: target.y };
    for (let i = 0; i < steps; i++) {
      const box = { x: at.x, y: at.y, size: target.size };
      if (distance(box, caster) <= 1) break;
      const dir = pushDirection(
        { x: caster.x, y: caster.y, size: caster.size },
        {
          ...target,
          x: at.x,
          y: at.y,
        },
      );
      if (!dir) break;
      const nx = at.x - dir[0];
      const ny = at.y - dir[1];
      if (!squareFits(grid, nx, ny, target.size, taken)) break;
      at = { x: nx, y: ny };
      path.push(at);
    }
    if (path.length > 0) {
      target.x = at.x;
      target.y = at.y;
      events.push({ t: 'move', unit: target.id, path, forced: true, by: caster.id, style: 'pull' });
      touch(target);
    }
  }

  /** Blink: to the free tile within `range` that is farthest from the unit's enemies (ties: nearest, then reading order). */
  function blinkAway(unit: UnitState, range: number) {
    const taken = occupiedTiles(grid, units, unit);
    const foes = units.filter((u) => u.alive && u.team !== unit.team);
    let best: Point | null = null;
    let bestScore = -Infinity;
    for (let y = 0; y + unit.size <= grid.height; y++) {
      for (let x = 0; x + unit.size <= grid.width; x++) {
        const box = { x, y, size: unit.size };
        const d = distance(unit, box);
        if (d < 1 || d > range || !squareFits(grid, x, y, unit.size, taken)) continue;
        const safe = foes.length ? Math.min(...foes.map((f) => distance(f, box))) : 0;
        const score = safe * 10_000 - d * 100 - (y * grid.width + x) / 1000;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    if (!best) return;
    unit.x = best.x;
    unit.y = best.y;
    events.push({ t: 'move', unit: unit.id, path: [best], teleport: true, style: 'blink' });
  }

  /** Caster and target trade places (single tiles; an enemy that cannot be moved stays). */
  function swapPlaces(caster: UnitState, target: UnitState) {
    if (caster.size !== 1 || target.size !== 1 || target === caster || !target.alive) return;
    if (target.team !== caster.team && !canBeMoved(target)) return;
    const from = { x: caster.x, y: caster.y };
    caster.x = target.x;
    caster.y = target.y;
    target.x = from.x;
    target.y = from.y;
    events.push({
      t: 'move',
      unit: caster.id,
      path: [{ x: caster.x, y: caster.y }],
      teleport: true,
      style: 'swap',
    });
    events.push({
      t: 'move',
      unit: target.id,
      path: [{ x: target.x, y: target.y }],
      teleport: true,
      forced: true,
      by: caster.id,
      style: 'swap',
    });
  }

  /** The free square beside `target` (for a unit of this unit's size) that is nearest to `unit`, or null. */
  function stepBeside(unit: UnitState, target: UnitState, style?: 'leap') {
    const taken = occupiedTiles(grid, units, unit);
    let best: Point | null = null;
    let bestScore = Infinity;
    for (const { x, y } of freeSquaresAround(grid, target, unit.size, taken)) {
      const score = distance(unit, { x, y, size: unit.size }) * 100 + (y * grid.width + x);
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    if (!best) return;
    unit.x = best.x;
    unit.y = best.y;
    events.push(
      style
        ? { t: 'move', unit: unit.id, path: [best], style }
        : { t: 'move', unit: unit.id, path: [best], teleport: true },
    );
  }

  /**
   * One attack of a damage skill on one target: its hit roll, damage and weapon extras, and the
   * off-hand weapon's strike when the unit dual wields. `mult` weakens a bounce of a ricochet.
   */
  function strike(
    caster: UnitState,
    skill: SkillDef,
    target: UnitState,
    strength: number,
    o: { mult?: number; ricochet?: boolean; ambush?: boolean } = {},
  ): 'miss' | 'hit' | 'killed' {
    const attrBonus = skillAttrMult(caster.def, skill) * (caster.def.power ?? 1);
    let chance: number | undefined;
    if (skill.source === 'weapon' || skill.dodgeable) {
      chance = hitChanceBetween(caster, target);
      if (!rng.chance(chance)) {
        events.push({ t: 'miss', target: target.id, skill: skill.id, chance: Math.round(chance) });
        return 'miss';
      }
    }
    const crit = rng.chance(caster.base.crit);
    const critMult = crit ? SCALING.critMultiplier : 1;
    const ambushMult = o.ambush ? SCALING.ambushMultiplier : 1;
    const low =
      skill.execute && (target.hp / target.base.maxHp) * 100 < skill.execute.belowPct
        ? skill.execute.mult
        : 1;
    const dmgMult =
      attrBonus * pctMult(caster, 'damage') * critMult * ambushMult * (o.mult ?? 1) * low;
    let base: number;
    let type: DamageType;
    if (skill.source === 'weapon') {
      base = roll(caster.weapon.min, caster.weapon.max) + physicalFlat(caster.def);
      type = skill.damageType ?? caster.weapon.type;
    } else {
      const s = SCALING.rollSpread;
      base = unitSpellBase(caster.def) * roll(1 - s, 1 + s);
      type = skill.damageType ?? 'smash';
    }
    const flags = {
      ...(o.ricochet ? { ricochet: true } : {}),
      ...(o.ambush ? { ambush: true } : {}),
    };
    if (
      !deal(
        target,
        caster,
        skill,
        base * (skill.power / 10) * strength * dmgMult,
        type,
        crit,
        chance,
        flags,
      )
    ) {
      return 'killed';
    }
    if (skill.source === 'weapon') {
      for (const x of caster.extraDamage) {
        const extra = roll(x.min, x.max) * pctMult(caster, 'damage') * critMult;
        if (!deal(target, caster, skill, extra, x.type, crit, chance, { ...flags, extra: true })) {
          return 'killed';
        }
      }
      // Dual wielding: a melee weapon skill that fits the off-hand weapon strikes with it too.
      const off = caster.def.offWeapon;
      const kind = caster.def.offWeaponKind;
      if (
        off &&
        skill.range <= 1 &&
        !o.ricochet &&
        (!skill.weapons || (kind && skill.weapons.includes(kind)))
      ) {
        const offChance = hitChanceBetween(caster, target);
        if (!rng.chance(offChance)) {
          events.push({
            t: 'miss',
            target: target.id,
            skill: skill.id,
            chance: Math.round(offChance),
          });
          return 'hit';
        }
        const offCrit = rng.chance(caster.base.crit);
        const raw =
          (roll(off.min, off.max) + physicalFlat(caster.def)) *
          (skill.power / 10) *
          strength *
          attrBonus *
          pctMult(caster, 'damage') *
          (offCrit ? SCALING.critMultiplier : 1) *
          ambushMult *
          SCALING.offhandMultiplier;
        if (
          !deal(target, caster, skill, raw, off.type, offCrit, offChance, {
            ...flags,
            offhand: true,
          })
        ) {
          return 'killed';
        }
      }
    }
    return 'hit';
  }

  /**
   * Walks the unit along `path`. Stepping out of an enemy's reach gives that enemy an opportunity
   * attack (its once-per-round reaction) unless the move is a disengage. A walk is logged in
   * pieces, split where an attack interrupts it. Returns false if the walker died on the way.
   */
  function walk(
    unit: UnitState,
    path: Point[],
    o: { disengage?: boolean; retreat?: boolean } = {},
  ): boolean {
    let seg: Point[] = [];
    const flush = () => {
      if (seg.length === 0) return;
      events.push({
        t: 'move',
        unit: unit.id,
        path: seg,
        ...(o.retreat ? { retreat: true } : {}),
      });
      seg = [];
    };
    for (const step of path) {
      // A trampler's step moves the units in its way aside, or cannot be taken at all.
      let pushes: Array<{ u: UnitState; to: Point }> = [];
      if (canTrample(unit)) {
        const plan = tramplePlan(unit, step);
        if (plan === null) {
          flush();
          return true;
        }
        pushes = plan;
      }
      if (!o.disengage) {
        for (const e of provokers(units, skills, unit, unit, step)) {
          e.reaction = false;
          flush();
          useSkill(e, opportunitySkill(e, skills)!, unit, true);
          if (!unit.alive) return false;
        }
        unit.movesLeft = Math.max(0, unit.movesLeft - 1);
      }
      if (pushes.length > 0) {
        flush();
        for (const p of pushes) forceMove(p.u, [p.to], unit);
      }
      unit.x = step.x;
      unit.y = step.y;
      seg.push({ x: step.x, y: step.y });
      // The ground it walks into; a root (vines, a trap) ends the walk there.
      if (surfaces.size > 0 && tilesUnder(unit).some((i) => surfaces.has(i))) {
        flush();
        touch(unit);
        if (!unit.alive) return false;
        if (effectiveStat(unit, 'move') === 0) return true;
      }
    }
    flush();
    return true;
  }

  /** The nearest living enemy that can be picked (what a move is measured against when the target is not an enemy). */
  function nearestFoe(unit: UnitState): UnitState | null {
    let best: UnitState | null = null;
    for (const u of units) {
      if (!u.alive || u.team === unit.team || isHidden(u)) continue;
      if (!best || distance(unit, u) < distance(unit, best)) best = u;
    }
    return best;
  }

  function takeTurn(unit: UnitState) {
    events.push({ t: 'turn', unit: unit.id });
    unit.round = round;
    // The ground under everyone, for the conditions that read it.
    for (const u of units) {
      if (!u.alive) continue;
      const sf = tilesUnder(u)
        .map((i) => surfaces.get(i))
        .find((x) => !!x);
      u.ground = sf?.kind ?? null;
      u.onHazard = !!sf && harmfulTo(sf, u.team);
    }
    // Stun is counted in skipped turns (not rounds), so a stun applied after the target
    // already acted this round still costs it its next turn.
    // A freeze is counted the same way.
    const stun = unit.statuses.find((s) => s.def.kind === 'stun' || s.def.kind === 'freeze');
    if (stun) {
      events.push({
        t: 'skip',
        unit: unit.id,
        reason: stun.def.kind === 'freeze' ? 'freeze' : 'stun',
      });
      stun.remaining -= 1;
      if (stun.remaining <= 0) removeStatus(unit, stun);
      return;
    }
    unit.noProvoke = false;
    unit.movesLeft = effectiveStat(unit, 'move');
    // A scared unit only runs away from its enemies.
    if (isFeared(unit)) {
      events.push({ t: 'skip', unit: unit.id, reason: 'fear' });
      const path = unit.movesLeft > 0 ? planRetreat(grid, units, unit, unit.movesLeft) : null;
      if (path) walk(unit, path, { retreat: true });
      return;
    }
    // Free skills do not use the action, so a unit can chain a few of them before its real action.
    for (let step = 0; step < 4 && unit.alive; step++) {
      const plan = planTurn(grid, units, skills, unit);
      if (plan.kind === 'wait') {
        if (step === 0) events.push({ t: 'skip', unit: unit.id, reason: 'wait' });
        return;
      }
      if (plan.before.length > 0 && !walk(unit, plan.before)) return;
      if (plan.path.length > 0 && !walk(unit, plan.path)) return;
      if (plan.kind === 'approach') return;
      useSkill(unit, plan.skill, plan.target, false, plan.ground);
      if (plan.rule) {
        const index = unit.def.ai.indexOf(plan.rule);
        if (index >= 0) (unit.rowUsed ??= {})[index] = round;
      }
      if (!unit.alive) return;
      if (plan.skill.free) continue;
      // A retreat skill gets clear for free; otherwise the row's own move uses the movement left.
      const after = plan.rule?.after;
      if (plan.skill.retreat) {
        const path = planRetreat(grid, units, unit, plan.skill.retreat);
        if (path) walk(unit, path, { disengage: true, retreat: true });
      } else if (after) {
        const aimBox = plan.target && plan.target !== unit ? plan.target : null;
        const ref =
          plan.target && plan.target.team !== unit.team && plan.target.alive ? plan.target : null;
        const path = planMove(
          grid,
          units,
          skills,
          unit,
          after,
          plan.skill,
          aimBox ?? (plan.ground ? { ...plan.ground, size: 1 } : null),
          ref ?? nearestFoe(unit),
        );
        if (path)
          walk(unit, path, { retreat: after.mode !== 'toward' && after.mode !== 'toward_weakest' });
      }
      return;
    }
  }

  function endOfRound() {
    for (const u of units) {
      if (!u.alive) continue;
      for (const s of [...u.statuses]) {
        if (s.def.kind === 'dot') {
          const resist = resistOf(u, s.def.damageType);
          const amount = Math.max(1, Math.round(s.amount * (1 - resist)));
          u.hp = Math.max(0, u.hp - amount);
          events.push({
            t: 'damage',
            target: u.id,
            source: s.def.id,
            skill: s.def.id,
            amount,
            crit: false,
            hp: u.hp,
            type: s.def.damageType,
            resist: Math.round(resist * 100),
          });
          if (u.hp === 0) {
            kill(u);
            break;
          }
        } else if (s.def.kind === 'hot') {
          const amount = Math.min(s.amount, u.base.maxHp - u.hp);
          u.hp += amount;
          events.push({
            t: 'heal',
            target: u.id,
            source: s.def.id,
            skill: s.def.id,
            amount,
            hp: u.hp,
          });
        }
      }
      if (!u.alive) continue;
      for (const s of [...u.statuses]) {
        if (s.def.kind === 'stun' || s.def.kind === 'freeze' || s.def.permanent) continue;
        s.remaining -= 1;
        if (s.remaining <= 0) {
          u.statuses.splice(u.statuses.indexOf(s), 1);
          events.push({ t: 'status', unit: u.id, status: s.def.id, on: false });
        }
      }
      for (const id of Object.keys(u.cooldowns)) {
        const left = (u.cooldowns[id] ?? 0) - 1;
        if (left <= 0) delete u.cooldowns[id];
        else u.cooldowns[id] = left;
      }
      u.mana = Math.min(u.base.maxMana, u.mana + u.base.manaRegen);
    }
    const gone: number[] = [];
    for (const [i, sf] of surfaces) {
      sf.rounds -= 1;
      if (sf.rounds <= 0) gone.push(i);
    }
    if (gone.length) clearSurface(gone);
    for (const u of units) if (!u.alive && (u.corpse ?? 0) > 0) u.corpse! -= 1;
  }

  let outcome: Outcome | null = null;
  let round = 0;
  while (outcome === null && round < MAX_ROUNDS) {
    round += 1;
    if (closed.size > 0) checkRooms(round);
    for (const u of units) u.reaction = true;
    const order = units
      .filter((u) => u.alive)
      .map((u) => ({ u, speed: effectiveStat(u, 'speed'), tie: rng.next() }))
      .sort((a, b) => b.speed - a.speed || a.tie - b.tie)
      .map((e) => e.u);
    events.push({
      t: 'round',
      n: round,
      order: order.map((u) => u.id),
      mana: Object.fromEntries(order.map((u) => [u.id, u.mana])),
    });
    roundOrder = order;

    for (const unit of order) {
      if (!unit.alive) continue;
      takeTurn(unit);
      unit.hitSinceTurn = false;
      // Standing on ground at the end of its turn.
      if (unit.alive && surfaces.size > 0) touch(unit);
      if (closed.size > 0) checkRooms(round);
      outcome = currentOutcome();
      if (outcome) break;
    }
    if (outcome) break;
    endOfRound();
    outcome = currentOutcome();
  }
  outcome ??= 'draw';

  events.push({ t: 'end', outcome, rounds: round });
  return {
    outcome,
    rounds: round,
    events,
    units: units.map((u) => ({
      id: u.id,
      team: u.team,
      ...(u.owner ? { summon: true } : {}),
      hp: u.hp,
      mana: u.mana,
      alive: u.alive,
    })),
  };
}
