import type { SkillInfo } from '@game/shared';
import { describe, expect, it } from 'vitest';
import { bookSkills, newSkillNames, readProblem } from '../src/lib/inventory/books.ts';
import { canDrop, decodeTarget, encodeTarget, samePlace } from '../src/lib/inventory/itemUi.ts';

const skill = (id: string, home: string, row: number, col: number): SkillInfo =>
  ({ id, name: id.toUpperCase(), home, row, col }) as SkillInfo;
const SKILLS = [
  skill('stab', 'rogue', 2, 1),
  skill('dash', 'rogue', 1, 2),
  skill('dagger_mastery', 'rogue', 1, 0),
  skill('nick', 'rogue', 1, 1),
  skill('ember', 'mage', 1, 0),
];
const hero = (skills: string[], mine = true) => ({ name: 'Lyra', skills, mine });
const book = { teachesClass: 'rogue' };

describe('class books in the inventory', () => {
  it('teach row 1 of the class, left to right', () => {
    expect(bookSkills('rogue', SKILLS).map((s) => s.id)).toEqual([
      'dagger_mastery',
      'nick',
      'dash',
    ]);
  });

  it('can be read by a hero that does not know all of row 1', () => {
    expect(readProblem(hero(['ember']), book, SKILLS)).toBeNull();
    expect(readProblem(hero(['ember', 'dash']), book, SKILLS)).toBeNull();
    expect(newSkillNames(hero(['ember', 'dash']), book, SKILLS)).toEqual([
      'DAGGER_MASTERY',
      'NICK',
    ]);
  });

  it('are refused for a hero that knows the whole row, someone else’s hero and things that are no books', () => {
    expect(readProblem(hero(['dagger_mastery', 'nick', 'dash']), book, SKILLS)).toMatch(
      /already knows the Rogue skills/,
    );
    expect(readProblem(hero([], false), book, SKILLS)).toMatch(/another player/);
    expect(readProblem(hero([]), {}, SKILLS)).toMatch(/not a skill book/);
  });

  it('are dropped on a hero: only books, and never counted as a move', () => {
    const target = { kind: 'read' as const, memberId: 'm2' };
    expect(canDrop({ slot: undefined, teachesClass: 'rogue' }, target)).toBe(true);
    expect(canDrop({ slot: 'weapon' }, target)).toBe(false);
    expect(canDrop({ slot: undefined }, target)).toBe(false);
    expect(samePlace({ kind: 'bag' }, target)).toBe(false);
    expect(samePlace({ kind: 'personal', memberId: 'm2' }, target)).toBe(false);
    expect(decodeTarget(encodeTarget(target))).toEqual(target);
    expect(decodeTarget('{"kind":"read"}')).toBeNull();
  });
});
