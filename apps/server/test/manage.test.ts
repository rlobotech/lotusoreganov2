import { CONDITIONS, MAX_CONDITIONS, MOVE_MODES } from '@game/engine';
import {
  BASE_ATTRIBUTE,
  CONDITION_CATALOG,
  CLASS_POINT_POWER_PCT,
  LEVELS_PER_ROW,
  MAX_ATTRIBUTE,
  MAX_AI_CONDITIONS,
  MAX_AI_ROWS,
  MAX_CLASS_SKILL_LEVEL,
  MAX_SKILL_LEVEL,
  MOVE_CATALOG,
  SKILL_LEVEL_POWER_PCT,
  SKILL_SLOT_LEVELS,
} from '@game/shared';
import {
  BASE_ATTRIBUTE as WORLD_BASE_ATTRIBUTE,
  defaultConfig,
  equippedLimit,
  LEVELS_PER_ROW as WORLD_LEVELS_PER_ROW,
  MAX_AI_ROWS as WORLD_MAX_AI_ROWS,
  MAX_ATTRIBUTE as WORLD_MAX_ATTRIBUTE,
  MAX_CLASS_SKILL_LEVEL as WORLD_MAX_CLASS,
  MAX_SKILL_LEVEL as WORLD_MAX_SKILL,
  POWER_PER_CLASS_POINT,
  POWER_PER_SKILL_LEVEL,
  memberDerived,
  STARTER_WORLD,
  type PartyState,
} from '@game/world';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { createPool, type Pool } from '../src/db/pool.ts';

const DATABASE_URL = process.env.TEST_DATABASE_URL!;
const cfg = { ...defaultConfig(1000), maxSteps: 5000 };
const world = STARTER_WORLD;

let pool: Pool;
let app: FastifyInstance;

const members = [
  { name: 'Brann', race: 'dwarf', cls: 'warrior' },
  { name: 'Lyra', race: 'elf', cls: 'mage' },
  { name: 'Odo', race: 'human', cls: 'priest' },
  { name: 'Kesh', race: 'orc', cls: 'ranger' },
];

let n = 0;
async function signUp(): Promise<string> {
  n += 1;
  await pool.query('INSERT INTO invite_codes (code, uses_left) VALUES ($1, 1)', [`INV-${n}`]);
  const res = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `m${n}@example.com`,
      username: `Manager_${n}`,
      password: 'correct horse battery',
      inviteCode: `INV-${n}`,
    },
  });
  return String(res.headers['set-cookie']).split(';')[0]!;
}

async function newParty(cookie: string): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/parties',
    headers: { cookie },
    payload: { name: 'The Managers', members },
  });
  expect(res.statusCode).toBe(201);
  return res.json().party.id;
}

async function stateOf(id: string): Promise<PartyState> {
  return (await pool.query('SELECT state FROM parties WHERE id = $1', [id])).rows[0].state;
}

/** Edit the stored state directly to set up a scenario. */
async function patch(id: string, fn: (s: PartyState) => void) {
  const s = await stateOf(id);
  fn(s);
  await pool.query(
    `UPDATE parties SET state = $2, next_tick_at = to_timestamp($3::float8 / 1000.0) WHERE id = $1`,
    [id, JSON.stringify(s), s.nextAt ?? Date.now() + 3600_000],
  );
}

const sword = {
  id: 'sw1',
  name: 'Rusty Sword',
  rarity: 'common',
  itemLevel: 4,
  value: 20,
  favorite: false,
  slot: 'weapon',
  bonuses: { str: 3, dex: 1 },
};

const call = (
  cookie: string,
  method: 'POST' | 'PUT' | 'DELETE' | 'GET',
  url: string,
  payload?: object,
) => app.inject({ method, url, headers: { cookie }, payload });

beforeAll(async () => {
  pool = createPool(DATABASE_URL);
  const config = loadConfig({ NODE_ENV: 'test', DATABASE_URL } as NodeJS.ProcessEnv);
  app = await buildApp({ config, pool, rateLimit: false, sim: cfg });
});
afterAll(async () => {
  await app.close();
  await pool.end();
});
beforeEach(async () => {
  await pool.query('TRUNCATE users, invite_codes, auth_events RESTART IDENTITY CASCADE');
});

/** The account's first saved party (what the old GET /parties/me answered). */
async function getMe(cookie: string) {
  const slots = (await app.inject({ method: 'GET', url: '/parties', headers: { cookie } })).json()
    .slots as Array<{ party: { id: string } | null }>;
  const first = slots.find((s) => s.party);
  if (!first) return { json: () => ({ party: null }) };
  return app.inject({ method: 'GET', url: `/parties/${first.party!.id}`, headers: { cookie } });
}

describe('summary', () => {
  it('shows attributes, equipment, skills, ai and points for every member', async () => {
    const cookie = await signUp();
    await newParty(cookie);
    const { party } = (await getMe(cookie)).json();
    const m = party.members[0];
    expect(m.attributes.total.str).toBeGreaterThan(0);
    expect(m.attributes.base).toBeDefined();
    expect(m.equipment.weapon.weapon.max).toBeGreaterThan(0);
    expect(m.combat.weapon).toEqual(m.equipment.weapon.weapon);
    expect(Object.keys(m.combat.resist).length).toBeGreaterThan(0);
    expect(m.skills).toContain('attack');
    expect(m.ai.length).toBeGreaterThan(0);
    expect(m.autoAlloc).toBe(true);
    expect(party.inTown).toBe(false);
  });

  it('serves the skill catalog publicly', async () => {
    const res = await app.inject({ method: 'GET', url: '/content/skills' });
    expect(res.statusCode).toBe(200);
    const fire = res.json().skills.find((s: { id: string }) => s.id === 'fireball');
    expect(fire).toMatchObject({ manaCost: 6, range: 5, radius: 1 });
  });
});

describe('gear and bag', () => {
  it('equips, unequips, favorites and discards through the API', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      for (const m of s.members) m.equipment = {};
      s.bag.push(sword as never, { ...sword, id: 'sw2' } as never);
    });
    const base = `/parties/${id}`;

    const eq = await call(cookie, 'POST', `${base}/equip`, { memberId: 'm1', itemId: 'sw1' });
    expect(eq.statusCode).toBe(200);
    const m = eq.json().party.members[0];
    expect(m.equipment.weapon.id).toBe('sw1');
    expect(m.attributes.gear.str).toBe(3);

    expect(
      (await call(cookie, 'POST', `${base}/equip`, { memberId: 'm1', itemId: 'nope' })).statusCode,
    ).toBe(404);
    expect(
      (await call(cookie, 'POST', `${base}/equip`, { memberId: 'zz', itemId: 'sw2' })).statusCode,
    ).toBe(404);

    const fav = await call(cookie, 'POST', `${base}/items/sw2/favorite`, { value: true });
    expect(fav.json().party.bag[0].favorite).toBe(true);
    expect((await call(cookie, 'DELETE', `${base}/items/sw2`)).statusCode).toBe(409);
    await call(cookie, 'POST', `${base}/items/sw2/favorite`, { value: false });
    expect((await call(cookie, 'DELETE', `${base}/items/sw2`)).json().party.bag).toHaveLength(0);

    const un = await call(cookie, 'POST', `${base}/unequip`, { memberId: 'm1', slot: 'weapon' });
    expect(un.json().party.members[0].equipment).toEqual({});
    expect(un.json().party.bag).toHaveLength(1);
    expect(
      (await call(cookie, 'POST', `${base}/unequip`, { memberId: 'm1', slot: 'sword' })).statusCode,
    ).toBe(400);
  });

  it('moves items between bags and worn slots, and sorts the shared bag', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      for (const m of s.members) m.equipment = {};
      s.bag.push(
        sword as never,
        { ...sword, id: 'sw2', rarity: 'epic' } as never,
        { ...sword, id: 'sw3', slot: undefined } as never,
      );
    });
    const base = `/parties/${id}`;
    const move = (itemId: string, to: unknown) =>
      call(cookie, 'POST', `${base}/move`, { itemId, to });

    const first = (await getMe(cookie)).json().party;
    expect(first.bagSize).toBe(40);
    expect(first.personalBagSize).toBe(5);
    expect(first.members[0].bag).toEqual([]);

    const toPersonal = await move('sw1', { kind: 'personal', memberId: 'm2' });
    expect(toPersonal.statusCode).toBe(200);
    expect(toPersonal.json().party.members[1].bag.map((i: { id: string }) => i.id)).toEqual([
      'sw1',
    ]);
    expect(toPersonal.json().party.bag).toHaveLength(2);

    const worn = await move('sw1', { kind: 'equip', memberId: 'm1' });
    expect(worn.json().party.members[0].equipment.weapon.id).toBe('sw1');
    expect(worn.json().party.members[1].bag).toEqual([]);

    expect((await move('sw3', { kind: 'equip', memberId: 'm1' })).statusCode).toBe(409);
    expect((await move('nope', { kind: 'bag' })).statusCode).toBe(404);
    expect((await move('sw2', { kind: 'personal', memberId: 'zz' })).statusCode).toBe(404);
    expect((await move('sw2', { kind: 'spaceship' })).statusCode).toBe(400);

    const sorted = await call(cookie, 'POST', `${base}/sort-bag`);
    expect(sorted.json().party.bag.map((i: { id: string }) => i.id)).toEqual(['sw2', 'sw3']);
  });

  it("another player cannot move a party's items", async () => {
    const owner = await signUp();
    const intruder = await signUp();
    const id = await newParty(owner);
    await patch(id, (s) => void s.bag.push(sword as never));
    const res = await call(intruder, 'POST', `/parties/${id}/move`, {
      itemId: 'sw1',
      to: { kind: 'personal', memberId: 'm1' },
    });
    expect(res.statusCode).toBe(404);
    expect((await stateOf(id)).bag).toHaveLength(1);
  });

  it("another player's actions are refused", async () => {
    const owner = await signUp();
    const intruder = await signUp();
    const id = await newParty(owner);
    await patch(id, (s) => void s.bag.push(sword as never));
    const res = await call(intruder, 'POST', `/parties/${id}/equip`, {
      memberId: 'm1',
      itemId: 'sw1',
    });
    expect(res.statusCode).toBe(404);
    expect((await stateOf(id)).bag).toHaveLength(1);
  });
});

describe('class skills and skill books', () => {
  it('shows class skills and locked skills, and a book teaches a skill through the API', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    const { party } = (await getMe(cookie)).json();
    const warrior = party.members[0];
    // The Warrior starts with row 1 of its own tree at level 1: two sword masteries and Slash.
    expect(warrior.classSkills.find((x: { id: string }) => x.id === 'warrior').level).toBe(3);
    // Every class tree is listed, the ones without skills at level 0.
    expect(warrior.classSkills).toHaveLength(11);
    expect(warrior.classSkills.find((x: { id: string }) => x.id === 'mage').level).toBe(0);
    expect(warrior.equipped).toContain('sword_slash');
    expect(warrior.equipLimit).toBe(6);
    expect(Array.isArray(warrior.locked)).toBe(true);
    const catalog = (await call(cookie, 'GET', '/content/skills')).json();
    expect(JSON.stringify(catalog)).toContain('vanish_strike');

    await patch(id, (s) => {
      s.bag.push({
        id: 'book1',
        name: 'Book of the Rogue',
        rarity: 'common',
        itemLevel: 3,
        value: 6,
        favorite: false,
        teachesClass: 'rogue',
      } as never);
    });
    const read = await call(cookie, 'POST', `/parties/${id}/learn`, {
      memberId: 'm1',
      itemId: 'book1',
    });
    expect(read.statusCode).toBe(200);
    expect(read.json().party.members[0].skills).toContain('dash');
    expect(read.json().party.bag.find((i: { id: string }) => i.id === 'book1')).toBeUndefined();

    const again = await call(cookie, 'POST', `/parties/${id}/learn`, {
      memberId: 'm1',
      itemId: 'book1',
    });
    expect(again.statusCode).toBeGreaterThanOrEqual(400);
  });
});

describe('carrying skills', () => {
  it('puts a skill down and carries it again through the API, and reports weapon problems', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    const base = `/parties/${id}/skills`;
    const body = { memberId: 'm1', skillId: 'sword_slash' };
    // The AI rows that use Slash do not stop it being put down: they are skipped until it is carried again.
    const down = await call(cookie, 'POST', `${base}/put-down`, body);
    expect(down.statusCode).toBe(200);
    expect(down.json().party.members[0].equipped).not.toContain('sword_slash');
    const up = await call(cookie, 'POST', `${base}/carry`, body);
    expect(up.statusCode).toBe(200);
    expect(up.json().party.members[0].equipped).toContain('sword_slash');
    const again = await call(cookie, 'POST', `${base}/carry`, body);
    expect(again.statusCode).toBe(409);
    expect(up.json().party.members[0].skillIssues).toEqual({});
    // The catalogue tells the tree view what a skill needs.
    const body2 = (await call(cookie, 'GET', '/content/skills')).json();
    const catalog = (Array.isArray(body2) ? body2 : body2.skills) as Array<{
      id: string;
      requires: { classes?: Record<string, number> };
      measure: string;
      needs: string[];
    }>;
    const whirl = catalog.find((s) => s.id === 'whirlwind')!;
    expect(whirl.requires.classes).toEqual({ warrior: 20 });
    expect(whirl.needs).toEqual(['Warrior level 20', 'Lunge level 3']);
    // A skill that needs another tree's skill names the class (Chain Lightning needs Storm Bolt, both Shaman: none here).
    expect(catalog.find((s) => s.id === 'shadow_step')!.needs).toEqual([
      'Rogue level 10',
      'Dash level 2',
    ]);
    expect(whirl.measure).toBe('damage');
  });
});

describe('what the AI tab needs from the API', () => {
  it('keeps the shared AI catalog equal to the engine one', () => {
    expect(CONDITION_CATALOG).toEqual(CONDITIONS.map((c) => ({ ...c, targets: [...c.targets] })));
    expect(MAX_AI_CONDITIONS).toBe(MAX_CONDITIONS);
    expect(MAX_AI_ROWS).toBe(WORLD_MAX_AI_ROWS);
    expect(MOVE_CATALOG.map((m) => m.mode).sort()).toEqual([...MOVE_MODES].sort());
  });

  it('saves rows, refuses bad ones, resets to the default and lists the targets of a skill', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    const url = `/parties/${id}/members/m1/ai`;
    const rows = [
      {
        skill: 'weapon_attack',
        target: 'enemy',
        conditions: [{ kind: 'lowest_hp', required: false }],
        before: { mode: 'toward' },
      },
    ];
    const saved = await call(cookie, 'PUT', url, { rules: rows });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().party.members[0].ai).toEqual(rows);
    const bad = await call(cookie, 'PUT', url, {
      rules: [{ skill: 'weapon_attack', target: 'ground' }],
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe('bad_rules');
    const reset = await call(cookie, 'POST', `${url}/reset`);
    const ai = reset.json().party.members[0].ai;
    expect(ai[ai.length - 1].skill).toBe('weapon_attack');
    expect(ai.length).toBeGreaterThan(1);
    const skills = (await call(cookie, 'GET', '/content/skills')).json().skills as Array<{
      id: string;
      targets: string[];
    }>;
    expect(skills.find((s) => s.id === 'fireball')?.targets).toEqual(['ground', 'enemy']);
  });
});

describe('what the Spellbook needs from the API', () => {
  it('keeps the shared skill numbers equal to the world rules', () => {
    expect(MAX_SKILL_LEVEL).toBe(WORLD_MAX_SKILL);
    expect(MAX_CLASS_SKILL_LEVEL).toBe(WORLD_MAX_CLASS);
    expect(LEVELS_PER_ROW).toBe(WORLD_LEVELS_PER_ROW);
    expect(SKILL_LEVEL_POWER_PCT / 100).toBeCloseTo(POWER_PER_SKILL_LEVEL);
    expect(CLASS_POINT_POWER_PCT / 100).toBeCloseTo(POWER_PER_CLASS_POINT);
    SKILL_SLOT_LEVELS.forEach((level, i) => expect(equippedLimit(level)).toBe(6 + i));
    expect(equippedLimit(SKILL_SLOT_LEVELS[1] - 1)).toBe(6);
  });

  it('lists the skills with their row and column, and which trees a hero has opened', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    const { party } = (await getMe(cookie)).json();
    const catalog = (await call(cookie, 'GET', '/content/skills')).json();
    const list = (Array.isArray(catalog) ? catalog : catalog.skills) as Array<{
      id: string;
      home: string;
      row: number;
      col: number;
    }>;
    expect(list.find((x) => x.id === 'whirlwind')).toMatchObject({
      home: 'warrior',
      row: 5,
      col: 2,
    });
    expect(list.find((x) => x.id === 'sword_slash')).toMatchObject({ row: 1, col: 2 });
    // The catalogue also lists skills without a combat definition (masteries): they have a place too.
    expect(list.find((x) => x.id === 'bow_mastery')).toMatchObject({ home: 'ranger', row: 1 });
    const open = (m: { classSkills: Array<{ id: string; open: boolean }> }) =>
      m.classSkills.filter((c) => c.open).map((c) => c.id);
    expect(open(party.members[0])).toEqual(['warrior']);
    expect(open(party.members[1])).toEqual(['mage']);

    // Every attack and healing skill has the range it deals or heals now; buffs say what they change.
    const out = party.members[0].skillOutput;
    expect(out.sword_slash.min).toBeGreaterThan(0);
    expect(out.sword_slash.max).toBeGreaterThanOrEqual(out.sword_slash.min);
    expect(out.sword_slash.heal).toBe(false);
    expect(party.members[1].skillOutput.ember).toMatchObject({ type: 'fire', heal: false });
    expect(party.members[2].skillOutput.heal).toMatchObject({ type: null, heal: true });
    expect(out.war_cry).toBeUndefined();
    const cry = list.find((x) => x.id === 'war_cry') as unknown as {
      status: { stat: string; amount: number; duration: number };
    };
    expect(cry.status).toMatchObject({ stat: 'damage', amount: 25, duration: 3 });

    // A class book opens a tree for the hero who reads it; its row 2 skills are listed as locked, not row 1.
    await patch(id, (s) => {
      s.bag.push({
        id: 'bk',
        name: 'Book of the Rogue',
        rarity: 'uncommon',
        itemLevel: 3,
        value: 6,
        favorite: false,
        teachesClass: 'rogue',
      } as never);
    });
    const read = await call(cookie, 'POST', `/parties/${id}/learn`, {
      memberId: 'm2',
      itemId: 'bk',
    });
    expect(read.statusCode).toBe(200);
    const mage = read.json().party.members[1];
    expect(open(mage)).toEqual(['mage', 'rogue']);
    const locked = mage.locked.map((x: { skill: string }) => x.skill);
    expect(locked).toContain('stab');
    expect(locked).not.toContain('dash');
    expect(locked).not.toContain('chain_lightning');
  });
});

describe('caravan', () => {
  it('equips accessories, shows effects, and sends the pet on a trip through the API', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    const acc = (kind: string, tier: number, aid: string) => ({
      id: aid,
      name: `${kind} ${tier}`,
      rarity: 'uncommon',
      itemLevel: tier * 10,
      value: 100,
      favorite: false,
      caravan: { kind, tier },
    });
    await patch(id, (s) => {
      s.bag.push(acc('pet', 2, 'pet1') as never, acc('bag', 2, 'bag1') as never);
      s.bag.push({
        id: 'junk',
        name: 'Junk',
        rarity: 'common',
        itemLevel: 1,
        value: 100,
        favorite: false,
      } as never);
    });
    const base = `/parties/${id}`;
    const before = (await getMe(cookie)).json().party;
    expect(before.caravanEffects.bagSlots).toBe(0);
    expect(before.pet.equipped).toBe(false);

    const eq = await call(cookie, 'POST', `${base}/caravan/equip`, { itemId: 'bag1' });
    expect(eq.statusCode).toBe(200);
    expect(eq.json().party.bagSize).toBe(before.bagSize + eq.json().party.caravanTiers.bagSlots[1]);
    expect(eq.json().party.caravanEffects.bagSlots).toBe(10);
    expect(
      (await call(cookie, 'POST', `${base}/caravan/equip`, { itemId: 'junk' })).statusCode,
    ).toBe(409);

    expect((await call(cookie, 'GET', `${base}/pet/shop`)).statusCode).toBe(409);
    await call(cookie, 'POST', `${base}/caravan/equip`, { itemId: 'pet1' });
    const shop = (await call(cookie, 'GET', `${base}/pet/shop`)).json();
    expect(shop.city.id).toBe('oakhaven');
    expect(shop.stock.length).toBeGreaterThan(0);

    const sent = await call(cookie, 'POST', `${base}/pet/send`, {
      itemIds: ['junk'],
      stockIds: [],
    });
    expect(sent.statusCode).toBe(200);
    const pet = sent.json().party.pet;
    expect(pet.trip.phase).toBe('out');
    expect(sent.json().party.bag.find((i: { id: string }) => i.id === 'junk')).toBeUndefined();
    const again = await call(cookie, 'POST', `${base}/pet/send`, {
      itemIds: [],
      stockIds: [shop.stock[0].id],
    });
    expect(again.statusCode).toBeGreaterThanOrEqual(400);

    const off = await call(cookie, 'POST', `${base}/caravan/unequip`, { kind: 'pet' });
    expect(off.statusCode).toBeGreaterThanOrEqual(400);
    const bad = await call(cookie, 'POST', `${base}/caravan/unequip`, { kind: 'wing' });
    expect(bad.statusCode).toBe(400);
  });
});

describe('points and combat AI', () => {
  it('spends points, resets them and toggles auto-spend', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      s.members[0]!.points = 3;
      s.members[0]!.autoAlloc = false;
    });
    const base = `/parties/${id}/members/m1`;
    const ok = await call(cookie, 'POST', `${base}/allocate`, { alloc: { str: 2, dex: 1 } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().party.members[0]).toMatchObject({ points: 0 });
    expect(ok.json().party.members[0].attributes.alloc.str).toBe(2);
    expect((await call(cookie, 'POST', `${base}/allocate`, { alloc: { str: 1 } })).statusCode).toBe(
      409,
    );
    expect(
      (await call(cookie, 'POST', `${base}/allocate`, { alloc: { str: -1 } })).statusCode,
    ).toBe(400);

    const reset = await call(cookie, 'POST', `${base}/reset-points`);
    expect(reset.json().party.members[0].points).toBe(3);
    const auto = await call(cookie, 'POST', `${base}/auto-alloc`, { auto: true });
    expect(auto.json().party.members[0].autoAlloc).toBe(true);
  });

  it('saves valid AI rules, rejects invalid ones, and can reset to the class default', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    const url = `/parties/${id}/members/m1/ai`;
    const good = await call(cookie, 'PUT', url, {
      rules: [
        { skill: 'sword_slash', when: { selfManaAbovePct: 40 } },
        { skill: 'weapon_attack', order: 'lowest_hp' },
      ],
    });
    expect(good.statusCode).toBe(200);
    expect(good.json().party.members[0].ai).toHaveLength(2);
    expect(good.json().party.members[0].aiAutoAdd).toBe(true);
    const off = await call(cookie, 'PUT', url, { rules: [{ skill: 'wait' }], autoAdd: false });
    expect(off.json().party.members[0].aiAutoAdd).toBe(false);
    await call(cookie, 'PUT', url, { rules: good.json().party.members[0].ai });

    const bad = await call(cookie, 'PUT', url, { rules: [{ skill: 'fireball' }] });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe('bad_rules');
    expect((await call(cookie, 'PUT', url, { rules: 'x' })).statusCode).toBe(400);
    expect((await stateOf(id)).members[0]!.ai).toHaveLength(2);

    const reset = await call(cookie, 'POST', `${url}/reset`);
    expect(reset.json().party.members[0].ai[0].skill).toBe('sword_slash');
  });

  it('lists the cities with the one the party is in', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    const res = await call(cookie, 'GET', `/parties/${id}/cities`);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.canTeleport).toBe(true);
    expect(body.cities.filter((c: { here: boolean }) => c.here)).toHaveLength(1);
    expect(body.cities[0]).toHaveProperty('quests.available');
  });

  it('moves heroes in the formation, refuses bad tiles, and resets to the line', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    const url = `/parties/${id}/formation`;
    const fresh = await call(cookie, 'GET', `/parties/${id}`);
    expect(fresh.json().party.formationDefault).toBe(true);

    const moved = await call(cookie, 'PUT', url, { spots: [{ memberId: 'm2', col: 1, row: 3 }] });
    expect(moved.statusCode).toBe(200);
    expect(moved.json().party.formation.m2).toEqual({ col: 1, row: 3 });
    expect(moved.json().party.formationDefault).toBe(false);

    const clash = await call(cookie, 'PUT', url, { spots: [{ memberId: 'm1', col: 1, row: 3 }] });
    expect(clash.statusCode).toBe(400);
    expect(
      (await call(cookie, 'PUT', url, { spots: [{ memberId: 'm1', col: 2, row: 0 }] })).statusCode,
    ).toBe(400);

    const reset = await call(cookie, 'DELETE', url);
    expect(reset.json().party.formationDefault).toBe(true);
    expect((await stateOf(id)).formation).toBeUndefined();
  });
});

describe('destination and quests', () => {
  it('a destination replaces the one before and is cancelled; a quest can be switched off', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await call(cookie, 'PUT', `/parties/${id}/destination`, { siteId: 'goblin_warren' });
    await call(cookie, 'PUT', `/parties/${id}/destination`, { siteId: 'oakhaven' });
    const mine = async () => (await getMe(cookie)).json().party;
    expect((await mine()).destination).toMatchObject({ siteId: 'oakhaven' });
    await call(cookie, 'POST', `/parties/${id}/quests/pest_control/accept`);
    expect((await mine()).quests.active[0]).toMatchObject({ id: 'pest_control', enabled: true });
    // Switching the quest off keeps it taken.
    const off = await call(cookie, 'POST', `/parties/${id}/quests/pest_control/enabled`, {
      enabled: false,
    });
    expect(off.statusCode).toBe(200);
    expect((await mine()).quests.active[0]).toMatchObject({ id: 'pest_control', enabled: false });
    expect((await call(cookie, 'DELETE', `/parties/${id}/destination`)).statusCode).toBe(200);
    expect((await mine()).destination).toBeNull();
  });
});

describe('city', () => {
  /** The party waits in Oakhaven, as it does after an order or a defeat. */
  async function inTown(id: string, gold = 500) {
    await patch(id, (s) => {
      s.activity = { kind: 'town', startedAt: Date.now(), ticks: 60 };
      s.nextAt = Date.now() + 3600_000;
      s.members[0]!.gold = gold;
      s.visited = ['oakhaven', 'stonebridge'];
    });
  }

  it('is closed while the party is far from every city', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      s.activity = { kind: 'fight' } as never;
      s.pos = { col: s.pos.col - 3, row: s.pos.row };
    });
    expect((await call(cookie, 'GET', `/parties/${id}/city`)).statusCode).toBe(409);
    expect(
      (await call(cookie, 'POST', `/parties/${id}/city/sell`, { itemIds: ['x'] })).statusCode,
    ).toBe(409);
  });

  it('trades near a city while hunting: rotating stock, accessories and a combined trade', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      s.activity = { kind: 'fight' } as never;
      s.pos = { col: s.pos.col + 1, row: s.pos.row };
      s.members[0]!.gold = 5000;
      s.bag.push({
        id: 'junk',
        name: 'Junk',
        rarity: 'common',
        itemLevel: 1,
        value: 200,
        favorite: false,
      } as never);
    });
    const info = (await call(cookie, 'GET', `/parties/${id}/city`)).json();
    expect(info.rotatesAt).toBeGreaterThan(Date.now());
    const acc = info.stock.find((x: { caravan?: unknown }) => x.caravan);
    expect(acc).toBeDefined();
    expect(acc.slot).toBeUndefined();
    const trade = await call(cookie, 'POST', `/parties/${id}/city/trade`, {
      itemIds: ['junk'],
      stockIds: [acc.id],
    });
    expect(trade.statusCode).toBe(200);
    const party = trade.json().party;
    expect(party.bag.find((i: { id: string }) => i.id === 'junk')).toBeUndefined();
    expect(party.bag.some((i: { caravan?: unknown }) => i.caravan)).toBe(true);
    const stale = await call(cookie, 'POST', `/parties/${id}/city/trade`, {
      itemIds: [],
      stockIds: ['nope'],
    });
    expect(stale.statusCode).toBe(404);
  });

  it('shows the shop and teleports, sells and buys', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await inTown(id);
    await patch(id, (s) => void s.bag.push({ ...sword, value: 40 } as never));
    const base = `/parties/${id}`;

    const info = (await call(cookie, 'GET', `${base}/city`)).json();
    expect(info.city.id).toBe('oakhaven');
    expect(info.stock.length).toBeGreaterThan(5);
    expect(info.teleports.map((t: { siteId: string }) => t.siteId)).toEqual(['stonebridge']);
    expect((await getMe(cookie)).json().party.city.name).toBe('Oakhaven');

    const sold = await call(cookie, 'POST', `${base}/city/sell`, { itemIds: ['sw1'] });
    expect(sold.json().party.gold).toBe(540);
    expect(sold.json().party.bag).toHaveLength(0);

    const stock = info.stock[0];
    const bought = await call(cookie, 'POST', `${base}/city/buy`, { stockId: stock.id });
    expect(bought.json().party.gold).toBe(540 - stock.price);
    expect(bought.json().party.bag[0].name).toBe(stock.name);
    expect((await call(cookie, 'POST', `${base}/city/buy`, { stockId: 'nope' })).statusCode).toBe(
      404,
    );

    // Solo parties spend the gold of every character, so empty them all first.
    await patch(id, (s) => {
      for (const m of s.members) m.gold = 0;
      s.members[0]!.gold = 1;
    });
    expect((await call(cookie, 'POST', `${base}/city/buy`, { stockId: stock.id })).statusCode).toBe(
      409,
    );
    expect(
      (await call(cookie, 'POST', `${base}/city/teleport`, { siteId: 'stonebridge' })).statusCode,
    ).toBe(409);

    await patch(id, (s) => void (s.members[0]!.gold = 500));
    const tp = await call(cookie, 'POST', `${base}/city/teleport`, { siteId: 'stonebridge' });
    expect(tp.statusCode).toBe(200);
    expect(tp.json().party.city.name).toBe('Stonebridge');
    const events = await pool.query('SELECT kind FROM party_events WHERE party_id = $1', [id]);
    expect(events.rows.map((r) => r.kind)).toContain('teleport');
  });

  it('leaving town or a new order wakes the party immediately', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await inTown(id);
    const before = (await pool.query('SELECT next_tick_at FROM parties WHERE id = $1', [id]))
      .rows[0].next_tick_at;
    expect(new Date(before).getTime()).toBeGreaterThan(Date.now() + 1800_000);

    await call(cookie, 'PUT', `/parties/${id}/destination`, { siteId: 'goblin_warren' });
    const after = (await pool.query('SELECT next_tick_at FROM parties WHERE id = $1', [id])).rows[0]
      .next_tick_at;
    expect(new Date(after).getTime()).toBeLessThanOrEqual(Date.now() + 1000);

    await inTown(id);
    const left = await call(cookie, 'POST', `/parties/${id}/town/leave`);
    expect(left.statusCode).toBe(200);
    // Not waiting in town (here: resting) there is nothing to leave.
    await patch(id, (s) => {
      s.activity = { kind: 'rest', startedAt: Date.now(), ticks: 5, forced: false };
    });
    expect((await call(cookie, 'POST', `/parties/${id}/town/leave`)).statusCode).toBe(409);
  });
});

describe('older saved parties', () => {
  it('load and play after the new fields are missing from the stored state', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      const loose = s as unknown as Record<string, unknown>;
      delete loose.visited;
      for (const m of s.members as unknown as Array<Record<string, unknown>>) {
        delete m.equipment;
        delete m.alloc;
        delete m.ai;
        delete m.skills;
      }
    });
    const me = await getMe(cookie);
    expect(me.json().party.members[0].ai.length).toBeGreaterThan(0);
    const d = memberDerived({ race: 'dwarf', cls: 'warrior' }, 1);
    expect(me.json().party.members[0].maxHp).toBe(d.maxHp);
    void world;
  });
});

describe('the numbers behind the Attributes tab', () => {
  it('sends mana regeneration, level gains and the off-hand weapon, and shares the attribute limits', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      s.level = 11;
    });
    const m = (await getMe(cookie)).json().party.members[0];
    expect(m.derived.manaRegen).toBe(Math.round(100 * (0.04 + 0.005 * m.attributes.total.energy)));
    expect(m.combat.gains).toEqual({ health: 200, physical: 10, magical: 10 });
    expect(m.combat).toHaveProperty('offWeapon');
    expect(BASE_ATTRIBUTE).toBe(1);
    expect(MAX_ATTRIBUTE).toBe(100);
    expect(MAX_ATTRIBUTE).toBe(WORLD_MAX_ATTRIBUTE);
    expect(BASE_ATTRIBUTE).toBe(WORLD_BASE_ATTRIBUTE);
  });
});

describe('parties saved before the attribute rules', () => {
  it('get every attribute back to the base (1) and the points their level earns, once', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      s.level = 5;
      for (const m of s.members) {
        delete m.attrModel;
        m.alloc = { str: 30, dex: 5, int: 0, vit: 25, energy: 2 };
        m.points = 3;
        m.autoAlloc = false;
      }
    });
    const first = (await getMe(cookie)).json().party.members[0];
    expect(first.attributes.alloc).toEqual({ str: 0, dex: 0, int: 0, vit: 0, energy: 0 });
    expect(first.points).toBe(4);
    expect(first.attributes.base).toEqual({ str: 1, dex: 1, int: 1, vit: 1, energy: 1 });
    // placing points and loading again does not reset them
    await call(cookie, 'POST', `/parties/${id}/members/m1/allocate`, { alloc: { str: 2 } });
    const again = (await getMe(cookie)).json().party.members[0];
    expect(again.attributes.alloc.str).toBe(2);
    expect(again.points).toBe(2);
  });
});

describe('gold and ownership', () => {
  it('shows each character its own gold and who is yours', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      s.members[0]!.gold = 30;
      s.members[1]!.gold = 12;
    });
    const p = (await call(cookie, 'GET', `/parties/${id}`)).json().party;
    expect(p.members.map((m: { gold: number }) => m.gold)).toEqual([30, 12, 0, 0]);
    expect(p.gold).toBe(42);
    expect(p.spendableGold).toBe(42);
    expect(p.members.every((m: { mine: boolean }) => m.mine)).toBe(true);
    expect(p.pendingItems).toEqual([]);
    // Creating the party gave every character to its creator.
    const stored = await stateOf(id);
    expect(stored.members.every((m) => m.ownerId)).toBe(true);
  });

  it('sends gold between characters', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => void (s.members[0]!.gold = 50));
    const url = `/parties/${id}/gold/send`;
    const ok = await call(cookie, 'POST', url, { fromId: 'm1', toId: 'm3', amount: 20 });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().party.members.map((m: { gold: number }) => m.gold)).toEqual([30, 0, 20, 0]);
    const bad = (body: object) => call(cookie, 'POST', url, body).then((r) => r.statusCode);
    expect(await bad({ fromId: 'm1', toId: 'm3', amount: 31 })).toBe(409);
    expect(await bad({ fromId: 'm1', toId: 'zz', amount: 1 })).toBe(404);
    expect(await bad({ fromId: 'm1', toId: 'm1', amount: 1 })).toBe(400);
    expect(await bad({ fromId: 'm1', toId: 'm3', amount: 0 })).toBe(400);
    expect(await bad({ fromId: 'm1', toId: 'm3', amount: 1.5 })).toBe(400);
  });

  it('lets only the owner of a character touch its gold, gear and bag', async () => {
    const cookie = await signUp();
    const id = await newParty(cookie);
    await patch(id, (s) => {
      // Another player owns Lyra (m2) and her things.
      s.members[1]!.ownerId = '00000000-0000-0000-0000-000000000000';
      s.members[1]!.gold = 40;
      s.members[1]!.bag.push({ ...sword, id: 'lyra_sw' } as never);
      s.bag.push({ ...sword, id: 'shared_sw' } as never);
    });
    const p = (await call(cookie, 'GET', `/parties/${id}`)).json().party;
    expect(p.members.map((m: { mine: boolean }) => m.mine)).toEqual([true, false, true, true]);
    expect(p.spendableGold).toBe(0);

    const post = (path: string, body: object) =>
      call(cookie, 'POST', `/parties/${id}${path}`, body).then((r) => r.statusCode);
    // Taking from or giving to her gear and bag is refused; the shared bag is open to everyone.
    expect(await post('/gold/send', { fromId: 'm2', toId: 'm1', amount: 5 })).toBe(403);
    expect(await post('/move', { itemId: 'lyra_sw', to: { kind: 'bag' } })).toBe(403);
    expect(
      await post('/move', { itemId: 'shared_sw', to: { kind: 'personal', memberId: 'm2' } }),
    ).toBe(403);
    expect(await post('/equip', { memberId: 'm2', itemId: 'shared_sw' })).toBe(403);
    expect(await post('/members/m2/allocate', { alloc: { str: 1 } })).toBe(403);
    // Giving her gold and moving shared items among your own characters still works.
    await patch(id, (s) => void (s.members[0]!.gold = 10));
    expect(await post('/gold/send', { fromId: 'm1', toId: 'm2', amount: 5 })).toBe(200);
    expect(await post('/equip', { memberId: 'm1', itemId: 'shared_sw' })).toBe(200);
    expect((await stateOf(id)).members[1]!.gold).toBe(45);
  });
});

describe('classes', () => {
  it('the classes the API accepts are the classes of the world', async () => {
    const { CLASS_IDS } = await import('@game/shared');
    const { CLASSES } = await import('@game/world');
    expect([...CLASS_IDS].sort()).toEqual(Object.keys(CLASSES).sort());
  });
});
