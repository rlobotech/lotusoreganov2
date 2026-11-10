import { describe, expect, it } from 'vitest';
import { runCombat } from '../src/combat.ts';
import * as samples from '../src/samples.ts';
import type { CombatEvent, ItemEffect, UnitDef } from '../src/types.ts';
import { openArena, unitDef } from './helpers.ts';

const attack = [{ skill: 'attack' }];
function fight(party: Partial<UnitDef>, enemy: Partial<UnitDef> = {}, seed = 3): CombatEvent[] {
  return runCombat({
    seed,
    arena: openArena(4, 1),
    skills: samples.skills,
    units: [
      unitDef('hero', 'party', ['attack'], attack, party),
      unitDef('foe', 'enemy', ['attack'], attack, enemy),
    ],
  }).events;
}
const withEffect = (...effects: ItemEffect[]) => ({ effects });

describe('item effects', () => {
  it('without effects nothing of them shows in the log', () => {
    const log = fight({});
    expect(log.some((e) => 'skill' in e && String(e.skill).startsWith('item_'))).toBe(false);
  });

  it('an on-hit effect puts its status on the target', () => {
    const log = fight(withEffect({ kind: 'on_hit', status: 'stun', chance: 100, power: 0 }));
    expect(log.some((e) => e.t === 'status' && e.unit === 'foe' && e.status === 'stun' && e.on)).toBe(
      true,
    );
  });

  it('an on-hit damage over time hurts the target after the hit', () => {
    const log = fight(withEffect({ kind: 'on_hit', status: 'burn', chance: 100, power: 8 }));
    expect(log.some((e) => e.t === 'status' && e.unit === 'foe' && e.status === 'burn')).toBe(true);
  });

  it('life steal heals the wearer by a share of the damage', () => {
    const heal = [1, 2, 3, 4, 5]
      .flatMap((seed) =>
        fight({ ...withEffect({ kind: 'steal', resource: 'hp', pct: 100 }), hp: 20 }, {}, seed),
      )
      .find((e) => e.t === 'heal' && e.skill === 'item_steal');
    expect(heal).toBeDefined();
    if (heal?.t === 'heal') expect(heal.target).toBe('hero');
  });

  it('thorns hurt the attacker from the next tile but never kill it', () => {
    const log = fight({}, withEffect({ kind: 'thorns', pct: 500 }), 7);
    const thorns = log.filter((e) => e.t === 'damage' && e.skill === 'item_thorns');
    expect(thorns.length).toBeGreaterThan(0);
    for (const e of thorns) {
      if (e.t === 'damage') {
        expect(e.target).toBe('hero');
        expect(e.source).toBe('foe');
        expect(e.hp).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('an opening effect gives the wearer its status before the first turn', () => {
    const log = fight(withEffect({ kind: 'opening', status: 'might', rounds: 3, amount: 20 }));
    const at = log.findIndex((e) => e.t === 'status' && e.unit === 'hero' && e.status === 'might');
    const firstHit = log.findIndex((e) => e.t === 'damage');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(firstHit);
  });

  it('is deterministic', () => {
    const a = fight(withEffect({ kind: 'on_hit', status: 'bleed', chance: 50, power: 5 }), {}, 11);
    const b = fight(withEffect({ kind: 'on_hit', status: 'bleed', chance: 50, power: 5 }), {}, 11);
    expect(a).toEqual(b);
  });
});
