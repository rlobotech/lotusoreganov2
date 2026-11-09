import type { SkillInfo } from '@game/shared';

/**
 * The class skill tabs of a character (the Skyrim-like skill screen): one tab per class tree the
 * character has levels in, the highest level first, trees at level 0 hidden. Pure, so it can be
 * tested without a screen.
 */

/** The classes in the game's order, used to break ties. */
export const CLASS_ORDER = [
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
] as const;

export const CLASS_COLORS: Record<string, string> = {
  warrior: '#c8a868',
  barbarian: '#d08040',
  paladin: '#e8d870',
  priest: '#f0e8b0',
  mage: '#50a8d8',
  warlock: '#9068b8',
  necromancer: '#7a8a70',
  shaman: '#8cd0f0',
  druid: '#8ca858',
  ranger: '#e0b860',
  rogue: '#a890c8',
};

export const classLabel = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);

export interface ClassLevel {
  id: string;
  name: string;
  level: number;
}

/**
 * The tabs of a character: its class trees with a level, the highest first. On a tie the
 * character's own class goes first, then the game's order. A character with no level anywhere still
 * gets its own class, so the screen is never empty.
 */
export function orderedClassTabs<T extends ClassLevel>(
  classSkills: readonly T[],
  ownClass: string,
): T[] {
  const rank = (id: string) => {
    const i = CLASS_ORDER.indexOf(id as (typeof CLASS_ORDER)[number]);
    return i < 0 ? CLASS_ORDER.length : i;
  };
  const tabs = classSkills
    .filter((c) => c.level > 0)
    .sort(
      (a, b) =>
        b.level - a.level ||
        (a.id === ownClass ? -1 : 0) - (b.id === ownClass ? -1 : 0) ||
        rank(a.id) - rank(b.id),
    );
  if (tabs.length === 0) {
    const own = classSkills.find((c) => c.id === ownClass);
    return own ? [own] : [];
  }
  return tabs;
}

/** The tab one step to the right (dir 1) or left (dir -1) of `current`, going round at the ends. */
export function stepTab(ids: readonly string[], current: string, dir: 1 | -1): string {
  if (ids.length === 0) return current;
  const i = ids.indexOf(current);
  if (i < 0) return ids[0]!;
  return ids[(i + dir + ids.length) % ids.length]!;
}

// ---------- the tree of one class, from top to bottom ----------

type TreeSkill = Pick<SkillInfo, 'id' | 'home' | 'requires'>;

export interface TreeNodeAt {
  id: string;
  /** Row from the top (0 = starting skills). */
  tier: number;
  /** Place in the row, and how many share the row. */
  col: number;
  cols: number;
}

export interface TreeEdge {
  from: string;
  to: string;
}

export interface TreeView {
  nodes: TreeNodeAt[];
  edges: TreeEdge[];
  tiers: number;
  /** The widest row. */
  width: number;
}

/** Class skill levels per row: a skill that asks for level 20 is a row lower than one that asks for 5. */
const LEVELS_PER_TIER = 20;

/**
 * Lays out the skills of one class tree top to bottom: a skill is a row below every skill of the same
 * tree it needs, and a row lower for every 20 points of class level it asks for (the skills it needs
 * from another tree do not move it, they are shown as text). Rows are ordered by their parents so
 * branches run straight down.
 */
export function classTreeView(skills: readonly TreeSkill[], cls: string): TreeView {
  const mine = skills.filter((s) => s.home === cls);
  const byId = new Map(mine.map((s) => [s.id, s]));
  const memo = new Map<string, number>();
  const visiting = new Set<string>();
  const tierOf = (s: TreeSkill): number => {
    const known = memo.get(s.id);
    if (known !== undefined) return known;
    if (visiting.has(s.id)) return 0; // a requirement loop: break it
    visiting.add(s.id);
    const need = Math.max(0, ...Object.values(s.requires.classes ?? {}));
    let tier = Math.ceil(need / LEVELS_PER_TIER);
    for (const dep of Object.keys(s.requires.skills ?? {})) {
      const parent = byId.get(dep);
      if (parent) tier = Math.max(tier, tierOf(parent) + 1);
    }
    visiting.delete(s.id);
    memo.set(s.id, tier);
    return tier;
  };

  const order = new Map<string, number>(); // x order inside the tier, from the parents
  const rows = new Map<number, TreeSkill[]>();
  for (const s of mine) rows.set(tierOf(s), [...(rows.get(tierOf(s)) ?? []), s]);
  const tiers = rows.size ? Math.max(...rows.keys()) + 1 : 0;
  const nodes: TreeNodeAt[] = [];
  for (let t = 0; t < tiers; t++) {
    const row = rows.get(t) ?? [];
    const key = (s: TreeSkill) => {
      const parents = Object.keys(s.requires.skills ?? {})
        .filter((d) => byId.has(d))
        .map((d) => order.get(d) ?? 0);
      return parents.length ? parents.reduce((a, b) => a + b, 0) / parents.length : 1e9;
    };
    const sorted = [...row].sort((a, b) => key(a) - key(b));
    sorted.forEach((s, i) => {
      order.set(s.id, i);
      nodes.push({ id: s.id, tier: t, col: i, cols: sorted.length });
    });
  }
  const edges: TreeEdge[] = [];
  for (const s of mine) {
    for (const dep of Object.keys(s.requires.skills ?? {})) {
      if (byId.has(dep)) edges.push({ from: dep, to: s.id });
    }
  }
  return { nodes, edges, tiers, width: Math.max(1, ...[...rows.values()].map((r) => r.length)) };
}

/** What a character still lacks for a skill (empty when it can be learned), in words. */
export function missingFor(
  skill: Pick<SkillInfo, 'requires' | 'home'>,
  names: (id: string) => string,
  state: {
    level: number;
    skillLevels: Record<string, { level: number }>;
    classLevel: (cls: string) => number;
    /** The class tree of a skill, to name it when it is not the skill's own. */
    homeOf?: (id: string) => string | undefined;
  },
): string[] {
  const out: string[] = [];
  const r = skill.requires;
  if (r.charLevel && state.level < r.charLevel) {
    out.push(`character level ${r.charLevel} (have ${state.level})`);
  }
  for (const [cls, need] of Object.entries(r.classes ?? {})) {
    const have = state.classLevel(cls);
    if (have < need) out.push(`${classLabel(cls)} level ${need} (have ${have})`);
  }
  for (const [id, need] of Object.entries(r.skills ?? {})) {
    const have = state.skillLevels[id]?.level ?? 0;
    const home = state.homeOf?.(id);
    const other = home && home !== skill.home ? ` (${classLabel(home)})` : '';
    if (have < need) out.push(`${names(id)}${other} level ${need} (have ${have})`);
  }
  return out;
}
