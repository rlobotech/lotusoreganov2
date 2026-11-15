import type { HeroBonus, StatusDef } from '@game/engine';
import type { Member } from './types.ts';

/**
 * What the new passive skills do in a fight. A hero that knows one has it in every fight: a status
 * on itself (`self`), a status on every ally (`aura`), or a bonus to its stats. `text` is what the
 * skill card says.
 */
export interface PassiveEffect {
  self?: StatusDef[];
  aura?: StatusDef[];
  bonus?: HeroBonus;
  /** Percent more power for its summons. */
  summonBoostPct?: number;
  text: string[];
}

export const PASSIVES: Record<string, PassiveEffect> = {
  iron_skin: {
    self: [{ id: 'iron_skin', kind: 'mod', duration: 1, stat: 'defense', amount: -10 }],
    text: ['Takes 10% less damage.'],
  },
  frenzy: {
    self: [{ id: 'frenzy', kind: 'lifesteal', duration: 1, pct: 10, by: 'weapon' }],
    text: ['Weapon hits heal for 10% of the damage they deal.'],
  },
  aura_of_devotion: {
    aura: [{ id: 'devotion', kind: 'mod', duration: 1, stat: 'defense', amount: -5 }],
    text: ['Every ally takes 5% less damage.'],
  },
  inner_light: {
    aura: [{ id: 'inner_light', kind: 'hot', duration: 1, power: 2 }],
    text: ['Every ally heals a little at the end of each round.'],
  },
  arcane_mind: {
    bonus: { manaRegenPct: 50 },
    text: ['Regenerates 50% more mana each round.'],
  },
  eagle_eye: {
    bonus: { accuracy: 10, crit: 5 },
    text: ['+10% accuracy and +5% critical chance.'],
  },
  evasion: {
    bonus: { evasion: 10 },
    text: ['+10% evasion.'],
  },
  soul_link: {
    self: [{ id: 'soul_link', kind: 'lifesteal', duration: 1, pct: 10, by: 'spell' }],
    text: ['Spells heal for 10% of the damage they deal.'],
  },
  death_pact: {
    summonBoostPct: 20,
    text: ['Summons are 20% stronger.'],
  },
  elemental_focus: {
    self: [{ id: 'elemental_focus', kind: 'mod', duration: 1, stat: 'damage', amount: 10 }],
    text: ['Deals 10% more damage.'],
  },
  barkskin: {
    self: [{ id: 'barkskin', kind: 'mod', duration: 1, stat: 'defense', amount: -10 }],
    text: ['Takes 10% less damage, in a form too.'],
  },
};

/** Two stat bonuses added up. */
export function addBonus(a: HeroBonus, b: HeroBonus | undefined): HeroBonus {
  const out: HeroBonus = { ...a };
  for (const [k, v] of Object.entries(b ?? {}) as Array<[keyof HeroBonus, number]>) {
    out[k] = (out[k] ?? 0) + v;
  }
  return out;
}

/** The passives a hero knows, put together for its fights. */
export function passiveEffects(m: Pick<Member, 'skills'>): {
  statuses: StatusDef[];
  auras: StatusDef[];
  bonus: HeroBonus;
  summonBoostPct: number;
} {
  const statuses: StatusDef[] = [];
  const auras: StatusDef[] = [];
  let bonus: HeroBonus = {};
  let summonBoostPct = 0;
  for (const id of m.skills) {
    const p = PASSIVES[id];
    if (!p) continue;
    statuses.push(...(p.self ?? []));
    auras.push(...(p.aura ?? []));
    bonus = addBonus(bonus, p.bonus);
    summonBoostPct += p.summonBoostPct ?? 0;
  }
  return { statuses, auras, bonus, summonBoostPct };
}
