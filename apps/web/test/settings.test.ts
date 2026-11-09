import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from '../src/lib/settings.ts';

describe('parseSettings', () => {
  it('uses the defaults when nothing is stored or the text is broken', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{nope')).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps stored volumes and clamps them to 0..100', () => {
    expect(parseSettings('{"music":30,"effects":250}')).toEqual({ music: 30, effects: 100 });
    expect(parseSettings('{"music":-5,"effects":"x"}')).toEqual({
      music: 0,
      effects: DEFAULT_SETTINGS.effects,
    });
  });
});
