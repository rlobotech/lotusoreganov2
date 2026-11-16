import { createRng } from '@game/engine';
import { describe, expect, it } from 'vitest';
import { grantQuest, setDestination } from '../src/actions.ts';
import { dodgeChance, resolveRoom, rollChest, withRooms } from '../src/dungeon-rooms.ts';
import { bandAt } from '../src/level-zones.ts';
import { memberDerived } from '../src/progression.ts';
import { advance, createParty, defaultConfig } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';
import type { DungeonDef, PartyState, StageDef } from '../src/types.ts';
import { partyAtLevel } from '../src/balance.ts';

const DAY = 24 * 3600_000;
const cfg = { ...defaultConfig(60_000), maxSteps: 6000 };

function party(seed = 5): PartyState {
  return createParty({
    id: 'p',
    name: 'P',
    seed,
    now: 0,
    world: W,
    members: [
      { name: 'A', race: 'human', cls: 'warrior' },
      { name: 'B', race: 'elf', cls: 'priest' },
      { name: 'C', race: 'elf', cls: 'mage' },
      { name: 'D', race: 'human', cls: 'rogue' },
    ],
  });
}

/** A strong party standing at a dungeon, ready to go in. */
function strongAt(siteId: string, level = 12): PartyState {
  const p = partyAtLevel(level);
  const s = W.sites[siteId]!;
  p.pos = { col: s.col, row: s.row };
  p.cleared = ['goblin_keep', 'old_crypt'];
  p.activity = { kind: 'start' };
  p.nextAt = 0;
  return p;
}

const fight = (name: string, boss = false): StageDef => ({
  name,
  encounter: W.zones.greenwood!.encounters[0]!,
  levelOffset: 0,
  ...(boss ? { boss } : {}),
});

describe('dungeon rooms', () => {
  it('puts a room after each fight but the last two, and one before the boss', () => {
    const def: DungeonDef = {
      level: 3,
      restPolicy: 'none',
      rewardGold: 1,
      rewardXp: 1,
      stages: [fight('a'), fight('b'), fight('c', true)],
    };
    const kinds = withRooms(def, 'x').stages.map((s) => (s.boss ? 'boss' : (s.kind ?? 'fight')));
    expect(kinds).toHaveLength(5);
    expect(kinds[0]).toBe('fight');
    expect(kinds[1]).not.toBe('fight');
    expect(kinds[2]).toBe('fight');
    expect(['shrine', 'treasure']).toContain(kinds[3]);
    expect(kinds[4]).toBe('boss');
    // Same id, same dungeon; and it is not done twice.
    expect(withRooms(def, 'x')).toEqual(withRooms(def, 'x'));
    expect(withRooms(withRooms(def, 'x'), 'x').stages).toHaveLength(5);
  });

  it('every dungeon ends in its boss room and has rooms between fights', () => {
    for (const s of Object.values(W.sites)) {
      if (!s.dungeon) continue;
      expect(s.dungeon.stages.at(-1)!.boss, s.id).toBe(true);
      expect(
        s.dungeon.stages.some((x) => x.kind && x.kind !== 'fight'),
        s.id,
      ).toBe(true);
    }
  });

  it('a trap hurts but never kills, and dexterity helps to dodge it', () => {
    expect(dodgeChance(1, 10)).toBe(11);
    expect(dodgeChance(200, 10)).toBe(45);
    const p = party();
    for (const m of p.members) m.hp = 1;
    p.members[1]!.hp = 40;
    const trap: StageDef = { ...fight('t'), kind: 'trap' };
    for (let seed = 1; seed <= 30; seed++) {
      const r = resolveRoom(p, createRng(seed), trap, 3, 'x', 'i');
      if (r === 'mimic') throw new Error('a trap is no mimic');
      for (const m of p.members) expect(m.hp + (r.hp[m.id] ?? 0)).toBeGreaterThanOrEqual(1);
      expect(r.text).toMatch(/^t: /);
    }
  });

  it('treasure pays gold and at least one uncommon piece; a shrine never overheals', () => {
    const p = party();
    const treasure: StageDef = { ...fight('Cache'), kind: 'treasure' };
    const r = resolveRoom(p, createRng(3), treasure, 5, 'x', 'i');
    if (r === 'mimic') throw new Error('no mimic');
    expect(r.gold).toBeGreaterThan(0);
    expect(['uncommon', 'rare', 'epic']).toContain(r.items[0]!.rarity);

    for (const m of p.members) m.hp = memberDerived(m, p.level).maxHp - 2;
    const shrine: StageDef = { ...fight('Shrine'), kind: 'shrine' };
    for (let seed = 1; seed <= 10; seed++) {
      const s = resolveRoom(p, createRng(seed), shrine, 5, 'x', 'i');
      if (s === 'mimic') throw new Error('no mimic');
      for (const m of p.members) expect(s.hp[m.id] ?? 0).toBeLessThanOrEqual(2);
    }
  });

  it('a curio is sometimes a mimic', () => {
    const curio: StageDef = { ...fight('Idol'), kind: 'curio' };
    const outcomes = Array.from({ length: 60 }, (_, i) =>
      resolveRoom(party(), createRng(i + 1), curio, 3, 'x', 'i'),
    );
    expect(outcomes.some((o) => o === 'mimic')).toBe(true);
    expect(outcomes.some((o) => o !== 'mimic')).toBe(true);
  });

  it('the chest always holds an epic piece at the dungeon level', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const items = rollChest(createRng(seed), 30, true, 'c');
      expect(items[0]!.rarity).toBe('epic');
      expect(Math.abs(items[0]!.itemLevel - 30)).toBeLessThanOrEqual(1);
    }
    const boss = Array.from({ length: 60 }, (_, i) => rollChest(createRng(i), 30, true, 'c'));
    expect(boss.some((c) => c.some((i) => i.caravan))).toBe(true);
    const plain = Array.from({ length: 60 }, (_, i) => rollChest(createRng(i), 30, false, 'c'));
    expect(plain.some((c) => c.some((i) => i.caravan))).toBe(false);
  });
});

describe('new dungeons', () => {
  const extra = Object.values(W.sites).filter((s) => s.id.includes('_extra_'));

  it('two more in every region, each at a level its zone fits', () => {
    expect(extra).toHaveLength(18);
    for (const s of extra) {
      const band = bandAt(W, s);
      expect(s.dungeon!.level, s.id).toBeGreaterThanOrEqual(band.minLevel - 2);
      expect(s.dungeon!.level, s.id).toBeLessThanOrEqual(band.maxLevel + 2);
      expect(W.zoneOf[s.row * W.width + s.col]).toBe(band.id.replace(/_\d+$/, ''));
    }
  });
});

describe('the 24 hour lockout', () => {
  it('a cleared dungeon is closed for a day, then can be run again', () => {
    const p = strongAt('goblin_warren');
    p.destination = { siteId: 'goblin_warren' };
    const r = advance(p, DAY / 2, W, cfg);
    const cleared = r.events.find((e) => e.kind === 'dungeon_cleared');
    expect(cleared).toBeDefined();
    const at = cleared!.at;
    // Sent there again within the day: refused, with the time left.
    const again = setDestination(r.party, W, 'goblin_warren', at + 3600_000);
    expect(again.ok).toBe(false);
    if (!again.ok) {
      expect(again.code).toBe('dungeon_locked');
      expect(again.error).toMatch(/reopens in 2[23]h/);
    }
    // After the day it opens again, and a second run pays out a second chest.
    const later = at + DAY + 60_000;
    // Back at the door, rested, with the order to go in.
    const q = structuredClone(r.party);
    const door = W.sites.goblin_warren!;
    q.pos = { col: door.col, row: door.row };
    q.activity = { kind: 'start' };
    for (const m of q.members) m.alive = true;
    q.nextAt = later;
    expect(setDestination(q, W, 'goblin_warren', later).ok).toBe(true);
    const r2 = advance(q, later + DAY / 2, W, cfg);
    expect(r2.events.filter((e) => e.kind === 'dungeon_cleared').length).toBeGreaterThan(0);
    // The first clear unlocked things once; a repeat does not say so again.
    expect(r2.events.some((e) => e.kind === 'zone_unlocked')).toBe(false);
  });

  it('a boss dungeon can be run again without its quest once cleared', () => {
    const p = strongAt('goblin_keep', 14);
    p.quests.completed = ['clear_the_warren'];
    expect(grantQuest(p, W, 'goblin_king')).toEqual({ ok: true });
    p.cleared = [];
    p.destination = { siteId: 'goblin_keep' };
    const r = advance(p, DAY / 2, W, cfg);
    expect(r.party.cleared).toContain('goblin_keep');
    const q = structuredClone(r.party);
    const later = DAY * 2;
    const door = W.sites.goblin_keep!;
    q.pos = { col: door.col, row: door.row };
    q.activity = { kind: 'start' };
    for (const m of q.members) m.alive = true;
    expect(setDestination(q, W, 'goblin_keep', later).ok).toBe(true);
    q.nextAt = later;
    const r2 = advance(q, later + DAY / 2, W, cfg);
    expect(r2.events.some((e) => e.kind === 'enter_dungeon')).toBe(true);
    expect(r2.events.some((e) => e.kind === 'dungeon_cleared')).toBe(true);
  });
});

describe('ambushes', () => {
  it('every boss room hides monsters behind the party, and they break in during the fight', () => {
    for (const s of Object.values(W.sites)) {
      if (!s.dungeon) continue;
      const last = s.dungeon.stages.at(-1)!;
      expect(last.ambush, s.id).toBeDefined();
      expect(last.ambush!.trigger).toEqual({ kind: 'hp_below', pct: 50 });
    }
    const p = strongAt('goblin_warren', 14);
    p.destination = { siteId: 'goblin_warren' };
    const r = advance(p, DAY / 2, W, cfg);
    const boss = r.events.find((e) => e.kind === 'fight' && e.payload.boss)!;
    const replay = r.replays.find((x) => x.key === boss.replayKey)!;
    const start = replay.events[0] as { t: string; arena: { rooms?: unknown[] } };
    expect(start.arena.rooms).toHaveLength(1);
    expect(replay.events.some((e) => e.t === 'room_open')).toBe(true);
  });
});
