import { resistPct, type DamageType, type Rng } from '@game/engine';
import { rollCaravan, rollGear } from './loot.ts';
import { memberAttributes, memberDerived, memberGear, monsterGold } from './progression.ts';
import type { DungeonDef, Item, PartyState, RoomKind, RoomOutcome, StageDef } from './types.ts';

/**
 * Dungeons as rooms joined by corridors (Darkest Dungeon style). Fight rooms fight; the others
 * resolve on their own when the party walks in. Every dungeon ends in its boss room and a chest.
 */

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** What lies between two fights (the corridor room), and what waits just before the boss. */
const BETWEEN: Array<Exclude<RoomKind, 'fight'>> = ['trap', 'curio', 'treasure', 'trap', 'curio'];
const BEFORE_BOSS: Array<Exclude<RoomKind, 'fight'>> = ['shrine', 'treasure', 'shrine'];

const ROOM_NAMES: Record<Exclude<RoomKind, 'fight'>, string[]> = {
  treasure: ['Forgotten cache', 'Treasure nook', 'Looted vault', 'Hidden alcove'],
  trap: ['Trapped corridor', 'Narrow passage', 'Collapsed hall', 'Dart gallery'],
  shrine: ['Old shrine', 'Moonlit altar', 'Quiet spring', 'Candle chapel'],
  curio: ['Strange altar', 'Iron-bound chest', 'Whispering idol', 'Bone pile'],
};

/**
 * Puts rooms between a dungeon's fights: one after every fight but the last two, and one before the
 * boss. The kinds and names come from the dungeon's id, so a dungeon is always the same.
 */
export function withRooms(def: DungeonDef, key: string): DungeonDef {
  if (def.stages.some((s) => s.kind && s.kind !== 'fight')) return def;
  const fights = def.stages;
  const h = hash(key);
  const out: StageDef[] = [];
  fights.forEach((stage, i) => {
    const last = i === fights.length - 1;
    if (last && fights.length > 1) {
      const kind = BEFORE_BOSS[(h >>> 3) % BEFORE_BOSS.length]!;
      out.push(room(kind, fights[i - 1]!, h + i));
    }
    out.push(stage);
    if (i < fights.length - 2) {
      const kind = BETWEEN[(h + i * 7) % BETWEEN.length]!;
      out.push(room(kind, stage, h + i));
    }
  });
  return { ...def, stages: out };
}

function room(kind: Exclude<RoomKind, 'fight'>, near: StageDef, h: number): StageDef {
  const names = ROOM_NAMES[kind];
  return {
    name: names[h % names.length]!,
    kind,
    encounter: near.encounter,
    levelOffset: near.levelOffset,
  };
}

const TRAP_TYPES: DamageType[] = ['piercing', 'fire', 'earth', 'electric'];
const TRAP_TEXT: Record<string, string> = {
  piercing: 'Darts fly from the walls',
  fire: 'Flames burst from the floor',
  earth: 'Poison gas fills the room',
  electric: 'Lightning arcs across the floor',
};

/** Share of max health a trap takes (before resistances), and a cursed curio. */
export const TRAP_SHARE = 0.2;
const CURSE_SHARE = 0.12;

/**
 * Puts hidden rooms in a dungeon's fights: the boss room always has one (two of its court break in
 * when the boss drops below half its health), and every other dungeon has one in its second fight
 * (one or two of the first pack break in after two deaths). Monsters bigger than a tile never wait
 * in a room. Done once (a dungeon that has ambushes is left as it is).
 */
export function withAmbushes(
  def: DungeonDef,
  key: string,
  sizeOf: (t: string) => number,
): DungeonDef {
  if (def.stages.some((s) => s.ambush)) return def;
  const fights = def.stages
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => (s.kind ?? 'fight') === 'fight');
  const small = (st: StageDef) => st.encounter.monsters.filter((m) => sizeOf(m.template) <= 1);
  const stages = def.stages.map((s) => ({ ...s }));
  const boss = fights.filter(({ s }) => s.boss).at(-1);
  if (boss) {
    const court = small(boss.s);
    const pick = court[court.length - 1];
    if (pick) {
      stages[boss.i]!.ambush = {
        trigger: { kind: 'hp_below', pct: 50 },
        monsters: [{ template: pick.template, min: 1, max: 1 }],
      };
    }
  }
  const second = fights.filter(({ s }) => !s.boss)[1];
  if (second && hash(key) % 2 === 0) {
    const pick = small(second.s)[0];
    if (pick) {
      stages[second.i]!.ambush = {
        trigger: { kind: 'deaths', count: 2 },
        monsters: [{ template: pick.template, min: 1, max: 1 }],
      };
    }
  }
  return { ...def, stages };
}

/** The rooms of a dungeon as the client shows them (the corridor view and its room strip). */
export function roomList(def: DungeonDef): Array<{ name: string; kind: RoomKind; boss: boolean }> {
  return def.stages.map((s) => ({ name: s.name, kind: s.kind ?? 'fight', boss: !!s.boss }));
}

/** Whether a dungeon cleared lately is still closed at `at` (it reopens a day after the clear). */
export function dungeonLocked(
  p: Pick<PartyState, 'dungeonLocks'>,
  siteId: string,
  at: number,
): boolean {
  return (p.dungeonLocks?.[siteId] ?? 0) > at;
}

/** "5h 20m" until a time. */
export function waitText(ms: number): string {
  const m = Math.max(1, Math.ceil(ms / 60_000));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/**
 * Chance (percent) that a member avoids a trap: grows with Dexterity against the level, 10% to 45%.
 */
export function dodgeChance(dex: number, level: number): number {
  return Math.round(Math.max(10, Math.min(45, 10 + (40 * dex) / (dex + 2 * level + 10))));
}

/**
 * Rolls what a room without a fight does to the party. 'mimic' means a curio turned out to be a
 * monster: the room becomes a fight with its encounter.
 */
export function resolveRoom(
  p: PartyState,
  rng: Rng,
  stage: StageDef,
  level: number,
  siteId: string,
  idBase: string,
): RoomOutcome | 'mimic' {
  const kind = (stage.kind ?? 'fight') as Exclude<RoomKind, 'fight'>;
  const out: RoomOutcome = {
    kind,
    siteId,
    name: stage.name,
    text: '',
    hp: {},
    mana: {},
    gold: 0,
    items: [],
    dodged: [],
  };
  const living = p.members.filter((m) => m.alive);
  const treasure = (goldTimes: number, second: number) => {
    out.gold = Math.round(monsterGold(level) * goldTimes) + rng.int(0, level);
    out.items.push(rollGear(rng, level, `${idBase}_1`, { atLeast: 'uncommon' }));
    if (rng.chance(second)) out.items.push(rollGear(rng, level, `${idBase}_2`));
  };
  const hurt = (share: number, type: DamageType, canDodge: boolean) => {
    let n = 0;
    for (const m of living) {
      const dex = memberAttributes(m, p.level).dex;
      if (canDodge && rng.chance(dodgeChance(dex, p.level))) {
        out.dodged.push(m.name);
        continue;
      }
      const max = memberDerived(m, p.level).maxHp;
      const resist = resistPct(memberGear(m).resist[type] ?? 0, p.level);
      // A trap never kills: at least 1 health is left.
      const dmg = Math.min(m.hp - 1, Math.round(max * share * (1 - resist)));
      if (dmg > 0) {
        out.hp[m.id] = -dmg;
        n++;
      }
    }
    return n;
  };
  const restore = (hpShare: number, manaShare: number) => {
    for (const m of living) {
      const d = memberDerived(m, p.level);
      const hp = Math.min(d.maxHp - m.hp, Math.round(d.maxHp * hpShare));
      const mana = Math.min(d.maxMana - m.mana, Math.round(d.maxMana * manaShare));
      if (hp > 0) out.hp[m.id] = hp;
      if (mana > 0) out.mana[m.id] = mana;
    }
  };
  const dodgedText = () => (out.dodged.length ? `, ${out.dodged.join(' and ')} dodged` : '');

  if (kind === 'treasure') {
    treasure(6, 50);
    out.text = `${stage.name}: ${out.gold} gold and ${out.items.map((i) => i.name).join(', ')}.`;
  } else if (kind === 'trap') {
    const type = TRAP_TYPES[rng.int(0, TRAP_TYPES.length - 1)]!;
    const n = hurt(TRAP_SHARE, type, true);
    out.text = `${stage.name}: ${TRAP_TEXT[type]}. ${n} hurt${dodgedText()}.`;
  } else if (kind === 'shrine') {
    const roll = rng.int(0, 2);
    if (roll === 0) {
      restore(0.4, 0);
      out.text = `${stage.name}: the party is healed.`;
    } else if (roll === 1) {
      restore(0, 0.5);
      out.text = `${stage.name}: the party's mana is restored.`;
    } else {
      restore(0.25, 0.25);
      out.text = `${stage.name}: the party feels renewed.`;
    }
  } else {
    // A curio: 30% a mimic, 25% loot, 20% a blessing, 25% a curse.
    const roll = rng.int(1, 100);
    if (roll <= 30) return 'mimic';
    if (roll <= 55) {
      treasure(3, 0);
      out.text = `${stage.name}: inside, ${out.gold} gold and ${out.items[0]!.name}.`;
    } else if (roll <= 75) {
      restore(0.3, 0.3);
      out.text = `${stage.name}: a blessing heals the party.`;
    } else {
      const n = hurt(CURSE_SHARE, 'dark', false);
      out.text = `${stage.name}: a curse falls on the party. ${n} hurt.`;
    }
  }
  return out;
}

/**
 * The chest at the end of a dungeon: always one epic piece of gear at the dungeon's level, a 30%
 * chance of a second piece (rare or better), and for a boss dungeon a 35% chance of a caravan
 * accessory.
 */
export function rollChest(rng: Rng, level: number, boss: boolean, idBase: string): Item[] {
  const items = [rollGear(rng, level, `${idBase}_epic`, { rarity: 'epic' })];
  if (rng.chance(30)) items.push(rollGear(rng, level, `${idBase}_2`, { atLeast: 'rare' }));
  if (boss && rng.chance(35)) items.push(rollCaravan(rng, level, `${idBase}_c`));
  return items;
}
