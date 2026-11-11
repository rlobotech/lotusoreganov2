import {
  adjacent,
  distance,
  footprint,
  freeSquaresAround,
  hasLineOfSight,
  pathTo,
  reach,
  reachThrough,
  squareFits,
  type Box,
  type Grid,
  type Reach,
} from './grid.ts';
import { manaCostMult } from './scaling.ts';
import { canBeMoved, canTrample, hasStatus, isHidden, isStunned } from './stats.ts';
import {
  WEAPON_ATTACK,
  type AIRule,
  type MoveMode,
  type Point,
  type SkillDef,
  type UnitState,
} from './types.ts';

/**
 * What a unit does this turn.
 * - act: walk `path` (may be empty), then use `skill` on `target`.
 * - approach: walk `path` toward `target` but cannot use the skill yet (out of reach this turn).
 * - wait: nothing possible.
 */
export type Plan =
  | { kind: 'act'; skill: SkillDef; target: UnitState; path: Point[]; rule?: AIRule }
  | { kind: 'approach'; target: UnitState; path: Point[] }
  | { kind: 'wait' };

const hpPct = (u: UnitState) => (u.hp / u.base.maxHp) * 100;
const manaPct = (u: UnitState) => (u.base.maxMana > 0 ? (u.mana / u.base.maxMana) * 100 : 0);

/** Mana a skill costs this unit (costs grow with level, like mana). */
/** Heroes pay a skill's mana cost as written (their mana does not grow with level); others pay more as they level. */
export const skillCost = (unit: UnitState, skill: SkillDef): number =>
  unit.def.model === 'hero'
    ? skill.manaCost
    : Math.round(skill.manaCost * manaCostMult(unit.def.level));

/** How many summons of the skill's kind the unit may have out at once (default one). */
export const summonLimit = (unit: UnitState, skill: SkillDef): number =>
  skill.summon ? (unit.def.summonLimits?.[skill.summon.group] ?? 1) : 0;

/**
 * The free square (of `size`, one tile by default) beside `unit` that is closest to the enemy, where a
 * summon appears (or null). Beside means touching any side of the unit's own square.
 */
export function summonTile(
  grid: Grid,
  units: readonly UnitState[],
  unit: UnitState,
  size = 1,
): Point | null {
  // The summon takes one tile; every tile of the caster's own square is taken, too.
  const taken = occupiedTiles(grid, units, null);
  let best: Point | null = null;
  let bestScore = Infinity;
  {
    for (const { x, y } of freeSquaresAround(grid, unit, size, taken)) {
      const i = y * grid.width + x;
      const score = nearestEnemy(units, unit, { x, y, size }) * 100 + i;
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

/** Can the unit call up another summon with this skill: below its limit, and room beside it? */
export function canSummon(
  grid: Grid,
  units: readonly UnitState[],
  unit: UnitState,
  skill: SkillDef,
): boolean {
  if (!skill.summon) return true;
  const out = units.filter(
    (u) => u.alive && u.owner === unit.id && u.group === skill.summon!.group,
  ).length;
  return (
    out < summonLimit(unit, skill) && summonTile(grid, units, unit, skill.summon.size ?? 1) !== null
  );
}

/** Does the unit hold the weapon the skill asks for (if it asks for one)? */
export function holdsWeaponFor(unit: UnitState, skill: SkillDef): boolean {
  if (!skill.weapons) return true;
  const kind = unit.def.weaponKind;
  return !!kind && skill.weapons.includes(kind);
}

/** The unit's basic weapon attack: its first free damage skill that uses the weapon. */
export function basicAttack(unit: UnitState, skills: Record<string, SkillDef>): SkillDef | null {
  for (const id of unit.def.skills) {
    const s = skills[id];
    if (
      s &&
      s.kind === 'damage' &&
      s.source === 'weapon' &&
      s.manaCost === 0 &&
      s.cooldown === 0 &&
      holdsWeaponFor(unit, s)
    ) {
      return s;
    }
  }
  return null;
}

/** The melee weapon attack a unit uses for opportunity attacks, if it has one. */
export function opportunitySkill(
  unit: UnitState,
  skills: Record<string, SkillDef>,
): SkillDef | null {
  for (const id of unit.def.skills) {
    const s = skills[id];
    if (
      s &&
      s.kind === 'damage' &&
      s.source === 'weapon' &&
      s.range === 1 &&
      s.side === 'enemy' &&
      !s.radius &&
      s.manaCost === 0 &&
      s.cooldown === 0 &&
      holdsWeaponFor(unit, s)
    ) {
      return s;
    }
  }
  return null;
}

/** Enemies that get an opportunity attack when `mover` steps from `from` to `to`. */
export function provokers(
  units: readonly UnitState[],
  skills: Record<string, SkillDef>,
  mover: UnitState,
  from: Point,
  to: Point,
): UnitState[] {
  // The mover is judged as a square of its own size standing on `from` and on `to`.
  const before = { x: from.x, y: from.y, size: mover.size };
  const after = { x: to.x, y: to.y, size: mover.size };
  return units.filter(
    (e) =>
      e.alive &&
      e.team !== mover.team &&
      e.reaction &&
      !mover.noProvoke &&
      !isHidden(mover) &&
      !isStunned(e) &&
      adjacent(e, before) &&
      !adjacent(e, after) &&
      opportunitySkill(e, skills) !== null,
  );
}

function whenOk(units: readonly UnitState[], unit: UnitState, when: AIRule['when']): boolean {
  if (!when) return true;
  if (when.selfHpBelowPct !== undefined && !(hpPct(unit) < when.selfHpBelowPct)) return false;
  if (when.selfHpAbovePct !== undefined && !(hpPct(unit) > when.selfHpAbovePct)) return false;
  if (when.selfHasStatus !== undefined && !hasStatus(unit, when.selfHasStatus)) return false;
  if (when.selfLacksStatus !== undefined && hasStatus(unit, when.selfLacksStatus)) return false;
  if (when.enemiesAtLeast !== undefined) {
    const n = units.filter((u) => u.alive && u.team !== unit.team).length;
    if (n < when.enemiesAtLeast) return false;
  }
  if (when.selfManaAbovePct !== undefined && !(manaPct(unit) > when.selfManaAbovePct)) return false;
  if (when.selfManaBelowPct !== undefined && !(manaPct(unit) < when.selfManaBelowPct)) return false;
  if (when.enemyAdjacent !== undefined) {
    const next = units.some((u) => u.alive && u.team !== unit.team && adjacent(u, unit));
    if (next !== when.enemyAdjacent) return false;
  }
  return true;
}

function candidates(
  units: UnitState[],
  unit: UnitState,
  skill: SkillDef,
  rule: AIRule,
): UnitState[] {
  let pool = units.filter((u) => {
    if (!u.alive) return false;
    if (skill.side === 'self') return u === unit;
    // Enemies cannot pick a hidden unit.
    return skill.side === 'ally' ? u.team === unit.team : u.team !== unit.team && !isHidden(u);
  });

  // Sensible implicit filters so units do not waste turns.
  if (skill.kind === 'heal') pool = pool.filter((u) => u.hp < u.base.maxHp);
  if (skill.kind === 'status' && skill.status) {
    const id = skill.status.id;
    pool = pool.filter((u) => !hasStatus(u, id));
  }

  const f = rule.filter;
  if (f) {
    pool = pool.filter((u) => {
      if (f.hpBelowPct !== undefined && !(hpPct(u) < f.hpBelowPct)) return false;
      if (f.hpAbovePct !== undefined && !(hpPct(u) > f.hpAbovePct)) return false;
      if (f.fullHealth && u.hp < u.base.maxHp) return false;
      if (f.lacksStatus !== undefined && hasStatus(u, f.lacksStatus)) return false;
      if (f.hasStatus !== undefined && !hasStatus(u, f.hasStatus)) return false;
      return true;
    });
  }

  const key = (u: UnitState): number => {
    switch (rule.order ?? 'nearest') {
      case 'nearest':
        return distance(unit, u);
      case 'farthest':
        return -distance(unit, u);
      case 'crowded':
        // The unit with the most of its own side within two tiles (best for area spells).
        return -units.filter((o) => o.alive && o.team === u.team && distance(o, u) <= 2).length;
      case 'strongest':
        return -u.def.attributes.str;
      case 'least_armor':
        return Object.values(u.resist).reduce((sum, v) => sum + v, 0);
      case 'lowest_hp':
        return u.hp;
      case 'highest_hp':
        return -u.hp;
      case 'lowest_hp_pct':
        return hpPct(u);
    }
  };
  return pool.sort((a, b) => {
    const d = key(a) - key(b);
    if (d !== 0) return d;
    const dist = distance(unit, a) - distance(unit, b);
    if (dist !== 0) return dist;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

// How much a tile's safety and the opportunity attacks on the way matter when a ranged unit picks
// where to stand. Moving away from an adjacent enemy is worth it when the gain in distance beats
// the cost of the free hits it provokes.
const SAFETY_WEIGHT = 2;
const SAFETY_CAP = 4;
const THREAT_WEIGHT = 3;
const MOVE_WEIGHT = 0.05;

/** The distance from the nearest living enemy of `unit` to a box (a square of the size you give it). */
function nearestEnemy(units: readonly UnitState[], unit: UnitState, tile: Box): number {
  let best = Infinity;
  for (const u of units) {
    if (u.alive && u.team !== unit.team) best = Math.min(best, distance(u, tile));
  }
  return best;
}

export function planTurn(
  grid: Grid,
  units: UnitState[],
  skills: Record<string, SkillDef>,
  unit: UnitState,
): Plan {
  const occupied = occupiedTiles(grid, units, unit);
  let cached: Reach | undefined;
  const getReach = (): Reach => {
    if (cached) return cached;
    if (canTrample(unit)) {
      const { wall, soft } = trampleSets(grid, units, unit);
      return (cached = reachThrough(grid, unit, wall, soft, unit.size));
    }
    return (cached = reach(grid, unit, occupied, unit.size));
  };
  const move = unit.movesLeft;

  const usable = (s: SkillDef) =>
    unit.mana >= skillCost(unit, s) &&
    (unit.cooldowns[s.id] ?? 0) === 0 &&
    holdsWeaponFor(unit, s) &&
    canSummon(grid, units, unit, s);

  /** The unit's own square if it stood with its top-left on `tile`. */
  const here = (tile: Point): Box => ({ x: tile.x, y: tile.y, size: unit.size });

  function canHitFrom(tile: Point, target: UnitState, skill: SkillDef): boolean {
    const box = here(tile);
    if (distance(box, target) > skill.range) return false;
    return skill.range <= 1 || hasLineOfSight(grid, box, target);
  }

  /** Opportunity attacks the walk along `path` would provoke. */
  function threatsOn(path: Point[]): number {
    let from: Point = unit;
    let n = 0;
    for (const p of path) {
      n += provokers(units, skills, unit, from, p).length;
      from = p;
    }
    return n;
  }

  function reachPlan(skill: SkillDef, target: UnitState, rule: AIRule): Plan | null {
    if (skill.side === 'self') return { kind: 'act', skill, target: unit, path: [], rule };
    const before = rule.move?.when === 'before' ? rule.move.mode : undefined;
    // 'stay': the rule only applies from where the unit already stands.
    if (before === 'stay') {
      return canHitFrom(unit, target, skill)
        ? { kind: 'act', skill, target, path: [], rule }
        : null;
    }
    // A retreat skill gets clear for free afterwards, so it fires from where the unit stands.
    if (skill.retreat && canHitFrom(unit, target, skill)) {
      return { kind: 'act', skill, target, path: [], rule };
    }
    const r = getReach();
    const ranged = before ? before !== 'toward' : skill.range > 1;
    let best = -1;
    let bestScore = -Infinity;
    let nearest = -1;
    let nearestDist = Infinity;
    for (let i = 0; i < r.dist.length; i++) {
      const d = r.dist[i]!;
      if (d < 0) continue;
      const tile = { x: i % grid.width, y: Math.floor(i / grid.width) };
      if (!canHitFrom(tile, target, skill)) continue;
      if (d < nearestDist) {
        nearest = i;
        nearestDist = d;
      }
      if (d > move) continue;
      const path = d === 0 ? [] : pathTo(grid, r, i);
      const threats = threatsOn(path);
      const score = ranged
        ? Math.min(nearestEnemy(units, unit, here(tile)), SAFETY_CAP) * SAFETY_WEIGHT -
          threats * THREAT_WEIGHT -
          d * MOVE_WEIGHT
        : -d - threats * THREAT_WEIGHT;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best >= 0)
      return {
        kind: 'act',
        skill,
        target,
        path: best === tileOf(unit) ? [] : pathTo(grid, r, best),
        rule,
      };
    if (nearest < 0 || move <= 0) return null;
    return { kind: 'approach', target, path: pathTo(grid, r, nearest).slice(0, move) };
  }

  const tileOf = (p: Point) => p.y * grid.width + p.x;

  function tryRule(skill: SkillDef, rule: AIRule): Plan | null {
    for (const target of candidates(units, unit, skill, rule)) {
      const plan = reachPlan(skill, target, rule);
      if (plan) return plan;
    }
    return null;
  }

  for (const rule of unit.def.ai) {
    const skill = rule.skill === WEAPON_ATTACK ? basicAttack(unit, skills) : skills[rule.skill];
    if (!skill || !unit.def.skills.includes(skill.id) || !usable(skill)) continue;
    if (!whenOk(units, unit, rule.when)) continue;
    const plan = tryRule(skill, rule);
    if (plan) return plan;
  }

  // Fallback: a free basic attack on the nearest enemy.
  const fallback = basicAttack(unit, skills);
  if (fallback) {
    const plan = tryRule(fallback, { skill: fallback.id });
    if (plan) return plan;
  }
  return { kind: 'wait' };
}

/** Whether a trampling unit may push `other` aside: it can be moved, and is not a big unit of the trampler's own side. */
export const pushable = (trampler: UnitState, other: UnitState): boolean =>
  canBeMoved(other) && !(other.team === trampler.team && other.size >= 2);

/**
 * For a unit that tramples: the tiles it cannot enter (units it cannot push, and units that would have
 * nowhere to go) and the tiles of the units in its way that it can push aside.
 */
export function trampleSets(
  grid: Grid,
  units: readonly UnitState[],
  unit: UnitState,
): { wall: Set<number>; soft: Set<number> } {
  const wall = new Set<number>();
  const soft = new Set<number>();
  for (const u of units) {
    if (!u.alive || u === unit) continue;
    const into = pushable(unit, u) && hasRoomToMove(grid, units, u) ? soft : wall;
    for (const t of footprint(u)) into.add(t.y * grid.width + t.x);
  }
  return { wall, soft };
}

/** Whether a unit has any free square of its size within two tiles (otherwise it cannot be pushed). */
function hasRoomToMove(grid: Grid, units: readonly UnitState[], u: UnitState): boolean {
  const taken = occupiedTiles(grid, units, u);
  for (let y = u.y - 2; y <= u.y + 2; y++) {
    for (let x = u.x - 2; x <= u.x + 2; x++) {
      if ((x !== u.x || y !== u.y) && squareFits(grid, x, y, u.size, taken)) return true;
    }
  }
  return false;
}

/** Every tile covered by a living unit (all the tiles of its square), except the unit `except`. */
export function occupiedTiles(
  grid: Grid,
  units: readonly UnitState[],
  except: UnitState | null,
): Set<number> {
  const occupied = new Set<number>();
  for (const u of units) {
    if (!u.alive || u === except) continue;
    for (const t of footprint(u)) occupied.add(t.y * grid.width + t.x);
  }
  return occupied;
}

/**
 * After a ranged attack, a unit with an enemy next to it and movement left steps away if that
 * gets it clear by more than the opportunity attacks cost. Returns the path, or null to stay.
 */
export function planKite(
  grid: Grid,
  units: UnitState[],
  skills: Record<string, SkillDef>,
  unit: UnitState,
): Point[] | null {
  if (unit.movesLeft < 1) return null;
  if (!units.some((u) => u.alive && u.team !== unit.team && adjacent(u, unit))) return null;
  const r = reach(grid, unit, occupiedTiles(grid, units, unit), unit.size);
  const stayScore = Math.min(nearestEnemy(units, unit, unit), SAFETY_CAP) * SAFETY_WEIGHT;
  let best = -1;
  let bestScore = stayScore;
  for (let i = 0; i < r.dist.length; i++) {
    const d = r.dist[i]!;
    if (d < 1 || d > unit.movesLeft) continue;
    const path = pathTo(grid, r, i);
    let from: Point = unit;
    let threats = 0;
    for (const p of path) {
      threats += provokers(units, skills, unit, from, p).length;
      from = p;
    }
    const tile = { x: i % grid.width, y: Math.floor(i / grid.width), size: unit.size };
    const score =
      Math.min(nearestEnemy(units, unit, tile), SAFETY_CAP) * SAFETY_WEIGHT -
      threats * THREAT_WEIGHT -
      d * MOVE_WEIGHT;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best < 0 ? null : pathTo(grid, r, best);
}

/** The tile (within `steps`) farthest from every enemy, for skills that retreat. Never provokes. */
export function planRetreat(
  grid: Grid,
  units: UnitState[],
  unit: UnitState,
  steps: number,
): Point[] | null {
  const r = reach(grid, unit, occupiedTiles(grid, units, unit), unit.size);
  let best = -1;
  let bestDist = nearestEnemy(units, unit, unit);
  let bestCost = 0;
  for (let i = 0; i < r.dist.length; i++) {
    const d = r.dist[i]!;
    if (d < 1 || d > steps) continue;
    const tile = { x: i % grid.width, y: Math.floor(i / grid.width), size: unit.size };
    const away = nearestEnemy(units, unit, tile);
    if (away > bestDist || (away === bestDist && best >= 0 && d < bestCost)) {
      best = i;
      bestDist = away;
      bestCost = d;
    }
  }
  return best < 0 ? null : pathTo(grid, r, best);
}

/**
 * The walk a rule's `after` move asks for once its skill is done, or null to stay put.
 * toward: closer to the target. away: clear of enemies, weighing opportunity attacks.
 * range: like away, but the target must stay within the skill's reach.
 */
export function planAfterMove(
  grid: Grid,
  units: UnitState[],
  skills: Record<string, SkillDef>,
  unit: UnitState,
  mode: MoveMode,
  skill: SkillDef,
  target: UnitState,
): Point[] | null {
  if (mode === 'stay' || unit.movesLeft < 1) return null;
  const r = reach(grid, unit, occupiedTiles(grid, units, unit), unit.size);
  const inReach = (tile: Box) =>
    distance(tile, target) <= skill.range &&
    (skill.range <= 1 || hasLineOfSight(grid, tile, target));
  let best = -1;
  let bestScore =
    mode === 'toward'
      ? -distance(unit, target)
      : Math.min(nearestEnemy(units, unit, unit), SAFETY_CAP) * SAFETY_WEIGHT;
  for (let i = 0; i < r.dist.length; i++) {
    const d = r.dist[i]!;
    if (d < 1 || d > unit.movesLeft) continue;
    const tile = { x: i % grid.width, y: Math.floor(i / grid.width), size: unit.size };
    if (mode === 'range' && target.alive && skill.side !== 'self' && !inReach(tile)) continue;
    const path = pathTo(grid, r, i);
    let score: number;
    if (mode === 'toward') {
      score = -distance(tile, target) - d * MOVE_WEIGHT;
    } else {
      let from: Point = unit;
      let threats = 0;
      for (const p of path) {
        threats += provokers(units, skills, unit, from, p).length;
        from = p;
      }
      score =
        Math.min(nearestEnemy(units, unit, tile), SAFETY_CAP) * SAFETY_WEIGHT -
        threats * THREAT_WEIGHT -
        d * MOVE_WEIGHT;
    }
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best < 0 ? null : pathTo(grid, r, best);
}
