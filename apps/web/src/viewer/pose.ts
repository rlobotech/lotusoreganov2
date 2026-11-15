import type { CombatEvent } from '@game/engine';
import { SKILLS } from '@game/world';

/** The pictures a unit can have: its idle one plus a few for the moments of a fight (`<id>_se_<pose>.png`). */
export type Pose = 'idle' | 'attack' | 'cast' | 'hurt' | 'dead';

export const POSES: readonly Pose[] = ['idle', 'attack', 'cast', 'hurt', 'dead'];

/** Which picture a unit shows while `ev` plays (`ev` is the event being played, null between events). */
export function poseFor(ev: CombatEvent | null | undefined, id: string, dead: boolean): Pose {
  if (dead) return 'dead';
  if (!ev) return 'idle';
  switch (ev.t) {
    case 'skill':
      if (ev.unit !== id) return 'idle';
      // A weapon skill is an attack; everything cast from mana (bolts, heals, buffs) is a cast.
      return SKILLS[ev.skill]?.source === 'weapon' ? 'attack' : 'cast';
    case 'summon':
      return ev.caster === id ? 'cast' : 'idle';
    case 'damage':
      return ev.target === id ? 'hurt' : 'idle';
    case 'death':
      return ev.unit === id ? 'dead' : 'idle';
    default:
      return 'idle';
  }
}
