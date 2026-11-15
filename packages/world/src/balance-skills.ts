import { runCombat, upgradeAi, type CombatEvent, type UnitDef } from '@game/engine';
import { partyAtLevel } from './balance.ts';
import { isUsable } from './learning.ts';
import { NEW_SKILLS } from './new-skills.ts';
import { CLASS_IDS, SKILL_TREE } from './skill-tree.ts';
import { SKILLS } from './skills.ts';
import { memberUnit } from './sim.ts';
import type { ClassId } from './types.ts';

/**
 * Skill balance: a hero of a class at a level uses one of its skills whenever it can (and attacks
 * otherwise) for a few rounds against sturdy dummies that do nothing, beside a hurt ally. What it
 * deals and heals in that time (its summons included) shows how the skills of a tree compare.
 */

export interface SkillOutput {
  cls: ClassId;
  level: number;
  skill: string;
  row: number;
  isNew: boolean;
  uses: number;
  damage: number;
  healing: number;
}

const ROUNDS = 8;
const NEW_IDS = new Set(NEW_SKILLS.map((s) => s.id));

/** The arena the measures use: open ground, the dummies in a loose group in front. */
const ARENA = {
  id: 'balance',
  width: 12,
  height: 9,
  blocked: [],
  spawns: { party: [{ x: 1, y: 4 }], enemy: [{ x: 10, y: 4 }] },
};

function dummy(n: number, x: number, y: number, level: number): UnitDef {
  return {
    id: `d${n}`,
    name: `Dummy ${n}`,
    team: 'enemy',
    level,
    attributes: { str: 1, dex: 1, int: 1, vit: 400, energy: 1 },
    move: 0,
    skills: [],
    ai: [],
    spawn: { x, y },
  };
}

/** What `hero` deals and heals in a fight where it uses `skill` whenever it can. */
function measure(hero: UnitDef, skill: string, level: number) {
  const unit: UnitDef = {
    ...hero,
    hp: undefined,
    mana: undefined,
    skills: skill === 'attack' ? ['attack'] : [skill, 'attack'],
    ai: upgradeAi(skill === 'attack' ? [{ skill: 'attack' }] : [{ skill }, { skill: 'attack' }]),
    spawn: { x: 4, y: 4 },
    statuses: hero.statuses,
  };
  const ally: UnitDef = {
    ...unit,
    id: 'ally',
    name: 'Ally',
    skills: [],
    ai: [],
    hp: 1,
    statuses: [],
    auras: [],
    spawn: { x: 3, y: 5 },
  };
  const events: CombatEvent[] = runCombat({
    seed: 5,
    arena: ARENA,
    units: [
      unit,
      ally,
      dummy(1, 6, 4, level),
      dummy(2, 6, 5, level),
      dummy(3, 7, 3, level),
      dummy(4, 8, 4, level),
    ],
    skills: SKILLS,
  }).events;
  // Count only the first ROUNDS rounds.
  let round = 0;
  let damage = 0;
  let healing = 0;
  let uses = 0;
  const mine = (id: string) => id === unit.id || id.startsWith(`${unit.id}~`);
  for (const e of events) {
    if (e.t === 'round') round = e.n;
    if (round > ROUNDS) break;
    if (e.t === 'skill' && e.unit === unit.id && e.skill === skill) uses++;
    if (
      e.t === 'damage' &&
      e.target.startsWith('d') &&
      (mine(e.source) ||
        e.source === 'burn' ||
        e.source === 'poison' ||
        e.source === 'bleed' ||
        e.source === 'holy_fire' ||
        e.source === 'thorn')
    ) {
      damage += e.amount;
    }
    if (e.t === 'heal' && e.target !== unit.id) healing += e.amount;
  }
  return { uses, damage, healing };
}

/** Every active skill a class's hero knows at `level`, measured (with a plain attack as the baseline). */
export function measureClass(cls: ClassId, level: number): SkillOutput[] {
  const p = partyAtLevel(level, { classes: [cls, cls] });
  const m = p.members[0]!;
  const out: SkillOutput[] = [];
  const ids = ['attack', ...m.skills.filter((id) => SKILL_TREE[id]?.home === cls && isUsable(id))];
  for (const id of ids) {
    if (id !== 'attack' && SKILL_TREE[id]?.passive) continue;
    // A skill that needs another weapon is measured with the weapon it asks for.
    const weapon = SKILLS[id]?.weapons?.[0];
    const hero = memberUnit(p, m);
    const def: UnitDef = weapon ? { ...hero, weaponKind: weapon } : hero;
    const r = measure(def, id, level);
    out.push({
      cls,
      level,
      skill: id,
      row: SKILL_TREE[id]?.row ?? 0,
      isNew: NEW_IDS.has(id),
      ...r,
    });
  }
  return out;
}

export function measureAll(levels: number[]): SkillOutput[] {
  return CLASS_IDS.flatMap((cls) => levels.flatMap((level) => measureClass(cls, level)));
}
