import { describe, expect, it } from 'vitest';
import {
  clearHuntArea,
  grantQuest,
  handInAtCity,
  setDestination,
  setHuntArea,
  setQuestEnabled,
  takeQuest,
} from '../src/actions.ts';
import { handInQuests } from '../src/delivery.ts';
import { hexKey, isPassable, neighbors, sameHex, siteAt, zoneAt } from '../src/hex.ts';
import {
  huntAreaProblem,
  isConnected,
  loopIndexOf,
  MAX_HUNT_TILES,
  patrolLoop,
} from '../src/hunting.ts';
import { memberDerived } from '../src/progression.ts';
import { advance, createParty, defaultConfig } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';
import type { Hex, PartyState } from '../src/types.ts';

const cfg = { ...defaultConfig(1000), maxSteps: 6000 };
const HOUR = 3600_000;
const DAY = 24 * HOUR;

function party(seed = 1, level = 1): PartyState {
  const p = createParty({
    id: 'p',
    name: 'T',
    seed,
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
  for (const m of p.members) {
    const d = memberDerived(m, level);
    m.hp = d.maxHp;
    m.mana = d.maxMana;
  }
  return p;
}

/** A connected cluster of `n` open wild hexes of a region, grown from the first one that has room. */
function cluster(zone: string, n: number, near?: Hex): Hex[] {
  const wild = (h: Hex) =>
    isPassable(W, h, ['goblin_keep']) && !siteAt(W, h) && zoneAt(W, h) === zone;
  const all: Hex[] = [];
  for (let row = 0; row < W.height; row++)
    for (let col = 0; col < W.width; col++) if (wild({ col, row })) all.push({ col, row });
  all.sort(
    (a, b) =>
      (near ? Math.abs(a.col - near.col) + Math.abs(a.row - near.row) : 0) -
      (near ? Math.abs(b.col - near.col) + Math.abs(b.row - near.row) : 0),
  );
  for (const seed of all) {
    const got = new Map<string, Hex>([[hexKey(seed), seed]]);
    const queue = [seed];
    while (queue.length > 0 && got.size < n) {
      const cur = queue.shift()!;
      for (const nb of neighbors(W, cur)) {
        if (wild(nb) && !got.has(hexKey(nb)) && got.size < n) {
          got.set(hexKey(nb), nb);
          queue.push(nb);
        }
      }
    }
    if (got.size === n) return [...got.values()];
  }
  throw new Error('no cluster');
}

const oakhaven = W.sites.oakhaven!;

/** The starter world with a small second city two hexes from Oakhaven. */
function withHamlet(avoid: Hex[] = []) {
  const spot = (() => {
    for (const n of neighbors(W, oakhaven)) {
      for (const m of neighbors(W, n)) {
        if (
          isPassable(W, m, []) &&
          !siteAt(W, m) &&
          !sameHex(m, oakhaven) &&
          !avoid.some((h) => sameHex(h, m)) &&
          zoneAt(W, m) === 'greenwood'
        ) {
          return m;
        }
      }
    }
    throw new Error('no spot');
  })();
  return {
    ...W,
    sites: {
      ...W.sites,
      hamlet: { ...oakhaven, id: 'hamlet', name: 'Hamlet', col: spot.col, row: spot.row },
    },
  };
}

describe('the hunting area as a set of hexes', () => {
  const area = cluster('greenwood', 4, oakhaven);

  it('is accepted when it is connected, open, wild and within the limit', () => {
    expect(huntAreaProblem(W, area, [])).toBeNull();
    expect(huntAreaProblem(W, [area[0]!], [])).toBeNull();
    expect(isConnected(W, area)).toBe(true);
  });

  it('is refused empty, too big, repeated, in the sea, on a city or a dungeon, or in pieces', () => {
    expect(huntAreaProblem(W, [], [])).toMatch(/at least one/i);
    const big = cluster('greenwood', MAX_HUNT_TILES + 1, oakhaven);
    expect(huntAreaProblem(W, big, [])).toMatch(/At most 10/);
    expect(huntAreaProblem(W, [area[0]!, area[0]!], [])).toMatch(/twice/);
    const water = {
      col: W.terrain.findIndex((t) => t === 'water') % W.width,
      row: Math.floor(W.terrain.findIndex((t) => t === 'water') / W.width),
    };
    expect(huntAreaProblem(W, [water], [])).toMatch(/cannot walk/);
    expect(huntAreaProblem(W, [{ col: oakhaven.col, row: oakhaven.row }], [])).toMatch(
      /city or a dungeon/,
    );
    const far = cluster('greenwood', 1).concat(cluster('greenwood', 1, { col: 0, row: 0 }));
    if (!sameHex(far[0]!, far[1]!)) expect(huntAreaProblem(W, far, [])).toMatch(/touch/);
    expect(huntAreaProblem(W, [{ col: -1, row: 0 }], [])).toMatch(/outside/);
  });

  it('makes a loop that visits every hex through adjacent steps and comes back to the start', () => {
    const loop = patrolLoop(W, area, area[0]!);
    expect(new Set(loop.map(hexKey))).toEqual(new Set(area.map(hexKey)));
    expect(sameHex(loop[0]!, area[0]!)).toBe(true);
    for (let i = 0; i < loop.length; i++) {
      const next = loop[(i + 1) % loop.length]!;
      expect(
        neighbors(W, loop[i]!).some((n) => sameHex(n, next)),
        `step ${i}`,
      ).toBe(true);
    }
    expect(patrolLoop(W, [area[0]!], area[0]!)).toEqual([area[0]!]);
    expect(loopIndexOf(loop, area[1]!)).toBeGreaterThanOrEqual(0);
  });
});

describe('setting the area', () => {
  const area = cluster('greenwood', 3, oakhaven);

  it('stores the area and a loop that starts at the hex nearest the party, and replaces the old one', () => {
    const p = party();
    expect(setHuntArea(p, W, area, cfg, 0)).toEqual({ ok: true });
    expect(p.hunt!.tiles).toEqual(area);
    expect(p.hunt!.patrol.length).toBeGreaterThanOrEqual(3);
    const other = cluster('greenwood', 2, { col: oakhaven.col - 3, row: oakhaven.row + 3 });
    setHuntArea(p, W, other, cfg, 0);
    expect(p.hunt!.tiles).toEqual(other);
    expect(clearHuntArea(p)).toEqual({ ok: true });
    expect(p.hunt).toBeUndefined();
  });

  it('refuses a bad area and wakes a party waiting in town', () => {
    const p = party();
    expect(setHuntArea(p, W, [], cfg, 0)).toMatchObject({ code: 'invalid_area' });
    p.activity = { kind: 'town', startedAt: 0, ticks: 60 };
    p.nextAt = HOUR;
    setHuntArea(p, W, area, cfg, 5000);
    expect(p.nextAt).toBe(5000);
  });
});

describe('hunting in an area', () => {
  it('one hex: the party goes there and stays, fighting there', () => {
    const p = party(2, 3);
    const hex = cluster('greenwood', 1, { col: oakhaven.col + 3, row: oakhaven.row })[0]!;
    setHuntArea(p, W, [hex], cfg, 0);
    const r = advance(p, 3 * HOUR, W, cfg);
    expect(r.party.pos).toEqual(hex);
    const fights = r.events.filter((e) => e.kind === 'fight');
    expect(fights.length).toBeGreaterThan(5);
  });

  it('several hexes: the party keeps moving round them, and meets enemies as it goes', () => {
    const p = party(3, 3);
    const hexes = cluster('greenwood', 4, { col: oakhaven.col + 3, row: oakhaven.row });
    setHuntArea(p, W, hexes, cfg, 0);
    const visited = new Set<string>();
    let state = p;
    let fights = 0;
    for (let t = 0; t <= 8 * HOUR; t += 120_000) {
      const r = advance(state, t, W, cfg);
      state = r.party;
      fights += r.events.filter((e) => e.kind === 'fight').length;
      visited.add(hexKey(state.pos));
    }
    for (const h of hexes) expect(visited.has(hexKey(h)), `never reached ${hexKey(h)}`).toBe(true);
    expect(fights).toBeGreaterThan(5);
    // Once in the area it stays inside it.
    expect(hexes.some((h) => sameHex(h, state.pos))).toBe(true);
  });

  it('walks to the nearest hex of the area first when it starts outside it', () => {
    const p = party(4, 3);
    const hexes = cluster('greenwood', 3, { col: oakhaven.col + 4, row: oakhaven.row + 1 });
    setHuntArea(p, W, hexes, cfg, 0);
    const r = advance(p, 20 * 60_000, W, cfg);
    expect(r.events.some((e) => e.kind === 'travel')).toBe(true);
  });
});

describe('meeting enemies on the way', () => {
  const walk = (over: Partial<typeof cfg>, seed = 1, ms = 40_000) => {
    const p = party(seed, 20);
    // A long walk through the wild to a dungeon.
    setDestination(p, W, 'goblin_warren', 0);
    // About a minute of game time (a tick is a second here): the party is still on the way.
    return advance(p, ms, W, { ...cfg, ...over });
  };

  it('with no chance anywhere there are no fights on the way', () => {
    const r = walk({ encounterRoad: 0, encounterWild: 0, encounterHunt: 0 });
    expect(r.events.some((e) => e.kind === 'fight')).toBe(false);
    // It did walk: it is no longer in the city.
    expect(r.party.pos).not.toEqual({ col: oakhaven.col, row: oakhaven.row });
  });

  it('a certain chance in the wild means a fight on every wild step', () => {
    const r = walk({ encounterRoad: 0, encounterWild: 1, encounterHunt: 1 }, 1, 90_000);
    expect(r.events.filter((e) => e.kind === 'fight').length).toBeGreaterThanOrEqual(1);
  });

  it('roads are quieter than the wild: the same walk meets fewer enemies when its hexes are roads', () => {
    let road = 0;
    let wild = 0;
    for (let seed = 1; seed <= 6; seed++) {
      road += walk({ encounterRoad: 0.02, encounterWild: 0.02 }, seed).events.filter(
        (e) => e.kind === 'fight',
      ).length;
      wild += walk({ encounterRoad: 0.5, encounterWild: 0.5 }, seed).events.filter(
        (e) => e.kind === 'fight',
      ).length;
    }
    expect(wild).toBeGreaterThan(road);
  });

  it('never in a city or at a dungeon', () => {
    // A party one hex from the city, sent into it, walks into it without a fight.
    const p = party(5, 20);
    p.pos = { col: oakhaven.col + 1, row: oakhaven.row };
    setDestination(p, W, 'oakhaven', 0);
    const r = advance(p, 30_000, W, {
      ...cfg,
      encounterRoad: 1,
      encounterWild: 1,
      encounterHunt: 1,
    });
    expect(r.events.some((e) => e.kind === 'arrive' && e.payload.siteId === 'oakhaven')).toBe(true);
    expect(r.events.some((e) => e.kind === 'fight')).toBe(false);
  });
});

describe('quests that are done wait to be handed in', () => {
  it('a finished quest pays nothing and the party goes on with the next thing', () => {
    const p = party(6, 2);
    grantQuest(p, W, 'pest_control');
    const r = advance(p, 12 * HOUR, W, cfg);
    expect(r.events.some((e) => e.kind === 'quest_done')).toBe(true);
    expect(r.events.some((e) => e.kind === 'quest_completed')).toBe(false);
    const q = r.party.quests.active.find((x) => x.id === 'pest_control')!;
    expect(q.doneAt).toBeDefined();
    expect(r.party.quests.completed).toEqual([]);
  });

  it('is handed in whole at a city, or not at all when its items do not fit; the next one is tried', () => {
    const p = party(7, 10);
    p.pos = { col: oakhaven.col, row: oakhaven.row };
    // Two quests with an item each, both done.
    for (const id of ['wolves_at_the_door', 'pest_control']) grantQuest(p, W, id);
    for (const q of p.quests.active) {
      const def = W.quests[q.id]!;
      q.progress = def.objectives.map((o) => (o.type === 'kill' ? o.count : 1));
      q.doneAt = 1;
    }
    const events: string[] = [];
    const items = ['wolves_at_the_door', 'pest_control']
      .map((id) => W.quests[id]!.reward.item)
      .filter(Boolean);
    const room = items.length === 2 ? 1 : 0;
    const bag: never[] = [];
    const result = handInQuests(p, W, cfg, 5, { into: bag, room }, (kind) => events.push(kind));
    if (items.length === 2) {
      expect(result.delivered).toHaveLength(1);
      expect(result.waiting).toHaveLength(1);
      expect(events).toContain('quest_waiting');
      expect(p.quests.active).toHaveLength(1);
    } else {
      // Only one of them gives an item: both fit in one slot.
      expect(result.delivered.length + result.waiting.length).toBe(2);
    }
  });

  it('is handed in by the player at a city, and only at a city', () => {
    const p = party(8, 10);
    grantQuest(p, W, 'pest_control');
    const q = p.quests.active[0]!;
    q.progress = [8];
    q.doneAt = 1;
    p.pos = { col: oakhaven.col + 5, row: oakhaven.row };
    expect(handInAtCity(p, W, cfg, 10)).toMatchObject({ code: 'not_in_city' });
    p.pos = { col: oakhaven.col, row: oakhaven.row };
    expect(handInAtCity(p, W, cfg, 10)).toMatchObject({ ok: true });
    expect(p.quests.completed).toContain('pest_control');
    expect(handInAtCity(p, W, cfg, 10)).toMatchObject({ code: 'nothing_to_hand_in' });
  });

  it('the party hands in when it arrives at a city it was sent to', () => {
    const p = party(9, 10);
    grantQuest(p, W, 'pest_control');
    const q = p.quests.active[0]!;
    q.progress = [8];
    q.doneAt = 1;
    p.pos = { col: oakhaven.col + 3, row: oakhaven.row };
    setDestination(p, W, 'oakhaven', 0);
    const r = advance(p, 2 * HOUR, W, cfg);
    expect(r.events.some((e) => e.kind === 'quest_completed')).toBe(true);
    expect(r.party.quests.completed).toContain('pest_control');
  });
});

describe('taking, disabling and choosing quests', () => {
  it('quests are taken in a city, not out in the wild', () => {
    const p = party(10, 5);
    p.pos = { col: oakhaven.col + 5, row: oakhaven.row };
    expect(takeQuest(p, W, 'pest_control', 0)).toMatchObject({ code: 'not_in_city' });
    p.pos = { col: oakhaven.col, row: oakhaven.row };
    expect(takeQuest(p, W, 'pest_control', 0)).toEqual({ ok: true });
  });

  it('a disabled quest is kept but the party does not go for it; enabling sends it', () => {
    const p = party(11, 2);
    grantQuest(p, W, 'scout_the_warren');
    expect(setQuestEnabled(p, 'scout_the_warren', false)).toEqual({ ok: true });
    const off = advance(p, 3 * HOUR, W, { ...cfg, encounterWild: 0, encounterRoad: 0 });
    expect(
      off.events.some((e) => e.kind === 'arrive' && e.payload.siteId === 'goblin_warren'),
    ).toBe(false);
    expect(off.party.quests.active).toHaveLength(1);
    expect(setQuestEnabled(off.party, 'scout_the_warren', true)).toEqual({ ok: true });
    const on = advance(off.party, 8 * HOUR, W, cfg);
    expect(on.events.some((e) => e.kind === 'quest_done')).toBe(true);
    expect(setQuestEnabled(on.party, 'scout_the_warren', false)).toMatchObject({
      code: 'quest_done',
    });
  });

  it('goes for the quest whose target is the closest first', () => {
    // Two visit quests: the hamlet (two hexes away) and the warren (eight hexes away).
    const base = withHamlet();
    const world = {
      ...base,
      quests: {
        ...base.quests,
        near: {
          ...base.quests.scout_the_warren!,
          id: 'near',
          objectives: [{ type: 'visit' as const, siteId: 'hamlet' }],
          minLevel: 1,
        },
        far: {
          ...base.quests.scout_the_warren!,
          id: 'far',
          objectives: [{ type: 'visit' as const, siteId: 'goblin_warren' }],
          minLevel: 1,
        },
      },
    };
    const p = party(12, 10);
    // The far quest is taken first, but the near one is closer.
    expect(grantQuest(p, world, 'far')).toEqual({ ok: true });
    expect(grantQuest(p, world, 'near')).toEqual({ ok: true });
    const r = advance(p, 20 * HOUR, world, { ...cfg, encounterWild: 0, encounterRoad: 0 });
    const arrivals = r.events.filter((e) => e.kind === 'arrive').map((e) => e.payload.siteId);
    expect(arrivals.indexOf('hamlet')).toBeGreaterThanOrEqual(0);
    expect(arrivals.indexOf('goblin_warren')).toBeGreaterThan(arrivals.indexOf('hamlet'));
  });
});

describe('the order of what the party does', () => {
  const area = cluster('greenwood', 3, { col: oakhaven.col + 3, row: oakhaven.row });

  it('a destination first, then quests, then the hunting area', () => {
    const world = withHamlet(area);
    const p = party(13, 10);
    grantQuest(p, world, 'scout_the_warren');
    setHuntArea(p, world, area, cfg, 0);
    setDestination(p, world, 'hamlet', 0);
    const noFights = { ...cfg, encounterWild: 0, encounterRoad: 0, encounterHunt: 0 };
    const r = advance(p, 40 * HOUR, world, noFights);
    const arrivals = r.events.filter((e) => e.kind === 'arrive').map((e) => e.payload.siteId);
    expect(arrivals[0]).toBe('hamlet');
    expect(arrivals).toContain('goblin_warren');
    expect(arrivals.indexOf('hamlet')).toBeLessThan(arrivals.indexOf('goblin_warren'));
    // After both it ends up hunting in the area.
    expect(area.some((h) => sameHex(h, r.party.pos))).toBe(true);
  });

  it('with no quest and no area the party still hunts on its own, as before', () => {
    const r = advance(party(14, 3), 2 * HOUR, W, cfg);
    expect(r.events.filter((e) => e.kind === 'fight').length).toBeGreaterThan(3);
  });
});

describe('being defeated', () => {
  it('returns to the last city, rests, and sets out again for the area; the player is told how often it happened', () => {
    // A level 1 party in a region built for level 6 and up.
    const p = party(15, 1);
    p.cleared = ['goblin_keep'];
    const area = cluster('east_moors', 2, oakhaven);
    setHuntArea(p, W, area, cfg, 0);
    let state = p;
    let defeats = 0;
    const log: Array<{ kind: string; payload: Record<string, unknown> }> = [];
    for (let t = 0; t <= 4 * DAY && defeats < 3; t += 600_000) {
      const r = advance(state, t, W, cfg);
      state = r.party;
      for (const ev of r.events) {
        log.push(ev);
        if (ev.kind === 'defeat') {
          defeats++;
          expect(ev.payload.defeatsHere).toBe(defeats);
        }
      }
    }
    expect(defeats).toBeGreaterThanOrEqual(3);
    expect(state.status).toBe('active');
    expect(state.hunt).toBeDefined();
    expect(state.defeatsHere).toBeGreaterThanOrEqual(3);
    // After a defeat it rests (forced) and then walks again from the city it woke up in.
    const at = log.findIndex((x) => x.kind === 'defeat');
    const after = log.slice(at + 1);
    expect(after.some((x) => x.kind === 'rest')).toBe(true);
    const walk = after.find((x) => x.kind === 'travel');
    expect(walk).toBeDefined();
    expect(walk!.payload.from).toEqual({ col: oakhaven.col, row: oakhaven.row });
  });

  it('setting a new area starts the count again', () => {
    const p = party();
    p.defeatsHere = 4;
    setHuntArea(p, W, cluster('greenwood', 1, oakhaven), cfg, 0);
    expect(p.defeatsHere).toBe(0);
  });
});

describe('the story: quests, an area, a disabled quest and a hand-in', () => {
  it('takes three quests in the city, disables one, hunts in an area, and hands in later', () => {
    const p = party(21, 2);
    // In the city: three quests, one switched off, an area of three hexes.
    for (const id of ['pest_control', 'wolves_at_the_door', 'scout_the_warren']) {
      expect(takeQuest(p, W, id, 0)).toEqual({ ok: true });
    }
    expect(setQuestEnabled(p, 'scout_the_warren', false)).toEqual({ ok: true });
    const area = cluster('greenwood', 3, { col: oakhaven.col + 3, row: oakhaven.row });
    expect(setHuntArea(p, W, area, cfg, 0)).toEqual({ ok: true });

    // Hours later: the two enabled quests are done, nothing is paid, the disabled one was not visited.
    const first = advance(p, 20 * HOUR, W, cfg);
    const done = new Set(
      first.events.filter((e) => e.kind === 'quest_done').map((e) => e.payload.questId),
    );
    expect(done.has('pest_control') && done.has('wolves_at_the_door')).toBe(true);
    expect(done.has('scout_the_warren')).toBe(false);
    expect(first.events.some((e) => e.kind === 'quest_completed')).toBe(false);
    expect(first.party.level).toBeGreaterThan(2);
    // And then it hunts in the area, until told otherwise.
    expect(first.party.hunt).toBeDefined();

    // The player turns the third quest on: the party goes for it.
    setQuestEnabled(first.party, 'scout_the_warren', true);
    const second = advance(first.party, 40 * HOUR, W, cfg);
    expect(
      second.events.some(
        (e) => e.kind === 'quest_done' && e.payload.questId === 'scout_the_warren',
      ),
    ).toBe(true);

    // The player sends the party to the city with some room in the bag: everything is handed in.
    second.party.bag = [];
    setDestination(second.party, W, 'oakhaven', 60 * HOUR);
    const third = advance(second.party, 100 * HOUR, W, cfg);
    const paid = third.events
      .filter((e) => e.kind === 'quest_completed')
      .map((e) => e.payload.questId);
    expect(new Set(paid)).toEqual(
      new Set(['pest_control', 'wolves_at_the_door', 'scout_the_warren']),
    );
    expect(third.party.quests.active).toEqual([]);
  });
});
