import { SKILLS } from './skills.ts';
import { dungeonLocked, waitText } from './dungeon-rooms.ts';
import {
  allowedTargets,
  conditionDef,
  MAX_CONDITIONS,
  MOVE_MODES,
  WAIT,
  WEAPON_ATTACK,
  type AiCondition,
  type AIRule,
  type AiTarget,
  type Attributes,
  type RuleMove,
} from '@game/engine';
import { addAiRow, defaultAi, dropAiRows } from './ai-default.ts';
import { doneQuests, handInQuests } from './delivery.ts';
import { hexDistance, siteAt } from './hex.ts';
import { huntAreaProblem, loopIndexOf, nearestAreaHex, patrolLoop } from './hunting.ts';
import { canControl, payWithShares, spendableGold, spendGold, splitGold } from './gold.ts';
import { bookProblem, carryProblem, learnClassBook, putDownProblem } from './learning.ts';
import { evenShares } from './caravan-data.ts';
import { petIsOut } from './caravan.ts';
import { cityStock } from './stock.ts';
import { bagCapacity, itemFromStock } from './loot.ts';
import {
  ATTRS,
  BASE_ATTRIBUTE,
  MAX_ATTRIBUTE,
  memberDerived,
  spentPoints,
  unmetRequirements,
} from './progression.ts';
import {
  activeQuest,
  MAX_ACTIVE_QUESTS,
  newProgress,
  questAvailability,
  syncQuestSites,
  worldFor,
} from './quests.ts';
import {
  PERSONAL_BAG_SIZE,
  SLOTS,
  type FeedEvent,
  type Item,
  type Member,
  type PartyState,
  type SimConfig,
  type ShopItem,
  type SiteDef,
  type Slot,
  type WorldDef,
} from './types.ts';

/**
 * Player actions on a party. Each one validates first and only then changes the state, so a
 * rejected action leaves the party untouched. The server runs them on the locked party row.
 */
export type ActionResult =
  { ok: true; events?: FeedEvent[] } | { ok: false; code: string; error: string };

const fail = (code: string, error: string): ActionResult => ({ ok: false, code, error });
const OK: ActionResult = { ok: true };

function findMember(p: PartyState, id: string): Member | null {
  return p.members.find((m) => m.id === id) ?? null;
}

/** Keeps health and mana within the (possibly changed) maximum. */
function clampVitals(p: PartyState, m: Member) {
  const d = memberDerived(m, p.level);
  m.hp = Math.min(m.hp, d.maxHp);
  m.mana = Math.min(m.mana, d.maxMana);
}

// ---------- gear and bags ----------

/** Where an item is: the shared bag, a member's personal bag, or a member's worn slot. */
export type ItemPlace =
  | { kind: 'bag' }
  | { kind: 'personal'; memberId: string }
  | { kind: 'equip'; memberId: string; slot: Slot };

/** Where an item can be put. An `equip` target without a slot uses the item's own slot. */
export type ItemTarget =
  | { kind: 'bag' }
  | { kind: 'personal'; memberId: string }
  | { kind: 'equip'; memberId: string; slot?: Slot };

function locate(p: PartyState, itemId: string): { item: Item; place: ItemPlace } | null {
  const shared = p.bag.find((i) => i.id === itemId);
  if (shared) return { item: shared, place: { kind: 'bag' } };
  for (const m of p.members) {
    const mine = m.bag.find((i) => i.id === itemId);
    if (mine) return { item: mine, place: { kind: 'personal', memberId: m.id } };
    for (const slot of SLOTS) {
      const worn = m.equipment[slot];
      if (worn?.id === itemId)
        return { item: worn, place: { kind: 'equip', memberId: m.id, slot } };
    }
  }
  return null;
}

const NOT_YOURS = 'That character is not yours';

/** Shared things belong to everyone; a personal bag or worn slot belongs to its character. */
function placeIsYours(p: PartyState, place: ItemPlace, viewer?: string): boolean {
  if (place.kind === 'bag') return true;
  const m = findMember(p, place.memberId);
  return !m || canControl(m, viewer);
}

/** The character exists and the viewer may act for it. */
function ownMember(p: PartyState, memberId: string, viewer?: string): Member | ActionResult {
  const m = findMember(p, memberId);
  if (!m) return fail('no_member', 'No such party member');
  if (!canControl(m, viewer)) return fail('not_yours', NOT_YOURS);
  return m;
}
const isFail = (r: Member | ActionResult): r is ActionResult => 'ok' in r;

function container(p: PartyState, place: ItemPlace): Item[] | null {
  if (place.kind === 'bag') return p.bag;
  if (place.kind === 'personal') return findMember(p, place.memberId)?.bag ?? null;
  return null;
}

function removeFrom(p: PartyState, from: ItemPlace, item: Item) {
  if (from.kind === 'equip') {
    delete findMember(p, from.memberId)!.equipment[from.slot];
    return;
  }
  const list = container(p, from)!;
  list.splice(list.indexOf(item), 1);
}

const ATTR_NAMES = {
  str: 'Strength',
  dex: 'Dexterity',
  int: 'Intelligence',
  vit: 'Vitality',
  energy: 'Energy',
};

/** Why `m` cannot wear `item` in `slot` right now (requirements, hands), or null if it can. */
function cannotWear(p: PartyState, m: Member, item: Item, slot: Slot): ActionResult | null {
  const unmet = unmetRequirements(m, p.level, item);
  if (unmet.length) {
    const text = unmet.map((u) => `${u.need} ${ATTR_NAMES[u.attr]} (has ${u.have})`).join(', ');
    return fail('requirements', `${m.name} needs ${text}`);
  }
  if (slot === 'weapon' && item.hands === 2 && m.equipment.offhand) {
    return fail('two_handed', 'A two-handed weapon needs a free off hand');
  }
  if (slot === 'offhand' && m.equipment.weapon?.hands === 2) {
    return fail('two_handed', 'The two-handed weapon takes both hands');
  }
  // A weapon in the off hand needs a one-handed weapon in the main hand too (dual wielding).
  if (slot === 'offhand' && item.slot === 'weapon' && m.equipment.weapon?.hands !== 1) {
    return fail('dual_wield', 'Dual wielding needs a one-handed weapon in the main hand');
  }
  return null;
}

/**
 * Moves an item between the shared bag, personal bags and worn slots. Wearing an item over another
 * one swaps them: the old item goes where the new one came from (and into the other member's slot
 * when two members trade gear). Rejected moves change nothing.
 */
export function moveItem(
  p: PartyState,
  itemId: string,
  to: ItemTarget,
  cfg: Pick<SimConfig, 'bagSize'>,
  viewer?: string,
): ActionResult {
  const found = locate(p, itemId);
  if (!found) return fail('no_item', 'No such item');
  const { item, place: from } = found;

  const owner = to.kind === 'bag' ? null : findMember(p, to.memberId);
  if (to.kind !== 'bag' && !owner) return fail('no_member', 'No such party member');
  // Both ends must be the viewer's own: you cannot take from or hand things to someone else's gear.
  if (!placeIsYours(p, from, viewer) || (owner && !canControl(owner, viewer)))
    return fail('not_yours', NOT_YOURS);

  if (to.kind === 'equip') {
    if (!item.slot) return fail('not_equippable', 'That item cannot be worn');
    const slot = to.slot ?? item.slot;
    // A one-handed weapon may also go in the off hand (dual wielding).
    const dual = slot === 'offhand' && item.slot === 'weapon' && !!item.weapon && item.hands === 1;
    if (slot !== item.slot && !dual)
      return fail('wrong_slot', 'That item does not go in that slot');
    if (from.kind === 'equip' && from.memberId === to.memberId) {
      // Two one-handed weapons (dual wielding) can trade hands; any other move inside the gear does nothing.
      const mine = owner!.equipment;
      const other = from.slot === 'weapon' ? 'offhand' : from.slot === 'offhand' ? 'weapon' : null;
      if (slot === other) {
        const a = mine[from.slot];
        const b = mine[slot];
        if (a && b && a.weapon && b.weapon && a.hands === 1 && b.hands === 1) {
          mine[from.slot] = b;
          mine[slot] = a;
        }
      }
      return OK;
    }
    const old = owner!.equipment[slot];
    const blocked = cannotWear(p, owner!, item, slot);
    if (blocked) return blocked;
    if (old && from.kind === 'equip') {
      const other = cannotWear(p, findMember(p, from.memberId)!, old, from.slot);
      if (other) return other;
    }
    removeFrom(p, from, item);
    owner!.equipment[slot] = item;
    if (old) {
      if (from.kind === 'equip') findMember(p, from.memberId)!.equipment[from.slot] = old;
      else container(p, from)!.push(old);
    }
    clampVitals(p, owner!);
    if (from.kind === 'equip') clampVitals(p, findMember(p, from.memberId)!);
    return OK;
  }

  const dest = container(p, to)!;
  if (from.kind !== 'equip' && dest === container(p, from)) return OK;
  const cap = to.kind === 'bag' ? bagCapacity(p, cfg) : PERSONAL_BAG_SIZE;
  if (dest.length >= cap) {
    return to.kind === 'bag'
      ? fail('bag_full', 'The bag is full')
      : fail('personal_full', 'That personal bag is full');
  }
  removeFrom(p, from, item);
  dest.push(item);
  if (from.kind === 'equip') clampVitals(p, findMember(p, from.memberId)!);
  return OK;
}

/** Wears an item from any bag on a member (swapping with what is worn). */
export function equipItem(
  p: PartyState,
  memberId: string,
  itemId: string,
  viewer?: string,
): ActionResult {
  const found = locate(p, itemId);
  if (!found || found.place.kind === 'equip') return fail('no_item', 'That item is not in a bag');
  if (!findMember(p, memberId)) return fail('no_member', 'No such party member');
  return moveItem(p, itemId, { kind: 'equip', memberId }, { bagSize: 0 }, viewer);
}

export function unequipItem(
  p: PartyState,
  memberId: string,
  slot: Slot,
  cfg: Pick<SimConfig, 'bagSize'>,
  viewer?: string,
): ActionResult {
  const m = findMember(p, memberId);
  if (!m) return fail('no_member', 'No such party member');
  if (!canControl(m, viewer)) return fail('not_yours', NOT_YOURS);
  if (!SLOTS.includes(slot)) return fail('bad_slot', 'Unknown slot');
  const item = m.equipment[slot];
  if (!item) return fail('empty_slot', 'Nothing is worn there');
  return moveItem(p, item.id, { kind: 'bag' }, cfg, viewer);
}

/** Reads a class book: the character learns the first row of that class tree and the book is used up. */
export function learnFromBook(
  p: PartyState,
  memberId: string,
  itemId: string,
  viewer?: string,
): ActionResult {
  const m = ownMember(p, memberId, viewer);
  if (isFail(m)) return m;
  const found = locate(p, itemId);
  if (!found || found.place.kind === 'equip') return fail('no_item', 'That item is not in a bag');
  if (!placeIsYours(p, found.place, viewer)) return fail('not_yours', NOT_YOURS);
  if (!found.item.teachesClass) return fail('not_a_book', 'That is not a skill book');
  const problem = bookProblem(m, p.level, found.item);
  if (problem) return fail('cannot_learn', problem);
  learnClassBook(m, p.level, found.item.teachesClass);
  removeFrom(p, found.place, found.item);
  return OK;
}

/** Carries a learned skill (the AI can then use it, and it trains). */
export function equipMemberSkill(
  p: PartyState,
  memberId: string,
  skillId: string,
  viewer?: string,
): ActionResult {
  const m = ownMember(p, memberId, viewer);
  if (isFail(m)) return m;
  const problem = carryProblem(m, p.level, skillId);
  if (problem) return fail('cannot_carry', problem);
  m.equipped.push(skillId);
  addAiRow(m, skillId);
  return OK;
}

/** Puts a carried skill down to make room for another. */
export function unequipMemberSkill(
  p: PartyState,
  memberId: string,
  skillId: string,
  viewer?: string,
): ActionResult {
  const m = ownMember(p, memberId, viewer);
  if (isFail(m)) return m;
  const problem = putDownProblem(m, skillId);
  if (problem) return fail('cannot_put_down', problem);
  m.equipped = m.equipped.filter((id) => id !== skillId);
  dropAiRows(m, skillId);
  return OK;
}

export function setFavorite(
  p: PartyState,
  itemId: string,
  favorite: boolean,
  viewer?: string,
): ActionResult {
  const found = locate(p, itemId);
  if (!found) return fail('no_item', 'That item is not in a bag');
  if (!placeIsYours(p, found.place, viewer)) return fail('not_yours', NOT_YOURS);
  found.item.favorite = favorite;
  return OK;
}

export function discardItem(p: PartyState, itemId: string, viewer?: string): ActionResult {
  const found = locate(p, itemId);
  if (!found || found.place.kind === 'equip') return fail('no_item', 'That item is not in a bag');
  if (!placeIsYours(p, found.place, viewer)) return fail('not_yours', NOT_YOURS);
  if (found.item.favorite) return fail('favorite', 'Remove the favorite mark first');
  removeFrom(p, found.place, found.item);
  return OK;
}

/** Sorts the shared bag: favorites first, then rarity, item level, slot and name. */
export function sortBag(p: PartyState): ActionResult {
  const rank = { epic: 3, rare: 2, uncommon: 1, common: 0 } as const;
  const slotOrder = (i: Item) => (i.slot ? SLOTS.indexOf(i.slot) : SLOTS.length);
  p.bag.sort(
    (a, b) =>
      Number(b.favorite) - Number(a.favorite) ||
      rank[b.rarity] - rank[a.rarity] ||
      b.itemLevel - a.itemLevel ||
      slotOrder(a) - slotOrder(b) ||
      a.name.localeCompare(b.name) ||
      a.id.localeCompare(b.id),
  );
  return OK;
}

// ---------- attribute points ----------

/** Spends unspent points: `add` maps attributes to how many more points to put in. */
export function allocatePoints(
  p: PartyState,
  memberId: string,
  add: Partial<Attributes>,
  viewer?: string,
): ActionResult {
  const m = ownMember(p, memberId, viewer);
  if (isFail(m)) return m;
  let total = 0;
  for (const [k, v] of Object.entries(add)) {
    if (!ATTRS.includes(k as keyof Attributes))
      return fail('bad_attribute', `Unknown attribute ${k}`);
    if (!Number.isInteger(v) || (v as number) < 0)
      return fail('bad_amount', 'Points must be whole numbers');
    total += v as number;
  }
  if (total === 0) return fail('bad_amount', 'Nothing to spend');
  if (total > m.points) return fail('not_enough_points', 'Not enough unspent points');
  for (const k of ATTRS) {
    if (BASE_ATTRIBUTE + m.alloc[k] + (add[k] ?? 0) > MAX_ATTRIBUTE)
      return fail('attribute_cap', `An attribute cannot go above ${MAX_ATTRIBUTE}`);
  }
  for (const k of ATTRS) m.alloc[k] += add[k] ?? 0;
  m.points -= total;
  clampVitals(p, m);
  return OK;
}

export function setAutoAlloc(
  p: PartyState,
  memberId: string,
  auto: boolean,
  viewer?: string,
): ActionResult {
  const m = ownMember(p, memberId, viewer);
  if (isFail(m)) return m;
  m.autoAlloc = auto;
  return OK;
}

/** Takes all spent points back so they can be placed again (free for now). */
export function resetPoints(p: PartyState, memberId: string, viewer?: string): ActionResult {
  const m = ownMember(p, memberId, viewer);
  if (isFail(m)) return m;
  m.points += spentPoints(m);
  for (const k of ATTRS) m.alloc[k] = 0;
  clampVitals(p, m);
  return OK;
}

// ---------- combat AI ----------

export const MAX_AI_ROWS = 20;
const MODES = new Set<string>(MOVE_MODES);
const TARGETS = new Set<string>(['self', 'ally', 'enemy', 'ground']);

const isName = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 30;
const isWhole = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Returns a message if one condition is not acceptable, or null. */
/** The kinds of ground a condition can name. */
const GROUNDS = new Set(['burning', 'poison', 'ice', 'water', 'holy', 'vines', 'smoke', 'trap']);
/** The longest wait before a row's first use, and gap between its uses, in rounds. */
export const MAX_ROW_ROUNDS = 20;

function conditionProblem(c: unknown, kind: AiTarget): string | null {
  if (!c || typeof c !== 'object') return 'a condition is not valid';
  const { kind: k, value, required } = c as AiCondition;
  const def = typeof k === 'string' ? conditionDef(k) : undefined;
  if (!def) return 'unknown condition';
  if (def.scope !== 'self' && !def.targets.includes(kind)) {
    return `"${def.label}" does not fit a ${kind} target`;
  }
  if (required !== undefined && typeof required !== 'boolean') return 'bad condition';
  if (def.value === 'status' && !isName(value)) return `"${def.label}" needs a status`;
  if (def.value === 'percent' && !isWhole(value, 0, 100)) return `"${def.label}": 0 to 100`;
  if (def.value === 'count' && !isWhole(value, 1, def.max ?? 12)) {
    return `"${def.label}": 1 to ${def.max ?? 12}`;
  }
  if (def.value === 'ground' && !GROUNDS.has(String(value))) return `"${def.label}" needs a ground`;
  if (def.value === 'distance' && !isWhole(value, 0, 30)) return `"${def.label}": 0 to 30 tiles`;
  return null;
}

function moveProblem(mv: unknown): string | null {
  if (!mv || typeof mv !== 'object') return 'bad move';
  const { mode, value, ignoreFreeHits } = mv as RuleMove;
  if (!MODES.has(mode)) return 'unknown move';
  if (mode === 'keep_range' && !isWhole(value, 1, 12)) return 'a range is 1 to 12 tiles';
  if (ignoreFreeHits !== undefined && typeof ignoreFreeHits !== 'boolean') return 'bad move';
  return null;
}

/** What a row can aim at: a skill's kinds of target, the weapon attack's enemy, nothing for wait. */
function rowTargets(skill: string): AiTarget[] {
  if (skill === WAIT) return [];
  const def = skill === WEAPON_ATTACK ? SKILLS.attack : SKILLS[skill];
  return def ? allowedTargets(def) : [];
}

/** Returns a message if the rows are not acceptable, or null. `carried` are the active skills of the hero. */
export function validateAiRules(rules: unknown, carried: readonly string[]): string | null {
  if (!Array.isArray(rules)) return 'Rules must be a list';
  if (rules.length > MAX_AI_ROWS) return `At most ${MAX_AI_ROWS} rows`;
  for (const [i, r] of rules.entries()) {
    const at = `Row ${i + 1}`;
    if (!r || typeof r !== 'object') return `${at} is not valid`;
    const row = r as AIRule;
    const special = row.skill === WEAPON_ATTACK || row.skill === WAIT;
    if (!special) {
      if (typeof row.skill !== 'string' || !SKILLS[row.skill]) return `${at}: unknown skill`;
      if (row.skill === 'attack') return `${at}: use the weapon attack`;
      if (!carried.includes(row.skill)) return `${at}: that skill is not active`;
    }
    if (row.on !== undefined && typeof row.on !== 'boolean') return `${at}: bad switch`;
    const allowed = rowTargets(row.skill);
    if (row.target !== undefined) {
      if (!TARGETS.has(row.target)) return `${at}: unknown target`;
      if (!allowed.includes(row.target)) return `${at}: this skill cannot aim at that`;
    }
    const aim = row.target ?? allowed.find((t) => t !== 'ground') ?? 'self';
    if (row.conditions !== undefined) {
      if (!Array.isArray(row.conditions)) return `${at}: bad conditions`;
      if (row.conditions.length > MAX_CONDITIONS)
        return `${at}: at most ${MAX_CONDITIONS} conditions`;
      for (const c of row.conditions) {
        const problem = conditionProblem(c, aim);
        if (problem) return `${at}: ${problem}`;
      }
    }
    for (const key of ['wait', 'every'] as const) {
      if (row[key] !== undefined && !isWhole(row[key], 0, MAX_ROW_ROUNDS)) {
        return `${at}: ${key === 'wait' ? 'the wait' : 'the gap'} is 0 to ${MAX_ROW_ROUNDS} rounds`;
      }
    }
    for (const key of ['before', 'after'] as const) {
      if (row[key] === undefined) continue;
      if (row.skill === WAIT) return `${at}: waiting does not move`;
      const problem = moveProblem(row[key]);
      if (problem) return `${at}: ${problem}`;
    }
  }
  return null;
}

/** Keeps only the fields the engine understands, so nothing unexpected is stored. */
function cleanRule(r: AIRule): AIRule {
  const out: AIRule = { skill: r.skill };
  if (r.on === false) out.on = false;
  if (r.target) out.target = r.target;
  if (r.conditions?.length) {
    out.conditions = r.conditions.map((c) => ({
      kind: c.kind,
      ...(c.value !== undefined ? { value: c.value } : {}),
      ...(c.required === false ? { required: false } : {}),
    }));
  }
  if (r.wait) out.wait = r.wait;
  if (r.every) out.every = r.every;
  for (const key of ['before', 'after'] as const) {
    const mv = r[key];
    if (!mv) continue;
    out[key] = {
      mode: mv.mode,
      ...(mv.mode === 'keep_range' ? { value: mv.value } : {}),
      ...(mv.ignoreFreeHits ? { ignoreFreeHits: true } : {}),
    };
  }
  return out;
}

export function setMemberAi(
  p: PartyState,
  memberId: string,
  rules: unknown,
  viewer?: string,
  autoAdd?: boolean,
): ActionResult {
  const m = ownMember(p, memberId, viewer);
  if (isFail(m)) return m;
  const problem = validateAiRules(rules, m.equipped);
  if (problem) return fail('bad_rules', problem);
  m.ai = (rules as AIRule[]).map(cleanRule);
  if (autoAdd !== undefined) m.aiAutoAdd = autoAdd;
  return OK;
}

/** Sets the AI to the default: a row for every active skill the member carries, then the weapon attack. */
export function resetMemberAi(p: PartyState, memberId: string, viewer?: string): ActionResult {
  const m = ownMember(p, memberId, viewer);
  if (isFail(m)) return m;
  m.ai = defaultAi(m);
  return OK;
}

// ---------- where the party goes ----------

/**
 * Sends the party to a place (a city or a dungeon). It goes before quests and the hunting area, and is
 * done once the party stands in a city or has cleared the dungeon. A boss dungeon needs its quest taken.
 */
export function setDestination(
  p: PartyState,
  world: WorldDef,
  siteId: string,
  now: number,
): ActionResult {
  world = worldFor(world, p);
  const site = world.sites[siteId];
  if (!site) return fail('no_site', 'No such place');
  if (p.status !== 'active') return fail('party_dead', 'The party has fallen');
  if (site.requiresQuest && !activeQuest(p, site.requiresQuest) && !p.cleared.includes(site.id)) {
    const q = world.quests[site.requiresQuest];
    return fail('quest_required', `Take the quest "${q?.name ?? site.requiresQuest}" first`);
  }
  if (site.dungeon && dungeonLocked(p, siteId, now)) {
    return fail(
      'dungeon_locked',
      `${site.name} was cleared lately: it reopens in ${waitText(p.dungeonLocks![siteId]! - now)}`,
    );
  }
  if (p.destination?.siteId === siteId) return fail('duplicate_order', 'Already on its way there');
  p.destination = { siteId, since: now };
  p.defeatsHere = 0;
  wakeFromTown(p, now);
  return OK;
}

export function clearDestination(p: PartyState): ActionResult {
  delete p.destination;
  p.defeatsHere = 0;
  return OK;
}

/**
 * Sets the hunting area: up to ten hexes (MAX_HUNT_TILES) that touch each other. One hex is a place to stay and
 * fight; several are patrolled in a loop that starts at the hex nearest the party. It replaces any
 * area set before.
 */
export function setHuntArea(
  p: PartyState,
  world: WorldDef,
  tiles: Array<{ col: number; row: number }>,
  cfg: SimConfig,
  now: number,
): ActionResult {
  if (p.status !== 'active') return fail('party_dead', 'The party has fallen');
  world = worldFor(world, p);
  const problem = huntAreaProblem(world, tiles, p.cleared);
  if (problem) return fail('invalid_area', problem);
  const start = nearestAreaHex(world, p.pos, tiles, p.cleared, cfg.travelTicksPerHex);
  if (!start) return fail('not_accessible', 'The party cannot get there');
  const area = tiles.map((t) => ({ col: t.col, row: t.row }));
  const patrol = tiles.length > 1 ? patrolLoop(world, area, start) : [start];
  p.hunt = { tiles: area, patrol, at: Math.max(0, loopIndexOf(patrol, p.pos)) };
  p.defeatsHere = 0;
  wakeFromTown(p, now);
  return OK;
}

export function clearHuntArea(p: PartyState): ActionResult {
  delete p.hunt;
  p.defeatsHere = 0;
  return OK;
}

// ---------- quests ----------

/** Whether a quest counts as enabled (it is, unless the player switched it off). */
export const questEnabled = (q: { enabled?: boolean }): boolean => q.enabled !== false;

/**
 * Takes a quest without asking where the party is (the carrier brings quests back with it): it starts
 * enabled. Checks that it is available and that fewer than MAX_ACTIVE_QUESTS are taken.
 */
export function grantQuest(p: PartyState, world: WorldDef, questId: string): ActionResult {
  const def = world.quests[questId];
  if (!def) return fail('no_quest', 'No such quest');
  if (p.status !== 'active') return fail('party_dead', 'The party has fallen');
  const a = questAvailability(p, world, def);
  if (a.status === 'active') return fail('already_active', 'That quest is already taken');
  if (a.status === 'completed') return fail('already_done', 'That quest is already completed');
  if (a.status === 'locked') return fail('quest_locked', a.reason ?? 'Not available yet');
  if (p.quests.active.length >= MAX_ACTIVE_QUESTS) {
    return fail('too_many_quests', `At most ${MAX_ACTIVE_QUESTS} quests at a time`);
  }
  p.quests.active.push({ ...newProgress(def), enabled: true });
  syncQuestSites(p, world);
  return OK;
}

/** Takes a quest at the city that gives it: the party has to be in it or right beside it. */
export function takeQuest(
  p: PartyState,
  world: WorldDef,
  questId: string,
  now: number,
): ActionResult {
  const city = tradeCity(p, world);
  if (!city) return fail('not_in_city', 'Quests are taken in a city');
  const giver = world.quests[questId]?.giver;
  if (giver && giver !== city.id) {
    return fail('wrong_city', `That quest is given in ${world.sites[giver]?.name ?? giver}`);
  }
  const r = grantQuest(p, world, questId);
  if (r.ok) wakeFromTown(p, now);
  return r;
}

/** Switches a quest on or off. The party does not go for a disabled quest; it is kept as it is. */
export function setQuestEnabled(p: PartyState, questId: string, enabled: boolean): ActionResult {
  const q = activeQuest(p, questId);
  if (!q) return fail('no_quest', 'That quest is not taken');
  if (q.doneAt !== undefined)
    return fail('quest_done', 'That quest is done: it only waits to be handed in');
  q.enabled = enabled;
  return OK;
}

export function abandonQuest(p: PartyState, world: WorldDef, questId: string): ActionResult {
  const q = activeQuest(p, questId);
  if (!q) return fail('no_quest', 'That quest is not taken');
  if (q.doneAt !== undefined) return fail('quest_done', 'That quest is done: hand it in');
  p.quests.active = p.quests.active.filter((x) => x.id !== questId);
  syncQuestSites(p, world);
  return OK;
}

/**
 * Hands in the done quests at the city the party is in or beside. Each quest goes through whole, and only
 * if its items fit in the shared bag; the others stay done. Returns the feed events.
 */
export function handInAtCity(
  p: PartyState,
  world: WorldDef,
  cfg: SimConfig,
  now: number,
): ActionResult {
  if (!tradeCity(p, world)) return fail('not_in_city', 'Quests are handed in at a city');
  if (doneQuests(p, world).length === 0) return fail('nothing_to_hand_in', 'No quest is done');
  const events: FeedEvent[] = [];
  const result = handInQuests(
    p,
    world,
    cfg,
    now,
    { into: p.bag, room: Math.max(0, bagCapacity(p, cfg) - p.bag.length) },
    (kind, payload) => events.push({ at: now, kind, payload }),
  );
  if (result.delivered.length === 0) {
    return fail('no_room', 'There is no room in the shared bag for what the quests give');
  }
  return { ok: true, events };
}

/** A party waiting in town starts moving again as soon as it gets new orders. */
export function wakeFromTown(p: PartyState, now: number): void {
  if (p.activity.kind === 'town' && p.status === 'active') p.nextAt = now;
}

export function leaveTown(p: PartyState, now: number): ActionResult {
  if (p.activity.kind !== 'town') return fail('not_in_town', 'The party is not waiting in town');
  p.nextAt = now;
  return OK;
}

// ---------- city ----------

/** The city the party is standing in and can use, or null (travelling, fighting, in the wild). */
export function usableCity(p: PartyState, world: WorldDef): SiteDef | null {
  if (p.status !== 'active') return null;
  if (!['town', 'rest', 'start'].includes(p.activity.kind)) return null;
  const site = siteAt(world, p.pos);
  return site && site.kind === 'city' ? site : null;
}

export function sellPrice(item: Item): number {
  return item.value;
}

/** How far from a city (in hexes) the party can still trade with it: on it or right next to it. */
export const TRADE_RANGE = 1;

/** The city the party is close enough to trade with, or null. Works while travelling or hunting. */
export function tradeCity(p: PartyState, world: WorldDef): SiteDef | null {
  if (p.status !== 'active') return null;
  let best: SiteDef | null = null;
  for (const site of Object.values(world.sites)) {
    if (site.kind !== 'city') continue;
    const d = hexDistance(p.pos, site);
    if (d <= TRADE_RANGE && (!best || d < hexDistance(p.pos, best))) best = site;
  }
  return best;
}

/** The items a player may sell: the shared bag and the personal bags of characters they control. */
function sellableItems(p: PartyState, ids: Set<string>, viewer?: string) {
  const lists = [p.bag, ...p.members.map((m) => m.bag)];
  const chosen = lists.flatMap((l) => l.filter((i) => ids.has(i.id)));
  if (chosen.length !== ids.size) return fail('no_item', 'Some items are not in a bag');
  if (chosen.some((i) => i.favorite)) return fail('favorite', 'Favorites cannot be sold');
  const others = p.members.filter((m) => !canControl(m, viewer));
  if (others.some((m) => m.bag.some((i) => ids.has(i.id)))) return fail('not_yours', NOT_YOURS);
  return chosen;
}

export function sellItems(
  p: PartyState,
  world: WorldDef,
  itemIds: string[],
  viewer?: string,
): ActionResult {
  if (!tradeCity(p, world)) return fail('not_in_city', 'The party is not near a city');
  if (petIsOut(p)) return fail('pet_out', 'The pet is out on a trip');
  const ids = new Set(itemIds);
  if (ids.size === 0) return fail('no_item', 'Nothing selected');
  const chosen = sellableItems(p, ids, viewer);
  if ('ok' in chosen) return chosen;
  // The money is shared by every character, rounded down.
  splitGold(
    p.members,
    chosen.reduce((s, i) => s + sellPrice(i), 0),
  );
  p.bag = p.bag.filter((i) => !ids.has(i.id));
  for (const m of p.members) m.bag = m.bag.filter((i) => !ids.has(i.id));
  return OK;
}

export function buyItem(
  p: PartyState,
  world: WorldDef,
  stockId: string,
  cfg: Pick<SimConfig, 'bagSize'>,
  viewer?: string,
  now?: number,
): ActionResult {
  return tradeItems(p, world, [], [stockId], cfg, viewer, now);
}

/**
 * Sells and buys in one go: the items to sell are paid out as an even share to every character, the
 * shares of the characters the player controls pay for the purchases first, and the rest of the cost
 * comes from the player's spendable gold. Nothing changes unless all of it works.
 */
export function tradeItems(
  p: PartyState,
  world: WorldDef,
  itemIds: string[],
  stockIds: string[],
  cfg: Pick<SimConfig, 'bagSize'>,
  viewer?: string,
  now?: number,
): ActionResult {
  const city = tradeCity(p, world);
  if (!city) return fail('not_in_city', 'The party is not near a city');
  if (petIsOut(p)) return fail('pet_out', 'The pet is out on a trip');
  const ids = new Set(itemIds);
  if (ids.size !== itemIds.length) return fail('no_item', 'An item was chosen twice');
  if (ids.size === 0 && stockIds.length === 0) return fail('no_item', 'Nothing selected');
  const stock = cityStock(city, now, p.level);
  const wanted: ShopItem[] = [];
  for (const id of stockIds) {
    const entry = stock.find((s) => s.id === id);
    if (!entry) return fail('no_stock', 'The shop does not sell that');
    wanted.push(entry);
  }
  const chosen = sellableItems(p, ids, viewer);
  if ('ok' in chosen) return chosen;

  const soldFromShared = chosen.filter((i) => p.bag.includes(i)).length;
  if (p.bag.length - soldFromShared + wanted.length > bagCapacity(p, cfg)) {
    return fail('bag_full', 'The bag is full');
  }
  const sale = chosen.reduce((s, i) => s + sellPrice(i), 0);
  const shares = evenShares(p.members.length, sale);
  if (
    !payWithShares(
      p,
      shares,
      wanted.reduce((s, w) => s + w.price, 0),
      viewer,
    )
  ) {
    return fail('no_gold', 'Not enough gold');
  }
  p.members.forEach((m, i) => (m.gold += shares[i]!));
  p.bag = p.bag.filter((i) => !ids.has(i.id));
  for (const m of p.members) m.bag = m.bag.filter((i) => !ids.has(i.id));
  for (const entry of wanted) {
    p.counter += 1;
    p.bag.push(itemFromStock(entry, `b${p.counter}_${entry.id}`));
  }
  return OK;
}

export interface TeleportOption {
  siteId: string;
  name: string;
  cost: number;
}

/** One city of the world for the Cities tab. */
export interface CityEntry {
  id: string;
  name: string;
  /** The party is in or beside it: its quest board and shop are open. */
  here: boolean;
  visited: boolean;
  /** What a teleport there costs, measured from where the party is; null when it is not visited or is `here`. */
  teleportCost: number | null;
  /** Its quests by status for this party. */
  quests: { available: number; active: number; locked: number; completed: number };
}

/**
 * Every city with what the Cities tab shows; `canTeleport` says whether a teleport can be made now
 * (only while the party waits in a city).
 */
export function cityList(
  p: PartyState,
  world: WorldDef,
  cfg: SimConfig,
): { cities: CityEntry[]; canTeleport: boolean } {
  const near = tradeCity(p, world);
  const cities = Object.values(world.sites)
    .filter((s) => s.kind === 'city')
    .map((site): CityEntry => {
      const here = near?.id === site.id;
      const visited = p.visited.includes(site.id);
      const quests = { available: 0, active: 0, locked: 0, completed: 0 };
      for (const q of Object.values(world.quests)) {
        if (q.giver === site.id) quests[questAvailability(p, world, q).status] += 1;
      }
      return {
        id: site.id,
        name: site.name,
        here,
        visited,
        teleportCost:
          visited && !here
            ? cfg.teleportBaseCost + cfg.teleportCostPerHex * hexDistance(p.pos, site)
            : null,
        quests,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return { cities, canTeleport: !!usableCity(p, world) };
}

export function teleportOptions(p: PartyState, world: WorldDef, cfg: SimConfig): TeleportOption[] {
  const here = usableCity(p, world);
  if (!here) return [];
  return p.visited
    .filter((id) => id !== here.id && world.sites[id]?.kind === 'city')
    .map((id) => {
      const site = world.sites[id]!;
      return {
        siteId: id,
        name: site.name,
        cost: cfg.teleportBaseCost + cfg.teleportCostPerHex * hexDistance(here, site),
      };
    });
}

export function teleport(
  p: PartyState,
  world: WorldDef,
  cfg: SimConfig,
  siteId: string,
  now: number,
  viewer?: string,
): ActionResult {
  const here = usableCity(p, world);
  if (!here) return fail('not_in_city', 'The party is not in a city');
  const option = teleportOptions(p, world, cfg).find((o) => o.siteId === siteId);
  if (!option)
    return fail('no_destination', 'You can only teleport to other cities you have visited');
  if (spendableGold(p, viewer) < option.cost) return fail('no_gold', 'Not enough gold');
  const dest = world.sites[siteId]!;
  spendGold(p, viewer, option.cost);
  p.pos = { col: dest.col, row: dest.row };
  p.lastCity = dest.id;
  p.dungeon = null;
  p.activity = { kind: 'town', startedAt: now, ticks: cfg.teleportTicks };
  p.nextAt = now + cfg.teleportTicks * cfg.tickMs;
  return {
    ok: true,
    events: [
      { at: now, kind: 'teleport', payload: { from: here.name, to: dest.name, cost: option.cost } },
    ],
  };
}

/** Gives gold from one of the viewer's characters to any character in the party. */
export function sendGold(
  p: PartyState,
  fromId: string,
  toId: string,
  amount: number,
  viewer?: string,
): ActionResult {
  const from = findMember(p, fromId);
  const to = findMember(p, toId);
  if (!from || !to) return fail('no_member', 'No such character');
  if (!canControl(from, viewer)) return fail('not_yours', 'That character is not yours');
  if (from.id === to.id) return fail('bad_target', 'Pick another character');
  if (!Number.isInteger(amount) || amount < 1) return fail('bad_amount', 'Send at least 1 gold');
  if (from.gold < amount) return fail('no_gold', 'Not enough gold');
  from.gold -= amount;
  to.gold += amount;
  return OK;
}
