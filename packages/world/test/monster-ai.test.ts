import { allowedTargets, conditionDef, runCombat, WEAPON_ATTACK } from '@game/engine';
import { describe, expect, it } from 'vitest';
import { ARENAS } from '../src/arenas.ts';
import { partyAtLevel } from '../src/balance.ts';
import { MONSTER_AI } from '../src/monster-ai.ts';
import { MONSTERS, monsterUnit } from '../src/monsters.ts';
import { memberUnit } from '../src/sim.ts';
import { SKILLS } from '../src/skills.ts';

describe('monster AI', () => {
  it('every monster has its own rows, and every row fits it', () => {
    for (const t of Object.values(MONSTERS)) {
      expect(MONSTER_AI[t.id], t.id).toBeDefined();
      const unit = monsterUnit(t, 'e', 10);
      for (const row of unit.ai) {
        const skill = row.skill === WEAPON_ATTACK ? SKILLS.attack! : SKILLS[row.skill];
        expect(skill, `${t.id}: ${row.skill}`).toBeDefined();
        if (row.skill !== WEAPON_ATTACK) expect(unit.skills, t.id).toContain(row.skill);
        if (row.target)
          expect(allowedTargets(skill!), `${t.id}: ${row.skill}`).toContain(row.target);
        for (const c of row.conditions ?? []) {
          expect(conditionDef(c.kind), `${t.id}: ${c.kind}`).toBeDefined();
        }
      }
      // The plain attack is always there to fall back on.
      expect(
        unit.skills.some((s) => ['attack', 'basic_shot', 'basic_bolt'].includes(s)),
        t.id,
      ).toBe(true);
    }
  });

  it('every monster uses its own skills in a fight', () => {
    const party = partyAtLevel(15, { classes: ['warrior', 'priest', 'mage', 'ranger'] });
    const heroes = party.members.map((m) => ({
      ...memberUnit(party, m),
      hp: undefined,
      mana: undefined,
    }));
    for (const t of Object.values(MONSTERS)) {
      const own = new Set(t.skills.filter((s) => SKILLS[s]?.side !== 'self' || s === 'war_cry'));
      const used = new Set<string>();
      for (let seed = 1; seed <= 4; seed++) {
        const enemies = [monsterUnit(t, 'e1', 15), monsterUnit(t, 'e2', 15)];
        if (t.size && t.size > 1) enemies.pop();
        const r = runCombat({
          seed,
          arena: ARENAS.clearing!,
          units: [...heroes, ...enemies],
          skills: SKILLS,
        });
        for (const e of r.events) if (e.t === 'skill' && e.unit.startsWith('e')) used.add(e.skill);
      }
      const ownUsed = [...used].filter((s) => own.has(s));
      expect(ownUsed.length, `${t.id} used ${[...used].join(', ')}`).toBeGreaterThan(0);
    }
  });
});
