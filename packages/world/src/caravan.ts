import { createRng } from '@game/engine';
import type { ActionResult } from './actions.ts';
import {
  caravanBagSlots,
  evenShares,
  petBag,
  petSalePrice,
  petSpeed,
  petTier,
} from './caravan-data.ts';
import { rewardItems, doneQuests } from './delivery.ts';
import { payWithShares, splitGold } from './gold.ts';
import { addXp, grantPoints } from './progression.ts';
import { MAX_ACTIVE_QUESTS, newProgress, questAvailability, syncQuestSites } from './quests.ts';
import { cityStock } from './stock.ts';
import { hexDistance } from './hex.ts';
import { addToBag, bagCapacity, itemFromStock, rollDrop } from './loot.ts';
import type {
  CaravanKind,
  Item,
  PartyState,
  PetTrip,
  ShopItem,
  SimConfig,
  SiteDef,
  WorldDef,
} from './types.ts';
import { CARAVAN_KINDS } from './types.ts';

/**
 * The caravan: accessories the whole party shares (mount, carrier pet, bag item, tent) and the
 * pet's trips to the nearest city. Effects of the other three are applied where they matter:
 * `bagCapacity` (bag item), travel time in the sim (mount) and rest time (tent).
 */

const fail = (code: string, error: string): ActionResult => ({ ok: false, code, error });
const OK: ActionResult = { ok: true };

/** Most things the pet can be asked to buy in one trip. */
export const MAX_SHOPPING = 20;

/**
 * How many things the pet may be asked to buy: the room the shared bag will have once the sold
 * items are gone, less the goods already waiting with the pet.
 */
export function petShoppingRoom(
  p: PartyState,
  cfg: Pick<SimConfig, 'bagSize'>,
  soldIds: readonly string[] = [],
): number {
  const sold = p.bag.filter((i) => soldIds.includes(i.id)).length;
  const room = bagCapacity(p, cfg) - (p.bag.length - sold) - (p.pet?.waiting.length ?? 0);
  return Math.max(0, Math.min(MAX_SHOPPING, room));
}

export const petIsOut = (p: Pick<PartyState, 'pet'>): boolean => !!p.pet?.trip;

// ---------- equipping ----------

/** Equips an accessory from the shared bag, swapping with the one worn. */
export function equipCaravan(
  p: PartyState,
  itemId: string,
  cfg: Pick<SimConfig, 'bagSize'>,
): ActionResult {
  const item = p.bag.find((i) => i.id === itemId);
  if (!item) return fail('no_item', 'That item is not in the shared bag');
  if (!item.caravan) return fail('not_caravan', 'That is not a caravan accessory');
  const kind = item.caravan.kind;
  if (kind === 'pet' && (petIsOut(p) || p.pet?.waiting.length)) {
    return fail('pet_out', 'The pet is busy');
  }
  const old = p.caravan?.[kind];
  const remaining = p.bag.filter((i) => i !== item);
  const after = old ? [...remaining, old] : remaining;
  if (kind === 'bag') {
    const cap = (p.bagSize ?? cfg.bagSize) + caravanBagSlots({ caravan: { bag: item } });
    if (after.length > cap) return fail('bag_in_use', 'Free some bag slots first');
  }
  p.bag = after;
  (p.caravan ??= {})[kind] = item;
  return OK;
}

/** Takes an accessory off and puts it in the shared bag. */
export function unequipCaravan(
  p: PartyState,
  kind: CaravanKind,
  cfg: Pick<SimConfig, 'bagSize'>,
): ActionResult {
  if (!CARAVAN_KINDS.includes(kind)) return fail('bad_slot', 'Unknown accessory slot');
  const item = p.caravan?.[kind];
  if (!item) return fail('empty_slot', 'Nothing is equipped there');
  if (kind === 'pet' && (petIsOut(p) || p.pet?.waiting.length)) {
    return fail('pet_out', 'The pet is busy');
  }
  if (p.bag.length + 1 > bagCapacity(p, cfg)) return fail('bag_full', 'The bag is full');
  if (kind === 'bag' && p.bag.length + 1 > (p.bagSize ?? cfg.bagSize)) {
    return fail('bag_in_use', 'Free some bag slots first');
  }
  delete p.caravan![kind];
  p.bag.push(item);
  return OK;
}

// ---------- the pet's trips ----------

/** The nearest city that has a shop. */
export function nearestShopCity(world: WorldDef, from: PartyState['pos']): SiteDef | null {
  let best: SiteDef | null = null;
  let bestDist = Infinity;
  for (const site of Object.values(world.sites)) {
    if (site.kind !== 'city' || !(site.shop?.length || site.stock)) continue;
    const d = hexDistance(from, site);
    if (d < bestDist) {
      best = site;
      bestDist = d;
    }
  }
  return best;
}

export interface PetQuote {
  cityId: string;
  /** The shop the pet shops in: the same as the city's. */
  stock: ShopItem[];
  /** One way, in ticks. */
  ticks: number;
}

export function petQuote(
  p: PartyState,
  world: WorldDef,
  cfg: SimConfig,
  now?: number,
): PetQuote | null {
  const city = nearestShopCity(world, p.pos);
  const tier = petTier(p);
  if (!city || !tier) return null;
  const ticks = Math.max(
    3,
    Math.ceil((hexDistance(p.pos, city) * cfg.travelTicksPerHex) / petSpeed(tier)),
  );
  return { cityId: city.id, stock: cityStock(city, now, p.level), ticks };
}

/**
 * Sends the pet to the nearest city with items to sell and a shopping list (shop stock ids). The
 * sale is shared evenly among all characters, and each player's share can pay for what that player
 * asked for; the rest of the cost comes from the gold the player could spend in the city. Everything
 * is settled now, the goods arrive with the pet.
 */
export function sendPet(
  p: PartyState,
  world: WorldDef,
  cfg: SimConfig,
  itemIds: string[],
  stockIds: string[],
  now: number,
  viewer?: string,
  questIds: string[] = [],
): ActionResult {
  const tier = petTier(p);
  if (!tier) return fail('no_pet', 'The party has no carrier pet');
  if (petIsOut(p)) return fail('pet_out', 'The pet is already out on a trip');
  const quote = petQuote(p, world, cfg, now);
  if (!quote) return fail('no_city', 'There is no city with a shop to send the pet to');

  const ids = new Set(itemIds);
  if (ids.size !== itemIds.length) return fail('no_item', 'An item was chosen twice');
  const items = p.bag.filter((i) => ids.has(i.id));
  if (items.length !== ids.size) return fail('no_item', 'Some items are not in the shared bag');
  if (items.some((i) => i.favorite)) return fail('favorite', 'Favorites cannot be sent');
  if (items.length > petBag(tier))
    return fail('pet_bag_full', `The pet carries ${petBag(tier)} items`);
  if (stockIds.length > MAX_SHOPPING)
    return fail('too_many', `At most ${MAX_SHOPPING} things to buy`);
  const room = petShoppingRoom(p, cfg, itemIds);
  if (stockIds.length > room) {
    return fail('bag_too_small', `The bag has room for ${room} more things`);
  }
  const wanted: ShopItem[] = [];
  for (const id of stockIds) {
    const stock = quote.stock.find((s) => s.id === id);
    if (!stock) return fail('no_stock', 'The shop does not sell that');
    wanted.push(stock);
  }
  // Quests from the board of the city it goes to.
  if (new Set(questIds).size !== questIds.length)
    return fail('quest_twice', 'A quest was chosen twice');
  for (const id of questIds) {
    const def = world.quests[id];
    if (!def) return fail('no_quest', 'No such quest');
    if (def.giver !== quote.cityId) {
      return fail(
        'wrong_city',
        `That quest is given in ${world.sites[def.giver]?.name ?? def.giver}`,
      );
    }
    const a = questAvailability(p, world, def);
    if (a.status !== 'available') return fail('quest_locked', a.reason ?? 'Not available');
  }
  if (p.quests.active.length + questIds.length > MAX_ACTIVE_QUESTS) {
    return fail('too_many_quests', `At most ${MAX_ACTIVE_QUESTS} quests at a time`);
  }
  const handsIn = doneQuests(p, world).length > 0;
  if (items.length === 0 && wanted.length === 0 && questIds.length === 0 && !handsIn) {
    return fail('nothing', 'Nothing to sell, buy, take or hand in');
  }

  const sold = items.reduce((s, i) => s + petSalePrice(i, tier), 0);
  const cost = wanted.reduce((s, w) => s + w.price, 0);
  const shares = evenShares(p.members.length, sold);
  // The shares of the characters this player controls pay for the shopping first.
  if (!payWithShares(p, shares, cost, viewer)) return fail('no_gold', 'Not enough gold');

  const there = Math.max(1, quote.ticks);
  p.bag = p.bag.filter((i) => !ids.has(i.id));
  const trip: PetTrip = {
    cityId: quote.cityId,
    items,
    shopping: wanted.map((w) => structuredClone(w)),
    from: { col: p.pos.col, row: p.pos.row },
    sentAt: now,
    arriveAt: now + there * cfg.tickMs,
    returnAt: 0,
    phase: 'out',
    shares: Object.fromEntries(p.members.map((m, i) => [m.id, shares[i]!])),
    sold,
    spent: cost,
    takeQuests: [...questIds],
    delivered: [],
  };
  trip.returnAt = trip.arriveAt + returnTicks(p, quote.ticks) * cfg.tickMs;
  p.pet = { trip, waiting: p.pet?.waiting ?? [] };
  return {
    ok: true,
    events: [
      {
        at: now,
        kind: 'pet_sent',
        payload: {
          city: quote.cityId,
          items: items.length,
          buying: wanted.length,
          quests: questIds.length,
        },
      },
    ],
  };
}

/** The way back: a swift pet is faster, as if it had a burst of speed after reaching the city. */
function returnTicks(p: PartyState, oneWay: number): number {
  const swift = p.caravan?.pet?.caravan?.abilities?.includes('swift');
  return Math.max(1, Math.ceil(swift ? oneWay * 0.6 : oneWay));
}

// ---------- running trips (called by the sim) ----------

export type PetEmit = (at: number, kind: string, payload: Record<string, unknown>) => void;

/** Moves the goods the pet holds into the shared bag, as far as there is room. */
export function deliverPetGoods(
  p: PartyState,
  cfg: Pick<SimConfig, 'bagSize'>,
  at: number,
  emit: PetEmit,
): void {
  const pet = p.pet;
  if (!pet || pet.waiting.length === 0) return;
  const delivered: string[] = [];
  while (pet.waiting.length && addToBag(p.bag, pet.waiting[0]!, bagCapacity(p, cfg))) {
    delivered.push(pet.waiting.shift()!.name);
  }
  if (delivered.length)
    emit(at, 'pet_delivered', { items: delivered, waiting: pet.waiting.length });
}

/**
 * Advances the pet's trip up to `now`: reaching the city (the sale is paid out and the shopping
 * bought) and getting back (goods wait for room in the shared bag).
 */
export function settlePet(
  p: PartyState,
  world: WorldDef,
  cfg: SimConfig,
  now: number,
  emit: PetEmit,
): void {
  const trip = p.pet?.trip;
  if (!trip) return;
  if (trip.phase === 'out' && now >= trip.arriveAt) {
    for (const m of p.members) m.gold += trip.shares[m.id] ?? 0;
    const city = world.sites[trip.cityId];
    const bought: Item[] = [];
    for (const stock of trip.shopping) {
      p.counter += 1;
      bought.push(itemFromStock(stock, `pet${p.counter}_${stock.id}`));
    }
    emit(trip.arriveAt, 'pet_arrived', {
      city: city?.name ?? trip.cityId,
      sold: trip.sold,
      items: trip.items.length,
      spent: trip.spent,
      bought: bought.map((i) => i.name),
    });
    trip.items = bought;
    // The quests that are done now are handed in, as far as the pet's bag has room for their items.
    const tier = petTier(p);
    let room = Math.max(0, (tier ? petBag(tier) : 0) - bought.length);
    trip.delivered = [];
    for (const def of doneQuests(p, world)) {
      const rewards = rewardItems(def, trip.arriveAt);
      if (rewards.length > room) {
        emit(trip.arriveAt, 'quest_waiting', {
          questId: def.id,
          name: def.name,
          reason: 'no_room',
        });
        continue;
      }
      room -= rewards.length;
      trip.items.push(...rewards);
      p.quests.active = p.quests.active.filter((q) => q.id !== def.id);
      if (!p.quests.completed.includes(def.id)) p.quests.completed.push(def.id);
      trip.delivered.push({
        questId: def.id,
        name: def.name,
        gold: def.reward.gold,
        xp: def.reward.xp,
        items: rewards.map((i) => i.name),
      });
    }
    syncQuestSites(p, world);
    trip.phase = 'back';
  }
  if (trip.phase === 'back' && now >= trip.returnAt) {
    const pet = p.pet!;
    pet.waiting.push(...trip.items);
    for (const d of trip.delivered ?? []) {
      splitGold(p.members, d.gold);
      const gained = addXp(p, d.xp);
      if (gained > 0) for (const m of p.members) grantPoints(m, gained * cfg.pointsPerLevel);
      emit(trip.returnAt, 'quest_completed', {
        questId: d.questId,
        name: d.name,
        gold: d.gold,
        xp: d.xp,
        ...(d.items.length ? { items: d.items } : {}),
        by: 'pet',
      });
      if (gained > 0) emit(trip.returnAt, 'level_up', { level: p.level, gained });
    }
    for (const id of trip.takeQuests ?? []) {
      const def = world.quests[id];
      const a = def ? questAvailability(p, world, def) : null;
      if (!def || a?.status !== 'available' || p.quests.active.length >= MAX_ACTIVE_QUESTS) {
        emit(trip.returnAt, 'quest_missed', { questId: id, name: def?.name ?? id });
        continue;
      }
      p.quests.active.push({ ...newProgress(def), enabled: true });
      emit(trip.returnAt, 'quest_taken', { questId: id, name: def.name, by: 'pet' });
    }
    syncQuestSites(p, world);
    const found: string[] = [];
    if (p.caravan?.pet?.caravan?.abilities?.includes('scavenger')) {
      p.counter += 1;
      const rng = createRng((p.seed ^ Math.imul(p.counter + 7, 0x85ebca6b)) >>> 0);
      if (rng.chance(30)) {
        for (let tries = 0; tries < 4; tries++) {
          const drop = rollDrop(rng, p.level, `pf${p.counter}_${tries}`);
          if (drop) {
            pet.waiting.push(drop);
            found.push(drop.name);
            break;
          }
        }
      }
    }
    pet.trip = null;
    emit(trip.returnAt, 'pet_home', { found, holding: pet.waiting.length });
    deliverPetGoods(p, cfg, trip.returnAt, emit);
  }
}

/** The party was defeated: the pet is teleported to the respawn city and finishes its trip at once. */
export function recallPet(
  p: PartyState,
  world: WorldDef,
  cfg: SimConfig,
  now: number,
  emit: PetEmit,
): void {
  const trip = p.pet?.trip;
  if (!trip) return;
  trip.arriveAt = Math.min(trip.arriveAt, now);
  trip.returnAt = Math.min(trip.returnAt, now);
  settlePet(p, world, cfg, now, emit);
}
