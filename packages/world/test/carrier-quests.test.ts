import { describe, expect, it } from 'vitest';
import { grantQuest } from '../src/actions.ts';
import { sendPet } from '../src/caravan.ts';
import { makeCaravanItem, petBag, petTier } from '../src/caravan-data.ts';
import { advance, createParty, defaultConfig } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';
import type { PartyState } from '../src/types.ts';

const cfg = { ...defaultConfig(1000), maxSteps: 5000 };

function party(): PartyState {
  const p = createParty({
    id: 'p',
    name: 'T',
    seed: 1,
    now: 0,
    world: W,
    members: [
      { name: 'W', race: 'dwarf', cls: 'warrior' },
      { name: 'M', race: 'elf', cls: 'mage' },
    ],
  });
  p.level = 3;
  for (const m of p.members) m.gold = 0;
  p.caravan = { pet: makeCaravanItem('pet', 2, 'pet1') };
  // The party itself stays idle in town; only the pet moves.
  p.activity = { kind: 'town', startedAt: 0, ticks: 100000 };
  p.nextAt = 10 ** 12;
  return p;
}

const finish = (p: PartyState, id: string) => {
  const prog = p.quests.active.find((q) => q.id === id)!;
  prog.progress = prog.progress.map(() => 99);
  prog.doneAt = 1;
};

describe('the carrier and quests', () => {
  it('takes quests from the board of the city it goes to, and they start enabled when it is back', () => {
    const p = party();
    expect(sendPet(p, W, cfg, [], [], 0, undefined, ['orc_menace'])).toMatchObject({
      code: 'wrong_city',
    });
    expect(sendPet(p, W, cfg, [], [], 0, undefined, ['pest_control', 'pest_control'])).toMatchObject({
      code: 'quest_twice',
    });
    expect(sendPet(p, W, cfg, [], [], 0, undefined, ['pest_control'])).toMatchObject({ ok: true });
    expect(p.quests.active).toEqual([]); // nothing yet
    const r = advance(p, 600_000, W, cfg);
    const q = r.party.quests.active.find((x) => x.id === 'pest_control');
    expect(q?.enabled).toBe(true);
    expect(r.events.map((e) => e.kind)).toContain('quest_taken');
  });

  it('hands in the done quests at the city and the rewards arrive when it is back', () => {
    const p = party();
    grantQuest(p, W, 'pest_control');
    finish(p, 'pest_control');
    const def = W.quests.pest_control!;
    expect(sendPet(p, W, cfg, [], [], 0)).toMatchObject({ ok: true });
    const arrive = p.pet!.trip!.arriveAt;
    const mid = advance(p, arrive + 1, W, cfg).party;
    // Handed in at the city, but nothing is paid yet.
    expect(mid.quests.completed).toContain('pest_control');
    expect(mid.members.reduce((s, m) => s + m.gold, 0)).toBe(0);
    const end = advance(mid, 600_000, W, cfg);
    expect(end.party.members.reduce((s, m) => s + m.gold, 0)).toBe(def.reward.gold);
    expect(end.party.xp).toBeGreaterThan(0);
    expect(end.events.map((e) => e.kind)).toContain('quest_completed');
  });

  it('a quest done after the pet reached the city is not handed in', () => {
    const p = party();
    grantQuest(p, W, 'pest_control');
    expect(sendPet(p, W, cfg, [], [], 0, undefined, ['wolves_at_the_door'])).toMatchObject({ ok: true });
    const mid = advance(p, p.pet!.trip!.arriveAt + 1, W, cfg).party;
    finish(mid, 'pest_control');
    const end = advance(mid, 600_000, W, cfg).party;
    expect(end.quests.completed).not.toContain('pest_control');
    expect(end.quests.active.some((q) => q.id === 'pest_control')).toBe(true);
  });

  it('a quest whose items do not fit in the carrier bag waits', () => {
    const world = structuredClone(W);
    world.quests.pest_control!.reward.item = { base: 'Padded Vest', itemLevel: 2, rarity: 'common' };
    const p = party();
    grantQuest(p, world, 'pest_control');
    finish(p, 'pest_control');
    // Shopping fills the carrier's bag completely on the way back.
    const room = petBag(petTier(p)!);
    const stock = world.sites.oakhaven!.shop!.slice(0, room);
    while (stock.length < room) stock.push(stock[0]!);
    p.members[0]!.gold = 10 ** 6;
    const quote = sendPet(p, world, cfg, [], [], 0);
    expect(quote.ok).toBe(true);
    // (the shopping list is filled below through the trip itself)
    p.pet!.trip!.shopping = stock.map((s) => structuredClone(s));
    const end = advance(p, 600_000, world, cfg);
    expect(end.party.quests.active.some((q) => q.id === 'pest_control')).toBe(true);
    expect(end.events.map((e) => e.kind)).toContain('quest_waiting');
  });
});
