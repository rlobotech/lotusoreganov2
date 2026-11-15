import { describe, expect, it } from 'vitest';
import { runCombat } from '../src/combat.ts';
import type { CombatEvent, SkillDef, StatusDef, UnitDef } from '../src/types.ts';
import { melee, openArena, unitDef } from './helpers.ts';

const BEAR: StatusDef = {
  id: 'bear_form',
  kind: 'form',
  duration: 1,
  sprite: 'bear',
  maxHpPct: 50,
  mods: { defense: -10 },
  attack: { damageType: 'smash', power: 15, cleave: true },
};
const WOLF: StatusDef = {
  id: 'wolf_form',
  kind: 'form',
  duration: 1,
  sprite: 'wolf',
  mods: { move: 3, speed: 3 },
  attack: {
    damageType: 'cut',
    power: 10,
    status: { id: 'bleed', kind: 'dot', duration: 3, power: 3, damageType: 'blood' },
  },
};
const shift = (id: string, status: StatusDef): SkillDef => ({
  id,
  name: id,
  kind: 'status',
  source: 'spell',
  attr: 'int',
  power: 10,
  range: 0,
  manaCost: 0,
  cooldown: 0,
  side: 'self',
  status,
});

const druid = (rules: string[]): UnitDef =>
  unitDef(
    'd',
    'party',
    ['attack', ...rules],
    [...rules.map((skill) => ({ skill })), { skill: 'attack' }],
    {
      spawn: { x: 3, y: 3 },
      model: 'hero',
      sprite: 'elf_druid',
      attributes: { str: 10, dex: 5, int: 10, vit: 50, energy: 10 },
    },
  );
const foe = (id: string, x: number, y: number) =>
  unitDef(id, 'enemy', [], [], {
    spawn: { x, y },
    move: 0,
    attributes: { str: 1, dex: 1, int: 1, vit: 300, energy: 1 },
  });

function fight(units: UnitDef[]) {
  return runCombat({
    seed: 2,
    arena: openArena(8, 7),
    units,
    skills: { attack: melee, bear: shift('bear', BEAR), wolf: shift('wolf', WOLF) },
  }).events;
}

const statusEvents = (events: CombatEvent[], id: string) =>
  events.filter(
    (e): e is Extract<CombatEvent, { t: 'status' }> => e.t === 'status' && e.status === id,
  );

describe('forms', () => {
  it('a bear has more health, its own picture, and swipes hit beside the target', () => {
    const events = fight([druid(['bear']), foe('e', 4, 3), foe('f', 4, 4)]);
    const start = events[0] as Extract<CombatEvent, { t: 'start' }>;
    const before = start.units.find((u) => u.id === 'd')!.maxHp;
    const on = statusEvents(events, 'bear_form')[0]!;
    expect(on.on).toBe(true);
    expect(on.sprite).toBe('elf_druid_bear');
    expect(on.maxHp).toBe(before + Math.round(before / 2));
    // It changes once and then swipes: one attack swings at both enemies (a hit or a miss each).
    expect(statusEvents(events, 'bear_form')).toHaveLength(1);
    const swipe = events.findIndex(
      (e) => e.t === 'skill' && e.unit === 'd' && e.skill === 'attack',
    );
    const hits = events
      .slice(swipe, swipe + 6)
      .filter((e) => (e.t === 'damage' && e.source === 'd') || e.t === 'miss')
      .map((e) => (e as { target: string; type: string }).target);
    expect(new Set(hits)).toEqual(new Set(['e', 'f']));
  });

  it('the AI takes one form and does not flip between forms', () => {
    const events = fight([druid(['bear', 'wolf']), foe('e', 6, 3)]);
    expect(statusEvents(events, 'bear_form').map((e) => e.on)).toEqual([true]);
    expect(statusEvents(events, 'wolf_form')).toEqual([]);
  });

  it('a wolf bite makes the target bleed', () => {
    const events = fight([druid(['wolf']), foe('e', 4, 3)]);
    expect(events.some((e) => e.t === 'status' && e.unit === 'e' && e.status === 'bleed')).toBe(
      true,
    );
  });
});
