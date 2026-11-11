import {
  MAX_ATTRIBUTE,
  type AttrName,
  type DamageTypeName,
  type ItemInfo,
  type MemberInfo,
} from '@game/shared';
import { ATTR_LABELS } from '../labels.ts';

/**
 * The text of the hover cards in the Attributes tab. Each is a few lines: the first is the title,
 * the others explain where the number comes from and what it does.
 */

type Kind = NonNullable<ItemInfo['kind']>;

/** The attribute that makes a weapon kind hit harder. */
export function weaponAttribute(kind: Kind | undefined): AttrName | null {
  if (!kind) return null;
  if (kind === 'sword' || kind === 'axe' || kind === 'mace' || kind === 'hammer') return 'str';
  if (kind === 'dagger' || kind === 'bow') return 'dex';
  return 'int';
}

const join = (lines: Array<string | false | undefined | null>) =>
  lines.filter((l): l is string => !!l).join('\n');
const plus = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const lower = (s: string) => s.toLowerCase();

export function healthTip(m: MemberInfo): string {
  const vit = m.attributes.total.vit;
  const base = 100 + m.combat.gains.health;
  return join([
    'Health',
    `${m.alive ? m.hp : 0} of ${m.maxHp} right now`,
    `Base: 100 + ${m.combat.gains.health} from levels (20 per level above 1) = ${base}`,
    `Vitality ${vit}: +${vit}% health`,
    `${base} x ${(1 + vit / 100).toFixed(2)} = ${m.maxHp}`,
  ]);
}

export function manaTip(m: MemberInfo): string {
  const gear = m.maxMana - 100;
  return join([
    'Mana',
    `${m.mana} of ${m.maxMana} right now`,
    `Base 100 for every hero${gear > 0 ? `, +${gear} from gear` : ''}; it does not grow with level`,
    `Regenerates ${m.derived.manaRegen} at the end of every round`,
    `(0.5% of max mana per point of Energy)`,
  ]);
}

export function weaponTip(
  m: MemberInfo,
  hand: 'weapon' | 'offhand',
  typeLabel: (t: DamageTypeName) => string,
): string {
  const range = hand === 'weapon' ? m.combat.weapon : m.combat.offWeapon;
  const item = m.equipment[hand];
  const title = hand === 'weapon' ? 'Main hand' : 'Off hand';
  if (!range) {
    return join([title, 'Nothing that deals weapon damage is held here.']);
  }
  const attr = weaponAttribute(item?.kind);
  const flat = m.combat.gains.physical;
  const bonus = attr ? m.attributes.total[attr] : 0;
  return join([
    `${title}${item ? `: ${item.name}` : ''}`,
    `Weapon damage ${range.min}-${range.max} ${lower(typeLabel(range.type))}`,
    `+ ${flat} from levels (1 per level above 1) = ${range.min + flat}-${range.max + flat}`,
    attr && `${ATTR_LABELS[attr]} ${bonus}: +${bonus}% on top`,
    hand === 'offhand' && 'The off-hand strike does 70% of a full hit.',
  ]);
}

export function extraTip(
  e: { type: DamageTypeName; min: number; max: number },
  typeLabel: (t: DamageTypeName) => string,
): string {
  return join([
    'Extra damage',
    `+${e.min}-${e.max} ${lower(typeLabel(e.type))} added to every weapon hit`,
    'Rolled and resisted on its own.',
  ]);
}

export function attributeTip(m: MemberInfo, k: AttrName): string {
  const { base, alloc, gear, total } = m.attributes;
  const parts = [`${base[k]} base`];
  if (alloc[k]) parts.push(`${alloc[k]} points`);
  if (gear[k]) parts.push(`${gear[k]} gear`);
  const lines: Array<string | false> = [
    `${ATTR_LABELS[k]} ${total[k]}`,
    `${parts.join(' + ')} = ${total[k]}`,
  ];
  switch (k) {
    case 'str':
      lines.push(
        `+${total.str}% damage with sword, axe, mace and hammer`,
        `Levels add +${m.combat.gains.physical} physical damage to each weapon hit (flat)`,
      );
      break;
    case 'dex':
      lines.push(
        `+${total.dex}% damage with bow and dagger`,
        `Levels add +${m.combat.gains.physical} physical damage to each weapon hit (flat)`,
      );
      break;
    case 'int':
      lines.push(
        `+${total.int}% damage of spells, a staff's attack and healing`,
        `Levels add +${m.combat.gains.magical} magical damage to each spell (flat)`,
      );
      break;
    case 'vit':
      lines.push(
        `+${total.vit}% health`,
        `Levels add +${m.combat.gains.health} health (20 per level above 1)`,
      );
      break;
    case 'energy':
      lines.push(`${total.energy / 2}% of max mana back every round (${m.derived.manaRegen} mana)`);
      break;
  }
  lines.push(`Points you place can take it up to ${MAX_ATTRIBUTE}.`);
  return join(lines);
}

export function plusTip(m: MemberInfo, k: AttrName): string {
  if (!m.mine) return join(['Another player’s hero', 'Only its player can place points.']);
  if (m.points < 1) return join(['No points to spend', 'Every level gives 1 point.']);
  if (m.attributes.base[k] + m.attributes.alloc[k] >= MAX_ATTRIBUTE) {
    return join([
      `${ATTR_LABELS[k]} is at the maximum`,
      `Points can take an attribute up to ${MAX_ATTRIBUTE}.`,
    ]);
  }
  return join([
    `Spend a point on ${ATTR_LABELS[k]}`,
    `${m.points} point${m.points === 1 ? '' : 's'} left`,
  ]);
}

export function pointsTip(m: MemberInfo): string {
  return m.mine
    ? join(['Unspent points', `${m.points} to place. Every level gives 1 point.`])
    : join(['Look only', 'This hero belongs to another player.']);
}

export function combatTip(
  m: MemberInfo,
  row: 'evasion' | 'crit' | 'initiative' | 'move' | 'accuracy' | 'regen',
): string {
  const d = m.derived;
  switch (row) {
    case 'evasion':
      return join([
        'Evasion',
        `${d.evasion}% chance that an attack misses this hero`,
        `5% for every hero${d.evasion > 5 ? `, +${d.evasion - 5} from gear` : ''}`,
        'Enemies hit with 100% minus this (never below 5%).',
      ]);
    case 'crit':
      return join([
        'Critical chance',
        `${d.crit}% chance for a hit to deal 1.5 times damage`,
        `5% for every hero${d.crit > 5 ? `, +${Math.round((d.crit - 5) * 10) / 10} from gear` : ''}`,
      ]);
    case 'initiative':
      return join([
        'Initiative',
        'Heroes and enemies with a higher number act first in a round',
        `10 for every hero${d.speed > 10 ? `, +${d.speed - 10} from gear` : ''}`,
      ]);
    case 'move':
      return join([
        'Move',
        `${d.move} tiles per turn`,
        `3 for every hero${d.move > 3 ? `, +${d.move - 3} from gear` : ''}`,
      ]);
    case 'accuracy':
      return join([
        'Accuracy bonus',
        `${plus(d.accuracy)}% added to the chance to hit`,
        '0 for every hero; only gear and skills raise it.',
      ]);
    case 'regen':
      return join([
        'Mana per round',
        `${d.manaRegen} mana back at the end of every round`,
        `Energy ${m.attributes.total.energy} x 0.5% of ${m.maxMana} max mana`,
      ]);
  }
}

export function classSkillTip(s: { name: string; level: number; max: number }): string {
  return join([
    `${s.name} class skills`,
    `Level ${s.level} of ${s.max}`,
    'A class tree grows as its skills are used. The skills are in the Spellbook tab.',
  ]);
}

export function resistTip(label: string, r: { points: number; pct: number } | undefined): string {
  if (!r) {
    return join([`${label} resistance`, '0%', 'No worn armor protects against it.']);
  }
  return join([
    `${label} resistance`,
    `${r.pct}% less ${lower(label)} damage taken`,
    `${r.points} resistance points from worn armor`,
    'The same points are worth less at higher levels.',
  ]);
}

export const SECTION_TIPS = {
  main: 'Main\nHealth, mana and what the weapons deal.\nHover any line for how it is worked out.',
  attributes:
    'Attributes\nEvery hero starts at 10 in each, and each level gives 1 point to place.\nHover an attribute for what it gives.',
  combat: 'Combat\nThe numbers that decide hits, order and movement.',
  classSkills: 'Class skills\nHow far each class tree has grown for this hero.',
  resistances: 'Resistances\nHow much damage of each type worn armor takes off.',
  physical: 'Physical damage types',
  magical: 'Magical damage types',
  auto: 'Spend new points automatically\nEach new point goes to the attributes of the hero’s class, in its usual order.',
  reset: 'Reset spent points\nTakes every placed point back so you can place them again.',
} as const;
