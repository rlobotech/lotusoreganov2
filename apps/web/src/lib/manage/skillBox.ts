import { SKILL_SLOT_LEVELS, type MemberInfo, type SkillInfo } from '@game/shared';

/** The active skill boxes drawn: six at once, plus a seventh and an eighth that open with levels. */
export const SLOT_COUNT = 6 + (SKILL_SLOT_LEVELS.length - 1);

export interface Slot {
  index: number;
  /** The carried skill in the box, or null when it is empty or locked. */
  skill: string | null;
  locked: boolean;
}

/** The boxes of a hero in order: the carried skills first, then empty boxes, then locked ones. */
export function slotsOf(m: Pick<MemberInfo, 'equipped' | 'equipLimit'>): Slot[] {
  const count = Math.max(SLOT_COUNT, m.equipped.length);
  return Array.from({ length: count }, (_, i) => ({
    index: i,
    skill: m.equipped[i] ?? null,
    locked: i >= m.equipped.length && i >= m.equipLimit,
  }));
}

export interface ClassGroup {
  cls: string;
  name: string;
  level: number;
  skills: SkillInfo[];
}

/**
 * The skills a hero can carry, by class: the learned ones that are not passive, with the class
 * of the highest level first. A class with no such skill is not listed.
 */
export function availableGroups(
  m: Pick<MemberInfo, 'skills' | 'classSkills'>,
  catalog: readonly SkillInfo[],
): ClassGroup[] {
  const groups: ClassGroup[] = [];
  for (const c of m.classSkills) {
    const skills = catalog
      .filter((s) => s.home === c.id && !s.passive && m.skills.includes(s.id))
      .sort((a, b) => a.row - b.row || a.col - b.col);
    if (skills.length > 0) groups.push({ cls: c.id, name: c.name, level: c.level, skills });
  }
  return groups.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
}

export type Zone = 'active' | 'available';
export type SkillMove = 'carry' | 'putdown';

/** What dropping a skill from one list on another does (nothing when it stays where it is). */
export function dropAction(from: Zone, to: Zone): SkillMove | null {
  if (from === 'available' && to === 'active') return 'carry';
  if (from === 'active' && to === 'available') return 'putdown';
  return null;
}

/** What a click on a skill does: an active one is put away, an available one is carried when it is not yet. */
export function clickAction(from: Zone, carried: boolean): SkillMove | null {
  if (from === 'active') return 'putdown';
  return carried ? null : 'carry';
}

/** Is there a free box for one more skill? */
export const hasRoom = (m: Pick<MemberInfo, 'equipped' | 'equipLimit'>): boolean =>
  m.equipped.length < m.equipLimit;
