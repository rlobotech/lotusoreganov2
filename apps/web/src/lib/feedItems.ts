import type { CombatEvent } from '@game/engine';
import type { DungeonRoomInfo, FeedEntry } from '@game/shared';
import { formatFeedEvent } from '@game/world';

export type Tone = 'info' | 'good' | 'bad';

export type FeedItem =
  | {
      kind: 'fight';
      title: string;
      subtitle: string;
      outcome: string;
      /** Id of the last feed entry this item covers, used to remember what was watched. */
      lastId: number;
      replayId: number | null;
      /** Present for fights that are not stored on the server (the demo feed). */
      events?: CombatEvent[];
    }
  | { kind: 'card'; title: string; lines: string[]; tone: Tone; lastId: number }
  | CrawlItem;

/** Something that happened in a dungeon room the party walked through (not a fight). */
export interface CrawlStep {
  /** The room's index in `rooms`. */
  room: number;
  /** The room kind, or 'rest' for a rest in the corridor. */
  kind: string;
  text: string;
  effect: 'hurt' | 'heal' | 'loot' | 'none';
  gold?: number;
  items?: string[];
}

/**
 * A stretch of a dungeon run between fights, shown as the party walking its corridors (Darkest
 * Dungeon style): from room `from` (-1 = the entrance) through the rooms in `steps`, to room `to`,
 * where a fight starts, the chest opens (`rooms.length`), or the run ends in defeat.
 */
export interface CrawlItem {
  kind: 'crawl';
  name: string;
  rooms: DungeonRoomInfo[];
  from: number;
  to: number;
  steps: CrawlStep[];
  end: 'fight' | 'chest' | 'defeat';
  /** The fight waiting at the end (its title). */
  fight?: string;
  chest?: Array<{ name: string; rarity: string }>;
  /** The line of the entrance or of the clear. */
  text?: string;
  lastId: number;
}

/** More fights than this in one catch-up and routine victories are collapsed into summaries. */
export const COLLAPSE_ABOVE = 12;

const CHATTER = new Set(['travel', 'arrive', 'rest']);
const GOOD = new Set(['dungeon_cleared', 'zone_unlocked']);
/** Shown on the summary pages (see awaySummary.ts), so the cards leave them out. */
const SUMMARISED = new Set([
  'level_up',
  'quest_completed',
  'skill_learned',
  'skill_level',
  'bag_full',
]);
const BAD = new Set(['defeat', 'party_lost']);

type Payload = Record<string, unknown>;

function isNotable(p: Payload): boolean {
  if (p.boss || p.outcome !== 'victory' || p.context === 'dungeon') return true;
  if (Array.isArray(p.fallen) && p.fallen.length > 0) return true;
  const loot = Array.isArray(p.loot) ? (p.loot as Array<{ rarity?: string }>) : [];
  return loot.some((i) => i.rarity === 'rare' || i.rarity === 'epic');
}

function fightItem(e: FeedEntry): FeedItem {
  const p = e.payload;
  const outcome = String(p.outcome);
  const bits = [
    `${outcome === 'victory' ? 'Victory' : outcome === 'defeat' ? 'Defeat' : 'Draw'} in ${p.rounds} rounds`,
  ];
  if (p.xp) bits.push(`+${p.xp} xp`);
  if (p.gold) bits.push(`+${p.gold} gold`);
  if (Array.isArray(p.missed) && p.missed.length) bits.push('bag full');
  return {
    kind: 'fight',
    title: String(p.title ?? 'Fight'),
    subtitle: bits.join(' · '),
    outcome,
    lastId: e.id,
    replayId: e.replayId,
  };
}

/**
 * Turns the raw feed into slideshow items: each fight is one item, everything in between is merged
 * into a short card. For long absences routine victories are rolled into summary cards and the
 * travelling/resting chatter is dropped, so the player sees the notable things first.
 */
export function buildFeedItems(entries: FeedEntry[], collapseAbove = COLLAPSE_ABOVE): FeedItem[] {
  const fights = entries.filter((e) => e.kind === 'fight').length;
  const collapse = fights > collapseAbove;
  const items: FeedItem[] = [];

  let lines: string[] = [];
  let tone: Tone = 'info';
  let linesLast = 0;
  let run = { n: 0, xp: 0, gold: 0, loot: 0, lastId: 0 };

  const flushLines = () => {
    if (lines.length > 0) {
      const title = tone === 'bad' ? 'Setback' : tone === 'good' ? 'Progress' : 'On the road';
      items.push({ kind: 'card', title, lines, tone, lastId: linesLast });
    }
    lines = [];
    tone = 'info';
  };
  const flushRun = () => {
    if (run.n > 0) {
      const extra = run.loot > 0 ? `, ${run.loot} items` : '';
      items.push({
        kind: 'card',
        title: 'Routine hunting',
        lines: [`${run.n} fights won`, `+${run.xp} xp, +${run.gold} gold${extra}`],
        tone: 'info',
        lastId: run.lastId,
      });
    }
    run = { n: 0, xp: 0, gold: 0, loot: 0, lastId: 0 };
  };

  // The dungeon run being walked, if the feed saw it start.
  let crawl: {
    name: string;
    rooms: DungeonRoomInfo[];
    from: number;
    at: number;
    steps: CrawlStep[];
    text?: string;
  } | null = null;
  const pushCrawl = (end: CrawlItem['end'], lastId: number, extra: Partial<CrawlItem> = {}) => {
    if (!crawl) return;
    items.push({
      kind: 'crawl',
      name: crawl.name,
      rooms: crawl.rooms,
      from: crawl.from,
      to: end === 'chest' ? crawl.rooms.length : crawl.at,
      steps: crawl.steps,
      end,
      ...(crawl.text ? { text: crawl.text } : {}),
      lastId,
      ...extra,
    });
    crawl.steps = [];
    crawl.text = undefined;
    crawl.from = crawl.at;
  };

  for (const e of entries) {
    const p = e.payload;
    if (e.kind === 'enter_dungeon' && Array.isArray(p.rooms)) {
      flushRun();
      flushLines();
      crawl = {
        name: String(p.name),
        rooms: p.rooms as DungeonRoomInfo[],
        from: -1,
        at: 0,
        steps: [],
        text: formatFeedEvent({ at: e.at, kind: e.kind, payload: p }),
      };
      continue;
    }
    if (crawl) {
      if (e.kind === 'fight' && p.context === 'dungeon') {
        pushCrawl('fight', e.id - 1, { fight: String(p.title ?? 'Fight') });
        items.push(fightItem(e));
        continue;
      }
      if (e.kind === 'dungeon_room') {
        crawl.steps.push({
          room: crawl.at,
          kind: String(p.kind),
          text: String(p.text),
          effect: (p.effect as CrawlStep['effect']) ?? 'none',
          ...(p.gold ? { gold: Number(p.gold) } : {}),
          ...(Array.isArray(p.items) && p.items.length ? { items: p.items as string[] } : {}),
        });
        continue;
      }
      if (e.kind === 'dungeon_progress') {
        crawl.at = Number(p.stage);
        continue;
      }
      if (e.kind === 'rest') {
        crawl.steps.push({
          room: crawl.at,
          kind: 'rest',
          text: 'The party rests.',
          effect: 'heal',
        });
        continue;
      }
      if (e.kind === 'dungeon_cleared') {
        crawl.text = formatFeedEvent({ at: e.at, kind: e.kind, payload: p });
        pushCrawl('chest', e.id, {
          chest: (p.chest as Array<{ name: string; rarity: string }> | undefined) ?? [],
        });
        crawl = null;
        continue;
      }
      if (e.kind === 'defeat' || e.kind === 'party_lost') {
        if (crawl.steps.length > 0) pushCrawl('defeat', e.id - 1);
        crawl = null;
        // The defeat itself still shows as a card.
      }
    }
    if (e.kind === 'fight') {
      if (collapse && !isNotable(p)) {
        flushLines();
        run.n += 1;
        run.xp += Number(p.xp ?? 0);
        run.gold += Number(p.gold ?? 0);
        run.loot += Array.isArray(p.loot) ? p.loot.length : 0;
        run.lastId = e.id;
        continue;
      }
      flushRun();
      flushLines();
      items.push(fightItem(e));
      continue;
    }
    if (collapse && CHATTER.has(e.kind)) continue;
    if (SUMMARISED.has(e.kind)) continue;
    flushRun();
    lines.push(formatFeedEvent({ at: e.at, kind: e.kind, payload: e.payload }));
    if (BAD.has(e.kind)) tone = 'bad';
    else if (GOOD.has(e.kind) && tone !== 'bad') tone = 'good';
    linesLast = e.id;
  }
  flushRun();
  flushLines();

  // Entries that were dropped (collapsed chatter) still count as watched.
  const last = entries[entries.length - 1];
  const tail = items[items.length - 1];
  if (last && tail && tail.lastId < last.id) tail.lastId = last.id;
  return items;
}
