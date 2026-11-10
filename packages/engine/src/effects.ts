import type { ItemEffect, StatusDef } from './types.ts';

/** The status an effect puts on someone (the target of an on-hit effect, the wearer for an opening). */
export function effectStatus(e: Extract<ItemEffect, { kind: 'on_hit' | 'opening' }>): StatusDef {
  if (e.kind === 'on_hit') {
    switch (e.status) {
      case 'burn':
        return { id: 'burn', kind: 'dot', duration: 3, power: e.power, damageType: 'fire' };
      case 'poison':
        return { id: 'poison', kind: 'dot', duration: 3, power: e.power, damageType: 'poison' };
      case 'bleed':
        return { id: 'bleed', kind: 'dot', duration: 3, power: e.power, damageType: 'blood' };
      case 'chill':
        return { id: 'chill', kind: 'mod', duration: 2, stat: 'speed', amount: -4 };
      case 'stun':
        return { id: 'stun', kind: 'stun', duration: 1 };
    }
  }
  switch (e.status) {
    case 'might':
      return { id: 'might', kind: 'mod', duration: e.rounds, stat: 'damage', amount: e.amount };
    case 'haste':
      return { id: 'haste', kind: 'mod', duration: e.rounds, stat: 'speed', amount: e.amount };
    case 'evasive':
      return { id: 'evasive', kind: 'mod', duration: e.rounds, stat: 'evasion', amount: e.amount };
    case 'regen':
      return { id: 'regen', kind: 'hot', duration: e.rounds, power: e.amount };
  }
}
