import type { CombatEvent, Outcome, Point, SurfaceKind } from '@game/engine';
import { gridToScreen } from './iso.ts';

export interface UnitView {
  id: string;
  name: string;
  team: 'party' | 'enemy';
  sprite: string | null;
  level: number;
  /** The top-left tile of the unit, and how many tiles wide and high it is (1, or 2 for a huge one). */
  x: number;
  y: number;
  size: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  alive: boolean;
  statuses: string[];
  /** The skills it can use and their cooldowns in rounds (from the log; missing in older logs). */
  skills?: Array<{ id: string; cooldown: number }>;
  /** Rounds left before each skill on cooldown can be used again. */
  cooldowns: Record<string, number>;
  /** A unit called up in the fight is built before it appears and stays hidden until its summon event. */
  hidden?: boolean;
  /** Called up in the fight (not one of the starting units): it leaves the battle for good when it dies. */
  summoned?: boolean;
  /** The art is drawn facing south-east; the west-facing version is the same sprite flipped. */
  faceLeft: boolean;
  /** The picture of the form it has taken (a druid's bear), or nothing in its own shape. */
  form?: string;
}

export interface ViewState {
  arena: {
    id: string;
    width: number;
    height: number;
    blocked: Point[];
    rooms?: Array<{ id: string; tiles: Point[]; door: Point[] }>;
  };
  /** Hidden rooms still closed (walled up). */
  closedRooms: string[];
  units: Record<string, UnitView>;
  /** Stable unit order (same as the start event). */
  order: string[];
  round: number;
  /** Who acts this round, in turn order (a unit called up in the round joins at the end). */
  turnOrder: string[];
  active: string | null;
  outcome: Outcome | null;
  /** Ground on the floor, by "x,y". */
  surfaces: Record<string, SurfaceKind>;
}

/** How long each event plays at 1x speed, in milliseconds. */
export const DURATION = {
  round: 500,
  turn: 120,
  movePerTile: 200,
  skill: 500,
  miss: 450,
  damage: 550,
  heal: 550,
  status: 250,
  skip: 350,
  summon: 700,
  /** A hidden room's wall breaks open and the units inside come out. */
  roomOpen: 1100,
  teleport: 500,
  surface: 300,
  corpse: 400,
  leap: 600,
  death: 700,
  end: 1500,
  /** A unit turns to face its target before it attacks. */
  flip: 260,
} as const;

export function eventDuration(e: CombatEvent): number {
  switch (e.t) {
    case 'start':
      return 0;
    case 'round':
      return DURATION.round;
    case 'turn':
      return DURATION.turn;
    case 'move':
      if (e.teleport) return DURATION.teleport;
      // A leap is one jump; a charge is a run, twice as fast as a walk.
      if (e.style === 'leap') return DURATION.leap;
      if (e.style === 'charge') return (DURATION.movePerTile / 2) * Math.max(1, e.path.length);
      return DURATION.movePerTile * Math.max(1, e.path.length);
    case 'skill':
      return DURATION.skill;
    case 'miss':
      return DURATION.miss;
    case 'damage':
      return DURATION.damage;
    case 'heal':
      return DURATION.heal;
    case 'status':
      return DURATION.status;
    case 'skip':
      return DURATION.skip;
    case 'summon':
      return DURATION.summon;
    case 'room_open':
      return DURATION.roomOpen;
    case 'death':
      return DURATION.death;
    case 'surface':
      return DURATION.surface;
    case 'corpse':
      return DURATION.corpse;
    case 'end':
      return DURATION.end;
  }
}

export function initialState(
  start: Extract<CombatEvent, { t: 'start' }>,
  events?: readonly CombatEvent[],
): ViewState {
  const units: Record<string, UnitView> = {};
  for (const u of start.units) {
    units[u.id] = {
      id: u.id,
      name: u.name,
      team: u.team,
      sprite: u.sprite,
      level: u.level,
      x: u.x,
      y: u.y,
      size: u.size ?? 1,
      hp: u.hp,
      maxHp: u.maxHp,
      mana: u.mana,
      maxMana: u.maxMana,
      alive: true,
      statuses: [],
      ...(u.skills ? { skills: u.skills } : {}),
      cooldowns: {},
      // Parties start on the left of the screen facing right; enemies face left.
      faceLeft: u.team === 'enemy',
    };
  }
  // Units called up later are built now, hidden, so the scene has them before they appear.
  const later = (events ?? []).filter(
    (e): e is Extract<CombatEvent, { t: 'summon' }> => e.t === 'summon',
  );
  for (const e of later) {
    units[e.unit] = {
      id: e.unit,
      name: e.name,
      team: e.team,
      sprite: e.sprite,
      level: e.level,
      x: e.x,
      y: e.y,
      size: e.size ?? 1,
      hp: e.hp,
      maxHp: e.maxHp,
      mana: e.mana,
      maxMana: e.maxMana,
      alive: true,
      statuses: [],
      cooldowns: {},
      hidden: true,
      summoned: true,
      faceLeft: e.team === 'enemy',
    };
  }
  // Units waiting in hidden rooms are built now too, hidden until their room opens.
  const waiting = (events ?? []).flatMap((e) => (e.t === 'room_open' ? e.units : []));
  for (const u of waiting) {
    units[u.id] = {
      id: u.id,
      name: u.name,
      team: u.team,
      sprite: u.sprite,
      level: u.level,
      x: u.x,
      y: u.y,
      size: u.size ?? 1,
      hp: u.hp,
      maxHp: u.maxHp,
      mana: u.mana,
      maxMana: u.maxMana,
      alive: true,
      statuses: [],
      ...(u.skills ? { skills: u.skills } : {}),
      cooldowns: {},
      hidden: true,
      faceLeft: u.team === 'enemy',
    };
  }
  return {
    arena: start.arena,
    closedRooms: (start.arena.rooms ?? []).map((r) => r.id),
    units,
    order: [
      ...start.units.map((u) => u.id),
      ...later.map((e) => e.unit),
      ...waiting.map((u) => u.id),
    ],
    round: 0,
    turnOrder: [],
    active: null,
    outcome: null,
    surfaces: {},
  };
}

function screenDx(from: Point, to: Point): number {
  return gridToScreen(to.x, to.y).x - gridToScreen(from.x, from.y).x;
}

/** Pure reducer: returns the state after `e`. Never mutates `s`. */
export function applyEvent(s: ViewState, e: CombatEvent): ViewState {
  if (e.t === 'start') return initialState(e);
  const next = structuredClone(s);
  const unit = (id: string) => next.units[id]!;

  switch (e.t) {
    case 'round':
      // Cooldowns run down once a round, between rounds.
      if (e.n > 1) {
        for (const u of Object.values(next.units)) {
          for (const id of Object.keys(u.cooldowns)) {
            if (u.cooldowns[id]! <= 1) delete u.cooldowns[id];
            else u.cooldowns[id]! -= 1;
          }
        }
      }
      next.round = e.n;
      next.turnOrder = [...e.order];
      // Nobody has acted yet in the new round (keeps the turn wheel from jumping to last round's unit).
      next.active = null;
      if (e.mana) {
        for (const [id, mana] of Object.entries(e.mana))
          if (next.units[id]) next.units[id]!.mana = mana;
      }
      break;
    case 'turn':
      next.active = e.unit;
      break;
    case 'move': {
      const u = unit(e.unit);
      const end = e.path[e.path.length - 1]!;
      const dx = screenDx(u, end);
      // A unit that was pushed keeps facing the way it did.
      if (dx !== 0 && !e.forced) u.faceLeft = dx < 0;
      u.x = end.x;
      u.y = end.y;
      break;
    }
    case 'skill': {
      const u = unit(e.unit);
      const dx = screenDx(u, e);
      if (dx !== 0) u.faceLeft = dx < 0;
      if (e.mana !== undefined) u.mana = e.mana;
      // A skill used with the turn (not an opportunity attack) goes on cooldown.
      if (!e.reaction) {
        const cd = u.skills?.find((k) => k.id === e.skill)?.cooldown ?? 0;
        if (cd > 0) u.cooldowns[e.skill] = cd + 1;
      }
      break;
    }
    case 'damage':
    case 'heal':
      unit(e.target).hp = e.hp;
      break;
    case 'status': {
      const u = unit(e.unit);
      u.statuses = e.on
        ? [...new Set([...u.statuses, e.status])]
        : u.statuses.filter((id) => id !== e.status);
      // A form changes the picture and the health.
      if (e.sprite) u.form = e.sprite;
      else if (!e.on && e.maxHp !== undefined) delete u.form;
      if (e.maxHp !== undefined) u.maxHp = e.maxHp;
      if (e.hp !== undefined) u.hp = e.hp;
      break;
    }
    case 'summon': {
      const u = unit(e.unit);
      u.hidden = false;
      u.alive = true;
      u.x = e.x;
      u.y = e.y;
      u.hp = e.hp;
      u.mana = e.mana;
      next.turnOrder = [...next.turnOrder.filter((id) => id !== e.unit), e.unit];
      // It faces the way its side does: parties right, enemies left.
      u.faceLeft = e.team === 'enemy';
      break;
    }
    case 'room_open': {
      next.closedRooms = next.closedRooms.filter((id) => id !== e.room);
      for (const s of e.units) {
        const u = unit(s.id);
        u.hidden = false;
        u.alive = true;
        u.x = s.x;
        u.y = s.y;
        u.hp = s.hp;
        u.mana = s.mana;
      }
      break;
    }
    case 'death':
      unit(e.unit).alive = false;
      unit(e.unit).statuses = [];
      break;
    case 'surface':
      for (const t of e.tiles) {
        if (e.on) next.surfaces[`${t.x},${t.y}`] = e.kind;
        else delete next.surfaces[`${t.x},${t.y}`];
      }
      break;
    case 'corpse':
      // The body was used up: it is no longer on the ground.
      unit(e.unit).hidden = true;
      break;
    case 'end':
      next.outcome = e.outcome;
      next.active = null;
      break;
    default:
      break;
  }
  return next;
}

/** Whether step `i` is an attack whose caster has to turn around first (so the turn plays before the attack). */
export function flipsBefore(
  steps: readonly CombatEvent[],
  states: readonly ViewState[],
  i: number,
): boolean {
  const e = steps[i];
  if (e?.t !== 'skill') return false;
  const u = states[i]!.units[e.unit];
  const after = states[i + 1]!.units[e.unit];
  return !!u && !!after && u.faceLeft !== after.faceLeft;
}

/**
 * states[i] is the state BEFORE steps[i] plays; states[steps.length] is the final state.
 * `steps` is the log without its start event, which only initialises the state.
 */
export function buildTimeline(events: CombatEvent[]): {
  steps: CombatEvent[];
  states: ViewState[];
} {
  const start = events[0];
  if (!start || start.t !== 'start') throw new Error('Replay must begin with a start event');
  const steps = events.slice(1);
  const states: ViewState[] = [initialState(start, events)];
  for (const e of steps) states.push(applyEvent(states[states.length - 1]!, e));
  return { steps, states };
}
