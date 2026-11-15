import type { WeaponKind } from '@game/engine';
import type { ClassId } from './types.ts';

/**
 * The skill trees: one tree per class (the "Class Skill" system), and for every skill its home class,
 * where it sits, what it needs and what raises its level. It is the data side of the rules in
 * skill-levels.ts; the combat definition of a skill (damage, range, cost) is a `SkillDef` with the same
 * id. See plans/plan_2026_11_09_16_40_class_skill_system.md for the first design and
 * plans/plan_2026_11_11_13_00_spellbook_rebuild.md for the rows.
 *
 * A tree is drawn in rows of one to three skills (columns 0 to 2). Row 1 is class level 0 and is what
 * the class book teaches; every next row asks for 5 more class skill levels (row 2 is 5, row 3 is 10...).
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

/** Skills per row of a tree: one to three, in columns 0 to 2. */
export const MAX_PER_ROW = 3;
/** Every row asks for this many more class skill levels than the one above it. */
export const LEVELS_PER_ROW = 5;
/** The class skill level a row of the tree asks for (row 1 asks for none). */
export const rowLevel = (row: number): number => (row - 1) * LEVELS_PER_ROW;

/** What raises a skill's level. */
export type Measure = 'damage' | 'healing' | 'uses';

/** What a skill needs before it can be learned. All parts must be met. */
export interface Requirements {
  charLevel?: number;
  /** Class skill levels, by class (the skill's own tree, from its row, or another class's). */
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
  /** The row of the tree (1 to 17): row 1 comes with the class book, each next row asks 5 more class levels. */
  row: number;
  /** The column in its row, 0 to 2. */
  col: number;
  /** Skills that share a theme across classes (Slash) are separate nodes with the same family. */
  family?: string;
  requires: Requirements;
  measure: Measure;
  /** Masteries are passive: always on, no slot, trained by `trainedBy` and not by being cast. */
  passive?: boolean;
  trainedBy?: MasteryTraining;
  /** Only a proposal until the user settles the name. */
  proposed?: boolean;
}

type Extra = Partial<Omit<TreeNode, 'id' | 'name' | 'home' | 'row' | 'col'>>;

/**
 * A node. Below row 1 it asks for the class skill level of its row in its own tree, on top of whatever
 * the extra requirements say.
 */
function node(
  id: string,
  name: string,
  home: ClassId,
  row: number,
  col: number,
  extra: Extra = {},
): TreeNode {
  const requires: Requirements = { ...extra.requires };
  if (row > 1) requires.classes = { ...requires.classes, [home]: rowLevel(row) };
  return { measure: 'uses', ...extra, id, name, home, row, col, requires };
}

/** A passive mastery that levels with damage (or damage stopped, for a shield). */
const weaponMastery = (
  id: string,
  name: string,
  home: ClassId,
  row: number,
  col: number,
  trainedBy: MasteryTraining,
): TreeNode => node(id, name, home, row, col, { passive: true, measure: 'damage', trainedBy });

/** A caster's focus: the same mastery, trained by any elemental spell. */
const focus = (id: string, name: string, home: ClassId, row: number, col: number): TreeNode =>
  node(id, name, home, row, col, { passive: true, trainedBy: { by: 'elemental' } });

/**
 * The trees, class by class and row by row. A node has the id of its combat skill (`SKILLS`); the
 * summons, Dash and the masteries wait for their engine feature or are passive. A skill that needs
 * another skill of its tree is drawn with an arrow from it, so its place is chosen so that no arrows
 * cross and none runs through another skill (`treeProblems` checks it).
 */
const NODES: TreeNode[] = [
  // ---- Warrior ----
  weaponMastery('sword_one_hand_mastery', 'Sword One Hand Mastery', 'warrior', 1, 0, {
    by: 'weapon',
    kinds: ['sword'],
    hands: 1,
  }),
  weaponMastery('sword_two_handed_mastery', 'Sword Two Handed Mastery', 'warrior', 1, 1, {
    by: 'weapon',
    kinds: ['sword'],
    hands: 2,
  }),
  node('sword_slash', 'Slash', 'warrior', 1, 2, { family: 'slash', measure: 'damage' }),
  weaponMastery('shield_mastery', 'Shield Mastery', 'warrior', 2, 0, { by: 'shield' }),
  node('defensive_stance', 'Defensive Stance', 'warrior', 2, 1),
  node('war_cry', 'War Cry', 'warrior', 3, 0),
  node('stand_firm', 'Stand Firm', 'warrior', 3, 1, {
    requires: { skills: { defensive_stance: 2 } },
  }),
  node('power_strike', 'Power Strike', 'warrior', 3, 2, {
    measure: 'damage',
    requires: { skills: { sword_slash: 2 } },
  }),
  node('lunge', 'Lunge', 'warrior', 4, 2, {
    measure: 'damage',
    requires: { skills: { power_strike: 2 } },
  }),
  node('whirlwind', 'Whirlwind', 'warrior', 5, 2, {
    measure: 'damage',
    requires: { skills: { lunge: 3 } },
  }),

  // ---- Barbarian ----
  weaponMastery('axe_dual_wield_mastery', 'Axe Dual Wield Mastery', 'barbarian', 1, 0, {
    by: 'weapon',
    kinds: ['axe'],
    dual: true,
  }),
  weaponMastery('axe_two_handed_mastery', 'Axe Two Handed Mastery', 'barbarian', 1, 1, {
    by: 'weapon',
    kinds: ['axe'],
    hands: 2,
  }),
  node('axe_slash', 'Savage Chop', 'barbarian', 1, 2, { family: 'slash', measure: 'damage' }),
  node('axe_chop', 'Chop', 'barbarian', 2, 2, {
    measure: 'damage',
    requires: { skills: { axe_slash: 2 } },
  }),
  node('rend', 'Rend', 'barbarian', 3, 2, {
    measure: 'damage',
    requires: { skills: { axe_chop: 2 } },
  }),

  // ---- Paladin ----
  weaponMastery('paladin_mace_mastery', 'Holy Mace Mastery', 'paladin', 1, 0, {
    by: 'weapon',
    kinds: ['mace', 'hammer'],
    hands: 1,
  }),
  weaponMastery('mace_two_handed_mastery', 'Mace Two Handed Mastery', 'paladin', 1, 1, {
    by: 'weapon',
    kinds: ['mace', 'hammer'],
    hands: 2,
  }),
  node('righteous_strike', 'Righteous Strike', 'paladin', 1, 2, { measure: 'damage' }),
  node('lay_on_hands', 'Lay on Hands', 'paladin', 2, 0, { measure: 'healing' }),
  node('crushing_blow', 'Crushing Blow', 'paladin', 2, 2, {
    measure: 'damage',
    requires: { skills: { righteous_strike: 2 } },
  }),
  node('stun_bash', 'Stunning Bash', 'paladin', 3, 2, {
    measure: 'damage',
    requires: { skills: { crushing_blow: 2 } },
  }),

  // ---- Priest ----
  weaponMastery('mace_one_hand_mastery', 'Mace One Hand Mastery', 'priest', 1, 0, {
    by: 'weapon',
    kinds: ['mace', 'hammer'],
    hands: 1,
  }),
  node('blunt_strike', 'Blunt Strike', 'priest', 1, 1, { measure: 'damage' }),
  node('heal', 'Less Heal', 'priest', 1, 2, { measure: 'healing' }),
  node('smite', 'Holy Bolt', 'priest', 2, 0, { measure: 'damage' }),
  node('big_heal', 'Greater Heal', 'priest', 2, 2, {
    measure: 'healing',
    requires: { skills: { heal: 2 } },
  }),

  // ---- Mage ----
  node('ember', 'Fire Bolt', 'mage', 1, 0, { measure: 'damage' }),
  node('frost_shard', 'Ice Bolt', 'mage', 1, 1, { measure: 'damage' }),
  focus('staff_mastery', 'Arcane Focus', 'mage', 1, 2),
  node('staff_bolt', 'Lightning Bolt', 'mage', 2, 1, { measure: 'damage' }),
  node('staff_strike', 'Staff Strike', 'mage', 2, 2, { measure: 'damage', proposed: true }),
  node('fireball', 'Fireball', 'mage', 3, 0, {
    measure: 'damage',
    requires: { skills: { ember: 2 } },
  }),
  node('rain', 'Rain', 'mage', 3, 1, { proposed: true }),

  // ---- Warlock ----
  node('demonology_mastery', 'Demonology Mastery', 'warlock', 1, 0, {
    passive: true,
    trainedBy: { by: 'skills', ids: ['summon_imp'] },
  }),
  node('summon_imp', 'Summon Imp', 'warlock', 1, 1),
  node('shadow_bolt', 'Void Bolt', 'warlock', 1, 2, { measure: 'damage' }),
  focus('dark_focus', 'Dark Focus', 'warlock', 2, 0),

  // ---- Necromancer ----
  focus('death_focus', 'Death Focus', 'necromancer', 1, 0),
  node('necromancy_mastery', 'Necromancy Mastery', 'necromancer', 1, 1, {
    passive: true,
    trainedBy: { by: 'skills', ids: ['summon_skeleton'] },
  }),
  node('summon_skeleton', 'Summon Skeleton', 'necromancer', 1, 2),

  // ---- Shaman ----
  focus('spirit_focus', 'Spirit Focus', 'shaman', 1, 0),
  node('spirit_flame', 'Spirit Flame', 'shaman', 1, 1, { measure: 'damage' }),
  node('gust', 'Gust', 'shaman', 1, 2, { measure: 'damage' }),
  node('storm_bolt', 'Storm Bolt', 'shaman', 2, 2, { measure: 'damage' }),
  node('chain_lightning', 'Chain Lightning', 'shaman', 3, 2, {
    measure: 'damage',
    requires: { skills: { storm_bolt: 2 } },
  }),

  // ---- Druid ----
  focus('nature_focus', 'Nature Focus', 'druid', 1, 0),
  node('poison_dart', 'Poison Dart', 'druid', 1, 1, { measure: 'damage' }),
  node('fortify', 'Fortify', 'druid', 1, 2),
  node('stone_spike', 'Stone Spike', 'druid', 2, 1, { measure: 'damage' }),

  // ---- Ranger ----
  weaponMastery('bow_mastery', 'Bow Mastery', 'ranger', 1, 0, { by: 'weapon', kinds: ['bow'] }),
  node('ricochet_arrow', 'Ricochet Arrow', 'ranger', 1, 1, { measure: 'damage' }),
  node('poison_arrow', 'Poison Arrow', 'ranger', 2, 0, { measure: 'damage' }),
  node('shoot', 'Shoot', 'ranger', 2, 1, {
    measure: 'damage',
    requires: { skills: { ricochet_arrow: 2 } },
  }),
  node('volley', 'Volley', 'ranger', 3, 0, {
    measure: 'damage',
    requires: { skills: { poison_arrow: 2 } },
  }),
  node('backstep_shot', 'Backstep Shot', 'ranger', 3, 1, {
    measure: 'damage',
    requires: { skills: { shoot: 2 } },
  }),

  // ---- Rogue ----
  weaponMastery('dagger_mastery', 'Dagger Mastery', 'rogue', 1, 0, {
    by: 'weapon',
    kinds: ['dagger'],
  }),
  node('dagger_slash', 'Nick', 'rogue', 1, 1, { family: 'slash', measure: 'damage' }),
  node('dash', 'Dash', 'rogue', 1, 2),
  node('quick_cut', 'Quick Cut', 'rogue', 2, 0, { measure: 'damage' }),
  node('stab', 'Stab', 'rogue', 2, 1, {
    measure: 'damage',
    requires: { skills: { dagger_slash: 2 } },
  }),
  node('vanish_strike', 'Vanish Strike', 'rogue', 3, 1, {
    measure: 'damage',
    requires: { skills: { stab: 2 } },
  }),
  // Shadow Step follows Dash (the name is still a proposal).
  node('shadow_step', 'Shadow Step', 'rogue', 3, 2, {
    proposed: true,
    requires: { skills: { dash: 2 } },
  }),
  node('throat_cut', 'Throat Cut', 'rogue', 4, 1, {
    measure: 'damage',
    requires: { skills: { vanish_strike: 2 } },
  }),
];

/**
 * The 60 new skills of plans/plan_2026_11_15_15_00_sixty_new_skills.md, placed in their trees. They
 * join the game class by class, once their combat definitions exist (`NEW_LIVE`); the others are
 * `PLANNED_TREE`, kept so their places and arrows are checked against the tree rules already.
 */
const passive = (
  id: string,
  name: string,
  home: ClassId,
  row: number,
  col: number,
  trainedBy: MasteryTraining,
): TreeNode =>
  node(id, name, home, row, col, {
    passive: true,
    trainedBy,
    measure: trainedBy.by === 'skills' ? 'uses' : 'damage',
  });
const NEW_NODES: TreeNode[] = [
  // ---- Warrior ----
  node('shield_charge', 'Shield Charge', 'warrior', 6, 0, { measure: 'damage' }),
  node('taunting_shout', 'Taunting Shout', 'warrior', 9, 1),
  passive('iron_skin', 'Iron Skin', 'warrior', 12, 1, { by: 'shield' }),
  node('bladestorm', 'Bladestorm', 'warrior', 17, 2, {
    measure: 'damage',
    requires: { skills: { whirlwind: 5 } },
  }),
  // ---- Barbarian ----
  node('ground_slam', 'Ground Slam', 'barbarian', 4, 1, { measure: 'damage' }),
  node('grappling_chain', 'Grappling Chain', 'barbarian', 6, 0, { measure: 'damage' }),
  node('leap_slam', 'Leap Slam', 'barbarian', 8, 2, {
    measure: 'damage',
    requires: { skills: { rend: 3 } },
  }),
  passive('frenzy', 'Frenzy', 'barbarian', 10, 1, { by: 'weapon', kinds: ['axe'] }),
  node('bloodlust', 'Bloodlust', 'barbarian', 13, 0),
  node('berserk', 'Berserk', 'barbarian', 17, 1, { requires: { skills: { frenzy: 5 } } }),
  // ---- Paladin ----
  node('holy_shield', 'Holy Shield', 'paladin', 4, 0),
  node('challenge', 'Challenge', 'paladin', 6, 2, {
    measure: 'damage',
    requires: { skills: { stun_bash: 3 } },
  }),
  passive('aura_of_devotion', 'Aura of Devotion', 'paladin', 9, 1, {
    by: 'skills',
    ids: ['holy_shield', 'lay_on_hands'],
  }),
  node('consecrate', 'Consecrate', 'paladin', 12, 0),
  node('hammer_of_heaven', 'Hammer of Heaven', 'paladin', 17, 2, {
    measure: 'damage',
    requires: { skills: { challenge: 5 } },
  }),
  // ---- Priest ----
  node('renew', 'Renew', 'priest', 3, 1, { measure: 'healing' }),
  node('purify', 'Purify', 'priest', 5, 2),
  node('silence', 'Silence', 'priest', 8, 0),
  passive('inner_light', 'Inner Light', 'priest', 12, 1, {
    by: 'skills',
    ids: ['heal', 'big_heal', 'renew'],
  }),
  node('sanctuary', 'Sanctuary', 'priest', 17, 1, { requires: { skills: { inner_light: 5 } } }),
  // ---- Mage ----
  node('firewall', 'Firewall', 'mage', 4, 0, {
    measure: 'damage',
    requires: { skills: { fireball: 3 } },
  }),
  node('frost_nova', 'Frost Nova', 'mage', 6, 1, { measure: 'damage' }),
  node('blink', 'Blink', 'mage', 8, 2),
  passive('arcane_mind', 'Arcane Mind', 'mage', 11, 2, { by: 'elemental' }),
  node('meteor', 'Meteor', 'mage', 14, 0, {
    measure: 'damage',
    requires: { skills: { firewall: 5 } },
  }),
  node('blizzard', 'Blizzard', 'mage', 17, 1, {
    measure: 'damage',
    requires: { skills: { frost_nova: 5 } },
  }),
  // ---- Warlock ----
  node('curse_of_weakness', 'Curse of Weakness', 'warlock', 3, 0),
  node('drain_life', 'Drain Life', 'warlock', 4, 2, {
    measure: 'damage',
    requires: { skills: { shadow_bolt: 3 } },
  }),
  node('summon_voidwalker', 'Summon Voidwalker', 'warlock', 6, 1, {
    requires: { skills: { summon_imp: 3 } },
  }),
  node('howl_of_terror', 'Howl of Terror', 'warlock', 8, 0),
  passive('soul_link', 'Soul Link', 'warlock', 10, 2, {
    by: 'skills',
    ids: ['shadow_bolt', 'drain_life'],
  }),
  node('rain_of_fire', 'Rain of Fire', 'warlock', 13, 0, { measure: 'damage' }),
  node('summon_infernal', 'Summon Infernal', 'warlock', 17, 1, {
    requires: { skills: { summon_voidwalker: 5 } },
  }),
  // ---- Necromancer ----
  node('bone_spear', 'Bone Spear', 'necromancer', 2, 0, { measure: 'damage' }),
  node('bone_armor', 'Bone Armor', 'necromancer', 4, 1),
  node('corpse_explosion', 'Corpse Explosion', 'necromancer', 6, 0, {
    measure: 'damage',
    requires: { skills: { bone_spear: 3 } },
  }),
  node('raise_archers', 'Raise Archers', 'necromancer', 8, 2, {
    requires: { skills: { summon_skeleton: 3 } },
  }),
  passive('death_pact', 'Death Pact', 'necromancer', 10, 1, {
    by: 'skills',
    ids: ['summon_skeleton', 'raise_archers'],
  }),
  node('plague_cloud', 'Plague Cloud', 'necromancer', 13, 0, { measure: 'damage' }),
  node('army_of_the_dead', 'Army of the Dead', 'necromancer', 17, 2, {
    requires: { skills: { raise_archers: 5 } },
  }),
  // ---- Shaman ----
  node('chain_heal', 'Chain Heal', 'shaman', 4, 0, { measure: 'healing' }),
  node('rain_call', 'Rain Call', 'shaman', 6, 1),
  node('totem_of_wrath', 'Totem of Wrath', 'shaman', 8, 0),
  passive('elemental_focus', 'Elemental Focus', 'shaman', 10, 1, { by: 'elemental' }),
  node('thunderstorm', 'Thunderstorm', 'shaman', 13, 2, {
    measure: 'damage',
    requires: { skills: { chain_lightning: 3 } },
  }),
  node('avatar_of_storms', 'Avatar of Storms', 'shaman', 17, 1, {
    requires: { skills: { elemental_focus: 5 } },
  }),
  // ---- Druid ----
  node('regrowth', 'Regrowth', 'druid', 3, 2, { measure: 'healing' }),
  node('entangling_vines', 'Entangling Vines', 'druid', 4, 0),
  node('bear_form', 'Bear Form', 'druid', 6, 1),
  node('wolf_form', 'Wolf Form', 'druid', 9, 1, { requires: { skills: { bear_form: 3 } } }),
  passive('barkskin', 'Barkskin', 'druid', 11, 0, {
    by: 'skills',
    ids: ['fortify', 'bear_form', 'wolf_form'],
  }),
  node('earthquake', 'Earthquake', 'druid', 14, 0, {
    measure: 'damage',
    requires: { skills: { stone_spike: 5 } },
  }),
  node('tranquility', 'Tranquility', 'druid', 17, 2, {
    measure: 'healing',
    requires: { skills: { regrowth: 5 } },
  }),
  // ---- Ranger ----
  node('bear_trap', 'Bear Trap', 'ranger', 5, 2),
  node('piercing_shot', 'Piercing Shot', 'ranger', 8, 0, {
    measure: 'damage',
    requires: { skills: { volley: 3 } },
  }),
  passive('eagle_eye', 'Eagle Eye', 'ranger', 12, 1, { by: 'weapon', kinds: ['bow'] }),
  node('explosive_arrow', 'Explosive Arrow', 'ranger', 17, 2, {
    measure: 'damage',
    requires: { skills: { bear_trap: 5 } },
  }),
  // ---- Rogue ----
  node('smoke_bomb', 'Smoke Bomb', 'rogue', 6, 2, { requires: { skills: { shadow_step: 3 } } }),
  passive('evasion', 'Evasion', 'rogue', 10, 0, { by: 'weapon', kinds: ['dagger'] }),
  node('assassinate', 'Assassinate', 'rogue', 17, 1, {
    measure: 'damage',
    requires: { skills: { throat_cut: 5 } },
  }),
];

/** The classes whose new skills are in the game; the others follow (phase 7 of the plan). */
const NEW_LIVE: ReadonlySet<ClassId> = new Set<ClassId>([
  'warrior',
  'barbarian',
  'paladin',
  'priest',
  'mage',
  'ranger',
  'rogue',
  'warlock',
  'necromancer',
  'shaman',
  'druid',
]);

/** The new skills not in the game yet, by id, as they will sit once they are. */
export const PLANNED_TREE: Record<string, TreeNode> = Object.fromEntries(
  NEW_NODES.filter((n) => !NEW_LIVE.has(n.home)).map((n) => [n.id, n]),
);

export const SKILL_TREE: Record<string, TreeNode> = Object.fromEntries(
  [...NODES, ...NEW_NODES.filter((n) => NEW_LIVE.has(n.home))].map((n) => [n.id, n]),
);

/** A starting skill is in row 1: it comes with the class (a hero's own) or with the class book. */
export const isStarter = (n: Pick<TreeNode, 'row'>): boolean => n.row === 1;

/** The skills of a class's tree, row by row and left to right. */
export const skillsOfClass = (cls: ClassId, tree = SKILL_TREE): TreeNode[] =>
  Object.values(tree)
    .filter((n) => n.home === cls)
    .sort((a, b) => a.row - b.row || a.col - b.col);

/** Row 1 of a class tree: what its book teaches. */
export const startersOf = (cls: ClassId, tree = SKILL_TREE): TreeNode[] =>
  skillsOfClass(cls, tree).filter((n) => isStarter(n));

/** How many rows a class tree has. */
export const rowsOfClass = (cls: ClassId, tree = SKILL_TREE): number =>
  skillsOfClass(cls, tree).reduce((max, n) => Math.max(max, n.row), 0);

/** The thirty-odd skills of row 1 of every tree. */
export const STARTER_IDS: string[] = CLASS_IDS.flatMap((c) => startersOf(c).map((n) => n.id));

/** The skills each class starts with: its row 1, left to right. Nothing is locked to a class. */
export const CLASS_START_SKILLS: Record<string, string[]> = Object.fromEntries(
  CLASS_IDS.map((c) => [c, startersOf(c).map((n) => n.id)]),
);

/** The skills a skill's arrows come from: the skills of its own tree that it needs. */
export const parentsOf = (n: TreeNode, tree = SKILL_TREE): TreeNode[] =>
  Object.keys(n.requires.skills ?? {})
    .map((id) => tree[id])
    .filter((p): p is TreeNode => !!p && p.home === n.home);

type Point = { x: number; y: number };
const cross = (o: Point, a: Point, b: Point): number =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;
const within = (p: Point, a: Point, b: Point): boolean =>
  Math.min(a.x, b.x) <= p.x &&
  p.x <= Math.max(a.x, b.x) &&
  Math.min(a.y, b.y) <= p.y &&
  p.y <= Math.max(a.y, b.y);

/** True when two arrows that do not share an end cross each other. */
function arrowsCross(a: [Point, Point], b: [Point, Point]): boolean {
  if (a.some((p) => b.some((q) => samePoint(p, q)))) return false;
  const d1 = cross(a[0], a[1], b[0]);
  const d2 = cross(a[0], a[1], b[1]);
  const d3 = cross(b[0], b[1], a[0]);
  const d4 = cross(b[0], b[1], a[1]);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  return (
    (d1 === 0 && within(b[0], a[0], a[1])) ||
    (d2 === 0 && within(b[1], a[0], a[1])) ||
    (d3 === 0 && within(a[0], b[0], b[1])) ||
    (d4 === 0 && within(a[1], b[0], b[1]))
  );
}

/** What is wrong with a tree (empty when it follows the rules of the sheet and the rows). */
export function treeProblems(tree: Record<string, TreeNode> = SKILL_TREE): string[] {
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
    // Where it sits
    if (!Number.isInteger(n.row) || n.row < 1) out.push(`${n.id}: row ${n.row}`);
    if (!Number.isInteger(n.col) || n.col < 0 || n.col >= MAX_PER_ROW) {
      out.push(`${n.id}: column ${n.col} is not 0 to ${MAX_PER_ROW - 1}`);
    }
    if (n.row === 1) {
      if (
        Object.keys(r.skills ?? {}).length ||
        Object.keys(r.classes ?? {}).length ||
        r.charLevel
      ) {
        out.push(`${n.id}: a skill of row 1 needs nothing`);
      }
    } else if (r.classes?.[n.home] !== rowLevel(n.row)) {
      out.push(`${n.id}: row ${n.row} asks for ${CLASS_NAMES[n.home]} level ${rowLevel(n.row)}`);
    }
    for (const p of parentsOf(n, tree)) {
      if (p.row >= n.row) out.push(`${n.id}: its arrow from ${p.id} must come from a row above`);
    }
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
  // The shape of every class tree: at most 3 per row (a row may be empty), one skill per place, arrows clear.
  for (const cls of CLASS_IDS) {
    const nodes = skillsOfClass(cls, tree);
    if (nodes.length === 0) {
      out.push(`${cls}: has no skills`);
      continue;
    }
    const rows = Math.max(...nodes.map((n) => n.row));
    for (let row = 1; row <= rows; row++) {
      const here = nodes.filter((n) => n.row === row);
      if (here.length > MAX_PER_ROW) {
        out.push(`${cls}: row ${row} has ${here.length} skills (at most ${MAX_PER_ROW})`);
      }
      if (new Set(here.map((n) => n.col)).size !== here.length) {
        out.push(`${cls}: two skills share a place in row ${row}`);
      }
    }
    const arrows: Array<{ id: string; line: [Point, Point] }> = [];
    for (const n of nodes) {
      for (const p of parentsOf(n, tree)) {
        arrows.push({
          id: `${p.id}->${n.id}`,
          line: [
            { x: p.col, y: p.row },
            { x: n.col, y: n.row },
          ],
        });
      }
    }
    for (let i = 0; i < arrows.length; i++) {
      for (let j = i + 1; j < arrows.length; j++) {
        if (arrowsCross(arrows[i]!.line, arrows[j]!.line)) {
          out.push(`${cls}: arrows ${arrows[i]!.id} and ${arrows[j]!.id} cross`);
        }
      }
      for (const n of nodes) {
        const at = { x: n.col, y: n.row };
        const [a, b] = arrows[i]!.line;
        if (!samePoint(at, a) && !samePoint(at, b) && cross(a, b, at) === 0 && within(at, a, b)) {
          out.push(`${cls}: arrow ${arrows[i]!.id} runs through ${n.id}`);
        }
      }
    }
  }
  return out;
}
