import { WEAPON_ATTACK, type AiCondition, type AIRule } from '@game/engine';

/**
 * Every monster's own AI, as rows (the same rows as heroes). Monsters have no mana: their skills are
 * paced by cooldowns and by the rows' timing, and the plain attack at the end is always ready.
 */

/** A condition; `soft` ones only rank the targets ("if possible"). */
const c = (kind: string, value?: number | string): AiCondition => ({
  kind,
  ...(value !== undefined ? { value } : {}),
});
const soft = (kind: string, value?: number | string): AiCondition => ({
  ...c(kind, value),
  required: false,
});

/** Steps back from an enemy next to it after shooting or casting. */
const KITE = { after: { mode: 'kite', ignoreFreeHits: true } } as const;

const attackClosest: AIRule = {
  skill: WEAPON_ATTACK,
  target: 'enemy',
  conditions: [soft('closest')],
};
const shotWeakest: AIRule = {
  skill: 'basic_shot',
  target: 'enemy',
  conditions: [soft('lowest_hp')],
  ...KITE,
};
const boltWeakest: AIRule = {
  skill: 'basic_bolt',
  target: 'enemy',
  conditions: [soft('lowest_hp')],
  ...KITE,
};
/** A boss's battle cry: from round 2, then every 5 rounds. */
const bossCry: AIRule = { skill: 'war_cry', target: 'self', wait: 1, every: 5 };
/** A fighter's battle cry: once enemies are on it, every 5 rounds. */
const cryInMelee: AIRule = {
  skill: 'war_cry',
  target: 'self',
  conditions: [c('enemy_adjacent')],
  every: 5,
};
/** An area swing on the spot that hits at least two. */
const spin = (skill: string): AIRule => ({
  skill,
  target: 'ground',
  conditions: [c('hits_at_least', 2), soft('most_targets')],
});
/** An archer: steps away with a shot when caught, volleys groups, picks off casters and the weak. */
const archer = (weak: AiCondition): AIRule[] => [
  {
    skill: 'backstep_shot',
    target: 'enemy',
    conditions: [c('enemy_adjacent'), soft('lowest_hp')],
  },
  { skill: 'volley', target: 'ground', conditions: [c('hits_at_least', 2), soft('most_targets')] },
  { skill: 'shoot', target: 'enemy', conditions: [soft('is_caster'), weak], ...KITE },
  shotWeakest,
];

export const MONSTER_AI: Record<string, AIRule[]> = {
  // ---- Goblins ----
  goblin: [
    { skill: WEAPON_ATTACK, target: 'enemy', conditions: [soft('lowest_hp_pct'), soft('closest')] },
  ],
  goblin_archer: [
    {
      skill: 'shoot',
      target: 'enemy',
      conditions: [soft('is_caster'), soft('lowest_hp')],
      ...KITE,
    },
    shotWeakest,
  ],
  goblin_king: [
    bossCry,
    { skill: 'power_strike', target: 'enemy', conditions: [soft('highest_damage')] },
    attackClosest,
  ],
  // ---- Beasts ----
  wolf: [
    {
      skill: WEAPON_ATTACK,
      target: 'enemy',
      conditions: [soft('is_ranged'), soft('lowest_hp_pct')],
    },
  ],
  frost_wolf: [
    { skill: WEAPON_ATTACK, target: 'enemy', conditions: [soft('is_chilled'), soft('lowest_hp')] },
  ],
  dire_wolf: [
    {
      skill: WEAPON_ATTACK,
      target: 'enemy',
      conditions: [soft('is_caster'), soft('lowest_hp_pct')],
    },
  ],
  magma_hound: [
    { skill: WEAPON_ATTACK, target: 'enemy', conditions: [soft('is_burning'), soft('lowest_hp')] },
  ],
  sand_scorpion: [
    { skill: 'power_strike', target: 'enemy', conditions: [soft('lowest_hp_pct')] },
    { skill: WEAPON_ATTACK, target: 'enemy', conditions: [soft('lowest_hp')] },
  ],
  // ---- Orcs, golems and the like ----
  orc_brute: [
    { skill: 'stun_bash', target: 'enemy', conditions: [soft('is_caster'), soft('closest')] },
    { skill: WEAPON_ATTACK, target: 'enemy', conditions: [soft('attacked_me'), soft('closest')] },
  ],
  bog_lurker: [
    { skill: 'crushing_blow', target: 'enemy', conditions: [soft('lowest_hp_pct')] },
    attackClosest,
  ],
  ice_golem: [
    { skill: 'crushing_blow', target: 'enemy', conditions: [soft('highest_damage')] },
    attackClosest,
  ],
  arcane_construct: [
    { skill: 'crushing_blow', target: 'enemy', conditions: [soft('is_caster'), soft('closest')] },
    attackClosest,
  ],
  treant: [
    { skill: 'crushing_blow', target: 'enemy', conditions: [soft('lowest_hp')] },
    { skill: WEAPON_ATTACK, target: 'enemy', conditions: [soft('attacked_me'), soft('closest')] },
  ],
  rock_golem: [
    { skill: 'crushing_blow', target: 'enemy', conditions: [soft('highest_damage')] },
    attackClosest,
  ],
  stone_gargoyle: [
    spin('whirlwind'),
    { skill: 'power_strike', target: 'enemy', conditions: [soft('lowest_hp_pct')] },
    attackClosest,
  ],
  // ---- Undead ----
  skeleton: [attackClosest],
  bone_lich: [
    {
      skill: 'heal',
      target: 'ally',
      conditions: [c('hp_below', 50), soft('lowest_hp_pct')],
      ...KITE,
    },
    {
      skill: 'fireball',
      target: 'ground',
      conditions: [c('hits_at_least', 2), soft('most_targets')],
    },
    {
      skill: 'staff_bolt',
      target: 'enemy',
      conditions: [soft('is_caster'), soft('lowest_hp')],
      ...KITE,
    },
    boltWeakest,
  ],
  shadow_wraith: [
    {
      skill: 'shadow_bolt',
      target: 'enemy',
      conditions: [soft('is_caster'), soft('lowest_hp_pct')],
      ...KITE,
    },
    boltWeakest,
  ],
  bone_knight: [
    cryInMelee,
    spin('whirlwind'),
    { skill: 'power_strike', target: 'enemy', conditions: [soft('highest_damage')] },
    attackClosest,
  ],
  shade_archer: archer(soft('hp_below', 50)),
  death_knight: [
    cryInMelee,
    spin('whirlwind'),
    { skill: 'power_strike', target: 'enemy', conditions: [soft('highest_damage')] },
    {
      skill: 'shadow_bolt',
      target: 'enemy',
      conditions: [c('at_least', 2), soft('lowest_hp')],
    },
    attackClosest,
  ],
  // ---- Swamp ----
  fen_wisp: [
    {
      skill: 'staff_bolt',
      target: 'enemy',
      conditions: [soft('is_wet'), soft('lowest_hp')],
      ...KITE,
    },
    boltWeakest,
  ],
  fen_witch: [
    { skill: 'heal', target: 'ally', conditions: [c('hp_below', 50), soft('lowest_hp_pct')] },
    {
      skill: 'stone_spike',
      target: 'enemy',
      conditions: [soft('is_melee'), soft('lowest_hp')],
      ...KITE,
    },
    { skill: 'shadow_bolt', target: 'enemy', conditions: [soft('lowest_hp_pct')], ...KITE },
    boltWeakest,
  ],
  bog_hag: [
    cryInMelee,
    { skill: 'heal', target: 'ally', conditions: [c('hp_below', 40), soft('lowest_hp_pct')] },
    { skill: 'stone_spike', target: 'enemy', conditions: [soft('most_crowded')] },
    { skill: 'shadow_bolt', target: 'enemy', conditions: [soft('lowest_hp')] },
    attackClosest,
  ],
  // ---- Frozen north ----
  frost_archer: archer(soft('lowest_hp')),
  frost_giant: [
    bossCry,
    { skill: 'stun_bash', target: 'enemy', conditions: [soft('is_caster'), soft('closest')] },
    {
      skill: 'frost_shard',
      target: 'enemy',
      conditions: [c('at_least', 2), soft('is_wet'), soft('lowest_hp')],
    },
    { skill: 'crushing_blow', target: 'enemy', conditions: [soft('highest_damage')] },
    attackClosest,
  ],
  // ---- Desert and fire ----
  dune_raider: [
    spin('whirlwind'),
    { skill: 'lunge', target: 'enemy', conditions: [soft('lowest_hp')] },
    attackClosest,
  ],
  flame_elemental: [
    { skill: 'ember', target: 'enemy', conditions: [soft('lowest_hp')], ...KITE },
    boltWeakest,
  ],
  ash_drake: [
    bossCry,
    {
      skill: 'fireball',
      target: 'ground',
      conditions: [c('hits_at_least', 2), soft('most_targets')],
      every: 3,
    },
    spin('whirlwind'),
    { skill: 'fireball', target: 'enemy', conditions: [soft('lowest_hp')] },
    attackClosest,
  ],
  dust_mage: [
    { skill: 'staff_bolt', target: 'enemy', conditions: [soft('lowest_hp_pct')], ...KITE },
    boltWeakest,
  ],
  sand_warden: [
    cryInMelee,
    { skill: 'stun_bash', target: 'enemy', conditions: [soft('is_caster'), soft('closest')] },
    spin('whirlwind'),
    { skill: 'power_strike', target: 'enemy', conditions: [soft('lowest_hp_pct')] },
    attackClosest,
  ],
  cinder_knight: [
    cryInMelee,
    spin('whirlwind'),
    {
      skill: 'power_strike',
      target: 'enemy',
      conditions: [soft('is_burning'), soft('highest_damage')],
    },
    attackClosest,
  ],
  dragon_wyrm: [
    { skill: 'big_heal', target: 'ally', conditions: [c('hp_below', 30), soft('lowest_hp_pct')] },
    bossCry,
    { skill: 'stun_bash', target: 'enemy', conditions: [soft('is_caster'), soft('closest')] },
    {
      skill: 'fireball',
      target: 'ground',
      conditions: [c('hits_at_least', 2), soft('most_targets')],
      wait: 1,
      every: 2,
    },
    {
      skill: 'crushing_blow',
      target: 'enemy',
      conditions: [c('enemy_adjacent'), soft('highest_damage')],
    },
    attackClosest,
  ],
  // ---- Forest and stone ----
  forest_stalker: archer(soft('lowest_hp')),
  elder_treant: [
    bossCry,
    { skill: 'heal', target: 'ally', conditions: [c('hp_below', 40), soft('lowest_hp_pct')] },
    { skill: 'stone_spike', target: 'enemy', conditions: [soft('most_crowded')] },
    { skill: 'crushing_blow', target: 'enemy', conditions: [soft('lowest_hp')] },
    attackClosest,
  ],
  storm_caller: [
    {
      skill: 'staff_bolt',
      target: 'enemy',
      conditions: [soft('is_wet'), soft('lowest_hp')],
      ...KITE,
    },
    boltWeakest,
  ],
  ancient_guardian: [
    bossCry,
    { skill: 'stun_bash', target: 'enemy', conditions: [soft('is_caster'), soft('closest')] },
    {
      skill: 'stone_spike',
      target: 'enemy',
      conditions: [c('at_least', 2), soft('most_crowded')],
    },
    { skill: 'crushing_blow', target: 'enemy', conditions: [soft('highest_damage')] },
    attackClosest,
  ],
  // ---- Spire and void ----
  spire_seraph: [
    {
      skill: 'smite',
      target: 'enemy',
      conditions: [soft('is_summon'), soft('lowest_hp')],
      ...KITE,
    },
    boltWeakest,
  ],
  void_stalker: [
    {
      skill: 'vanish_strike',
      target: 'enemy',
      conditions: [c('enemy_adjacent'), soft('lowest_hp')],
    },
    { skill: 'quick_cut', target: 'enemy', conditions: [soft('lowest_hp_pct')] },
    { skill: 'stab', target: 'enemy', conditions: [soft('is_caster'), soft('lowest_hp')] },
    attackClosest,
  ],
  void_lord: [
    bossCry,
    {
      skill: 'chain_lightning',
      target: 'ground',
      conditions: [c('hits_at_least', 2), soft('most_targets')],
      wait: 1,
      every: 3,
    },
    {
      skill: 'crushing_blow',
      target: 'enemy',
      conditions: [c('enemy_adjacent'), soft('lowest_hp')],
    },
    { skill: 'shadow_bolt', target: 'enemy', conditions: [soft('lowest_hp')] },
    attackClosest,
  ],
  the_eternal: [
    { skill: 'big_heal', target: 'ally', conditions: [c('hp_below', 30), soft('lowest_hp_pct')] },
    bossCry,
    { skill: 'stun_bash', target: 'enemy', conditions: [soft('is_caster'), soft('closest')] },
    { skill: 'shadow_bolt', target: 'enemy', conditions: [soft('lowest_hp')] },
    { skill: 'smite', target: 'enemy', conditions: [soft('most_crowded')] },
    { skill: 'crushing_blow', target: 'enemy', conditions: [soft('highest_damage')] },
    attackClosest,
  ],
};
