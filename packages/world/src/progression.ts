import {
  armorPoints,
  deriveHero,
  HERO,
  type AIRule,
  type Attributes,
  type DamageType,
  type Derived,
  type ExtraDamage,
  type HeroBonus,
  type ItemEffect,
  type Resistances,
  type WeaponDef,
  type WeaponKind,
} from '@game/engine';
import { starterGear } from './loot.ts';
import { autoEquip, startSkills } from './learning.ts';
import { CLASS_START_SKILLS } from './skill-tree.ts';
import type { ClassDef, ClassId, Item, Member, MemberTemplate } from './types.ts';

export const MAX_LEVEL = 100;

/**
 * XP needed to go from `level` to `level + 1`. Sized as a number of average fights of four
 * monsters each: 2.5 at level 1 growing to ~51 near level 100, about 2,700 fights in total.
 * At the ~2 fights per hour the pace gives in the wild, that is ~56 days of constant play, so
 * players who optimise (dungeon rewards, efficient zones) can reach 100 in about 45.
 * Placeholder: retune with the balance tools once more zones and the loop's pace are real.
 */
export function xpToNext(level: number): number {
  const fights = 2 + 0.5 * level;
  return Math.round(fights * 4 * monsterXp(level));
}

/** XP value of one monster of the given level. */
export function monsterXp(level: number): number {
  return 20 + 4 * level;
}

export function monsterGold(level: number): number {
  return 3 + level;
}

/** What a hero's level has given so far: health, and flat physical and magical damage. */
export function levelGains(level: number): { health: number; physical: number; magical: number } {
  return {
    health: (level - 1) * HERO.hpPerLevel,
    physical: (level - 1) * HERO.physicalPerLevel,
    magical: (level - 1) * HERO.magicalPerLevel,
  };
}

/** Every attribute of every hero starts here, and a hero can place points up to MAX_ATTRIBUTE. */
export const BASE_ATTRIBUTE = 10;
export const MAX_ATTRIBUTE = 100;

const warriorAi: AIRule[] = [
  { skill: 'defensive_stance', when: { selfManaAbovePct: 20 } },
  { skill: 'sword_slash' },
  { skill: 'attack' },
];

/**
 * Turns armor shares (1 = a full set at that level, negative = a weakness) into resistance points.
 * Monsters use it; characters get theirs from the armor they wear.
 */
export function armorResist(
  shares: Partial<Record<DamageType, number>>,
  level: number,
): Resistances {
  return Object.fromEntries(
    Object.entries(shares).map(([type, share]) => [type, Math.round(armorPoints(level) * share)]),
  );
}

export const CLASSES: Record<ClassId, ClassDef> = {
  warrior: {
    id: 'warrior',
    name: 'Warrior',
    skills: ['attack', ...CLASS_START_SKILLS.warrior!],
    ai: warriorAi,
    pointOrder: ['str', 'vit', 'str', 'vit', 'dex'],
    kit: ['Rusty Sword', 'Wooden Shield', 'Leather Cap', 'Iron Mail', 'Worn Boots'],
  },
  mage: {
    id: 'mage',
    name: 'Mage',
    skills: ['attack', ...CLASS_START_SKILLS.mage!],
    ai: [{ skill: 'frost_shard', order: 'lowest_hp' }, { skill: 'ember' }, { skill: 'staff_bolt' }],
    pointOrder: ['int', 'int', 'energy', 'vit'],
    kit: ['Gnarled Staff', 'Cloth Hood', 'Cloth Robe'],
  },
  priest: {
    id: 'priest',
    name: 'Priest',
    skills: ['attack', ...CLASS_START_SKILLS.priest!],
    ai: [
      { skill: 'heal', order: 'lowest_hp_pct', filter: { hpBelowPct: 60 } },
      { skill: 'smite' },
      { skill: 'blunt_strike' },
    ],
    pointOrder: ['energy', 'energy', 'int', 'vit'],
    kit: ['Oak Mace', 'Spell Tome', 'Cloth Hood', 'Cloth Robe'],
  },
  barbarian: {
    id: 'barbarian',
    name: 'Barbarian',
    skills: ['attack', ...CLASS_START_SKILLS.barbarian!],
    ai: [{ skill: 'axe_slash' }, { skill: 'attack' }],
    pointOrder: ['str', 'str', 'vit', 'dex'],
    kit: ['Great Axe', 'Leather Cap', 'Padded Vest', 'Worn Boots'],
  },
  paladin: {
    id: 'paladin',
    name: 'Paladin',
    skills: ['attack', ...CLASS_START_SKILLS.paladin!],
    ai: [
      { skill: 'lay_on_hands', order: 'lowest_hp_pct', filter: { hpBelowPct: 50 } },
      { skill: 'righteous_strike' },
      { skill: 'attack' },
    ],
    pointOrder: ['str', 'vit', 'energy', 'vit'],
    kit: ['War Hammer', 'Leather Cap', 'Iron Mail', 'Worn Boots'],
  },
  warlock: {
    id: 'warlock',
    name: 'Warlock',
    skills: ['attack', ...CLASS_START_SKILLS.warlock!],
    ai: [{ skill: 'summon_imp' }, { skill: 'shadow_bolt' }, { skill: 'attack' }],
    pointOrder: ['int', 'int', 'vit', 'energy'],
    kit: ['Gnarled Staff', 'Cloth Hood', 'Cloth Robe'],
  },
  necromancer: {
    id: 'necromancer',
    name: 'Necromancer',
    skills: ['attack', ...CLASS_START_SKILLS.necromancer!],
    ai: [{ skill: 'summon_skeleton' }, { skill: 'attack' }],
    pointOrder: ['int', 'energy', 'int', 'vit'],
    kit: ['Gnarled Staff', 'Cloth Hood', 'Cloth Robe'],
  },
  shaman: {
    id: 'shaman',
    name: 'Shaman',
    skills: ['attack', ...CLASS_START_SKILLS.shaman!],
    ai: [{ skill: 'spirit_flame', order: 'lowest_hp' }, { skill: 'storm_bolt' }, { skill: 'gust' }],
    pointOrder: ['int', 'energy', 'int', 'vit'],
    kit: ['Gnarled Staff', 'Cloth Hood', 'Padded Vest'],
  },
  druid: {
    id: 'druid',
    name: 'Druid',
    skills: ['attack', ...CLASS_START_SKILLS.druid!],
    ai: [
      { skill: 'poison_dart', order: 'highest_hp', filter: { lacksStatus: 'poison' } },
      { skill: 'attack' },
    ],
    pointOrder: ['int', 'vit', 'energy', 'int'],
    kit: ['Gnarled Staff', 'Leather Cap', 'Padded Vest'],
  },
  ranger: {
    id: 'ranger',
    name: 'Ranger',
    skills: ['attack', ...CLASS_START_SKILLS.ranger!],
    ai: [{ skill: 'ricochet_arrow' }, { skill: 'attack' }],
    pointOrder: ['dex', 'dex', 'str', 'vit'],
    kit: ['Short Bow', 'Leather Cap', 'Padded Vest', 'Worn Boots'],
  },
  rogue: {
    id: 'rogue',
    name: 'Rogue',
    skills: ['attack', ...CLASS_START_SKILLS.rogue!],
    ai: [
      { skill: 'dash', when: { enemyAdjacent: false } },
      { skill: 'dagger_slash' },
      { skill: 'attack' },
    ],
    pointOrder: ['dex', 'dex', 'vit', 'str'],
    kit: ['Iron Dagger', 'Leather Cap', 'Padded Vest', 'Worn Boots'],
  },
};

export const ATTRS: ReadonlyArray<keyof Attributes> = ['str', 'dex', 'int', 'vit', 'energy'];
export const zeroAttrs = (): Attributes => ({ str: 0, dex: 0, int: 0, vit: 0, energy: 0 });

/** What a member's attributes are made of, for display and for the totals the engine uses. */
export type MemberLike = Pick<Member, 'race' | 'cls'> &
  Partial<Pick<Member, 'alloc' | 'equipment'>>;

export function memberBreakdown(m: MemberLike, _level: number) {
  const base = zeroAttrs();
  const alloc = zeroAttrs();
  const gear = zeroAttrs();
  const total = zeroAttrs();
  const worn = Object.values(m.equipment ?? {});
  for (const k of ATTRS) {
    base[k] = BASE_ATTRIBUTE;
    alloc[k] = m.alloc?.[k] ?? 0;
    gear[k] = worn.reduce((s, it) => s + (it?.bonuses?.[k] ?? 0), 0);
    total[k] = Math.max(1, base[k] + alloc[k] + gear[k]);
  }
  return { base, alloc, gear, total };
}

/** What a member's worn gear does in combat: weapon, extra damage and summed resistances. */
export function memberGear(m: Pick<Member, 'equipment'>): {
  weapon: WeaponDef | undefined;
  kind: WeaponKind | undefined;
  extra: ExtraDamage[];
  resist: Resistances;
  /** The special effects of everything worn. */
  effects: ItemEffect[];
  /** The off-hand weapon, when the member dual wields (one-handed weapons in both hands). */
  offWeapon: WeaponDef | undefined;
  offKind: WeaponKind | undefined;
  /** Flat bonuses from the gear (mana, evasion, critical chance, initiative, accuracy, move). */
  bonus: HeroBonus;
} {
  const weapon = m.equipment.weapon;
  const off = m.equipment.offhand;
  const dual = !!off?.weapon && off.hands === 1 && weapon?.hands === 1;
  const resist: Record<string, number> = {};
  for (const it of Object.values(m.equipment)) {
    for (const [type, pts] of Object.entries(it?.resist ?? {})) {
      resist[type] = (resist[type] ?? 0) + pts;
    }
  }
  const bonus: Record<string, number> = {};
  for (const it of Object.values(m.equipment)) {
    for (const [k, v] of Object.entries(it?.stats ?? {})) bonus[k] = (bonus[k] ?? 0) + (v ?? 0);
  }
  return {
    bonus,
    weapon: weapon?.weapon,
    kind: weapon?.kind,
    extra: weapon?.extra ?? [],
    resist,
    effects: Object.values(m.equipment).flatMap((it) => (it?.effect ? [it.effect] : [])),
    offWeapon: dual ? off!.weapon : undefined,
    offKind: dual ? off!.kind : undefined,
  };
}

/** Attribute requirements of `item` that `m` does not meet (counting base and spent points only). */
export function unmetRequirements(
  m: MemberLike,
  level: number,
  item: Pick<Item, 'requires'>,
): Array<{ attr: keyof Attributes; need: number; have: number }> {
  const { base, alloc } = memberBreakdown({ ...m, equipment: {} }, level);
  const out: Array<{ attr: keyof Attributes; need: number; have: number }> = [];
  for (const k of ATTRS) {
    const need = item.requires?.[k] ?? 0;
    const have = base[k] + alloc[k];
    if (need > have) out.push({ attr: k, need, have });
  }
  return out;
}

export function memberAttributes(m: MemberLike, level: number): Attributes {
  return memberBreakdown(m, level).total;
}

export function memberDerived(m: MemberLike, level: number): Derived {
  return deriveHero(
    memberAttributes(m, level),
    level,
    memberGear({ equipment: m.equipment ?? {} }).bonus,
  );
}

export function createMember(index: number, t: MemberTemplate, level = 1): Member {
  const cls = CLASSES[t.cls];
  const m: Member = {
    id: `m${index + 1}`,
    name: t.name,
    race: t.race,
    cls: t.cls,
    hp: 0,
    mana: 0,
    alive: true,
    equipment: {},
    bag: [],
    gold: 0,
    alloc: zeroAttrs(),
    points: 0,
    autoAlloc: true,
    skills: [...cls.skills],
    skillLevels: {},
    skillXp: {},
    equipped: [],
    ai: structuredClone(cls.ai),
  };
  startSkills(m, level);
  autoEquip(m, level);
  m.equipment = starterGear(cls.kit, m.id, level);
  m.attrModel = 2;
  // One point per level gained so far.
  grantPoints(m, level - 1);
  const d = memberDerived(m, level);
  m.hp = d.maxHp;
  m.mana = d.maxMana;
  return m;
}

/** Fills in fields older saves do not have, so new features never break an existing party. */
export function normalizeMember(m: Member, level = 1): Member {
  const cls = CLASSES[m.cls];
  m.equipment ??= {};
  m.bag ??= [];
  m.gold ??= 0;
  m.alloc ??= zeroAttrs();
  m.points ??= 0;
  m.autoAlloc ??= true;
  m.skills ??= [...cls.skills];
  m.skillLevels ??= {};
  m.skillXp ??= {};
  m.equipped ??= [];
  m.ai ??= structuredClone(cls.ai);
  // A member saved before the attribute rules of today: attributes go back to 10 and the points
  // the level earns (one per level) are theirs to place again.
  if (m.attrModel !== 2) {
    m.alloc = zeroAttrs();
    m.points = 0;
    m.attrModel = 2;
    grantPoints(m, level - 1);
  }
  // A member saved before skill levels: every learned skill of the tree is at level 1.
  if (Object.keys(m.skillLevels).length === 0) startSkills(m, 1);
  return m;
}

export function spentPoints(m: Pick<Member, 'alloc'>): number {
  return ATTRS.reduce((s, k) => s + m.alloc[k], 0);
}

/** Gives a member `n` new points and, if they auto-spend, puts them in the class pattern. */
export function grantPoints(m: Member, n: number): void {
  m.points += n;
  if (!m.autoAlloc) return;
  const order = CLASSES[m.cls].pointOrder;
  while (m.points > 0) {
    const open = order.filter((k) => BASE_ATTRIBUTE + m.alloc[k] < MAX_ATTRIBUTE);
    const pool =
      open.length > 0 ? open : ATTRS.filter((k) => BASE_ATTRIBUTE + m.alloc[k] < MAX_ATTRIBUTE);
    // Everything is at the cap: the rest stay unspent.
    if (pool.length === 0) break;
    const k = pool[spentPoints(m) % pool.length]!;
    m.alloc[k] += 1;
    m.points -= 1;
  }
}

/** Adds XP and returns how many levels were gained. Mutates `p`. */
export function addXp(p: { level: number; xp: number }, amount: number): number {
  let gained = 0;
  p.xp += Math.max(0, Math.round(amount));
  while (p.level < MAX_LEVEL && p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    p.level += 1;
    gained += 1;
  }
  if (p.level >= MAX_LEVEL) p.xp = 0;
  return gained;
}
