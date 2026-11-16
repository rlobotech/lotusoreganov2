import type { SkillDef, StatusDef } from '@game/engine';
import { NEW_SKILLS } from './new-skills.ts';
import { SKILL_TREE } from './skill-tree.ts';

/**
 * The combat definitions of the skills (what each one does in a fight). Where a skill sits in the
 * tree, and what it needs, is in skill-tree.ts under the same id.
 */

const poison: StatusDef = {
  id: 'poison',
  kind: 'dot',
  duration: 3,
  power: 5,
  damageType: 'poison',
};
const bleed: StatusDef = { id: 'bleed', kind: 'dot', duration: 3, power: 5, damageType: 'blood' };
const chill: StatusDef = { id: 'chill', kind: 'mod', duration: 2, stat: 'speed', amount: -4 };

type Def = Omit<SkillDef, 'kind' | 'source' | 'side' | 'cooldown' | 'manaCost'> &
  Partial<Pick<SkillDef, 'kind' | 'source' | 'side' | 'cooldown' | 'manaCost'>>;

/** Fills in the common case: an enemy-targeted weapon damage skill with no cost. */
const skill = (d: Def): SkillDef => ({
  kind: 'damage',
  source: 'weapon',
  side: 'enemy',
  cooldown: 0,
  manaCost: 0,
  ...d,
});

const list: SkillDef[] = [
  // Basic attack: any weapon, in no class tree (everyone has it).
  skill({ id: 'attack', name: 'Attack', attr: 'str', power: 10, range: 1, vfx: 'slash' }),

  // Starting skills of the sheet that did not exist before. The summons, Dash and the masteries have
  // no combat skill here yet: they wait for their engine feature (or are passive).
  skill({
    id: 'sword_slash',
    name: 'Slash',
    attr: 'str',
    power: 17,
    range: 1,
    manaCost: 2,
    cooldown: 1,
    vfx: 'slash',
    weapons: ['sword'],
  }),
  skill({
    id: 'axe_slash',
    name: 'Savage Chop',
    attr: 'str',
    power: 17,
    range: 1,
    manaCost: 2,
    cooldown: 1,
    vfx: 'slash',
    weapons: ['axe'],
  }),
  skill({
    id: 'dagger_slash',
    name: 'Nick',
    attr: 'dex',
    power: 15,
    range: 1,
    manaCost: 2,
    cooldown: 1,
    vfx: 'slash',
    weapons: ['dagger'],
  }),
  skill({
    id: 'blunt_strike',
    name: 'Blunt Strike',
    attr: 'str',
    power: 18,
    range: 1,
    manaCost: 2,
    cooldown: 1,
    vfx: 'slash_heavy',
    weapons: ['mace', 'hammer'],
  }),
  skill({
    id: 'staff_strike',
    name: 'Staff Strike',
    attr: 'str',
    power: 11,
    range: 1,
    vfx: 'slash',
    weapons: ['staff'],
  }),
  skill({
    id: 'ricochet_arrow',
    name: 'Ricochet Arrow',
    ricochet: { bounces: 2, falloff: 0.7, reach: 3 },
    attr: 'dex',
    power: 14,
    range: 5,
    manaCost: 3,
    cooldown: 1,
    vfx: 'arrow',
    weapons: ['bow'],
  }),
  skill({
    id: 'gust',
    name: 'Gust',
    source: 'spell',
    damageType: 'electric',
    attr: 'int',
    power: 6,
    range: 4,
    vfx: 'bolt',
  }),
  skill({
    id: 'rain',
    name: 'Rain',
    source: 'spell',
    damageType: 'water',
    attr: 'int',
    power: 7,
    range: 5,
    radius: 1,
    manaCost: 5,
    cooldown: 3,
    vfx: 'bolt',
    status: chill,
  }),
  skill({
    id: 'poison_dart',
    name: 'Poison Dart',
    source: 'spell',
    damageType: 'poison',
    attr: 'dex',
    power: 7,
    range: 4,
    manaCost: 2,
    cooldown: 1,
    vfx: 'arrow',
    dodgeable: true,
    status: poison,
  }),
  skill({
    id: 'defensive_stance',
    name: 'Defensive Stance',
    kind: 'status',
    source: 'spell',
    side: 'self',
    attr: 'vit',
    power: 0,
    range: 0,
    manaCost: 3,
    cooldown: 5,
    vfx: 'buff',
    status: { id: 'defensive_stance', kind: 'mod', duration: 3, stat: 'evasion', amount: 30 },
  }),
  // Stand Firm: for a few rounds the warrior cannot be moved by anyone (not trampled aside, not pushed).
  skill({
    id: 'stand_firm',
    name: 'Stand Firm',
    kind: 'status',
    source: 'spell',
    side: 'self',
    attr: 'vit',
    power: 0,
    range: 0,
    manaCost: 4,
    cooldown: 6,
    vfx: 'buff',
    status: { id: 'immobile', kind: 'immobile', duration: 3 },
  }),
  skill({
    id: 'fortify',
    name: 'Fortify',
    kind: 'status',
    source: 'spell',
    side: 'ally',
    attr: 'energy',
    power: 0,
    range: 3,
    manaCost: 4,
    cooldown: 4,
    vfx: 'buff',
    status: { id: 'fortify', kind: 'mod', duration: 3, stat: 'evasion', amount: 20 },
  }),

  // Summons: the skill calls up a unit that fights beside the caster (see SummonDef in the engine).
  // The summoned unit's own skills are listed here too, but are in no class tree: only summons use them.
  skill({
    id: 'imp_firebolt',
    name: 'Imp Firebolt',
    source: 'spell',
    damageType: 'fire',
    attr: 'int',
    power: 8,
    range: 4,
    vfx: 'fireball',
  }),
  skill({
    id: 'skeleton_strike',
    name: 'Skeleton Strike',
    attr: 'str',
    power: 11,
    range: 1,
    vfx: 'slash',
  }),
  skill({
    id: 'summon_imp',
    name: 'Summon Imp',
    kind: 'summon',
    source: 'spell',
    side: 'self',
    attr: 'int',
    power: 0,
    range: 0,
    manaCost: 8,
    vfx: 'buff',
    summon: {
      group: 'demon',
      name: 'Imp',
      sprite: 'imp',
      shares: { str: 0.3, dex: 0.7, int: 0.8, vit: 0.5, energy: 0.3 },
      move: 4,
      skills: ['imp_firebolt'],
      ai: [{ skill: 'imp_firebolt' }],
    },
  }),
  skill({
    id: 'summon_skeleton',
    name: 'Summon Skeleton',
    kind: 'summon',
    source: 'spell',
    side: 'self',
    attr: 'int',
    power: 0,
    range: 0,
    manaCost: 8,
    vfx: 'buff',
    summon: {
      group: 'skeleton',
      name: 'Skeleton',
      sprite: 'skeleton',
      shares: { str: 0.6, dex: 0.5, int: 0.1, vit: 0.8, energy: 0.1 },
      move: 3,
      skills: ['skeleton_strike'],
      ai: [{ skill: 'skeleton_strike' }],
      weapon: { type: 'cut', quality: 0.8 },
    },
  }),

  // Stealth: Dash hides the unit and gives it more movement; Shadow Step puts it beside its target.
  skill({
    id: 'dash',
    name: 'Dash',
    kind: 'status',
    source: 'spell',
    side: 'self',
    attr: 'dex',
    power: 0,
    range: 0,
    manaCost: 3,
    cooldown: 3,
    free: true,
    dash: 3,
    vfx: 'buff',
    status: { id: 'stealth', kind: 'stealth', duration: 2 },
  }),
  skill({
    id: 'shadow_step',
    name: 'Shadow Step',
    kind: 'status',
    source: 'spell',
    side: 'enemy',
    attr: 'dex',
    power: 0,
    range: 7,
    manaCost: 5,
    cooldown: 4,
    free: true,
    teleport: true,
    vfx: 'buff',
    status: { id: 'stealth', kind: 'stealth', duration: 2 },
  }),

  // Sword
  skill({
    id: 'power_strike',
    name: 'Power Strike',
    attr: 'str',
    power: 18,
    range: 1,
    manaCost: 4,
    cooldown: 2,
    vfx: 'slash_heavy',
    weapons: ['sword', 'axe', 'mace', 'hammer'],
  }),
  skill({
    id: 'war_cry',
    name: 'War Cry',
    kind: 'status',
    source: 'spell',
    side: 'self',
    attr: 'str',
    power: 0,
    range: 0,
    manaCost: 3,
    cooldown: 4,
    vfx: 'buff',
    status: { id: 'war_cry', kind: 'mod', duration: 3, stat: 'damage', amount: 25 },
  }),
  skill({
    id: 'lunge',
    name: 'Lunge',
    attr: 'str',
    power: 14,
    range: 2,
    manaCost: 3,
    cooldown: 2,
    vfx: 'slash',
    weapons: ['sword'],
  }),
  skill({
    id: 'whirlwind',
    name: 'Whirlwind',
    attr: 'str',
    power: 13,
    range: 1,
    radius: 1,
    manaCost: 7,
    cooldown: 3,
    vfx: 'slash_heavy',
    weapons: ['sword', 'axe'],
  }),

  // Axe
  skill({
    id: 'axe_chop',
    name: 'Chop',
    attr: 'str',
    power: 15,
    range: 1,
    manaCost: 2,
    cooldown: 1,
    vfx: 'slash_heavy',
    weapons: ['axe'],
  }),
  skill({
    id: 'rend',
    name: 'Rend',
    attr: 'str',
    power: 11,
    range: 1,
    manaCost: 4,
    cooldown: 3,
    vfx: 'slash',
    weapons: ['axe'],
    status: bleed,
  }),

  // Hammer (and mace)
  skill({
    id: 'crushing_blow',
    name: 'Crushing Blow',
    attr: 'str',
    power: 16,
    range: 1,
    manaCost: 3,
    cooldown: 2,
    vfx: 'slash_heavy',
    weapons: ['mace', 'hammer'],
  }),
  skill({
    id: 'stun_bash',
    name: 'Stunning Bash',
    attr: 'str',
    power: 12,
    range: 1,
    cooldown: 3,
    vfx: 'slash_heavy',
    weapons: ['mace', 'hammer'],
    status: { id: 'stun', kind: 'stun', duration: 1 },
    statusChance: 50,
  }),

  // Dagger
  skill({
    id: 'stab',
    name: 'Stab',
    attr: 'dex',
    power: 11,
    range: 1,
    vfx: 'slash',
    weapons: ['dagger'],
  }),
  skill({
    id: 'quick_cut',
    name: 'Quick Cut',
    attr: 'dex',
    power: 6,
    range: 1,
    cooldown: 2,
    free: true,
    vfx: 'slash',
    weapons: ['dagger'],
  }),
  skill({
    id: 'vanish_strike',
    name: 'Vanish Strike',
    attr: 'dex',
    power: 12,
    range: 1,
    manaCost: 3,
    cooldown: 3,
    retreat: 3,
    vfx: 'slash',
    weapons: ['dagger'],
  }),
  skill({
    id: 'throat_cut',
    name: 'Throat Cut',
    attr: 'dex',
    power: 15,
    range: 1,
    manaCost: 5,
    cooldown: 3,
    vfx: 'slash',
    weapons: ['dagger'],
    status: bleed,
  }),

  // Bow
  skill({
    id: 'shoot',
    name: 'Shoot',
    attr: 'dex',
    power: 10,
    range: 5,
    vfx: 'arrow',
    weapons: ['bow'],
  }),
  skill({
    id: 'poison_arrow',
    name: 'Poison Arrow',
    attr: 'dex',
    power: 8,
    range: 5,
    manaCost: 4,
    cooldown: 3,
    vfx: 'arrow_poison',
    weapons: ['bow'],
    status: poison,
  }),
  skill({
    id: 'backstep_shot',
    name: 'Backstep Shot',
    attr: 'dex',
    power: 9,
    range: 5,
    manaCost: 3,
    cooldown: 3,
    retreat: 3,
    vfx: 'arrow',
    weapons: ['bow'],
  }),
  skill({
    id: 'volley',
    name: 'Volley',
    attr: 'dex',
    power: 9,
    range: 5,
    radius: 1,
    manaCost: 7,
    cooldown: 3,
    vfx: 'arrow',
    weapons: ['bow'],
  }),

  // Spells
  skill({
    id: 'ember',
    name: 'Fire Bolt',
    source: 'spell',
    damageType: 'fire',
    attr: 'int',
    power: 7,
    range: 4,
    manaCost: 2,
    vfx: 'fireball',
  }),
  skill({
    id: 'fireball',
    name: 'Fireball',
    source: 'spell',
    damageType: 'fire',
    attr: 'int',
    power: 16,
    range: 5,
    radius: 1,
    manaCost: 8,
    cooldown: 2,
    vfx: 'fireball',
  }),
  skill({
    id: 'staff_bolt',
    name: 'Lightning Bolt',
    source: 'spell',
    damageType: 'electric',
    attr: 'int',
    power: 8,
    range: 4,
    vfx: 'bolt',
  }),
  skill({
    id: 'chain_lightning',
    name: 'Chain Lightning',
    source: 'spell',
    damageType: 'electric',
    attr: 'int',
    power: 14,
    range: 5,
    radius: 2,
    manaCost: 9,
    cooldown: 3,
    vfx: 'bolt',
  }),
  skill({
    id: 'frost_shard',
    name: 'Ice Bolt',
    source: 'spell',
    damageType: 'water',
    attr: 'int',
    power: 9,
    range: 4,
    manaCost: 3,
    cooldown: 1,
    vfx: 'bolt',
    status: chill,
  }),
  skill({
    id: 'stone_spike',
    name: 'Stone Spike',
    source: 'spell',
    damageType: 'earth',
    attr: 'int',
    power: 12,
    range: 4,
    manaCost: 4,
    cooldown: 1,
    vfx: 'bolt',
  }),
  skill({
    id: 'shadow_bolt',
    name: 'Void Bolt',
    source: 'spell',
    damageType: 'dark',
    attr: 'int',
    power: 11,
    range: 4,
    manaCost: 3,
    cooldown: 1,
    vfx: 'bolt',
  }),
  skill({
    id: 'smite',
    name: 'Holy Bolt',
    source: 'spell',
    damageType: 'light',
    attr: 'energy',
    power: 11,
    range: 4,
    manaCost: 3,
    cooldown: 1,
    vfx: 'bolt',
  }),
  skill({
    id: 'heal',
    name: 'Less Heal',
    kind: 'heal',
    source: 'spell',
    damageType: 'light',
    side: 'ally',
    attr: 'energy',
    power: 14,
    range: 4,
    manaCost: 6,
    vfx: 'heal',
  }),
  skill({
    id: 'big_heal',
    name: 'Greater Heal',
    kind: 'heal',
    source: 'spell',
    damageType: 'light',
    side: 'ally',
    attr: 'energy',
    power: 24,
    range: 4,
    manaCost: 12,
    cooldown: 3,
    vfx: 'heal_big',
  }),
];

/** A skill that is another class's own version of an existing one (same combat, new name). */
const copyOf = (from: string, id: string, name: string): SkillDef => {
  const base = list.find((s) => s.id === from);
  if (!base) throw new Error(`No skill ${from} to copy`);
  return { ...base, id, name };
};

list.push(...NEW_SKILLS);

list.push(
  copyOf('blunt_strike', 'righteous_strike', 'Righteous Strike'),
  copyOf('heal', 'lay_on_hands', 'Lay on Hands'),
  copyOf('ember', 'spirit_flame', 'Spirit Flame'),
  copyOf('staff_bolt', 'storm_bolt', 'Storm Bolt'),
);

/**
 * The plain attacks: always ready (cooldown 0), the fallback of every unit. `attack` is the weapon
 * hit; monsters and summons that fight from afar have a plain shot or a plain bolt.
 */
list.push(
  skill({ id: 'basic_shot', name: 'Shot', attr: 'dex', power: 8, range: 5, vfx: 'arrow' }),
  skill({
    id: 'basic_bolt',
    name: 'Bolt',
    source: 'spell',
    damageType: 'dark',
    attr: 'int',
    power: 6,
    range: 4,
    vfx: 'bolt',
  }),
);
export const BASIC_ATTACKS: ReadonlySet<string> = new Set(['attack', 'basic_shot', 'basic_bolt']);

// Every other skill waits at least one turn after it is used.
for (const s of list) if (!BASIC_ATTACKS.has(s.id) && s.cooldown < 1) s.cooldown = 1;

/**
 * Mana by the skill's row in its tree: rows 1-3 cost 4 to 8, rows 4-8 10 to 20, rows 9-13 20 to 30,
 * rows 14-17 30 to 50. Inside its band a skill costs more for what makes it big: an area or a shape,
 * a summon, ground it leaves, a long cooldown, a strong hit or heal; a plain single hit costs least.
 * Skills outside the trees (summons' own attacks, monsters' skills used by monsters) keep theirs:
 * monsters and summons pay no mana anyway.
 */
export function manaFor(s: SkillDef, row: number): number {
  const [lo, hi] = row <= 3 ? [4, 8] : row <= 8 ? [10, 20] : row <= 13 ? [20, 30] : [30, 50];
  let w = 0.2;
  if (s.radius || s.shape) w += 0.3;
  if (s.summon) w += 0.5;
  if (s.surface) w += 0.2;
  if (s.cooldown >= 4) w += 0.2;
  if (s.power >= 18) w += 0.2;
  if (s.kind === 'heal' && s.radius) w += 0.2;
  return Math.round(lo + (hi - lo) * Math.min(1, w));
}
for (const s of list) {
  const node = SKILL_TREE[s.id];
  if (node && !BASIC_ATTACKS.has(s.id)) s.manaCost = manaFor(s, node.row);
}

/**
 * Damage spells of the class trees hit harder than their written power: a bolt every other turn
 * (cooldowns) has to be worth more than a staff blow, or casters fall behind fighters.
 */
export const SPELL_POWER = 1.3;
for (const s of list) {
  if (SKILL_TREE[s.id] && s.kind === 'damage' && s.source === 'spell') {
    s.power = Math.round(s.power * SPELL_POWER * 10) / 10;
  }
}

export const SKILLS: Record<string, SkillDef> = Object.fromEntries(list.map((s) => [s.id, s]));

/**
 * The plain attack a unit falls back on when its skills are cooling down: a shot for one that
 * fights with ranged weapon skills, a bolt for one with only spells, else the weapon hit.
 */
export function fallbackAttack(skills: readonly string[]): string {
  const defs = skills.map((id) => SKILLS[id]).filter((s) => !!s);
  // A reach of 2 (a lunge) is still melee; a shot reaches farther.
  if (defs.some((s) => s.kind === 'damage' && s.source === 'weapon' && s.range > 2)) {
    return 'basic_shot';
  }
  const fights = defs.filter((s) => s.kind === 'damage');
  if (fights.length > 0 && fights.every((s) => s.source === 'spell')) return 'basic_bolt';
  return 'attack';
}

// Summons fall back on their plain attack too.
for (const s of list) {
  const sm = s.summon;
  if (!sm) continue;
  const plain = fallbackAttack(sm.skills);
  if (!sm.skills.includes(plain)) {
    sm.skills = [...sm.skills, plain];
    sm.ai = [...sm.ai, { skill: plain }];
  }
}
