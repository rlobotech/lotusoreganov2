import type { CityListEntry, QuestInfo } from '@game/shared';
import { describe, expect, it } from 'vitest';
import {
  boardOf,
  firstCity,
  progressText,
  questProgress,
  questTip,
} from '../src/lib/manage/citiesView.ts';

const city = (id: string, over: Partial<CityListEntry> = {}): CityListEntry => ({
  id,
  name: id,
  here: false,
  visited: false,
  teleportCost: null,
  quests: { available: 0, active: 0, locked: 0, completed: 0 },
  ...over,
});

const quest = (over: Partial<QuestInfo>): QuestInfo => ({
  id: 'q',
  name: 'Rats',
  description: 'Clear the cellar.',
  minLevel: 1,
  giver: 'oak',
  giverName: 'Oak',
  repeatable: false,
  status: 'available',
  objectives: [{ label: 'Kill rats', progress: 3, target: 10, done: false }],
  reward: { gold: 10, xp: 5 },
  ...over,
});

describe('the Cities tab', () => {
  it('starts on the city the party is in, else a visited one', () => {
    expect(firstCity([city('a'), city('b', { visited: true }), city('c', { here: true })])).toBe(
      'c',
    );
    expect(firstCity([city('a'), city('b', { visited: true })])).toBe('b');
    expect(firstCity([])).toBeNull();
  });

  it('shows progress for one or several objectives', () => {
    const one = quest({});
    expect(progressText(one)).toBe('3/10');
    expect(questProgress(one)).toBeCloseTo(0.3);
    const two = quest({
      objectives: [
        { label: 'A', progress: 1, target: 1, done: true },
        { label: 'B', progress: 0, target: 1, done: false },
      ],
    });
    expect(progressText(two)).toBe('1/2');
  });

  it('a hover tip names the objectives, with progress for taken quests', () => {
    expect(questTip(quest({}))).toBe('Rats\nClear the cellar.\nKill rats');
    expect(questTip(quest({ status: 'active' }))).toContain('Kill rats: 3/10');
  });

  it('sorts the board of one city', () => {
    const qs = [
      quest({ id: '1' }),
      quest({ id: '2', status: 'locked' }),
      quest({ id: '3', status: 'completed' }),
      quest({ id: '4', giver: 'other' }),
    ];
    const b = boardOf(qs, 'oak');
    expect(b.available.map((q) => q.id)).toEqual(['1']);
    expect(b.locked.map((q) => q.id)).toEqual(['2']);
    expect(b.completed.map((q) => q.id)).toEqual(['3']);
  });
});
