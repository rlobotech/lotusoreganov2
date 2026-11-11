import { describe, expect, it } from 'vitest';
import { attrEffect } from '../src/lib/labels.ts';

describe('attrEffect', () => {
  it('turns an attribute total into what it is worth', () => {
    expect(attrEffect('str', 23)).toBe('+23% damage: sword, axe, mace, hammer');
    expect(attrEffect('dex', 10)).toBe('+10% damage: bow, dagger');
    expect(attrEffect('int', 41)).toBe('+41% damage: spells, staff, healing');
    expect(attrEffect('vit', 10)).toBe('+10% health');
  });
  it('gives Energy half a percent of max mana per point', () => {
    expect(attrEffect('energy', 10)).toBe('5% of max mana back each round');
    expect(attrEffect('energy', 25)).toBe('12.5% of max mana back each round');
  });
});
