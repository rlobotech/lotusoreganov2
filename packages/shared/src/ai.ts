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
  /** The row does nothing in the first `wait` rounds. */
  wait?: number;
  /** At least this many rounds between two uses of the row. */
  every?: number;
}

/** The longest wait and gap a row can have, in rounds. */
export const MAX_ROW_ROUNDS = 20;

/** The kinds of ground a condition can name, with their names. */
export const GROUND_CHOICES: Array<{ id: string; name: string }> = [
  { id: 'burning', name: 'Burning ground' },
  { id: 'poison', name: 'Poison cloud' },
  { id: 'ice', name: 'Ice' },
  { id: 'water', name: 'Water' },
  { id: 'holy', name: 'Holy ground' },
  { id: 'vines', name: 'Vines' },
  { id: 'smoke', name: 'Smoke' },
  { id: 'trap', name: 'A trap' },
];

export type ConditionScopeName = 'self' | 'filter' | 'rank';
export type ConditionValueKind = 'percent' | 'count' | 'distance' | 'status' | 'ground';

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
  { kind: 'highest_damage', label: 'Hits hardest', scope: 'rank', targets: ['enemy', 'ally'] },
  {
    kind: 'lowest_resist',
    label: 'Least resistance to this skill',
    scope: 'rank',
    targets: ['enemy', 'ally'],
  },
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
  { kind: 'is_summon', label: 'Target is a summon', scope: 'filter', targets: ['enemy', 'ally'] },
  {
    kind: 'not_summon',
    label: 'Target is not a summon',
    scope: 'filter',
    targets: ['enemy', 'ally'],
  },
  { kind: 'is_big', label: 'Target is big (2x2)', scope: 'filter', targets: ['enemy', 'ally'] },
  {
    kind: 'is_ranged',
    label: 'Target fights from afar',
    scope: 'filter',
    targets: ['enemy', 'ally'],
  },
  {
    kind: 'is_melee',
    label: 'Target fights up close',
    scope: 'filter',
    targets: ['enemy', 'ally'],
  },
  { kind: 'is_caster', label: 'Target casts spells', scope: 'filter', targets: ['enemy', 'ally'] },
  {
    kind: 'has_harmful',
    label: 'Target has a harmful effect',
    scope: 'filter',
    targets: ['enemy', 'ally'],
  },
  {
    kind: 'has_helpful',
    label: 'Target has a helpful effect',
    scope: 'filter',
    targets: ['enemy', 'ally'],
  },
  { kind: 'is_wet', label: 'Target is wet', scope: 'filter', targets: ['enemy', 'ally'] },
  { kind: 'is_chilled', label: 'Target is chilled', scope: 'filter', targets: ['enemy', 'ally'] },
  { kind: 'is_burning', label: 'Target is burning', scope: 'filter', targets: ['enemy', 'ally'] },
  {
    kind: 'on_ground',
    label: 'Target stands on',
    scope: 'filter',
    targets: ['enemy', 'ally'],
    value: 'ground',
  },
  {
    kind: 'next_to_my_ally',
    label: 'Target is next to one of us',
    scope: 'filter',
    targets: ['enemy', 'ally'],
  },
  { kind: 'attacked_me', label: 'Target hit me last', scope: 'filter', targets: ['enemy', 'ally'] },
  {
    kind: 'weak_to_skill',
    label: 'Target is weak to this skill',
    scope: 'filter',
    targets: ['enemy', 'ally'],
  },
  {
    kind: 'round_at_least',
    label: 'Round X or later',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'count',
    initial: 2,
    max: 50,
  },
  {
    kind: 'round_at_most',
    label: 'Round X or earlier',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'count',
    initial: 2,
    max: 50,
  },
  {
    kind: 'ally_fallen',
    label: 'One of us has fallen',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
  },
  {
    kind: 'allies_hurt',
    label: 'At least X of us under half HP',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'count',
    initial: 2,
    max: 12,
  },
  {
    kind: 'on_harmful_ground',
    label: 'I stand on harmful ground',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
  },
  {
    kind: 'in_form',
    label: 'I am in a form',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
  },
  {
    kind: 'not_in_form',
    label: 'I am not in a form',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
  },
  {
    kind: 'self_hidden',
    label: 'I am hidden',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
  },
  {
    kind: 'self_not_hidden',
    label: 'I am not hidden',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
  },
  {
    kind: 'summons_below',
    label: 'Fewer than X of my summons out',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
    value: 'count',
    initial: 1,
    max: 6,
  },
  {
    kind: 'hit_last_turn',
    label: 'I was hit since my last turn',
    scope: 'self',
    targets: ['self', 'ally', 'enemy', 'ground'],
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
