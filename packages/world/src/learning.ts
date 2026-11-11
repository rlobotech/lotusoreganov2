import type { CombatEvent, DamageType, WeaponKind } from '@game/engine';
import {
  addSkillXp,
  equippedLimit,
  equipProblem,
  equipSkill,
  classLevelOf,
  skillLevelOf,
  trainingFor,
  unmetSkillRequirements,
  type SkillUse,
} from './skill-levels.ts';
import {
  CLASS_IDS,
  CLASS_NAMES,
  isStarter,
  SKILL_TREE,
  startersOf,
  type TreeNode,
} from './skill-tree.ts';
import { SKILLS } from './skills.ts';
import type { ClassId, Item, Member } from './types.ts';

/**
 * Learning and training in the running game: a member's skills, their levels and the class skill
 * levels they add up to (the rules are in skill-levels.ts). A skill can be used in a fight only if
 * it has a combat definition (`SKILLS`); the summons, Dash and the masteries wait for their
 * engine feature or are passive.
 */

/** A skill with a combat definition can be carried into a fight. */
export const isUsable = (id: string): boolean => !!SKILLS[id];

/** A member's class skill level in a tree, from its skill levels (any class has a level in any tree). */
export const memberClassLevel = (m: Pick<Member, 'skillLevels'>, cls: ClassId): number =>
  classLevelOf(m, cls);

/** The class skill levels of a member: every class that has any, for display (not in tree order). */
export function memberClassLevels(
  m: Pick<Member, 'skillLevels'>,
): Partial<Record<ClassId, number>> {
  const out: Partial<Record<ClassId, number>> = {};
  for (const cls of CLASS_IDS) {
    const level = memberClassLevel(m, cls);
    if (level > 0) out[cls] = level;
  }
  return out;
}

/**
 * Learns a skill at level 1 and carries it when there is a free slot. Returns false if it was
 * already known.
 */
export function learnSkill(m: Member, level: number, id: string): boolean {
  if (m.skills.includes(id)) return false;
  m.skills.push(id);
  if (SKILL_TREE[id]) m.skillLevels[id] = 1;
  if (SKILL_TREE[id] && isUsable(id)) equipSkill(m, level, id);
  return true;
}

/** Sets up a new member's skills from the ones it starts with (all at level 1, carried as far as fits). */
export function startSkills(m: Member, level: number): void {
  const known = [...m.skills];
  m.skills = ['attack'].filter((id) => known.includes(id));
  for (const id of known) learnSkill(m, level, id);
}

/**
 * What stops `m` from learning `node` by training, or null when it can be learned now. A skill of a
 * tree the hero has opened (it knows a skill of that class, from the class or from its book) is learned
 * on its own once its requirements are met, whatever the hero's own class. Row 1 comes with the class
 * book.
 */
export function unlockProblem(m: Member, level: number, node: TreeNode): string | null {
  if (m.skills.includes(node.id)) return 'already known';
  if (isStarter(node)) return 'a starting skill: it comes with the class book';
  if (memberClassLevel(m, node.home) < 1) {
    return `the ${CLASS_NAMES[node.home]} tree is closed: read its class book first`;
  }
  const unmet = unmetSkillRequirements(m, level, node);
  return unmet.length ? unmet.join(', ') : null;
}

/** Learns every skill whose requirements are met. Returns the ids learned (in tree order). */
export function learnUnlocked(m: Member, level: number): string[] {
  const learned: string[] = [];
  let again = true;
  // One skill can be the prerequisite of another, so keep going until nothing new unlocks.
  while (again) {
    again = false;
    for (const node of Object.values(SKILL_TREE)) {
      if (unlockProblem(m, level, node) === null) {
        learnSkill(m, level, node.id);
        learned.push(node.id);
        again = true;
      }
    }
  }
  return learned;
}

/** Fills the free slots with the skills the AI uses first, then the other usable ones. */
export function autoEquip(m: Member, level: number): void {
  const wanted = [
    ...m.ai.map((r) => r.skill),
    ...m.skills.filter((id) => isUsable(id) && SKILL_TREE[id]),
  ];
  for (const id of wanted) {
    if (id !== 'weapon_attack' && SKILL_TREE[id] && m.skills.includes(id)) equipSkill(m, level, id);
  }
}

/** What a character's skills and gear make of an event of a fight: one `SkillUse` per skill use. */
function usesOf(m: Member, events: readonly CombatEvent[]): SkillUse[] {
  const weapon = m.equipment.weapon;
  // Dual wielding: a one-handed weapon in each hand.
  const off = m.equipment.offhand;
  const dual = !!off?.weapon && off.hands === 1 && weapon?.hands === 1;
  const uses: SkillUse[] = [];
  let current: SkillUse | null = null;
  for (const e of events) {
    if (e.t === 'skill' && e.unit === m.id) {
      const def = SKILLS[e.skill];
      current = {
        skillId: e.skill,
        damage: 0,
        heal: 0,
        weaponKind: weapon?.kind as WeaponKind | undefined,
        hands: weapon?.hands as 1 | 2 | undefined,
        dual,
        spell: def?.source === 'spell',
        element: def?.damageType as DamageType | undefined,
      };
      uses.push(current);
    } else if (e.t === 'damage' && e.source === m.id && current) {
      current.damage += e.amount;
    } else if (e.t === 'heal' && e.source === m.id && current) {
      current.heal += e.amount;
    }
  }
  return uses;
}

/**
 * Trains skills from what the party's members did in a fight, and teaches whatever that unlocks.
 * Mutates the members; returns who learned what, and which skills gained a level.
 */
export function trainFromFight(
  members: Member[],
  events: readonly CombatEvent[],
  level: number,
): {
  learned: Array<{ member: Member; skill: string }>;
  levelled: Array<{ member: Member; skill: string; level: number; from: number }>;
} {
  const levelled: Array<{ member: Member; skill: string; level: number; from: number }> = [];
  for (const m of members) {
    for (const use of usesOf(m, events)) {
      for (const [id, amount] of trainingFor(m, use)) {
        const node = SKILL_TREE[id];
        const from = skillLevelOf(m, id);
        if (node && addSkillXp(m, node, amount) > 0) {
          levelled.push({ member: m, skill: id, level: skillLevelOf(m, id), from });
        }
      }
    }
  }
  const learned: Array<{ member: Member; skill: string }> = [];
  for (const m of members)
    for (const skill of learnUnlocked(m, level)) learned.push({ member: m, skill });
  return { learned, levelled };
}

/** Row 1 of a class tree: the skills its book teaches. */
const bookSkills = (cls: ClassId): TreeNode[] => startersOf(cls);

/** Why `m` cannot read a class book right now, or null. */
export function bookProblem(
  m: Member,
  _level: number,
  book: Pick<Item, 'teachesClass'>,
): string | null {
  const cls = book.teachesClass;
  if (!cls || !CLASS_NAMES[cls]) return 'That book is blank';
  if (bookSkills(cls).every((n) => m.skills.includes(n.id))) {
    return `${m.name} already knows the ${CLASS_NAMES[cls]} skills`;
  }
  return null;
}

/** Reads a class book: the hero learns the first row of that tree. Returns the skills learned. */
export function learnClassBook(m: Member, level: number, cls: ClassId): string[] {
  const learned: string[] = [];
  for (const n of bookSkills(cls)) if (learnSkill(m, level, n.id)) learned.push(n.id);
  return learned;
}

export { equippedLimit };

/** Why a carried or learned skill cannot be used with the gear the member wears, or null. */
export function weaponProblem(m: Pick<Member, 'equipment'>, id: string): string | null {
  const def = SKILLS[id];
  if (!def?.weapons || def.weapons.length === 0) return null;
  const kind = m.equipment.weapon?.kind;
  if (kind && def.weapons.includes(kind)) return null;
  return `needs ${def.weapons.join(' or ')} in hand`;
}

/** Why `id` cannot be carried now, or null: it must be learned, usable, not passive, and fit. */
export function carryProblem(m: Member, level: number, id: string): string | null {
  if (!m.skills.includes(id) && SKILL_TREE[id]) return 'not learned yet';
  if (SKILL_TREE[id] && !isUsable(id) && !SKILL_TREE[id]!.passive) return 'not usable yet';
  return equipProblem(m, level, id);
}

/** Puts a skill down. Refuses while an AI rule still uses it, so no rule is left without a skill. */
export function putDownProblem(m: Member, id: string): string | null {
  if (!m.equipped.includes(id)) return 'not carried';
  const rule = m.ai.findIndex((r) => r.skill === id);
  if (rule >= 0) return `AI rule ${rule + 1} uses it: change the rule first`;
  return null;
}
