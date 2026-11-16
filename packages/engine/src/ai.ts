import {
  adjacent,
  chargePath,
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
import {
  canBeMoved,
  canTrample,
  formOf,
  isHidden,
  isSilenced,
  isStunned,
  tauntedBy,
} from './stats.ts';
import { allowedTargets, aims, pickAims, selfOk, sideTarget, type Aim } from './gambit.ts';
import {
  WAIT,
  WEAPON_ATTACK,
  type AIRule,
  type Point,
  type RuleMove,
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
  | {
      kind: 'act';
      skill: SkillDef;
      /** The unit it is used on (null: a spot on the ground, see `ground`). */
      target: UnitState | null;
      ground?: Point;
      /** The walk before the skill (a row's move), then the walk into reach. */
      before: Point[];
      path: Point[];
      rule?: AIRule;
    }
  | { kind: 'approach'; target: UnitState | null; before: Point[]; path: Point[] }
  | { kind: 'wait' };

/** Mana a skill costs this unit (costs grow with level, like mana). */
/** Heroes pay a skill's mana cost as written (their mana does not grow with level); others pay more as they level. */
/** What a skill costs its user: heroes pay its mana; monsters and summons have no mana and pay nothing. */
export const skillCost = (unit: UnitState, skill: SkillDef): number =>
  unit.def.model === 'hero' ? skill.manaCost : 0;

/** How many summons of the skill's kind the unit may have out at once (default one). */
export const summonLimit = (unit: UnitState, skill: SkillDef): number =>
  skill.summon
    ? (unit.def.summonLimits?.[skill.summon.group] ?? Math.max(1, skill.summon.count ?? 1))
    : 0;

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
  // Only heroes need the weapon a skill names: a monster's skills are given to it on purpose.
  if (!skill.weapons || unit.def.model !== 'hero') return true;
  const kind = unit.def.weaponKind;
  return !!kind && skill.weapons.includes(kind);
}

/** The unit's basic weapon attack: its first free damage skill that uses the weapon. */
/** In a form, the weapon attack is the form's: its damage type and power, a cleave, a status on hit. */
export function withForm(unit: UnitState, s: SkillDef): SkillDef {
  const a = formOf(unit)?.attack;
  if (!a) return s;
  return {
    ...s,
    damageType: a.damageType,
    power: s.power * (a.power / 10),
    ...(a.cleave ? { radius: 1 } : {}),
    ...(a.status ? { status: a.status } : {}),
  };
}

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
      return withForm(unit, s);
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
      return withForm(unit, s);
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
  let cachedAt = '';
  const getReach = (): Reach => {
    const at = `${unit.x},${unit.y}`;
    if (cached && cachedAt === at) return cached;
    cachedAt = at;
    if (canTrample(unit)) {
      const { wall, soft } = trampleSets(grid, units, unit);
      return (cached = reachThrough(grid, unit, wall, soft, unit.size));
    }
    return (cached = reach(grid, unit, occupied, unit.size));
  };

  const usable = (s: SkillDef) =>
    !(s.source === 'spell' && isSilenced(unit)) &&
    unit.mana >= skillCost(unit, s) &&
    (unit.cooldowns[s.id] ?? 0) === 0 &&
    holdsWeaponFor(unit, s) &&
    canSummon(grid, units, unit, s) &&
    // A corpse blast needs a corpse in reach.
    (!s.corpseBlast ||
      units.some((u) => !u.alive && (u.corpse ?? 0) > 0 && distance(u, unit) <= s.range));

  /** The unit's own square if it stood with its top-left on `tile`. */
  const here = (tile: Point): Box => ({ x: tile.x, y: tile.y, size: unit.size });

  function canHitFrom(tile: Point, aim: Box, skill: SkillDef): boolean {
    const box = here(tile);
    if (distance(box, aim) > skill.range) return false;
    // A charge needs a clear straight run to the target.
    if (skill.charge) return chargePath(grid, box, aim, occupied, skill.range) !== null;
    return skill.range <= 1 || hasLineOfSight(grid, box, aim);
  }

  /** Tiles of ground that hurts this unit's side along a walk (where it ends counts too). */
  const hazard = grid.hazards?.[unit.team];
  const hazardsOn = (path: Point[]): number =>
    hazard ? path.filter((p) => hazard[p.y * grid.width + p.x]).length : 0;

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

  const tileOf = (p: Point) => p.y * grid.width + p.x;

  /** How the unit gets to where it can use the skill: act now (after the walk), or only walk closer. */
  function approach(
    skill: SkillDef,
    aim: Aim,
    rule: AIRule,
  ): { act: boolean; path: Point[] } | null {
    // On itself, or on a spot it already reaches from where it stands.
    if (aim.unit === unit) return { act: true, path: [] };
    // 'stay': the row only applies from where the unit already stands.
    if (rule.before?.mode === 'stay') {
      return canHitFrom(unit, aim.box, skill) ? { act: true, path: [] } : null;
    }
    // A retreat skill gets clear for free afterwards, so it fires from where the unit stands.
    if (skill.retreat && canHitFrom(unit, aim.box, skill)) return { act: true, path: [] };
    const r = getReach();
    const move = unit.movesLeft;
    const closeIn = rule.before?.mode === 'toward' || rule.before?.mode === 'toward_weakest';
    // A hero walks only as far as the row needs: stepping away is a move the player writes in the row.
    // Monsters and summons keep looking for the safest tile that reaches.
    const ranged = skill.range > 1 && !closeIn && unit.def.model !== 'hero';
    let best = -1;
    let bestScore = -Infinity;
    let nearest = -1;
    let nearestDist = Infinity;
    for (let i = 0; i < r.dist.length; i++) {
      const d = r.dist[i]!;
      if (d < 0) continue;
      const tile = { x: i % grid.width, y: Math.floor(i / grid.width) };
      if (!canHitFrom(tile, aim.box, skill)) continue;
      if (d < nearestDist) {
        nearest = i;
        nearestDist = d;
      }
      if (d > move) continue;
      const path = d === 0 ? [] : pathTo(grid, r, i);
      const threats = threatsOn(path) + hazardsOn(path);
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
    if (best >= 0) return { act: true, path: best === tileOf(unit) ? [] : pathTo(grid, r, best) };
    if (nearest < 0 || move <= 0) return null;
    return { act: false, path: pathTo(grid, r, nearest).slice(0, move) };
  }

  /** The enemy a move is measured against: the target if it is an enemy, else the nearest enemy. */
  function referenceEnemy(aim: Aim): UnitState | null {
    if (aim.unit && aim.unit.team !== unit.team) return aim.unit;
    let best: UnitState | null = null;
    for (const u of units) {
      if (!u.alive || u.team === unit.team || isHidden(u)) continue;
      if (!best || distance(unit, u) < distance(unit, best)) best = u;
    }
    return best;
  }

  /** A whole row: the move before, the walk into reach, then the skill. Null when it cannot be done. */
  function build(skill: SkillDef, aim: Aim, rule: AIRule): Plan | null {
    const saved = { x: unit.x, y: unit.y, moves: unit.movesLeft };
    let before: Point[] = [];
    try {
      const mv = rule.before;
      if (mv && mv.mode !== 'stay' && unit.movesLeft > 0) {
        const own = aim.unit === unit;
        const p = planMove(
          grid,
          units,
          skills,
          unit,
          mv,
          skill,
          own ? null : aim.box,
          referenceEnemy(aim),
        );
        if (p && p.length > 0) {
          before = p;
          const end = p[p.length - 1]!;
          unit.x = end.x;
          unit.y = end.y;
          unit.movesLeft = Math.max(0, unit.movesLeft - p.length);
        }
      }
      const walk = approach(skill, aim, rule);
      if (!walk) return null;
      return walk.act
        ? {
            kind: 'act',
            skill,
            target: aim.unit,
            ...(aim.unit ? {} : { ground: { x: aim.box.x, y: aim.box.y } }),
            before,
            path: walk.path,
            rule,
          }
        : { kind: 'approach', target: aim.unit, before, path: walk.path };
    } finally {
      unit.x = saved.x;
      unit.y = saved.y;
      unit.movesLeft = saved.moves;
    }
  }

  const round = unit.round ?? 1;
  for (const [index, rule] of unit.def.ai.entries()) {
    if (rule.on === false || !selfOk(units, unit, rule.conditions)) continue;
    // Its timing: not in the first `wait` rounds, and `every` rounds apart at least.
    if (rule.wait && round <= rule.wait) continue;
    const last = unit.rowUsed?.[index];
    if (rule.every && last !== undefined && round - last < rule.every) continue;
    // Waiting is a row too: when its conditions hold, the turn ends there.
    if (rule.skill === WAIT) return { kind: 'wait' };
    const named = rule.skill === WEAPON_ATTACK ? basicAttack(unit, skills) : skills[rule.skill];
    // The basic attack named by its id is the form's attack too.
    const skill =
      named && rule.skill !== WEAPON_ATTACK && basicAttack(unit, skills)?.id === named.id
        ? withForm(unit, named)
        : named;
    if (!skill || !unit.def.skills.includes(skill.id) || !usable(skill)) continue;
    const kind = rule.target ?? sideTarget(skill);
    if (!allowedTargets(skill).includes(kind)) continue;
    let list = pickAims(
      units,
      unit,
      aims(grid, units, unit, skill, kind),
      rule.conditions,
      kind,
      skill,
    );
    // Taunted: a row aimed at an enemy goes for the taunter when it can pick it.
    const taunter = kind === 'enemy' ? tauntedBy(unit) : null;
    if (taunter && list.some((a) => a.unit?.id === taunter)) {
      list = list.filter((a) => a.unit?.id === taunter);
    }
    for (const aim of list) {
      const plan = build(skill, aim, rule);
      if (plan) return plan;
    }
  }
  // No row could be done.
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

/** The living enemy with the least HP that can be picked (nearest first on a tie). */
function weakestEnemy(units: readonly UnitState[], unit: UnitState): UnitState | null {
  let best: UnitState | null = null;
  for (const u of units) {
    if (!u.alive || u.team === unit.team || isHidden(u)) continue;
    if (!best || u.hp < best.hp || (u.hp === best.hp && distance(unit, u) < distance(unit, best))) {
      best = u;
    }
  }
  return best;
}

/**
 * The walk a row's move asks for, or null to stay put. `aim` is where the skill is aimed (null for a
 * skill on the unit itself) and `ref` the enemy the move is measured against.
 * Unless the move says `ignoreFreeHits`, a path that gives an enemy a free hit is not taken.
 */
export function planMove(
  grid: Grid,
  units: UnitState[],
  skills: Record<string, SkillDef>,
  unit: UnitState,
  mv: RuleMove,
  skill: SkillDef,
  aim: Box | null,
  ref: UnitState | null,
): Point[] | null {
  if (mv.mode === 'stay' || unit.movesLeft < 1) return null;
  if (mv.mode === 'kite') {
    return skill.range > 1 && skill.side !== 'self' ? planKite(grid, units, skills, unit) : null;
  }
  const mark = mv.mode === 'toward_weakest' ? weakestEnemy(units, unit) : ref;
  const closing = mv.mode === 'toward' || mv.mode === 'toward_weakest';
  if ((closing || mv.mode === 'keep_range') && !mark) return null;
  const wanted = mv.value ?? 3;
  const r = reach(grid, unit, occupiedTiles(grid, units, unit), unit.size);
  const inReach = (tile: Box) =>
    !aim ||
    (distance(tile, aim) <= skill.range && (skill.range <= 1 || hasLineOfSight(grid, tile, aim)));
  const score = (tile: Box, steps: number, threats: number): number => {
    if (closing) return -distance(tile, mark!) - steps * MOVE_WEIGHT;
    if (mv.mode === 'keep_range') {
      return -Math.abs(distance(tile, mark!) - wanted) * 10 - steps * MOVE_WEIGHT;
    }
    return (
      Math.min(nearestEnemy(units, unit, tile), SAFETY_CAP) * SAFETY_WEIGHT -
      threats * THREAT_WEIGHT -
      steps * MOVE_WEIGHT
    );
  };
  let best = -1;
  let bestScore = score(unit, 0, 0);
  for (let i = 0; i < r.dist.length; i++) {
    const d = r.dist[i]!;
    if (d < 1 || d > unit.movesLeft) continue;
    const tile = { x: i % grid.width, y: Math.floor(i / grid.width), size: unit.size };
    if (mv.mode === 'range' && !inReach(tile)) continue;
    const path = pathTo(grid, r, i);
    let threats = 0;
    let from: Point = unit;
    for (const p of path) {
      threats += provokers(units, skills, unit, from, p).length;
      from = p;
    }
    if (threats > 0 && !mv.ignoreFreeHits) continue;
    const s = score(tile, d, threats);
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  }
  return best < 0 ? null : pathTo(grid, r, best);
}
