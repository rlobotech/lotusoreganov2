/** The skill id of the basic weapon attack, whatever the weapon is. */
export const WEAPON_ATTACK_ID = 'weapon_attack';
/** The action that does nothing. */
export const WAIT_ID = 'wait';

/** At most this many rows in a hero's AI, and conditions in a row (kept equal to the engine by a server test). */
export const MAX_AI_ROWS = 20;
export const MAX_AI_CONDITIONS = 5;

export type AiTargetName = 'self' | 'ally' | 'enemy' | 'ground';

export type MoveModeName =
  'toward' | 'toward_weakest' | 'away' | 'keep_range' | 'range' | 'kite' | 'stay';

export interface AiConditionInfo {
  kind: string;
  /** A number (a percentage, a distance, a count) or a status id. */
  value?: number | string;
  /** Default true. */
  required?: boolean;
}

export interface AiMoveInfo {
  mode: MoveModeName;
  /** keep_range: the distance in tiles. */
  value?: number;
  /** Walks even when enemies get a free hit on the way. */
  ignoreFreeHits?: boolean;
}

/** One row of a hero's AI. */
export interface AiRuleInfo {
  /** A skill id, WEAPON_ATTACK_ID or WAIT_ID. */
  skill: string;
  /** Default true. */
  on?: boolean;
  /** Default: the side of the skill (never the ground). */
  target?: AiTargetName;
  conditions?: AiConditionInfo[];
  before?: AiMoveInfo;
  after?: AiMoveInfo;
}

export type ConditionScopeName = 'self' | 'filter' | 'rank';
export type ConditionValueKind = 'percent' | 'count' | 'distance' | 'status';

export interface ConditionCatalogEntry {
  kind: string;
  label: string;
  /** 'self': about the hero or the battlefield. 'filter': a target must match. 'rank': orders the targets. */
  scope: ConditionScopeName;
  targets: AiTargetName[];
  value?: ConditionValueKind;
  initial?: number;
  max?: number;
}

/** The conditions a row can hold (kept equal to the engine's by a server test). */
export const CONDITION_CATALOG: ConditionCatalogEntry[] = [
  { kind: 'closest', label: 'Closest', scope: 'rank', targets: ['enemy', 'ally', 'ground'] },
  { kind: 'farthest', label: 'Farthest', scope: 'rank', targets: ['enemy', 'ally', 'ground'] },
  { kind: 'lowest_hp', label: 'Lowest HP', scope: 'rank', targets: ['enemy', 'ally'] },
  { kind: 'highest_hp', label: 'Highest HP', scope: 'rank', targets: ['enemy', 'ally'] },
  { kind: 'lowest_hp_pct', label: 'Lowest HP %', scope: 'rank', targets: ['enemy', 'ally'] },
  { kind: 'strongest', label: 'Strongest', scope: 'rank', targets: ['enemy', 'ally'] },
  { kind: 'least_armor', label: 'Least armor', scope: 'rank', targets: ['enemy', 'ally'] },
  {
    kind: 'most_crowded',
    label: 'Most of its side around it',
    scope: 'rank',
    targets: ['enemy', 'ally'],
  },
  { kind: 'most_targets', label: 'Hits the most targets', scope: 'rank', targets: ['ground'] },
  {
    kind: 'hp_below',
    label: 'Target HP below',
    scope: 'filter',
    targets: ['enemy', 'ally'],
    value: 'percent',
    initial: 50,
    max: 100,
  },
  {
    kind: 'hp_above',
    label: 'Target HP above',
    scope: 'filter',
    targets: ['enemy', 'ally'],
    value: 'percent',
    initial: 50,
    max: 100,
  },
  { kind: 'hp_full', label: 'Target at full HP', scope: 'filter', targets: ['enemy', 'ally'] },
  { kind: 'hp_hurt', label: 'Target is hurt', scope: 'filter', targets: ['enemy', 'ally'] },
  {
    kind: 'has_status',
    label: 'Target has status',
    scope: 'filter',
    targets: ['enemy', 'ally'],
    value: 'status',
  },
  {
    kind: 'lacks_status',
    label: 'Target lacks status',
    scope: 'filter',
    targets: ['enemy', 'ally'],
    value: 'status',
  },
  {
    kind: 'within',
    label: 'Target within X tiles',
    scope: 'filter',
    targets: ['enemy', 'ally', 'ground'],
    value: 'distance',
    initial: 3,
    max: 30,
  },
  {
    kind: 'at_least',
    label: 'Target at least X tiles away',
    scope: 'filter',
    targets: ['enemy', 'ally', 'ground'],
    value: 'distance',
    initial: 3,
    max: 30,
  },
  {
    kind: 'exactly',
    label: 'Target exactly X tiles away',
    scope: 'filter',
    targets: ['enemy', 'ally', 'ground'],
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
  {
    kind: 'self_hp_below',
    label: 'My HP below',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'percent',
    initial: 50,
    max: 100,
  },
  {
    kind: 'self_hp_above',
    label: 'My HP above',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'percent',
    initial: 50,
    max: 100,
  },
  {
    kind: 'self_mana_below',
    label: 'My mana below',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'percent',
    initial: 30,
    max: 100,
  },
  {
    kind: 'self_mana_above',
    label: 'My mana above',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'percent',
    initial: 50,
    max: 100,
  },
  {
    kind: 'self_has_status',
    label: 'I have status',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'status',
  },
  {
    kind: 'self_lacks_status',
    label: 'I lack status',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'status',
  },
  {
    kind: 'enemy_adjacent',
    label: 'An enemy is next to me',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
  },
  {
    kind: 'no_enemy_adjacent',
    label: 'No enemy is next to me',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
  },
  {
    kind: 'enemies_at_least',
    label: 'At least X enemies are left',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'count',
    initial: 2,
    max: 12,
  },
  {
    kind: 'enemies_at_most',
    label: 'At most X enemies are left',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'count',
    initial: 1,
    max: 12,
  },
  {
    kind: 'allies_at_least',
    label: 'At least X allies besides me',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'count',
    initial: 1,
    max: 12,
  },
];

export interface MoveCatalogEntry {
  mode: MoveModeName;
  label: string;
  /** Takes a distance (tiles). */
  value?: boolean;
}

export const MOVE_CATALOG: MoveCatalogEntry[] = [
  { mode: 'toward', label: 'Close in on the enemy' },
  { mode: 'toward_weakest', label: 'Close in on the enemy with the least HP' },
  { mode: 'keep_range', label: 'Keep a range of X from the enemy', value: true },
  { mode: 'range', label: 'As far as the skill reaches' },
  { mode: 'away', label: 'Get away from enemies' },
  { mode: 'kite', label: 'Step back when an enemy is next to me (ranged skills)' },
  { mode: 'stay', label: 'Hold position' },
];
