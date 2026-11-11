import { upgradeAi } from '../src/gambit.ts';
import { deriveUnit, weaponRange } from '../src/scaling.ts';
import type {
  LegacyAIRule,
  ArenaDef,
  CombatEvent,
  Point,
  SkillDef,
  Team,
  UnitDef,
  UnitState,
} from '../src/types.ts';

export const attrs = { str: 10, dex: 5, int: 10, vit: 10, energy: 10 };

export function unitDef(
  id: string,
  team: Team,
  skills: string[],
  ai: LegacyAIRule[],
  over: Partial<UnitDef> = {},
): UnitDef {
  return {
    id,
    name: id,
    team,
    level: 5,
    attributes: attrs,
    move: 3,
    skills,
    ai: upgradeAi(ai),
    ...over,
  };
}

export function stateOf(
  def: UnitDef,
  x: number,
  y: number,
  over: Partial<UnitState> = {},
): UnitState {
  const base = deriveUnit(def);
  return {
    def,
    id: def.id,
    team: def.team,
    x,
    y,
    size: def.size ?? 1,
    hp: base.maxHp,
    mana: base.maxMana,
    alive: true,
    base,
    weapon: def.weapon ?? weaponRange(def.level, 'smash'),
    extraDamage: def.extraDamage ?? [],
    resist: def.resist ?? {},
    cooldowns: {},
    statuses: [],
    reaction: true,
    movesLeft: def.move,
    ...over,
  };
}

export function openArena(width: number, height: number, blocked: Point[] = []): ArenaDef {
  const col = (x: number) => Array.from({ length: height }, (_, y) => ({ x, y }));
  return {
    id: 'test',
    width,
    height,
    blocked,
    spawns: { party: col(0), enemy: col(width - 1) },
  };
}

export const melee: SkillDef = {
  id: 'attack',
  name: 'Attack',
  kind: 'damage',
  source: 'weapon',
  attr: 'str',
  power: 10,
  range: 1,
  manaCost: 0,
  cooldown: 0,
  side: 'enemy',
};
export const bolt: SkillDef = {
  id: 'bolt',
  name: 'Bolt',
  kind: 'damage',
  source: 'spell',
  damageType: 'fire',
  attr: 'int',
  power: 10,
  range: 5,
  manaCost: 0,
  cooldown: 0,
  side: 'enemy',
};
export const bow: SkillDef = {
  id: 'shoot',
  name: 'Shoot',
  kind: 'damage',
  source: 'weapon',
  attr: 'dex',
  power: 10,
  range: 5,
  manaCost: 0,
  cooldown: 0,
  side: 'enemy',
};
export const heal: SkillDef = {
  id: 'heal',
  name: 'Heal',
  kind: 'heal',
  source: 'spell',
  attr: 'energy',
  power: 10,
  range: 4,
  manaCost: 5,
  cooldown: 0,
  side: 'ally',
};
export const bigHeal: SkillDef = {
  id: 'big_heal',
  name: 'Big Heal',
  kind: 'heal',
  source: 'spell',
  attr: 'energy',
  power: 20,
  range: 4,
  manaCost: 10,
  cooldown: 0,
  side: 'ally',
};
export const nuke: SkillDef = {
  id: 'nuke',
  name: 'Nuke',
  kind: 'damage',
  source: 'spell',
  damageType: 'fire',
  attr: 'int',
  power: 30,
  range: 5,
  manaCost: 5,
  cooldown: 3,
  side: 'enemy',
};

/** The state of every unit square after each event of a log, rebuilt from the log alone. */
export function* squaresOverTime(events: CombatEvent[]) {
  const at = new Map<string, { x: number; y: number; size: number; alive: boolean }>();
  for (const e of events) {
    if (e.t === 'start') {
      for (const u of e.units) at.set(u.id, { x: u.x, y: u.y, size: u.size ?? 1, alive: true });
    } else if (e.t === 'summon') {
      at.set(e.unit, { x: e.x, y: e.y, size: e.size ?? 1, alive: true });
    } else if (e.t === 'move') {
      const u = at.get(e.unit)!;
      const last = e.path[e.path.length - 1]!;
      u.x = last.x;
      u.y = last.y;
    } else if (e.t === 'death') {
      at.get(e.unit)!.alive = false;
    }
    yield [...at.values()].filter((u) => u.alive);
  }
}
