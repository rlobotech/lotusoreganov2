import { canAimAtGround, WEAPON_ATTACK, type AIRule } from '@game/engine';
import { SKILLS } from './skills.ts';
import { SKILL_TREE } from './skill-tree.ts';
import type { Member } from './types.ts';

/** The step back after a ranged skill that the AI always had, kept in the default rows. */
const KITE = { mode: 'kite', ignoreFreeHits: true } as const;

/**
 * The default AI for a hero that knows these skills: a row for every active skill, then the weapon attack.
 * Buffs and summons first, then heals, then the attacks (the later rows of the tree first), and last a weapon
 * attack on the closest enemy. Attacks go for the closest enemy; an area skill aims at the spot that hits the most.
 */
export function defaultAi(m: Pick<Member, 'skills'>): AIRule[] {
  const groups: AIRule[][] = [[], [], []];
  const power = (id: string) => (SKILL_TREE[id]?.row ?? 0) * 1000 + (SKILLS[id]?.manaCost ?? 0);
  const ids = m.skills
    .filter((id) => id !== 'attack' && SKILLS[id] && !SKILL_TREE[id]?.passive)
    .sort((a, b) => power(b) - power(a) || (a < b ? -1 : 1));
  for (const id of ids) {
    const s = SKILLS[id]!;
    const ranged = s.range > 1 && s.side !== 'self';
    const row: AIRule = { skill: id };
    if (s.side === 'self') {
      if (s.dash) row.conditions = [{ kind: 'no_enemy_adjacent' }];
      groups[0]!.push(row);
      continue;
    }
    if (s.side === 'ally') {
      row.target = 'ally';
      if (s.kind === 'heal') row.conditions = [{ kind: 'lowest_hp_pct', required: false }];
      if (ranged) row.after = { ...KITE };
      groups[1]!.push(row);
      continue;
    }
    if (canAimAtGround(s)) {
      row.target = 'ground';
      row.conditions = [{ kind: 'most_targets', required: false }];
    } else {
      row.target = 'enemy';
      row.conditions = [{ kind: 'closest', required: false }];
    }
    if (ranged) row.after = { ...KITE };
    groups[2]!.push(row);
  }
  return [
    ...groups.flat(),
    {
      skill: WEAPON_ATTACK,
      target: 'enemy',
      conditions: [{ kind: 'closest', required: false }],
      after: { ...KITE },
    },
  ];
}
