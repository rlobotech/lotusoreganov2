import type { MemberInfo, SkillInfo } from '@game/shared';
import { LEVELS_PER_ROW } from '@game/shared';

/**
 * The tree of one class as the Spellbook draws it: rows of one to three skills in three columns, an
 * arrow from every skill a skill needs (inside the same tree) to the skill. The places come from the
 * data (`row`, `col`); this only turns them into cells, arrows and icon states, so it can be tested
 * without a screen.
 */

export interface TreeCell {
  skill: SkillInfo;
  /** 0-based row from the top, and column 0 to 2. */
  row: number;
  col: number;
}

export interface TreeArrow {
  from: string;
  to: string;
  /** The level of the parent skill the child asks for. */
  level: number;
}

export interface TreeLayout {
  rows: number;
  cells: TreeCell[];
  arrows: TreeArrow[];
}

/** The class level each row asks for (0, 5, 10...), top to bottom. */
export const rowLevels = (rows: number): number[] =>
  Array.from({ length: rows }, (_, i) => i * LEVELS_PER_ROW);

export function treeLayout(catalog: readonly SkillInfo[], cls: string): TreeLayout {
  const mine = catalog.filter((s) => s.home === cls);
  const ids = new Set(mine.map((s) => s.id));
  const cells = mine
    .map((skill) => ({ skill, row: skill.row - 1, col: skill.col }))
    .sort((a, b) => a.row - b.row || a.col - b.col);
  const arrows: TreeArrow[] = [];
  for (const s of mine) {
    for (const [from, level] of Object.entries(s.requires.skills ?? {})) {
      if (ids.has(from)) arrows.push({ from, to: s.id, level });
    }
  }
  return { rows: cells.reduce((max, c) => Math.max(max, c.row + 1), 0), cells, arrows };
}

export type IconState = 'carried' | 'learned' | 'reachable' | 'locked';

/**
 * How a skill's icon is drawn for one hero: carried skills are ringed, learned ones are lit,
 * a skill whose row is open (the class level is high enough) waits for its other requirements, and the
 * rest are dim.
 */
export function iconState(
  skill: Pick<SkillInfo, 'id' | 'row' | 'home'>,
  m: Pick<MemberInfo, 'skills' | 'equipped' | 'classSkills'>,
): IconState {
  if (m.equipped.includes(skill.id)) return 'carried';
  if (m.skills.includes(skill.id)) return 'learned';
  const level = m.classSkills.find((c) => c.id === skill.home)?.level ?? 0;
  return level >= (skill.row - 1) * LEVELS_PER_ROW ? 'reachable' : 'locked';
}

/** Two letters for an icon until the real icons exist: "Fire Bolt" is FB, "Slash" is SL. */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0]![0]! + words[1]![0]!).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

/**
 * Where each row of a tree starts and how tall it is: a row with skills is `cellH` tall, an empty
 * row only `gapH` (a thin gap with its level). `total` is the height of the whole tree.
 */
export function rowTops(
  layout: Pick<TreeLayout, 'rows' | 'cells'>,
  cellH: number,
  gapH: number,
): { tops: number[]; heights: number[]; total: number } {
  const filled = new Set(layout.cells.map((c) => c.row));
  const tops: number[] = [];
  const heights: number[] = [];
  let y = 0;
  for (let r = 0; r < layout.rows; r++) {
    tops.push(y);
    const h = filled.has(r) ? cellH : gapH;
    heights.push(h);
    y += h;
  }
  return { tops, heights, total: y };
}
