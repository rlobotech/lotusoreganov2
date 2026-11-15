import { runCombat, upgradeAi, type UnitDef } from '@game/engine';
import { describe, expect, it } from 'vitest';
import { ARENAS } from '../src/arenas.ts';
import { defaultRow } from '../src/ai-default.ts';
import { NEW_SKILLS } from '../src/new-skills.ts';
import { passiveEffects, PASSIVES } from '../src/passives.ts';
import { SKILL_TREE } from '../src/skill-tree.ts';
import { skillNotes } from '../src/skill-notes.ts';
import { SKILLS } from '../src/skills.ts';

const attrs = { str: 30, dex: 30, int: 30, vit: 30, energy: 30 };
const SUMMON_ONLY = ['void_taunt', 'void_strike', 'infernal_smash', 'skeleton_shot'];

/** A hero that uses only `id` (then attacks), beside a few sturdy enemies, with the right weapon. */
function useIn(id: string) {
  const s = SKILLS[id]!;
  const hero: UnitDef = {
    id: 'h',
    name: 'Hero',
    team: 'party',
    level: 20,
    model: 'hero',
    attributes: { ...attrs, vit: 100 },
    move: 3,
    skills: [id, 'attack'],
    // The attack goes for the weakest, so the weak enemy dies early and leaves a corpse.
    ai: upgradeAi([{ skill: id }, { skill: 'attack', order: 'lowest_hp' }]),
    ...(s.weapons ? { weaponKind: s.weapons[0] } : {}),
    spawn: { x: 3, y: 3 },
  };
  const ally: UnitDef = {
    ...hero,
    id: 'a',
    name: 'Ally',
    skills: ['attack'],
    ai: [],
    hp: 20, // hurt, so heals and shields have someone to go to
    spawn: { x: 0, y: 1 },
  };
  const foe = (n: number, x: number, y: number): UnitDef => ({
    id: `e${n}`,
    name: `Foe ${n}`,
    team: 'enemy',
    level: 20,
    attributes: { ...attrs, vit: 200 },
    move: 2,
    // For a cleanse to have something to remove, the enemies poison first.
    skills: id === 'purify' ? ['poison_dart', 'attack'] : ['attack'],
    ai: upgradeAi(id === 'purify' ? [{ skill: 'poison_dart' }] : [{ skill: 'attack' }]),
    spawn: { x, y },
  });
  return runCombat({
    seed: 11,
    arena: ARENAS.clearing!,
    // A weak one dies early and leaves a corpse (for Corpse Explosion).
    units: [
      hero,
      ally,
      { ...foe(4, 4, 3), attributes: { ...attrs, vit: 1 }, hp: 1 },
      foe(1, 4, 5),
      foe(2, 6, 3),
      foe(3, 6, 1),
    ],
    skills: SKILLS,
  }).events;
}

describe('the new skills', () => {
  it('every active one is in its tree and used in a fight', () => {
    // The summons' own attacks are not tree skills.
    for (const s of NEW_SKILLS.filter((k) => !SUMMON_ONLY.includes(k.id))) {
      expect(SKILL_TREE[s.id], s.id).toBeDefined();
      const events = useIn(s.id);
      expect(
        events.some((e) => e.t === 'skill' && e.unit === 'h' && e.skill === s.id),
        s.id,
      ).toBe(true);
    }
  });

  it('every active one gets a default AI row, and its card says what is new about it', () => {
    for (const s of NEW_SKILLS.filter((k) => !SUMMON_ONLY.includes(k.id))) {
      expect(defaultRow(s.id), s.id).not.toBeNull();
    }
    expect(skillNotes('shield_charge')).toContain('Runs in a straight line to the target first.');
    expect(skillNotes('firewall').join()).toMatch(/burning ground along the line for 3 rounds/);
    expect(skillNotes('iron_skin')).toEqual(['Takes 10% less damage.']);
  });

  it('passives are passive tree skills, and a hero that knows them has them in fights', () => {
    for (const id of Object.keys(PASSIVES)) expect(SKILL_TREE[id]?.passive, id).toBe(true);
    const p = passiveEffects({ skills: ['iron_skin', 'evasion', 'eagle_eye', 'aura_of_devotion'] });
    expect(p.statuses.map((s) => s.id)).toEqual(['iron_skin']);
    expect(p.auras.map((s) => s.id)).toEqual(['devotion']);
    expect(p.bonus).toEqual({ evasion: 10, accuracy: 10, crit: 5 });
  });
});
