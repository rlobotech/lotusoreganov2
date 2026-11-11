export * from './types.ts';
export { createRng, type Rng } from './rng.ts';
export { effectiveStat, hitChanceBetween, pctMult } from './stats.ts';
export {
  armorPoints,
  attrMult,
  damageMult,
  derive,
  deriveHero,
  deriveUnit,
  hitChance,
  HERO,
  hpMult,
  manaCostMult,
  physicalFlat,
  resistPct,
  scalingAttr,
  SCALING,
  skillAttrMult,
  skillOutput,
  spellBase,
  unitSpellBase,
  weaponAttr,
  weaponRange,
} from './scaling.ts';
export {
  adjacent,
  distance,
  footprint,
  freeSquaresAround,
  hasLineOfSight,
  makeGrid,
  pathTo,
  reach,
  sizeOf,
  squareFits,
  type Box,
  type Grid,
} from './grid.ts';
export { opportunitySkill, planTurn, skillCost, type Plan } from './ai.ts';
export { runCombat } from './combat.ts';
export { effectStatus } from './effects.ts';
export { formatLog } from './format.ts';
export * as samples from './samples.ts';
export {
  allowedTargets,
  canAimAtGround,
  conditionDef,
  CONDITIONS,
  defaultTarget,
  MAX_CONDITIONS,
  upgradeAi,
  upgradeRule,
  type ConditionDef,
  type ConditionScope,
  type ConditionValue,
} from './gambit.ts';
