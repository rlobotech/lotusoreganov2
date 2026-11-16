import { describe, expect, it } from 'vitest';
import { runCombat } from '../src/combat.ts';
import type { ArenaDef, CombatEvent, RoomTrigger, UnitDef } from '../src/types.ts';
import { melee, openArena, unitDef } from './helpers.ts';

/**
 * An 8x5 field with a walled room in the top-left corner: two tiles inside, a door below them, and
 * walls around. Party on the left edge (below the room), enemies on the right.
 */
function arena(): ArenaDef {
  const a = openArena(8, 5, [{ x: 2, y: 0 }]);
  return {
    ...a,
    spawns: {
      party: [
        { x: 0, y: 3 },
        { x: 0, y: 4 },
      ],
      enemy: [
        { x: 7, y: 2 },
        { x: 7, y: 3 },
      ],
    },
    rooms: [
      {
        id: 'vault',
        tiles: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
        ],
        door: [{ x: 0, y: 1 }],
      },
    ],
  };
}

const strong = { attributes: { str: 30, dex: 10, int: 1, vit: 60, energy: 1 } };
const weak = { attributes: { str: 1, dex: 1, int: 1, vit: 1, energy: 1 } };
const tough = { attributes: { str: 1, dex: 1, int: 1, vit: 200, energy: 1 } };

function fight(
  enemies: UnitDef[],
  trigger?: RoomTrigger,
  hero: Partial<UnitDef> = strong,
): CombatEvent[] {
  return runCombat({
    seed: 3,
    arena: arena(),
    units: [unitDef('hero', 'party', ['attack'], [], hero), ...enemies],
    skills: { attack: melee },
    ...(trigger ? { roomTriggers: { vault: trigger } } : {}),
  }).events;
}

const waiter = (id: string, over: Partial<UnitDef> = weak) =>
  unitDef(id, 'enemy', ['attack'], [], { ...over, room: 'vault' });

const openAt = (events: CombatEvent[]) => events.findIndex((e) => e.t === 'room_open');
const acted = (events: CombatEvent[], id: string) =>
  events.findIndex((e) => (e.t === 'turn' && e.unit === id) || (e.t === 'move' && e.unit === id));

describe('hidden rooms', () => {
  it('units wait behind the wall: not in the start, not acting, until the room opens', () => {
    const ev = fight([unitDef('e', 'enemy', ['attack'], [], tough), waiter('w')], {
      kind: 'round',
      n: 3,
    });
    const start = ev[0] as Extract<CombatEvent, { t: 'start' }>;
    expect(start.units.map((u) => u.id)).toEqual(['hero', 'e']);
    expect(start.arena.rooms?.[0]?.id).toBe('vault');
    const open = openAt(ev);
    expect(open).toBeGreaterThan(0);
    // It opens at the start of round 3, before that round's order (which has the newcomer).
    const rounds = ev.filter((e): e is Extract<CombatEvent, { t: 'round' }> => e.t === 'round');
    expect(rounds[1]!.order).not.toContain('w');
    expect(rounds[2]!.order).toContain('w');
    expect(acted(ev, 'w')).toBeGreaterThan(open);
    const opened = ev[open] as Extract<CombatEvent, { t: 'room_open' }>;
    expect(opened.units.map((u) => u.id)).toEqual(['w']);
    expect(opened.units[0]).toMatchObject({ x: 0, y: 0 });
  });

  it('nobody walks through the closed room', () => {
    const ev = fight([unitDef('e', 'enemy', ['attack'], [], tough), waiter('w')], {
      kind: 'round',
      n: 40,
    });
    const open = openAt(ev);
    const before = open < 0 ? ev : ev.slice(0, open);
    for (const e of before) {
      if (e.t !== 'move') continue;
      for (const p of e.path) {
        expect([
          [0, 0],
          [1, 0],
          [0, 1],
        ]).not.toContainEqual([p.x, p.y]);
      }
    }
  });

  it('opens after a number of enemy deaths', () => {
    const ev = fight([unitDef('e', 'enemy', ['attack'], [], weak), waiter('w')], {
      kind: 'deaths',
      count: 1,
    });
    const death = ev.findIndex((e) => e.t === 'death' && e.unit === 'e');
    expect(death).toBeGreaterThan(0);
    expect(openAt(ev)).toBeGreaterThan(death);
  });

  it('opens when the strongest enemy drops below a share of its health', () => {
    const ev = fight([unitDef('boss', 'enemy', ['attack'], [], tough), waiter('w')], {
      kind: 'hp_below',
      pct: 90,
    });
    const open = openAt(ev);
    expect(open).toBeGreaterThan(0);
    const hits = ev.slice(0, open).filter((e) => e.t === 'damage' && e.target === 'boss').length;
    expect(hits).toBeGreaterThan(0);
  });

  it('when the last enemy outside falls, the room opens anyway and the fight goes on', () => {
    const ev = fight([unitDef('e', 'enemy', ['attack'], [], weak), waiter('w')]);
    const open = openAt(ev);
    const firstDeath = ev.findIndex((e) => e.t === 'death' && e.unit === 'e');
    expect(open).toBeGreaterThan(firstDeath);
    const end = ev.at(-1) as Extract<CombatEvent, { t: 'end' }>;
    // The victory needs the newcomer dead too.
    if (end.outcome === 'victory') {
      expect(ev.some((e) => e.t === 'death' && e.unit === 'w')).toBe(true);
    }
  });

  it('the same input gives the same fight', () => {
    const a = fight([unitDef('e', 'enemy', ['attack'], [], tough), waiter('w')], {
      kind: 'round',
      n: 2,
    });
    const b = fight([unitDef('e', 'enemy', ['attack'], [], tough), waiter('w')], {
      kind: 'round',
      n: 2,
    });
    expect(a).toEqual(b);
  });
});
