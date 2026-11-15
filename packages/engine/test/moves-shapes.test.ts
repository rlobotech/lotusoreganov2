import { describe, expect, it } from 'vitest';
import { runCombat } from '../src/combat.ts';
import { chargePath, coneTiles, makeGrid, rayTiles } from '../src/grid.ts';
import type { CombatEvent, SkillDef, UnitDef } from '../src/types.ts';
import { melee, openArena, unitDef } from './helpers.ts';

const arena = openArena(10, 7);
const grid = makeGrid(arena);

const hit = (over: Partial<SkillDef>): SkillDef => ({
  id: 'x',
  name: 'X',
  kind: 'damage',
  source: 'weapon',
  attr: 'str',
  power: 1,
  range: 1,
  manaCost: 0,
  cooldown: 0,
  side: 'enemy',
  ...over,
});

/** One fight where `a` uses `skill` on its first turn (it acts first), against the given enemies. */
function firstTurn(skill: SkillDef, a: Partial<UnitDef>, foes: UnitDef[]) {
  const hero = unitDef('a', 'party', [skill.id], [{ skill: skill.id }], {
    spawn: { x: 1, y: 3 },
    hp: 10_000,
    initiative: 99,
    model: 'hero',
    ...a,
  } as Partial<UnitDef>);
  const events = runCombat({
    seed: 3,
    arena,
    units: [hero, ...foes],
    skills: { attack: melee, [skill.id]: skill },
  }).events;
  // The hero's first turn, up to the next one.
  const start = events.findIndex((e) => e.t === 'turn' && e.unit === 'a');
  const end = events.findIndex((e, i) => i > start && e.t === 'turn');
  return events.slice(start, end > 0 ? end : undefined);
}

const foe = (id: string, x: number, y: number, over: Partial<UnitDef> = {}) =>
  unitDef(id, 'enemy', [], [], {
    spawn: { x, y },
    attributes: { str: 1, dex: 1, int: 1, vit: 300, energy: 1 },
    ...over,
  });

const moves = (events: CombatEvent[], id: string) =>
  events.filter((e): e is Extract<CombatEvent, { t: 'move' }> => e.t === 'move' && e.unit === id);
const hitIds = (events: CombatEvent[]) =>
  events
    .filter((e): e is Extract<CombatEvent, { t: 'damage' }> => e.t === 'damage')
    .map((e) => e.target)
    .sort();

describe('grid shapes', () => {
  it('a ray runs straight and stops at the edge', () => {
    expect(rayTiles(grid, { x: 1, y: 3 }, { x: 4, y: 3 }, 3)).toEqual([
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
    ]);
    expect(rayTiles(grid, { x: 1, y: 3 }, { x: 2, y: 4 }, 10)).toEqual([
      { x: 2, y: 4 },
      { x: 3, y: 5 },
      { x: 4, y: 6 },
    ]);
  });

  it('a cone widens in the aimed direction only', () => {
    const tiles = coneTiles(grid, { x: 1, y: 3 }, { x: 2, y: 3 }, 2);
    const has = (x: number, y: number) => tiles.some((t) => t.x === x && t.y === y);
    expect(has(2, 3)).toBe(true);
    expect(has(3, 1)).toBe(true);
    expect(has(3, 5)).toBe(true);
    expect(has(0, 3)).toBe(false);
    expect(has(1, 4)).toBe(false);
  });

  it('a charge needs a clear run', () => {
    expect(chargePath(grid, { x: 1, y: 3 }, { x: 5, y: 3 }, new Set(), 6)).toEqual([
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
    ]);
    const blocked = new Set([3 * grid.width + 3]);
    expect(chargePath(grid, { x: 1, y: 3 }, { x: 5, y: 3 }, blocked, 6)).toBeNull();
  });
});

describe('moving skills', () => {
  it('a charge runs to the target, hits it, pushes it and knocks it down against a wall', () => {
    const skill = hit({
      id: 'charge',
      source: 'spell',
      range: 6,
      charge: true,
      push: { distance: 3, knockdown: true },
    });
    const events = firstTurn(skill, {}, [foe('e', 7, 3)]);
    const run = moves(events, 'a')[0]!;
    expect(run.style).toBe('charge');
    expect(run.path[run.path.length - 1]).toEqual({ x: 6, y: 3 });
    expect(hitIds(events)).toContain('e');
    // Pushed 2 of 3 tiles before the edge of the arena: knocked down.
    expect(moves(events, 'e')[0]!.path).toEqual([
      { x: 8, y: 3 },
      { x: 9, y: 3 },
    ]);
    expect(events.some((e) => e.t === 'status' && e.unit === 'e' && e.status === 'knockdown')).toBe(
      true,
    );
  });

  it('a hook pulls the target next to the caster', () => {
    const skill = hit({ id: 'hook', range: 6, source: 'spell', pull: { distance: 5 } });
    const events = firstTurn(skill, {}, [foe('e', 6, 3)]);
    const pulled = moves(events, 'e')[0]!;
    expect(pulled.style).toBe('pull');
    expect(pulled.path[pulled.path.length - 1]).toEqual({ x: 2, y: 3 });
  });

  it('a leap lands beside the target and hits around it', () => {
    const skill = hit({ id: 'leap', range: 5, leap: true, radius: 1, source: 'spell' });
    const events = firstTurn(skill, {}, [foe('e', 5, 3), foe('f', 6, 3)]);
    expect(moves(events, 'a')[0]!.style).toBe('leap');
    expect(hitIds(events)).toEqual(['e']);
  });

  it('a blink jumps to the tile farthest from the enemies', () => {
    const skill: SkillDef = {
      ...hit({ id: 'blink', range: 4, side: 'self', kind: 'status', source: 'spell' }),
      blink: true,
    };
    const events = firstTurn(skill, { spawn: { x: 5, y: 3 } }, [foe('e', 6, 3)]);
    const jump = moves(events, 'a')[0]!;
    expect(jump.style).toBe('blink');
    expect(jump.path[0]!.x).toBe(1);
  });

  it('a swap trades places', () => {
    const skill = hit({ id: 'swap', range: 6, source: 'spell', swap: true });
    const events = firstTurn(skill, {}, [foe('e', 6, 2)]);
    expect(moves(events, 'a')[0]!.path).toEqual([{ x: 6, y: 2 }]);
    expect(moves(events, 'e')[0]!.path).toEqual([{ x: 1, y: 3 }]);
  });
});

describe('shapes', () => {
  it('a line hits everyone in it', () => {
    const skill = hit({ id: 'spear', range: 6, source: 'spell', shape: 'line' });
    const events = firstTurn(skill, {}, [foe('e', 3, 3), foe('f', 5, 3), foe('g', 5, 5)]);
    expect(hitIds(events)).toEqual(['e', 'f']);
  });

  it('a cone hits the fan in front', () => {
    const skill = hit({ id: 'slam', range: 3, source: 'spell', shape: 'cone' });
    const events = firstTurn(skill, {}, [foe('e', 2, 3), foe('f', 4, 1), foe('g', 1, 6)]);
    expect(hitIds(events)).toEqual(['e', 'f']);
  });

  it('a ring hits everyone around the caster', () => {
    const skill = hit({ id: 'nova', range: 2, source: 'spell', shape: 'ring' });
    const events = firstTurn(skill, {}, [foe('e', 2, 3), foe('f', 3, 5), foe('g', 6, 3)]);
    expect(hitIds(events)).toEqual(['e', 'f']);
  });
});
