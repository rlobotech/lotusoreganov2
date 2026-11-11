import {
  footprint,
  makeGrid,
  reach,
  runCombat,
  upgradeAi,
  type CombatEvent,
  type UnitDef,
} from '@game/engine';
import { describe, expect, it } from 'vitest';
import { ARENAS } from '../src/arenas.ts';
import { IMMOBILE, MONSTERS, monsterUnit, TRAMPLE } from '../src/monsters.ts';
import { SKILLS } from '../src/skills.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';
import type { EncounterDef } from '../src/types.ts';

/** Every encounter of the world: the wild ones of each zone and every stage of every dungeon. */
const encounters: Array<{ where: string; enc: EncounterDef }> = [
  ...Object.values(W.zones).flatMap((z) =>
    z.encounters.map((enc) => ({ where: `zone ${z.id}`, enc })),
  ),
  ...Object.values(W.sites).flatMap((s) =>
    (s.dungeon?.stages ?? []).map((st, i) => ({
      where: `${s.id} stage ${i + 1}`,
      enc: st.encounter,
    })),
  ),
];

const attrs = { str: 10, dex: 10, int: 10, vit: 10, energy: 10 };

/** The largest group the encounter can field (six heroes add one to every group, up to six). */
function enemiesOf(enc: EncounterDef, level: number): UnitDef[] {
  const out: UnitDef[] = [];
  for (const spawn of enc.monsters) {
    const t = MONSTERS[spawn.template]!;
    const count = Math.min(6, spawn.max + (spawn.max > 1 ? 1 : 0));
    for (let i = 0; i < count; i++) out.push(monsterUnit(t, `${t.id}_${out.length}`, level));
  }
  return out;
}

function sixHeroes(level: number): UnitDef[] {
  return Array.from({ length: 6 }, (_, i) => ({
    id: `hero${i}`,
    name: `Hero ${i}`,
    team: 'party' as const,
    level,
    attributes: { ...attrs, str: 20, vit: 20 },
    move: 3,
    skills: ['attack'],
    ai: upgradeAi([{ skill: 'attack' }]),
    weaponKind: 'sword' as const,
  }));
}

const hasHuge = (enc: EncounterDef) =>
  enc.monsters.some((m) => (MONSTERS[m.template]!.size ?? 1) > 1);

describe('the huge monsters', () => {
  it('are the giants and bosses, two by two tiles', () => {
    const sizes = Object.values(MONSTERS)
      .filter((t) => (t.size ?? 1) > 1)
      .map((t) => t.id)
      .sort();
    expect(sizes).toEqual(
      [
        'ancient_guardian',
        'dragon_wyrm',
        'elder_treant',
        'frost_giant',
        'goblin_king',
        'the_eternal',
        'void_lord',
      ].sort(),
    );
    for (const id of sizes) expect(MONSTERS[id]!.size).toBe(2);
  });

  it('trample and cannot be moved, except the slow or throned ones (not trampling) and the floating Void Lord (neither)', () => {
    const kinds = (id: string) => (MONSTERS[id]!.statuses ?? []).map((s) => s.kind).sort();
    for (const id of ['goblin_king', 'elder_treant', 'frost_giant', 'dragon_wyrm']) {
      expect(kinds(id), id).toEqual(['immobile', 'trample']);
    }
    for (const id of ['ancient_guardian', 'the_eternal'])
      expect(kinds(id), id).toEqual(['immobile']);
    expect(kinds('void_lord')).toEqual([]);
    expect(kinds('goblin')).toEqual([]);
    expect(MONSTERS.goblin!.size).toBeUndefined();
  });

  it('give their size and permanent statuses to the unit that fights', () => {
    const king = monsterUnit(MONSTERS.goblin_king!, 'k', 10);
    expect(king.size).toBe(2);
    expect(king.statuses).toEqual([TRAMPLE, IMMOBILE]);
    const goblin = monsterUnit(MONSTERS.goblin!, 'g', 10);
    expect('size' in goblin).toBe(false);
    expect('statuses' in goblin).toBe(false);
  });
});

describe('every encounter fits its arena', () => {
  it('starts with six heroes against the biggest group it can field, nobody overlapping or on a pillar', () => {
    expect(encounters.length).toBeGreaterThan(50);
    for (const { where, enc } of encounters) {
      const arena = ARENAS[enc.arena]!;
      const g = makeGrid(arena);
      const r = runCombat({
        seed: 1,
        arena,
        units: [...sixHeroes(30), ...enemiesOf(enc, 30)],
        skills: SKILLS,
      });
      const start = r.events[0]!;
      if (start.t !== 'start') throw new Error('no start');
      const seen = new Set<number>();
      for (const u of start.units) {
        for (const t of footprint({ x: u.x, y: u.y, size: u.size ?? 1 })) {
          const i = t.y * g.width + t.x;
          expect(g.blocked[i], `${where}: pillar`).toBe(0);
          expect(seen.has(i), `${where}: overlap`).toBe(false);
          seen.add(i);
        }
      }
    }
  });

  it('lets a huge monster walk out to the middle of its arena (the pillars leave a way for a 2x2)', () => {
    const checked: string[] = [];
    for (const { where, enc } of encounters.filter((e) => hasHuge(e.enc))) {
      const arena = ARENAS[enc.arena]!;
      const g = makeGrid(arena);
      const r = runCombat({
        seed: 1,
        arena,
        units: [...sixHeroes(30), ...enemiesOf(enc, 30)],
        skills: SKILLS,
      });
      const start = r.events[0]!;
      if (start.t !== 'start') throw new Error('no start');
      for (const big of start.units.filter((u) => (u.size ?? 1) > 1)) {
        const size = big.size ?? 1;
        // Free of units (a trampler pushes them, the others walk away): only the pillars count.
        const walk = reach(g, big, new Set(), size);
        const middle = Math.floor((g.width - size) / 2);
        let leftmost = Infinity;
        for (let i = 0; i < walk.dist.length; i++)
          if (walk.dist[i]! >= 0) leftmost = Math.min(leftmost, i % g.width);
        expect(
          leftmost,
          `${where}: ${big.name} is shut in on its side of the arena`,
        ).toBeLessThanOrEqual(middle);
      }
      checked.push(where);
    }
    expect(checked).toHaveLength(5);
  });
});

describe('fights with a huge monster', () => {
  const squares = (events: CombatEvent[]) => {
    const at = new Map<string, { x: number; y: number; size: number; alive: boolean }>();
    const out: Array<Array<{ x: number; y: number; size: number }>> = [];
    for (const e of events) {
      if (e.t === 'start')
        for (const u of e.units) at.set(u.id, { x: u.x, y: u.y, size: u.size ?? 1, alive: true });
      else if (e.t === 'summon') at.set(e.unit, { x: e.x, y: e.y, size: e.size ?? 1, alive: true });
      else if (e.t === 'move') {
        const last = e.path[e.path.length - 1]!;
        const u = at.get(e.unit)!;
        u.x = last.x;
        u.y = last.y;
      } else if (e.t === 'death') at.get(e.unit)!.alive = false;
      out.push([...at.values()].filter((u) => u.alive).map((u) => ({ ...u })));
    }
    return out;
  };

  it('end, keep every square apart and valid, and the huge monster takes part', () => {
    for (const { where, enc } of encounters.filter((e) => hasHuge(e.enc))) {
      const arena = ARENAS[enc.arena]!;
      const g = makeGrid(arena);
      let acted = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const units = [...sixHeroes(25), ...enemiesOf(enc, 25)];
        const r = runCombat({ seed, arena, units, skills: SKILLS });
        expect(r.events[r.events.length - 1]!.t, `${where} ${seed}`).toBe('end');
        for (const step of squares(r.events)) {
          const seen = new Set<number>();
          for (const u of step) {
            for (const t of footprint(u)) {
              const i = t.y * g.width + t.x;
              expect(g.blocked[i], `${where} ${seed}: pillar`).toBe(0);
              expect(seen.has(i), `${where} ${seed}: overlap at ${t.x},${t.y}`).toBe(false);
              seen.add(i);
            }
          }
        }
        const bigIds = units.filter((u) => (u.size ?? 1) > 1).map((u) => u.id);
        if (r.events.some((e) => e.t === 'damage' && bigIds.includes(e.source))) acted++;
      }
      expect(acted, `${where}: the huge monster never attacked`).toBeGreaterThanOrEqual(4);
    }
  });
});
