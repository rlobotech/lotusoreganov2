import { CLASS_IDS, RACES } from '@game/shared';

/** The sprite ids of a party's heroes (race_class), in party order. */
export function heroSprites(
  members: ReadonlyArray<{ race: string; cls: string }> | undefined,
): string[] {
  return (members ?? []).map((m) => `${m.race}_${m.cls}`);
}

/** A hero's sprite id is `<race>_<class>` (elf_ranger). Monsters like orc_brute share the race prefix but are not heroes. */
export const HERO = new RegExp(`^(${RACES.join('|')})_(${CLASS_IDS.join('|')})$`);
