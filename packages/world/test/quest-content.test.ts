import { describe, expect, it } from 'vitest';
import { grantQuest, abandonQuest, takeQuest } from '../src/actions.ts';
import { handInQuests } from '../src/delivery.ts';
import { sameHex } from '../src/hex.ts';
import { questAvailability, questBoard, syncQuestSites, worldFor } from '../src/quests.ts';
import { advance, createParty, defaultConfig } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';
import type { PartyState } from '../src/types.ts';

const cfg = { ...defaultConfig(1000), maxSteps: 6000 };
const DAY = 24 * 3600_000;

function party(level = 3): PartyState {
  const p = createParty({
    id: 'p',
    name: 'T',
    seed: 1,
    now: 0,
    world: W,
    members: [
      { name: 'W', race: 'dwarf', cls: 'warrior' },
      { name: 'M', race: 'elf', cls: 'mage' },
      { name: 'P', race: 'human', cls: 'priest' },
      { name: 'R', race: 'orc', cls: 'ranger' },
    ],
  });
  p.level = level;
  return p;
}

describe('quest boards', () => {
  it('every quest has a giver that is a city, and every board is sorted by level', () => {
    for (const q of Object.values(W.quests)) {
      expect(W.sites[q.giver]?.kind, q.id).toBe('city');
      for (const r of q.requiresCleared ?? []) expect(W.sites[r]?.dungeon, `${q.id} ${r}`).toBeDefined();
    }
    const levels = questBoard(W, 'oakhaven').map((q) => q.minLevel);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(questBoard(W, 'oakhaven').length).toBeGreaterThan(0);
  });

  it('a quest is only taken in the city that gives it', () => {
    const p = party();
    expect(takeQuest(p, W, 'orc_menace', 0)).toMatchObject({ code: 'wrong_city' });
    expect(takeQuest(p, W, 'pest_control', 0)).toEqual({ ok: true });
  });

  it('a quest that needs a cleared dungeon is locked until then', () => {
    const p = party();
    const def = W.quests.smoke_on_the_hill!;
    expect(questAvailability(p, W, def).status).toBe('locked');
    p.cleared.push('goblin_warren');
    expect(questAvailability(p, W, def).status).toBe('available');
  });
});

describe('reach objectives', () => {
  it('the party walks to the point and the quest is done there', () => {
    const p = party();
    expect(takeQuest(p, W, 'the_old_well', 0)).toEqual({ ok: true });
    const def = W.quests.the_old_well!;
    const obj = def.objectives[0]!;
    expect(obj.type).toBe('reach');
    let state = p;
    for (let t = 0; t <= 6 * 3600_000; t += 120_000) {
      state = advance(state, t, W, cfg).party;
      if (state.quests.active[0]?.doneAt !== undefined) break;
    }
    const prog = state.quests.active.find((q) => q.id === 'the_old_well');
    expect(prog?.doneAt).toBeDefined();
    if (obj.type === 'reach') expect(sameHex(state.pos, obj.hex)).toBe(true);
  });
});

describe('quest dungeons', () => {
  it('appear when the quest is taken and leave when it is abandoned or handed in', () => {
    const p = party();
    p.cleared.push('goblin_warren');
    expect(worldFor(W, p).sites.bandit_hideout).toBeUndefined();
    expect(grantQuest(p, W, 'smoke_on_the_hill')).toEqual({ ok: true });
    const w = worldFor(W, p);
    expect(w.sites.bandit_hideout?.dungeon).toBeDefined();
    expect(W.sites.bandit_hideout).toBeUndefined(); // the shared world is never changed
    expect(abandonQuest(p, W, 'smoke_on_the_hill')).toEqual({ ok: true });
    expect(worldFor(W, p).sites.bandit_hideout).toBeUndefined();

    grantQuest(p, W, 'smoke_on_the_hill');
    const prog = p.quests.active[0]!;
    prog.progress = [1];
    prog.doneAt = 1;
    handInQuests(p, W, { pointsPerLevel: 1 }, 2, { into: [], room: 5 }, () => {});
    syncQuestSites(p, W);
    expect(p.questSites ?? []).toEqual([]);
  });

  it('the party goes to the spawned dungeon by itself and clears it', () => {
    const p = party(5);
    p.cleared.push('goblin_warren');
    grantQuest(p, W, 'smoke_on_the_hill');
    let state = p;
    for (let t = 0; t <= 2 * DAY && !state.cleared.includes('bandit_hideout'); t += 300_000) {
      state = advance(state, t, W, cfg).party;
    }
    expect(state.cleared.includes('bandit_hideout')).toBe(true);
    expect(state.quests.active.find((q) => q.id === 'smoke_on_the_hill')?.doneAt).toBeDefined();
  });
});
