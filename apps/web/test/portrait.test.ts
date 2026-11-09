import { describe, expect, it } from 'vitest';
import { portraitSources } from '../src/lib/portrait.ts';

describe('portraitSources', () => {
  it('tries the drawn portrait, then a crop of the hero front sprite', () => {
    const list = portraitSources('human_mage');
    expect(list.map((s) => s.url)).toEqual([
      '/portraits/human_mage.png',
      '/sprites/characters/human_mage_front.png',
    ]);
    expect(list[1]!.crop).toBeDefined();
  });

  it('has only the drawn portrait for a monster and nothing for a unit without a sprite', () => {
    expect(portraitSources('goblin').map((s) => s.url)).toEqual(['/portraits/goblin.png']);
    expect(portraitSources(null)).toEqual([]);
  });
});
