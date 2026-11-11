import { describe, expect, it } from 'vitest';
import { allocatePoints, resetPoints } from '../src/actions.ts';
import {
  ATTRS,
  BASE_ATTRIBUTE,
  createMember,
  grantPoints,
  MAX_ATTRIBUTE,
  memberAttributes,
  memberBreakdown,
  memberDerived,
  normalizeMember,
  spentPoints,
  zeroAttrs,
} from '../src/progression.ts';
import { createParty, memberUnit } from '../src/sim.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';
import type { Item, Member } from '../src/types.ts';

function party(level = 1) {
  const p = createParty({
    id: 'p',
    name: 'T',
    seed: 1,
    now: 0,
    world: W,
    members: [
      { name: 'A', race: 'human', cls: 'warrior' },
      { name: 'B', race: 'elf', cls: 'mage' },
    ],
  });
  p.level = level;
  return p;
}

describe('the attribute rules', () => {
  it('start every hero at 10 and 110 health, 100 mana', () => {
    const p = party();
    for (const m of p.members) {
      // without gear: the starting kit gives a few points of its own
      m.equipment = {};
      expect(memberAttributes(m, 1)).toEqual({ str: 10, dex: 10, int: 10, vit: 10, energy: 10 });
      const d = memberDerived(m, 1);
      expect(d).toMatchObject({
        maxHp: 110,
        maxMana: 100,
        evasion: 5,
        crit: 5,
        move: 3,
        speed: 10,
      });
    }
  });

  it('count 10 + points spent + gear, and the hero unit follows the hero model', () => {
    const p = party();
    const m = p.members[0]!;
    m.equipment = {};
    m.alloc.str = 7;
    const ring: Item = {
      id: 'r',
      name: 'Ring',
      rarity: 'common',
      itemLevel: 1,
      value: 1,
      favorite: false,
      slot: 'ring',
      bonuses: { str: 3, energy: 2 },
      stats: { mana: 25, evasion: 4 },
    };
    m.equipment.ring = ring;
    const b = memberBreakdown(m, 1);
    expect(b.total.str).toBe(10 + 7 + 3);
    expect(b.total.energy).toBe(12);
    const unit = memberUnit(p, m);
    expect(unit.model).toBe('hero');
    expect(unit.move).toBe(3);
    expect(unit.bonus).toEqual({ mana: 25, evasion: 4 });
    expect(memberDerived(m, 1)).toMatchObject({ maxMana: 125, evasion: 9 });
  });

  it('give one point per level, spent in the class order when automatic', () => {
    const m = createMember(0, { name: 'A', race: 'human', cls: 'warrior' }, 11);
    expect(spentPoints(m) + m.points).toBe(10);
    expect(m.points).toBe(0);
    expect(m.alloc.str).toBeGreaterThan(0);
    const manual = createMember(1, { name: 'B', race: 'human', cls: 'mage' }, 1);
    manual.autoAlloc = false;
    grantPoints(manual, 4);
    expect(manual.points).toBe(4);
    expect(spentPoints(manual)).toBe(0);
  });

  it('cap an attribute at 100 for the points a player places', () => {
    const p = party();
    const m = p.members[0]!;
    m.autoAlloc = false;
    m.points = 200;
    expect(allocatePoints(p, m.id, { str: MAX_ATTRIBUTE - BASE_ATTRIBUTE })).toEqual({ ok: true });
    expect(m.alloc.str).toBe(90);
    const r = allocatePoints(p, m.id, { str: 1 });
    expect(r.ok).toBe(false);
    expect(m.alloc.str).toBe(90);
    expect(allocatePoints(p, m.id, { dex: 5 })).toEqual({ ok: true });
    // resetting gives the points back
    resetPoints(p, m.id);
    expect(spentPoints(m)).toBe(0);
    expect(m.points).toBe(200);
  });

  it('keep automatic spending below the cap and leave the rest unspent when everything is full', () => {
    const m = createMember(0, { name: 'A', race: 'human', cls: 'warrior' }, 1);
    for (const k of ATTRS) m.alloc[k] = MAX_ATTRIBUTE - BASE_ATTRIBUTE;
    grantPoints(m, 5);
    expect(m.points).toBe(5);
    for (const k of ATTRS) expect(m.alloc[k]).toBe(90);
  });
});

describe('saves from before the rules', () => {
  const old = (): Member => {
    const m = createMember(0, { name: 'A', race: 'human', cls: 'warrior' }, 1);
    delete m.attrModel;
    m.alloc = { str: 30, dex: 5, int: 0, vit: 25, energy: 2 };
    m.points = 3;
    return m;
  };

  it('are reset to 10 everywhere with the points their level earns (level minus 1)', () => {
    const m = normalizeMember(old(), 20);
    expect(m.attrModel).toBe(2);
    expect(spentPoints(m) + m.points).toBe(19);
    // automatic spending placed them in the class pattern
    expect(m.points).toBe(0);
    for (const k of ATTRS) expect(m.alloc[k]).toBeLessThan(40);
  });

  it('keep the points unspent for a hero that places them by hand', () => {
    const m = old();
    m.autoAlloc = false;
    normalizeMember(m, 20);
    expect(m.alloc).toEqual(zeroAttrs());
    expect(m.points).toBe(19);
  });

  it('are only reset once', () => {
    const m = normalizeMember(old(), 20);
    const snapshot = JSON.stringify(m.alloc) + m.points;
    m.alloc.str += 0;
    normalizeMember(m, 30);
    expect(JSON.stringify(m.alloc) + m.points).toBe(snapshot);
  });
});
