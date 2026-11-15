import { type AttrMap, type AttrName, type ItemInfo, type SlotName } from '@game/shared';

export const ATTRS: AttrName[] = ['str', 'dex', 'int', 'vit', 'energy'];
export const ATTR_LABELS: Record<AttrName, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  int: 'Intelligence',
  vit: 'Vitality',
  energy: 'Energy',
};
export const ATTR_HINTS: Record<AttrName, string> = {
  str: 'Damage with sword, axe, mace and hammer',
  dex: 'Damage with bow and dagger',
  int: 'Damage of spells, staffs and healing',
  vit: 'Health',
  energy: 'Mana regenerated every round',
};

/** What an attribute total is worth right now, in words ("+23% damage with sword, axe, mace and hammer"). */
export function attrEffect(k: AttrName, total: number): string {
  switch (k) {
    case 'str':
      return `+${total}% damage: sword, axe, mace, hammer`;
    case 'dex':
      return `+${total}% damage: bow, dagger`;
    case 'int':
      return `+${total}% damage: spells, staff, healing`;
    case 'vit':
      return `+${total}% health`;
    case 'energy':
      return `${total / 2}% of max mana back each round`;
  }
}

export const SLOTS: SlotName[] = ['weapon', 'offhand', 'head', 'body', 'feet', 'ring', 'charm'];
export const SLOT_LABELS: Record<SlotName, string> = {
  weapon: 'Weapon',
  offhand: 'Off-hand',
  head: 'Head',
  body: 'Body',
  feet: 'Feet',
  ring: 'Ring',
  charm: 'Charm',
};

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "+3 STR, +1 DEX" */
export function fmtBonuses(b: Partial<AttrMap> | undefined): string {
  if (!b) return '';
  return ATTRS.filter((k) => b[k])
    .map((k) => `+${b[k]} ${k.toUpperCase()}`)
    .join(', ');
}

/** What a status is called, what it does, and the small symbol that stands for it. `bad` ones are drawn red. */
export const STATUS_INFO: Record<
  string,
  { name: string; effect: string; glyph: string; bad?: boolean }
> = {
  poison: {
    name: 'Poison',
    effect: 'Takes poison damage at the end of every round.',
    glyph: '☠',
    bad: true,
  },
  bleed: {
    name: 'Bleed',
    effect: 'Takes blood damage at the end of every round.',
    glyph: '❦',
    bad: true,
  },
  burn: {
    name: 'Burn',
    effect: 'Takes fire damage at the end of every round.',
    glyph: '♨',
    bad: true,
  },
  chill: {
    name: 'Chill',
    effect: 'Slowed: speed is lowered for a couple of rounds.',
    glyph: '❄',
    bad: true,
  },
  stun: { name: 'Stun', effect: 'Loses its next turn.', glyph: '✦', bad: true },
  regen: { name: 'Regeneration', effect: 'Heals a little at the end of every round.', glyph: '✚' },
  stealth: {
    name: 'Stealth',
    effect:
      'Hidden: enemies cannot target it. Its next damaging skill breaks the hiding and hits harder (an ambush).',
    glyph: '◌',
  },
  trample: {
    name: 'Trample',
    effect: 'Walks through units in its way and pushes them aside.',
    glyph: '⇉',
  },
  immobile: {
    name: 'Immobile',
    effect: 'Cannot be pushed, pulled or trampled aside. It can still walk and act.',
    glyph: '⚓',
  },
  war_cry: { name: 'War Cry', effect: 'Deals more damage for a few rounds.', glyph: '▲' },
  might: { name: 'Might', effect: 'Deals more damage for a few rounds.', glyph: '▲' },
  haste: {
    name: 'Haste',
    effect: 'Faster: acts earlier in the round for a few rounds.',
    glyph: '»',
  },
  evasive: { name: 'Evasive', effect: 'Harder to hit for a few rounds.', glyph: '◈' },
  defensive_stance: {
    name: 'Defensive Stance',
    effect: 'Much harder to hit for a few rounds.',
    glyph: '◈',
  },
  fortify: { name: 'Fortify', effect: 'Harder to hit for a few rounds.', glyph: '◈' },
  knockdown: { name: 'Knockdown', effect: 'Loses its next turn.', glyph: '⤓', bad: true },
  freeze: {
    name: 'Freeze',
    effect: 'Cannot act. The next hit breaks the ice and does more damage.',
    glyph: '❄',
    bad: true,
  },
  slow: { name: 'Slow', effect: 'Moves fewer tiles.', glyph: '≈', bad: true },
  root: { name: 'Root', effect: 'Cannot move.', glyph: '⌇', bad: true },
  blind: { name: 'Blind', effect: 'Misses much more often.', glyph: '◐', bad: true },
  fear: { name: 'Fear', effect: 'Runs away and does nothing else.', glyph: '!', bad: true },
  silence: { name: 'Silence', effect: 'Cannot cast spells.', glyph: '∅', bad: true },
  taunt: { name: 'Taunt', effect: 'Must attack whoever taunted it.', glyph: '⚑', bad: true },
  wet: { name: 'Wet', effect: 'Lightning stuns it, cold freezes it.', glyph: '≋', bad: true },
  chilled: { name: 'Chilled', effect: 'Water freezes it.', glyph: '❅', bad: true },
  shield: { name: 'Shield', effect: 'Absorbs damage until it breaks.', glyph: '⛨' },
  thorns: { name: 'Thorns', effect: 'Hurts whoever hits it from the next tile.', glyph: '✣' },
  lifesteal: { name: 'Life Steal', effect: 'Heals for part of the damage it deals.', glyph: '♥' },
};

/** The same names for places that only need the name. */
export const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  Object.entries(STATUS_INFO).map(([id, i]) => [id, i.name]),
);

/** Info for any status id, with a sensible fallback for one without an entry. */
export function statusInfo(id: string) {
  return (
    STATUS_INFO[id] ?? {
      name: id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()),
      effect: 'A lasting effect.',
      glyph: id.charAt(0).toUpperCase(),
      bad: false,
    }
  );
}

export function itemLine(i: ItemInfo): string {
  return `${i.name} (L${i.itemLevel}) ${fmtBonuses(i.bonuses)}`.trim();
}
