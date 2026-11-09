import type { WeaponKind } from '@game/engine';
import type { ClassId } from './types.ts';

/**
 * The skill tree: one tree per class (the "Class Skill" system), and for every skill its home class,
 * what it needs and what raises its level. It is the data side of the rules in skill-levels.ts; the
 * combat definition of a skill (damage, range, cost) is a `SkillDef` with the same id. See
 * plans/plan_2026_11_09_16_40_class_skill_system.md for the design.
 */

/** The eleven classes: each one has its own skill tree. */
export const CLASS_IDS = [
  'warrior',
  'barbarian',
  'paladin',
  'priest',
  'mage',
  'warlock',
  'necromancer',
  'shaman',
  'druid',
  'ranger',
  'rogue',
] as const satisfies readonly ClassId[];

export const CLASS_NAMES: Record<ClassId, string> = {
  warrior: 'Warrior',
  barbarian: 'Barbarian',
  paladin: 'Paladin',
  priest: 'Priest',
  mage: 'Mage',
  warlock: 'Warlock',
  necromancer: 'Necromancer',
  shaman: 'Shaman',
  druid: 'Druid',
  ranger: 'Ranger',
  rogue: 'Rogue',
};

export const MAX_SKILL_LEVEL = 10;
/** A class skill level is the sum of its skills' levels, never more than this (10 skills x 10 levels). */
export const MAX_CLASS_SKILL_LEVEL = 100;
/** The hardest class skill level any skill asks for: everything can be learned by level 80. */
export const MAX_UNLOCK_CLASS_LEVEL = 80;

/** What raises a skill's level. */
export type Measure = 'damage' | 'healing' | 'uses';

/** What a skill needs before it can be learned. All parts must be met. */
export interface Requirements {
  charLevel?: number;
  /** Class skill levels, by class (the skill's own tree or another class's). */
  classes?: Partial<Record<ClassId, number>>;
  /** Other skills at a level or higher, from any tree. */
  skills?: Record<string, number>;
}

/**
 * What trains a passive mastery: damage with a kind of weapon, any elemental spell, damage a shield
 * stops, or the use of named skills (Demonology Mastery grows with the demon skills).
 */
export type MasteryTraining =
  | { by: 'weapon'; kinds: WeaponKind[]; hands?: 1 | 2; dual?: boolean }
  | { by: 'elemental' }
  | { by: 'shield' }
  | { by: 'skills'; ids: string[] };

export interface TreeNode {
  id: string;
  name: string;
  /** The class whose tree it is in, and whose class skill level gives it power. */
  home: ClassId;
  /** Skills that share a theme across classes (Slash) are separate nodes with the same family. */
  family?: string;
  requires: Requirements;
  measure: Measure;
  /** Masteries are passive: always on, no slot, trained by `trainedBy` and not by being cast. */
  passive?: boolean;
  trainedBy?: MasteryTraining;
  /** Cannot be learned by training, only from a book. */
  bookOnly?: boolean;
  /** Only a proposal until the user settles the name. */
  proposed?: boolean;
}

type Extra = Partial<Omit<TreeNode, 'id' | 'name' | 'home'>>;

function node(id: string, name: string, home: ClassId, extra: Extra = {}): TreeNode {
  return { id, name, home, requires: {}, measure: 'uses', ...extra };
}

/** A passive mastery that levels with damage (or damage stopped, for a shield). */
const weaponMastery = (
  id: string,
  name: string,
  home: ClassId,
  trainedBy: MasteryTraining,
): TreeNode => node(id, name, home, { passive: true, measure: 'damage', trainedBy });

/**
 * The thirty-two starting skills of the sheet. A node has the id of its combat skill (`SKILLS`):
 * the starters that already existed keep their old ids with the names of the sheet (`ember` is Fire
 * Bolt, `frost_shard` Ice Bolt, `staff_bolt` Lightning Bolt, `shadow_bolt` Void Bolt, `heal` Less
 * Heal, `smite` Holy Bolt). Nodes without a combat skill (the summons, Dash and the masteries) wait
 * for their engine feature.
 */
const STARTERS: TreeNode[] = [
  // Bow
  weaponMastery('bow_mastery', 'Bow Mastery', 'ranger', { by: 'weapon', kinds: ['bow'] }),
  node('ricochet_arrow', 'Ricochet Arrow', 'ranger', { measure: 'damage' }),
  // Air / Electric
  node('gust', 'Gust', 'shaman', { measure: 'damage' }),
  node('staff_bolt', 'Lightning Bolt', 'mage', { measure: 'damage' }),
  // Axe
  weaponMastery('axe_dual_wield_mastery', 'Axe Dual Wield Mastery', 'barbarian', {
    by: 'weapon',
    kinds: ['axe'],
    dual: true,
  }),
  weaponMastery('axe_two_handed_mastery', 'Axe Two Handed Mastery', 'barbarian', {
    by: 'weapon',
    kinds: ['axe'],
    hands: 2,
  }),
  node('axe_slash', 'Savage Chop', 'barbarian', { family: 'slash', measure: 'damage' }),
  // Fire
  node('ember', 'Fire Bolt', 'mage', { measure: 'damage' }),
  node('summon_imp', 'Summon Imp', 'warlock', {
    requires: { skills: { demonology_mastery: 1 } },
  }),
  // Sword
  weaponMastery('sword_one_hand_mastery', 'Sword One Hand Mastery', 'warrior', {
    by: 'weapon',
    kinds: ['sword'],
    hands: 1,
  }),
  weaponMastery('sword_two_handed_mastery', 'Sword Two Handed Mastery', 'warrior', {
    by: 'weapon',
    kinds: ['sword'],
    hands: 2,
  }),
  node('sword_slash', 'Slash', 'warrior', { family: 'slash', measure: 'damage' }),
  // Water
  node('frost_shard', 'Ice Bolt', 'mage', { measure: 'damage' }),
  node('rain', 'Rain', 'mage', { proposed: true }),
  // Staff
  node('staff_mastery', 'Arcane Focus', 'mage', {
    passive: true,
    trainedBy: { by: 'elemental' },
  }),
  node('staff_strike', 'Staff Strike', 'mage', { measure: 'damage', proposed: true }),
  // The other casters have a focus of their own: the same mastery, trained by any elemental spell.
  node('dark_focus', 'Dark Focus', 'warlock', { passive: true, trainedBy: { by: 'elemental' } }),
  node('death_focus', 'Death Focus', 'necromancer', {
    passive: true,
    trainedBy: { by: 'elemental' },
  }),
  node('spirit_focus', 'Spirit Focus', 'shaman', { passive: true, trainedBy: { by: 'elemental' } }),
  node('nature_focus', 'Nature Focus', 'druid', { passive: true, trainedBy: { by: 'elemental' } }),
  // The Shaman's own versions of the elemental bolts.
  node('spirit_flame', 'Spirit Flame', 'shaman', { measure: 'damage' }),
  node('storm_bolt', 'Storm Bolt', 'shaman', { measure: 'damage' }),
  // The Paladin's own mace skills (the Priest keeps the plain ones).
  weaponMastery('paladin_mace_mastery', 'Holy Mace Mastery', 'paladin', {
    by: 'weapon',
    kinds: ['mace', 'hammer'],
    hands: 1,
  }),
  node('righteous_strike', 'Righteous Strike', 'paladin', { measure: 'damage' }),
  node('lay_on_hands', 'Lay on Hands', 'paladin', { measure: 'healing' }),
  // Mace
  weaponMastery('mace_one_hand_mastery', 'Mace One Hand Mastery', 'priest', {
    by: 'weapon',
    kinds: ['mace', 'hammer'],
    hands: 1,
  }),
  weaponMastery('mace_two_handed_mastery', 'Mace Two Handed Mastery', 'paladin', {
    by: 'weapon',
    kinds: ['mace', 'hammer'],
    hands: 2,
  }),
  node('blunt_strike', 'Blunt Strike', 'priest', { measure: 'damage' }),
  // Light
  node('heal', 'Less Heal', 'priest', { measure: 'healing' }),
  node('smite', 'Holy Bolt', 'priest', { measure: 'damage' }),
  // Shield
  weaponMastery('shield_mastery', 'Shield Mastery', 'warrior', { by: 'shield' }),
  node('defensive_stance', 'Defensive Stance', 'warrior'),
  // Earth
  node('poison_dart', 'Poison Dart', 'druid', { measure: 'damage' }),
  node('fortify', 'Fortify', 'druid'),
  // Dagger
  weaponMastery('dagger_mastery', 'Dagger Mastery', 'rogue', { by: 'weapon', kinds: ['dagger'] }),
  node('dagger_slash', 'Nick', 'rogue', { family: 'slash', measure: 'damage' }),
  // Dark
  node('demonology_mastery', 'Demonology Mastery', 'warlock', {
    passive: true,
    trainedBy: { by: 'skills', ids: ['summon_imp'] },
  }),
  node('shadow_bolt', 'Void Bolt', 'warlock', { measure: 'damage' }),
  node('dash', 'Dash', 'rogue'),
  node('necromancy_mastery', 'Necromancy Mastery', 'necromancer', {
    passive: true,
    trainedBy: { by: 'skills', ids: ['summon_skeleton'] },
  }),
  node('summon_skeleton', 'Summon Skeleton', 'necromancer'),
];

/**
 * The skills the game had before the sheet, placed in the tree behind the starters. Their old school
 * levels (1 to 7) became school levels (0 to 30) and "used N times" became a skill level. The rest
 * of the tree comes batch by batch from the user.
 */
const EARLIER: TreeNode[] = [
  // Sword
  node('power_strike', 'Power Strike', 'warrior', {
    measure: 'damage',
    requires: { classes: { warrior: 6 }, skills: { sword_slash: 2 } },
  }),
  // Stand Firm needs Defensive Stance: a stance that plants the warrior so it cannot be moved by others.
  node('stand_firm', 'Stand Firm', 'warrior', { requires: { skills: { defensive_stance: 2 } } }),
  node('war_cry', 'War Cry', 'warrior', { requires: { classes: { warrior: 8 } } }),
  node('lunge', 'Lunge', 'warrior', {
    measure: 'damage',
    requires: { classes: { warrior: 15 }, skills: { power_strike: 2 } },
  }),
  node('whirlwind', 'Whirlwind', 'warrior', {
    measure: 'damage',
    requires: { classes: { warrior: 30 }, skills: { lunge: 3 } },
  }),
  // Axe
  node('axe_chop', 'Chop', 'barbarian', {
    measure: 'damage',
    requires: { skills: { axe_slash: 2 } },
  }),
  node('rend', 'Rend', 'barbarian', {
    measure: 'damage',
    requires: { classes: { barbarian: 10 }, skills: { axe_chop: 2 } },
  }),
  // Mace
  node('crushing_blow', 'Crushing Blow', 'paladin', {
    measure: 'damage',
    requires: { skills: { righteous_strike: 2 } },
  }),
  node('stun_bash', 'Stunning Bash', 'paladin', {
    measure: 'damage',
    requires: { classes: { paladin: 10 }, skills: { crushing_blow: 2 } },
  }),
  // Dagger
  node('stab', 'Stab', 'rogue', {
    measure: 'damage',
    requires: { skills: { dagger_slash: 2 } },
  }),
  node('quick_cut', 'Quick Cut', 'rogue', {
    measure: 'damage',
    requires: { classes: { rogue: 5 } },
  }),
  node('vanish_strike', 'Vanish Strike', 'rogue', {
    measure: 'damage',
    requires: { classes: { rogue: 10 }, skills: { stab: 2 } },
  }),
  node('throat_cut', 'Throat Cut', 'rogue', {
    measure: 'damage',
    requires: { classes: { rogue: 25 }, skills: { vanish_strike: 2 } },
  }),
  // Bow
  node('shoot', 'Shoot', 'ranger', {
    measure: 'damage',
    requires: { skills: { ricochet_arrow: 2 } },
  }),
  node('poison_arrow', 'Poison Arrow', 'ranger', {
    measure: 'damage',
    requires: { classes: { ranger: 5 } },
  }),
  node('backstep_shot', 'Backstep Shot', 'ranger', {
    measure: 'damage',
    requires: { classes: { ranger: 10 }, skills: { shoot: 2 } },
  }),
  node('volley', 'Volley', 'ranger', {
    measure: 'damage',
    requires: { classes: { ranger: 25 }, skills: { poison_arrow: 2 } },
  }),
  // Dagger and Dark: Shadow Step follows Dash (the example of the sheet; the name is still a proposal).
  node('shadow_step', 'Shadow Step', 'rogue', {
    proposed: true,
    requires: { classes: { rogue: 10 }, skills: { dash: 2 } },
  }),
  // Fire, Air / Electric, Earth, Light
  node('fireball', 'Fireball', 'mage', {
    measure: 'damage',
    requires: { classes: { mage: 10 }, skills: { ember: 2 } },
  }),
  node('chain_lightning', 'Chain Lightning', 'shaman', {
    measure: 'damage',
    bookOnly: true,
    requires: { classes: { shaman: 20 }, skills: { storm_bolt: 2 } },
  }),
  node('stone_spike', 'Stone Spike', 'druid', {
    measure: 'damage',
    requires: { classes: { druid: 5 } },
  }),
  node('big_heal', 'Greater Heal', 'priest', {
    measure: 'healing',
    requires: { classes: { priest: 15 }, skills: { heal: 2 } },
  }),
];

export const SKILL_TREE: Record<string, TreeNode> = Object.fromEntries(
  [...STARTERS, ...EARLIER].map((n) => [n.id, n]),
);

/** The thirty-two skills of the sheet's starter table. */
export const STARTER_IDS: string[] = STARTERS.map((n) => n.id);

/** The skills of a class's tree in catalogue order. */
export const skillsOfClass = (cls: ClassId, tree = SKILL_TREE): TreeNode[] =>
  Object.values(tree).filter((n) => n.home === cls);

/** Skills with no requirements: what a character can start with. */
export const startersOf = (cls: ClassId, tree = SKILL_TREE): TreeNode[] =>
  skillsOfClass(cls, tree).filter((n) => isStarter(n));

export const isStarter = (n: Pick<TreeNode, 'requires'>): boolean => {
  const r = n.requires;
  return (
    !r.charLevel && !Object.keys(r.classes ?? {}).length && !Object.keys(r.skills ?? {}).length
  );
};

/** The skills each class starts with, in the order of the sheet. Nothing is locked to a class. */
export const CLASS_START_SKILLS: Record<string, string[]> = {
  ranger: ['bow_mastery', 'ricochet_arrow'],
  warrior: [
    'sword_one_hand_mastery',
    'sword_two_handed_mastery',
    'sword_slash',
    'shield_mastery',
    'defensive_stance',
  ],
  barbarian: ['axe_dual_wield_mastery', 'axe_two_handed_mastery', 'axe_slash'],
  paladin: ['paladin_mace_mastery', 'mace_two_handed_mastery', 'righteous_strike', 'lay_on_hands'],
  priest: ['mace_one_hand_mastery', 'blunt_strike', 'heal', 'smite'],
  mage: ['staff_mastery', 'ember', 'frost_shard', 'staff_bolt'],
  warlock: ['dark_focus', 'demonology_mastery', 'summon_imp', 'shadow_bolt'],
  necromancer: ['death_focus', 'necromancy_mastery', 'summon_skeleton'],
  shaman: ['spirit_focus', 'spirit_flame', 'gust', 'storm_bolt'],
  druid: ['nature_focus', 'poison_dart', 'fortify'],
  rogue: ['dagger_mastery', 'dagger_slash', 'dash'],
};

/** What is wrong with a tree (empty when it follows the rules of the sheet). */
export function treeProblems(
  tree: Record<string, TreeNode> = SKILL_TREE,
  classStarts: Record<string, string[]> = CLASS_START_SKILLS,
): string[] {
  const out: string[] = [];
  const classes = new Set<string>(CLASS_IDS);
  for (const [key, n] of Object.entries(tree)) {
    if (key !== n.id) out.push(`${key}: the id is ${n.id}`);
    if (!/^[a-z0-9_]+$/.test(n.id)) out.push(`${n.id}: ids are lowercase with underscores`);
    if (!classes.has(n.home)) out.push(`${n.id}: unknown home class ${n.home}`);
    const r = n.requires;
    for (const [c, level] of Object.entries(r.classes ?? {})) {
      if (!classes.has(c)) out.push(`${n.id}: requires unknown class ${c}`);
      if (level > MAX_UNLOCK_CLASS_LEVEL) out.push(`${n.id}: ${c} level ${level} is over 80`);
    }
    for (const [id, level] of Object.entries(r.skills ?? {})) {
      if (!tree[id]) out.push(`${n.id}: requires unknown skill ${id}`);
      if (level < 1 || level > MAX_SKILL_LEVEL) out.push(`${n.id}: ${id} level ${level}`);
    }
    if ((r.charLevel ?? 0) > 82) out.push(`${n.id}: character level ${r.charLevel} is over 82`);
    if (n.passive && !n.trainedBy)
      out.push(`${n.id}: a passive skill needs something that trains it`);
    if (!n.passive && n.trainedBy) out.push(`${n.id}: only passive skills have a trainer`);
  }
  // A skill cannot (even indirectly) need itself.
  const visiting = new Set<string>();
  const done = new Set<string>();
  const visit = (id: string): boolean => {
    if (done.has(id)) return true;
    if (visiting.has(id)) return false;
    visiting.add(id);
    for (const dep of Object.keys(tree[id]?.requires.skills ?? {})) {
      if (tree[dep] && !visit(dep)) return false;
    }
    visiting.delete(id);
    done.add(id);
    return true;
  };
  for (const id of Object.keys(tree)) if (!visit(id)) out.push(`${id}: requirements loop`);
  for (const [cls, ids] of Object.entries(classStarts)) {
    for (const id of ids) {
      if (!tree[id]) out.push(`${cls}: starts with unknown skill ${id}`);
      else if (tree[id]!.home !== cls)
        out.push(`${cls}: ${id} is a skill of the ${tree[id]!.home}`);
      else if (
        !isStarter(tree[id]!) &&
        !Object.keys(tree[id]!.requires.skills ?? {}).every((d) => ids.includes(d))
      ) {
        out.push(`${cls}: ${id} needs skills the class does not start with`);
      }
    }
  }
  return out;
}
