import {
  upgradeAi,
  weaponRange,
  type LegacyAIRule,
  type Attributes,
  type DamageType,
  type StatusDef,
  type UnitDef,
  type WeaponKind,
} from '@game/engine';
import { armorResist } from './progression.ts';
import { MONSTER_AI } from './monster-ai.ts';
import { fallbackAttack } from './skills.ts';

/** Monsters hold a natural weapon so the skills that ask for one work: bows, blades, clubs. */
function naturalKind(t: MonsterTemplate): WeaponKind {
  if (t.skills.includes('shoot')) return 'bow';
  return t.weapon === 'smash' ? 'hammer' : t.weapon === 'piercing' ? 'dagger' : 'sword';
}

export interface MonsterTemplate {
  id: string;
  name: string;
  sprite: string;
  base: Attributes;
  growth: Attributes;
  move: number;
  skills: string[];
  ai: LegacyAIRule[];
  /** What its weapon deals (claws, bow, club...). */
  weapon: DamageType;
  /** Armor as shares of a full set of resistances; negative shares are weaknesses. */
  armor?: Partial<Record<DamageType, number>>;
  /** How many tiles wide and high it is (default 1; huge monsters are 2: four tiles, a 64x64 sprite). */
  size?: number;
  /** Statuses it has for the whole fight (a huge monster tramples and cannot be moved). */
  statuses?: StatusDef[];
  /** A multiplier on its health and on the damage and healing it does (default 1), for tuning one monster. */
  power?: number;
}

/**
 * Monsters toned down after the zone balance runs (phase 7 of the level zones plan): the encounters
 * built around them lost far more fights than the rest of their regions.
 */
export const MONSTER_POWER_TUNING: Record<string, number> = {
  // Two of them whirlwinding next to a Storm Caller: 17-40% defeats at the Highlands' own levels.
  stone_gargoyle: 0.85,
  // A pack of three volleying: 17-30% defeats and two thirds of the party's health lost in a win.
  shade_archer: 0.8,
  // Heals the Fen warband back up: 30% defeats at level 35.
  fen_witch: 0.9,
  // Its bolts go to the weakest hero: with the witch it still took 23% at level 35.
  fen_wisp: 0.9,
};

/** It walks through units in its way, moving them aside. */
export const TRAMPLE: StatusDef = { id: 'trample', kind: 'trample', duration: 1 };
/** It cannot be moved by anyone else. */
export const IMMOBILE: StatusDef = { id: 'immobile', kind: 'immobile', duration: 1 };

const a = (str: number, dex: number, int: number, vit: number, energy: number): Attributes => ({
  str,
  dex,
  int,
  vit,
  energy,
});

export const MONSTERS: Record<string, MonsterTemplate> = {
  goblin: {
    id: 'goblin',
    name: 'Goblin',
    sprite: 'goblin',
    base: a(5, 6, 1, 5, 2),
    growth: a(0.7, 0.4, 0.05, 0.7, 0.1),
    move: 3,
    skills: ['attack'],
    ai: [{ skill: 'attack' }],
    weapon: 'cut',
    armor: { cut: 0.3, piercing: 0.2, light: -0.2 },
  },
  goblin_archer: {
    id: 'goblin_archer',
    name: 'Goblin Archer',
    sprite: 'goblin_archer',
    base: a(3, 8, 1, 3, 2),
    growth: a(0.4, 0.7, 0.05, 0.5, 0.1),
    move: 3,
    skills: ['shoot'],
    ai: [{ skill: 'shoot', order: 'lowest_hp' }],
    weapon: 'piercing',
    armor: { piercing: 0.1 },
  },
  wolf: {
    id: 'wolf',
    name: 'Wolf',
    sprite: 'wolf',
    base: a(6, 9, 1, 5, 1),
    growth: a(0.7, 0.6, 0.02, 0.6, 0.05),
    move: 4,
    skills: ['attack'],
    ai: [{ skill: 'attack', order: 'lowest_hp' }],
    weapon: 'piercing',
    armor: { cut: -0.2, fire: -0.3 },
  },
  orc_brute: {
    id: 'orc_brute',
    name: 'Orc Brute',
    sprite: 'orc_brute',
    base: a(9, 4, 1, 9, 2),
    growth: a(0.9, 0.2, 0.05, 0.9, 0.1),
    move: 3,
    skills: ['attack', 'stun_bash'],
    ai: [{ skill: 'stun_bash' }, { skill: 'attack' }],
    weapon: 'smash',
    armor: { cut: 0.8, piercing: 0.6, smash: 0.6, dark: -0.2 },
  },
  skeleton: {
    id: 'skeleton',
    name: 'Skeleton',
    sprite: 'skeleton',
    base: a(6, 5, 1, 6, 1),
    growth: a(0.8, 0.3, 0.02, 0.8, 0.05),
    move: 3,
    skills: ['attack'],
    ai: [{ skill: 'attack' }],
    weapon: 'cut',
    armor: { piercing: 1, cut: 0.6, smash: -0.5, dark: 1, light: -0.8, water: 0.4, fire: -0.2 },
  },
  goblin_king: {
    id: 'goblin_king',
    name: 'Goblin King',
    sprite: 'goblin_king',
    base: a(11, 6, 3, 14, 4),
    growth: a(1.0, 0.3, 0.1, 1.2, 0.2),
    move: 3,
    skills: ['attack', 'power_strike', 'war_cry'],
    ai: [
      { skill: 'war_cry', when: { selfManaAbovePct: 20 } },
      { skill: 'power_strike' },
      { skill: 'attack' },
    ],
    weapon: 'cut',
    armor: { cut: 0.8, piercing: 0.8, smash: 0.5, fire: 0.2 },
  },
  bone_lich: {
    id: 'bone_lich',
    name: 'Bone Lich',
    sprite: 'bone_lich',
    base: a(3, 5, 14, 9, 9),
    growth: a(0.1, 0.2, 1.3, 0.9, 0.7),
    move: 3,
    skills: ['staff_bolt', 'fireball', 'heal'],
    ai: [
      { skill: 'fireball', order: 'highest_hp' },
      { skill: 'heal', order: 'lowest_hp_pct', filter: { hpBelowPct: 50 } },
      { skill: 'staff_bolt' },
    ],
    weapon: 'smash',
    armor: { dark: 1.2, piercing: 0.8, cut: 0.5, smash: 0, light: -0.8, fire: 0.2, water: 0.3 },
  },
};

// ---------- high-level monsters (levels 20 to 100) ----------

type Family = 'tank' | 'skirmisher' | 'archer' | 'caster' | 'knight' | 'boss';

/** Attribute shapes of the monster families, tuned with the balance tool. */
const FAMILIES: Record<Family, { base: Attributes; growth: Attributes; move: number }> = {
  tank: { base: a(9, 4, 1, 9, 2), growth: a(0.9, 0.2, 0.05, 0.9, 0.1), move: 3 },
  skirmisher: { base: a(6, 9, 1, 5, 1), growth: a(0.7, 0.6, 0.02, 0.6, 0.05), move: 4 },
  archer: { base: a(3, 8, 1, 3, 2), growth: a(0.4, 0.7, 0.05, 0.5, 0.1), move: 3 },
  caster: { base: a(3, 5, 10, 7, 7), growth: a(0.1, 0.2, 0.95, 0.75, 0.5), move: 3 },
  knight: { base: a(8, 5, 2, 8, 3), growth: a(0.85, 0.3, 0.05, 0.85, 0.15), move: 3 },
  boss: { base: a(12, 6, 6, 15, 6), growth: a(1.05, 0.35, 0.5, 1.2, 0.4), move: 3 },
};

function monster(
  id: string,
  name: string,
  family: Family,
  weapon: DamageType,
  skills: string[],
  ai: LegacyAIRule[],
  armor: Partial<Record<DamageType, number>>,
): MonsterTemplate {
  const f = FAMILIES[family];
  return {
    id,
    name,
    sprite: id,
    base: f.base,
    growth: f.growth,
    move: f.move,
    skills,
    ai,
    weapon,
    armor,
  };
}

const HIGH: MonsterTemplate[] = [
  // Mirewood Fen (21 to 35): earth, poison and dark
  monster(
    'bog_lurker',
    'Bog Lurker',
    'tank',
    'smash',
    ['attack', 'crushing_blow'],
    [{ skill: 'crushing_blow' }, { skill: 'attack' }],
    { earth: 1, poison: 1, water: 0.6, smash: 0.5, fire: -0.5, cut: 0.2 },
  ),
  monster(
    'fen_wisp',
    'Fen Wisp',
    'caster',
    'smash',
    ['staff_bolt'],
    [{ skill: 'staff_bolt', order: 'lowest_hp' }],
    { electric: 1.2, air: 0.8, light: 0.6, earth: -0.5, dark: -0.3, piercing: 0.3 },
  ),
  monster(
    'fen_witch',
    'Fen Witch',
    'caster',
    'smash',
    ['shadow_bolt', 'stone_spike', 'heal'],
    [
      { skill: 'heal', order: 'lowest_hp_pct', filter: { hpBelowPct: 50 } },
      { skill: 'stone_spike' },
      { skill: 'shadow_bolt' },
    ],
    { dark: 0.9, earth: 0.7, poison: 0.8, light: -0.6, fire: -0.2 },
  ),
  monster(
    'bog_hag',
    'Bog Hag',
    'boss',
    'smash',
    ['shadow_bolt', 'stone_spike', 'heal', 'war_cry', 'attack'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'heal', order: 'lowest_hp_pct', filter: { hpBelowPct: 40 } },
      { skill: 'stone_spike', order: 'crowded' },
      { skill: 'shadow_bolt' },
    ],
    { dark: 1, earth: 1, poison: 1, light: -0.5, fire: -0.3, cut: 0.4 },
  ),

  // Frostpeak Reach (36 to 50): water, ice and heavy smash
  monster(
    'frost_wolf',
    'Frost Wolf',
    'skirmisher',
    'piercing',
    ['attack'],
    [{ skill: 'attack', order: 'lowest_hp' }],
    { water: 1, piercing: 0.3, fire: -0.6, cut: -0.1 },
  ),
  monster(
    'frost_archer',
    'Frost Archer',
    'archer',
    'piercing',
    ['shoot', 'volley', 'backstep_shot'],
    [
      { skill: 'backstep_shot', when: { enemyAdjacent: true } },
      { skill: 'volley', order: 'crowded' },
      { skill: 'shoot', order: 'lowest_hp' },
    ],
    { water: 0.8, piercing: 0.4, fire: -0.4 },
  ),
  monster(
    'ice_golem',
    'Ice Golem',
    'tank',
    'smash',
    ['attack', 'crushing_blow'],
    [{ skill: 'crushing_blow' }, { skill: 'attack' }],
    { water: 1.2, smash: 0.8, cut: 0.6, piercing: 0.8, fire: -0.6, electric: -0.2 },
  ),
  monster(
    'frost_giant',
    'Frost Giant',
    'boss',
    'smash',
    ['attack', 'crushing_blow', 'stun_bash', 'frost_shard', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'stun_bash' },
      { skill: 'crushing_blow' },
      { skill: 'frost_shard' },
      { skill: 'attack' },
    ],
    { water: 1.2, smash: 0.7, cut: 0.6, piercing: 0.6, fire: -0.5 },
  ),

  // Scorched Wastes (51 to 65): fire, blades and sand
  monster(
    'dune_raider',
    'Dune Raider',
    'knight',
    'cut',
    ['attack', 'lunge', 'whirlwind'],
    [{ skill: 'whirlwind', when: { enemiesAtLeast: 2 } }, { skill: 'lunge' }, { skill: 'attack' }],
    { cut: 0.5, piercing: 0.4, smash: 0.2, fire: 0.5, water: -0.4 },
  ),
  monster(
    'sand_scorpion',
    'Sand Scorpion',
    'skirmisher',
    'cut',
    ['attack', 'power_strike'],
    [{ skill: 'power_strike' }, { skill: 'attack', order: 'lowest_hp' }],
    { piercing: 0.6, cut: 0.6, earth: 0.5, water: -0.5, smash: -0.2 },
  ),
  monster(
    'flame_elemental',
    'Flame Elemental',
    'caster',
    'smash',
    ['ember'],
    [{ skill: 'ember', order: 'lowest_hp' }],
    { fire: 1.5, earth: 0.4, water: -0.9, electric: 0.2 },
  ),
  monster(
    'ash_drake',
    'Ash Drake',
    'boss',
    'cut',
    ['attack', 'whirlwind', 'fireball', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'fireball', order: 'crowded' },
      { skill: 'whirlwind', when: { enemiesAtLeast: 2 } },
      { skill: 'attack' },
    ],
    { fire: 1.5, cut: 0.8, piercing: 0.6, smash: 0.4, water: -0.6 },
  ),

  // Shadowmarch (66 to 80): dark, undead and plate
  monster(
    'shadow_wraith',
    'Shadow Wraith',
    'caster',
    'smash',
    ['shadow_bolt'],
    [{ skill: 'shadow_bolt', order: 'lowest_hp' }],
    { dark: 1.3, piercing: 1, cut: 1, smash: 0.2, light: -0.9, fire: -0.3 },
  ),
  monster(
    'bone_knight',
    'Bone Knight',
    'knight',
    'cut',
    ['attack', 'power_strike', 'whirlwind', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'whirlwind', when: { enemiesAtLeast: 2 } },
      { skill: 'power_strike' },
      { skill: 'attack' },
    ],
    { piercing: 1, cut: 0.8, dark: 1, smash: -0.4, light: -0.7, fire: -0.2 },
  ),
  monster(
    'shade_archer',
    'Shade Archer',
    'archer',
    'piercing',
    ['shoot', 'volley', 'backstep_shot'],
    [
      { skill: 'backstep_shot', when: { enemyAdjacent: true } },
      { skill: 'volley', order: 'crowded' },
      { skill: 'shoot', order: 'lowest_hp' },
    ],
    { dark: 0.9, piercing: 0.7, light: -0.6 },
  ),
  monster(
    'death_knight',
    'Death Knight',
    'knight',
    'cut',
    ['attack', 'power_strike', 'whirlwind', 'shadow_bolt', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'whirlwind', when: { enemiesAtLeast: 2 } },
      { skill: 'power_strike' },
      { skill: 'shadow_bolt' },
      { skill: 'attack' },
    ],
    { dark: 1.2, cut: 1, piercing: 1, smash: 0.3, light: -0.6 },
  ),

  // The Spire (81 to 100): light, void and arcane
  monster(
    'spire_seraph',
    'Spire Seraph',
    'caster',
    'smash',
    ['smite'],
    [{ skill: 'smite', order: 'lowest_hp' }],
    { light: 1.3, electric: 0.7, dark: -0.8, earth: -0.2 },
  ),
  monster(
    'void_stalker',
    'Void Stalker',
    'skirmisher',
    'piercing',
    ['stab', 'quick_cut', 'vanish_strike'],
    [
      { skill: 'vanish_strike', when: { enemyAdjacent: true } },
      { skill: 'quick_cut' },
      { skill: 'stab', order: 'lowest_hp' },
    ],
    { dark: 1, piercing: 0.4, light: -0.6, electric: -0.2 },
  ),
  monster(
    'arcane_construct',
    'Arcane Construct',
    'tank',
    'smash',
    ['attack', 'crushing_blow'],
    [{ skill: 'crushing_blow' }, { skill: 'attack' }],
    {
      cut: 1,
      piercing: 1,
      smash: 0.9,
      fire: 0.5,
      water: 0.5,
      electric: 0.5,
      earth: 0.5,
      dark: -0.4,
    },
  ),
  monster(
    'void_lord',
    'Void Lord',
    'boss',
    'smash',
    ['shadow_bolt', 'chain_lightning', 'crushing_blow', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'chain_lightning', order: 'crowded' },
      { skill: 'crushing_blow', when: { enemyAdjacent: true } },
      { skill: 'shadow_bolt' },
    ],
    { dark: 1.4, electric: 0.8, cut: 0.6, piercing: 0.6, smash: 0.6, light: -0.6 },
  ),
  monster(
    'the_eternal',
    'The Eternal',
    'boss',
    'smash',
    ['attack', 'crushing_blow', 'stun_bash', 'smite', 'shadow_bolt', 'big_heal', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'big_heal', order: 'lowest_hp_pct', filter: { hpBelowPct: 30 } },
      { skill: 'stun_bash' },
      { skill: 'shadow_bolt', order: 'lowest_hp' },
      { skill: 'smite', order: 'crowded' },
      { skill: 'crushing_blow' },
      { skill: 'attack' },
    ],
    {
      dark: 0.9,
      light: 0.9,
      fire: 0.6,
      water: 0.6,
      electric: 0.6,
      earth: 0.6,
      cut: 0.7,
      piercing: 0.7,
      smash: 0.7,
    },
  ),

  // Northern Woods (36 to 45): earth, wild beasts and old trees
  monster(
    'dire_wolf',
    'Dire Wolf',
    'skirmisher',
    'piercing',
    ['attack'],
    [{ skill: 'attack', order: 'lowest_hp' }],
    {
      piercing: 0.3,
      cut: 0.1,
      earth: 0.3,
      fire: -0.5,
    },
  ),
  monster(
    'treant',
    'Treant',
    'tank',
    'smash',
    ['attack', 'crushing_blow'],
    [{ skill: 'crushing_blow' }, { skill: 'attack' }],
    { earth: 1, water: 0.6, smash: 0.6, piercing: 0.4, cut: 0.2, fire: -0.9 },
  ),
  monster(
    'forest_stalker',
    'Forest Stalker',
    'archer',
    'piercing',
    ['shoot', 'volley', 'backstep_shot'],
    [
      { skill: 'backstep_shot', when: { enemyAdjacent: true } },
      { skill: 'volley', order: 'crowded' },
      { skill: 'shoot', order: 'lowest_hp' },
    ],
    { earth: 0.7, piercing: 0.4, fire: -0.4 },
  ),
  monster(
    'elder_treant',
    'Elder Treant',
    'boss',
    'smash',
    ['attack', 'crushing_blow', 'stone_spike', 'heal', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'heal', order: 'lowest_hp_pct', filter: { hpBelowPct: 40 } },
      { skill: 'stone_spike', order: 'crowded' },
      { skill: 'crushing_blow' },
      { skill: 'attack' },
    ],
    { earth: 1.2, water: 0.7, smash: 0.7, piercing: 0.5, cut: 0.3, fire: -0.8 },
  ),

  // Western Highlands (46 to 55): stone, wind and lightning
  monster(
    'stone_gargoyle',
    'Stone Gargoyle',
    'knight',
    'smash',
    ['attack', 'power_strike', 'whirlwind'],
    [
      { skill: 'whirlwind', when: { enemiesAtLeast: 2 } },
      { skill: 'power_strike' },
      { skill: 'attack' },
    ],
    { smash: 0.8, cut: 0.8, piercing: 0.8, earth: 0.8, electric: -0.3, water: -0.2 },
  ),
  monster(
    'rock_golem',
    'Rock Golem',
    'tank',
    'smash',
    ['attack', 'crushing_blow'],
    [{ skill: 'crushing_blow' }, { skill: 'attack' }],
    { earth: 1.2, smash: 0.9, cut: 0.7, piercing: 0.7, water: -0.3, electric: -0.2 },
  ),
  monster(
    'storm_caller',
    'Storm Caller',
    'caster',
    'smash',
    ['staff_bolt'],
    [{ skill: 'staff_bolt', order: 'lowest_hp' }],
    { electric: 1.3, air: 1, light: 0.4, earth: -0.6, water: -0.2 },
  ),
  monster(
    'ancient_guardian',
    'Ancient Guardian',
    'boss',
    'smash',
    ['attack', 'crushing_blow', 'stun_bash', 'stone_spike', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'stun_bash' },
      { skill: 'stone_spike', order: 'crowded' },
      { skill: 'crushing_blow' },
      { skill: 'attack' },
    ],
    { earth: 1.3, smash: 0.9, cut: 0.8, piercing: 0.8, electric: -0.3 },
  ),

  // Sand Wastes (66 to 75): sand, blades and dry magic
  monster(
    'dust_mage',
    'Dust Mage',
    'caster',
    'smash',
    ['staff_bolt'],
    [{ skill: 'staff_bolt', order: 'lowest_hp' }],
    { earth: 0.9, fire: 0.5, water: -0.8, electric: 0.2 },
  ),
  monster(
    'sand_warden',
    'Sand Warden',
    'boss',
    'cut',
    ['attack', 'whirlwind', 'power_strike', 'stun_bash', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'stun_bash' },
      { skill: 'whirlwind', when: { enemiesAtLeast: 2 } },
      { skill: 'power_strike' },
      { skill: 'attack' },
    ],
    { earth: 1, cut: 0.8, piercing: 0.7, smash: 0.5, fire: 0.6, water: -0.6 },
  ),

  // Ashen Volcano (86 to 100): fire and molten stone
  monster(
    'magma_hound',
    'Magma Hound',
    'skirmisher',
    'cut',
    ['attack'],
    [{ skill: 'attack', order: 'lowest_hp' }],
    {
      fire: 1.2,
      cut: 0.3,
      earth: 0.4,
      water: -0.8,
    },
  ),
  monster(
    'cinder_knight',
    'Cinder Knight',
    'knight',
    'cut',
    ['attack', 'power_strike', 'whirlwind', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'whirlwind', when: { enemiesAtLeast: 2 } },
      { skill: 'power_strike' },
      { skill: 'attack' },
    ],
    { fire: 1.2, cut: 0.9, piercing: 0.8, smash: 0.5, water: -0.7 },
  ),
  monster(
    'dragon_wyrm',
    'Dragon Wyrm',
    'boss',
    'cut',
    ['attack', 'crushing_blow', 'stun_bash', 'fireball', 'big_heal', 'war_cry'],
    [
      { skill: 'war_cry', when: { selfManaAbovePct: 30 } },
      { skill: 'big_heal', order: 'lowest_hp_pct', filter: { hpBelowPct: 30 } },
      { skill: 'stun_bash' },
      { skill: 'fireball', order: 'crowded' },
      { skill: 'crushing_blow', when: { enemyAdjacent: true } },
      { skill: 'attack' },
    ],
    {
      fire: 1.5,
      earth: 0.8,
      cut: 0.9,
      piercing: 0.9,
      smash: 0.8,
      electric: 0.4,
      water: -0.4,
    },
  ),
];
for (const t of HIGH) MONSTERS[t.id] = t;

/**
 * The huge monsters: they take 2 by 2 tiles. Most trample and cannot be moved; the slow or throned
 * ones cannot be moved but do not trample, and the Void Lord floats, so heroes can push it.
 */
const HUGE: Record<string, { size: number; statuses: StatusDef[] }> = {
  goblin_king: { size: 2, statuses: [TRAMPLE, IMMOBILE] },
  elder_treant: { size: 2, statuses: [TRAMPLE, IMMOBILE] },
  frost_giant: { size: 2, statuses: [TRAMPLE, IMMOBILE] },
  dragon_wyrm: { size: 2, statuses: [TRAMPLE, IMMOBILE] },
  ancient_guardian: { size: 2, statuses: [IMMOBILE] },
  the_eternal: { size: 2, statuses: [IMMOBILE] },
  void_lord: { size: 2, statuses: [] },
};
for (const [id, h] of Object.entries(HUGE)) {
  const t = MONSTERS[id];
  if (!t) throw new Error(`Unknown huge monster ${id}`);
  t.size = h.size;
  if (h.statuses.length > 0) t.statuses = h.statuses;
}

/**
 * Global difficulty knob for monsters, tuned with `pnpm --filter @game/world balance:levels`. It
 * rises a little with level because characters gain more from gear, class skills and skills than the
 * plain attribute growth of monsters does; the curve flattens near level 100.
 */
export const MONSTER_POWER = 1.5;
/**
 * Heroes start with 1 in every attribute: the first monsters are eased to match, fully at level 1 and
 * not at all from level 12 on.
 */
export const EARLY_EASE = 0.25;
const early = (level: number): number => 1 - EARLY_EASE * Math.max(0, (12 - level) / 11);

/** 0 at `from`, 1 at `to`, straight between. */
const ramp = (level: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (level - from) / (to - from)));
/**
 * Past the first levels heroes have more skills to use, and late heroes their top-row ones: monsters
 * gain MID_BOOST from level 10 to 20 and LATE_BOOST more from level 60 to 80.
 */
export const MID_BOOST = 0.22;
export const LATE_BOOST = 0.3;
const late = (level: number): number =>
  1 + MID_BOOST * ramp(level, 10, 20) + LATE_BOOST * ramp(level, 60, 80);

export const monsterPower = (level: number): number =>
  (MONSTER_POWER + -0.35 * (1 - Math.exp(-level / 25))) * early(level) * late(level);

export function monsterAttributes(t: MonsterTemplate, level: number): Attributes {
  const at = (k: keyof Attributes) =>
    Math.max(1, Math.round((t.base[k] + t.growth[k] * level) * monsterPower(level)));
  return { str: at('str'), dex: at('dex'), int: at('int'), vit: at('vit'), energy: at('energy') };
}

export function monsterUnit(t: MonsterTemplate, id: string, level: number): UnitDef {
  // Its plain attack, always ready, goes last (skills cool down after every use).
  const plain = fallbackAttack(t.skills);
  const skills = t.skills.includes(plain) ? t.skills : [...t.skills, plain];
  // Its own rows (monster-ai.ts); the older skill list only for one that has none.
  const own = MONSTER_AI[t.id];
  const rules = t.ai.some((r) => r.skill === plain) ? t.ai : [...t.ai, { skill: plain }];
  const rows = own ?? upgradeAi(rules);
  return {
    id,
    name: t.name,
    team: 'enemy',
    level,
    attributes: monsterAttributes(t, level),
    move: t.move,
    skills,
    ai: rows,
    sprite: t.sprite,
    weapon: weaponRange(level, t.weapon),
    weaponKind: naturalKind(t),
    resist: armorResist(t.armor ?? {}, level),
    ...(t.size && t.size > 1 ? { size: t.size } : {}),
    ...(t.statuses?.length ? { statuses: t.statuses } : {}),
    ...((t.power ?? MONSTER_POWER_TUNING[t.id]) !== undefined
      ? { power: t.power ?? MONSTER_POWER_TUNING[t.id] }
      : {}),
  };
}
