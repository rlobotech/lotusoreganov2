import { describe, expect, it } from 'vitest';
import { CONTINENT } from '../src/continent.ts';
import { neighbors, tileIndex } from '../src/hex.ts';
import { bandAt, bandFor } from '../src/level-zones.ts';
import { advance, bandFits, createParty, defaultConfig, levelMismatch } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';
import type { Hex } from '../src/types.ts';

const zones = W.levelZones!;
const of = W.levelZoneOf!;
const hexOf = (i: number): Hex => ({ col: i % W.width, row: Math.floor(i / W.width) });
const isSea = (i: number) => CONTINENT.regions[Math.floor(i / W.width)]![i % W.width] === '0';

describe('level zones', () => {
  it('bands overlap and climb like 1-2, 1-3, 2-4, 3-5, 4-5', () => {
    expect([0, 1, 2, 3, 4].map((i) => bandFor(i, 5, 1, 5))).toEqual([
      [1, 2],
      [1, 3],
      [2, 4],
      [3, 5],
      [4, 5],
    ]);
  });

  it('every land hex is in exactly one zone of its own region, and the sea in none', () => {
    for (let i = 0; i < of.length; i++) {
      if (isSea(i)) {
        expect(of[i], `sea ${i}`).toBe('');
        continue;
      }
      const z = zones[of[i]!];
      expect(z, `hex ${i}`).toBeDefined();
      expect(z!.region).toBe(W.zoneOf[i]);
    }
  });

  it('each region is split into 4 to 10 zones whose bands stay inside it, rise and cover it', () => {
    for (const region of Object.values(W.zones)) {
      const list = Object.values(zones)
        .filter((z) => z.region === region.id)
        .sort((a, b) => Number(a.id.split('_').pop()) - Number(b.id.split('_').pop()));
      expect(list.length, region.id).toBeGreaterThanOrEqual(4);
      expect(list.length, region.id).toBeLessThanOrEqual(10);
      for (const [n, z] of list.entries()) {
        expect(z.minLevel).toBeGreaterThanOrEqual(region.minLevel);
        expect(z.maxLevel).toBeLessThanOrEqual(region.maxLevel);
        expect(z.minLevel).toBeLessThanOrEqual(z.maxLevel);
        if (n > 0) expect(z.minLevel).toBeGreaterThanOrEqual(list[n - 1]!.minLevel);
      }
      expect(list[0]!.minLevel).toBe(region.minLevel);
      expect(list.at(-1)!.maxLevel).toBe(region.maxLevel);
    }
  });

  it('every zone is one connected patch', () => {
    for (const id of Object.keys(zones)) {
      const cells = [...of.keys()].filter((i) => of[i] === id);
      const seen = new Set([cells[0]!]);
      const queue = [cells[0]!];
      for (let q = 0; q < queue.length; q++) {
        for (const n of neighbors(W, hexOf(queue[q]!))) {
          const j = tileIndex(W, n);
          if (of[j] !== id || seen.has(j)) continue;
          seen.add(j);
          queue.push(j);
        }
      }
      expect(seen.size, id).toBe(cells.length);
    }
  });

  it('the land around Oakhaven is level 1-2, and the Goblin King waits in the highest band', () => {
    const city = W.sites[W.startCity]!;
    expect(bandAt(W, city)).toMatchObject({ minLevel: 1, maxLevel: 2 });
    const keep = W.sites.goblin_keep!;
    expect(bandAt(W, keep).maxLevel).toBe(5);
  });

  it('a party picks zones that fit its level', () => {
    expect(levelMismatch({ minLevel: 3, maxLevel: 5 }, 4)).toBeLessThan(
      levelMismatch({ minLevel: 1, maxLevel: 2 }, 4),
    );
    // At most one level of monsters above the party, and a band top at most two below it.
    expect(bandFits({ minLevel: 1, maxLevel: 2 }, 1)).toBe(true);
    expect(bandFits({ minLevel: 1, maxLevel: 3 }, 1)).toBe(false);
    expect(bandFits({ minLevel: 1, maxLevel: 2 }, 4)).toBe(true);
    expect(bandFits({ minLevel: 1, maxLevel: 2 }, 5)).toBe(false);
  });

  it('wild monsters take their level from the zone, and a grown party walks on to a fitting zone', () => {
    const p = createParty({
      id: 'p',
      name: 'P',
      seed: 7,
      now: 0,
      world: W,
      members: [
        { name: 'A', race: 'human', cls: 'warrior' },
        { name: 'B', race: 'elf', cls: 'priest' },
        { name: 'C', race: 'elf', cls: 'mage' },
        { name: 'D', race: 'human', cls: 'rogue' },
      ],
    });
    p.level = 4;
    const r = advance(p, 4 * 3600_000, W, { ...defaultConfig(0), maxSteps: 400 });
    const fights = r.events.filter((e) => e.kind === 'fight');
    expect(fights.length).toBeGreaterThan(0);
    for (const f of fights) {
      const pay = f.payload as { level: number; context: string; title: string };
      if (pay.context !== 'wild') continue;
      const zone = Object.values(zones).find((z) => pay.title.startsWith(`${z.name}:`));
      expect(zone, pay.title).toBeDefined();
      expect(pay.level).toBeGreaterThanOrEqual(zone!.minLevel);
      expect(pay.level).toBeLessThanOrEqual(zone!.maxLevel);
    }
    // At level 4 the fields around Oakhaven (1-2) are left for higher ground.
    const last = fights.at(-1)!.payload as { level: number };
    expect(last.level).toBeGreaterThanOrEqual(2);
  });
});
