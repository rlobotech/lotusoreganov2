import type { ItemInfo, MemberInfo, SkillInfo } from '@game/shared';
import { cap } from '../labels.ts';

/** The skills a class book teaches: row 1 of the class tree. */
export const bookSkills = (cls: string, skills: readonly SkillInfo[]): SkillInfo[] =>
  skills.filter((s) => s.home === cls && s.row === 1).sort((a, b) => a.col - b.col);

/** Why `member` cannot read the class book now, or null when it can. */
export function readProblem(
  member: Pick<MemberInfo, 'name' | 'skills' | 'mine'>,
  book: Pick<ItemInfo, 'teachesClass'>,
  skills: readonly SkillInfo[],
): string | null {
  const cls = book.teachesClass;
  if (!cls) return 'That is not a skill book';
  if (!member.mine) return `${member.name} belongs to another player`;
  const row1 = bookSkills(cls, skills);
  if (row1.length > 0 && row1.every((s) => member.skills.includes(s.id))) {
    return `${member.name} already knows the ${cap(cls)} skills`;
  }
  return null;
}

/** The names of the skills a hero would gain from the book (the ones it does not know yet). */
export function newSkillNames(
  member: Pick<MemberInfo, 'skills'>,
  book: Pick<ItemInfo, 'teachesClass'>,
  skills: readonly SkillInfo[],
): string[] {
  return bookSkills(book.teachesClass ?? '', skills)
    .filter((s) => !member.skills.includes(s.id))
    .map((s) => s.name);
}
