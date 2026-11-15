import { z } from 'zod';

export const RACES = ['human', 'elf', 'dwarf', 'orc'] as const;
export const CLASS_IDS = [
  'warrior',
  'barbarian',
  'paladin',
  'priest',
  'mage',
  'warlock',
  'necromancer',
  'shaman',
  'druid',
  'ranger',
  'rogue',
] as const;

export const raceSchema = z.enum(RACES);
export const classSchema = z.enum(CLASS_IDS);

/** A party has 4 or 5 heroes (the game is balanced for those sizes) and an account has 2 save slots. */
/** Every attribute of every hero starts at 10, and the points a player places can take it up to 100. */
export const BASE_ATTRIBUTE = 10;
export const MAX_ATTRIBUTE = 100;
/**
 * Skill rules the Spellbook shows (the world package holds the same numbers and a test keeps them equal):
 * a skill is level 1 to 10, each level adds 5% power over level 1, each point of class skill level adds
 * 1%, a tree row asks for 5 more class levels than the one above, and the carried skills grow with the
 * character level (6, then 7 from level 30, 8 from level 60).
 */
export const MAX_SKILL_LEVEL = 10;
export const SKILL_LEVEL_POWER_PCT = 5;
export const CLASS_POINT_POWER_PCT = 1;
export const LEVELS_PER_ROW = 5;
export const MAX_CLASS_SKILL_LEVEL = 100;
export const SKILL_SLOT_LEVELS = [1, 30, 60] as const;
export const MIN_PARTY = 4;
export const MAX_PARTY = 5;
export const MAX_SLOTS = 2;

export const memberInputSchema = z.object({
  name: z.string().trim().min(1).max(20),
  race: raceSchema,
  cls: classSchema,
});

export const createPartySchema = z.object({
  name: z.string().trim().min(2).max(30),
  /** The save slot (1 or 2). Left out: the first free one. */
  slot: z.number().int().min(1).max(MAX_SLOTS).optional(),
  members: z.array(memberInputSchema).min(MIN_PARTY).max(MAX_PARTY),
});
export type CreatePartyInput = z.infer<typeof createPartySchema>;

/** The hunting area: up to ten hexes that touch each other. */
export const huntAreaSchema = z.object({
  tiles: z
    .array(
      z.object({ col: z.number().int().min(0).max(1000), row: z.number().int().min(0).max(1000) }),
    )
    .min(1)
    .max(10),
});
export const destinationSchema = z.object({ siteId: z.string().min(1).max(64) });

export const questEnabledSchema = z.object({ enabled: z.boolean() });

export const pathQuerySchema = z.object({
  col: z.coerce.number().int().min(0).max(1000),
  row: z.coerce.number().int().min(0).max(1000),
});

export const seenSchema = z.object({ upTo: z.number().int().min(0) });

export const SLOT_NAMES = ['weapon', 'offhand', 'head', 'body', 'feet', 'ring', 'charm'] as const;
const idStr = z.string().min(1).max(80);

export const equipSchema = z.object({ memberId: idStr, itemId: idStr });
export const caravanEquipSchema = z.object({ itemId: idStr });
/** Where heroes start a fight: col 0 is the front, 1 the back; rows 0 to 4. Heroes left out keep their tile. */
export const formationSchema = z.object({
  spots: z
    .array(
      z.object({
        memberId: idStr,
        col: z.number().int().min(0).max(1),
        row: z.number().int().min(0).max(4),
      }),
    )
    .max(10),
});
export const caravanUnequipSchema = z.object({ kind: z.enum(['mount', 'pet', 'bag', 'tent']) });
export const petSendSchema = z.object({
  itemIds: z.array(idStr).max(40),
  stockIds: z.array(idStr).max(20),
  /** Quests to take from the board of the city the pet goes to. */
  questIds: z.array(idStr).max(5).default([]),
});
export const learnSchema = z.object({ memberId: idStr, itemId: idStr });
export const carrySchema = z.object({ memberId: idStr, skillId: idStr });
export const unequipSchema = z.object({ memberId: idStr, slot: z.enum(SLOT_NAMES) });
export const moveItemSchema = z.object({
  itemId: idStr,
  to: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('bag') }),
    z.object({ kind: z.literal('personal'), memberId: idStr }),
    z.object({ kind: z.literal('equip'), memberId: idStr, slot: z.enum(SLOT_NAMES).optional() }),
  ]),
});
export const favoriteSchema = z.object({ value: z.boolean() });
export const allocSchema = z.object({
  alloc: z.object({
    str: z.number().int().min(0).max(100).optional(),
    dex: z.number().int().min(0).max(100).optional(),
    int: z.number().int().min(0).max(100).optional(),
    vit: z.number().int().min(0).max(100).optional(),
    energy: z.number().int().min(0).max(100).optional(),
  }),
});
export const autoAllocSchema = z.object({ auto: z.boolean() });
/** The rules themselves are checked by the game rules (world package), which know the skills. */
export const aiSchema = z.object({
  rules: z.array(z.record(z.string(), z.unknown())).max(32),
  /** Activating a skill adds a row for it (left out: unchanged). */
  autoAdd: z.boolean().optional(),
});
export const sellSchema = z.object({ itemIds: z.array(idStr).min(1).max(40) });
export const buySchema = z.object({ stockId: idStr });
/** Sell some items and buy some stock in one step (stock ids may repeat to buy several). */
export const tradeSchema = z.object({
  itemIds: z.array(idStr).max(60),
  stockIds: z.array(idStr).max(30),
});
export const sendGoldSchema = z.object({
  fromId: idStr,
  toId: idStr,
  amount: z.number().int().min(1).max(1_000_000_000),
});
export const teleportSchema = z.object({ siteId: idStr });
export const moveOrderSchema = z.object({ dir: z.union([z.literal(-1), z.literal(1)]) });
