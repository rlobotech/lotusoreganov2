import { SKILLS } from './skills.ts';
import {
  schoolLevelOf,
  schoolPower,
  skillLevelOf,
  skillLevelPower,
  statusBonusRounds,
  summonLimitsOf,
} from './skill-levels.ts';
import { SKILL_TREE } from './skill-tree.ts';
import { trainFromFight, learnUnlocked } from './learning.ts';
import { makeCaravanItem, mountSpeed, tentHealing } from './caravan-data.ts';
import { deliverPetGoods, recallPet, settlePet, type PetEmit } from './caravan.ts';
import { createRng, runCombat, weaponRange, type Rng, type UnitDef } from '@game/engine';
import { ARENAS } from './arenas.ts';
import {
  findPath,
  hexDistance,
  inWorld,
  isPassable,
  sameHex,
  shortestPaths,
  siteAt,
  terrainAt,
  tileIndex,
  zoneAt,
  type PathStep,
} from './hex.ts';
import { addToBag, bagCapacity, gearOf, rollDrop, shopItem } from './loot.ts';
import { MONSTERS, monsterUnit } from './monsters.ts';
import {
  activeQuest,
  currentObjectiveIndex,
  isQuestComplete,
  recordClear,
  recordKills,
  recordVisit,
  standingAt,
  zonesWithMonster,
} from './quests.ts';
import {
  addXp,
  memberGear,
  CLASSES,
  createMember,
  grantPoints,
  memberAttributes,
  memberDerived,
  monsterGold,
  monsterXp,
  normalizeMember,
} from './progression.ts';
import { partyGold, splitGold } from './gold.ts';
import { DEFAULT_BAG_SIZE } from './types.ts';
import type {
  Activity,
  AdvanceResult,
  EncounterDef,
  FeedEvent,
  Hex,
  Item,
  Member,
  MemberTemplate,
  Order,
  PartyState,
  ReplayOut,
  SimConfig,
  Terrain,
  WorldDef,
  ZoneDef,
} from './types.ts';

export function defaultConfig(tickMs = 60_000): SimConfig {
  return {
    tickMs,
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
  };
}

/** Fills in fields older saved parties do not have. Idempotent. */
export function normalizeParty(p: PartyState, world: WorldDef): PartyState {
  p.visited ??= [world.startCity];
  if (!p.visited.includes(p.lastCity)) p.visited.push(p.lastCity);
  p.quests ??= { active: [], completed: [] };
  for (const m of p.members) normalizeMember(m);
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
  mode?: 'standard' | 'hardcore';
  members: MemberTemplate[];
  seed: number;
  now: number;
  world: WorldDef;
  /** The user who plays every character at the start. */
  ownerId?: string;
}

export function createParty(o: CreatePartyOptions): PartyState {
  if (o.members.length < 2 || o.members.length > 6) {
    throw new Error('A party has 2 to 6 members');
  }
  const city = o.world.sites[o.world.startCity];
  if (!city) throw new Error('World has no start city');
  return {
    id: o.id,
    name: o.name,
    mode: o.mode ?? 'standard',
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
    orders: [],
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

/** How much stronger the member's skill and school levels make each skill it carries. */
function skillMods(m: Member): Record<string, { power: number; rounds: number }> {
  const out: Record<string, { power: number; rounds: number }> = {};
  for (const id of m.equipped) {
    const node = SKILL_TREE[id];
    if (!node) continue;
    const school = Math.max(...node.schools.map((sc) => schoolLevelOf(m, sc)));
    out[id] = {
      power: skillLevelPower(skillLevelOf(m, id)) * schoolPower(school),
      rounds: statusBonusRounds(school),
    };
  }
  return out;
}

export function memberUnit(p: PartyState, m: Member): UnitDef {
  const cls = CLASSES[m.cls];
  const gear = memberGear(m);
  return {
    id: m.id,
    name: m.name,
    team: 'party',
    level: p.level,
    attributes: memberAttributes(m, p.level),
    move: cls.move,
    skills: unitSkills(m),
    skillMods: skillMods(m),
    summonLimits: summonLimitsOf(m),
    ai: m.ai,
    sprite: `${m.race}_${m.cls}`,
    weapon: gear.weapon ?? weaponRange(p.level, 'smash', 0.5),
    weaponKind: gear.kind,
    extraDamage: gear.extra,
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

  // Using skills trains their schools; reaching a level (and prerequisites) teaches new skills.
  const { learned, levelled } = trainFromFight(p.members, r.events, p.level);

  const replayKey = `f${p.stats.fights}`;
  const payload: Record<string, unknown> = {
    title: a.title,
    context: a.context,
    outcome: r.outcome,
    rounds: r.rounds,
    level: a.level,
    boss: a.boss,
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
      // Where each school of the skill stands now, for the "while you were away" summary.
      schoolLevels: Object.fromEntries(
        (SKILL_TREE[l.skill]?.schools ?? []).map((s) => [s, schoolLevelOf(l.member, s)]),
      ),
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

/** Pays out every active quest whose objectives are all done. */
function settleQuests(ctx: Ctx) {
  const p = ctx.party;
  for (const prog of [...p.quests.active]) {
    const def = ctx.world.quests[prog.id];
    if (!def) {
      p.quests.active = p.quests.active.filter((q) => q !== prog);
      continue;
    }
    if (!isQuestComplete(def, prog)) continue;
    p.quests.active = p.quests.active.filter((q) => q.id !== def.id);
    if (!p.quests.completed.includes(def.id)) p.quests.completed.push(def.id);
    p.orders = p.orders.filter((o) => !(o.kind === 'quest' && o.questId === def.id));
    splitGold(p.members, def.reward.gold);
    const gained = addXp(p, def.reward.xp);
    grantLevelPoints(ctx, gained);
    let itemName: string | undefined;
    let waiting = false;
    if (def.reward.item) {
      const s = shopItem(def.reward.item.base, def.reward.item.itemLevel, def.reward.item.rarity);
      itemName = s.name;
      const reward: Item = {
        id: `q_${def.id}_${p.stats.fights}_${ctx.at}`,
        name: s.name,
        rarity: s.rarity,
        itemLevel: s.itemLevel,
        value: s.value,
        favorite: true,
        slot: s.slot,
        bonuses: { ...s.bonuses },
        ...gearOf(s),
      };
      // Quest items are never lost: with no room they wait and arrive when a slot frees up.
      if (!addToBag(p.bag, reward, bagCapacity(p, ctx.cfg))) {
        (p.pendingItems ??= []).push(reward);
        waiting = true;
      }
    }
    let caravanName: string | undefined;
    if (def.reward.caravan) {
      const acc = makeCaravanItem(
        def.reward.caravan.kind,
        def.reward.caravan.tier,
        `qc_${def.id}_${p.stats.fights}_${ctx.at}`,
      );
      acc.favorite = true;
      caravanName = acc.name;
      if (!addToBag(p.bag, acc, bagCapacity(p, ctx.cfg))) {
        (p.pendingItems ??= []).push(acc);
        waiting = true;
      }
    }
    emit(ctx, 'quest_completed', {
      questId: def.id,
      name: def.name,
      gold: def.reward.gold,
      xp: def.reward.xp,
      ...(itemName ? { item: itemName } : {}),
      ...(caravanName ? { caravan: caravanName } : {}),
      ...(waiting ? { waiting: true } : {}),
    });
    if (gained > 0) emit(ctx, 'level_up', { level: p.level, gained });
  }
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
  p.cleared.push(site.id);
  recordClear(p, ctx.world, site.id);
  p.dungeon = null;
  p.orders = p.orders.filter((o) => !(o.kind === 'goto' && o.siteId === site.id));
  emit(ctx, 'dungeon_cleared', {
    siteId: site.id,
    name: site.name,
    gold: def.rewardGold,
    xp: def.rewardXp,
  });
  if (levelsGained > 0) emit(ctx, 'level_up', { level: p.level, gained: levelsGained });
  for (const z of Object.values(ctx.world.zones)) {
    if (z.unlockedBy === site.id) emit(ctx, 'zone_unlocked', { zoneId: z.id, name: z.name });
  }
}

function handleDefeat(ctx: Ctx) {
  const p = ctx.party;
  if (p.mode === 'hardcore') {
    p.status = 'dead';
    p.nextAt = null;
    p.activity = { kind: 'dead' };
    emit(ctx, 'party_lost', { name: p.name, level: p.level, gold: partyGold(p) });
    return;
  }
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
  // The pet is teleported to the city the party respawns in and finishes its trip there.
  recallPet(p, ctx.world, ctx.cfg, ctx.at, petEmit(ctx));
  for (const m of p.members) {
    m.alive = true;
    m.hp = Math.max(1, Math.ceil((maxes(p, m).maxHp * ctx.cfg.reviveHpPct) / 100));
  }
  p.forcedRest = true;
  emit(ctx, 'defeat', {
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

/** Returns true when a new activity was already scheduled (still travelling). */
function completeActivity(ctx: Ctx): boolean {
  const p = ctx.party;
  const a = p.activity;
  switch (a.kind) {
    case 'travel': {
      const step = a.path[a.i]!;
      p.pos = { col: step.col, row: step.row };
      a.i += 1;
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
          p.orders = p.orders.filter((o) => !(o.kind === 'goto' && o.siteId === site.id));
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
}

function startFight(ctx: Ctx, f: FightSpec) {
  const p = ctx.party;
  const size = p.members.length;
  const adj = size >= 5 ? 1 : size <= 2 ? -1 : 0;
  const enemies: UnitDef[] = [];
  const templates: string[] = [];
  for (const spawn of f.encounter.monsters) {
    const t = MONSTERS[spawn.template];
    if (!t) throw new Error(`Unknown monster ${spawn.template}`);
    const count = clamp(ctx.rng.int(spawn.min, spawn.max) + (spawn.max > 1 ? adj : 0), 1, 6);
    for (let i = 0; i < count; i++) {
      enemies.push(monsterUnit(t, `e${enemies.length}`, f.level));
      templates.push(spawn.template);
    }
  }
  enemies.length = Math.min(enemies.length, 6);
  templates.length = enemies.length;
  const kills: Record<string, number> = {};
  for (const t of templates) kills[t] = (kills[t] ?? 0) + 1;

  const arena = ARENAS[f.encounter.arena];
  if (!arena) throw new Error(`Unknown arena ${f.encounter.arena}`);
  const result = runCombat({
    seed: ctx.rng.int(1, 0x7fffffff),
    arena,
    units: [...p.members.map((m) => memberUnit(p, m)), ...enemies],
    skills: SKILLS,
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

function startDungeonFight(ctx: Ctx) {
  const p = ctx.party;
  const d = p.dungeon!;
  const site = ctx.world.sites[d.siteId]!;
  const def = site.dungeon!;
  const stage = def.stages[d.stage]!;
  startFight(ctx, {
    encounter: stage.encounter,
    level: def.level + stage.levelOffset,
    context: 'dungeon',
    title: `${site.name}: ${stage.name}`,
    boss: !!stage.boss,
    xpMult: 1,
  });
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
  const level = clamp(p.level + ctx.rng.int(-1, 1), zone.minLevel, zone.maxLevel);
  // Hunting far below your level pays less, nudging players onward.
  const xpMult = Math.max(0.1, 1 - 0.15 * Math.max(0, p.level - zone.maxLevel));
  startFight(ctx, {
    encounter,
    level,
    context: 'wild',
    title: `${zone.name}: ${encounter.name}`,
    boss: false,
    xpMult,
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
        ticks +
        20 * Math.max(0, zone.minLevel - 1 - level) +
        5 * Math.max(0, level - zone.maxLevel) +
        (opts.template ? 40 : 6) * away;
      if (!best || score < best.score) best = { hex, score };
    }
  }
  return best ? { hex: best.hex, path: tree.pathTo(best.hex)! } : null;
}

function startHunting(ctx: Ctx) {
  const p = ctx.party;
  if (siteAt(ctx.world, p.pos)) {
    const spot = findHuntingSpot(ctx.world, p.pos, p.level, p.cleared, ctx.cfg.travelTicksPerHex);
    if (spot && spot.path.length > 0) return startTravel(ctx, spot.path, null);
  }
  startWildFight(ctx);
}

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
    if (fits < 0.5) {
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
      if (near && homeShare(huntPool(zone, template), terrainAt(ctx.world, near.hex)) > fits) {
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
  if (site.requiresQuest && !activeQuest(p, site.requiresQuest)) return drop('quest_required');

  if (p.pos.col === site.col && p.pos.row === site.row) {
    if (site.kind === 'city' || p.cleared.includes(site.id))
      return finishGoto ? drop() : drop('done');
    p.dungeon = { siteId: site.id, stage: 0, restsUsed: 0 };
    emit(ctx, 'enter_dungeon', {
      siteId: site.id,
      name: site.name,
      stages: site.dungeon!.stages.length,
      recommendedLevel: site.dungeon!.level,
    });
    startDungeonFight(ctx);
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

/**
 * Walks to a hex and hunts there. After one hunt the order is done if another order waits (a quest,
 * say); with nothing else to do the party keeps hunting on that hex.
 */
function huntAtHex(ctx: Ctx, order: Order, drop: Drop): OrderResult {
  const p = ctx.party;
  const hex = order.hex;
  if (!hex || !isPassable(ctx.world, hex, p.cleared)) return drop('unreachable');
  if (!sameHex(p.pos, hex)) {
    const path = findPath(ctx.world, p.pos, hex, p.cleared, ctx.cfg.travelTicksPerHex);
    if (!path || path.length === 0) return drop('unreachable');
    startTravel(ctx, path, null);
    return 'started';
  }
  if (order.hunted && p.orders.length > 1) return drop('done');
  order.hunted = true;
  startWildFight(ctx);
  return 'started';
}

/** 'started' = an activity is running, 'retry' = the order is gone, decide again. */
function handleOrder(ctx: Ctx): OrderResult {
  const p = ctx.party;
  const order = p.orders[0];
  if (!order) return 'none';
  const drop: Drop = (reason) => {
    p.orders.shift();
    if (reason && reason !== 'done') {
      emit(ctx, 'order_failed', { siteId: order.siteId, questId: order.questId, reason });
    }
    return 'retry';
  };

  if (order.kind === 'goto') return goToSite(ctx, order.siteId ?? '', drop, true);
  if (order.kind === 'hunt') return huntAtHex(ctx, order, drop);

  // A quest order works on the first unfinished objective.
  const def = order.questId ? ctx.world.quests[order.questId] : undefined;
  const prog = def ? activeQuest(p, def.id) : undefined;
  if (!def || !prog) return drop('unknown_quest');
  const i = currentObjectiveIndex(def, prog);
  if (i === -1) {
    settleQuests(ctx);
    return 'retry';
  }
  const obj = def.objectives[i]!;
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
  return goToSite(ctx, obj.siteId, drop, false);
}

function decide(ctx: Ctx) {
  const p = ctx.party;
  for (let guard = 0; guard < 8; guard++) {
    if (p.forcedRest) return startRest(ctx, true);
    if (hpFraction(p) * 100 < p.settings.restBelowPct && restAllowed(ctx)) {
      return startRest(ctx, false);
    }
    if (p.dungeon) return startDungeonFight(ctx);
    const r = handleOrder(ctx);
    if (r === 'started') return;
    if (r === 'retry') continue;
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
