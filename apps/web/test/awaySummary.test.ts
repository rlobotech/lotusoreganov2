import type { FeedEntry } from '@game/shared';
import { describe, expect, it } from 'vitest';
import { buildAwaySummary } from '../src/lib/awaySummary.ts';

let id = 0;
const entry = (kind: string, payload: Record<string, unknown> = {}): FeedEntry => ({
  id: ++id,
  at: id * 1000,
  kind,
  payload,
  replayId: null,
});
const fight = (outcome: string, xp = 10, extra: Record<string, unknown> = {}) =>
  entry('fight', { outcome, xp, gold: 1, rounds: 3, ...extra });

describe('buildAwaySummary', () => {
  it('has nothing to say about an empty or quiet stretch', () => {
    expect(buildAwaySummary([])).toEqual([]);
    expect(buildAwaySummary([entry('travel', { hexes: 2 }), entry('rest', { ticks: 3 })])).toEqual(
      [],
    );
  });

  it('lists the quests that got done or could not be handed in', () => {
    const [o] = buildAwaySummary([
      entry('quest_done', { name: 'Pest control' }),
      entry('quest_waiting', { name: 'Pest control' }),
      entry('quest_waiting', { name: 'Pest control' }),
    ]);
    expect(o).toMatchObject({ finished: ['Pest control'], waiting: ['Pest control'] });
  });

  it('does not list a handed-in quest as waiting', () => {
    const [o] = buildAwaySummary([
      entry('quest_done', { name: 'Pest control' }),
      entry('quest_completed', { name: 'Pest control', xp: 10 }),
    ]);
    expect(o).toMatchObject({ quests: ['Pest control'], finished: [], waiting: [] });
  });

  it('counts levels, experience, fights won and lost, and names the quests', () => {
    id = 0;
    const [o] = buildAwaySummary([
      fight('victory', 20),
      fight('victory', 30),
      fight('defeat', 0),
      fight('draw', 0),
      entry('level_up', { level: 4, gained: 2 }),
      entry('quest_completed', { name: 'Wolves of Greenwood', xp: 50, gold: 5 }),
      entry('quest_completed', { name: 'Lost Ring', xp: 25, gold: 5 }),
      entry('dungeon_cleared', { name: 'Crypt', xp: 100, gold: 9 }),
      entry('level_up', { level: 5, gained: 1 }),
    ]);
    expect(o).toEqual({
      kind: 'overview',
      levels: 3,
      level: 5,
      xp: 20 + 30 + 50 + 25 + 100,
      won: 2,
      lost: 1,
      draws: 1,
      quests: ['Wolves of Greenwood', 'Lost Ring'],
      finished: [],
      waiting: [],
      bagFull: false,
    });
  });

  it('only says the bag is full, never how many items were left behind', () => {
    id = 0;
    const pages = buildAwaySummary([
      fight('victory', 10, { missed: ['Boots', 'Ring'] }),
      entry('bag_full', { missed: ['Boots', 'Ring'] }),
    ]);
    expect(pages[0]).toMatchObject({ kind: 'overview', bagFull: true });
    expect(JSON.stringify(pages)).not.toContain('Boots');
  });

  it('lists, for each character, the class trees that went up, and the skills learned', () => {
    id = 0;
    const pages = buildAwaySummary([
      entry('skill_level', {
        member: 'Kesh',
        skill: 'sword_slash',
        level: 3,
        from: 2,
        classLevels: { warrior: 9 },
      }),
      entry('skill_level', {
        member: 'Kesh',
        skill: 'sword_slash',
        level: 4,
        from: 3,
        classLevels: { warrior: 10 },
      }),
      entry('skill_level', {
        member: 'Mira',
        skill: 'ember',
        level: 2,
        from: 1,
        classLevels: { mage: 5 },
      }),
      entry('skill_learned', { member: 'Mira', skill: 'frost_shard', name: 'Ice Bolt' }),
    ]);
    expect(pages.map((p) => p.kind)).toEqual(['classes', 'skills']);
    expect(pages[0]).toEqual({
      kind: 'classes',
      members: [
        { member: 'Kesh', classes: [{ name: 'Warrior', gained: 2, level: 10 }] },
        { member: 'Mira', classes: [{ name: 'Mage', gained: 1, level: 5 }] },
      ],
    });
    expect(pages[1]).toEqual({
      kind: 'skills',
      members: [{ member: 'Mira', skills: ['Ice Bolt'] }],
    });
  });

  it('counts a skill for its home class only, and still shows old events without levels', () => {
    id = 0;
    const [p] = buildAwaySummary([
      entry('skill_level', { member: 'Kesh', skill: 'shadow_step', level: 2, from: 1 }),
    ]);
    const classes = (
      p as { members: Array<{ classes: Array<{ name: string; level: number | null }> }> }
    ).members[0]!.classes;
    expect(classes).toEqual([{ name: 'Rogue', gained: 1, level: null }]);
  });
});
