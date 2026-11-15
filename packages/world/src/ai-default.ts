import { canAimAtGround, WEAPON_ATTACK, type AIRule } from '@game/engine';
import { SKILLS } from './skills.ts';
import { SKILL_TREE } from './skill-tree.ts';
import type { Member } from './types.ts';

/** The step back after a ranged skill that the AI always had, kept in the default rows. */
const KITE = { mode: 'kite', ignoreFreeHits: true } as const;

/** Which group of the default list a skill belongs to: 0 buffs and summons, 1 allies, 2 attacks. */
function groupOf(id: string): 0 | 1 | 2 {
  const s = SKILLS[id]!;
  return s.side === 'self' ? 0 : s.side === 'ally' ? 1 : 2;
}

/** The default row of one skill, or null for a skill the AI cannot use (passive, unknown, the basic attack). */
export function defaultRow(id: string): AIRule | null {
  const s = SKILLS[id];
  if (!s || id === 'attack' || SKILL_TREE[id]?.passive) return null;
  const ranged = s.range > 1 && s.side !== 'self';
  const row: AIRule = { skill: id };
  if (s.side === 'self') {
    if (s.dash) row.conditions = [{ kind: 'no_enemy_adjacent' }];
    // A blink is a way out: only when an enemy is next to the hero.
    if (s.blink) row.conditions = [{ kind: 'enemy_adjacent' }];
    return row;
  }
  if (s.side === 'ally') {
    row.target = 'ally';
    // Heals, healing over time and shields go to the most hurt ally first.
    const mends = s.kind === 'heal' || s.status?.kind === 'hot' || s.status?.kind === 'shield';
    if (mends) row.conditions = [{ kind: 'lowest_hp_pct', required: false }];
    if (ranged) row.after = { ...KITE };
    return row;
  }
  // A taunt holds the enemies on the hero once it is in the fight, not before.
  if (s.status?.kind === 'taunt' && s.shape) {
    row.target = 'enemy';
    row.conditions = [{ kind: 'enemy_adjacent' }, { kind: 'closest', required: false }];
    return row;
  }
  // A ring goes off around the hero: only when an enemy is already next to it (no walking in).
  if (s.shape === 'ring') {
    row.target = 'enemy';
    row.conditions = [{ kind: 'enemy_adjacent' }];
    return row;
  }
  if (canAimAtGround(s)) {
    row.target = 'ground';
    row.conditions = [{ kind: 'most_targets', required: false }];
  } else {
    row.target = 'enemy';
    row.conditions = [{ kind: 'closest', required: false }];
  }
  if (ranged) row.after = { ...KITE };
  return row;
}

/** The skills in the order of the default list: buffs and summons, heals, then attacks (later tree rows first). */
export function defaultOrder(ids: readonly string[]): string[] {
  const power = (id: string) => (SKILL_TREE[id]?.row ?? 0) * 1000 + (SKILLS[id]?.manaCost ?? 0);
  const groups: string[][] = [[], [], []];
  const sorted = ids
    .filter((id) => defaultRow(id))
    .sort((a, b) => power(b) - power(a) || (a < b ? -1 : 1));
  for (const id of sorted) groups[groupOf(id)]!.push(id);
  return groups.flat();
}

/** The weapon attack row every default list ends with. */
const weaponRow = (): AIRule => ({
  skill: WEAPON_ATTACK,
  target: 'enemy',
  conditions: [{ kind: 'closest', required: false }],
  after: { ...KITE },
});

/**
 * The default AI for a hero carrying these skills: a row for every carried active skill, then the weapon attack.
 * Buffs and summons first, then heals, then the attacks (the later rows of the tree first), and last a weapon
 * attack on the closest enemy. Attacks go for the closest enemy; an area skill aims at the spot that hits the most.
 */
export function defaultAi(m: Pick<Member, 'equipped'>): AIRule[] {
  return [...defaultOrder(m.equipped).map((id) => defaultRow(id)!), weaponRow()];
}

/**
 * A skill was just carried: gives it a default row, just above the last weapon attack row (or at the end).
 * Nothing happens when the hero turned this off, or when a row already uses the skill.
 */
export function addAiRow(m: Pick<Member, 'ai' | 'aiAutoAdd'>, id: string): void {
  if (m.aiAutoAdd === false) return;
  const row = defaultRow(id);
  if (!row || m.ai.some((r) => r.skill === id)) return;
  let at = m.ai.length;
  for (let i = m.ai.length - 1; i >= 0; i--) {
    if (m.ai[i]!.skill === WEAPON_ATTACK) {
      at = i;
      break;
    }
  }
  m.ai.splice(at, 0, row);
}

/** A skill was put away: its rows go. */
export function dropAiRows(m: Pick<Member, 'ai'>, id: string): void {
  m.ai = m.ai.filter((r) => r.skill !== id);
}
