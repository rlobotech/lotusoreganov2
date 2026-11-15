import type {
  AttrName,
  Attributes,
  DamageType,
  Derived,
  HeroBonus,
  SkillDef,
  UnitDef,
  WeaponDef,
  WeaponKind,
} from './types.ts';

/**
 * Every number that changes with level lives here, so the level 1 to 100 curve is tuned in one
 * place. Targets (checked by tests): about 50 HP at level 1 and 5,000 to 10,000 at level 100.
 */
export const SCALING = {
  /** maxHp = (hpBase + hpPerVit * vit) * hpMult(level). */
  hpBase: 18,
  hpPerVit: 3.5,
  hpPerLevel: 0.13,
  /** Base value of a spell (and of a weapon of average quality) at level 1, and its growth. */
  spellBase: 6,
  weaponBase: 7,
  damagePerLevel: 0.5,
  /** Each point of a skill's attribute adds this much damage (2%). */
  attrBonus: 0.02,
  /** Weapons and spells roll within this share of their base value. */
  rollSpread: 0.15,
  /** Mana costs grow with level by this much per level. */
  manaCostPerLevel: 0.1,
  critMultiplier: 1.5,
  /** The off-hand weapon's strike is this share of a full hit. */
  offhandMultiplier: 0.7,
  /** A hit from hiding is this much stronger. */
  ambushMultiplier: 1.5,
  /** A hit on a frozen unit breaks the freeze and does this much more. */
  shatterMultiplier: 1.5,
  /** Fire on a poison cloud: the blast is this many times the igniter's spell base. */
  explosionMultiplier: 2,
  /** Resistance: points / (points + resistBase + resistPerLevel * level), capped. */
  resistBase: 30,
  resistPerLevel: 12,
  resistCap: 0.75,
  /** Hit chance when accuracy equals evasion, and its bounds (percent). */
  hitEven: 85,
  hitMin: 5,
  hitMax: 95,
} as const;

/** The hero model: the same fixed numbers for every hero, with percent bonuses from attributes. */
export const HERO = {
  baseHp: 100,
  baseMana: 100,
  /** Percent chance to dodge, and to land a critical hit. */
  evasion: 5,
  crit: 5,
  move: 3,
  initiative: 10,
  /** Every level above 1 gives a hero this much health, this much flat physical damage (added to a weapon hit) and this much flat magical damage (added to a spell's base). */
  hpPerLevel: 20,
  physicalPerLevel: 1,
  magicalPerLevel: 1,
  /** Each attribute point adds this share (1%) to health or damage. */
  perPoint: 0.01,
  /** Every round a hero regenerates this share (4%) of its max mana, plus 0.5% per Energy point. */
  baseRegen: 0.04,
  energyRegen: 0.005,
} as const;

export const hpMult = (level: number): number => 1 + (level - 1) * SCALING.hpPerLevel;
export const damageMult = (level: number): number => 1 + (level - 1) * SCALING.damagePerLevel;

/** The base value of a spell at `level`, before power, attribute bonus and rolls. */
export const spellBase = (level: number): number => SCALING.spellBase * damageMult(level);

/** The damage range of an average weapon at `level`; `quality` scales it (1 = average). */
export function weaponRange(level: number, type: DamageType, quality = 1): WeaponDef {
  const avg = SCALING.weaponBase * damageMult(level) * quality;
  return {
    type,
    min: Math.max(1, Math.round(avg * (1 - SCALING.rollSpread))),
    max: Math.max(1, Math.round(avg * (1 + SCALING.rollSpread))),
  };
}

/** Damage multiplier of an attribute value (1 + 2% per point). */
export const attrMult = (value: number): number => 1 + value * SCALING.attrBonus;

export const manaCostMult = (level: number): number => 1 + (level - 1) * SCALING.manaCostPerLevel;

/** Resistance points to a share of damage taken off, from -1 (double damage) to the cap. */
export function resistPct(points: number, level: number): number {
  const k = SCALING.resistBase + SCALING.resistPerLevel * level;
  const share = Math.abs(points) / (Math.abs(points) + k);
  return points >= 0 ? Math.min(SCALING.resistCap, share) : -Math.min(1, share);
}

/** Resistance points a full set of armor gives against one type at `level` (the gear curve). */
export const armorPoints = (level: number): number => 6 * level + 10;

/** Chance (percent) that an attack with `accuracy` hits a target with `evasion`. */
export function hitChance(accuracy: number, evasion: number): number {
  const total = accuracy + evasion;
  const edge = total > 0 ? (100 * (accuracy - evasion)) / total : 0;
  return Math.min(SCALING.hitMax, Math.max(SCALING.hitMin, SCALING.hitEven + edge));
}

/** Attributes and level to derived stats (the older model, still used by monsters and summons). */
export function derive(a: Attributes, level: number, move: number): Derived {
  return {
    maxHp: Math.round((SCALING.hpBase + SCALING.hpPerVit * a.vit) * hpMult(level)),
    // Monsters and summons have no mana: their skills are paced by cooldowns alone.
    maxMana: 0,
    move,
    speed: 10 + a.dex,
    accuracy: 10 + a.dex * 2 + level * 3,
    evasion: 10 + a.dex * 1.5 + level * 3,
    crit: Math.min(50, 5 + a.dex * 0.1),
    manaRegen: 0,
  };
}

/**
 * The hero model. Health is 100 scaled by level and by 1% per point of Vitality; mana is 100 plus
 * gear and regenerates 0.5% of itself per round per point of Energy; evasion, critical chance, move
 * and initiative are fixed (gear adds to them); `accuracy` is a bonus in percent (0 by default).
 */
export function deriveHero(a: Attributes, level: number, bonus: HeroBonus = {}): Derived {
  const maxMana = HERO.baseMana + (bonus.mana ?? 0);
  return {
    maxHp: Math.round((HERO.baseHp + (level - 1) * HERO.hpPerLevel) * (1 + a.vit * HERO.perPoint)),
    maxMana,
    move: HERO.move + (bonus.move ?? 0),
    speed: HERO.initiative + (bonus.initiative ?? 0),
    accuracy: bonus.accuracy ?? 0,
    evasion: HERO.evasion + (bonus.evasion ?? 0),
    crit: Math.min(100, HERO.crit + (bonus.crit ?? 0)),
    manaRegen: Math.round(
      maxMana *
        (HERO.baseRegen + HERO.energyRegen * a.energy) *
        (1 + (bonus.manaRegenPct ?? 0) / 100),
    ),
  };
}

/** The derived stats of a unit under the rules it follows. */
export function deriveUnit(def: UnitDef): Derived {
  if (def.model === 'hero') return deriveHero(def.attributes, def.level, def.bonus);
  const d = derive(def.attributes, def.level, def.move);
  return def.power === undefined
    ? d
    : { ...d, maxHp: Math.max(1, Math.round(d.maxHp * def.power)) };
}

/**
 * How strong a summon is (health and damage), a global knob tuned with the balance tools. Summons are
 * built with the older level multipliers, which outgrow the flat gains of heroes, so this falls a
 * little as levels rise.
 */
export const SUMMON_POWER = 0.4;
export const summonPower = (level: number): number =>
  SUMMON_POWER + -0.1 * (1 - Math.exp(-level / 25));

const STRENGTH_WEAPONS: WeaponKind[] = ['sword', 'axe', 'mace', 'hammer'];
const DEXTERITY_WEAPONS: WeaponKind[] = ['dagger', 'bow'];

/** The attribute behind a weapon kind (staffs are Intelligence), or nothing for no weapon. */
export function weaponAttr(kind: WeaponKind | undefined): AttrName | undefined {
  if (!kind) return undefined;
  if (STRENGTH_WEAPONS.includes(kind)) return 'str';
  if (DEXTERITY_WEAPONS.includes(kind)) return 'dex';
  return 'int';
}

type ScaledSkill = Pick<SkillDef, 'attr'> & Partial<Pick<SkillDef, 'source' | 'kind'>>;

/** Which attribute a skill's damage or healing scales with. Weapons: by kind; spells and heals: Intelligence. */
export function scalingAttr(def: Pick<UnitDef, 'weaponKind'>, skill: ScaledSkill): AttrName {
  if (skill.source === undefined) return skill.attr;
  if (skill.source === 'spell' || skill.kind === 'heal') return 'int';
  return weaponAttr(def.weaponKind) ?? skill.attr;
}

/** The damage (or healing) multiplier a caster's attributes give a skill: 1% a point for heroes, the older 2% for others. */
export function skillAttrMult(def: UnitDef, skill: ScaledSkill): number {
  if (def.model === 'hero') return 1 + def.attributes[scalingAttr(def, skill)] * HERO.perPoint;
  return attrMult(def.attributes[skill.attr]);
}

/** The flat physical damage a hero's level adds to every weapon hit (nothing for others). */
export const physicalFlat = (def: Pick<UnitDef, 'model' | 'level'>): number =>
  def.model === 'hero' ? (def.level - 1) * HERO.physicalPerLevel : 0;

/**
 * The base value of a unit's spell, healing and damage over time. A hero's is the level 1 value plus
 * a flat gain per level; for others it is the older level multiplier.
 */
export const unitSpellBase = (def: Pick<UnitDef, 'model' | 'level'>): number =>
  def.model === 'hero'
    ? SCALING.spellBase + (def.level - 1) * HERO.magicalPerLevel
    : spellBase(def.level);

/**
 * What one use of a skill deals or heals before resistances and critical hits: the range its roll
 * spans, for the character sheet. `strength` is the skill and class skill level power. Attacks of
 * the weapon use its damage plus the flat gain of the level; spells use the unit's spell base.
 */
export function skillOutput(
  def: UnitDef,
  skill: SkillDef,
  strength = 1,
): { min: number; max: number; type: DamageType | null; heal: boolean } | null {
  if (skill.kind !== 'damage' && skill.kind !== 'heal') return null;
  const k = (skill.power / 10) * strength * skillAttrMult(def, skill) * (def.power ?? 1);
  if (skill.kind === 'damage' && skill.source === 'weapon') {
    const w = def.weapon ?? weaponRange(def.level, 'smash');
    const flat = physicalFlat(def);
    return {
      min: Math.round((w.min + flat) * k),
      max: Math.round((w.max + flat) * k),
      type: skill.damageType ?? w.type,
      heal: false,
    };
  }
  const base = unitSpellBase(def);
  const spread = SCALING.rollSpread;
  return {
    min: Math.max(1, Math.round(base * (1 - spread) * k)),
    max: Math.max(1, Math.round(base * (1 + spread) * k)),
    type: skill.kind === 'heal' ? null : (skill.damageType ?? 'smash'),
    heal: skill.kind === 'heal',
  };
}
