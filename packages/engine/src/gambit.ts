import { adjacent, distance, type Box } from './grid.ts';
import { formOf, hasHarmful, hasStatus, isHidden, pctMult } from './stats.ts';
import {
  WEAPON_ATTACK,
  type AiCondition,
  type AIRule,
  type AiTarget,
  type LegacyAIRule,
  type SkillDef,
  type TargetOrder,
  type UnitState,
} from './types.ts';

/** Conditions on a row: what the editor offers and what the planner understands. */

export type ConditionScope =
  /** About the unit itself or the battlefield: decides if the row can run at all. */
  | 'self'
  /** About a possible target: a target that fails it is dropped (required) or put last (not required). */
  | 'filter'
  /** Ranks the possible targets (required: only the best ones are kept). */
  | 'rank';

export type ConditionValue = 'percent' | 'count' | 'distance' | 'status' | 'ground';

export interface ConditionDef {
  kind: string;
  label: string;
  scope: ConditionScope;
  /** The kinds of target it can be used with (a 'self' scope condition fits all of them). */
  targets: readonly AiTarget[];
  /** What the value is (none: the condition takes no value). */
  value?: ConditionValue;
  /** The value a new condition starts with. */
  initial?: number;
  /** Largest value (percent 100, a count or distance up to the arena). */
  max?: number;
}

const UNITS: readonly AiTarget[] = ['enemy', 'ally'];
const ALL: readonly AiTarget[] = ['self', 'ally', 'enemy', 'ground'];
const SPOTS: readonly AiTarget[] = ['enemy', 'ally', 'ground'];

export const CONDITIONS: readonly ConditionDef[] = [
  // Who or where: ranking
  { kind: 'closest', label: 'Closest', scope: 'rank', targets: SPOTS },
  { kind: 'farthest', label: 'Farthest', scope: 'rank', targets: SPOTS },
  { kind: 'lowest_hp', label: 'Lowest HP', scope: 'rank', targets: UNITS },
  { kind: 'highest_hp', label: 'Highest HP', scope: 'rank', targets: UNITS },
  { kind: 'lowest_hp_pct', label: 'Lowest HP %', scope: 'rank', targets: UNITS },
  { kind: 'strongest', label: 'Strongest', scope: 'rank', targets: UNITS },
  { kind: 'least_armor', label: 'Least armor', scope: 'rank', targets: UNITS },
  { kind: 'most_crowded', label: 'Most of its side around it', scope: 'rank', targets: UNITS },
  { kind: 'most_targets', label: 'Hits the most targets', scope: 'rank', targets: ['ground'] },
  { kind: 'highest_damage', label: 'Hits hardest', scope: 'rank', targets: UNITS },
  {
    kind: 'lowest_resist',
    label: 'Least resistance to this skill',
    scope: 'rank',
    targets: UNITS,
  },
  // The target: filters
  {
    kind: 'hp_below',
    label: 'Target HP below',
    scope: 'filter',
    targets: UNITS,
    value: 'percent',
    initial: 50,
    max: 100,
  },
  {
    kind: 'hp_above',
    label: 'Target HP above',
    scope: 'filter',
    targets: UNITS,
    value: 'percent',
    initial: 50,
    max: 100,
  },
  { kind: 'hp_full', label: 'Target at full HP', scope: 'filter', targets: UNITS },
  { kind: 'hp_hurt', label: 'Target is hurt', scope: 'filter', targets: UNITS },
  {
    kind: 'has_status',
    label: 'Target has status',
    scope: 'filter',
    targets: UNITS,
    value: 'status',
  },
  {
    kind: 'lacks_status',
    label: 'Target lacks status',
    scope: 'filter',
    targets: UNITS,
    value: 'status',
  },
  {
    kind: 'within',
    label: 'Target within X tiles',
    scope: 'filter',
    targets: SPOTS,
    value: 'distance',
    initial: 3,
    max: 30,
  },
  {
    kind: 'at_least',
    label: 'Target at least X tiles away',
    scope: 'filter',
    targets: SPOTS,
    value: 'distance',
    initial: 3,
    max: 30,
  },
  {
    kind: 'exactly',
    label: 'Target exactly X tiles away',
    scope: 'filter',
    targets: SPOTS,
    value: 'distance',
    initial: 3,
    max: 30,
  },
  {
    kind: 'hits_at_least',
    label: 'Hits at least X targets',
    scope: 'filter',
    targets: ['ground'],
    value: 'count',
    initial: 2,
    max: 12,
  },
  { kind: 'is_summon', label: 'Target is a summon', scope: 'filter', targets: UNITS },
  { kind: 'not_summon', label: 'Target is not a summon', scope: 'filter', targets: UNITS },
  { kind: 'is_big', label: 'Target is big (2x2)', scope: 'filter', targets: UNITS },
  { kind: 'is_ranged', label: 'Target fights from afar', scope: 'filter', targets: UNITS },
  { kind: 'is_melee', label: 'Target fights up close', scope: 'filter', targets: UNITS },
  { kind: 'is_caster', label: 'Target casts spells', scope: 'filter', targets: UNITS },
  {
    kind: 'has_harmful',
    label: 'Target has a harmful effect',
    scope: 'filter',
    targets: UNITS,
  },
  {
    kind: 'has_helpful',
    label: 'Target has a helpful effect',
    scope: 'filter',
    targets: UNITS,
  },
  { kind: 'is_wet', label: 'Target is wet', scope: 'filter', targets: UNITS },
  { kind: 'is_chilled', label: 'Target is chilled', scope: 'filter', targets: UNITS },
  { kind: 'is_burning', label: 'Target is burning', scope: 'filter', targets: UNITS },
  {
    kind: 'on_ground',
    label: 'Target stands on',
    scope: 'filter',
    targets: UNITS,
    value: 'ground',
  },
  {
    kind: 'next_to_my_ally',
    label: 'Target is next to one of us',
    scope: 'filter',
    targets: UNITS,
  },
  { kind: 'attacked_me', label: 'Target hit me last', scope: 'filter', targets: UNITS },
  {
    kind: 'weak_to_skill',
    label: 'Target is weak to this skill',
    scope: 'filter',
    targets: UNITS,
  },
  // The unit and the battlefield
  {
    kind: 'round_at_least',
    label: 'Round X or later',
    scope: 'self',
    targets: ALL,
    value: 'count',
    initial: 2,
    max: 50,
  },
  {
    kind: 'round_at_most',
    label: 'Round X or earlier',
    scope: 'self',
    targets: ALL,
    value: 'count',
    initial: 2,
    max: 50,
  },
  { kind: 'ally_fallen', label: 'One of us has fallen', scope: 'self', targets: ALL },
  {
    kind: 'allies_hurt',
    label: 'At least X of us under half HP',
    scope: 'self',
    targets: ALL,
    value: 'count',
    initial: 2,
    max: 12,
  },
  {
    kind: 'on_harmful_ground',
    label: 'I stand on harmful ground',
    scope: 'self',
    targets: ALL,
  },
  { kind: 'in_form', label: 'I am in a form', scope: 'self', targets: ALL },
  { kind: 'not_in_form', label: 'I am not in a form', scope: 'self', targets: ALL },
  { kind: 'self_hidden', label: 'I am hidden', scope: 'self', targets: ALL },
  { kind: 'self_not_hidden', label: 'I am not hidden', scope: 'self', targets: ALL },
  {
    kind: 'summons_below',
    label: 'Fewer than X of my summons out',
    scope: 'self',
    targets: ALL,
    value: 'count',
    initial: 1,
    max: 6,
  },
  { kind: 'hit_last_turn', label: 'I was hit since my last turn', scope: 'self', targets: ALL },
  {
    kind: 'self_hp_below',
    label: 'My HP below',
    scope: 'self',
    targets: ALL,
    value: 'percent',
    initial: 50,
    max: 100,
  },
  {
    kind: 'self_hp_above',
    label: 'My HP above',
    scope: 'self',
    targets: ALL,
    value: 'percent',
    initial: 50,
    max: 100,
  },
  {
    kind: 'self_mana_below',
    label: 'My mana below',
    scope: 'self',
    targets: ALL,
    value: 'percent',
    initial: 30,
    max: 100,
  },
  {
    kind: 'self_mana_above',
    label: 'My mana above',
    scope: 'self',
    targets: ALL,
    value: 'percent',
    initial: 50,
    max: 100,
  },
  { kind: 'self_has_status', label: 'I have status', scope: 'self', targets: ALL, value: 'status' },
  {
    kind: 'self_lacks_status',
    label: 'I lack status',
    scope: 'self',
    targets: ALL,
    value: 'status',
  },
  { kind: 'enemy_adjacent', label: 'An enemy is next to me', scope: 'self', targets: ALL },
  { kind: 'no_enemy_adjacent', label: 'No enemy is next to me', scope: 'self', targets: ALL },
  {
    kind: 'enemies_at_least',
    label: 'At least X enemies are left',
    scope: 'self',
    targets: ALL,
    value: 'count',
    initial: 2,
    max: 12,
  },
  {
    kind: 'enemies_at_most',
    label: 'At most X enemies are left',
    scope: 'self',
    targets: ALL,
    value: 'count',
    initial: 1,
    max: 12,
  },
  {
    kind: 'allies_at_least',
    label: 'At least X allies besides me',
    scope: 'self',
    targets: ALL,
    value: 'count',
    initial: 1,
    max: 12,
  },
];

const BY_KIND = new Map(CONDITIONS.map((c) => [c.kind, c]));
export const conditionDef = (kind: string): ConditionDef | undefined => BY_KIND.get(kind);

/** How many conditions a row can hold. */
export const MAX_CONDITIONS = 5;

// ---------- targets ----------

/** Skills with an area that can be aimed at a tile. */
export function canAimAtGround(skill: SkillDef): boolean {
  return (
    !!skill.radius &&
    skill.side !== 'self' &&
    !skill.summon &&
    !skill.teleport &&
    !skill.dash &&
    !skill.ricochet
  );
}

/** The kinds of target a skill can be given. The first is what the editor picks for it. */
export function allowedTargets(skill: SkillDef): AiTarget[] {
  if (skill.side === 'self') return ['self'];
  const base: AiTarget[] = skill.side === 'ally' ? ['ally', 'self'] : ['enemy'];
  return canAimAtGround(skill) ? ['ground', ...base] : base;
}

/** What the skill is for: yourself, an ally, an enemy, or the ground for an area skill. */
export const defaultTarget = (skill: SkillDef): AiTarget => allowedTargets(skill)[0]!;

/** What a row with no target set aims at: the side of its skill, never the ground. */
export const sideTarget = (skill: SkillDef): AiTarget =>
  skill.side === 'self' ? 'self' : skill.side === 'ally' ? 'ally' : 'enemy';

// ---------- legacy rules ----------

const ORDER_KIND: Record<TargetOrder, string> = {
  nearest: 'closest',
  farthest: 'farthest',
  crowded: 'most_crowded',
  lowest_hp: 'lowest_hp',
  highest_hp: 'highest_hp',
  lowest_hp_pct: 'lowest_hp_pct',
  strongest: 'strongest',
  least_armor: 'least_armor',
};

/** A rule of the first AI as a row. */
export function upgradeRule(r: LegacyAIRule): AIRule {
  const c: AiCondition[] = [];
  const f = r.filter;
  if (f) {
    if (f.hpBelowPct !== undefined) c.push({ kind: 'hp_below', value: f.hpBelowPct });
    if (f.hpAbovePct !== undefined) c.push({ kind: 'hp_above', value: f.hpAbovePct });
    if (f.fullHealth) c.push({ kind: 'hp_full' });
    if (f.lacksStatus !== undefined) c.push({ kind: 'lacks_status', value: f.lacksStatus });
    if (f.hasStatus !== undefined) c.push({ kind: 'has_status', value: f.hasStatus });
  }
  const w = r.when;
  if (w) {
    if (w.selfHpBelowPct !== undefined) c.push({ kind: 'self_hp_below', value: w.selfHpBelowPct });
    if (w.selfHpAbovePct !== undefined) c.push({ kind: 'self_hp_above', value: w.selfHpAbovePct });
    if (w.selfManaBelowPct !== undefined)
      c.push({ kind: 'self_mana_below', value: w.selfManaBelowPct });
    if (w.selfManaAbovePct !== undefined)
      c.push({ kind: 'self_mana_above', value: w.selfManaAbovePct });
    if (w.selfHasStatus !== undefined) c.push({ kind: 'self_has_status', value: w.selfHasStatus });
    if (w.selfLacksStatus !== undefined)
      c.push({ kind: 'self_lacks_status', value: w.selfLacksStatus });
    if (w.enemyAdjacent !== undefined) {
      c.push({ kind: w.enemyAdjacent ? 'enemy_adjacent' : 'no_enemy_adjacent' });
    }
    if (w.enemiesAtLeast !== undefined)
      c.push({ kind: 'enemies_at_least', value: w.enemiesAtLeast });
  }
  if (r.order && r.order !== 'nearest') {
    c.push({ kind: ORDER_KIND[r.order], required: false });
  }
  const out: AIRule = { skill: r.skill };
  if (c.length) out.conditions = c;
  const m = r.move;
  if (m?.when === 'before') out.before = { mode: m.mode, ignoreFreeHits: true };
  // The first AI stepped back from adjacent enemies after a ranged skill unless told otherwise.
  if (m?.when === 'after') out.after = { mode: m.mode, ignoreFreeHits: true };
  else if (!(m?.when === 'before' && m.mode === 'stay')) {
    out.after = { mode: 'kite', ignoreFreeHits: true };
  }
  return out;
}

/** The first AI's list as rows, ending (as it did) with a weapon attack on the nearest enemy. */
export function upgradeAi(rules: readonly LegacyAIRule[]): AIRule[] {
  return [
    ...rules.map(upgradeRule),
    { skill: WEAPON_ATTACK, after: { mode: 'kite', ignoreFreeHits: true } },
  ];
}

// ---------- evaluating ----------

const hpPct = (u: UnitState) => (u.hp / u.base.maxHp) * 100;
const manaPct = (u: UnitState) => (u.base.maxMana > 0 ? (u.mana / u.base.maxMana) * 100 : 0);
const num = (v: AiCondition['value']): number => (typeof v === 'number' ? v : Number(v));
const isRequired = (c: AiCondition) => c.required !== false;

/** A possible target: a unit, or a tile for the ground. */
export interface Aim {
  unit: UnitState | null;
  box: Box;
  /** Ground: how many units the skill would reach there. */
  victims: number;
}

/** Whether one condition about the unit itself holds. */
function selfHolds(units: readonly UnitState[], unit: UnitState, c: AiCondition): boolean {
  switch (c.kind) {
    case 'self_hp_below':
      return hpPct(unit) < num(c.value);
    case 'self_hp_above':
      return hpPct(unit) > num(c.value);
    case 'self_mana_below':
      return manaPct(unit) < num(c.value);
    case 'self_mana_above':
      return manaPct(unit) > num(c.value);
    case 'self_has_status':
      return hasStatus(unit, String(c.value));
    case 'self_lacks_status':
      return !hasStatus(unit, String(c.value));
    case 'enemy_adjacent':
      return units.some((u) => u.alive && u.team !== unit.team && adjacent(u, unit));
    case 'no_enemy_adjacent':
      return !units.some((u) => u.alive && u.team !== unit.team && adjacent(u, unit));
    case 'enemies_at_least':
      return units.filter((u) => u.alive && u.team !== unit.team).length >= num(c.value);
    case 'enemies_at_most':
      return units.filter((u) => u.alive && u.team !== unit.team).length <= num(c.value);
    case 'allies_at_least':
      return (
        units.filter((u) => u.alive && u !== unit && u.team === unit.team).length >= num(c.value)
      );
    case 'round_at_least':
      return (unit.round ?? 1) >= num(c.value);
    case 'round_at_most':
      return (unit.round ?? 1) <= num(c.value);
    case 'ally_fallen':
      return units.some((u) => !u.alive && u.team === unit.team && !u.owner);
    case 'allies_hurt':
      return (
        units.filter((u) => u.alive && u.team === unit.team && hpPct(u) < 50).length >= num(c.value)
      );
    case 'on_harmful_ground':
      return !!unit.onHazard;
    case 'in_form':
      return !!formOf(unit);
    case 'not_in_form':
      return !formOf(unit);
    case 'self_hidden':
      return isHidden(unit);
    case 'self_not_hidden':
      return !isHidden(unit);
    case 'summons_below':
      return units.filter((u) => u.alive && u.owner === unit.id).length < num(c.value);
    case 'hit_last_turn':
      return !!unit.hitSinceTurn;
    default:
      return true;
  }
}

/** A status that helps the one who has it (a buff), for "has a helpful effect". */
function isHelpful(s: UnitState['statuses'][number]): boolean {
  if (s.def.permanent) return false;
  switch (s.def.kind) {
    case 'hot':
    case 'shield':
    case 'stealth':
    case 'lifesteal':
    case 'thorns':
      return true;
    case 'mod':
      return s.def.stat === 'defense' ? s.def.amount < 0 : s.def.amount > 0;
    default:
      return false;
  }
}

/** The damage type a skill deals (a weapon skill without one: the user's weapon). */
const skillType = (unit: UnitState, skill?: SkillDef) =>
  skill?.damageType ?? (skill?.source === 'weapon' ? unit.weapon.type : undefined);

/** The conditions about the unit all hold (those not required are only wishes and never stop a row). */
export function selfOk(
  units: readonly UnitState[],
  unit: UnitState,
  conditions: readonly AiCondition[] | undefined,
): boolean {
  for (const c of conditions ?? []) {
    if (conditionDef(c.kind)?.scope !== 'self' || !isRequired(c)) continue;
    if (!selfHolds(units, unit, c)) return false;
  }
  return true;
}

/** The units a skill can act on, with the sensible limits (a heal needs someone hurt, a buff someone without it). */
export function validUnits(
  units: readonly UnitState[],
  unit: UnitState,
  skill: SkillDef,
): UnitState[] {
  let pool = units.filter((u) => {
    if (!u.alive) return false;
    if (skill.side === 'self') return u === unit;
    // Enemies cannot pick a hidden unit.
    return skill.side === 'ally' ? u.team === unit.team : u.team !== unit.team && !isHidden(u);
  });
  if (skill.kind === 'heal') pool = pool.filter((u) => u.hp < u.base.maxHp);
  // Healing over time and shields too: only on someone hurt.
  const mends = skill.status?.kind === 'hot' || skill.status?.kind === 'shield';
  if (skill.kind === 'status' && mends) pool = pool.filter((u) => u.hp < u.base.maxHp);
  // A cleanse with nothing else to do is only worth it on someone with something to remove.
  if (skill.cleanse && skill.kind === 'status' && !skill.status) pool = pool.filter(hasHarmful);
  if (skill.kind === 'status' && skill.status) {
    const id = skill.status.id;
    pool = pool.filter((u) => !hasStatus(u, id));
    // A form is taken only by someone in no form yet (changing back is never automatic).
    if (skill.status.kind === 'form') pool = pool.filter((u) => !formOf(u));
  }
  return pool;
}

/** The possible targets of a row: units, or tiles that would reach someone. */
export function aims(
  gridSize: { width: number; height: number },
  units: readonly UnitState[],
  unit: UnitState,
  skill: SkillDef,
  kind: AiTarget,
): Aim[] {
  const pool = validUnits(units, unit, skill);
  if (kind === 'self') return pool.some((u) => u === unit) ? [{ unit, box: unit, victims: 1 }] : [];
  if (kind !== 'ground') {
    return pool
      .filter((u) => (kind === 'ally' ? u.team === unit.team : u.team !== unit.team))
      .map((u) => ({ unit: u, box: u, victims: 1 }));
  }
  const out: Aim[] = [];
  const radius = skill.radius ?? 0;
  for (let y = 0; y < gridSize.height; y++) {
    for (let x = 0; x < gridSize.width; x++) {
      const box = { x, y, size: 1 };
      const victims = pool.filter((u) => distance(u, box) <= radius).length;
      if (victims > 0) out.push({ unit: null, box, victims });
    }
  }
  return out;
}

function filterHolds(
  units: readonly UnitState[],
  unit: UnitState,
  a: Aim,
  c: AiCondition,
  skill?: SkillDef,
): boolean {
  const u = a.unit;
  switch (c.kind) {
    case 'is_summon':
      return !!u?.owner;
    case 'not_summon':
      return !!u && !u.owner;
    case 'is_big':
      return !!u && u.size > 1;
    case 'is_ranged':
      return !!u && (u.reach ?? 1) > 1;
    case 'is_melee':
      return !!u && (u.reach ?? 1) <= 1;
    case 'is_caster':
      return !!u?.casts;
    case 'has_harmful':
      return !!u && hasHarmful(u);
    case 'has_helpful':
      return !!u && u.statuses.some(isHelpful);
    case 'is_wet':
      return !!u && hasStatus(u, 'wet');
    case 'is_chilled':
      return !!u && hasStatus(u, 'chilled');
    case 'is_burning':
      return !!u && hasStatus(u, 'burn');
    case 'on_ground':
      return !!u && u.ground === String(c.value);
    case 'next_to_my_ally':
      return (
        !!u && units.some((o) => o.alive && o !== unit && o.team === unit.team && adjacent(o, u))
      );
    case 'attacked_me':
      return !!u && unit.lastAttacker === u.id;
    case 'weak_to_skill': {
      const type = skillType(unit, skill);
      return !!u && !!type && (u.resist[type] ?? 0) < 0;
    }
    case 'hp_below':
      return !!u && hpPct(u) < num(c.value);
    case 'hp_above':
      return !!u && hpPct(u) > num(c.value);
    case 'hp_full':
      return !!u && u.hp >= u.base.maxHp;
    case 'hp_hurt':
      return !!u && u.hp < u.base.maxHp;
    case 'has_status':
      return !!u && hasStatus(u, String(c.value));
    case 'lacks_status':
      return !!u && !hasStatus(u, String(c.value));
    case 'within':
      return distance(unit, a.box) <= num(c.value);
    case 'at_least':
      return distance(unit, a.box) >= num(c.value);
    case 'exactly':
      return distance(unit, a.box) === num(c.value);
    case 'hits_at_least':
      return a.victims >= num(c.value);
    default:
      return true;
  }
}

/** The number to rank by (lower is better). */
function rankKey(
  units: readonly UnitState[],
  unit: UnitState,
  a: Aim,
  kind: string,
  skill?: SkillDef,
): number {
  const u = a.unit;
  switch (kind) {
    case 'highest_damage':
      return u ? -((u.weapon.min + u.weapon.max) / 2) * pctMult(u, 'damage') : 0;
    case 'lowest_resist': {
      const type = skillType(unit, skill);
      return u && type ? (u.resist[type] ?? 0) : 0;
    }
    case 'closest':
      return distance(unit, a.box);
    case 'farthest':
      return -distance(unit, a.box);
    case 'lowest_hp':
      return u ? u.hp : 0;
    case 'highest_hp':
      return u ? -u.hp : 0;
    case 'lowest_hp_pct':
      return u ? hpPct(u) : 0;
    case 'strongest':
      return u ? -u.def.attributes.str : 0;
    case 'least_armor':
      return u ? Object.values(u.resist).reduce((sum, v) => sum + v, 0) : 0;
    case 'most_crowded':
      return u
        ? -units.filter((o) => o.alive && o.team === u.team && distance(o, u) <= 2).length
        : 0;
    case 'most_targets':
      return -a.victims;
    default:
      return 0;
  }
}

/**
 * Applies the conditions of a row to its possible targets, in the order of the list. A required filter
 * drops what fails it; a required ranking keeps only the best (ties stay); what is not required puts the
 * matching targets first (and for a ranking, the best first). What is left is sorted by the not required
 * conditions in order, then by distance, then by name.
 */
export function pickAims(
  units: readonly UnitState[],
  unit: UnitState,
  list: Aim[],
  conditions: readonly AiCondition[] | undefined,
  kind: AiTarget,
  skill?: SkillDef,
): Aim[] {
  let pool = list;
  const keys: Array<(a: Aim) => number> = [];
  for (const c of conditions ?? []) {
    const def = conditionDef(c.kind);
    if (!def || def.scope === 'self' || !def.targets.includes(kind)) continue;
    if (def.scope === 'filter') {
      if (isRequired(c)) pool = pool.filter((a) => filterHolds(units, unit, a, c, skill));
      else keys.push((a) => (filterHolds(units, unit, a, c, skill) ? 0 : 1));
    } else {
      const key = (a: Aim) => rankKey(units, unit, a, c.kind, skill);
      if (isRequired(c) && pool.length > 0) {
        const best = Math.min(...pool.map(key));
        pool = pool.filter((a) => key(a) === best);
      } else if (!isRequired(c)) keys.push(key);
    }
  }
  const name = (a: Aim) =>
    a.unit ? a.unit.id : `${String(a.box.y).padStart(3, '0')}${String(a.box.x).padStart(3, '0')}`;
  return [...pool].sort((p, q) => {
    for (const key of keys) {
      const d = key(p) - key(q);
      if (d !== 0) return d;
    }
    const dist = distance(unit, p.box) - distance(unit, q.box);
    if (dist !== 0) return dist;
    return name(p) < name(q) ? -1 : name(p) > name(q) ? 1 : 0;
  });
}
