import {
  CLASS_POINT_POWER_PCT,
  LEVELS_PER_ROW,
  MAX_SKILL_LEVEL,
  SKILL_LEVEL_POWER_PCT,
  SKILL_SLOT_LEVELS,
  type MemberInfo,
  type SkillInfo,
} from '@game/shared';
import { cap } from '../labels.ts';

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
