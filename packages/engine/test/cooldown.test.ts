import { describe, expect, it } from 'vitest';
import { runCombat } from '../src/combat.ts';
import type { SkillDef } from '../src/types.ts';
import { bolt, melee, openArena, unitDef } from './helpers.ts';

describe('cooldowns', () => {
  it("cooldown N skips the user's next N turns", () => {
    for (const cd of [1, 2]) {
      const zap: SkillDef = { ...bolt, id: 'zap', cooldown: cd };
      const events = runCombat({
        seed: 1,
        arena: openArena(8, 5),
        units: [
          unitDef('a', 'party', ['zap', 'attack'], [{ skill: 'zap' }, { skill: 'attack' }], {
            spawn: { x: 1, y: 2 },
          }),
          unitDef('e', 'enemy', [], [], {
            spawn: { x: 2, y: 2 },
            attributes: { str: 1, dex: 1, int: 1, vit: 500, energy: 1 },
          }),
        ],
        skills: { attack: melee, zap },
      }).events;
      // The skill used on each of a's turns, in order.
      const used: string[] = [];
      let turn = false;
      for (const e of events) {
        if (e.t === 'turn') turn = e.unit === 'a';
        if (turn && e.t === 'skill' && e.unit === 'a') {
          used.push(e.skill);
          turn = false;
        }
      }
      const pattern = ['zap', ...Array(cd).fill('attack')];
      expect(used.slice(0, 2 * (cd + 1))).toEqual([...pattern, ...pattern]);
    }
  });
});
