/**
 * Where a unit's portrait comes from. The portrait is a 32x32 picture the player draws per character
 * (`public/portraits/<sprite id>.png`). Until it exists, a hero's portrait is a crop of its front sprite and an enemy's is its whole front sprite;
 * a unit with neither gets a badge with its initial (the component draws it when no source is left).
 */

import { HERO } from './heroId.ts';

export interface PortraitSource {
  url: string;
  /** For a crop of a larger picture: its zoom and the top-left corner, as fractions of the portrait box. */
  crop?: { zoom: number; x: number; y: number };
}


// The head and shoulders of a 32x32 front sprite: 20x20 pixels from (6, 1).
const CROP = { zoom: 32 / 20, x: 6 / 20, y: 1 / 20 };

export function portraitSources(sprite: string | null): PortraitSource[] {
  if (!sprite) return [];
  const list: PortraitSource[] = [{ url: `/portraits/${sprite}.png` }];
  if (HERO.test(sprite)) list.push({ url: `/sprites/characters/${sprite}_front.png`, crop: CROP });
  else list.push({ url: `/sprites/enemies/${sprite}_front.png` });
  return list;
}
