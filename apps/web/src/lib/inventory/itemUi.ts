import type {
  CaravanKindName,
  DamageRange,
  DamageTypeName,
  GearInfo,
  ItemEffectInfo,
  ItemInfo,
  SlotName,
} from '@game/shared';
import { ATTRS } from '../labels.ts';

/** Where an item can be dropped: the places of the `move` endpoint of the API, and a hero who reads a book. */
export type DropTarget =
  | { kind: 'bag' }
  | { kind: 'personal'; memberId: string }
  | { kind: 'equip'; memberId: string; slot?: SlotName }
  /** A class book dropped on a hero: that hero reads it. */
  | { kind: 'read'; memberId: string }
  /** A caravan accessory dropped on its slot of the caravan. */
  | { kind: 'caravan'; slot: CaravanKindName };

/** Where an item currently is (an equip place always knows its slot). */
export type ItemPlace =
  | { kind: 'bag' }
  | { kind: 'personal'; memberId: string }
  | { kind: 'equip'; memberId: string; slot: SlotName }
  | { kind: 'caravan'; slot: CaravanKindName };

export const RARITY_COLORS: Record<ItemInfo['rarity'], string> = {
  common: '#8a8494',
  uncommon: '#5ab85a',
  rare: '#4a8ae0',
  epic: '#b070f0',
};

/** One letter per slot for the placeholder icons, until the real item sprites exist. */
export const SLOT_GLYPHS: Record<SlotName, string> = {
  weapon: 'W',
  offhand: 'O',
  head: 'H',
  body: 'B',
  feet: 'F',
  ring: 'R',
  charm: 'C',
};

/** "Rusty Sword" -> "rusty-sword". */
export function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Where the 32x32 sprite of an item lives. A missing file falls back to the placeholder. */
export function spriteUrl(item: Pick<ItemInfo, 'name'>): string {
  return `/sprites/items/${slug(item.name)}.png`;
}

/** The items worn in the slots an item would take (a weapon: the weapon and the off hand). */
export function wornInSameSlot(
  item: Pick<ItemInfo, 'slot'>,
  equipment: Partial<Record<SlotName, ItemInfo>>,
): ItemInfo[] {
  if (!item.slot) return [];
  const slots: SlotName[] = item.slot === 'weapon' ? ['weapon', 'offhand'] : [item.slot];
  return slots.flatMap((s) => (equipment[s] ? [equipment[s]!] : []));
}

const KIND_LABELS: Record<NonNullable<ItemInfo['kind']>, string> = {
  sword: 'Sword',
  dagger: 'Dagger',
  axe: 'Axe',
  mace: 'Mace',
  hammer: 'Hammer',
  staff: 'Staff',
  bow: 'Bow',
};
const SLOT_PIECES: Record<SlotName, string> = {
  weapon: 'Weapon',
  offhand: 'Off-hand',
  head: 'Head Armor',
  body: 'Body Armor',
  feet: 'Foot Armor',
  ring: 'Ring',
  charm: 'Charm',
};

/** "Two Handed Axe", "Body Armor", "Skill Book"... */
export function pieceType(item: ItemInfo): string {
  if (item.teachesClass) return 'Skill Book';
  if (item.caravan) return `Caravan ${item.caravan.kind}`.replace(/^./, (c) => c.toUpperCase());
  if (item.kind) {
    return `${item.hands === 2 ? 'Two Handed ' : item.hands === 1 ? 'One Handed ' : ''}${KIND_LABELS[item.kind]}`;
  }
  return item.slot ? SLOT_PIECES[item.slot] : 'Item';
}

export type DamageGroup = 'Physical' | 'Magical';
const PHYSICAL: DamageTypeName[] = ['piercing', 'smash', 'cut', 'blood'];
export const damageGroup = (t: DamageTypeName): DamageGroup =>
  PHYSICAL.includes(t) ? 'Physical' : 'Magical';

export const DAMAGE_COLORS: Record<DamageTypeName, string> = {
  piercing: '#c9c3b6',
  smash: '#c9a98a',
  cut: '#d7d2c4',
  blood: '#d05a5a',
  fire: '#f08a3a',
  water: '#5ab0f0',
  electric: '#f0d84a',
  air: '#bfe3ee',
  earth: '#a88a5a',
  poison: '#7ad14a',
  dark: '#9a6ad0',
  light: '#f5ecb0',
};

/** Can this item be dropped on that target? (Bags take anything, slots only their own kind.) */
export function canDrop(
  item: Pick<ItemInfo, 'slot'> & Partial<Pick<ItemInfo, 'hands' | 'teachesClass' | 'caravan'>>,
  target: DropTarget,
  from?: ItemPlace,
): boolean {
  // An accessory of the caravan only goes back to the shared bag.
  if (from?.kind === 'caravan') return target.kind === 'bag';
  if (target.kind === 'caravan') return item.caravan?.kind === target.slot;
  if (target.kind === 'read') return !!item.teachesClass;
  if (target.kind !== 'equip') return true;
  if (!item.slot) return false;
  // A one-handed weapon may also go in the off hand (dual wielding).
  if (target.slot === 'offhand' && item.slot === 'weapon' && item.hands === 1) return true;
  return target.slot === undefined || target.slot === item.slot;
}

/** Can two worn weapons trade hands? Both must be one-handed weapons (a shield or a two-hander cannot). */
export function canSwapHands(
  a: (Pick<ItemInfo, 'slot'> & Partial<Pick<ItemInfo, 'hands'>>) | undefined,
  b: (Pick<ItemInfo, 'slot'> & Partial<Pick<ItemInfo, 'hands'>>) | undefined,
): boolean {
  return !!a && !!b && a.slot === 'weapon' && b.slot === 'weapon' && a.hands === 1 && b.hands === 1;
}

/** Is dropping the item where it already is? Such drops do nothing. */
export function samePlace(from: ItemPlace, to: DropTarget): boolean {
  if (from.kind === 'bag') return to.kind === 'bag';
  if (from.kind === 'caravan') return to.kind === 'caravan' && to.slot === from.slot;
  if (from.kind === 'personal') return to.kind === 'personal' && to.memberId === from.memberId;
  return to.kind === 'equip' && to.memberId === from.memberId;
}

export function encodeTarget(t: DropTarget): string {
  return JSON.stringify(t);
}

/** Reads a `data-drop` attribute back; anything unexpected is not a target. */
export function decodeTarget(raw: string | null | undefined): DropTarget | null {
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as DropTarget;
    if (t.kind === 'bag') return t;
    if (t.kind === 'caravan' && typeof t.slot === 'string') return t;
    if (
      (t.kind === 'personal' || t.kind === 'equip' || t.kind === 'read') &&
      typeof t.memberId === 'string'
    ) {
      return t;
    }
  } catch {
    /* not ours */
  }
  return null;
}

/** Whole-pixel icon size that fits `room` pixels, in multiples of the 32px sprite where possible. */
export function iconSize(room: number): number {
  if (room >= 64) return 64;
  if (room >= 48) return 48;
  if (room >= 32) return 32;
  return Math.max(16, Math.floor(room / 8) * 8);
}

export const DAMAGE_LABELS: Record<DamageTypeName, string> = {
  piercing: 'Piercing',
  smash: 'Smash',
  cut: 'Cut',
  blood: 'Blood',
  fire: 'Fire',
  water: 'Water',
  electric: 'Electric',
  air: 'Air',
  earth: 'Earth',
  poison: 'Poison',
  dark: 'Dark',
  light: 'Light',
};

export const DAMAGE_TYPE_ORDER = Object.keys(DAMAGE_LABELS) as DamageTypeName[];

const range = (d: DamageRange) => `${d.min}-${d.max} ${DAMAGE_LABELS[d.type].toLowerCase()}`;

/** The combat lines of an item: weapon damage, extra damage, resistances and requirements. */
export function gearLines(g: GearInfo): string[] {
  const out: string[] = [];
  if (g.weapon) {
    const hands = g.hands === 2 ? 'two-handed' : 'one-handed';
    out.push(`${range(g.weapon)} damage · ${hands}${g.kind ? ` ${g.kind}` : ''}`);
  }
  for (const e of g.extra ?? []) out.push(`+${range(e)} damage`);
  const res = DAMAGE_TYPE_ORDER.filter((t) => g.resist?.[t]).map(
    (t) => `${DAMAGE_LABELS[t]} ${g.resist![t]}`,
  );
  if (res.length) out.push(`Resists ${res.join(', ')}`);
  const need = ATTRS.filter((a) => g.requires?.[a]).map(
    (a) => `${g.requires![a]} ${a.toUpperCase()}`,
  );
  if (need.length) out.push(`Needs ${need.join(', ')}`);
  return out;
}

const ON_HIT: Record<Extract<ItemEffectInfo, { kind: 'on_hit' }>['status'], string> = {
  burn: 'set the target ablaze',
  poison: 'poison the target',
  bleed: 'make the target bleed',
  chill: 'chill the target (it moves and acts slower)',
  stun: 'stun the target for a turn',
};

const OPENING: Record<
  Extract<ItemEffectInfo, { kind: 'opening' }>['status'],
  (n: number) => string
> = {
  might: (n) => `+${n}% damage`,
  haste: (n) => `+${n} speed`,
  evasive: (n) => `+${n}% evasion`,
  regen: () => 'regeneration',
};

/** What a special effect of gear does, as a sentence for the item card. */
export function effectText(e: ItemEffectInfo): string {
  switch (e.kind) {
    case 'on_hit':
      return `${e.chance}% chance on hit to ${ON_HIT[e.status]}.`;
    case 'steal':
      return e.resource === 'hp'
        ? `Heals you for ${e.pct}% of the damage your weapon deals.`
        : `Restores mana equal to ${e.pct}% of the damage your weapon deals.`;
    case 'thorns':
      return `Sends back ${e.pct}% of the damage taken from attackers next to you (it never kills).`;
    case 'opening':
      return `Start every fight with ${OPENING[e.status](e.amount)} for ${e.rounds} rounds.`;
  }
}
