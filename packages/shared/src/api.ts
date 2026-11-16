/** Response shapes of the game API, shared so the server and the web app cannot drift apart. */
import type { AiRuleInfo, AiTargetName } from './ai.ts';

export type SlotName = 'weapon' | 'offhand' | 'head' | 'body' | 'feet' | 'ring' | 'charm';
export type AttrName = 'str' | 'dex' | 'int' | 'vit' | 'energy';
export type AttrMap = Record<AttrName, number>;

export type DamageTypeName =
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

export interface DamageRange {
  type: DamageTypeName;
  min: number;
  max: number;
}

/** Combat stats an item may have, besides its attribute bonuses. */
/** A special effect of gear, as the engine plays it (see ItemEffect in the engine). */
export type ItemEffectInfo =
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

export interface GearInfo {
  /** Attribute points the wearer needs (base and spent points; gear does not count). */
  requires?: Partial<AttrMap>;
  /** Weapons: the kind, hands, damage, and extra damage added to every hit. */
  kind?: 'sword' | 'dagger' | 'axe' | 'mace' | 'hammer' | 'staff' | 'bow';
  hands?: 1 | 2;
  weapon?: DamageRange;
  extra?: DamageRange[];
  /** Armor: resistance points per damage type. */
  resist?: Partial<Record<DamageTypeName, number>>;
  /** A special effect of rare and epic gear. */
  effect?: ItemEffectInfo;
}

export type CaravanKindName = 'mount' | 'pet' | 'bag' | 'tent';

export interface CaravanItemInfo {
  kind: CaravanKindName;
  /** 1 to 5. */
  tier: number;
  abilities?: Array<'scavenger' | 'swift'>;
}

export interface ItemInfo extends GearInfo {
  id: string;
  /** A caravan accessory: it is equipped in the caravan (Inventory tab), not worn by a character. */
  caravan?: CaravanItemInfo;
  /** A class book: the class whose tree it opens (row 1 is learned on reading). */
  teachesClass?: string;
  name: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic';
  itemLevel: number;
  value: number;
  favorite: boolean;
  slot?: SlotName;
  bonuses?: Partial<AttrMap>;
}

export interface MemberInfo {
  id: string;
  name: string;
  race: string;
  cls: string;
  alive: boolean;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  /** Where the attributes come from: class/race/level, points spent, and worn gear. */
  attributes: { base: AttrMap; alloc: AttrMap; gear: AttrMap; total: AttrMap };
  derived: {
    speed: number;
    move: number;
    accuracy: number;
    evasion: number;
    crit: number;
    /** Mana regenerated at the end of every round. */
    manaRegen: number;
  };
  /** What the worn gear does in a fight: weapon damage and resistances (points and percent). */
  combat: {
    /** What every level above 1 has given: health, and the flat physical and magical damage added to each hit. */
    gains: { health: number; physical: number; magical: number };
    weapon: DamageRange | null;
    /** The weapon of the off hand when the character dual wields. */
    offWeapon: DamageRange | null;
    extra: DamageRange[];
    resist: Partial<Record<DamageTypeName, { points: number; pct: number }>>;
  };
  points: number;
  autoAlloc: boolean;
  equipment: Partial<Record<SlotName, ItemInfo>>;
  /** Personal bag: only its owner moves items in or out, and it is safe from defeat losses. */
  bag: ItemInfo[];
  /** This character's own gold. */
  gold: number;
  /** The viewing player controls this character (solo: all of them). Others are look-only. */
  mine: boolean;
  skills: string[];
  /** Every class skill tree with the character's level in it (the sum of its skills' levels, up to 100). */
  classSkills: ClassSkillInfo[];
  /** The level of every learned skill of the tree, with its progress towards the next level. */
  skillLevels: Record<string, { level: number; xp: number; next: number | null }>;
  /** What one use of each attack or healing skill deals or heals now (before resistances), by skill id. */
  skillOutput: Record<string, { min: number; max: number; type: string | null; heal: boolean }>;
  /** The skills carried into a fight (the AI can use only these), and how many fit at this level. */
  equipped: string[];
  equipLimit: number;
  /** Carried skills that cannot be used with the gear worn now, with the reason (a missing weapon). */
  skillIssues: Record<string, string>;
  /** Skills of the trees the character has opened that it cannot learn yet, with what is missing. */
  locked: Array<{ skill: string; missing: string }>;
  ai: AiRuleInfo[];
  /** Activating a skill adds a row for it to the AI. */
  aiAutoAdd: boolean;
}

export interface ClassSkillInfo {
  /** The class id of the tree. */
  id: string;
  name: string;
  /** 0 to `max`. */
  level: number;
  max: number;
  /** The character has opened this tree: it knows a skill of the class (row 1 comes with a class book). */
  open: boolean;
}

export interface SkillInfo {
  id: string;
  /** The kinds of target an AI row can give it, the first being what the editor picks. */
  targets: AiTargetName[];
  name: string;
  kind: 'damage' | 'heal' | 'status' | 'summon';
  /** 'weapon' skills hit with the character's weapon; spells come with their own strength. */
  source: 'weapon' | 'spell';
  /** The damage type of a spell, or of a weapon skill that sets its own. Weapon skills use the weapon's. */
  damageType: string | null;
  /** The attribute that makes it stronger. */
  attr: string;
  power: number;
  range: number;
  manaCost: number;
  cooldown: number;
  side: 'enemy' | 'ally' | 'self';
  radius?: number;
  /** Steps back this many tiles after use, without provoking. */
  retreat?: number;
  /** Costs no action. */
  free?: boolean;
  status?: {
    id: string;
    kind: string;
    duration: number;
    /** What a modifier changes (damage, accuracy, evasion, speed, move) and by how much. */
    stat?: string;
    amount?: number;
    /** A damage or healing over time: its damage type and power (10 = one spell base a round). */
    damageType?: string;
    power?: number;
  };
  /** Percent chance to apply the status (absent: always). */
  statusChance?: number;
  /** An arrow that bounces to this many more enemies. */
  ricochet?: number;
  /** Pushes each target this many tiles. */
  push?: number;
  /** Gives this many more tiles of movement this turn. */
  dash?: number;
  /** Appears beside the target first. */
  teleport?: boolean;
  /** Sentences for what it does beyond a plain hit, heal or status (moves, shapes, ground), or what a passive does. */
  notes?: string[];
  /** The class whose tree it is in. */
  home: string;
  /** Where it sits in its class tree: row 1 is class level 0, each row asks 5 more; the column is 0 to 2. */
  row: number;
  col: number;
  /** A passive mastery: always on, takes no slot. */
  passive?: boolean;
  /** What raises its level: damage, healing or uses. */
  measure: 'damage' | 'healing' | 'uses';
  /** What learning it needs (character level, class skill levels, other skills at levels). */
  requires: {
    charLevel?: number;
    classes?: Record<string, number>;
    skills?: Record<string, number>;
  };
  /** What learning it needs, in words (character level, class levels, skills; other trees name their class). */
  needs: string[];
  /** Skills with the same theme in several classes (Slash) share a family. */
  family?: string;
  /** Only a proposal until the name is settled. */
  proposed?: boolean;
  /** Has a combat definition. A skill without one waits for its engine feature. */
  usable: boolean;
  /** Weapon kinds it needs in hand. */
  weapons?: string[];
}

export interface ShopEntry extends GearInfo {
  id: string;
  name: string;
  /** Missing for caravan accessories, which are not worn. */
  slot?: SlotName;
  caravan?: CaravanItemInfo;
  /** A class book: the class whose tree it opens. */
  teachesClass?: string;
  rarity: ItemInfo['rarity'];
  itemLevel: number;
  bonuses: Partial<AttrMap>;
  value: number;
  price: number;
}

export interface CityInfo {
  city: { id: string; name: string };
  stock: ShopEntry[];
  /** When the rotating part of the stock changes (ms since epoch). */
  rotatesAt: number;
  teleports: Array<{ siteId: string; name: string; cost: number }>;
}

/** The way the party would walk to a hex, for the map. */
export interface PathInfo {
  /** False for hexes the party cannot walk to (water, mountains, a closed region). */
  accessible: boolean;
  /** The hexes from the party's position (excluded) to the target (included). */
  path: Array<{ col: number; row: number }>;
  /** Travel time in milliseconds at the game's current speed. */
  travelMs: number;
}

export interface QuestObjectiveInfo {
  label: string;
  /** Where the objective is on the map (a reach point, a place to visit or clear). */
  hex?: { col: number; row: number };
  siteId?: string;
  progress: number;
  target: number;
  done: boolean;
}

/** One city in the Cities tab. */
export interface CityListEntry {
  id: string;
  name: string;
  /** The party is in or beside it: its quest board and shop are open. */
  here: boolean;
  visited: boolean;
  /** Teleport price from where the party is; null when not visited or `here`. */
  teleportCost: number | null;
  quests: { available: number; active: number; locked: number; completed: number };
}

export interface CityListInfo {
  cities: CityListEntry[];
  /** Teleports can be made now (the party waits in a city). */
  canTeleport: boolean;
}

export interface QuestInfo {
  id: string;
  name: string;
  description: string;
  minLevel: number;
  /** The city whose board gives this quest. */
  giver: string;
  giverName: string;
  repeatable: boolean;
  status: 'available' | 'active' | 'completed' | 'locked';
  /** For a taken quest: the party works on it (false when the player switched it off), and its objectives are done so it waits to be handed in. */
  enabled?: boolean;
  done?: boolean;
  /** Why a locked quest cannot be taken yet. */
  reason?: string;
  objectives: QuestObjectiveInfo[];
  reward: { gold: number; xp: number; item?: { name: string; rarity: ItemInfo['rarity'] } };
  /** Set for quests that open a boss dungeon. */
  opens?: string;
}

export interface PartySummary {
  id: string;
  name: string;
  status: 'active' | 'dead';
  level: number;
  xp: number;
  xpToNext: number;
  /** All gold carried by the party, and the part the viewer can spend. */
  gold: number;
  spendableGold: number;
  pos: { col: number; row: number };
  lastCity: string;
  /**
   * Region difficulty (x0.7 to x2.0): more or fewer monsters in wild fights. Wins raise it by 0.05,
   * losses lower it by 0.10, and it goes back to x1.0 in another region.
   */
  difficulty: number;
  members: MemberInfo[];
  bag: ItemInfo[];
  /** Items waiting for a free shared bag slot (quest rewards); they arrive on their own. */
  pendingItems: ItemInfo[];
  /** Shared bag capacity and personal bag capacity (per member). */
  bagSize: number;
  personalBagSize: number;
  /** The one place the party is going to, which beats quests and hunting. */
  destination: { siteId: string; name: string } | null;
  /** The hunting area and the loop the party walks in it (`at` is its place in the loop). */
  hunt: {
    tiles: Array<{ col: number; row: number }>;
    loop: Array<{ col: number; row: number }>;
    at: number;
  } | null;
  /** Dungeons the party's quests made appear on its map. */
  questSites: WorldInfo['sites'];
  /** Times the party was defeated since its area or destination was last set. */
  defeatsHere: number;
  cleared: string[];
  /** Dungeons cleared lately and when each opens again (ms since epoch); past times are left out. */
  dungeonLocks: Record<string, number>;
  dungeon: {
    siteId: string;
    stage: number;
    restsUsed: number;
    name?: string;
    stages?: number;
  } | null;
  /** What the party is doing now. `endsAt` is when it finishes (ms since epoch), null if never. */
  activity: { kind: string; label: string; endsAt: number | null };
  /** Quests being worked on, with progress, and how many have been completed. */
  quests: { active: QuestInfo[]; completedCount: number };
  /** The party's accessories, one per kind, what they do now, and the carrier pet's state. */
  caravan: Partial<Record<CaravanKindName, ItemInfo>>;
  caravanEffects: {
    /** Extra world speed (0.1 = 10% faster), extra shared bag slots, faster recovery (fraction). */
    mountSpeed: number;
    bagSlots: number;
    tentHealing: number;
  };
  /** The tier tables (index 0 is tier 1), so the client can show what a tier does. */
  caravanTiers: {
    mountSpeed: number[];
    bagSlots: number[];
    tentHealing: number[];
    petSaleRate: number[];
    petBag: number[];
    petSpeed: number[];
  };
  pet: PetInfo;
  /** Where every hero starts a fight (col 0 front, 1 back; row 0 to 4), by member id. */
  formation: Record<string, { col: number; row: number }>;
  /** True while nobody has moved a hero: everyone in the front column, party order. */
  formationDefault: boolean;
  /** Set while the party is on a city or right next to it: it can trade there. */
  city: { id: string; name: string } | null;
  /** The party is waiting in town and can be sent on its way. */
  inTown: boolean;
  stats: { fights: number; wins: number; defeats: number; draws: number };
}

export interface PetInfo {
  /** A pet is equipped. The rest describes it. */
  equipped: boolean;
  tier: number;
  /** How many items it carries out, the share of the price it sells for, and its speed factor. */
  capacity: number;
  saleRate: number;
  speed: number;
  abilities: Array<'scavenger' | 'swift'>;
  /** The trip it is on, if any. `endsAt` is when it is back (ms since epoch). */
  trip: {
    phase: 'out' | 'back';
    city: string;
    items: number;
    buying: number;
    arriveAt: number;
    endsAt: number;
    /** Where the pet set out from, when, and where the city is, for drawing it on the map. */
    from: { col: number; row: number } | null;
    sentAt: number | null;
    cityAt: { col: number; row: number } | null;
  } | null;
  /** Goods it brought back that wait for room in the shared bag. */
  waiting: ItemInfo[];
}

export interface PetShopInfo {
  city: { id: string; name: string };
  stock: ShopEntry[];
  /** One way, in minutes of game time (ticks), for the quote. */
  ticks: number;
  /** How long a tick is, in ms, so the client can show a duration. */
  tickMs: number;
}

/** A room of a dungeon: 'fight', 'treasure', 'trap', 'shrine' or 'curio'. */
export interface DungeonRoomInfo {
  name: string;
  kind: string;
  boss: boolean;
}

export interface WorldInfo {
  id: string;
  width: number;
  height: number;
  terrain: string[];
  /** Parallel to `terrain`: 'none', 'road', 'ford', 'bridge' or 'pass'. */
  overlay: string[];
  zoneOf: string[];
  /** Parallel to `terrain`: the level zone of each hex ('' for the sea). */
  levelZoneOf: string[];
  /** The level zones inside the regions: wild monsters there are a level inside the band. */
  levelZones: Array<{
    id: string;
    name: string;
    /** The region (an id in `zones`). */
    region: string;
    minLevel: number;
    maxLevel: number;
  }>;
  startCity: string;
  zones: Array<{
    id: string;
    name: string;
    minLevel: number;
    maxLevel: number;
    unlockedBy: string | null;
  }>;
  sites: Array<{
    id: string;
    name: string;
    kind: 'city' | 'dungeon' | 'boss_dungeon';
    col: number;
    row: number;
    dungeon?: {
      recommendedLevel: number;
      stages: number;
      restPolicy: string;
      /** The rooms in order: fights (the last one the boss) and rooms that resolve on their own. */
      rooms: DungeonRoomInfo[];
    };
    /** A boss dungeon opens only to a party that has taken this quest. */
    requiresQuest?: { id: string; name: string };
  }>;
}

export interface FeedEntry {
  id: number;
  at: number;
  kind: string;
  payload: Record<string, unknown>;
  replayId: number | null;
}

export interface FeedPage {
  after: number;
  hasMore: boolean;
  events: FeedEntry[];
}

export interface ReplayListEntry {
  id: number;
  title: string;
  outcome: 'victory' | 'defeat' | 'draw';
  pinned: boolean;
  createdAt: string;
}

/** One save slot of an account: empty, or a party with who is in it. */
export interface SlotInfo {
  slot: number;
  party: {
    id: string;
    name: string;
    level: number;
    members: Array<{ name: string; race: string; cls: string }>;
  } | null;
}
