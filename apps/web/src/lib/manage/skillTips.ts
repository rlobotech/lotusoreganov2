import {
  CLASS_POINT_POWER_PCT,
  LEVELS_PER_ROW,
  MAX_SKILL_LEVEL,
  SKILL_LEVEL_POWER_PCT,
  SKILL_SLOT_LEVELS,
  type MemberInfo,
  type SkillInfo,
} from '@game/shared';
import { DAMAGE_COLORS } from '../inventory/itemUi.ts';
import { cap, statusInfo } from '../labels.ts';
import { initials } from './skillTree.ts';

/**
 * The text of the hover cards of the Spellbook: a few lines, the first is the title. The same text
 * serves the skill box and the skill tree.
 */

const join = (lines: Array<string | false | undefined | null>) =>
  lines.filter((l): l is string => !!l).join('\n');

const MEASURE: Record<SkillInfo['measure'], string> = {
  damage: 'the damage it deals',
  healing: 'the health it restores',
  uses: 'being used',
};

/** The class level of the hero in the skill's own tree. */
const classLevel = (m: Pick<MemberInfo, 'classSkills'>, s: Pick<SkillInfo, 'home'>) =>
  m.classSkills.find((c) => c.id === s.home)?.level ?? 0;

/** The power a skill has over its first level, from its level and from its class tree, in percent. */
export const powerPct = (level: number, tree: number): number =>
  Math.max(0, level - 1) * SKILL_LEVEL_POWER_PCT + tree * CLASS_POINT_POWER_PCT;

/** What a skill does, in short: its kind and cost. */
export function doesLine(s: SkillInfo): string {
  if (s.passive) return 'Passive: always on and takes no slot.';
  const what =
    s.kind === 'heal'
      ? 'Heals'
      : s.kind === 'summon'
        ? 'Calls up an ally'
        : s.kind === 'status'
          ? 'Gives an effect'
          : s.damageType
            ? `${cap(s.damageType)} damage`
            : 'Weapon damage';
  const bits = [what, s.range <= 1 ? (s.side === 'self' ? 'self' : 'melee') : `range ${s.range}`];
  if (s.manaCost) bits.push(`${s.manaCost} mana`);
  if (s.cooldown) bits.push(`cooldown ${s.cooldown}`);
  if (s.radius) bits.push('area');
  if (s.retreat) bits.push('steps back');
  if (s.free) bits.push('free action');
  if (s.status) bits.push(`${s.status.id.replace('_', ' ')} for ${s.status.duration} rounds`);
  if (s.weapons) bits.push(`needs ${s.weapons.join(' or ')}`);
  return bits.join(' · ');
}

/** The card of a skill for one hero: name, level, what it needs, what it does, what the next level gives. */
export function skillTip(s: SkillInfo, m: MemberInfo, extra?: string): string {
  const known = m.skills.includes(s.id);
  const lv = m.skillLevels[s.id];
  const tree = classLevel(m, s);
  const lines: Array<string | false | undefined> = [
    s.name,
    `${cap(s.home)} · row ${s.row} (class level ${(s.row - 1) * LEVELS_PER_ROW})`,
    known && lv
      ? `Level ${lv.level} of ${MAX_SKILL_LEVEL}${lv.next !== null ? ` · ${lv.xp}/${lv.next} to the next level` : ''}`
      : 'Not learned yet',
    doesLine(s),
  ];
  if (known && lv) {
    lines.push(
      `Power +${powerPct(lv.level, tree)}% (${SKILL_LEVEL_POWER_PCT}% a skill level, ${CLASS_POINT_POWER_PCT}% a point of ${cap(s.home)} level ${tree})`,
    );
    lines.push(
      lv.level >= MAX_SKILL_LEVEL
        ? 'Maximum level.'
        : `Next level: +${SKILL_LEVEL_POWER_PCT}% power. It grows with ${MEASURE[s.measure]}.`,
    );
  } else {
    const missing = m.locked.find((l) => l.skill === s.id)?.missing;
    const needs = missing ?? s.needs.join(', ');
    lines.push(needs && `Needs: ${needs}`);
    lines.push(`Each level adds +${SKILL_LEVEL_POWER_PCT}% power.`);
  }
  lines.push(extra);
  return join(lines);
}

/** An empty or locked box of the active skills. */
export function slotTip(index: number, m: Pick<MemberInfo, 'equipLimit'>): string {
  if (index < m.equipLimit) {
    return join([
      `Skill slot ${index + 1}`,
      'Empty. Click a skill below, or drag it here, to carry it into fights.',
    ]);
  }
  const level = SKILL_SLOT_LEVELS[index - 5] ?? 60;
  return join([`Skill slot ${index + 1}`, `Locked: opens at character level ${level}.`]);
}

export const SPELLBOOK_TIPS = {
  active:
    'Active skills\nThe skills carried into fights. A hero uses only these.\nClick one to put it away, or drag it down to the list.',
  available:
    'Available skills\nEvery learned skill that can be carried, by class.\nClick one to carry it, or drag it up into a free slot. Passive skills are in the skill tree.',
  tree: 'Skill tree\nEvery class tree has rows of up to three skills. A row opens every 5 levels of that class.',
} as const;

/** What the skill card shows (the text version above stays for screen readers and tests). */
export interface SkillCardData {
  name: string;
  initials: string;
  color: string;
  passive: boolean;
  /** "Warrior skill · Fire damage". */
  sub: string;
  /** "Level 3 of 10" or "Not learned yet". */
  levelText: string;
  /** 0 to 1 towards the next level, or null when there is no bar (not learned, or at the top). */
  progress: number | null;
  progressText: string;
  /** What one use deals or heals now, before resistances. */
  output: { min: number; max: number; label: string; color: string; heal: boolean } | null;
  /** What the skill does, in sentences, and what its effect on a unit does. */
  description: string[];
  stats: Array<{ label: string; value: string }>;
  power: {
    total: number;
    fromLevel: number;
    fromClass: number;
    classLevel: number;
    cls: string;
  } | null;
  next: string | null;
  needs: string[];
  warn?: string;
  note?: string;
}

const KIND_LABEL: Record<SkillInfo['kind'], string> = {
  damage: 'Attack',
  heal: 'Healing',
  status: 'Effect',
  summon: 'Summon',
};

/** The card of a skill for one hero, built like an item card: head, level bar, numbers, power, requirements. */
export function skillCard(
  s: SkillInfo,
  m: MemberInfo,
  opts: { note?: string; warn?: string } = {},
): SkillCardData {
  const known = m.skills.includes(s.id);
  const lv = m.skillLevels[s.id];
  const tree = classLevel(m, s);
  const stats: Array<{ label: string; value: string }> = [];
  if (s.passive) {
    stats.push({ label: 'Type', value: 'Passive, always on' });
  } else {
    stats.push({
      label: 'Type',
      value: s.damageType ? `${KIND_LABEL[s.kind]} · ${cap(s.damageType)}` : KIND_LABEL[s.kind],
    });
    stats.push({
      label: 'Range',
      value: s.range <= 1 ? (s.side === 'self' ? 'Self' : 'Melee') : `${s.range} tiles`,
    });
    if (s.manaCost) stats.push({ label: 'Mana', value: String(s.manaCost) });
    if (s.cooldown) {
      stats.push({
        label: 'Cooldown',
        value: `skips ${s.cooldown} turn${s.cooldown === 1 ? '' : 's'}`,
      });
    }
    if (s.radius) stats.push({ label: 'Area', value: 'Hits around the target' });
    if (s.retreat) stats.push({ label: 'Movement', value: `Steps back ${s.retreat}` });
    if (s.free) stats.push({ label: 'Action', value: 'Free' });
    if (s.weapons) stats.push({ label: 'Needs', value: s.weapons.map(cap).join(' or ') });
  }
  const max = lv && lv.level >= MAX_SKILL_LEVEL;
  const next = known && lv && !max;
  const missing = m.locked.find((l) => l.skill === s.id)?.missing;
  return {
    name: s.name,
    initials: initials(s.name),
    color: (s.damageType && DAMAGE_COLORS[s.damageType as keyof typeof DAMAGE_COLORS]) || '#c9a84a',
    passive: !!s.passive,
    sub: `${cap(s.home)} skill`,
    levelText: known && lv ? `Level ${lv.level} of ${MAX_SKILL_LEVEL}` : 'Not learned yet',
    progress: next && lv && lv.next ? Math.min(1, lv.xp / lv.next) : null,
    progressText:
      next && lv && lv.next
        ? `${lv.xp} / ${lv.next} ${s.measure === 'uses' ? 'uses' : s.measure === 'healing' ? 'healed' : 'damage'}`
        : '',
    output: outputOf(s, m),
    description: describeSkill(s),
    stats,
    power:
      known && lv
        ? {
            total: powerPct(lv.level, tree),
            fromLevel: Math.max(0, lv.level - 1) * SKILL_LEVEL_POWER_PCT,
            fromClass: tree * CLASS_POINT_POWER_PCT,
            classLevel: tree,
            cls: cap(s.home),
          }
        : null,
    next: max
      ? 'Maximum level reached.'
      : known
        ? `Next level: +${SKILL_LEVEL_POWER_PCT}% power. It grows with ${MEASURE[s.measure]}.`
        : null,
    needs: known ? [] : missing ? missing.split(', ') : s.needs,
    warn: opts.warn,
    note: opts.note,
  };
}

/** The card as the `data-card` attribute of the element that shows it. */
const STAT_TEXT: Record<string, { name: string; unit: string }> = {
  damage: { name: 'damage dealt', unit: '%' },
  accuracy: { name: 'accuracy', unit: '%' },
  evasion: { name: 'evasion (harder to hit)', unit: '%' },
  speed: { name: 'initiative', unit: '' },
  move: { name: 'movement', unit: ' tiles' },
};

/** What the status a skill gives does, in a sentence ("+25% damage dealt for 3 rounds"). */
export function statusText(s: Pick<SkillInfo, 'status' | 'side'>): string | null {
  const st = s.status;
  if (!st) return null;
  const rounds = `${st.duration} round${st.duration === 1 ? '' : 's'}`;
  const who =
    s.side === 'self' ? 'You get' : s.side === 'ally' ? 'The ally gets' : 'The target gets';
  if (st.kind === 'mod' && st.stat && st.amount !== undefined) {
    const t = STAT_TEXT[st.stat] ?? { name: st.stat, unit: '' };
    const sign = st.amount > 0 ? '+' : '';
    return `${who} ${sign}${st.amount}${t.unit} ${t.name} for ${rounds}.`;
  }
  if (st.kind === 'dot' && st.damageType) {
    return `${statusInfo(st.id).name}: ${cap(st.damageType)} damage at the end of every round for ${rounds}.`;
  }
  if (st.kind === 'hot')
    return `${statusInfo(st.id).name}: heals at the end of every round for ${rounds}.`;
  return `${statusInfo(st.id).name} for ${rounds}: ${statusInfo(st.id).effect}`;
}

/** What a skill does, in sentences. */
export function describeSkill(s: SkillInfo): string[] {
  const out: string[] = [];
  if (s.passive) {
    return [
      ...(s.notes ?? []),
      `Always on and takes no slot. It levels up by ${MEASURE[s.measure]}.`,
    ];
  }
  const area = s.radius ? `the target and every unit within ${s.radius} tiles` : null;
  if (s.kind === 'damage') {
    const how = s.source === 'weapon' ? 'with your weapon' : 'with magic';
    out.push(
      area
        ? `Hits ${area} ${how}.`
        : `Hits one enemy ${how}${s.range > 1 ? ` up to ${s.range} tiles away` : ''}.`,
    );
  } else if (s.kind === 'heal') {
    out.push(s.side === 'self' ? 'Heals you.' : 'Heals an ally.');
  } else if (s.kind === 'summon') {
    out.push('Calls up an ally that fights beside the party.');
  }
  if (s.ricochet)
    out.push(`The arrow bounces to up to ${s.ricochet} more enemies, weaker each time.`);
  if (s.teleport) out.push('You appear beside the target first.');
  if (s.dash) out.push(`Gives ${s.dash} more tiles of movement this turn.`);
  if (s.push) out.push(`Pushes each target back ${s.push} tile${s.push === 1 ? '' : 's'}.`);
  if (s.retreat) out.push(`Then you step back ${s.retreat} tile${s.retreat === 1 ? '' : 's'}.`);
  out.push(...(s.notes ?? []));
  const status = statusText(s);
  if (status) {
    out.push(
      s.statusChance !== undefined && s.statusChance < 100
        ? `${s.statusChance}% chance: ${status}`
        : status,
    );
  }
  return out;
}

/** What one use deals or heals for this hero now, for the card. */
function outputOf(s: SkillInfo, m: MemberInfo): SkillCardData['output'] {
  const o = m.skillOutput?.[s.id];
  if (!o) return null;
  const type = o.type as keyof typeof DAMAGE_COLORS | null;
  return {
    min: o.min,
    max: o.max,
    heal: o.heal,
    label: o.heal ? 'healing' : type ? `${cap(type)} damage` : 'damage',
    color: type ? DAMAGE_COLORS[type] : '#7ad14a',
  };
}

export const cardAttr = (
  s: SkillInfo,
  m: MemberInfo,
  opts: { note?: string; warn?: string } = {},
): string => JSON.stringify(skillCard(s, m, opts));

/** The card of the weapon attack for one hero: the weapon in hand, its damage, range and hands. */
export function weaponAttackCard(m: MemberInfo): SkillCardData {
  const item = m.equipment.weapon;
  const w = m.combat.weapon;
  const type = w?.type.toLowerCase() as keyof typeof DAMAGE_COLORS | undefined;
  const flat = m.combat.gains.physical;
  const stats: Array<{ label: string; value: string }> = [
    { label: 'Type', value: w ? `Attack · ${cap(w.type.toLowerCase())}` : 'Attack · Physical' },
    { label: 'Range', value: item?.kind === 'bow' ? 'Ranged' : 'Melee' },
    { label: 'Mana', value: 'None' },
  ];
  if (item?.kind) stats.push({ label: 'Weapon', value: cap(item.kind) });
  if (item?.hands)
    stats.push({ label: 'Hands', value: item.hands === 2 ? 'Two-handed' : 'One-handed' });
  return {
    name: 'Weapon attack',
    initials: '⚔',
    color: (type && DAMAGE_COLORS[type]) || '#c9a84a',
    passive: false,
    sub: item ? item.name : 'Bare hands',
    levelText: 'Always available',
    progress: null,
    progressText: '',
    output: w
      ? {
          min: w.min + flat,
          max: w.max + flat,
          label: `${cap(w.type.toLowerCase())} damage`,
          color: (type && DAMAGE_COLORS[type]) || '#c9a84a',
          heal: false,
        }
      : null,
    description: [
      item
        ? `Hits one enemy with your ${item.name}.`
        : 'No weapon in hand: hits one enemy with bare hands.',
    ],
    stats,
    power: null,
    next: null,
    needs: [],
  };
}
