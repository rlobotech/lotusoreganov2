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
import { cap } from '../labels.ts';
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
  foot: string;
  footRight: string;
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
    if (s.cooldown) stats.push({ label: 'Cooldown', value: `${s.cooldown} rounds` });
    if (s.radius) stats.push({ label: 'Area', value: 'Hits around the target' });
    if (s.retreat) stats.push({ label: 'Movement', value: `Steps back ${s.retreat}` });
    if (s.free) stats.push({ label: 'Action', value: 'Free' });
    if (s.status) {
      stats.push({
        label: 'Effect',
        value: `${cap(s.status.id.replace('_', ' '))}, ${s.status.duration} rounds`,
      });
    }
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
    foot: `${cap(s.home)} · row ${s.row}`,
    footRight: `class level ${(s.row - 1) * LEVELS_PER_ROW}`,
  };
}

/** The card as the `data-card` attribute of the element that shows it. */
export const cardAttr = (
  s: SkillInfo,
  m: MemberInfo,
  opts: { note?: string; warn?: string } = {},
): string => JSON.stringify(skillCard(s, m, opts));
