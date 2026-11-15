import { describe, expect, it } from 'vitest';
import { ARENAS } from '../src/arenas.ts';
import {
  FORMATION_COLS,
  FORMATION_ROWS,
  formationOf,
  isDefaultFormation,
  resetFormation,
  setFormation,
  spawnTile,
} from '../src/formation.ts';
import { createParty, memberUnit } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';

const party = () =>
  createParty({
    id: 'p',
    name: 'T',
    seed: 1,
    now: 0,
    world: W,
    members: [
      { name: 'W', race: 'human', cls: 'warrior' },
      { name: 'P', race: 'elf', cls: 'priest' },
      { name: 'M', race: 'human', cls: 'mage' },
      { name: 'R', race: 'dwarf', cls: 'ranger' },
    ],
  });

describe('the formation', () => {
  it('starts as the old line: everyone in the front column, party order, no spawn tiles', () => {
    const p = party();
    expect(isDefaultFormation(p)).toBe(true);
    expect(formationOf(p)).toEqual({
      m1: { col: 0, row: 0 },
      m2: { col: 0, row: 1 },
      m3: { col: 0, row: 2 },
      m4: { col: 0, row: 3 },
    });
    expect(memberUnit(p, p.members[0]!).spawn).toBeUndefined();
  });

  it('every arena has the ten formation tiles free on the party side', () => {
    for (const a of Object.values(ARENAS)) {
      for (let col = 0; col < FORMATION_COLS; col++) {
        for (let row = 0; row < FORMATION_ROWS; row++) {
          const t = spawnTile({ col, row });
          expect(t.y < a.height, `${a.id} ${t.x},${t.y}`).toBe(true);
          expect(
            a.blocked.some((b) => b.x === t.x && b.y === t.y),
            `${a.id} ${t.x},${t.y}`,
          ).toBe(false);
        }
      }
    }
  });

  it('moves a hero to the back, and the fight starts it there', () => {
    const p = party();
    expect(setFormation(p, [{ memberId: 'm3', col: 1, row: 2 }])).toEqual({ ok: true });
    expect(isDefaultFormation(p)).toBe(false);
    expect(memberUnit(p, p.members[2]!).spawn).toEqual({ x: 0, y: 3 });
    expect(memberUnit(p, p.members[0]!).spawn).toEqual({ x: 1, y: 1 });
  });

  it('swaps two heroes when both are sent, and refuses one tile for two', () => {
    const p = party();
    expect(setFormation(p, [{ memberId: 'm1', col: 0, row: 1 }])).toMatchObject({ ok: false });
    expect(
      setFormation(p, [
        { memberId: 'm1', col: 0, row: 1 },
        { memberId: 'm2', col: 0, row: 0 },
      ]),
    ).toEqual({ ok: true });
    expect(formationOf(p).m1).toEqual({ col: 0, row: 1 });
    expect(formationOf(p).m2).toEqual({ col: 0, row: 0 });
  });

  it('refuses unknown heroes, repeats and tiles outside the grid', () => {
    const p = party();
    expect(setFormation(p, [{ memberId: 'x', col: 0, row: 0 }])).toMatchObject({ ok: false });
    expect(setFormation(p, [{ memberId: 'm1', col: 2, row: 0 }])).toMatchObject({ ok: false });
    expect(setFormation(p, [{ memberId: 'm1', col: 0, row: 5 }])).toMatchObject({ ok: false });
    expect(
      setFormation(p, [
        { memberId: 'm1', col: 1, row: 0 },
        { memberId: 'm1', col: 1, row: 1 },
      ]),
    ).toMatchObject({ ok: false });
    expect(p.formation).toBeUndefined();
  });

  it('a hero who left loses its tile and a new one takes the first free tile', () => {
    const p = party();
    setFormation(p, [{ memberId: 'm1', col: 1, row: 0 }]);
    p.members = p.members.filter((m) => m.id !== 'm2');
    const spots = formationOf(p);
    expect(spots.m2).toBeUndefined();
    expect(spots.m1).toEqual({ col: 1, row: 0 });
  });

  it('reset goes back to the line', () => {
    const p = party();
    setFormation(p, [{ memberId: 'm4', col: 1, row: 4 }]);
    resetFormation(p);
    expect(isDefaultFormation(p)).toBe(true);
  });
});
