import { hitChance, SCALING } from './scaling.ts';
import type { StatName, UnitState } from './types.ts';

export { derive } from './scaling.ts';

/** Sum of the active status modifiers for a stat. */
function modSum(u: UnitState, stat: StatName): number {
  let v = 0;
  for (const s of u.statuses) {
    if (s.def.kind === 'mod' && s.def.stat === stat) v += s.def.amount;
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

export const isStunned = (u: UnitState): boolean => u.statuses.some((s) => s.def.kind === 'stun');

/** Whether someone else can move the unit (a trample, a push, a pull): alive and not Immobile. */
export const canBeMoved = (u: UnitState): boolean =>
  u.alive && !u.statuses.some((s) => s.def.kind === 'immobile');

/** Whether the unit walks through units in its way, moving them aside. */
export const canTrample = (u: UnitState): boolean =>
  u.statuses.some((s) => s.def.kind === 'trample');

/** A hidden unit cannot be targeted by enemies and provokes no opportunity attacks. */
export const isHidden = (u: UnitState): boolean => u.statuses.some((s) => s.def.kind === 'stealth');
