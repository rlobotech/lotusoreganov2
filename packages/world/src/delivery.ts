import { makeCaravanItem } from './caravan-data.ts';
import { splitGold } from './gold.ts';
import { gearOf, shopItem } from './loot.ts';
import { addXp, grantPoints } from './progression.ts';
import { activeQuest, isQuestComplete, syncQuestSites } from './quests.ts';
import type { Item, PartyState, QuestDef, SimConfig, WorldDef } from './types.ts';

/**
 * Handing in finished quests. A quest pays nothing when its objectives are done: it waits ("done")
 * until it is handed in at a city (by the party) or by the carrier, and it is handed in whole or not
 * at all: every item it gives has to fit in the bag that receives it. A quest that does not fit stays
 * done and tracked, and the next one is tried.
 */

/** The items a quest gives, made for this hand-in (ids are unique per quest and moment). */
export function rewardItems(def: QuestDef, at: number): Item[] {
  const out: Item[] = [];
  if (def.reward.item) {
    const s = shopItem(def.reward.item.base, def.reward.item.itemLevel, def.reward.item.rarity);
    out.push({
      id: `q_${def.id}_${at}`,
      name: s.name,
      rarity: s.rarity,
      itemLevel: s.itemLevel,
      value: s.value,
      favorite: true,
      slot: s.slot,
      bonuses: { ...s.bonuses },
      ...gearOf(s),
    });
  }
  if (def.reward.caravan) {
    const acc = makeCaravanItem(
      def.reward.caravan.kind,
      def.reward.caravan.tier,
      `qc_${def.id}_${at}`,
    );
    acc.favorite = true;
    out.push(acc);
  }
  return out;
}

export interface HandIn {
  questId: string;
  name: string;
  gold: number;
  xp: number;
  items: string[];
}

export interface HandInResult {
  /** Quests that were handed in, with what they gave. */
  delivered: HandIn[];
  /** Done quests that could not be handed in for lack of room (they stay done). */
  waiting: Array<{ questId: string; name: string }>;
  levelsGained: number;
}

export type DeliveryEmit = (kind: string, payload: Record<string, unknown>) => void;

/** Done quests, in the order they were taken. */
export function doneQuests(p: PartyState, world: WorldDef): QuestDef[] {
  return p.quests.active.flatMap((prog) => {
    const def = world.quests[prog.id];
    return def && prog.doneAt !== undefined && isQuestComplete(def, prog) ? [def] : [];
  });
}

/**
 * Hands in every done quest whose items fit. Gold is shared among the characters, XP goes to the
 * party (with the points of the levels it gains), and the items go into `into` (the shared bag, or the
 * carrier's bag), of which `room` slots are free. Mutates the party and `into`.
 */
export function handInQuests(
  p: PartyState,
  world: WorldDef,
  cfg: Pick<SimConfig, 'pointsPerLevel'>,
  at: number,
  target: { into: Item[]; room: number },
  emit: DeliveryEmit,
): HandInResult {
  const result: HandInResult = { delivered: [], waiting: [], levelsGained: 0 };
  let room = target.room;
  for (const def of doneQuests(p, world)) {
    const items = rewardItems(def, at);
    if (items.length > room) {
      result.waiting.push({ questId: def.id, name: def.name });
      continue;
    }
    room -= items.length;
    target.into.push(...items);
    p.quests.active = p.quests.active.filter((q) => q.id !== def.id);
    if (!p.quests.completed.includes(def.id)) p.quests.completed.push(def.id);
    splitGold(p.members, def.reward.gold);
    const gained = addXp(p, def.reward.xp);
    if (gained > 0) for (const m of p.members) grantPoints(m, gained * cfg.pointsPerLevel);
    result.levelsGained += gained;
    const names = items.map((i) => i.name);
    result.delivered.push({
      questId: def.id,
      name: def.name,
      gold: def.reward.gold,
      xp: def.reward.xp,
      items: names,
    });
    emit('quest_completed', {
      questId: def.id,
      name: def.name,
      gold: def.reward.gold,
      xp: def.reward.xp,
      ...(def.reward.item ? { item: names[0] } : {}),
      ...(def.reward.caravan ? { caravan: names[names.length - 1] } : {}),
    });
    if (gained > 0) emit('level_up', { level: p.level, gained });
  }
  // The dungeons of the quests that are gone leave the map.
  syncQuestSites(p, world);
  for (const w of result.waiting) {
    emit('quest_waiting', { questId: w.questId, name: w.name, reason: 'no_room' });
  }
  return result;
}

/** Whether the quest is taken and its objectives are done, so it waits for a hand-in. */
export const isDone = (p: PartyState, questId: string): boolean =>
  activeQuest(p, questId)?.doneAt !== undefined;
