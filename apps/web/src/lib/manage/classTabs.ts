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
