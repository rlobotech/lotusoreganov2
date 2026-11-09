import { randomInt, randomUUID } from 'node:crypto';
import {
  addOrderSchema,
  destinationSchema,
  huntAreaSchema,
  aiSchema,
  allocSchema,
  autoAllocSchema,
  buySchema,
  createPartySchema,
  caravanEquipSchema,
  caravanUnequipSchema,
  equipSchema,
  carrySchema,
  learnSchema,
  petSendSchema,
  tradeSchema,
  favoriteSchema,
  moveItemSchema,
  pathQuerySchema,
  questEnabledSchema,
  seenSchema,
  sellSchema,
  sendGoldSchema,
  teleportSchema,
  unequipSchema,
  type PathInfo,
} from '@game/shared';
import {
  abandonQuest,
  clearDestination,
  clearHuntArea,
  handInAtCity,
  setDestination,
  setHuntArea,
  setQuestEnabled,
  takeQuest,
  findPath,
  inWorld,
  allocatePoints,
  buyItem,
  createParty,
  discardItem,
  equipItem,
  moveItem,
  sortBag,
  leaveTown,
  normalizeParty,
  equipCaravan,
  equipMemberSkill,
  learnFromBook,
  unequipMemberSkill,
  petQuote,
  sendPet,
  unequipCaravan,
  resetMemberAi,
  resetPoints,
  sellItems,
  sendGold,
  setAutoAlloc,
  setFavorite,
  setMemberAi,
  teleport,
  teleportOptions,
  unequipItem,
  tradeCity,
  tradeItems,
  cityStock,
  dayOf,
  DAY_MS,
  type ActionResult,
  type PartyState,
  type SimConfig,
  type WorldDef,
} from '@game/world';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../auth/guard.ts';
import type { Pool } from '../db/pool.ts';
import { decompressEvents } from '../game/replays.ts';
import { orderInfo, publicWorld, questInfo, skillCatalog, summarize } from '../game/summary.ts';
import { HttpError } from '../http-error.ts';

interface Deps {
  pool: Pool;
  world: WorldDef;
  cfg: SimConfig;
}

const idParam = z.object({ id: z.uuid() });

/** Rule problems map to 4xx: missing things are 404, malformed input 400, the rest conflicts. */
function statusFor(code: string): number {
  if (code === 'not_yours') return 403;
  if (code.startsWith('no_') && code !== 'no_gold' && code !== 'no_destination') return 404;
  if (code.startsWith('bad_')) return 400;
  return 409;
}

export async function gameRoutes(app: FastifyInstance, { pool, world, cfg }: Deps): Promise<void> {
  const auth = authenticate(pool);

  /** Loads a saved party. Characters nobody owns yet belong to the party's owner. */
  function claimMembers(state: PartyState, userId: string): PartyState {
    normalizeParty(state, world);
    for (const m of state.members) m.ownerId ??= userId;
    return state;
  }

  /** The party must exist and belong to the caller; anyone else gets a 404 (no existence leak). */
  async function ownedParty(req: FastifyRequest): Promise<{ id: string; state: PartyState }> {
    const { id } = idParam.parse(req.params);
    const res = await pool.query<{ id: string; state: PartyState }>(
      'SELECT id, state FROM parties WHERE id = $1 AND owner_user_id = $2',
      [id, req.user!.id],
    );
    const row = res.rows[0];
    if (!row) throw new HttpError(404, 'not_found', 'Party not found');
    claimMembers(row.state, req.user!.id);
    return row;
  }

  /**
   * Changes the party under the same row lock the worker uses. `fn` either edits the state
   * directly or returns an ActionResult; a failed action rolls everything back. The next wake-up
   * time is saved too, because some changes (leaving town, teleporting) move it.
   */
  async function mutateParty(
    req: FastifyRequest,
    fn: (state: PartyState) => ActionResult | void,
  ): Promise<PartyState> {
    const { id } = idParam.parse(req.params);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ state: PartyState }>(
        'SELECT state FROM parties WHERE id = $1 AND owner_user_id = $2 FOR UPDATE',
        [id, req.user!.id],
      );
      const row = res.rows[0];
      if (!row) throw new HttpError(404, 'not_found', 'Party not found');
      const state = claimMembers(row.state, req.user!.id);
      const result = fn(state) ?? { ok: true as const };
      if (!result.ok) throw new HttpError(statusFor(result.code), result.code, result.error);
      await client.query(
        `UPDATE parties
         SET state = $2,
             next_tick_at = CASE WHEN $3::float8 IS NULL THEN NULL ELSE to_timestamp($3::float8 / 1000.0) END,
             updated_at = now()
         WHERE id = $1`,
        [id, JSON.stringify(state), state.nextAt],
      );
      for (const e of result.events ?? []) {
        await client.query(
          `INSERT INTO party_events (party_id, at, kind, payload)
           VALUES ($1, to_timestamp($2::float8 / 1000.0), $3, $4)`,
          [id, e.at, e.kind, JSON.stringify(e.payload)],
        );
      }
      await client.query('COMMIT');
      return state;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Runs an action and answers with the fresh party summary. */
  async function act(req: FastifyRequest, fn: (s: PartyState) => ActionResult | void) {
    const state = await mutateParty(req, fn);
    return { party: summarize(state, world, req.user!.id) };
  }

  const memberParam = z.object({ id: z.uuid(), memberId: z.string().min(1).max(40) });
  const itemParam = z.object({ id: z.uuid(), itemId: z.string().min(1).max(80) });

  app.get('/world', async () => publicWorld(world));
  app.get('/content/skills', async () => ({ skills: skillCatalog() }));

  app.post('/parties', { preHandler: auth }, async (req, reply) => {
    const input = createPartySchema.parse(req.body);
    const state = createParty({
      id: randomUUID(),
      name: input.name,
      mode: input.mode,
      members: input.members,
      seed: randomInt(1, 2 ** 31),
      now: Date.now(),
      world,
      ownerId: req.user!.id,
    });
    try {
      await pool.query(
        `INSERT INTO parties (id, owner_user_id, name, mode, world_id, state, next_tick_at)
         VALUES ($1,$2,$3,$4,$5,$6, to_timestamp($7::float8 / 1000.0))`,
        [
          state.id,
          req.user!.id,
          state.name,
          state.mode,
          world.id,
          JSON.stringify(state),
          state.nextAt,
        ],
      );
    } catch (err) {
      if ((err as { code?: string }).code === '23505') {
        throw new HttpError(409, 'party_limit', 'You already have an active party');
      }
      throw err;
    }
    return reply.code(201).send({ party: summarize(state, world, req.user!.id) });
  });

  app.get('/parties/me', { preHandler: auth }, async (req) => {
    const res = await pool.query<{ state: PartyState }>(
      `SELECT state FROM parties WHERE owner_user_id = $1 ORDER BY (status = 'active') DESC, created_at DESC LIMIT 1`,
      [req.user!.id],
    );
    const row = res.rows[0];
    return {
      party: row ? summarize(claimMembers(row.state, req.user!.id), world, req.user!.id) : null,
    };
  });

  app.get('/parties/:id', { preHandler: auth }, async (req) => {
    const { state } = await ownedParty(req);
    return { party: summarize(state, world, req.user!.id) };
  });

  // ---- feed ("while you were away") ----

  app.get('/parties/:id/feed', { preHandler: auth }, async (req) => {
    const { id } = await ownedParty(req);
    const q = z
      .object({
        after: z.coerce.number().int().min(0).optional(),
        limit: z.coerce.number().int().min(1).max(500).default(200),
      })
      .parse(req.query);
    let after = q.after;
    if (after === undefined) {
      const seen = await pool.query(
        'SELECT last_seen_event_id FROM user_party_seen WHERE user_id = $1 AND party_id = $2',
        [req.user!.id, id],
      );
      after = Number(seen.rows[0]?.last_seen_event_id ?? 0);
    }
    const res = await pool.query(
      `SELECT id, (extract(epoch from at) * 1000)::float8 AS at, kind, payload, replay_id
       FROM party_events WHERE party_id = $1 AND id > $2 ORDER BY id LIMIT $3`,
      [id, after, q.limit + 1],
    );
    const rows = res.rows.slice(0, q.limit);
    return {
      after,
      hasMore: res.rows.length > q.limit,
      events: rows.map((r) => ({
        id: Number(r.id),
        at: r.at,
        kind: r.kind,
        payload: r.payload,
        replayId: r.replay_id === null ? null : Number(r.replay_id),
      })),
    };
  });

  app.post('/parties/:id/feed/seen', { preHandler: auth }, async (req) => {
    const { id } = await ownedParty(req);
    const { upTo } = seenSchema.parse(req.body);
    const res = await pool.query(
      `INSERT INTO user_party_seen (user_id, party_id, last_seen_event_id)
       VALUES ($1, $2, LEAST($3::bigint, COALESCE((SELECT max(id) FROM party_events WHERE party_id = $2), 0)))
       ON CONFLICT (user_id, party_id) DO UPDATE
       SET last_seen_event_id = GREATEST(
         user_party_seen.last_seen_event_id,
         LEAST($3::bigint, COALESCE((SELECT max(id) FROM party_events WHERE party_id = $2), 0)))
       RETURNING last_seen_event_id`,
      [req.user!.id, id, upTo],
    );
    return { lastSeen: Number(res.rows[0].last_seen_event_id) };
  });

  // ---- replays ----

  app.get('/parties/:id/replays', { preHandler: auth }, async (req) => {
    const { id } = await ownedParty(req);
    const res = await pool.query(
      `SELECT id, title, outcome, pinned, created_at FROM combat_replays
       WHERE party_id = $1 ORDER BY id DESC LIMIT 200`,
      [id],
    );
    return {
      replays: res.rows.map((r) => ({
        id: Number(r.id),
        title: r.title,
        outcome: r.outcome,
        pinned: r.pinned,
        createdAt: r.created_at,
      })),
    };
  });

  app.get('/replays/:id', { preHandler: auth }, async (req) => {
    const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);
    const res = await pool.query(
      `SELECT r.id, r.title, r.outcome, r.pinned, r.engine_version, r.log_format_version, r.blob
       FROM combat_replays r JOIN parties p ON p.id = r.party_id
       WHERE r.id = $1 AND p.owner_user_id = $2`,
      [id, req.user!.id],
    );
    const row = res.rows[0];
    if (!row) throw new HttpError(404, 'not_found', 'Replay not found');
    return {
      id: Number(row.id),
      title: row.title,
      outcome: row.outcome,
      pinned: row.pinned,
      engineVersion: row.engine_version,
      logFormatVersion: row.log_format_version,
      events: decompressEvents(row.blob),
    };
  });

  // ---- orders ----

  app.post('/parties/:id/orders', { preHandler: auth }, async (req, reply) => {
    const body = addOrderSchema.parse(req.body);
    // A place is a destination; a hex is a hunting area of one hex (the area of several comes in phase 4).
    const state = await mutateParty(req, (s) =>
      body.siteId !== undefined
        ? setDestination(s, world, body.siteId, Date.now())
        : setHuntArea(s, world, [{ col: body.col!, row: body.row! }], cfg, Date.now()),
    );
    return reply.code(201).send({ orders: orderInfo(state, world) });
  });

  /** Sets the hunting area: up to ten hexes that touch each other (one hex: hunt in place). */
  app.put('/parties/:id/hunt', { preHandler: auth }, async (req) => {
    const { tiles } = huntAreaSchema.parse(req.body);
    return act(req, (s) => setHuntArea(s, world, tiles, cfg, Date.now()));
  });

  app.delete('/parties/:id/hunt', { preHandler: auth }, async (req) => {
    return act(req, (s) => clearHuntArea(s));
  });

  /** Sets the one destination, which beats quests and hunting. */
  app.put('/parties/:id/destination', { preHandler: auth }, async (req) => {
    const { siteId } = destinationSchema.parse(req.body);
    return act(req, (s) => setDestination(s, world, siteId, Date.now()));
  });

  app.delete('/parties/:id/destination', { preHandler: auth }, async (req) => {
    return act(req, (s) => clearDestination(s));
  });

  /** The route the party would take to a hex (for the line on the map), or that it cannot go. */
  app.get('/parties/:id/path', { preHandler: auth }, async (req): Promise<PathInfo> => {
    const { state } = await ownedParty(req);
    const to = pathQuerySchema.parse(req.query);
    const path = inWorld(world, to)
      ? findPath(world, state.pos, to, state.cleared, cfg.travelTicksPerHex)
      : null;
    if (!path) return { accessible: false, path: [], travelMs: 0 };
    const ticks = path.reduce((sum, s) => sum + s.ticks, 0);
    return {
      accessible: true,
      path: path.map(({ col, row }) => ({ col, row })),
      travelMs: ticks * cfg.tickMs,
    };
  });

  app.delete('/parties/:id/orders/:orderId', { preHandler: auth }, async (req) => {
    const { orderId } = z.object({ orderId: z.string().min(1) }).parse(req.params);
    const state = await mutateParty(req, (s) => {
      if (orderId === 'destination' && s.destination) return clearDestination(s);
      if (orderId === 'hunt' && s.hunt) return clearHuntArea(s);
      const quest = orderId.startsWith('quest:') ? orderId.slice(6) : '';
      if (quest && s.quests.active.some((q) => q.id === quest))
        return setQuestEnabled(s, quest, false);
      throw new HttpError(404, 'not_found', 'Order not found');
    });
    return { orders: orderInfo(state, world) };
  });

  // ---- quests ----

  const questParam = z.object({ id: z.uuid(), questId: z.string().min(1).max(60) });

  app.get('/parties/:id/quests', { preHandler: auth }, async (req) => {
    const { state } = await ownedParty(req);
    return { quests: Object.values(world.quests).map((q) => questInfo(state, world, q)) };
  });

  app.post('/parties/:id/quests/:questId/accept', { preHandler: auth }, async (req) => {
    const { questId } = questParam.parse(req.params);
    return act(req, (s) => takeQuest(s, world, questId, Date.now()));
  });

  app.delete('/parties/:id/quests/:questId', { preHandler: auth }, async (req) => {
    const { questId } = questParam.parse(req.params);
    return act(req, (s) => abandonQuest(s, world, questId));
  });

  /** Switches a taken quest on or off: the party does not go for a disabled quest. */
  app.post('/parties/:id/quests/:questId/enabled', { preHandler: auth }, async (req) => {
    const { questId } = questParam.parse(req.params);
    const { enabled } = questEnabledSchema.parse(req.body);
    return act(req, (s) => setQuestEnabled(s, questId, enabled));
  });

  /** Hands in the finished quests at the city the party is in or beside (as far as the items fit). */
  app.post('/parties/:id/quests/handin', { preHandler: auth }, async (req) => {
    return act(req, (s) => handInAtCity(s, world, cfg, Date.now()));
  });

  /** Kept for old clients: the order list has no order any more. */
  app.post('/parties/:id/orders/:orderId/move', { preHandler: auth }, async (req) => {
    return act(req, () => ({ ok: true as const }));
  });

  // ---- gear ----

  app.post('/parties/:id/equip', { preHandler: auth }, async (req) => {
    const { memberId, itemId } = equipSchema.parse(req.body);
    return act(req, (s) => equipItem(s, memberId, itemId, req.user!.id));
  });

  // ---- caravan ----

  app.post('/parties/:id/caravan/equip', { preHandler: auth }, async (req) => {
    const { itemId } = caravanEquipSchema.parse(req.body);
    return act(req, (s) => equipCaravan(s, itemId, cfg));
  });

  app.post('/parties/:id/caravan/unequip', { preHandler: auth }, async (req) => {
    const { kind } = caravanUnequipSchema.parse(req.body);
    return act(req, (s) => unequipCaravan(s, kind, cfg));
  });

  app.get('/parties/:id/pet/shop', { preHandler: auth }, async (req) => {
    const { state } = await ownedParty(req);
    const quote = petQuote(state, world, cfg, Date.now());
    if (!quote) throw new HttpError(409, 'no_pet', 'The party has no carrier pet');
    return {
      city: { id: quote.cityId, name: world.sites[quote.cityId]?.name ?? quote.cityId },
      stock: quote.stock,
      ticks: quote.ticks,
      tickMs: cfg.tickMs,
    };
  });

  app.post('/parties/:id/pet/send', { preHandler: auth }, async (req) => {
    const { itemIds, stockIds, questIds } = petSendSchema.parse(req.body);
    return act(req, (s) =>
      sendPet(s, world, cfg, itemIds, stockIds, Date.now(), req.user!.id, questIds),
    );
  });

  app.post('/parties/:id/skills/carry', { preHandler: auth }, async (req) => {
    const { memberId, skillId } = carrySchema.parse(req.body);
    return act(req, (s) => equipMemberSkill(s, memberId, skillId, req.user!.id));
  });

  app.post('/parties/:id/skills/put-down', { preHandler: auth }, async (req) => {
    const { memberId, skillId } = carrySchema.parse(req.body);
    return act(req, (s) => unequipMemberSkill(s, memberId, skillId, req.user!.id));
  });

  app.post('/parties/:id/learn', { preHandler: auth }, async (req) => {
    const { memberId, itemId } = learnSchema.parse(req.body);
    return act(req, (s) => learnFromBook(s, memberId, itemId, req.user!.id));
  });

  app.post('/parties/:id/unequip', { preHandler: auth }, async (req) => {
    const { memberId, slot } = unequipSchema.parse(req.body);
    return act(req, (s) => unequipItem(s, memberId, slot, cfg, req.user!.id));
  });

  app.post('/parties/:id/move', { preHandler: auth }, async (req) => {
    const { itemId, to } = moveItemSchema.parse(req.body);
    return act(req, (s) => moveItem(s, itemId, to, cfg, req.user!.id));
  });

  app.post('/parties/:id/sort-bag', { preHandler: auth }, async (req) => {
    return act(req, (s) => sortBag(s));
  });

  app.post('/parties/:id/items/:itemId/favorite', { preHandler: auth }, async (req) => {
    const { itemId } = itemParam.parse(req.params);
    const { value } = favoriteSchema.parse(req.body);
    return act(req, (s) => setFavorite(s, itemId, value, req.user!.id));
  });

  app.delete('/parties/:id/items/:itemId', { preHandler: auth }, async (req) => {
    const { itemId } = itemParam.parse(req.params);
    return act(req, (s) => discardItem(s, itemId, req.user!.id));
  });

  // ---- members: attribute points and combat AI ----

  app.post('/parties/:id/members/:memberId/allocate', { preHandler: auth }, async (req) => {
    const { memberId } = memberParam.parse(req.params);
    const { alloc } = allocSchema.parse(req.body);
    return act(req, (s) => allocatePoints(s, memberId, alloc, req.user!.id));
  });

  app.post('/parties/:id/members/:memberId/auto-alloc', { preHandler: auth }, async (req) => {
    const { memberId } = memberParam.parse(req.params);
    const { auto } = autoAllocSchema.parse(req.body);
    return act(req, (s) => setAutoAlloc(s, memberId, auto, req.user!.id));
  });

  app.post('/parties/:id/members/:memberId/reset-points', { preHandler: auth }, async (req) => {
    const { memberId } = memberParam.parse(req.params);
    return act(req, (s) => resetPoints(s, memberId, req.user!.id));
  });

  app.put('/parties/:id/members/:memberId/ai', { preHandler: auth }, async (req) => {
    const { memberId } = memberParam.parse(req.params);
    const { rules } = aiSchema.parse(req.body);
    return act(req, (s) => setMemberAi(s, memberId, rules, req.user!.id));
  });

  app.post('/parties/:id/members/:memberId/ai/reset', { preHandler: auth }, async (req) => {
    const { memberId } = memberParam.parse(req.params);
    return act(req, (s) => resetMemberAi(s, memberId, req.user!.id));
  });

  // ---- city (only while the party stands in one) ----

  app.get('/parties/:id/city', { preHandler: auth }, async (req) => {
    const { state } = await ownedParty(req);
    const city = tradeCity(state, world);
    if (!city) throw new HttpError(409, 'not_in_city', 'The party is not near a city');
    const now = Date.now();
    return {
      city: { id: city.id, name: city.name },
      stock: cityStock(city, now, state.level),
      // The shop changes at midnight UTC.
      rotatesAt: (dayOf(now) + 1) * DAY_MS,
      teleports: teleportOptions(state, world, cfg),
    };
  });

  app.post('/parties/:id/city/sell', { preHandler: auth }, async (req) => {
    const { itemIds } = sellSchema.parse(req.body);
    return act(req, (s) => sellItems(s, world, itemIds, req.user!.id));
  });

  app.post('/parties/:id/city/buy', { preHandler: auth }, async (req) => {
    const { stockId } = buySchema.parse(req.body);
    return act(req, (s) => buyItem(s, world, stockId, cfg, req.user!.id, Date.now()));
  });

  app.post('/parties/:id/city/trade', { preHandler: auth }, async (req) => {
    const { itemIds, stockIds } = tradeSchema.parse(req.body);
    return act(req, (s) => tradeItems(s, world, itemIds, stockIds, cfg, req.user!.id, Date.now()));
  });

  app.post('/parties/:id/city/teleport', { preHandler: auth }, async (req) => {
    const { siteId } = teleportSchema.parse(req.body);
    return act(req, (s) => teleport(s, world, cfg, siteId, Date.now(), req.user!.id));
  });

  app.post('/parties/:id/gold/send', { preHandler: auth }, async (req) => {
    const { fromId, toId, amount } = sendGoldSchema.parse(req.body);
    return act(req, (s) => sendGold(s, fromId, toId, amount, req.user!.id));
  });

  app.post('/parties/:id/town/leave', { preHandler: auth }, async (req) => {
    return act(req, (s) => leaveTown(s, Date.now()));
  });
}
