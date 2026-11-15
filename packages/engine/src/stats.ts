import { hitChance, SCALING } from './scaling.ts';
import type { StatName, StatusDef, UnitState } from './types.ts';

export { derive } from './scaling.ts';

/** Sum of the active status modifiers for a stat. */
function modSum(u: UnitState, stat: StatName): number {
  let v = 0;
  for (const s of u.statuses) {
    if (s.def.kind === 'mod' && s.def.stat === stat) v += s.def.amount;
    else if (s.def.kind === 'form') v += s.def.mods?.[stat] ?? 0;
  }
  return v;
}

/** The chance (percent) that `caster` hits `target` with an attack that can miss. */
export function hitChanceBetween(caster: UnitState, target: UnitState): number {
  const heroCaster = caster.def.model === 'hero';
  const heroTarget = target.def.model === 'hero';
  if (!heroCaster && !heroTarget) {
    return hitChance(
      caster.base.accuracy * pctMult(caster, 'accuracy'),
      target.base.evasion * pctMult(target, 'evasion'),
    );
  }
  // Heroes dodge by a plain percent (statuses add points to it); a monster's dodge is how far its
  // evasion beats its own accuracy, read as a percent.
  const dodge = heroTarget
    ? target.base.evasion + modSum(target, 'evasion')
    : 100 -
      hitChance(
        target.base.accuracy * pctMult(target, 'accuracy'),
        target.base.evasion * pctMult(target, 'evasion'),
      );
  const bonus = (heroCaster ? caster.base.accuracy : 0) + modSum(caster, 'accuracy');
  return Math.min(SCALING.hitMax, Math.max(SCALING.hitMin, 100 - dodge + bonus));
}

/** Speed and move with their modifiers applied (flat). */
export function effectiveStat(u: UnitState, stat: 'speed' | 'move'): number {
  const v = u.base[stat] + modSum(u, stat);
  return stat === 'move' ? Math.max(0, Math.round(v)) : Math.max(1, v);
}

/** Multiplier from percentage modifiers (damage, accuracy, evasion): +25 gives 1.25. */
export function pctMult(u: UnitState, stat: 'damage' | 'accuracy' | 'evasion'): number {
  return Math.max(0.1, 1 + modSum(u, stat) / 100);
}

export function hasStatus(u: UnitState, id: string): boolean {
  return u.statuses.some((s) => s.def.id === id);
}

/** Cannot react or act: stunned, frozen or running scared. */
export const isStunned = (u: UnitState): boolean =>
  u.statuses.some((s) => s.def.kind === 'stun' || s.def.kind === 'freeze' || s.def.kind === 'fear');

/** Whether someone else can move the unit (a trample, a push, a pull): alive and not Immobile. */
export const canBeMoved = (u: UnitState): boolean =>
  u.alive && !u.statuses.some((s) => s.def.kind === 'immobile');

/** Whether the unit walks through units in its way, moving them aside. */
export const canTrample = (u: UnitState): boolean =>
  u.statuses.some((s) => s.def.kind === 'trample');

/** A hidden unit cannot be targeted by enemies and provokes no opportunity attacks. */
export const isHidden = (u: UnitState): boolean => u.statuses.some((s) => s.def.kind === 'stealth');

/** Multiplier on the damage a unit takes, from its `defense` modifiers: -10 takes 10% less. */
export function defenseMult(u: UnitState): number {
  return Math.max(0.1, 1 + modSum(u, 'defense') / 100);
}

/** Skips its turns like a stun, until hit. */
export const isFrozen = (u: UnitState): boolean => u.statuses.some((s) => s.def.kind === 'freeze');

/** Only walks away on its turn. */
export const isFeared = (u: UnitState): boolean => u.statuses.some((s) => s.def.kind === 'fear');

/** Cannot cast spells. */
export const isSilenced = (u: UnitState): boolean =>
  u.statuses.some((s) => s.def.kind === 'silence');

/** The id of the unit that taunted `u` most recently, or null. */
export function tauntedBy(u: UnitState): string | null {
  for (let i = u.statuses.length - 1; i >= 0; i--) {
    const s = u.statuses[i]!;
    if (s.def.kind === 'taunt') return s.source;
  }
  return null;
}

/** The life steal percent a unit has for a weapon skill or a spell, from its statuses. */
export function lifeStealPct(u: UnitState, source: 'weapon' | 'spell'): number {
  let pct = 0;
  for (const s of u.statuses) {
    if (s.def.kind === 'lifesteal' && (!s.def.by || s.def.by === source)) pct += s.def.pct;
  }
  return pct;
}

/**
 * Whether a status hurts the one who has it (what a cleanse removes): damage over time, losing
 * turns, fear, silence, taunt, marks and stat modifiers for the worse. Whole-fight statuses stay.
 */
export function isHarmful(def: StatusDef): boolean {
  if (def.permanent) return false;
  switch (def.kind) {
    case 'dot':
    case 'stun':
    case 'freeze':
    case 'fear':
    case 'silence':
    case 'taunt':
    case 'mark':
      return true;
    case 'mod':
      return def.stat === 'defense' ? def.amount > 0 : def.amount < 0;
    default:
      return false;
  }
}

export const hasHarmful = (u: UnitState): boolean => u.statuses.some((s) => isHarmful(s.def));

/** The form a unit is in, or null. */
export function formOf(u: UnitState): Extract<StatusDef, { kind: 'form' }> | null {
  for (const s of u.statuses) if (s.def.kind === 'form') return s.def;
  return null;
}
