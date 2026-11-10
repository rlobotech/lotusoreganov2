import { createRng } from '@game/engine';
import { describe, expect, it } from 'vitest';
import { gearOf, makeGear, rollDrop, shopItem, BASES } from '../src/loot.ts';
import { memberGear } from '../src/progression.ts';
import { createParty, memberUnit } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';
import type { Item } from '../src/types.ts';

describe('item effects in loot', () => {
  it('only rare and epic drops carry one effect, and the others never do', () => {
    const rng = createRng(11);
    const seen = { rare: 0, epic: 0 };
    for (let i = 0; i < 1500; i++) {
      const it = rollDrop(rng, 15, `d${i}`);
      if (!it || it.teaches || it.caravan) continue;
      if (it.rarity === 'rare' || it.rarity === 'epic') {
        if (it.effect) seen[it.rarity]++;
      } else {
        expect(it.effect, it.name).toBeUndefined();
      }
    }
    expect(seen.rare).toBeGreaterThan(0);
    expect(seen.epic).toBeGreaterThan(0);
  });

  it('shop items and common gear have no effect, and epic ones are stronger than rare ones', () => {
    expect(shopItem('Rusty Sword', 10, 'rare').effect).toBeUndefined();
    const sword = BASES.find((b) => b.name === 'Rusty Sword')!;
    expect(makeGear(sword, 10, 'common').effect).toBeUndefined();
    // The same roll at both rarities: the epic effect is the stronger one.
    const strength = (rarity: 'rare' | 'epic') => {
      const e = makeGear(sword, 10, rarity, createRng(4)).effect!;
      return e.kind === 'on_hit' ? e.chance : e.kind === 'steal' ? e.pct : 0;
    };
    expect(strength('epic')).toBeGreaterThan(strength('rare'));
  });

  it('weapons roll hit effects and armor rolls thorns or openings', () => {
    const kinds = (slot: string) => {
      const out = new Set<string>();
      for (const base of BASES.filter((b) => b.slot === slot)) {
        for (let seed = 1; seed <= 60; seed++) {
          const e = makeGear(base, 10, 'epic', createRng(seed)).effect;
          if (e) out.add(e.kind);
        }
      }
      return out;
    };
    expect([...kinds('weapon')].sort()).toEqual(['on_hit', 'steal']);
    expect([...kinds('body')].sort()).toEqual(['opening', 'thorns']);
  });

  it('are kept when an item is copied and worn effects reach the fighting unit', () => {
    const effect = { kind: 'thorns' as const, pct: 20 };
    expect(gearOf({ effect })).toEqual({ effect });
    const p = createParty({
      id: 'p',
      name: 'T',
      seed: 1,
      now: 0,
      world: W,
      members: [
        { name: 'W', race: 'human', cls: 'warrior' },
        { name: 'M', race: 'human', cls: 'mage' },
      ],
    });
    const m = p.members[0]!;
    expect(memberUnit(p, m).effects).toBeUndefined();
    const robe: Item = {
      id: 'r',
      name: 'Thorny Robe',
      rarity: 'rare',
      itemLevel: 5,
      value: 1,
      favorite: false,
      slot: 'body',
      effect,
    };
    m.equipment.body = robe;
    expect(memberGear(m).effects).toEqual([effect]);
    expect(memberUnit(p, m).effects).toEqual([effect]);
  });
});
