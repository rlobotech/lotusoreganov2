import { describe, expect, it } from 'vitest';
import { runCombat } from '../src/combat.ts';
import { validUnits } from '../src/gambit.ts';
import { isHarmful } from '../src/stats.ts';
import type { CombatEvent, SkillDef, StatusDef, UnitDef } from '../src/types.ts';
import { bolt, melee, openArena, stateOf, unitDef } from './helpers.ts';

const arena = openArena(8, 5);
const skills: Record<string, SkillDef> = { attack: melee, bolt };

function fight(units: UnitDef[], extra: Record<string, SkillDef> = {}, seed = 7) {
  return runCombat({ seed, arena, units, skills: { ...skills, ...extra } }).events;
}

const damageOn = (events: CombatEvent[], id: string) =>
  events.filter(
    (e): e is Extract<CombatEvent, { t: 'damage' }> => e.t === 'damage' && e.target === id,
  );

const forever = (def: StatusDef): StatusDef => def;

describe('new statuses', () => {
  it('defense changes the damage taken', () => {
    const a = unitDef('a', 'party', ['bolt'], [{ skill: 'bolt' }], { spawn: { x: 1, y: 2 } });
    const plain = unitDef('e', 'enemy', [], [], { spawn: { x: 5, y: 2 }, hp: 10_000 });
    const tough = {
      ...plain,
      statuses: [forever({ id: 'iron', kind: 'mod', duration: 1, stat: 'defense', amount: -50 })],
    };
    const before = damageOn(fight([a, plain]), 'e')[0]!.amount;
    const after = damageOn(fight([a, tough]), 'e')[0]!.amount;
    expect(after).toBeGreaterThan(0);
    expect(Math.abs(after - before / 2)).toBeLessThanOrEqual(1);
  });

  it('a shield takes the damage first', () => {
    const ward: SkillDef = {
      id: 'ward',
      name: 'Ward',
      kind: 'status',
      source: 'spell',
      attr: 'int',
      power: 10,
      range: 0,
      manaCost: 0,
      cooldown: 9,
      side: 'self',
      status: { id: 'shield', kind: 'shield', duration: 5, power: 200 },
    };
    const a = unitDef('a', 'party', ['ward'], [{ skill: 'ward' }], {
      spawn: { x: 1, y: 2 },
      attributes: { str: 10, dex: 5, int: 10, vit: 10, energy: 10 },
    });
    const e = unitDef('e', 'enemy', ['bolt'], [{ skill: 'bolt' }], { spawn: { x: 5, y: 2 } });
    const events = fight([{ ...a, initiative: 99 } as UnitDef, e], { ward });
    const hits = damageOn(events, 'a');
    expect(hits.some((h) => (h.absorbed ?? 0) > 0)).toBe(true);
  });

  it('a frozen unit skips its turns and shatters when hit', () => {
    const a = unitDef('a', 'party', ['bolt'], [{ skill: 'bolt' }], { spawn: { x: 1, y: 2 } });
    const e = unitDef('e', 'enemy', ['bolt'], [{ skill: 'bolt' }], {
      spawn: { x: 5, y: 2 },
      hp: 10_000,
      statuses: [{ id: 'freeze', kind: 'freeze', duration: 3 }],
    });
    const events = fight([a, e]);
    const first = damageOn(events, 'e')[0]!;
    expect(first.shatter).toBe(true);
    expect(
      events.some((x) => x.t === 'status' && x.unit === 'e' && x.status === 'freeze' && !x.on),
    ).toBe(true);
  });

  it('a scared unit only runs away', () => {
    const a = unitDef('a', 'party', ['attack'], [{ skill: 'attack' }], { spawn: { x: 2, y: 2 } });
    const e = unitDef('e', 'enemy', ['attack'], [{ skill: 'attack' }], {
      spawn: { x: 3, y: 2 },
      hp: 10_000,
      statuses: [{ id: 'fear', kind: 'fear', duration: 3 }],
    });
    const events = fight([a, e]);
    expect(events.some((x) => x.t === 'skip' && x.unit === 'e' && x.reason === 'fear')).toBe(true);
    expect(events.some((x) => x.t === 'skill' && x.unit === 'e')).toBe(false);
    expect(events.some((x) => x.t === 'move' && x.unit === 'e')).toBe(true);
  });

  it('a silenced unit casts no spells', () => {
    const a = unitDef('a', 'party', ['bolt'], [{ skill: 'bolt' }], { spawn: { x: 1, y: 2 } });
    const e = unitDef('e', 'enemy', ['bolt'], [{ skill: 'bolt' }], {
      spawn: { x: 5, y: 2 },
      statuses: [{ id: 'silence', kind: 'silence', duration: 3 }],
    });
    const events = fight([a, e]);
    expect(events.some((x) => x.t === 'skill' && x.unit === 'e')).toBe(false);
  });

  it('a taunted unit goes for the one who taunted it', () => {
    const challenge: SkillDef = {
      id: 'challenge',
      name: 'Challenge',
      kind: 'status',
      source: 'spell',
      attr: 'str',
      power: 10,
      range: 6,
      manaCost: 0,
      cooldown: 9,
      side: 'enemy',
      status: { id: 'taunt', kind: 'taunt', duration: 9 },
    };
    const near = unitDef('a', 'party', [], [], { spawn: { x: 3, y: 2 }, hp: 10_000 });
    const far = unitDef('b', 'party', ['challenge'], [{ skill: 'challenge' }], {
      spawn: { x: 0, y: 2 },
      hp: 10_000,
    });
    const e = unitDef('e', 'enemy', ['bolt'], [{ skill: 'bolt' }], { spawn: { x: 4, y: 2 } });
    const events = fight([near, far, e], { challenge });
    const taunted = events.findIndex(
      (x) => x.t === 'status' && x.unit === 'e' && x.status === 'taunt' && x.on,
    );
    expect(taunted).toBeGreaterThan(0);
    const later = events
      .slice(taunted)
      .filter((x): x is Extract<CombatEvent, { t: 'skill' }> => x.t === 'skill' && x.unit === 'e');
    expect(later.length).toBeGreaterThan(0);
    // Every bolt goes to the taunter while it stands (the nearer hero is never picked).
    expect(later[0]!.target).toBe('b');
    expect(later.slice(0, 2).every((x) => x.target === 'b')).toBe(true);
  });

  it('thorns hurt a melee attacker, and life steal heals', () => {
    const a = unitDef('a', 'party', ['attack'], [{ skill: 'attack' }], {
      spawn: { x: 2, y: 2 },
      hp: 50,
      statuses: [{ id: 'leech', kind: 'lifesteal', duration: 1, pct: 50, by: 'weapon' }],
    });
    const e = unitDef('e', 'enemy', [], [], {
      spawn: { x: 3, y: 2 },
      hp: 10_000,
      statuses: [{ id: 'spikes', kind: 'thorns', duration: 1, pct: 50 }],
    });
    const events = fight([a, e]);
    expect(damageOn(events, 'a').some((d) => d.skill === 'thorns')).toBe(true);
    expect(events.some((x) => x.t === 'heal' && x.target === 'a' && x.skill === 'lifesteal')).toBe(
      true,
    );
  });

  it('execute hits harder on a hurt target', () => {
    const exec: SkillDef = { ...bolt, id: 'exec', execute: { belowPct: 30, mult: 3 } };
    const a = unitDef('a', 'party', ['exec'], [{ skill: 'exec' }], { spawn: { x: 1, y: 2 } });
    const a2 = unitDef('a', 'party', ['bolt'], [{ skill: 'bolt' }], { spawn: { x: 1, y: 2 } });
    const e = unitDef('e', 'enemy', [], [], {
      spawn: { x: 5, y: 2 },
      attributes: { str: 10, dex: 5, int: 10, vit: 400, energy: 10 },
    });
    const big = stateOf(e, 5, 2).base.maxHp;
    const hurt = { ...e, hp: Math.floor(big * 0.2) };
    // Same seed: only the multiplier differs.
    const withExec = damageOn(fight([a, { ...hurt }], { exec }), 'e')[0]!.amount;
    const without = damageOn(fight([a2, { ...hurt }]), 'e')[0]!.amount;
    expect(withExec).toBeLessThan(hurt.hp);
    expect(Math.abs(withExec - without * 3)).toBeLessThanOrEqual(2);
  });

  it('a cleanse removes harmful statuses, and the AI only cleanses someone who needs it', () => {
    const poison: SkillDef = {
      ...bolt,
      id: 'venom',
      damageType: 'poison',
      status: { id: 'poison', kind: 'dot', duration: 5, power: 5, damageType: 'poison' },
    };
    const purify: SkillDef = {
      id: 'purify',
      name: 'Purify',
      kind: 'status',
      source: 'spell',
      attr: 'int',
      power: 10,
      range: 5,
      manaCost: 0,
      cooldown: 0,
      side: 'ally',
      cleanse: true,
    };
    const healer = unitDef('h', 'party', ['purify'], [{ skill: 'purify' }], {
      spawn: { x: 0, y: 1 },
      hp: 10_000,
    });
    const tank = unitDef('t', 'party', [], [], { spawn: { x: 1, y: 2 }, hp: 10_000 });
    const e = unitDef('e', 'enemy', ['venom'], [{ skill: 'venom' }], { spawn: { x: 5, y: 2 } });
    const events = fight([healer, tank, e], { venom: poison, purify });
    const cast = events.findIndex((x) => x.t === 'skill' && x.unit === 'h');
    expect(cast).toBeGreaterThan(0);
    expect(events.slice(cast).some((x) => x.t === 'status' && x.status === 'poison' && !x.on)).toBe(
      true,
    );

    expect(isHarmful({ id: 'p', kind: 'dot', duration: 1, power: 1, damageType: 'poison' })).toBe(
      true,
    );
    expect(isHarmful({ id: 'm', kind: 'mod', duration: 1, stat: 'damage', amount: 20 })).toBe(
      false,
    );
    expect(isHarmful({ id: 'd', kind: 'mod', duration: 1, stat: 'defense', amount: 20 })).toBe(
      true,
    );
    const h = stateOf(healer, 0, 1);
    const t = stateOf(tank, 1, 2);
    expect(validUnits([h, t], h, purify)).toEqual([]);
  });

  it('an aura gives its status to every ally for the whole fight', () => {
    const a = unitDef('a', 'party', [], [], {
      spawn: { x: 1, y: 1 },
      auras: [{ id: 'devotion', kind: 'mod', duration: 1, stat: 'defense', amount: -5 }],
    });
    const b = unitDef('b', 'party', [], [], { spawn: { x: 1, y: 3 } });
    const e = unitDef('e', 'enemy', [], [], { spawn: { x: 6, y: 2 } });
    const events = fight([a, b, e]);
    const on = events.filter((x) => x.t === 'status' && x.status === 'devotion' && x.on);
    expect(on.map((x) => (x as { unit: string }).unit).sort()).toEqual(['a', 'b']);
  });
});
