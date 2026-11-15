import { describe, expect, it } from 'vitest';
import { runCombat } from '../src/combat.ts';
import * as samples from '../src/samples.ts';
import type { CombatEvent } from '../src/types.ts';
import { unitDef } from './helpers.ts';

const starts = (events: CombatEvent[]) => {
  const e = events[0];
  if (e?.t !== 'start') throw new Error('no start');
  return Object.fromEntries(e.units.map((u) => [u.id, { x: u.x, y: u.y }]));
};

describe('a unit with its own start tile', () => {
  const fight = (aSpawn?: { x: number; y: number }) =>
    runCombat({
      seed: 3,
      arena: samples.arena,
      skills: samples.skills,
      units: [
        unitDef('a', 'party', ['attack'], [{ skill: 'attack' }], aSpawn ? { spawn: aSpawn } : {}),
        unitDef('b', 'party', ['attack'], [{ skill: 'attack' }]),
        unitDef('e', 'enemy', ['attack'], [{ skill: 'attack' }]),
      ],
    });

  it('starts there, and the others take the arena spawns that are left', () => {
    const at = starts(fight({ x: 0, y: 6 }).events);
    expect(at.a).toEqual({ x: 0, y: 6 });
    expect(at.b).toEqual({ x: 1, y: 2 });
  });

  it('a unit on the first spawn tile pushes the next unit to the second', () => {
    const at = starts(fight({ x: 1, y: 2 }).events);
    expect(at.a).toEqual({ x: 1, y: 2 });
    expect(at.b).toEqual({ x: 1, y: 3 });
  });

  it('a blocked or outside tile is ignored', () => {
    expect(starts(fight({ x: 5, y: 2 }).events).a).toEqual({ x: 1, y: 2 });
    expect(starts(fight({ x: 40, y: 2 }).events).a).toEqual({ x: 1, y: 2 });
  });
});
