import type { CaravanKindName, PetInfo } from '@game/shared';

/** The four slots of the caravan, in the order they are shown. */
export const CARAVAN_SLOTS: Array<{ kind: CaravanKindName; label: string; hint: string }> = [
  { kind: 'mount', label: 'Mount', hint: 'Faster travel on the world map' },
  { kind: 'pet', label: 'Carrier', hint: 'Sells and buys in the nearest city for you' },
  { kind: 'bag', label: 'Bag', hint: 'More slots in the shared bag' },
  { kind: 'tent', label: 'Tent', hint: 'Faster recovery when resting' },
];

/**
 * Where the picture of a caravan slot may be, best first: the sprite of the worn tier, the lower
 * tiers down to 1, then the plain sprite of the kind (`/sprites/caravan/mount_3.png`, ...,
 * `/sprites/caravan/mount.png`). An empty slot only tries the plain sprite.
 */
export function caravanSprites(kind: CaravanKindName, tier: number): string[] {
  const out: string[] = [];
  for (let t = Math.min(5, Math.floor(tier)); t >= 1; t--) {
    out.push(`/sprites/caravan/${kind}_${t}.png`);
  }
  out.push(`/sprites/caravan/${kind}.png`);
  return out;
}

/** The pet is out or holds goods: it cannot be taken off or swapped. */
export const petBusy = (pet: Pick<PetInfo, 'trip' | 'waiting'>): boolean =>
  !!pet.trip || pet.waiting.length > 0;

/** "3 min 5 s" or "12 s" until `at` (ms since epoch). */
export function timeLeft(at: number, now: number): string {
  const s = Math.max(0, Math.round((at - now) / 1000));
  return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`;
}

/** One line on what the pet is doing, or '' when it is home and holds nothing. */
export function petStatus(pet: Pick<PetInfo, 'trip' | 'waiting'>, now: number): string {
  const parts: string[] = [];
  if (pet.trip) {
    parts.push(
      pet.trip.phase === 'out'
        ? `Out to ${pet.trip.city}, back in ${timeLeft(pet.trip.endsAt, now)}`
        : `Back from ${pet.trip.city} in ${timeLeft(pet.trip.endsAt, now)}`,
    );
  }
  if (pet.waiting.length) {
    parts.push(
      `Holding ${pet.waiting.length} good${pet.waiting.length === 1 ? '' : 's'} for the bag`,
    );
  }
  return parts.join(' · ');
}
