import { CLASS_IDS, RACES } from '@game/shared';

/** A hero's sprite id is `<race>_<class>` (elf_ranger). Monsters like orc_brute share the race prefix but are not heroes. */
export const HERO = new RegExp(`^(${RACES.join('|')})_(${CLASS_IDS.join('|')})$`);
