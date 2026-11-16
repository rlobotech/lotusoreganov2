import type {
  AIRule,
  Attributes,
  CombatEvent,
  ExtraDamage,
  HeroBonus,
  ItemEffect,
  Outcome,
  Resistances,
  WeaponDef,
  WeaponKind,
  RoomTrigger,
} from '@game/engine';

// ---------- world content ----------

/** The ground of a hex (its biome). Roads, fords, bridges and passes are an overlay, not a biome. */
export type Terrain =
  | 'plains'
  | 'savanna'
  | 'forest'
  | 'dense_forest'
  | 'hills'
  | 'swamp'
  | 'desert'
  | 'snow'
  | 'ice'
  | 'ashlands'
  | 'lava'
  | 'mountains'
  | 'river'
  | 'water';

/**
 * What is built on top of a hex. The biome stays underneath: a road through a forest is still a
 * forest. A ford or bridge makes a river crossable and a pass makes a mountain crossable.
 */
export type Overlay = 'none' | 'road' | 'ford' | 'bridge' | 'pass';

export interface Hex {
  col: number;
  row: number;
}

export interface MonsterSpawn {
  template: string;
  /** Inclusive range of how many to spawn (adjusted for party size). */
  min: number;
  max: number;
}

export interface EncounterDef {
  id: string;
  name: string;
  arena: string;
  monsters: MonsterSpawn[];
  weight: number;
  /**
   * The ground this encounter lives on. On those biomes its weight is multiplied (see
   * `encounterWeight`); on other ground it is rare. Without it the encounter suits any ground.
   */
  biomes?: Terrain[];
}

export interface ZoneDef {
  id: string;
  name: string;
  minLevel: number;
  maxLevel: number;
  encounters: EncounterDef[];
  /** Zone is closed until this site (a boss dungeon) has been cleared. */
  unlockedBy?: string;
}

/**
 * A patch of a region with its own level band: wild monsters there are a level inside the band.
 * Bands rise from where the region is entered towards the gate to the next region.
 */
export interface LevelZone {
  id: string;
  name: string;
  /** The region (ZoneDef id) it belongs to. */
  region: string;
  minLevel: number;
  maxLevel: number;
}

/**
 * What a dungeon room holds. A fight room (the default) fights its encounter; the others resolve on
 * their own: treasure (gold and gear), trap (hurts the party, never kills), shrine (heals or restores
 * mana) and curio (a gamble: loot, a blessing, a curse or a mimic that fights with the encounter).
 */
export type RoomKind = 'fight' | 'treasure' | 'trap' | 'shrine' | 'curio';

/** A room of a dungeon (the party walks through them in order, along corridors). */
export interface StageDef {
  name: string;
  /** Default 'fight'. */
  kind?: RoomKind;
  /** The fight of a fight room; a curio's mimic fights with it too. */
  encounter: EncounterDef;
  /**
   * Monsters waiting in a hidden room behind the party, who break in when the trigger fires (or when
   * the last monster in sight falls). Fight rooms only.
   */
  ambush?: { trigger: RoomTrigger; monsters: MonsterSpawn[] };
  /** Added to the dungeon's level for this stage. */
  levelOffset: number;
  boss?: boolean;
}

export interface DungeonDef {
  level: number;
  stages: StageDef[];
  /** 'free' = rest whenever hurt, 'limited' = `restLimit` rests per attempt, 'none' = never. */
  restPolicy: 'free' | 'limited' | 'none';
  restLimit?: number;
  rewardGold: number;
  rewardXp: number;
}

export interface SiteDef {
  id: string;
  name: string;
  kind: 'city' | 'dungeon' | 'boss_dungeon';
  col: number;
  row: number;
  dungeon?: DungeonDef;
  /** What a city's shop always sells. */
  shop?: ShopItem[];
  /**
   * Rotating stock: every day the city also offers a few pieces of gear around `level` and some
   * caravan accessories of a tier in `tiers` (inclusive).
   */
  stock?: { level: number; tiers: [number, number] };
  /** A boss dungeon only opens to a party that has taken this quest. */
  requiresQuest?: string;
}

export interface WorldDef {
  id: string;
  width: number;
  height: number;
  /** Row-major, width * height. */
  terrain: Terrain[];
  /** Row-major, width * height, parallel to `terrain`. */
  overlay: Overlay[];
  zoneOf: string[];
  zones: Record<string, ZoneDef>;
  /** The level zones inside the regions; without them a region's whole range applies. */
  levelZones?: Record<string, LevelZone>;
  /** Row-major, parallel to `terrain`: the level zone id of each hex ('' for the sea). */
  levelZoneOf?: string[];
  sites: Record<string, SiteDef>;
  startCity: string;
  quests: Record<string, QuestDef>;
}

// ---------- party ----------

export type Race = 'human' | 'elf' | 'dwarf' | 'orc';
export type ClassId =
  | 'warrior'
  | 'barbarian'
  | 'paladin'
  | 'priest'
  | 'mage'
  | 'warlock'
  | 'necromancer'
  | 'shaman'
  | 'druid'
  | 'ranger'
  | 'rogue';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic';

export type Slot = 'weapon' | 'offhand' | 'head' | 'body' | 'feet' | 'ring' | 'charm';
export const SLOTS: readonly Slot[] = [
  'weapon',
  'offhand',
  'head',
  'body',
  'feet',
  'ring',
  'charm',
];

/** Slots in each member's personal bag. */
export const PERSONAL_BAG_SIZE = 5;
/** Shared bag capacity of a new party. */
export const DEFAULT_BAG_SIZE = 40;

export interface Member {
  id: string;
  name: string;
  race: Race;
  cls: ClassId;
  hp: number;
  mana: number;
  alive: boolean;
  /** Worn items. Each item's `bonuses` add to the member's attributes. */
  equipment: Partial<Record<Slot, Item>>;
  /**
   * Personal bag (up to PERSONAL_BAG_SIZE). Only its owner moves items in or out, loot never lands
   * here by itself, and its items are safe from defeat losses and bag overflow.
   */
  bag: Item[];
  /** This character's own gold. Missing on older saves (the party's gold is split on load). */
  gold: number;
  /**
   * The user who plays this character. Missing means every player of the party controls it
   * (older saves and solo parties); once set, only that user can spend its gold or move its items.
   */
  ownerId?: string;
  /** Attribute points the player has spent (on top of the 10 every attribute starts with). */
  alloc: Attributes;
  /** 2 once the attributes follow the current rules (10 each, 1 point per level); older saves are reset on load. */
  attrModel?: number;
  /** Unspent attribute points. */
  points: number;
  /** Spend new points automatically in the class's usual pattern. */
  autoAlloc: boolean;
  /** Skills this member has learned (the basic Attack included for classes that have it). */
  skills: string[];
  /** The level (1 to 10) of every learned skill of the tree; class skill levels are the sums (skill-levels.ts). */
  skillLevels: Record<string, number>;
  /** Progress towards the next level of each skill, in the skill's own measure. */
  skillXp: Record<string, number>;
  /** The skills the member carries into a fight: 6, 7 from level 30 and 8 from level 60. */
  equipped: string[];
  /** The member's combat AI: rows, top to bottom, edited by the player. */
  ai: AIRule[];
  /** 2: the rows of the gambit AI. Older saves had the first AI and start over with the default. */
  aiModel?: number;
  /** Activating a skill adds a row for it to the AI (default on). */
  aiAutoAdd?: boolean;
}

/** What a worn item does in combat, beyond its attribute bonuses. All optional. */
export interface GearStats {
  /** Attribute points the wearer needs (base + spent points, not counting other gear). */
  requires?: Partial<Attributes>;
  /** Weapons: the kind (skills will ask for one), how many hands it takes, and its damage. */
  kind?: WeaponKind;
  hands?: 1 | 2;
  weapon?: WeaponDef;
  /** Weapons: extra damage added to every hit (a fire sword adds fire), resisted on its own. */
  extra?: ExtraDamage[];
  /** Armor: resistance points per damage type (they add up over everything worn). */
  resist?: Resistances;
  /** A special effect (rare and epic drops): what it does in a fight, see `ItemEffect`. */
  effect?: ItemEffect;
}

export interface Item extends GearStats {
  id: string;
  name: string;
  rarity: Rarity;
  itemLevel: number;
  value: number;
  favorite: boolean;
  /** Where it is worn. Items without a slot cannot be equipped (older saves). */
  slot?: Slot;
  bonuses?: Partial<Attributes>;
  /** Flat bonuses for a hero from this item: extra mana, evasion %, critical %, initiative, accuracy % and move. */
  stats?: HeroBonus;
  /** A class book: reading it teaches the first row of this class tree and uses the book up. */
  teachesClass?: ClassId;
  /** A caravan accessory. It lives in a shared bag slot until equipped in the caravan (Inventory tab). */
  caravan?: CaravanInfo;
}

export type CaravanKind = 'mount' | 'pet' | 'bag' | 'tent';
export const CARAVAN_KINDS: readonly CaravanKind[] = ['mount', 'pet', 'bag', 'tent'];
/** Special abilities of pets: scavenger may find an item on the way back, swift is faster on the way back. */
export type PetAbility = 'scavenger' | 'swift';

export interface CaravanInfo {
  kind: CaravanKind;
  /** 1 to 5. What it does comes from the tier table in caravan.ts. */
  tier: number;
  abilities?: PetAbility[];
}

/** A trip of the carrier pet to the nearest city. */
export interface PetTrip {
  cityId: string;
  /** The goods it carries to sell, and the shopping list (shop stock ids) it brings back. */
  items: Item[];
  shopping: ShopItem[];
  /** Where the party was and when the pet set out, for drawing the trip (older saves lack them). */
  from?: { col: number; row: number };
  sentAt?: number;
  /** When it reaches the city and when it is back with the party (ms). */
  arriveAt: number;
  returnAt: number;
  phase: 'out' | 'back';
  /** Each member's share of the sale, minus what that member already spent on the shopping. */
  shares: Record<string, number>;
  /** What the items sold for, and what the shopping cost, for the feed. */
  sold: number;
  spent: number;
  /** Quests (ids) the pet takes from the city's board; they start, enabled, when it is back. */
  takeQuests?: string[];
  /** Quests it handed in at the city; their gold and XP are paid and their items arrive when it is back. */
  delivered?: Array<{ questId: string; name: string; gold: number; xp: number; items: string[] }>;
}

export interface PetState {
  trip: PetTrip | null;
  /** Goods the pet brought back that do not fit in the shared bag yet. It waits holding them. */
  waiting: Item[];
}

export interface ShopItem extends GearStats {
  id: string;
  name: string;
  /** Missing for things that are not worn (caravan accessories). */
  slot?: Slot;
  /** A caravan accessory sold in the shop. */
  caravan?: CaravanInfo;
  /** A class book sold in the shop: the class whose tree it opens. */
  teachesClass?: ClassId;
  rarity: Rarity;
  itemLevel: number;
  bonuses: Partial<Attributes>;
  /** What one unit of the item sells for, and the basis of the buy price. */
  value: number;
  price: number;
}

// ---------- quests ----------

export type Objective =
  /** Defeat `count` monsters of this kind (wild or dungeon), counted from acceptance. */
  | { type: 'kill'; template: string; count: number }
  /** Arrive at a place. */
  | { type: 'visit'; siteId: string }
  /** Clear a dungeon (a quest can make one appear on the map: see `QuestDef.spawns`). */
  | { type: 'clear'; siteId: string }
  /** Stand on a point of the map (marked there while the quest is taken). */
  | { type: 'reach'; hex: Hex; label: string };

export interface QuestReward {
  gold: number;
  xp: number;
  /** A guaranteed item, made from an item base like shop stock is. */
  item?: { base: string; itemLevel: number; rarity: Rarity };
  /** A caravan accessory (mount, pet, bag item or tent) of this tier. */
  caravan?: { kind: CaravanKind; tier: number };
}

export interface QuestDef {
  id: string;
  name: string;
  description: string;
  minLevel: number;
  /** The city whose board it is on: the quest is taken there (or by the carrier from that board). */
  giver: string;
  /** Quests that must be completed first. */
  requires?: string[];
  /** Dungeons that must be cleared first (the board shows the quest once they are). */
  requiresCleared?: string[];
  /**
   * Dungeons that appear on the map for the party when it takes the quest, and go when the quest is
   * handed in or given up (a `clear` objective can name one).
   */
  spawns?: SiteDef[];
  /** Objectives are worked through in order. */
  objectives: Objective[];
  reward: QuestReward;
  /** Can be taken again after completing it. */
  repeatable?: boolean;
}

export interface QuestProgress {
  id: string;
  /** One number per objective: kills so far, or 1 once a visit/clear is done. */
  progress: number[];
  /** The party works on it (default true). A disabled quest is kept but the party does not go for it. */
  enabled?: boolean;
  /** When its objectives were all done (ms). It then waits to be handed in; nothing is paid before that. */
  doneAt?: number;
}

export interface FightResult {
  outcome: Outcome;
  rounds: number;
  survivors: Array<{ id: string; hp: number; mana: number; alive: boolean }>;
  xp: number;
  gold: number;
  loot: Item[];
  /** Monsters defeated by kind, for quest progress. Missing in fights saved before quests. */
  kills?: Record<string, number>;
  events: CombatEvent[];
}

export type Activity =
  | { kind: 'start' }
  | { kind: 'dead' }
  | {
      kind: 'travel';
      from: Hex;
      toSite: string | null;
      path: Array<Hex & { ticks: number }>;
      i: number;
    }
  | {
      kind: 'fight';
      context: 'wild' | 'dungeon';
      title: string;
      boss: boolean;
      level: number;
      startedAt: number;
      result: FightResult;
    }
  | { kind: 'rest'; startedAt: number; ticks: number; forced: boolean }
  /** A dungeon room without a fight: its outcome was rolled on entering and applies at the end. */
  | { kind: 'room'; startedAt: number; ticks: number; title: string; room: RoomOutcome }
  /** Waiting in a city after an order, so the player can shop and manage. */
  | { kind: 'town'; startedAt: number; ticks: number };

/** What happened in a room without a fight. Health and mana changes are per member id. */
export interface RoomOutcome {
  kind: Exclude<RoomKind, 'fight'>;
  siteId: string;
  /** The room's name. */
  name: string;
  /** One line for the feed ("A poison dart trap: 3 hurt, Vex dodged"). */
  text: string;
  hp: Record<string, number>;
  mana: Record<string, number>;
  gold: number;
  items: Item[];
  /** Names of the members who avoided a trap. */
  dodged: string[];
}

export interface PartyState {
  id: string;
  name: string;
  status: 'active' | 'dead';
  seed: number;
  counter: number;
  level: number;
  xp: number;
  pos: Hex;
  lastCity: string;
  /**
   * Region difficulty: x1.0 on entering a region, +0.05 per won fight (up to x2.0), -0.10 per lost
   * one (down to x0.7). It scales how many monsters a wild fight has. Missing on older saves (x1.0).
   */
  difficulty?: number;
  /** The region the difficulty was earned in; entering another one resets it. */
  difficultyRegion?: string;
  /** When each dungeon cleared lately opens again (ms): a cleared dungeon is locked for a day. */
  dungeonLocks?: Record<string, number>;
  members: Member[];
  bag: Item[];
  /** Shared bag capacity. Missing on older saves: SimConfig.bagSize applies. Raised by bag items. */
  bagSize?: number;
  /** The party's accessories, one per kind. */
  caravan?: Partial<Record<CaravanKind, Item>>;
  /** The carrier pet's trip and the goods it is holding. */
  pet?: PetState;
  /**
   * Where each hero starts a fight (col 0 front, 1 back; row 0 to 4), by member id. Missing: every
   * hero in the front column in party order (see formation.ts).
   */
  formation?: Record<string, { col: number; row: number }>;
  /** Quest rewards that did not fit yet. They move to the shared bag as soon as there is room. */
  pendingItems?: Item[];
  /** The place the player sent the party to (a city or a dungeon): it goes first, before quests. */
  destination?: { siteId: string; since?: number };
  /** Dungeons that taken quests made appear on the map (see `QuestDef.spawns`). */
  questSites?: SiteDef[];
  /**
   * The hunting area: up to ten hexes that touch each other. One hex: the party hunts in place.
   * Several: it walks `patrol` (a closed loop through every hex) and `at` is where it is in it.
   */
  hunt?: { tiles: Hex[]; patrol: Hex[]; at: number };
  /** Times the party was defeated since its area or destination was last set. */
  defeatsHere?: number;
  activity: Activity;
  /** When the current activity completes (ms), or null when the party is dead. */
  nextAt: number | null;
  dungeon: { siteId: string; stage: number; restsUsed: number } | null;
  cleared: string[];
  /** Cities the party has been to; only these can be teleported to. */
  visited: string[];
  quests: { active: QuestProgress[]; completed: string[] };
  forcedRest: boolean;
  settings: { restBelowPct: number };
  stats: { fights: number; wins: number; defeats: number; draws: number };
}

// ---------- feed (what the player sees when they return) ----------

export interface FeedEvent {
  at: number;
  kind: string;
  payload: Record<string, unknown>;
  /** Links a 'fight' event to its replay in AdvanceResult.replays. */
  replayKey?: string;
}

export interface ReplayOut {
  key: string;
  title: string;
  outcome: Outcome;
  /** Boss fights, defeats and epic drops are kept outside the normal ring buffer. */
  pinned: boolean;
  events: CombatEvent[];
}

export interface AdvanceResult {
  party: PartyState;
  events: FeedEvent[];
  replays: ReplayOut[];
}

export interface SimConfig {
  /** Length of one tick in ms (60000 in production, divided by TIME_SCALE in development). */
  tickMs: number;
  /** How long a cleared dungeon stays locked, in ticks (1440 = 24 hours). */
  dungeonLockTicks: number;
  /** How long a room without a fight takes, in ticks. */
  roomTicks: number;
  ticksPerRound: number;
  /** Random delay added to every activity so parties do not all wake on the same second. */
  jitterMs: number;
  /** Safety cap on activities processed in one advance() call (offline catch-up). */
  maxSteps: number;
  defeatGoldLossPct: number;
  defeatItemLossPct: number;
  reviveHpPct: number;
  bagSize: number;
  restMinTicks: number;
  restExtraTicks: number;
  travelTicksPerHex: number;
  /** Attribute points each member earns per level. */
  pointsPerLevel: number;
  /** How long the party waits in a city after an order before it goes back to hunting. */
  townStayTicks: number;
  teleportBaseCost: number;
  teleportCostPerHex: number;
  teleportTicks: number;
  /**
   * Expected fights per 10 ticks of walking: on a road, in the wild and inside the hunting area. A
   * step's chance is 1 - (1 - rate) ^ (step ticks / 10).
   */
  encounterRoad: number;
  encounterWild: number;
  encounterHunt: number;
}

export interface MemberTemplate {
  name: string;
  race: Race;
  cls: ClassId;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  skills: string[];
  /** The pattern attribute points follow when spent automatically (repeats). */
  pointOrder: Array<keyof Attributes>;
  /** Item bases a new character of this class starts wearing (common, at the party's level). */
  kit: string[];
}
