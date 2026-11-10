import { DAMAGE_TYPES, isPhysical } from '@game/engine';
import { describe, expect, it } from 'vitest';
import { ELEMENTS } from '../src/loot.ts';
import { MONSTERS } from '../src/monsters.ts';
import { SKILLS } from '../src/skills.ts';

describe('air and poison', () => {
  it('are magical damage types', () => {
    expect(DAMAGE_TYPES).toEqual(expect.arrayContaining(['air', 'poison']));
    expect(isPhysical('air')).toBe(false);
    expect(isPhysical('poison')).toBe(false);
    expect(DAMAGE_TYPES).toHaveLength(12);
  });

  it('can be rolled as the extra damage of gear', () => {
    expect(ELEMENTS).toEqual(expect.arrayContaining(['air', 'poison']));
  });

  it('are used by the poison skill and by monsters that resist them', () => {
    expect(SKILLS.poison_dart!.damageType).toBe('poison');
    expect(MONSTERS.bog_lurker!.armor?.poison).toBeGreaterThan(0);
    expect(MONSTERS.storm_caller!.armor?.air).toBeGreaterThan(0);
  });
});
