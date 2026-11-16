import { SKILLS } from './skills.ts';
import {
  classLevelOf,
  classPower,
  skillLevelOf,
  skillLevelPower,
  statusBonusRounds,
  summonLimitsOf,
} from './skill-levels.ts';
import { CLASS_NAMES, SKILL_TREE } from './skill-tree.ts';
import { trainFromFight, learnUnlocked } from './learning.ts';
import { mountSpeed, tentHealing } from './caravan-data.ts';
import { deliverPetGoods, recallPet, settlePet, type PetEmit } from './caravan.ts';
import { createRng, runCombat, weaponRange, type Rng, type UnitDef } from '@game/engine';
import { ARENAS, ROOM_SHIFT, withHiddenRoom } from './arenas.ts';
import { formationOf, isDefaultFormation, spawnTile } from './formation.ts';
import { addBonus, passiveEffects } from './passives.ts';
import {
  findPath,
  hexDistance,
  inWorld,
  isPassable,
  sameHex,
  shortestPaths,
  siteAt,
  terrainAt,
  overlayAt,
  tileIndex,
  zoneAt,
  type PathStep,
  type PathTree,
} from './hex.ts';
import { addToBag, bagCapacity, rollDrop } from './loot.ts';
import { MONSTERS, monsterUnit } from './monsters.ts';
import {
  activeQuest,
  currentObjectiveIndex,
  isQuestComplete,
  recordClear,
  recordKills,
  recordVisit,
  standingAt,
  recordReach,
  worldFor,
  zonesWithMonster,
} from './quests.ts';
import {
  addXp,
  memberGear,
  createMember,
  grantPoints,
  memberAttributes,
  memberDerived,
  monsterGold,
  monsterXp,
  normalizeMember,
} from './progression.ts';
import { handInQuests } from './delivery.ts';
import { splitGold } from './gold.ts';
import { loopIndexOf, nearestAreaHex } from './hunting.ts';
import { bandAt } from './level-zones.ts';
import { dungeonLocked, resolveRoom, rollChest, roomList } from './dungeon-rooms.ts';
import { DEFAULT_BAG_SIZE } from './types.ts';
import type {
  ClassId,
  Activity,
  AdvanceResult,
  EncounterDef,
  FeedEvent,
  Hex,
  Item,
  Member,
  MemberTemplate,
  PartyState,
  QuestDef,
  StageDef,
  QuestProgress,
  ReplayOut,
  SimConfig,
  Terrain,
  WorldDef,
  ZoneDef,
} from './types.ts';

export function defaultConfig(tickMs = 60_000): SimConfig {
  return {
    tickMs,
    dungeonLockTicks: 1440,
    roomTicks: 3,
    ticksPerRound: 5,
    jitterMs: Math.min(3000, Math.floor(tickMs / 4)),
    maxSteps: 1000,
    defeatGoldLossPct: 15,
    defeatItemLossPct: 7,
    reviveHpPct: 25,
    bagSize: DEFAULT_BAG_SIZE,
    restMinTicks: 10,
    restExtraTicks: 10,
    travelTicksPerHex: 10,
    pointsPerLevel: 1,
    townStayTicks: 60,
    teleportBaseCost: 25,
    teleportCostPerHex: 15,
    teleportTicks: 5,
    encounterRoad: 0.06,
    encounterWild: 0.25,
    encounterHunt: 0.6,
  };
}

/** Fills in fields older saved parties do not have. Idempotent. */
/**
 * Books used to teach one skill (`teaches`); they now open a class tree. An old book becomes the book of
 * the class its skill belongs to (it keeps its rarity and value; the name follows the class).
 */
export function migrateBook(it: { name: string; teachesClass?: ClassId; teaches?: string }): void {
  const old = (it as { teaches?: string }).teaches;
  if (old === undefined) return;
  delete (it as { teaches?: string }).teaches;
  const home = SKILL_TREE[old]?.home;
  if (home && !it.teachesClass) {
    it.teachesClass = home;
    it.name = `Book of the ${CLASS_NAMES[home]}`;
  }
}

export function normalizeParty(p: PartyState, world: WorldDef): PartyState {
  p.visited ??= [world.startCity];
  if (!p.visited.includes(p.lastCity)) p.visited.push(p.lastCity);
  p.quests ??= { active: [], completed: [] };
  // The order queue is gone: parties saved with one lose it (they are reset anyway).
  delete (p as { orders?: unknown }).orders;
  for (const m of p.members) normalizeMember(m, p.level);
  for (const it of [
    ...p.bag,
    ...p.members.flatMap((m) => m.bag),
    ...(p.pendingItems ?? []),
    ...(p.pet?.waiting ?? []),
    ...(p.pet?.trip?.items ?? []),
    ...(p.pet?.trip?.shopping ?? []),
  ]) {
    migrateBook(it);
  }
  // Gold used to be one pool for the party: share it evenly among the characters.
  const legacy = (p as { gold?: number }).gold;
  if (legacy !== undefined) {
    splitGold(p.members, legacy);
    delete (p as { gold?: number }).gold;
  }
  return p;
}

export interface CreatePartyOptions {
  id: string;
  name: string;
  members: MemberTemplate[];
  seed: number;
  now: number;
  world: WorldDef;
  /** The user who plays every character at the start. */
  ownerId?: string;
}

export function createParty(o: CreatePartyOptions): PartyState {
  if (o.members.length < 2 || o.members.length > 5) {
    throw new Error('A party has 2 to 5 members');
  }
  const city = o.world.sites[o.world.startCity];
  if (!city) throw new Error('World has no start city');
  return {
    id: o.id,
    name: o.name,
    status: 'active',
    seed: o.seed >>> 0,
    counter: 0,
    level: 1,
    xp: 0,
    pos: { col: city.col, row: city.row },
    lastCity: city.id,
    members: o.members.map((t, i) => {
      const m = createMember(i, t, 1);
      if (o.ownerId !== undefined) m.ownerId = o.ownerId;
      return m;
    }),
    bag: [],
    activity: { kind: 'start' },
    nextAt: o.now,
    dungeon: null,
    cleared: [],
    visited: [city.id],
    quests: { active: [], completed: [] },
    forcedRest: false,
    settings: { restBelowPct: 55 },
    stats: { fights: 0, wins: 0, defeats: 0, draws: 0 },
  };
}

// ---------- helpers ----------

interface Ctx {
  party: PartyState;
  world: WorldDef;
  cfg: SimConfig;
  rng: Rng;
  at: number;
  events: FeedEvent[];
  replays: ReplayOut[];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const petEmit =
  (ctx: Ctx): PetEmit =>
  (at, kind, payload) =>
    ctx.events.push({ at, kind, payload });

function emit(ctx: Ctx, kind: string, payload: Record<string, unknown>, replayKey?: string) {
  ctx.events.push({ at: ctx.at, kind, payload, ...(replayKey ? { replayKey } : {}) });
}

/** Walking a hex takes fewer ticks with a mount. */
const travelTicks = (ctx: Ctx, ticks: number) =>
  Math.max(1, Math.round(ticks / (1 + mountSpeed(ctx.party))));

function schedule(ctx: Ctx, ticks: number) {
  const jitter = ctx.cfg.jitterMs > 0 ? ctx.rng.int(0, ctx.cfg.jitterMs) : 0;
  ctx.party.nextAt = ctx.at + ticks * ctx.cfg.tickMs + jitter;
}

function maxes(p: PartyState, m: Member) {
  return memberDerived(m, p.level);
}

/** Share of the party's total health that is left (0..1). */
export function hpFraction(p: PartyState): number {
  let hp = 0;
  let max = 0;
  for (const m of p.members) {
    hp += m.alive ? m.hp : 0;
    max += maxes(p, m).maxHp;
  }
  return max > 0 ? hp / max : 0;
}

/** What a member fights with: the basic Attack (if it has it) and the skills it carries. */
function unitSkills(m: Member): string[] {
  return [
    ...(m.skills.includes('attack') ? ['attack'] : []),
    ...m.equipped.filter((id) => SKILLS[id]),
  ];
}

/** How much stronger the member's skill and class skill levels make each skill it carries. */
function skillMods(m: Member): Record<string, { power: number; rounds: number }> {
  const out: Record<string, { power: number; rounds: number }> = {};
  for (const id of m.equipped) {
    const node = SKILL_TREE[id];
    if (!node) continue;
    const level = classLevelOf(m, node.home);
    out[id] = {
      power: skillLevelPower(skillLevelOf(m, id)) * classPower(level),
      rounds: statusBonusRounds(level),
    };
  }
  return out;
}

export function memberUnit(p: PartyState, m: Member): UnitDef {
  const gear = memberGear(m);
  // Passives the hero knows: statuses on itself, auras for the party, stat bonuses.
  const passive = passiveEffects(m);
  const bonus = addBonus(gear.bonus, passive.bonus);
  // The default line places heroes on the arena spawns as always; a set formation names the tiles.
  const spot = isDefaultFormation(p) ? undefined : formationOf(p)[m.id];
  return {
    id: m.id,
    name: m.name,
    team: 'party',
    level: p.level,
    attributes: memberAttributes(m, p.level),
    model: 'hero',
    ...(spot ? { spawn: spawnTile(spot) } : {}),
    move: 3,
    ...(Object.keys(bonus).length ? { bonus } : {}),
    ...(passive.statuses.length ? { statuses: passive.statuses } : {}),
    ...(passive.auras.length ? { auras: passive.auras } : {}),
    ...(passive.summonBoostPct ? { summonBoostPct: passive.summonBoostPct } : {}),
    skills: unitSkills(m),
    skillMods: skillMods(m),
    summonLimits: summonLimitsOf(m),
    ai: m.ai,
    sprite: `${m.race}_${m.cls}`,
    weapon: gear.weapon ?? weaponRange(p.level, 'smash', 0.5),
    weaponKind: gear.kind,
    extraDamage: gear.extra,
    ...(gear.effects.length ? { effects: gear.effects } : {}),
    ...(gear.offWeapon ? { offWeapon: gear.offWeapon, offWeaponKind: gear.offKind } : {}),
    resist: gear.resist,
    hp: m.hp,
    mana: m.mana,
  };
}

/** An encounter lives on some ground: much likelier there, rare elsewhere. */
export const AT_HOME = 3;
export const AWAY = 0.15;
export function encounterWeight(e: EncounterDef, biome: Terrain): number {
  if (!e.biomes || e.biomes.length === 0) return e.weight;
  return e.weight * (e.biomes.includes(biome) ? AT_HOME : AWAY);
}

export function pickEncounter(rng: Rng, list: EncounterDef[], biome: Terrain): EncounterDef {
  const weights = list.map((e) => encounterWeight(e, biome));
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng.next() * total;
  for (const [i, e] of list.entries()) {
    r -= weights[i]!;
    if (r < 0) return e;
  }
  return list[list.length - 1]!;
}

/** Every member earns attribute points per level gained (auto-spent unless the player opted out). */
function grantLevelPoints(ctx: Ctx, levelsGained: number) {
  if (levelsGained <= 0) return;
  for (const m of ctx.party.members) grantPoints(m, levelsGained * ctx.cfg.pointsPerLevel);
}

// ---------- completing the current activity ----------

function applyFight(ctx: Ctx, a: Extract<Activity, { kind: 'fight' }>) {
  const p = ctx.party;
  const r = a.result;
  p.stats.fights += 1;
  for (const s of r.survivors) {
    const m = p.members.find((x) => x.id === s.id);
    if (m) {
      // Gear can change mid-fight, so never keep more than the member's current maximum.
      const d = maxes(p, m);
      m.hp = Math.min(s.hp, d.maxHp);
      m.mana = Math.min(s.mana, d.maxMana);
      m.alive = s.alive;
    }
  }

  // Using skills trains their class trees; reaching a level (and prerequisites) teaches new skills.
  const { learned, levelled } = trainFromFight(p.members, r.events, p.level);

  // Every won or lost fight moves the region difficulty (a draw does not).
  if (r.outcome !== 'draw') p.difficulty = nextDifficulty(p.difficulty ?? 1, r.outcome);

  const replayKey = `f${p.stats.fights}`;
  const payload: Record<string, unknown> = {
    title: a.title,
    context: a.context,
    outcome: r.outcome,
    rounds: r.rounds,
    level: a.level,
    boss: a.boss,
    difficulty: p.difficulty ?? 1,
    fallen: p.members.filter((m) => !m.alive).map((m) => m.name),
  };
  let pinned = a.boss;
  let levelsGained = 0;

  if (r.outcome === 'victory') {
    p.stats.wins += 1;
    const alive = p.members.filter((m) => m.alive);
    splitGold(alive.length ? alive : p.members, r.gold);
    // A full bag takes nothing: loot that does not fit stays behind.
    const picked: Item[] = [];
    const missed: string[] = [];
    for (const item of r.loot) {
      if (item.rarity === 'epic') pinned = true;
      if (addToBag(p.bag, item, bagCapacity(p, ctx.cfg))) picked.push(item);
      else missed.push(item.name);
    }
    levelsGained = addXp(p, r.xp);
    // A new character level can be the last thing a skill was waiting for.
    if (levelsGained > 0) {
      for (const m of p.members) {
        for (const skill of learnUnlocked(m, p.level)) learned.push({ member: m, skill });
      }
    }
    grantLevelPoints(ctx, levelsGained);
    recordKills(p, ctx.world, r.kills ?? {});
    payload.xp = r.xp;
    payload.gold = r.gold;
    payload.loot = picked.map((i) => ({ name: i.name, rarity: i.rarity, itemLevel: i.itemLevel }));
    if (missed.length) payload.missed = missed;
  } else if (r.outcome === 'draw') {
    p.stats.draws += 1;
    p.forcedRest = true;
  } else {
    p.stats.defeats += 1;
    pinned = true;
  }

  ctx.replays.push({
    key: replayKey,
    title: a.title,
    outcome: r.outcome,
    pinned,
    events: r.events,
  });
  emit(ctx, 'fight', payload, replayKey);
  if (Array.isArray(payload.missed)) emit(ctx, 'bag_full', { missed: payload.missed });
  if (levelsGained > 0) emit(ctx, 'level_up', { level: p.level, gained: levelsGained });
  for (const l of learned) {
    emit(ctx, 'skill_learned', {
      member: l.member.name,
      skill: l.skill,
      name: SKILL_TREE[l.skill]?.name ?? SKILLS[l.skill]?.name ?? l.skill,
    });
  }
  for (const l of levelled) {
    emit(ctx, 'skill_level', {
      member: l.member.name,
      skill: l.skill,
      name: SKILL_TREE[l.skill]?.name ?? l.skill,
      level: l.level,
      from: l.from,
      // Where the skill's class tree stands now, for the "while you were away" summary.
      classLevels: SKILL_TREE[l.skill]
        ? { [SKILL_TREE[l.skill]!.home]: classLevelOf(l.member, SKILL_TREE[l.skill]!.home) }
        : {},
    });
  }

  if (r.outcome === 'defeat') return handleDefeat(ctx);

  // Survivors carry on; the fallen are revived hurt and the party must rest.
  const fallen = p.members.filter((m) => !m.alive);
  for (const m of fallen) {
    m.alive = true;
    m.hp = Math.max(1, Math.ceil((maxes(p, m).maxHp * ctx.cfg.reviveHpPct) / 100));
  }
  if (fallen.length) p.forcedRest = true;

  if (r.outcome === 'victory' && p.dungeon) advanceDungeon(ctx);
  if (r.outcome === 'victory') settleQuests(ctx);
}

/**
 * Marks every taken quest whose objectives are all done. Nothing is paid: a done quest waits until it is
 * handed in at a city or by the carrier (see delivery.ts).
 */
function settleQuests(ctx: Ctx) {
  const p = ctx.party;
  for (const prog of [...p.quests.active]) {
    const def = ctx.world.quests[prog.id];
    if (!def) {
      p.quests.active = p.quests.active.filter((q) => q !== prog);
      continue;
    }
    if (prog.doneAt !== undefined || !isQuestComplete(def, prog)) continue;
    prog.doneAt = ctx.at;
    emit(ctx, 'quest_done', { questId: def.id, name: def.name });
  }
}

/** Hands in the done quests at the city the party stands in, as far as their items fit in the shared bag. */
function handInHere(ctx: Ctx) {
  const p = ctx.party;
  handInQuests(
    p,
    ctx.world,
    ctx.cfg,
    ctx.at,
    { into: p.bag, room: Math.max(0, bagCapacity(p, ctx.cfg) - p.bag.length) },
    (kind, payload) => emit(ctx, kind, payload),
  );
}

/** Items that were waiting for room (quest rewards) move to the shared bag as space appears. */
function deliverPending(ctx: Ctx) {
  const p = ctx.party;
  if (!p.pendingItems?.length) return;
  const delivered: string[] = [];
  while (p.pendingItems.length && addToBag(p.bag, p.pendingItems[0]!, bagCapacity(p, ctx.cfg))) {
    delivered.push(p.pendingItems.shift()!.name);
  }
  if (p.pendingItems.length === 0) delete p.pendingItems;
  if (delivered.length) emit(ctx, 'items_delivered', { items: delivered });
}

function advanceDungeon(ctx: Ctx) {
  const p = ctx.party;
  const d = p.dungeon!;
  const site = ctx.world.sites[d.siteId]!;
  const def = site.dungeon!;
  d.stage += 1;
  if (d.stage < def.stages.length) {
    emit(ctx, 'dungeon_progress', {
      siteId: site.id,
      name: site.name,
      stage: d.stage,
      total: def.stages.length,
    });
    return;
  }
  splitGold(p.members, def.rewardGold);
  const levelsGained = addXp(p, def.rewardXp);
  grantLevelPoints(ctx, levelsGained);
  const first = !p.cleared.includes(site.id);
  if (first) p.cleared.push(site.id);
  recordClear(p, ctx.world, site.id);
  p.dungeon = null;
  if (p.destination?.siteId === site.id) delete p.destination;
  // The chest: an epic piece for sure. It waits for bag room like a quest reward, never lost.
  const chest = rollChest(
    ctx.rng,
    def.level + (def.stages.at(-1)?.levelOffset ?? 0),
    site.kind === 'boss_dungeon',
    `c${p.stats.fights}_${site.id}_${ctx.at}`,
  );
  p.pendingItems = [...(p.pendingItems ?? []), ...chest];
  deliverPending(ctx);
  // The dungeon closes for a day, then can be run again.
  const reopensAt = ctx.at + ctx.cfg.dungeonLockTicks * ctx.cfg.tickMs;
  p.dungeonLocks = { ...(p.dungeonLocks ?? {}), [site.id]: reopensAt };
  emit(ctx, 'dungeon_cleared', {
    siteId: site.id,
    name: site.name,
    gold: def.rewardGold,
    xp: def.rewardXp,
    chest: chest.map((i) => ({ name: i.name, rarity: i.rarity, itemLevel: i.itemLevel })),
    reopensAt,
  });
  if (levelsGained > 0) emit(ctx, 'level_up', { level: p.level, gained: levelsGained });
  if (first) {
    for (const z of Object.values(ctx.world.zones)) {
      if (z.unlockedBy === site.id) emit(ctx, 'zone_unlocked', { zoneId: z.id, name: z.name });
    }
  }
}

function handleDefeat(ctx: Ctx) {
  const p = ctx.party;
  // Every character loses a share of the gold it carries.
  let goldLost = 0;
  for (const m of p.members) {
    const lose = Math.floor((m.gold * ctx.cfg.defeatGoldLossPct) / 100);
    m.gold -= lose;
    goldLost += lose;
  }
  const lost: Item[] = [];
  p.bag = p.bag.filter((item) => {
    if (item.favorite || !ctx.rng.chance(ctx.cfg.defeatItemLossPct)) return true;
    lost.push(item);
    return false;
  });
  const city = ctx.world.sites[p.lastCity]!;
  p.pos = { col: city.col, row: city.row };
  p.dungeon = null;
  syncDifficultyRegion(ctx);
  // The pet is teleported to the city the party respawns in and finishes its trip there.
  recallPet(p, ctx.world, ctx.cfg, ctx.at, petEmit(ctx));
  for (const m of p.members) {
    m.alive = true;
    m.hp = Math.max(1, Math.ceil((maxes(p, m).maxHp * ctx.cfg.reviveHpPct) / 100));
  }
  p.forcedRest = true;
  p.defeatsHere = (p.defeatsHere ?? 0) + 1;
  emit(ctx, 'defeat', {
    defeatsHere: p.defeatsHere,
    goldLost,
    itemsLost: lost.map((i) => i.name),
    city: city.name,
  });
}

function applyRest(ctx: Ctx) {
  const p = ctx.party;
  for (const m of p.members) {
    const d = maxes(p, m);
    m.hp = d.maxHp;
    m.mana = d.maxMana;
    m.alive = true;
  }
  p.forcedRest = false;
  const a = p.activity as Extract<Activity, { kind: 'rest' }>;
  emit(ctx, 'rest', { ticks: a.ticks, forced: a.forced });
}

/**
 * Whether the step the party just took ends in a fight. The chance comes from where it walks: low on a
 * road, higher in the wild, highest inside its hunting area (rates are fights per 10 ticks of walking,
 * so a slow hex has more chances than a quick one).
 */
function meetsEnemies(ctx: Ctx, step: { col: number; row: number; ticks: number }): boolean {
  const w = ctx.world;
  if (siteAt(w, step)) return false;
  const inArea = !!ctx.party.hunt?.tiles.some((t) => sameHex(t, step));
  const overlay = overlayAt(w, step);
  const rate = inArea
    ? ctx.cfg.encounterHunt
    : overlay === 'road' || overlay === 'bridge'
      ? ctx.cfg.encounterRoad
      : ctx.cfg.encounterWild;
  const chance = 1 - Math.pow(1 - rate, step.ticks / 10);
  return ctx.rng.next() < chance;
}

/** Returns true when a new activity was already scheduled (still travelling). */
function completeActivity(ctx: Ctx): boolean {
  const p = ctx.party;
  const a = p.activity;
  switch (a.kind) {
    case 'travel': {
      const step = a.path[a.i]!;
      p.pos = { col: step.col, row: step.row };
      a.i += 1;
      syncDifficultyRegion(ctx);
      recordReach(p, ctx.world);
      settleQuests(ctx);
      // On the way the party may run into monsters (not in a city or at a dungeon), and goes on after.
      if (meetsEnemies(ctx, step)) {
        emit(ctx, 'travel', { from: a.from, to: p.pos, hexes: a.i });
        startWildFight(ctx);
        return true;
      }
      if (a.i < a.path.length) {
        schedule(ctx, travelTicks(ctx, a.path[a.i]!.ticks));
        return true;
      }
      emit(ctx, 'travel', { from: a.from, to: p.pos, hexes: a.path.length });
      const site = siteAt(ctx.world, p.pos);
      if (site) {
        emit(ctx, 'arrive', { siteId: site.id, name: site.name, kind: site.kind });
        recordVisit(p, ctx.world, site.id);
        settleQuests(ctx);
        if (site.kind === 'city') {
          p.lastCity = site.id;
          if (!p.visited.includes(site.id)) p.visited.push(site.id);
          // Sent here on purpose: the finished quests are handed in (as far as they fit).
          if (p.destination?.siteId === site.id) {
            handInHere(ctx);
            delete p.destination;
          }
          // Arrived on purpose: wait in town so the player can shop and manage before moving on.
          if (a.toSite === site.id) {
            p.activity = { kind: 'town', startedAt: ctx.at, ticks: ctx.cfg.townStayTicks };
            schedule(ctx, ctx.cfg.townStayTicks);
            return true;
          }
        }
      }
      return false;
    }
    case 'fight':
      applyFight(ctx, a);
      return false;
    case 'rest':
      applyRest(ctx);
      return false;
    case 'room':
      applyRoom(ctx, a);
      return false;
    default:
      return false;
  }
}

// ---------- starting the next activity ----------

function restAllowed(ctx: Ctx): boolean {
  const d = ctx.party.dungeon;
  if (!d) return true;
  const def = ctx.world.sites[d.siteId]!.dungeon!;
  if (def.restPolicy === 'free') return true;
  if (def.restPolicy === 'limited') return d.restsUsed < (def.restLimit ?? 0);
  return false;
}

function startRest(ctx: Ctx, forced: boolean) {
  const p = ctx.party;
  const missing = 1 - hpFraction(p);
  const base = ctx.cfg.restMinTicks + Math.round(ctx.cfg.restExtraTicks * clamp(missing, 0, 1));
  // A tent speeds up recovery.
  const ticks = Math.max(1, Math.round(base / (1 + tentHealing(p))));
  if (p.dungeon && !forced) p.dungeon.restsUsed += 1;
  p.activity = { kind: 'rest', startedAt: ctx.at, ticks, forced };
  schedule(ctx, ticks);
}

function startTravel(ctx: Ctx, path: PathStep[], toSite: string | null) {
  const p = ctx.party;
  p.activity = { kind: 'travel', from: { ...p.pos }, toSite, path, i: 0 };
  schedule(ctx, travelTicks(ctx, path[0]!.ticks));
}

interface FightSpec {
  encounter: EncounterDef;
  level: number;
  context: 'wild' | 'dungeon';
  title: string;
  boss: boolean;
  xpMult: number;
  /** Multiplies how many monsters each spawn brings (wild fights: the region difficulty). */
  difficulty?: number;
  /** Monsters waiting in a hidden room behind the party (dungeon fights). */
  ambush?: StageDef['ambush'];
}

/** The region difficulty rules. */
export const DIFFICULTY = { start: 1, win: 0.05, loss: 0.1, min: 0.7, max: 2 } as const;
/** The most monsters a fight can have at x1.0, and at any difficulty. */
const BASE_ENEMIES = 6;
/** How many levels below the fight the monsters of a hidden room are. */
const AMBUSH_LEVELS_DOWN = 2;
const MAX_ENEMIES = 10;

/** The difficulty after a won or lost fight (kept to two decimals so steps never drift). */
export function nextDifficulty(d: number, outcome: 'victory' | 'defeat'): number {
  const step = outcome === 'victory' ? DIFFICULTY.win : -DIFFICULTY.loss;
  const v = Math.round((d + step) * 100) / 100;
  return Math.max(DIFFICULTY.min, Math.min(DIFFICULTY.max, v));
}

/**
 * How many monsters a spawn brings at a difficulty: the count times the difficulty, the fraction
 * a chance for one more (no extra roll at x1.0). Always at least 1.
 */
export function scaledCount(base: number, difficulty: number, rng: Rng): number {
  if (difficulty === 1) return base;
  const v = base * difficulty;
  const whole = Math.floor(v);
  const frac = v - whole;
  return Math.max(1, whole + (frac > 0 && rng.next() < frac ? 1 : 0));
}

/** Entering another region puts the difficulty back to x1.0 (and says so if it had moved). */
function syncDifficultyRegion(ctx: Ctx) {
  const p = ctx.party;
  const region = zoneAt(ctx.world, p.pos);
  if (p.difficultyRegion === region) return;
  const before = p.difficulty ?? 1;
  const had = p.difficultyRegion !== undefined;
  p.difficultyRegion = region;
  p.difficulty = DIFFICULTY.start;
  if (had && before !== DIFFICULTY.start) {
    emit(ctx, 'difficulty_reset', {
      region,
      name: ctx.world.zones[region]?.name ?? region,
      from: before,
    });
  }
}

function startFight(ctx: Ctx, f: FightSpec) {
  const p = ctx.party;
  const size = p.members.length;
  const adj = size >= 5 ? 1 : size <= 2 ? -1 : 0;
  const diff = f.difficulty ?? 1;
  const enemies: UnitDef[] = [];
  const templates: string[] = [];
  for (const spawn of f.encounter.monsters) {
    const t = MONSTERS[spawn.template];
    if (!t) throw new Error(`Unknown monster ${spawn.template}`);
    const base = clamp(ctx.rng.int(spawn.min, spawn.max) + (spawn.max > 1 ? adj : 0), 1, 6);
    const count = scaledCount(base, diff, ctx.rng);
    for (let i = 0; i < count; i++) {
      enemies.push(monsterUnit(t, `e${enemies.length}`, f.level));
      templates.push(spawn.template);
    }
  }
  // At x1.0 a fight has at most 6 monsters; harder fights may bring up to 10.
  enemies.length = Math.min(
    enemies.length,
    Math.max(BASE_ENEMIES, Math.min(MAX_ENEMIES, Math.round(BASE_ENEMIES * diff))),
  );
  templates.length = enemies.length;
  const kills: Record<string, number> = {};
  for (const t of templates) kills[t] = (kills[t] ?? 0) + 1;

  const plain = ARENAS[f.encounter.arena];
  if (!plain) throw new Error(`Unknown arena ${f.encounter.arena}`);
  // An ambush: the arena gets a room behind the party, and its monsters wait inside.
  const arena = f.ambush ? withHiddenRoom(plain) : plain;
  let heroes = p.members.map((m) => memberUnit(p, m));
  if (f.ambush) {
    heroes = heroes.map((u) =>
      u.spawn ? { ...u, spawn: { x: u.spawn.x + ROOM_SHIFT, y: u.spawn.y } } : u,
    );
    let waiting = 0;
    for (const spawn of f.ambush.monsters) {
      const t = MONSTERS[spawn.template];
      if (!t || (t.size ?? 1) > 1) continue;
      const count = ctx.rng.int(spawn.min, spawn.max);
      for (let i = 0; i < count && waiting < 6; i++, waiting++) {
        // One of the monsters of the fight waits in the room instead of standing in sight (so the
        // fight has as many monsters as it would, some coming from behind). With none to spare, a
        // weaker one (two levels down) is added.
        const inSight = enemies.filter((e) => !e.room);
        const moved = [...inSight]
          .reverse()
          .find((e) => templates[enemies.indexOf(e)] === spawn.template);
        if (moved && inSight.length > 1) {
          moved.room = 'vault';
          continue;
        }
        enemies.push({
          ...monsterUnit(t, `e${enemies.length}`, Math.max(1, f.level - AMBUSH_LEVELS_DOWN)),
          room: 'vault',
        });
        templates.push(spawn.template);
        kills[spawn.template] = (kills[spawn.template] ?? 0) + 1;
      }
    }
  }
  const result = runCombat({
    seed: ctx.rng.int(1, 0x7fffffff),
    arena,
    units: [...heroes, ...enemies],
    skills: SKILLS,
    ...(f.ambush ? { roomTriggers: { vault: f.ambush.trigger } } : {}),
  });

  let xp = 0;
  let gold = 0;
  const loot: Item[] = [];
  enemies.forEach((e, i) => {
    xp += Math.round(monsterXp(e.level) * f.xpMult);
    gold += monsterGold(e.level) + ctx.rng.int(0, 2);
    const drop = rollDrop(ctx.rng, e.level, `i${p.stats.fights}_${i}_${ctx.at}`);
    if (drop) loot.push(drop);
  });

  p.activity = {
    kind: 'fight',
    context: f.context,
    title: f.title,
    boss: f.boss,
    level: f.level,
    startedAt: ctx.at,
    result: {
      outcome: result.outcome,
      rounds: result.rounds,
      survivors: result.units
        .filter((u) => u.team === 'party' && !u.summon)
        .map((u) => ({ id: u.id, hp: u.hp, mana: u.mana, alive: u.alive })),
      xp,
      gold,
      loot,
      kills,
      events: result.events,
    },
  };
  schedule(ctx, Math.max(1, result.rounds) * ctx.cfg.ticksPerRound);
}

/** The next room of the dungeon: a fight, or a room that resolves on its own (or a mimic). */
function startDungeonRoom(ctx: Ctx) {
  const p = ctx.party;
  const d = p.dungeon!;
  const site = ctx.world.sites[d.siteId]!;
  const def = site.dungeon!;
  const stage = def.stages[d.stage]!;
  const level = def.level + stage.levelOffset;
  let title = `${site.name}: ${stage.name}`;
  if (stage.kind && stage.kind !== 'fight') {
    const room = resolveRoom(p, ctx.rng, stage, level, site.id, `r${p.counter}_${d.stage}`);
    if (room !== 'mimic') {
      p.activity = { kind: 'room', startedAt: ctx.at, ticks: ctx.cfg.roomTicks, title, room };
      schedule(ctx, ctx.cfg.roomTicks);
      return;
    }
    title = `${site.name}: ${stage.name} (a mimic!)`;
  }
  startFight(ctx, {
    encounter: stage.encounter,
    level: stage.kind === 'curio' ? level + 1 : level,
    context: 'dungeon',
    title,
    boss: !!stage.boss,
    xpMult: 1,
    ...(stage.ambush ? { ambush: stage.ambush } : {}),
  });
}

/** A room without a fight is over: its health, mana, gold and loot land, and the party walks on. */
function applyRoom(ctx: Ctx, a: Extract<Activity, { kind: 'room' }>) {
  const p = ctx.party;
  const r = a.room;
  for (const m of p.members) {
    if (!m.alive) continue;
    const d = maxes(p, m);
    if (r.hp[m.id]) m.hp = Math.max(1, Math.min(d.maxHp, m.hp + r.hp[m.id]!));
    if (r.mana[m.id]) m.mana = Math.max(0, Math.min(d.maxMana, m.mana + r.mana[m.id]!));
  }
  if (r.gold > 0)
    splitGold(
      p.members.filter((m) => m.alive),
      r.gold,
    );
  const picked: string[] = [];
  const missed: string[] = [];
  for (const item of r.items) {
    if (addToBag(p.bag, item, bagCapacity(p, ctx.cfg))) picked.push(item.name);
    else missed.push(item.name);
  }
  // What the room did, for the corridor view: hurt, healed, loot or nothing.
  const deltas = Object.values(r.hp);
  const effect = deltas.some((v) => v < 0)
    ? 'hurt'
    : deltas.some((v) => v > 0) || Object.keys(r.mana).length
      ? 'heal'
      : r.gold > 0 || r.items.length
        ? 'loot'
        : 'none';
  emit(ctx, 'dungeon_room', {
    effect,
    siteId: r.siteId,
    kind: r.kind,
    name: r.name,
    text: r.text,
    gold: r.gold,
    items: picked,
    ...(missed.length ? { missed } : {}),
    dodged: r.dodged,
  });
  if (p.dungeon) advanceDungeon(ctx);
}

/** `template` biases the encounter towards one that contains that monster (for kill quests). */
function startWildFight(ctx: Ctx, template?: string) {
  const p = ctx.party;
  const zone = ctx.world.zones[zoneAt(ctx.world, p.pos)]!;
  let pool = zone.encounters;
  if (template) {
    const wanted = pool.filter((e) => e.monsters.some((m) => m.template === template));
    if (wanted.length > 0) pool = wanted;
  }
  const encounter = pickEncounter(ctx.rng, pool, terrainAt(ctx.world, p.pos));
  // The land sets the level: a random level inside the level zone's band.
  const band = bandAt(ctx.world, p.pos);
  const level = ctx.rng.int(band.minLevel, band.maxLevel);
  // Hunting far below your level pays less, nudging players onward.
  const xpMult = Math.max(0.1, 1 - 0.15 * Math.max(0, p.level - band.maxLevel));
  syncDifficultyRegion(ctx);
  startFight(ctx, {
    encounter,
    level,
    context: 'wild',
    title: `${band.name}: ${encounter.name}`,
    boss: false,
    xpMult,
    difficulty: p.difficulty ?? 1,
  });
}

/** The encounters of a zone that a hunt is after: those with the monster, or all of them. */
function huntPool(zone: ZoneDef, template?: string): EncounterDef[] {
  if (!template) return zone.encounters;
  const wanted = zone.encounters.filter((e) => e.monsters.some((m) => m.template === template));
  return wanted.length > 0 ? wanted : zone.encounters;
}

/** How much of a pool lives on this ground (1 = all of it, 0 = none; untagged lives anywhere). */
export function homeShare(pool: EncounterDef[], biome: Terrain): number {
  const total = pool.reduce((s, e) => s + e.weight, 0);
  if (total === 0) return 1;
  const home = pool
    .filter((e) => !e.biomes || e.biomes.length === 0 || e.biomes.includes(biome))
    .reduce((s, e) => s + e.weight, 0);
  return home / total;
}

/**
 * A nearby wild hex whose zone suits the party's level, reachable at the least travel time. Ground
 * the zone's monsters do not live on costs extra (much more when hunting one monster), so the
 * party stops where what it hunts is found.
 */
export function findHuntingSpot(
  world: WorldDef,
  from: Hex,
  level: number,
  cleared: readonly string[],
  ticksPerHex: number,
  opts: { zones?: string[]; maxDistance?: number; template?: string } = {},
): { hex: Hex; path: PathStep[] } | null {
  const tree = shortestPaths(world, from, cleared, ticksPerHex);
  let best: { hex: Hex; score: number } | null = null;
  const maxDistance = opts.maxDistance ?? 5;
  for (let row = 0; row < world.height; row++) {
    for (let col = 0; col < world.width; col++) {
      const hex = { col, row };
      if (hexDistance(from, hex) > maxDistance || sameHex(from, hex)) continue;
      const ticks = tree.dist[tileIndex(world, hex)]!;
      if (ticks === Infinity || siteAt(world, hex)) continue;
      const zone = world.zones[zoneAt(world, hex)]!;
      if (opts.zones && !opts.zones.includes(zone.id)) continue;
      const away = 1 - homeShare(huntPool(zone, opts.template), terrainAt(world, hex));
      const score =
        ticks + levelMismatch(bandAt(world, hex), level) + (opts.template ? 40 : 6) * away;
      if (!best || score < best.score) best = { hex, score };
    }
  }
  return best ? { hex: best.hex, path: tree.pathTo(best.hex)! } : null;
}

/**
 * How badly a level band suits a party level, in travel ticks. The best band tops out one level
 * above the party: monsters higher than that are dangerous, a band far below pays little.
 */
export function levelMismatch(band: { minLevel: number; maxLevel: number }, level: number): number {
  return (
    40 * Math.max(0, band.maxLevel - 1 - level) +
    25 * Math.max(0, level - band.maxLevel - 1) +
    4 * Math.abs(band.maxLevel - 1 - level)
  );
}

/**
 * A band the party can hunt in as it is: no monster more than one level above the party, and the
 * top of the band no more than two levels below it.
 */
export function bandFits(band: { minLevel: number; maxLevel: number }, level: number): boolean {
  return level >= band.maxLevel - 1 && level <= band.maxLevel + 2;
}

function startHunting(ctx: Ctx) {
  const p = ctx.party;
  const onSite = !!siteAt(ctx.world, p.pos);
  // From a site, or when the party outgrew (or is not ready for) the zone it stands in, it walks
  // to a zone that fits its level.
  if (onSite || !bandFits(bandAt(ctx.world, p.pos), p.level)) {
    const spot = findHuntingSpot(ctx.world, p.pos, p.level, p.cleared, ctx.cfg.travelTicksPerHex, {
      maxDistance: HUNT_SEARCH,
    });
    const better = spot && (onSite || bandFits(bandAt(ctx.world, spot.hex), p.level));
    if (spot && better && spot.path.length > 0) return startTravel(ctx, spot.path, null);
  }
  startWildFight(ctx);
}

/** How far (in hexes) an idle party looks for a zone that fits its level. */
const HUNT_SEARCH = 12;

type OrderResult = 'started' | 'retry' | 'none';
type Drop = (reason?: string) => 'retry';

/** Travels to a zone where the monster lives and hunts it there. */
function huntFor(ctx: Ctx, template: string, drop: Drop): OrderResult {
  const p = ctx.party;
  const zones = zonesWithMonster(ctx.world, template, p.cleared).map((z) => z.id);
  if (zones.length === 0) return drop('unreachable');
  const inZone = !siteAt(ctx.world, p.pos) && zones.includes(zoneAt(ctx.world, p.pos));
  if (inZone) {
    // In the right region, but the monster may live on other ground: move there if it is near.
    const zone = ctx.world.zones[zoneAt(ctx.world, p.pos)]!;
    const fits = homeShare(huntPool(zone, template), terrainAt(ctx.world, p.pos));
    // A level zone with monsters above the party is also worth leaving for one that fits.
    const bandOk = bandFits(bandAt(ctx.world, p.pos), p.level);
    if (fits < 0.5 || !bandOk) {
      const near = findHuntingSpot(
        ctx.world,
        p.pos,
        p.level,
        p.cleared,
        ctx.cfg.travelTicksPerHex,
        {
          zones: [zone.id],
          maxDistance: 10,
          template,
        },
      );
      const nearFits = near && homeShare(huntPool(zone, template), terrainAt(ctx.world, near.hex));
      const nearBand = near && bandFits(bandAt(ctx.world, near.hex), p.level);
      if (near && near.path.length > 0 && (nearFits! > fits || (!bandOk && nearBand))) {
        startTravel(ctx, near.path, null);
        return 'started';
      }
    }
    startWildFight(ctx, template);
    return 'started';
  }
  const spot = findHuntingSpot(ctx.world, p.pos, p.level, p.cleared, ctx.cfg.travelTicksPerHex, {
    zones,
    maxDistance: 40,
    template,
  });
  if (!spot) return drop('unreachable');
  startTravel(ctx, spot.path, null);
  return 'started';
}

/**
 * Walks to a place and, for a dungeon that is not cleared yet, goes in. `finishGoto` is true for a
 * plain "go to" order, which is done once the party is standing in a city or a cleared dungeon.
 */
function goToSite(ctx: Ctx, siteId: string, drop: Drop, finishGoto: boolean): OrderResult {
  const p = ctx.party;
  const site = ctx.world.sites[siteId];
  if (!site) return drop('unknown_site');
  // A boss dungeon needs its quest the first time; once cleared it can be run again without it.
  if (site.requiresQuest && !activeQuest(p, site.requiresQuest) && !p.cleared.includes(site.id)) {
    return drop('quest_required');
  }

  if (p.pos.col === site.col && p.pos.row === site.row) {
    // A cleared dungeon the player sends the party to again is run again once it has reopened.
    const again = finishGoto && site.kind !== 'city' && !dungeonLocked(p, site.id, ctx.at);
    if (site.kind === 'city' || (p.cleared.includes(site.id) && !again)) {
      // Standing in the city the party was sent to: the finished quests are handed in.
      if (finishGoto && site.kind === 'city') handInHere(ctx);
      return finishGoto ? drop() : drop('done');
    }
    p.dungeon = { siteId: site.id, stage: 0, restsUsed: 0 };
    emit(ctx, 'enter_dungeon', {
      siteId: site.id,
      name: site.name,
      stages: site.dungeon!.stages.length,
      recommendedLevel: site.dungeon!.level,
      rooms: roomList(site.dungeon!),
    });
    startDungeonRoom(ctx);
    return 'started';
  }
  const path = findPath(
    ctx.world,
    p.pos,
    { col: site.col, row: site.row },
    p.cleared,
    ctx.cfg.travelTicksPerHex,
  );
  if (!path || path.length === 0) return drop('unreachable');
  startTravel(ctx, path, site.id);
  return 'started';
}

/** The place the player sent the party to: a city or a dungeon. */
function handleDestination(ctx: Ctx): OrderResult {
  const p = ctx.party;
  const d = p.destination;
  if (!d) return 'none';
  const drop: Drop = (reason) => {
    delete p.destination;
    if (reason && reason !== 'done') emit(ctx, 'order_failed', { siteId: d.siteId, reason });
    return 'retry';
  };
  return goToSite(ctx, d.siteId, drop, true);
}

/** How long (in ticks) it takes to reach what a quest asks for next; Infinity when it cannot be reached. */
function questTicks(ctx: Ctx, tree: PathTree, def: QuestDef, prog: QuestProgress): number {
  const p = ctx.party;
  const obj = def.objectives[currentObjectiveIndex(def, prog)];
  if (!obj) return Infinity;
  if (obj.type === 'kill') {
    const zones = zonesWithMonster(ctx.world, obj.template, p.cleared).map((z) => z.id);
    if (zones.length === 0) return Infinity;
    if (!siteAt(ctx.world, p.pos) && zones.includes(zoneAt(ctx.world, p.pos))) return 0;
    const spot = findHuntingSpot(ctx.world, p.pos, p.level, p.cleared, ctx.cfg.travelTicksPerHex, {
      zones,
      maxDistance: 40,
      template: obj.template,
    });
    return spot ? spot.path.reduce((sum, st) => sum + st.ticks, 0) : Infinity;
  }
  const target = obj.type === 'reach' ? obj.hex : ctx.world.sites[obj.siteId];
  if (!target) return Infinity;
  if (sameHex(p.pos, target)) return 0;
  return tree.dist[tileIndex(ctx.world, target)] ?? Infinity;
}

/** Works on the enabled quest whose next target is the closest (by walking time). */
function handleQuests(ctx: Ctx, skip: Set<string>): OrderResult {
  const p = ctx.party;
  let tree: PathTree | undefined;
  let best: { def: QuestDef; prog: QuestProgress; ticks: number } | null = null;
  for (const prog of p.quests.active) {
    if (prog.enabled === false || prog.doneAt !== undefined || skip.has(prog.id)) continue;
    const def = ctx.world.quests[prog.id];
    if (!def) continue;
    if (currentObjectiveIndex(def, prog) === -1) {
      settleQuests(ctx);
      return 'retry';
    }
    tree ??= shortestPaths(ctx.world, p.pos, p.cleared, ctx.cfg.travelTicksPerHex);
    const ticks = questTicks(ctx, tree, def, prog);
    if (ticks < Infinity && (!best || ticks < best.ticks)) best = { def, prog, ticks };
  }
  if (!best) return 'none';
  const { def, prog } = best;
  // A quest that cannot be worked on right now is left alone for this decision.
  const drop: Drop = () => {
    skip.add(def.id);
    return 'retry';
  };
  const obj = def.objectives[currentObjectiveIndex(def, prog)]!;
  if (obj.type === 'kill') return huntFor(ctx, obj.template, drop);
  if (obj.type === 'visit' && standingAt(ctx.world, p, obj.siteId)) {
    recordVisit(p, ctx.world, obj.siteId);
    settleQuests(ctx);
    return 'retry';
  }
  if (obj.type === 'clear' && p.cleared.includes(obj.siteId)) {
    // Already cleared before the quest was taken: the objective is met.
    recordClear(p, ctx.world, obj.siteId);
    settleQuests(ctx);
    return 'retry';
  }
  if (obj.type === 'reach') {
    if (sameHex(p.pos, obj.hex)) {
      recordReach(p, ctx.world);
      settleQuests(ctx);
      return 'retry';
    }
    const path = findPath(ctx.world, p.pos, obj.hex, p.cleared, ctx.cfg.travelTicksPerHex);
    if (!path || path.length === 0) return drop('unreachable');
    startTravel(ctx, path, null);
    return 'started';
  }
  return goToSite(ctx, obj.siteId, drop, false);
}

/**
 * The hunting area. One hex: walk there and fight in place, fight after fight. Several: walk the loop
 * (one hex at a time, as the party moves it may meet enemies on every step, see `meetsEnemies`). A party
 * that is not in the area first walks to its nearest hex.
 */
function huntArea(ctx: Ctx): OrderResult {
  const p = ctx.party;
  const h = p.hunt;
  if (!h) return 'none';
  const area = h.tiles;
  if (area.some((t) => !isPassable(ctx.world, t, p.cleared))) {
    delete p.hunt;
    return 'retry';
  }
  const walk = (to: Hex): OrderResult => {
    const path = findPath(ctx.world, p.pos, to, p.cleared, ctx.cfg.travelTicksPerHex);
    if (!path || path.length === 0) {
      delete p.hunt;
      return 'retry';
    }
    startTravel(ctx, path, null);
    return 'started';
  };
  if (area.length === 1) {
    if (!sameHex(p.pos, area[0]!)) return walk(area[0]!);
    startWildFight(ctx);
    return 'started';
  }
  const here = sameHex(p.pos, h.patrol[h.at] ?? { col: -1, row: -1 })
    ? h.at
    : loopIndexOf(h.patrol, p.pos);
  if (here < 0) {
    const near = nearestAreaHex(ctx.world, p.pos, area, p.cleared, ctx.cfg.travelTicksPerHex);
    if (!near) {
      delete p.hunt;
      return 'retry';
    }
    return walk(near);
  }
  h.at = (here + 1) % h.patrol.length;
  return walk(h.patrol[h.at]!);
}

/** What the party does next: rest if hurt, finish a dungeon, then the destination, quests and the hunting area. */
function decide(ctx: Ctx) {
  const p = ctx.party;
  const skip = new Set<string>();
  for (let guard = 0; guard < 8; guard++) {
    if (p.forcedRest) return startRest(ctx, true);
    if (hpFraction(p) * 100 < p.settings.restBelowPct && restAllowed(ctx)) {
      return startRest(ctx, false);
    }
    if (p.dungeon) return startDungeonRoom(ctx);
    const d = handleDestination(ctx);
    if (d === 'started') return;
    if (d === 'retry') continue;
    const q = handleQuests(ctx, skip);
    if (q === 'started') return;
    if (q === 'retry') continue;
    const h = huntArea(ctx);
    if (h === 'started') return;
    if (h === 'retry') continue;
    return startHunting(ctx);
  }
  startHunting(ctx);
}

// ---------- public entry point ----------

function stepRng(p: PartyState): Rng {
  return createRng((p.seed ^ Math.imul(p.counter + 1, 0x9e3779b1)) >>> 0);
}

/**
 * Advances a party up to `now`, completing every activity that finished since its last update
 * (bounded by cfg.maxSteps). Pure and deterministic: nothing is mutated and the same inputs always
 * give the same results. Returns the new state, the feed events and the replays produced.
 */
export function advance(
  input: PartyState,
  now: number,
  world: WorldDef,
  cfg: SimConfig,
): AdvanceResult {
  const party = normalizeParty(structuredClone(input), world);
  // The dungeons the party's quests made appear are part of its world.
  world = worldFor(world, party);
  const events: FeedEvent[] = [];
  const replays: ReplayOut[] = [];
  let steps = 0;
  while (
    party.status === 'active' &&
    party.nextAt !== null &&
    party.nextAt <= now &&
    steps < cfg.maxSteps
  ) {
    steps += 1;
    const ctx: Ctx = { party, world, cfg, rng: stepRng(party), at: party.nextAt, events, replays };
    party.counter += 1;
    // A teleport or a move made outside the loop may have changed the region.
    syncDifficultyRegion(ctx);
    settlePet(party, world, cfg, ctx.at, petEmit(ctx));
    deliverPetGoods(party, cfg, ctx.at, petEmit(ctx));
    deliverPending(ctx);
    const rescheduled = completeActivity(ctx);
    if (!rescheduled && party.status === 'active') decide(ctx);
  }
  // The pet keeps travelling while the party's own activity is still running.
  if (party.status === 'active') {
    const emitAt: PetEmit = (at, kind, payload) => events.push({ at, kind, payload });
    settlePet(party, world, cfg, now, emitAt);
    deliverPetGoods(party, cfg, now, emitAt);
  }
  return { party, events, replays };
}

export { inWorld };
