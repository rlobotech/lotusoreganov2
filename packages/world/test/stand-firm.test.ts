import {
  runCombat,
  upgradeAi,
  type ArenaDef,
  type CombatEvent,
  type StatusDef,
  type UnitDef,
} from '@game/engine';
import { describe, expect, it } from 'vitest';
import { SKILLS } from '../src/skills.ts';
import { SKILL_TREE } from '../src/skill-tree.ts';

const attrs = { str: 10, dex: 5, int: 10, vit: 10, energy: 10 };
const trample: StatusDef = { id: 'trample', kind: 'trample', duration: 1 };

/** A corridor one tile wide in the middle: pillars above and below the gap at (5,1). */
const corridor: ArenaDef = {
  id: 'corridor',
  width: 11,
  height: 3,
  blocked: [
    { x: 5, y: 0 },
    { x: 5, y: 2 },
  ],
  spawns: { party: [{ x: 5, y: 1 }], enemy: [{ x: 10, y: 1 }] },
};

function fight(warriorSkills: string[], statuses?: StatusDef[]) {
  const warrior: UnitDef = {
    id: 'warrior',
    name: 'Warrior',
    team: 'party',
    level: 5,
    attributes: attrs,
    move: 0, // it holds its place on its own, so only the status can be what stops the boar
    skills: ['attack', ...warriorSkills],
    ai: upgradeAi([...warriorSkills.map((skill) => ({ skill })), { skill: 'attack' }]),
    weaponKind: 'sword',
    ...(statuses ? { statuses } : {}),
  };
  const boar: UnitDef = {
    id: 'boar',
    name: 'Boar',
    team: 'enemy',
    level: 5,
    attributes: attrs,
    move: 4,
    skills: ['attack'],
    // It wants the archer behind the warrior (the farthest), not the warrior in front of it.
    ai: upgradeAi([{ skill: 'attack', order: 'farthest' as const }]),
    statuses: [trample],
  };
  // Something behind the warrior for the boar to want to reach.
  const archer: UnitDef = {
    id: 'archer',
    name: 'Archer',
    team: 'party',
    level: 5,
    attributes: attrs,
    move: 3,
    skills: ['attack'],
    ai: upgradeAi([{ skill: 'attack' }]),
  };
  const arena: ArenaDef = {
    ...corridor,
    spawns: {
      party: [
        { x: 5, y: 1 },
        { x: 1, y: 1 },
      ],
      enemy: [{ x: 10, y: 1 }],
    },
  };
  return runCombat({
    seed: 3,
    arena,
    units: [warrior, archer, boar],
    skills: SKILLS,
  });
}

const boarXs = (events: CombatEvent[]): number[] => {
  const out: number[] = [];
  for (const e of events) {
    if (e.t === 'move' && e.unit === 'boar') for (const p of e.path) out.push(p.x);
  }
  return out;
};

describe('Stand Firm', () => {
  it('is a Warrior skill that gives the Immobile status for a few rounds', () => {
    const def = SKILLS.stand_firm!;
    expect(def.side).toBe('self');
    expect(def.status).toMatchObject({ kind: 'immobile' });
    expect(SKILL_TREE.stand_firm).toMatchObject({
      home: 'warrior',
      requires: { skills: { defensive_stance: 2 } },
    });
  });

  it('plants the warrior in a one-tile gap so a trampling boar cannot get past', () => {
    const r = fight(['stand_firm'], undefined);
    const gained = r.events.find((e) => e.t === 'status' && e.unit === 'warrior' && e.on);
    expect(gained).toBeDefined();
    // While Stand Firm lasts nothing moves the warrior.
    const firstOn = r.events.indexOf(gained!);
    const firstOff = r.events.findIndex(
      (e, i) => i > firstOn && e.t === 'status' && e.unit === 'warrior' && !e.on,
    );
    const during = r.events.slice(firstOn, firstOff < 0 ? undefined : firstOff);
    expect(during.some((e) => e.t === 'move' && e.forced && e.unit === 'warrior')).toBe(false);
  });

  it('holds the gap for good with a permanent Immobile, and without it the boar tramples through', () => {
    const held = fight([], [{ id: 'immobile', kind: 'immobile', duration: 1 }]);
    // While the warrior lives the boar never gets to its side of the gap (x 5): it stays on the right.
    const died = held.events.findIndex((e) => e.t === 'death' && e.unit === 'warrior');
    const before = died < 0 ? held.events : held.events.slice(0, died);
    expect(Math.min(...boarXs(before))).toBeGreaterThanOrEqual(6);
    expect(held.events.some((e) => e.t === 'move' && e.forced && e.unit === 'warrior')).toBe(false);
    const open = fight([]);
    expect(open.events.some((e) => e.t === 'move' && e.forced && e.unit === 'warrior')).toBe(true);
    expect(Math.min(...boarXs(open.events))).toBeLessThanOrEqual(5);
  });
});
