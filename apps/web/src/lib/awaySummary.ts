import type { FeedEntry } from '@game/shared';
import { CLASS_NAMES, SKILL_TREE } from '@game/world';

/**
 * The summary pages of "While you were away", built from the feed events of the time away. A page
 * that has nothing to show is left out.
 */

export interface AwayOverview {
  kind: 'overview';
  /** Levels the party gained, the level it is at now, and the experience it earned. */
  levels: number;
  level: number | null;
  xp: number;
  won: number;
  lost: number;
  draws: number;
  quests: string[];
  /** Quests whose objectives got done, and quests that could not be handed in for lack of room. */
  finished: string[];
  waiting: string[];
  bagFull: boolean;
}

export interface ClassGain {
  /** The class tree's name. */
  name: string;
  /** Points the tree went up by while away, and its level now (when the events say). */
  gained: number;
  level: number | null;
}

export interface AwayClasses {
  kind: 'classes';
  members: Array<{ member: string; classes: ClassGain[] }>;
}

export interface AwaySkills {
  kind: 'skills';
  members: Array<{ member: string; skills: string[] }>;
}

export type SummaryPage = AwayOverview | AwayClasses | AwaySkills;

type Payload = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function buildAwaySummary(entries: FeedEntry[]): SummaryPage[] {
  const o: AwayOverview = {
    kind: 'overview',
    levels: 0,
    level: null,
    xp: 0,
    won: 0,
    lost: 0,
    draws: 0,
    quests: [],
    finished: [],
    waiting: [],
    bagFull: false,
  };
  const classes = new Map<string, Map<string, { gained: number; level: number | null }>>();
  const skills = new Map<string, string[]>();

  for (const e of entries) {
    const p = e.payload as Payload;
    switch (e.kind) {
      case 'fight':
        if (p.outcome === 'victory') o.won += 1;
        else if (p.outcome === 'draw') o.draws += 1;
        else o.lost += 1;
        o.xp += num(p.xp);
        if (Array.isArray(p.missed) && p.missed.length > 0) o.bagFull = true;
        break;
      case 'bag_full':
        o.bagFull = true;
        break;
      case 'level_up':
        o.levels += Math.max(1, num(p.gained));
        o.level = num(p.level) || o.level;
        break;
      case 'quest_completed':
        o.xp += num(p.xp);
        if (typeof p.name === 'string') o.quests.push(p.name);
        break;
      case 'quest_done':
        if (typeof p.name === 'string') o.finished.push(p.name);
        break;
      case 'quest_waiting':
        if (typeof p.name === 'string' && !o.waiting.includes(p.name)) o.waiting.push(p.name);
        break;
      case 'dungeon_cleared':
        o.xp += num(p.xp);
        break;
      case 'skill_learned': {
        const member = String(p.member);
        const list = skills.get(member) ?? [];
        list.push(String(p.name ?? p.skill));
        skills.set(member, list);
        break;
      }
      case 'skill_level': {
        const member = String(p.member);
        const node = SKILL_TREE[String(p.skill)];
        if (!node) break;
        const gained = Math.max(1, num(p.level) - num(p.from));
        const levels = (p.classLevels ?? {}) as Record<string, number>;
        const mine = classes.get(member) ?? new Map();
        const cur = mine.get(node.home) ?? { gained: 0, level: null };
        cur.gained += gained;
        if (typeof levels[node.home] === 'number') cur.level = levels[node.home]!;
        mine.set(node.home, cur);
        classes.set(member, mine);
        break;
      }
    }
  }

  // A quest that was handed in is no longer waiting to be.
  o.finished = o.finished.filter((n) => !o.quests.includes(n));
  o.waiting = o.waiting.filter((n) => !o.quests.includes(n));

  const pages: SummaryPage[] = [];
  if (o.won + o.lost + o.draws + o.levels + o.quests.length + o.finished.length + o.waiting.length > 0 ||
    o.bagFull) pages.push(o);
  if (classes.size > 0) {
    pages.push({
      kind: 'classes',
      members: [...classes].map(([member, m]) => ({
        member,
        classes: [...m]
          .map(([cls, g]) => ({
            name: CLASS_NAMES[cls as keyof typeof CLASS_NAMES] ?? cls,
            gained: g.gained,
            level: g.level,
          }))
          .sort((a, b) => b.gained - a.gained),
      })),
    });
  }
  if (skills.size > 0) {
    pages.push({
      kind: 'skills',
      members: [...skills].map(([member, list]) => ({ member, skills: list })),
    });
  }
  return pages;
}
