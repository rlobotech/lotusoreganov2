import { runCombat, samples, type CombatEvent } from '@game/engine';
import { describe, expect, it } from 'vitest';
import {
  bodyHeight,
  footCentre,
  footHalf,
  frontOffset,
  headroom,
  hitDistance,
  sizeOf,
} from '../src/viewer/footprint.ts';
import { arenaBounds, gridToScreen, UNIT_H } from '../src/viewer/iso.ts';
import { Playback } from '../src/viewer/playback.ts';
import { buildTimeline } from '../src/viewer/state.ts';

describe('where a big unit is drawn', () => {
  it('stands a single tile exactly where it always stood', () => {
    expect(footCentre(3, 2)).toEqual(gridToScreen(3, 2));
    expect(footCentre(3, 2, 1)).toEqual(gridToScreen(3, 2));
    expect(frontOffset(1)).toBe(0);
    expect(bodyHeight(1)).toBe(28);
    expect(sizeOf({})).toBe(1);
  });

  it('puts the feet of a 2x2 unit in the middle of its four tiles', () => {
    const c = footCentre(4, 3, 2);
    // The middle of the square (4..5, 3..4) is the middle of its four tile centres.
    const tiles = [gridToScreen(4, 3), gridToScreen(5, 3), gridToScreen(4, 4), gridToScreen(5, 4)];
    expect(c.x).toBeCloseTo(tiles.reduce((s, t) => s + t.x, 0) / 4);
    expect(c.y).toBeCloseTo(tiles.reduce((s, t) => s + t.y, 0) / 4);
    // It is drawn in front of what stands on its back tiles, behind what stands on its front ones.
    expect(frontOffset(2)).toBeCloseTo(11);
    expect(bodyHeight(2)).toBe(56);
    expect(footHalf(2)).toEqual({ x: 30, y: 22 });
  });

  it('makes only the little extra room a taller sprite needs above the arena', () => {
    expect(headroom(1)).toBe(UNIT_H);
    expect(headroom(2)).toBe(UNIT_H + 4);
    const normal = arenaBounds(10, 8);
    const tall = arenaBounds(10, 8, headroom(2));
    expect(normal.minY - tall.minY).toBe(4);
    expect(tall.maxY).toBe(normal.maxY);
  });
});

describe('tapping a unit', () => {
  it('works near the chest of a single tile, as before', () => {
    const u = { x: 3, y: 2 };
    const c = gridToScreen(3, 2);
    expect(hitDistance(u, c.x, c.y - 12)).toBe(0);
    expect(hitDistance(u, c.x + 20, c.y - 12)).toBeNull();
  });

  it('works anywhere on the four tiles of a huge unit, or on its body', () => {
    const u = { x: 4, y: 3, size: 2 };
    for (const [x, y] of [
      [4, 3],
      [5, 3],
      [4, 4],
      [5, 4],
    ] as const) {
      const t = gridToScreen(x, y);
      expect(hitDistance(u, t.x, t.y), `${x},${y}`).not.toBeNull();
    }
    const c = footCentre(4, 3, 2);
    expect(hitDistance(u, c.x, c.y - 40)).not.toBeNull(); // on the body
    expect(hitDistance(u, c.x + 60, c.y)).toBeNull(); // beside it
    expect(hitDistance(u, c.x, c.y + 40)).toBeNull(); // in front of its feet
  });
});

describe('a replay with a huge unit', () => {
  const input = samples.input(3);
  const first = input.units.findIndex((u) => u.team === 'enemy');
  const events = runCombat({
    ...input,
    units: input.units.map((u, i) =>
      i === first
        ? { ...u, size: 2, statuses: [{ id: 'trample', kind: 'trample' as const, duration: 1 }] }
        : u,
    ),
  }).events;

  it('gives the unit its size, and every other unit size 1', () => {
    const { states } = buildTimeline(events);
    const units = Object.values(states[0]!.units);
    expect(units.filter((u) => u.size === 2)).toHaveLength(1);
    expect(units.filter((u) => u.size === 1).length).toBe(units.length - 1);
  });

  it('shows the permanent status from the first moment, and a pushed unit keeps facing the same way', () => {
    const pb = new Playback(events);
    const big = Object.values(pb.states[0]!.units).find((u) => u.size === 2)!;
    // The status event comes right after the start, so by the first step it is on.
    expect(
      pb.states[pb.steps.findIndex((e) => e.t === 'round')]!.units[big.id]!.statuses,
    ).toContain('trample');
    const pushed = events.find(
      (e): e is Extract<CombatEvent, { t: 'move' }> => e.t === 'move' && !!e.forced,
    );
    if (pushed) {
      const i = pb.steps.indexOf(pushed);
      const before = pb.states[i]!.units[pushed.unit]!;
      const after = pb.states[i + 1]!.units[pushed.unit]!;
      expect(after.faceLeft).toBe(before.faceLeft);
      expect(after.x).toBe(pushed.path[pushed.path.length - 1]!.x);
    }
  });
});
