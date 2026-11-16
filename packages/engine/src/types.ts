/** Bump LOG_FORMAT_VERSION only for breaking changes to the event log (see PLAN.md, Versioning). */
export const LOG_FORMAT_VERSION = 3;
export const ENGINE_VERSION = '1.3.0';
/** Hard cap so a fight can never hang a tick. Reaching it ends the fight as a draw. */
export const MAX_ROUNDS = 50;

export type Team = 'party' | 'enemy';

export interface Point {
  x: number;
  y: number;
}

export interface Attributes {
  str: number;
  dex: number;
  int: number;
  vit: number;
  energy: number;
}

export type AttrName = keyof Attributes;

// ---------- damage types and resistances ----------

export type DamageType =
  | 'piercing'
  | 'smash'
  | 'cut'
  | 'blood'
  | 'fire'
  | 'water'
  | 'electric'
  | 'air'
  | 'earth'
  | 'poison'
  | 'dark'
  | 'light';

export const PHYSICAL_TYPES: readonly DamageType[] = ['piercing', 'smash', 'cut', 'blood'];
export const MAGICAL_TYPES: readonly DamageType[] = [
  'fire',
  'water',
  'electric',
  'air',
  'earth',
  'poison',
  'dark',
  'light',
];
export const DAMAGE_TYPES: readonly DamageType[] = [...PHYSICAL_TYPES, ...MAGICAL_TYPES];
export const isPhysical = (t: DamageType): boolean => PHYSICAL_TYPES.includes(t);

/** Resistance points per type (negative is a weakness). `resistPct` turns points into a percentage. */
export type Resistances = Partial<Record<DamageType, number>>;

// ---------- derived stats ----------

/** Stats a status can change. damage, accuracy and evasion are percentages; speed and move are flat. */
/** `defense` is the percent of damage taken (+20 takes 20% more, -10 takes 10% less). */
export type StatName = 'damage' | 'accuracy' | 'evasion' | 'speed' | 'move' | 'defense';

export interface Derived {
  maxHp: number;
  maxMana: number;
  /** Tiles of movement per turn. */
  move: number;
  /** Initiative: higher acts first in a round. */
  speed: number;
  accuracy: number;
  evasion: number;
  /** Percent chance. */
  crit: number;
  manaRegen: number;
}

// ---------- content definitions (data-driven, will move to packages/content) ----------

/**
 * A status. `permanent` ones are never counted down or removed: a unit can start the fight with them
 * (`UnitDef.statuses`), and a skill can give one that lasts the whole fight.
 */
export type StatusDef = StatusKind & { permanent?: boolean };

type StatusKind =
  /** Damage per round at the end of the round: round(power / 10 * spell base * attribute bonus), resisted by `damageType`. */
  | { id: string; kind: 'dot'; duration: number; power: number; damageType: DamageType }
  /** Healing per round at the end of the round, same formula as dot. */
  | { id: string; kind: 'hot'; duration: number; power: number }
  /** Modifier to a stat (negative for debuffs). */
  | { id: string; kind: 'mod'; duration: number; stat: StatName; amount: number }
  /** Skips the unit's next `duration` turns (counted in turns, not rounds). */
  | { id: string; kind: 'stun'; duration: number }
  /**
   * Hidden: enemies cannot pick the unit as a target and it provokes no opportunity attacks. The unit's
   * next damaging skill breaks it, and that hit is an ambush (stronger).
   */
  | { id: string; kind: 'stealth'; duration: number }
  /**
   * Trample: the unit walks through units in its way and moves them aside (see `canTrample`). It does
   * no damage.
   */
  | { id: string; kind: 'trample'; duration: number }
  /**
   * Immobile: the unit cannot be moved by anyone else (trampled aside, pushed, pulled). It can still
   * walk and act on its own turn.
   */
  | { id: string; kind: 'immobile'; duration: number }
  /** Cannot act, counted in turns like a stun; the first damage taken breaks it and is stronger (shatter). */
  | { id: string; kind: 'freeze'; duration: number }
  /** On its turn the unit only walks away from whoever scared it. */
  | { id: string; kind: 'fear'; duration: number }
  /** No spells (weapon skills still work). */
  | { id: string; kind: 'silence'; duration: number }
  /** The unit's rows that aim at an enemy must pick whoever taunted it, when they can. */
  | { id: string; kind: 'taunt'; duration: number }
  /** Absorbs damage: `power` sets how much (like a heal); it breaks when used up. */
  | { id: string; kind: 'shield'; duration: number; power: number }
  /** A unit that hits it from the next tile takes `pct` percent back (it never kills). */
  | { id: string; kind: 'thorns'; duration: number; pct: number }
  /** Heals the unit for `pct` percent of the damage it deals with weapon skills, spells, or both. */
  | { id: string; kind: 'lifesteal'; duration: number; pct: number; by?: 'weapon' | 'spell' }
  /** No effect on its own: a mark that other effects read (wet, chilled; see the combos). */
  | { id: string; kind: 'mark'; duration: number }
  /**
   * A shape the unit takes (a druid's bear or wolf). One at a time; given again it ends. The unit's
   * picture becomes `<its sprite>_<sprite>`, its health grows by `maxHpPct`, `mods` add to its
   * stats (like `mod` statuses), and its weapon attack becomes the form's: `attack` changes the
   * damage type and power, `cleave` hits the units beside the target too, `status` goes on who it hits.
   */
  | {
      id: string;
      kind: 'form';
      duration: number;
      sprite: string;
      maxHpPct?: number;
      mods?: Partial<Record<StatName, number>>;
      attack?: { damageType: DamageType; power: number; cleave?: boolean; status?: StatusDef };
    };

/**
 * Ground that keeps an effect for some rounds. A unit gets it when it walks in and at the end of its
 * turn on it:
 * - burning: fire damage over time; poison: poison over time; ice: slower and chilled; water: wet;
 * - holy: heals the owner's side, light damage to the others; vines: the owner's enemies are rooted
 *   and cut; smoke: the owner's enemies inside are blinded; trap: the first enemy of the owner to step in is rooted
 *   and bleeds, and the trap is gone.
 * Combos: fire on poison explodes, fire on ice leaves water, water puts out fire, wet + chilled
 * freezes, lightning on a wet unit stuns it and runs through the water it stands in.
 */
export type SurfaceKind =
  'burning' | 'poison' | 'ice' | 'water' | 'holy' | 'vines' | 'smoke' | 'trap';

/**
 * A special effect of a piece of gear (rare and epic drops carry one). A unit gets the effects of
 * everything it wears.
 * - on_hit: a weapon hit puts a status on the target, with `chance` percent (`power` is the strength of
 *   a damage over time).
 * - steal: a weapon hit gives the wearer back `pct` percent of the damage dealt, as health or mana.
 * - thorns: a unit that is hit by a weapon from the next tile sends back `pct` percent of the damage
 *   (it never kills).
 * - opening: the wearer starts every fight with a status for `rounds` rounds (`amount` is the
 *   percent of damage or evasion, the flat speed, or the power of the healing).
 */
export type ItemEffect =
  | {
      kind: 'on_hit';
      status: 'burn' | 'poison' | 'bleed' | 'chill' | 'stun';
      chance: number;
      power: number;
    }
  | { kind: 'steal'; resource: 'hp' | 'mana'; pct: number }
  | { kind: 'thorns'; pct: number }
  | {
      kind: 'opening';
      status: 'might' | 'haste' | 'evasive' | 'regen';
      rounds: number;
      amount: number;
    };

/** What a weapon is. Skills can ask for one of several kinds. */
export type WeaponKind = 'sword' | 'dagger' | 'axe' | 'mace' | 'hammer' | 'staff' | 'bow';

/**
 * A unit a skill calls up. It fights on the caster's team until it dies, acts in the turn it was
 * called (last in line for that round),
 * and does not count when deciding whether a team has lost. Its attributes are shares of the
 * caster's (times the caster's `skillMods` power for the skill); its level is the caster's.
 */
export interface SummonDef {
  /** The kind of summon: at most `UnitDef.summonLimits[group]` (default 1) of a kind can be out at once. */
  group: string;
  name: string;
  sprite?: string;
  /** Each attribute as a share of the caster's (1 = the same; missing = a half). */
  shares: Partial<Attributes>;
  move: number;
  skills: string[];
  ai: LegacyAIRule[];
  /** Its weapon, for weapon skills: the damage type and quality (1 = a normal weapon of its level). */
  weapon?: { type: DamageType; quality: number };
  /** How many come with one cast (default 1), as far as the limit and free tiles allow. */
  count?: number;
  /**
   * It lands hard: enemies within `radius` of where it appears take damage (`power`, like a spell)
   * of `damageType`, and get `status`.
   */
  landing?: { radius: number; power: number; damageType: DamageType; status?: StatusDef };
  /** How many tiles wide and high it is (default 1). */
  size?: number;
}

export interface SkillDef {
  id: string;
  name: string;
  kind: 'damage' | 'heal' | 'status' | 'summon';
  /**
   * 'weapon': the hit uses the unit's weapon (its damage range and, unless `damageType` is set, its
   * type) and always needs an accuracy roll. 'spell': its strength comes from the unit's level.
   */
  source: 'weapon' | 'spell';
  /** Damage type. Required for spells that deal damage; weapon skills use the weapon's type by default. */
  damageType?: DamageType;
  /** The attribute that makes it stronger (a percentage bonus per point). */
  attr: AttrName;
  /** 10 = 1.0x of the base value. */
  power: number;
  /** Range in tiles (8-direction distance). 1 = melee (any of the 8 neighbours). */
  range: number;
  manaCost: number;
  /** Rounds before it can be used again (counted from the round it was used). */
  /** After a use, the skill is not ready on its user's next `cooldown` turns (1: it skips one). */
  cooldown: number;
  side: 'enemy' | 'ally' | 'self';
  /** Also hits every valid unit within this many tiles of the target. */
  radius?: number;
  status?: StatusDef;
  /** Percent chance to apply `status` (default 100). */
  statusChance?: number;
  /** Spells never miss unless this is set (arrows, bolts): then they roll accuracy like a weapon. */
  dodgeable?: boolean;
  /** Costs no action: the unit can still act after using it. */
  free?: boolean;
  /**
   * Moves each target that is still alive up to this many tiles in a straight line away from the
   * caster (for an area skill, the other targets away from the point of impact), stopping at the
   * first tile it cannot enter. A target that cannot be moved stays. No damage from the push.
   */
  push?: { distance: number; knockdown?: boolean };
  /** Drags each target up to `distance` tiles toward the caster (it stops beside it or at an obstacle). */
  pull?: { distance: number };
  /** The caster runs in a straight line to the target (no free hits on the way), then hits it. */
  charge?: boolean;
  /** The caster jumps to the free tile beside the target nearest to it, then the area lands around the caster. */
  leap?: boolean;
  /** The caster teleports to the free tile within `range` farthest from its enemies (aim it at itself). */
  blink?: boolean;
  /** Caster and target trade places (single-tile units). */
  swap?: boolean;
  /**
   * Who it hits besides a single target: a cone or a line toward the target, `range` tiles long, or a
   * ring around the caster (`radius`, else `range`).
   */
  shape?: 'cone' | 'line' | 'ring';
  /** After the skill the user steps away from enemies, up to this many tiles, without provoking. */
  retreat?: number;
  /** For a 'summon' skill: the unit it calls up beside the caster. */
  summon?: SummonDef;
  /**
   * An arrow that bounces: after the target it jumps to the nearest other enemy within `reach` tiles of
   * the last one hit, up to `bounces` times, each hit `falloff` times as strong as the one before.
   */
  ricochet?: { bounces: number; falloff: number; reach: number };
  /** A dash: this many more tiles of movement this turn, and no opportunity attacks on the way. */
  dash?: number;
  /** The caster steps (at once, unseen) to a free tile beside the target; `status` then goes on the caster. */
  teleport?: boolean;
  /** Name of the visual effect the client plays. */
  vfx?: string;
  /** The unit must wear one of these kinds of weapon to use the skill. Absent: any (or none). */
  weapons?: WeaponKind[];
  /** The class tree the skill belongs to (data for the world: learning and class skill levels). */
  school?: string;
  /** How a character learns it by training: school level, and optionally another skill used N times. */
  unlock?: { level: number; skill?: string; uses?: number };
  /** Cannot be learned by training, only from a book. */
  bookOnly?: boolean;
  /** Heals the caster for this percent of the damage the skill deals. */
  lifeSteal?: number;
  /**
   * Ground the skill leaves: on its area (`radius` around where it lands, or its shape), or a disc of
   * `surface.radius` when given. `power` is the strength of what it does (like a status).
   */
  surface?: { kind: SurfaceKind; rounds: number; radius?: number; power?: number };
  /**
   * Blows up the corpse nearest to the target (within `range` of the caster): fire damage to the
   * caster's enemies within `radius` of it, `pct` percent of the dead unit's health.
   */
  corpseBlast?: { pct: number; radius: number };
  /** Removes the harmful statuses of each target (see `isHarmful`). */
  cleanse?: boolean;
  /** Against a target under `belowPct` percent health the damage is multiplied by `mult`. */
  execute?: { belowPct: number; mult: number };
}

/** How a rule picks among the valid targets (the first one wins). */
export type TargetOrder =
  /** Closest (the default), farthest, or the enemy/ally with the most of its own side around it. */
  | 'nearest'
  | 'farthest'
  | 'crowded'
  /** Lowest or highest current health, or lowest health share. */
  | 'lowest_hp'
  | 'highest_hp'
  | 'lowest_hp_pct'
  /** Highest strength, or the least total resistance ("least armor"). */
  | 'strongest'
  | 'least_armor';

export const TARGET_ORDERS: readonly TargetOrder[] = [
  'nearest',
  'farthest',
  'crowded',
  'lowest_hp',
  'highest_hp',
  'lowest_hp_pct',
  'strongest',
  'least_armor',
];

/** Conditions on the target. */
export interface TargetFilter {
  hpBelowPct?: number;
  hpAbovePct?: number;
  /** True: only a target at full health. */
  fullHealth?: boolean;
  lacksStatus?: string;
  hasStatus?: string;
}

/**
 * How a move walks. The "reference enemy" is the row's target when that is an enemy, else the nearest enemy.
 * - toward: close in on the reference enemy. toward_weakest: close in on the enemy with the least HP.
 * - away: get clear of enemies (weighing opportunity attacks).
 * - keep_range (value X): stand X tiles from the reference enemy (as near to X as it can get).
 * - range: as far from enemies as the skill's reach allows, the target staying in reach.
 * - kite: step away only when an enemy is next to the unit (does nothing for melee and self skills).
 * - stay: do not move at all.
 */
export type MoveMode =
  'toward' | 'toward_weakest' | 'away' | 'keep_range' | 'range' | 'kite' | 'stay';
export const MOVE_MODES: readonly MoveMode[] = [
  'toward',
  'toward_weakest',
  'away',
  'keep_range',
  'range',
  'kite',
  'stay',
];
/** The modes the first AI used (saved heroes and the monster data are still written with them). */
export const LEGACY_MOVE_MODES: readonly MoveMode[] = ['toward', 'away', 'range', 'stay'];

export interface RuleMove {
  mode: MoveMode;
  /** keep_range: the distance in tiles. */
  value?: number;
  /** True: walks the path even when enemies get a free hit on the way. Default false: avoids those paths. */
  ignoreFreeHits?: boolean;
}

/** Special actions that are not skills. */
export const WEAPON_ATTACK = 'weapon_attack';
/** Does nothing for the turn (when its conditions hold, the turn ends there). */
export const WAIT = 'wait';

/** Who a row aims at. 'ground' is a tile (area skills). */
export type AiTarget = 'self' | 'ally' | 'enemy' | 'ground';

/**
 * One condition of a row. `required` (default true): a target that fails it is not taken. Not required:
 * it only ranks the targets, in the order of the list, and is ignored when nobody matches.
 */
export interface AiCondition {
  kind: string;
  /** A number (a percentage, a distance, a count) or a status id. */
  value?: number | string;
  required?: boolean;
}

export interface AIRule {
  /** A skill id, WEAPON_ATTACK or WAIT. */
  skill: string;
  /** Off: the row is skipped. Default on. */
  on?: boolean;
  /** Default: what the skill is for (see `defaultTarget`). */
  target?: AiTarget;
  conditions?: AiCondition[];
  /** A walk before the skill (movement points left permitting), then the unit walks into reach. */
  before?: RuleMove;
  /** A walk with the movement left once the skill is done. */
  after?: RuleMove;
  /** The row does nothing in the first `wait` rounds (it can be used from round wait + 1). */
  wait?: number;
  /** At least this many rounds between two uses of the row (on top of the skill's cooldown). */
  every?: number;
}

/** The rules of the first AI: one order, a filter, conditions, one move. Still how data may be written. */
export interface LegacyAIRule {
  skill: string;
  order?: TargetOrder;
  filter?: TargetFilter;
  when?: {
    selfHpBelowPct?: number;
    selfHpAbovePct?: number;
    selfManaAbovePct?: number;
    selfManaBelowPct?: number;
    selfHasStatus?: string;
    selfLacksStatus?: string;
    enemyAdjacent?: boolean;
    enemiesAtLeast?: number;
  };
  move?: { when: 'before' | 'after'; mode: MoveMode };
}

/** What a unit hits with. Skills of source 'weapon' roll between `min` and `max`. */
export interface WeaponDef {
  type: DamageType;
  min: number;
  max: number;
}

/** Extra damage added to every weapon hit (a fire sword adds fire damage). Resisted on its own. */
export interface ExtraDamage {
  type: DamageType;
  min: number;
  max: number;
}

export interface HeroBonus {
  mana?: number;
  /** Percent more mana regenerated each round. */
  manaRegenPct?: number;
  evasion?: number;
  crit?: number;
  initiative?: number;
  accuracy?: number;
  move?: number;
}

export interface UnitDef {
  id: string;
  name: string;
  team: Team;
  level: number;
  attributes: Attributes;
  move: number;
  /**
   * Which stat rules the unit follows. A 'hero' (a party member) uses the hero model: fixed base
   * health, mana, evasion, critical chance, initiative and move, with percent bonuses from its
   * attributes. Anything else (monsters, summons) keeps the older attribute formulas.
   */
  model?: 'hero';
  /**
   * The tile a single-tile unit starts on (the party's formation). Used when it is free and not
   * blocked; otherwise the unit takes the next arena spawn like a unit without one.
   */
  spawn?: Point;
  /** Waits inside this hidden room of the arena until it opens (not in the fight before that). */
  room?: string;
  /** A multiplier on the unit's health and on all the damage and healing it does (default 1). Summons use it as their difficulty knob. */
  power?: number;
  /** Flat bonuses from gear for a 'hero': extra mana, evasion %, critical %, initiative, accuracy % and move. */
  bonus?: HeroBonus;
  skills: string[];
  /** Evaluated top to bottom; the first rule that can be carried out this turn wins. */
  ai: AIRule[];
  sprite?: string;
  /**
   * How many tiles wide and high the unit is (default 1). A unit of size n covers the square of n by n
   * tiles whose top-left tile is its position.
   */
  size?: number;
  /** Statuses the unit has for the whole fight (logged when it starts). */
  statuses?: StatusDef[];
  /** Statuses every unit of its team (itself too) has for the whole fight, from a passive aura. */
  auras?: StatusDef[];
  /** The weapon behind weapon skills. Default: a plain weapon of the unit's level that smashes. */
  weapon?: WeaponDef;
  /** The kind of weapon held, for skills that need one. Units without a kind hold none. */
  weaponKind?: WeaponKind;
  extraDamage?: ExtraDamage[];
  /** Special effects of the gear worn (see `ItemEffect`). */
  effects?: ItemEffect[];
  /**
   * A weapon in the off hand (dual wielding): a melee weapon skill that fits it strikes again with it
   * for part of the damage. Only set when both hands hold one-handed weapons.
   */
  offWeapon?: WeaponDef;
  offWeaponKind?: WeaponKind;
  /**
   * Per-skill strength for this unit, from its skill and class skill levels: `power` multiplies the
   * damage or healing of the skill (1 = unchanged) and `rounds` is added to the duration of the
   * status it applies.
   */
  skillMods?: Record<string, { power?: number; rounds?: number }>;
  /** How many summons of each kind this unit may have out at once (default 1 per kind). */
  summonLimits?: Record<string, number>;
  /** Percent more power for everything this unit calls up (a passive). */
  summonBoostPct?: number;
  /** Resistance points from armor and the like. */
  resist?: Resistances;
  /** Starting hp / mana when the unit enters the fight hurt. Default: full. */
  hp?: number;
  mana?: number;
}

export interface ArenaDef {
  id: string;
  width: number;
  height: number;
  blocked: Point[];
  spawns: { party: Point[]; enemy: Point[] };
  /** Walled rooms, closed at the start, where units can wait to join the fight (see `UnitDef.room`). */
  rooms?: HiddenRoom[];
}

/**
 * A hidden room: its floor tiles and its door are walls while it is closed. When it opens (its
 * trigger in `CombatInput.roomTriggers` fires, or the last enemy outside falls), the walls go and
 * the units waiting inside join the fight from the next round.
 */
export interface HiddenRoom {
  id: string;
  /** Where the waiting units stand (in this order). */
  tiles: Point[];
  /** The tiles that open into the arena. */
  door: Point[];
}

/**
 * When a hidden room opens: after `count` enemies have died, when the strongest enemy (the most
 * health at the start) falls below `pct` percent of its health, or at the start of round `n`.
 */
export type RoomTrigger =
  | { kind: 'deaths'; count: number }
  | { kind: 'hp_below'; pct: number }
  | { kind: 'round'; n: number };

export interface CombatInput {
  seed: number;
  arena: ArenaDef;
  units: UnitDef[];
  skills: Record<string, SkillDef>;
  /** When each hidden room of the arena opens (a room without one opens only when it must). */
  roomTriggers?: Record<string, RoomTrigger>;
}

// ---------- event log ----------

export interface UnitSnapshot {
  id: string;
  name: string;
  team: Team;
  level: number;
  sprite: string | null;
  /** Left out for a unit of one tile. */
  size?: number;
  /** The top-left tile of the unit. */
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  /** The skills the unit can use, with their cooldowns in rounds (so a viewer can show what is ready). Left out when it has none. */
  skills?: Array<{ id: string; cooldown: number }>;
}

export type CombatEvent =
  | {
      t: 'start';
      formatVersion: number;
      engineVersion: string;
      seed: number;
      arena: {
        id: string;
        width: number;
        height: number;
        blocked: Point[];
        /** Hidden rooms, closed: their tiles and doors are walls until they open. */
        rooms?: Array<{ id: string; tiles: Point[]; door: Point[] }>;
      };
      units: UnitSnapshot[];
    }
  /** A hidden room opens: its walls go and the units inside join the fight (they act from the next round). */
  | { t: 'room_open'; room: string; units: UnitSnapshot[] }
  /** `mana` is every living unit's mana at the start of the round (after regeneration). */
  | { t: 'round'; n: number; order: string[]; mana?: Record<string, number> }
  | { t: 'turn'; unit: string }
  /** One stretch of walking. A walk is split where an opportunity attack interrupts it. */
  | {
      t: 'move';
      unit: string;
      path: Point[];
      retreat?: boolean;
      teleport?: boolean;
      /** How the unit got there when it was a skill: run, jump, blink, drag or swap. */
      style?: 'charge' | 'leap' | 'blink' | 'pull' | 'swap';
      /** The unit was moved by someone else (a trample or a push); `by` is who did it. */
      forced?: boolean;
      by?: string;
    }
  | {
      t: 'skill';
      unit: string;
      skill: string;
      target: string;
      x: number;
      y: number;
      vfx: string | null;
      /** The caster's mana after paying for the skill. */
      mana?: number;
      /** An opportunity attack, made with the reaction instead of the unit's turn. */
      reaction?: boolean;
    }
  | {
      /** A summon appears beside its caster. It acts later in the same round, last in line. */
      t: 'summon';
      unit: string;
      caster: string;
      skill: string;
      name: string;
      team: Team;
      level: number;
      sprite: string | null;
      /** Left out for a unit of one tile. */
      size?: number;
      x: number;
      y: number;
      hp: number;
      maxHp: number;
      mana: number;
      maxMana: number;
    }
  | {
      t: 'miss';
      target: string;
      skill: string;
      /** The hit chance it failed, in percent. */
      chance: number;
    }
  | {
      t: 'damage';
      target: string;
      /** Unit id for skills, or a status id for damage over time. */
      source: string;
      skill: string;
      /** Damage after resistance. */
      amount: number;
      crit: boolean;
      hp: number;
      type: DamageType;
      /** Percent of the damage the target's resistance took off (negative: a weakness). */
      resist: number;
      /** Hit chance in percent, absent when the hit could not miss. */
      chance?: number;
      /** The off-hand weapon's strike, rolled and resisted on its own. */
      offhand?: true;
      /** A bounce of a ricochet arrow, not the first target. */
      ricochet?: true;
      /** A hit from hiding, made stronger by surprise. */
      ambush?: true;
      /** Extra damage from the weapon (a second, separately resisted part of the same hit). */
      extra?: boolean;
      /** Damage a shield took instead of the target (not counted in `amount`). */
      absorbed?: number;
      /** The hit broke a freeze and was stronger for it. */
      shatter?: true;
    }
  | { t: 'heal'; target: string; source: string; skill: string; amount: number; hp: number }
  | {
      t: 'status';
      unit: string;
      status: string;
      on: boolean;
      /** A form: the picture the unit takes (on), and its health after the change. */
      sprite?: string;
      hp?: number;
      maxHp?: number;
    }
  | { t: 'skip'; unit: string; reason: 'stun' | 'wait' | 'freeze' | 'fear' }
  | { t: 'death'; unit: string }
  /** Ground appears (`on`) on these tiles for `rounds`, or is gone from them. */
  | { t: 'surface'; kind: SurfaceKind; tiles: Point[]; on: boolean; rounds?: number }
  /** A corpse was used up (it explodes or rises) and is no longer on the ground. */
  | { t: 'corpse'; unit: string }
  | { t: 'end'; outcome: Outcome; rounds: number };

export type Outcome = 'victory' | 'defeat' | 'draw';

export interface FinalUnit {
  id: string;
  team: Team;
  /** Called up during the fight (it is not one of the units that started it). */
  summon?: boolean;
  hp: number;
  mana: number;
  alive: boolean;
}

export interface CombatResult {
  outcome: Outcome;
  rounds: number;
  events: CombatEvent[];
  units: FinalUnit[];
}

// ---------- internal runtime state ----------

export interface ActiveStatus {
  def: StatusDef;
  remaining: number;
  /** Snapshot of per-round amount for dot/hot. */
  amount: number;
  source: string;
}

export interface UnitState {
  def: UnitDef;
  id: string;
  team: Team;
  /** The top-left tile of the unit, and how many tiles wide and high it is. */
  x: number;
  y: number;
  size: number;
  hp: number;
  mana: number;
  alive: boolean;
  base: Derived;
  cooldowns: Record<string, number>;
  statuses: ActiveStatus[];
  weapon: WeaponDef;
  extraDamage: ExtraDamage[];
  resist: Resistances;
  /** Still has this round's reaction (one per round). */
  reaction: boolean;
  /** Tiles of movement left this turn. */
  movesLeft: number;
  /** For a summon: the unit that called it up, and its kind. */
  owner?: string;
  group?: string;
  /** Set by a dash: this turn's movement provokes no opportunity attacks. */
  noProvoke?: boolean;
  /** A dead unit's corpse stays on its tile for this many more rounds (summons leave none). */
  corpse?: number;
  /** The round being played (set when the unit's turn starts). */
  round?: number;
  /** The round each of its AI rows (by index) was last used in. */
  rowUsed?: Record<number, number>;
  /** It took damage since its last turn, and from whom last. */
  hitSinceTurn?: boolean;
  lastAttacker?: string;
  /** The ground under it (refreshed when turns start), and whether that ground hurts its side. */
  ground?: SurfaceKind | null;
  onHazard?: boolean;
  /** How far its damage skills reach (1: melee), and whether it casts spells. */
  reach?: number;
  casts?: boolean;
}
