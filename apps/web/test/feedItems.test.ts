import type { FeedEntry } from '@game/shared';
import { describe, expect, it } from 'vitest';
import { buildFeedItems, COLLAPSE_ABOVE } from '../src/lib/feedItems.ts';

let id = 0;
const entry = (
  kind: string,
  payload: Record<string, unknown> = {},
  replayId: number | null = null,
): FeedEntry => ({
  id: ++id,
  at: id * 1000,
  kind,
  payload,
  replayId,
});
const win = (over: Record<string, unknown> = {}) =>
  entry(
    'fight',
    {
      title: 'Greenwood: Goblin pack',
      outcome: 'victory',
      rounds: 5,
      xp: 100,
      gold: 20,
      loot: [],
      fallen: [],
      context: 'wild',
      boss: false,
      ...over,
    },
    id + 100,
  );

describe('buildFeedItems', () => {
  it('returns nothing for an empty feed', () => {
    expect(buildFeedItems([])).toEqual([]);
  });

  it('keeps every fight and merges the events between them into cards', () => {
    id = 0;
    const entries = [
      entry('travel', { hexes: 2 }),
      entry('arrive', { name: 'Oakhaven' }),
      win(),
      entry('rest', { ticks: 12, forced: false }),
      entry('level_up', { level: 2 }),
      win(),
    ];
    const items = buildFeedItems(entries);
    expect(items.map((i) => i.kind)).toEqual(['card', 'fight', 'card', 'fight']);
    const first = items[0]!;
    expect(first.kind === 'card' && first.lines).toHaveLength(2);
    const second = items[2]!;
    // The level-up is on the summary pages, not in the card.
    expect(second.kind === 'card' && second.lines).toHaveLength(1);
    const fight = items[1]!;
    expect(fight.kind === 'fight' && fight.replayId).not.toBeNull();
    expect(fight.kind === 'fight' && fight.subtitle).toContain('Victory in 5 rounds');
  });

  it('item ids never go backwards and the last item covers the whole feed', () => {
    id = 0;
    const entries = [entry('travel'), win(), entry('rest'), win(), entry('travel')];
    const items = buildFeedItems(entries);
    for (let i = 1; i < items.length; i++)
      expect(items[i]!.lastId).toBeGreaterThanOrEqual(items[i - 1]!.lastId);
    expect(items[items.length - 1]!.lastId).toBe(entries[entries.length - 1]!.id);
  });

  it('marks defeats as setbacks', () => {
    id = 0;
    const items = buildFeedItems([
      win({ outcome: 'defeat' }),
      entry('defeat', { goldLost: 10, itemsLost: [], city: 'Oakhaven' }),
    ]);
    const card = items[1]!;
    expect(card.kind === 'card' && card.tone).toBe('bad');
    expect(card.kind === 'card' && card.title).toBe('Setback');
  });

  describe('long absences', () => {
    function longFeed() {
      id = 0;
      const e: FeedEntry[] = [];
      for (let i = 0; i < COLLAPSE_ABOVE + 20; i++) {
        e.push(entry('travel', { hexes: 1 }));
        e.push(win());
      }
      e.splice(
        10,
        0,
        win({ outcome: 'defeat', title: 'Goblin King' }),
        entry('defeat', { goldLost: 5, itemsLost: [], city: 'Oakhaven' }),
      );
      e.splice(30, 0, win({ boss: true, title: 'Boss fight' }));
      e.push(entry('rest', { ticks: 10, forced: false }));
      return e;
    }

    it('rolls routine victories into summaries and keeps the notable fights', () => {
      const entries = longFeed();
      const items = buildFeedItems(entries);
      const fights = items.filter((i) => i.kind === 'fight');
      expect(fights.map((f) => f.kind === 'fight' && f.title)).toEqual([
        'Goblin King',
        'Boss fight',
      ]);
      const summaries = items.filter((i) => i.kind === 'card' && i.title === 'Routine hunting');
      expect(summaries.length).toBeGreaterThan(0);
      expect(items.length).toBeLessThan(entries.length / 3);
    });

    it('summaries add up the routine fights exactly', () => {
      const entries = longFeed();
      const routine = entries.filter(
        (e) => e.kind === 'fight' && e.payload.outcome === 'victory' && !e.payload.boss,
      );
      const items = buildFeedItems(entries);
      let n = 0;
      let xp = 0;
      for (const i of items) {
        if (i.kind === 'card' && i.title === 'Routine hunting') {
          n += Number(/^(\d+) fights won/.exec(i.lines[0]!)![1]);
          xp += Number(/\+(\d+) xp/.exec(i.lines[1]!)![1]);
        }
      }
      expect(n).toBe(routine.length);
      expect(xp).toBe(routine.length * 100);
    });

    it('drops travel and rest chatter but still counts it as watched', () => {
      const entries = longFeed();
      const items = buildFeedItems(entries);
      expect(
        items.some((i) => i.kind === 'card' && i.lines.some((l) => l.startsWith('Travelled'))),
      ).toBe(false);
      expect(items[items.length - 1]!.lastId).toBe(entries[entries.length - 1]!.id);
    });

    it('keeps loot of rare quality and fights where someone fell', () => {
      id = 0;
      const e: FeedEntry[] = [];
      for (let i = 0; i < COLLAPSE_ABOVE + 3; i++) e.push(win());
      e.push(win({ title: 'Lucky', loot: [{ name: 'X', rarity: 'epic' }] }));
      e.push(win({ title: 'Costly', fallen: ['Kesh'] }));
      const titles = buildFeedItems(e)
        .filter((i) => i.kind === 'fight')
        .map((i) => i.kind === 'fight' && i.title);
      expect(titles).toEqual(['Lucky', 'Costly']);
    });
  });

  it('keeps what the summary pages show out of the cards, and never counts left-behind items', () => {
    id = 0;
    const one = buildFeedItems([
      win({ missed: ['Rusty Sword'] }),
      entry('bag_full', { missed: ['Rusty Sword'] }),
      entry('level_up', { level: 3, gained: 1 }),
      entry('quest_completed', { name: 'Wolves', xp: 5, gold: 5 }),
    ]);
    expect(one).toHaveLength(1);
    expect((one[0] as { subtitle: string }).subtitle).toContain('bag full');
    expect(one[0]!.lastId).toBe(4);

    const many = Array.from({ length: COLLAPSE_ABOVE + 3 }, () => [
      win({ missed: ['Worn Boots', 'Copper Ring'] }),
      entry('bag_full', { missed: ['Worn Boots', 'Copper Ring'] }),
    ]).flat();
    const cards = buildFeedItems(many);
    expect(cards).toHaveLength(1);
    expect(JSON.stringify(cards[0])).not.toContain('left behind');
  });
});

describe('dungeon runs', () => {
  const rooms = [
    { name: 'Entrance', kind: 'fight', boss: false },
    { name: 'Trapped corridor', kind: 'trap', boss: false },
    { name: 'Hall', kind: 'fight', boss: false },
    { name: 'Old shrine', kind: 'shrine', boss: false },
    { name: 'Lair', kind: 'fight', boss: true },
  ];
  const dfight = (title: string, outcome = 'victory') =>
    win({ title, context: 'dungeon', outcome }) as FeedEntry;

  it('turns a run into corridor stretches between its fights, ending at the chest', () => {
    const entries = [
      entry('enter_dungeon', { name: 'Barrow', stages: 5, recommendedLevel: 2, rooms }),
      dfight('Barrow: Entrance'),
      entry('dungeon_progress', { name: 'Barrow', stage: 1, total: 5 }),
      entry('dungeon_room', { kind: 'trap', text: 'Darts fly.', effect: 'hurt' }),
      entry('dungeon_progress', { name: 'Barrow', stage: 2, total: 5 }),
      dfight('Barrow: Hall'),
      entry('dungeon_progress', { name: 'Barrow', stage: 3, total: 5 }),
      entry('rest', { ticks: 12 }),
      entry('dungeon_room', { kind: 'shrine', text: 'Healed.', effect: 'heal' }),
      entry('dungeon_progress', { name: 'Barrow', stage: 4, total: 5 }),
      dfight('Barrow: Lair'),
      entry('dungeon_cleared', {
        name: 'Barrow',
        gold: 10,
        xp: 20,
        chest: [{ name: 'Epic Blade', rarity: 'epic', itemLevel: 3 }],
      }),
    ];
    const items = buildFeedItems(entries);
    expect(items.map((i) => i.kind)).toEqual([
      'crawl',
      'fight',
      'crawl',
      'fight',
      'crawl',
      'fight',
      'crawl',
    ]);
    const [first, , second, , third, , last] = items as Array<
      Extract<(typeof items)[0], { kind: 'crawl' }>
    >;
    expect(first).toMatchObject({ from: -1, to: 0, end: 'fight', steps: [] });
    expect(first!.text).toContain('Entered Barrow');
    expect(second).toMatchObject({ from: 0, to: 2, end: 'fight' });
    expect(second!.steps).toEqual([{ room: 1, kind: 'trap', text: 'Darts fly.', effect: 'hurt' }]);
    expect(third!.steps.map((s) => s.kind)).toEqual(['rest', 'shrine']);
    expect(third).toMatchObject({ from: 2, to: 4 });
    expect(last).toMatchObject({ from: 4, to: 5, end: 'chest' });
    expect(last!.chest![0]!.rarity).toBe('epic');
  });

  it('a run seen from the middle stays as cards', () => {
    const items = buildFeedItems([
      entry('dungeon_room', { kind: 'trap', text: 'Darts fly.', effect: 'hurt' }),
      entry('dungeon_progress', { name: 'Barrow', stage: 2, total: 5 }),
    ]);
    expect(items.map((i) => i.kind)).toEqual(['card']);
  });
});
