import { allowedTargets, resistPct, skillOutput, type DamageType } from '@game/engine';
import type { MemberInfo, PartySummary, QuestInfo, SkillInfo, WorldInfo } from '@game/shared';
import {
  activeQuest,
  type SiteDef,
  canControl,
  DEFAULT_BAG_SIZE,
  levelGains,
  memberBreakdown,
  memberDerived,
  memberUnit,
  skillLevelOf,
  skillLevelPower,
  classPower,
  MAX_CLASS_SKILL_LEVEL,
  equippedLimit,
  weaponProblem,
  levelUpCost,
  memberClassLevel,
  CLASS_IDS,
  describeRequirements,
  CLASS_NAMES,
  SKILL_TREE,
  BAG_SLOTS,
  bagCapacity,
  caravanBagSlots,
  MOUNT_SPEED,
  PET_BAG,
  PET_SALE_RATE,
  PET_SPEED,
  TENT_HEAL,
  memberGear,
  mountSpeed,
  petBag,
  petSaleRate,
  petSpeed,
  petTier,
  tentHealing,
  MONSTERS,
  objectiveTarget,
  partyGold,
  PERSONAL_BAG_SIZE,
  questAvailability,
  worldFor,
  shopItem,
  SKILLS,
  unlockProblem,
  spendableGold,
  tradeCity,
  xpToNext,
  type Member,
  type PartyState,
  type QuestDef,
  type WorldDef,
  formationOf,
  isDefaultFormation,
  skillNotes,
  roomList,
} from '@game/world';

function objectiveLabel(def: QuestDef['objectives'][number], world: WorldDef): string {
  if (def.type === 'kill') {
    const name = MONSTERS[def.template]?.name ?? def.template;
    return `Defeat ${def.count} ${name}${def.count === 1 ? '' : 's'}`;
  }
  if (def.type === 'reach') return `Reach ${def.label}`;
  const site = world.sites[def.siteId]?.name ?? def.siteId;
  return def.type === 'visit' ? `Travel to ${site}` : `Clear ${site}`;
}

/** One quest as the player sees it: status, objectives with progress, and the reward. */
export function questInfo(state: PartyState, world: WorldDef, def: QuestDef): QuestInfo {
  const a = questAvailability(state, world, def);
  const prog = activeQuest(state, def.id);
  const item = def.reward.item
    ? shopItem(def.reward.item.base, def.reward.item.itemLevel, def.reward.item.rarity)
    : null;
  const opens = Object.values(world.sites).find((s) => s.requiresQuest === def.id);
  return {
    id: def.id,
    name: def.name,
    description: def.description,
    minLevel: def.minLevel,
    giver: def.giver,
    giverName: world.sites[def.giver]?.name ?? def.giver,
    repeatable: !!def.repeatable,
    status: a.status,
    ...(prog ? { enabled: prog.enabled !== false, done: prog.doneAt !== undefined } : {}),
    ...(a.reason ? { reason: a.reason } : {}),
    objectives: def.objectives.map((o, i) => {
      const target = objectiveTarget(o);
      const progress = Math.min(target, prog?.progress[i] ?? 0);
      const at = o.type === 'reach' ? o.hex : o.type === 'kill' ? null : world.sites[o.siteId];
      return {
        label: objectiveLabel(o, world),
        progress,
        target,
        done: progress >= target,
        ...(at ? { hex: { col: at.col, row: at.row } } : {}),
        ...(o.type === 'visit' || o.type === 'clear' ? { siteId: o.siteId } : {}),
      };
    }),
    reward: {
      gold: def.reward.gold,
      xp: def.reward.xp,
      ...(item ? { item: { name: item.name, rarity: item.rarity } } : {}),
    },
    ...(opens ? { opens: opens.name } : {}),
  };
}

function petInfo(state: PartyState, world: WorldDef): PartySummary['pet'] {
  const tier = petTier(state);
  const trip = state.pet?.trip;
  return {
    equipped: tier > 0,
    tier,
    capacity: tier ? petBag(tier) : 0,
    saleRate: tier ? petSaleRate(tier) : 0,
    speed: tier ? petSpeed(tier) : 0,
    abilities: state.caravan?.pet?.caravan?.abilities ?? [],
    trip: trip
      ? {
          phase: trip.phase,
          city: world.sites[trip.cityId]?.name ?? trip.cityId,
          items: trip.phase === 'out' ? trip.items.length : 0,
          buying: trip.shopping.length,
          arriveAt: trip.arriveAt,
          endsAt: trip.returnAt,
          from: trip.from ?? null,
          sentAt: trip.sentAt ?? null,
          cityAt: world.sites[trip.cityId]
            ? { col: world.sites[trip.cityId]!.col, row: world.sites[trip.cityId]!.row }
            : null,
        }
      : null,
    waiting: state.pet?.waiting ?? [],
  };
}

/** What the client sees of a party. Deliberately leaves out a running fight's result. */
export function summarize(state: PartyState, baseWorld: WorldDef, viewer?: string): PartySummary {
  const world = worldFor(baseWorld, state);
  const a = state.activity;
  let label = 'Idle';
  if (a.kind === 'travel') {
    const site = a.toSite ? world.sites[a.toSite] : null;
    label = site ? `Travelling to ${site.name}` : 'Travelling to a hunting ground';
  } else if (a.kind === 'fight') label = `Fighting: ${a.title}`;
  else if (a.kind === 'rest') label = a.forced ? 'Recovering' : 'Resting';
  else if (a.kind === 'room') label = `Exploring: ${a.title}`;
  else if (a.kind === 'town') label = 'Resting in town';
  else if (a.kind === 'dead') label = 'Fallen';
  const city = tradeCity(state, world);

  return {
    id: state.id,
    name: state.name,
    status: state.status,
    level: state.level,
    xp: state.xp,
    xpToNext: xpToNext(state.level),
    gold: partyGold(state),
    spendableGold: spendableGold(state, viewer),
    pos: state.pos,
    lastCity: state.lastCity,
    difficulty: state.difficulty ?? 1,
    members: state.members.map((m) => {
      const d = memberDerived(m, state.level);
      const gear = memberGear(m);
      return {
        id: m.id,
        name: m.name,
        race: m.race,
        cls: m.cls,
        alive: m.alive,
        hp: m.hp,
        maxHp: d.maxHp,
        mana: m.mana,
        maxMana: d.maxMana,
        attributes: memberBreakdown(m, state.level),
        derived: {
          speed: d.speed,
          move: d.move,
          accuracy: Math.round(d.accuracy),
          evasion: Math.round(d.evasion),
          crit: Math.round(d.crit * 10) / 10,
          manaRegen: d.manaRegen,
        },
        combat: {
          gains: levelGains(state.level),
          weapon: gear.weapon ?? null,
          offWeapon: gear.offWeapon ?? null,
          extra: gear.extra,
          resist: Object.fromEntries(
            Object.entries(gear.resist).map(([type, points]) => [
              type,
              {
                points,
                pct: Math.round(resistPct(points, state.level) * 100),
              },
            ]),
          ) as Partial<Record<DamageType, { points: number; pct: number }>>,
        },
        points: m.points,
        autoAlloc: m.autoAlloc,
        equipment: m.equipment,
        bag: m.bag,
        gold: m.gold,
        mine: canControl(m, viewer),
        skills: m.skills,
        // Every class tree with the character's level in it (0 when it has none of its skills).
        classSkills: CLASS_IDS.map((id) => ({
          id,
          name: CLASS_NAMES[id],
          level: memberClassLevel(m, id),
          max: MAX_CLASS_SKILL_LEVEL,
          open: memberClassLevel(m, id) > 0,
        })),
        skillLevels: Object.fromEntries(
          Object.entries(m.skillLevels).map(([id, level]) => {
            const node = SKILL_TREE[id];
            const cost = node ? levelUpCost(node, level) : 0;
            return [id, { level, xp: m.skillXp[id] ?? 0, next: cost > 0 ? cost : null }];
          }),
        ),
        skillOutput: skillOutputs(state, m),
        equipped: m.equipped,
        equipLimit: equippedLimit(state.level),
        skillIssues: Object.fromEntries(
          m.equipped.flatMap((id) => {
            const why = weaponProblem(m, id);
            return why ? [[id, why]] : [];
          }),
        ),
        locked: Object.values(SKILL_TREE).flatMap((n) => {
          // Skills of the trees the character has opened that it cannot learn yet (a closed tree needs its book).
          const why = unlockProblem(m, state.level, n);
          return why && !m.skills.includes(n.id) && !/starting skill|tree is closed/.test(why)
            ? [{ skill: n.id, missing: why }]
            : [];
        }),
        ai: m.ai,
        aiAutoAdd: m.aiAutoAdd !== false,
      };
    }),
    bag: state.bag,
    pendingItems: state.pendingItems ?? [],
    bagSize: bagCapacity(state, { bagSize: DEFAULT_BAG_SIZE }),
    personalBagSize: PERSONAL_BAG_SIZE,
    caravan: state.caravan ?? {},
    caravanEffects: {
      mountSpeed: mountSpeed(state),
      bagSlots: caravanBagSlots(state),
      tentHealing: tentHealing(state),
    },
    caravanTiers: {
      mountSpeed: [...MOUNT_SPEED],
      bagSlots: [...BAG_SLOTS],
      tentHealing: [...TENT_HEAL],
      petSaleRate: [...PET_SALE_RATE],
      petBag: [...PET_BAG],
      petSpeed: [...PET_SPEED],
    },
    pet: petInfo(state, world),
    formation: formationOf(state),
    formationDefault: isDefaultFormation(state),
    destination: state.destination
      ? {
          siteId: state.destination.siteId,
          name: world.sites[state.destination.siteId]?.name ?? state.destination.siteId,
        }
      : null,
    hunt: state.hunt
      ? {
          tiles: state.hunt.tiles.map((h) => ({ col: h.col, row: h.row })),
          loop: state.hunt.patrol.map((h) => ({ col: h.col, row: h.row })),
          at: state.hunt.at,
        }
      : null,
    questSites: (state.questSites ?? []).map((s) => siteInfo(s, world)),
    defeatsHere: state.defeatsHere ?? 0,
    quests: {
      active: state.quests.active.flatMap((q) => {
        const def = world.quests[q.id];
        return def ? [questInfo(state, world, def)] : [];
      }),
      completedCount: state.quests.completed.length,
    },
    cleared: state.cleared,
    dungeonLocks: Object.fromEntries(
      Object.entries(state.dungeonLocks ?? {}).filter(([, at]) => at > Date.now()),
    ),
    dungeon: state.dungeon
      ? {
          ...state.dungeon,
          name: world.sites[state.dungeon.siteId]?.name,
          stages: world.sites[state.dungeon.siteId]?.dungeon?.stages.length,
        }
      : null,
    activity: { kind: a.kind, label, endsAt: state.nextAt },
    city: city ? { id: city.id, name: city.name } : null,
    inTown: a.kind === 'town',
    stats: state.stats,
  };
}

/** What a status does, for the skill card. */
function statusInfo(
  st: NonNullable<(typeof SKILLS)[string]['status']>,
): NonNullable<SkillInfo['status']> {
  return {
    id: st.id,
    kind: st.kind,
    duration: st.duration,
    ...(st.kind === 'mod' ? { stat: st.stat, amount: st.amount } : {}),
    ...(st.kind === 'dot' ? { damageType: st.damageType, power: st.power } : {}),
    ...(st.kind === 'hot' ? { power: st.power } : {}),
  };
}

/** What each attack and healing skill of the catalogue deals or heals for this member right now. */
function skillOutputs(state: PartyState, m: Member): MemberInfo['skillOutput'] {
  const def = memberUnit(state, m);
  const out: MemberInfo['skillOutput'] = {};
  for (const s of Object.values(SKILLS)) {
    const node = SKILL_TREE[s.id];
    const strength = node
      ? skillLevelPower(Math.max(1, skillLevelOf(m, s.id))) *
        classPower(memberClassLevel(m, node.home))
      : 1;
    const o = skillOutput(def, s, strength);
    if (o) out[s.id] = o;
  }
  return out;
}

/** Skill definitions the AI editor and character sheet show. */
export function skillCatalog(): SkillInfo[] {
  const fromCombat = Object.values(SKILLS).map((s): SkillInfo => {
    const node = SKILL_TREE[s.id];
    return {
      id: s.id,
      targets: allowedTargets(s),
      name: s.name,
      kind: s.kind,
      source: s.source,
      damageType: s.damageType ?? null,
      attr: s.attr,
      power: s.power,
      range: s.range,
      manaCost: s.manaCost,
      cooldown: s.cooldown,
      side: s.side,
      ...(s.radius ? { radius: s.radius } : {}),
      ...(s.retreat ? { retreat: s.retreat } : {}),
      ...(s.free ? { free: true } : {}),
      home: node?.home ?? '',
      row: node?.row ?? 1,
      col: node?.col ?? 0,
      ...(node?.passive ? { passive: true } : {}),
      measure: node?.measure ?? 'uses',
      requires: node?.requires ?? {},
      needs: node ? describeRequirements(node) : [],
      ...(node?.family ? { family: node.family } : {}),
      ...(node?.proposed ? { proposed: true } : {}),
      usable: true,
      ...(s.weapons ? { weapons: s.weapons } : {}),
      ...(s.status ? { status: statusInfo(s.status) } : {}),
      ...(s.statusChance !== undefined && s.statusChance < 100
        ? { statusChance: s.statusChance }
        : {}),
      ...(s.ricochet ? { ricochet: s.ricochet.bounces } : {}),
      ...(s.push ? { push: s.push.distance } : {}),
      ...(s.dash ? { dash: s.dash } : {}),
      ...(s.teleport ? { teleport: true } : {}),
      ...(skillNotes(s.id).length ? { notes: skillNotes(s.id) } : {}),
    };
  });
  // Skills of the tree without a combat definition yet: the masteries (passive), the summons and Dash.
  const fromTree = Object.values(SKILL_TREE)
    .filter((n) => !SKILLS[n.id])
    .map((n): SkillInfo => ({
      id: n.id,
      targets: [],
      name: n.name,
      kind: 'status',
      source: 'spell',
      damageType: null,
      attr: 'int',
      power: 0,
      range: 0,
      manaCost: 0,
      cooldown: 0,
      side: 'self',
      home: n.home,
      row: n.row,
      col: n.col,
      ...(n.passive ? { passive: true } : {}),
      measure: n.measure,
      requires: n.requires,
      needs: describeRequirements(n),
      ...(n.family ? { family: n.family } : {}),
      ...(n.proposed ? { proposed: true } : {}),
      ...(skillNotes(n.id).length ? { notes: skillNotes(n.id) } : {}),
      usable: false,
    }));
  return [...fromCombat, ...fromTree];
}

/** The map and sites, without anything the player should not know yet. */
export function publicWorld(world: WorldDef): WorldInfo {
  return {
    id: world.id,
    width: world.width,
    height: world.height,
    terrain: world.terrain,
    overlay: world.overlay,
    zoneOf: world.zoneOf,
    levelZoneOf: world.levelZoneOf ?? world.zoneOf.map(() => ''),
    levelZones: Object.values(world.levelZones ?? {}).map((z) => ({
      id: z.id,
      name: z.name,
      region: z.region,
      minLevel: z.minLevel,
      maxLevel: z.maxLevel,
    })),
    startCity: world.startCity,
    zones: Object.values(world.zones).map((z) => ({
      id: z.id,
      name: z.name,
      minLevel: z.minLevel,
      maxLevel: z.maxLevel,
      unlockedBy: z.unlockedBy ?? null,
    })),
    sites: Object.values(world.sites).map((s) => siteInfo(s, world)),
  };
}

/** A place as the map sees it. */
export function siteInfo(s: SiteDef, world: WorldDef): WorldInfo['sites'][number] {
  return {
    id: s.id,
    name: s.name,
    kind: s.kind,
    col: s.col,
    row: s.row,
    ...(s.dungeon
      ? {
          dungeon: {
            recommendedLevel: s.dungeon.level,
            stages: s.dungeon.stages.length,
            restPolicy: s.dungeon.restPolicy,
            rooms: roomList(s.dungeon),
          },
        }
      : {}),
    ...(s.requiresQuest
      ? {
          requiresQuest: {
            id: s.requiresQuest,
            name: world.quests[s.requiresQuest]?.name ?? s.requiresQuest,
          },
        }
      : {}),
  };
}
