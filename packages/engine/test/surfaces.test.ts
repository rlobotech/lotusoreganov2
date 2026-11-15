import { describe, expect, it } from 'vitest';
import { runCombat } from '../src/combat.ts';
import type { CombatEvent, SkillDef, UnitDef } from '../src/types.ts';
import { melee, openArena, unitDef } from './helpers.ts';

const arena = openArena(10, 7);

const spell = (over: Partial<SkillDef>): SkillDef => ({
  id: 'x',
  name: 'X',
  kind: 'damage',
  source: 'spell',
  attr: 'int',
  power: 5,
  range: 6,
  manaCost: 0,
  cooldown: 99,
  side: 'enemy',
  ...over,
});

const hero = (id: string, skills: string[], x: number, y: number, over: Partial<UnitDef> = {}) =>
  unitDef(
    id,
    'party',
    skills,
    skills.map((skill) => ({ skill })),
    {
      spawn: { x, y },
      model: 'hero',
      attributes: { str: 10, dex: 5, int: 10, vit: 300, energy: 10 },
      ...over,
    },
  );

const dummy = (id: string, x: number, y: number, over: Partial<UnitDef> = {}) =>
  unitDef(id, 'enemy', [], [], {
    spawn: { x, y },
    move: 0,
    attributes: { str: 1, dex: 1, int: 1, vit: 300, energy: 1 },
    ...over,
  });

function fight(units: UnitDef[], skills: SkillDef[], seed = 5): CombatEvent[] {
  return runCombat({
    seed,
    arena,
    units,
    skills: { attack: melee, ...Object.fromEntries(skills.map((s) => [s.id, s])) },
  }).events;
}

const statusOn = (events: CombatEvent[], unit: string, status: string) =>
  events.some((e) => e.t === 'status' && e.unit === unit && e.status === status && e.on);

describe('ground', () => {
  it('a firewall lays a line of burning ground that sets fire to who stands in it, then fades', () => {
    const wall = spell({
      id: 'wall',
      kind: 'status',
      shape: 'line',
      range: 5,
      surface: { kind: 'burning', rounds: 2 },
    });
    const events = fight([hero('a', ['wall'], 1, 3), dummy('e', 4, 3)], [wall]);
    const laid = events.find((e) => e.t === 'surface' && e.on) as Extract<
      CombatEvent,
      { t: 'surface' }
    >;
    expect(laid.kind).toBe('burning');
    expect(laid.tiles).toHaveLength(5);
    expect(statusOn(events, 'e', 'burn')).toBe(true);
    expect(events.some((e) => e.t === 'surface' && !e.on && e.kind === 'burning')).toBe(true);
  });

  it('fire on a poison cloud explodes', () => {
    const cloud = spell({
      id: 'cloud',
      kind: 'status',
      radius: 1,
      surface: { kind: 'poison', rounds: 3 },
    });
    const bolt = spell({ id: 'bolt', damageType: 'fire', cooldown: 0 });
    const events = fight([hero('a', ['cloud', 'bolt'], 1, 3), dummy('e', 5, 3)], [cloud, bolt]);
    expect(
      events.some((e) => e.t === 'damage' && e.skill === 'explosion' && e.target === 'e'),
    ).toBe(true);
  });

  it('wet and chilled freeze; lightning stuns a wet unit and runs through its water', () => {
    const rain = spell({
      id: 'rain',
      kind: 'status',
      radius: 1,
      surface: { kind: 'water', rounds: 3 },
    });
    const zap = spell({ id: 'zap', damageType: 'electric', cooldown: 0 });
    const events = fight(
      [hero('a', ['rain', 'zap'], 1, 3), dummy('e', 5, 3), dummy('f', 5, 4)],
      [rain, zap],
    );
    expect(statusOn(events, 'e', 'wet')).toBe(true);
    expect(statusOn(events, 'e', 'stun')).toBe(true);
    // f was not hit, but stands in the same water.
    expect(statusOn(events, 'f', 'stun')).toBe(true);

    const chill = spell({
      id: 'chill',
      kind: 'status',
      status: { id: 'chilled', kind: 'mark', duration: 2 },
    });
    const frozen = fight([hero('a', ['rain', 'chill'], 1, 3), dummy('e', 5, 3)], [rain, chill]);
    expect(statusOn(frozen, 'e', 'freeze')).toBe(true);
  });

  it('water puts out fire', () => {
    const rain = spell({
      id: 'rain',
      kind: 'status',
      radius: 1,
      surface: { kind: 'water', rounds: 3 },
    });
    const ignite = spell({
      id: 'ignite',
      kind: 'status',
      status: { id: 'burn', kind: 'dot', duration: 3, power: 5, damageType: 'fire' },
    });
    const events = fight([hero('a', ['rain', 'ignite'], 1, 3), dummy('e', 5, 3)], [rain, ignite]);
    expect(statusOn(events, 'e', 'burn')).toBe(false);
  });

  it('a trap roots the first enemy that steps in and is gone', () => {
    const trap = spell({
      id: 'trap',
      kind: 'status',
      side: 'enemy',
      surface: { kind: 'trap', rounds: 9, radius: 0 },
    });
    const events = fight([hero('a', ['trap'], 1, 3), dummy('e', 6, 3, { move: 3 })], [trap]);
    expect(statusOn(events, 'e', 'root')).toBe(true);
    expect(events.some((e) => e.t === 'surface' && !e.on && e.kind === 'trap')).toBe(true);
  });

  it('holy ground heals the owner side', () => {
    const consecrate = spell({
      id: 'consecrate',
      kind: 'status',
      side: 'self',
      range: 0,
      surface: { kind: 'holy', rounds: 3, radius: 1 },
    });
    const events = fight(
      [hero('a', ['consecrate'], 1, 3, { hp: 50 }), dummy('e', 8, 3)],
      [consecrate],
    );
    expect(statusOn(events, 'a', 'blessed')).toBe(true);
    expect(events.some((e) => e.t === 'heal' && e.target === 'a' && e.skill === 'blessed')).toBe(
      true,
    );
  });

  it('a corpse blows up and hurts the enemies around it', () => {
    const smash = spell({ id: 'smash', power: 200, cooldown: 0 });
    const blast = spell({ id: 'blast', corpseBlast: { pct: 50, radius: 1 }, cooldown: 0 });
    const events = fight(
      [
        hero('a', ['blast', 'smash'], 1, 3),
        dummy('weak', 5, 3, { attributes: { str: 1, dex: 1, int: 1, vit: 1, energy: 1 } }),
        dummy('e', 6, 3),
      ],
      [smash, blast],
    );
    const used = events.findIndex((e) => e.t === 'corpse' && e.unit === 'weak');
    expect(used).toBeGreaterThan(0);
    expect(
      events.slice(used).some((e) => e.t === 'damage' && e.skill === 'blast' && e.target === 'e'),
    ).toBe(true);
  });
});
