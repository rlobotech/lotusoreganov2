import { describe, expect, it } from 'vitest';
import { caravanSprites, petBusy, petStatus } from '../src/lib/inventory/caravanView.ts';
import { canDrop, decodeTarget, encodeTarget, samePlace } from '../src/lib/inventory/itemUi.ts';

const mount = { caravan: { kind: 'mount' as const, tier: 2 } };

describe('the caravan view', () => {
  it('tries the sprite of the tier, then lower tiers, then the plain one', () => {
    expect(caravanSprites('mount', 3)).toEqual([
      '/sprites/caravan/mount_3.png',
      '/sprites/caravan/mount_2.png',
      '/sprites/caravan/mount_1.png',
      '/sprites/caravan/mount.png',
    ]);
    expect(caravanSprites('tent', 0)).toEqual(['/sprites/caravan/tent.png']);
  });

  it('an accessory drops only on its own slot, and leaves the caravan only for the shared bag', () => {
    expect(canDrop(mount, { kind: 'caravan', slot: 'mount' })).toBe(true);
    expect(canDrop(mount, { kind: 'caravan', slot: 'tent' })).toBe(false);
    expect(canDrop({ slot: 'head' }, { kind: 'caravan', slot: 'mount' })).toBe(false);
    const from = { kind: 'caravan' as const, slot: 'mount' as const };
    expect(canDrop(mount, { kind: 'bag' }, from)).toBe(true);
    expect(canDrop(mount, { kind: 'personal', memberId: 'm1' }, from)).toBe(false);
    expect(samePlace(from, { kind: 'caravan', slot: 'mount' })).toBe(true);
  });

  it('a caravan drop target survives the data-drop attribute', () => {
    const t = { kind: 'caravan' as const, slot: 'pet' as const };
    expect(decodeTarget(encodeTarget(t))).toEqual(t);
  });

  it('says what the pet is doing', () => {
    const now = 1_000_000;
    const trip = { phase: 'out' as const, city: 'Silverford', endsAt: now + 125_000 };
    expect(petStatus({ trip, waiting: [] } as never, now)).toBe(
      'Out to Silverford, back in 2 min 5 s',
    );
    expect(petStatus({ trip: null, waiting: [{}, {}] } as never, now)).toBe(
      'Holding 2 goods for the bag',
    );
    expect(petBusy({ trip: null, waiting: [] } as never)).toBe(false);
  });
});
