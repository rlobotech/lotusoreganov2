import { type CombatEvent } from '@game/engine';
import { createRng } from '@game/engine';
import { describe, expect, it } from 'vitest';
import { learnFromBook } from '../src/actions.ts';
import {
  bookProblem,
  isUsable,
  learnSkill,
  learnUnlocked,
  memberClassLevel,
  memberClassLevels,
  trainFromFight,
  unlockProblem,
} from '../src/learning.ts';
import { bookItem, rollDrop, starterGear } from '../src/loot.ts';
import { CLASSES, createMember, normalizeMember } from '../src/progression.ts';
import { equippedLimit, levelUpCost, unlockLevel } from '../src/skill-levels.ts';
import { CLASS_NAMES, CLASS_START_SKILLS, SKILL_TREE, treeProblems } from '../src/skill-tree.ts';
import { advance, createParty, defaultConfig, memberUnit, normalizeParty } from '../src/sim.ts';
import { SKILLS } from '../src/skills.ts';
import { STARTER_WORLD as W } from '../src/starter-world.ts';
import type { ClassId, Item, Member, PartyState } from '../src/types.ts';

const classes = Object.keys(CLASSES) as ClassId[];
/** Skills only the units a summon calls up use. */
const SUMMON_SKILLS = [
  'imp_firebolt',
  'skeleton_strike',
  'void_taunt',
  'void_strike',
  'infernal_smash',
  'skeleton_shot',
  // The plain attacks of monsters and summons.
  'basic_shot',
  'basic_bolt',
];
const mk = (cls: ClassId, level = 1): Member =>
  createMember(0, { name: 'A', race: 'human', cls }, level);

/** The events of one skill use with the damage it did, as the engine logs them. */
const use = (unit: string, skill: string, damage: number, heal = 0): CombatEvent[] => [
  { t: 'skill', unit, skill, target: 'x', x: 0, y: 0, vfx: null },
  ...(damage > 0
    ? ([
        {
          t: 'damage',
          target: 'x',
          source: unit,
          skill,
          amount: damage,
          crit: false,
          hp: 0,
          type: 'smash',
          resist: 0,
        },
      ] as CombatEvent[])
    : []),
  ...(heal > 0
    ? ([{ t: 'heal', target: unit, source: unit, skill, amount: heal, hp: 1 }] as CombatEvent[])
    : []),
];

describe('the skill catalogue', () => {
  it('has a tree that follows the rules, and combat skills only for known ids', () => {
    expect(treeProblems()).toEqual([]);
    for (const id of Object.keys(SKILLS)) {
      // Skills that are not in the tree (the basic Attack, and what summons use) belong to no class tree.
      if (id !== 'attack' && !SUMMON_SKILLS.includes(id)) expect(SKILL_TREE[id], id).toBeDefined();
    }
  });

  it('every skill a character can carry has a weapon list that matches a weapon kind', () => {
    for (const s of Object.values(SKILLS)) {
      for (const w of s.weapons ?? []) {
        expect(['sword', 'dagger', 'axe', 'mace', 'hammer', 'staff', 'bow']).toContain(w);
      }
    }
  });

  it('keeps the earlier skills behind starters, so nothing advanced is free', () => {
    for (const id of ['power_strike', 'lunge', 'whirlwind', 'fireball', 'big_heal', 'volley']) {
      const node = SKILL_TREE[id]!;
      expect(
        Object.keys(node.requires.skills ?? {}).length +
          Object.keys(node.requires.classes ?? {}).length,
      ).toBeGreaterThan(0);
    }
    expect(unlockLevel(SKILL_TREE.whirlwind!)).toBeGreaterThan(
      unlockLevel(SKILL_TREE.power_strike!),
    );
  });
});

describe('class starts', () => {
  it.each(classes)('a %s starts with the skills of the sheet at level 1, carried', (cls) => {
    const m = mk(cls);
    for (const id of CLASS_START_SKILLS[cls]!) {
      expect(m.skills, id).toContain(id);
      expect(m.skillLevels[id], id).toBe(1);
    }
    // Everything carried is usable, learned and within the limit.
    expect(m.equipped.length).toBeLessThanOrEqual(equippedLimit(1));
    for (const id of m.equipped) {
      expect(m.skills).toContain(id);
      expect(isUsable(id)).toBe(true);
    }
    // The AI has a row for every active skill the member knows, and ends with the weapon attack.
    expect(m.ai[m.ai.length - 1]!.skill).toBe('weapon_attack');
    for (const rule of m.ai) {
      if (rule.skill !== 'weapon_attack') expect(m.skills, rule.skill).toContain(rule.skill);
    }
    // And it can fight: the unit has at least one skill whose weapon it holds.
    const kind = m.equipment.weapon?.kind;
    const usable = memberUnitSkills(m).filter((id) => {
      const s = SKILLS[id]!;
      return s.source === 'spell' || !s.weapons || (kind && s.weapons.includes(kind));
    });
    expect(usable.length).toBeGreaterThan(0);
    // Nothing is waiting to be learned on day one.
    expect(learnUnlocked(m, 1)).toEqual([]);
  });

  it('the rogue is the dagger class', () => {
    const rogue = CLASSES.rogue;
    expect(starterGear(rogue.kit, 'm', 1).weapon?.kind).toBe('dagger');
    expect(rogue.skills).toContain('dagger_slash');
  });

  it('a member saved before skill levels gets them, with every learned skill at level 1', () => {
    const m = mk('mage');
    const old = { ...m } as Partial<Member>;
    delete old.skillLevels;
    delete old.skillXp;
    delete old.equipped;
    const fixed = normalizeMember(old as Member);
    expect(fixed.skillLevels.ember).toBe(1);
    expect(fixed.equipped).toContain('ember');
  });
});

function memberUnitSkills(m: Member): string[] {
  const p = createParty({
    id: 'p',
    name: 'T',
    seed: 1,
    now: 0,
    world: W,
    members: [
      { name: m.name, race: m.race, cls: m.cls },
      { name: 'B', race: 'human', cls: 'warrior' },
    ],
  });
  return memberUnit(p, p.members[0]!).skills;
}

describe('class skill levels of a member', () => {
  it('add up the levels of the skills of each class tree', () => {
    const m = mk('mage');
    // Arcane Focus, Fire Bolt and Ice Bolt (row 1), each at level 1.
    expect(memberClassLevel(m, 'mage')).toBe(3);
    expect(memberClassLevels(m)).toEqual({ mage: 3 });
    m.skillLevels.ember = 5;
    expect(memberClassLevel(m, 'mage')).toBe(7);
    expect(memberClassLevel(m, 'necromancer')).toBe(0);
  });

  it('count for a character that has skills of another class too', () => {
    const m = mk('mage');
    m.skillLevels.dagger_slash = 3;
    expect(memberClassLevel(m, 'rogue')).toBe(3);
    expect(memberClassLevels(m)).toEqual({ mage: 3, rogue: 3 });
  });
});

describe('training', () => {
  it('a carried skill levels up from what it did, and class levels follow', () => {
    const m = mk('mage');
    const need = levelUpCost(SKILL_TREE.ember!, 1);
    const { levelled } = trainFromFight([m], use(m.id, 'ember', need), 1);
    expect(levelled).toContainEqual({ member: m, skill: 'ember', level: 2, from: 1 });
    expect(m.skillLevels.ember).toBe(2);
    expect(memberClassLevel(m, 'mage')).toBe(4);
  });

  it('a heal trains by the health it restored, a plain skill by its uses', () => {
    const p = mk('priest');
    const before = p.skillXp.heal ?? 0;
    trainFromFight([p], use(p.id, 'heal', 0, 30), 1);
    expect(p.skillXp.heal).toBe(before + 30);
  });

  it('Staff Mastery levels from elemental spells, and weapon masteries from damage with the weapon', () => {
    const mage = mk('mage');
    trainFromFight([mage], use(mage.id, 'ember', 10), 1);
    expect(mage.skillXp.staff_mastery).toBe(1);
    const warrior = mk('warrior');
    expect(warrior.equipment.weapon?.kind).toBe('sword');
    trainFromFight([warrior], use(warrior.id, 'sword_slash', 40), 1);
    expect(warrior.skillXp.sword_one_hand_mastery).toBe(40);
  });

  it('a skill that is not carried does not train', () => {
    const m = mk('mage');
    m.equipped = [];
    trainFromFight([m], use(m.id, 'ember', 500), 1);
    expect(m.skillXp.ember ?? 0).toBe(0);
    expect(m.skillLevels.ember).toBe(1);
  });

  it('a skill of an open tree unlocks when its row, class level and skill levels are met, and is carried if there is room', () => {
    const w = mk('warrior');
    expect(w.skills).not.toContain('power_strike');
    // Row 3: class level 10, and Slash at level 2.
    expect(unlockProblem(w, 1, SKILL_TREE.power_strike!)).toMatch(/Warrior level 10/);
    w.skillLevels.sword_slash = 2;
    w.skillLevels.sword_one_hand_mastery = 8;
    expect(unlockProblem(w, 1, SKILL_TREE.power_strike!)).toBeNull();
    expect(learnUnlocked(w, 1)).toContain('power_strike');
    expect(w.skillLevels.power_strike).toBe(1);
    expect(w.equipped).toContain('power_strike');
  });

  it('starting skills are never learned by training, and a closed tree does not unlock', () => {
    const m = mk('mage');
    expect(unlockProblem(m, 1, SKILL_TREE.gust!)).toMatch(/comes with the class book/);
    expect(unlockProblem(m, 1, SKILL_TREE.chain_lightning!)).toMatch(/Shaman tree is closed/);
    m.skillLevels.ember = 9;
    m.skillLevels.frost_shard = 9;
    // The mage's own row 2 opens with class level 5; the closed Shaman tree stays closed.
    const learned = learnUnlocked(m, 99);
    expect(learned).toEqual(expect.arrayContaining(['staff_bolt', 'staff_strike']));
    expect(learned).not.toContain('chain_lightning');
  });

  it('the carried limit holds: an extra skill is learned but waits for a slot', () => {
    const m = mk('mage');
    for (const id of ['gust', 'rain', 'staff_strike', 'poison_dart', 'fortify'])
      learnSkill(m, 1, id);
    expect(m.equipped).toHaveLength(equippedLimit(1));
    expect(m.skills).toContain('fortify');
    expect(m.equipped).not.toContain('fortify');
  });
});

describe('books', () => {
  function party(): PartyState {
    return createParty({
      id: 'p',
      name: 'T',
      seed: 1,
      now: 0,
      world: W,
      members: [
        { name: 'M', race: 'elf', cls: 'mage' },
        { name: 'W', race: 'human', cls: 'warrior' },
      ],
    });
  }

  it('open a class tree: the hero learns row 1 and the book is used up', () => {
    const p = party();
    p.bag.push(bookItem('rogue', 5, 'b1'));
    const mage = p.members[0]!;
    expect(memberClassLevel(mage, 'rogue')).toBe(0);
    expect(learnFromBook(p, mage.id, 'b1')).toEqual({ ok: true });
    for (const id of CLASS_START_SKILLS.rogue!) {
      expect(mage.skills).toContain(id);
      expect(mage.skillLevels[id]).toBe(1);
    }
    expect(memberClassLevel(mage, 'rogue')).toBe(3);
    expect(memberClassLevels(mage)).toMatchObject({ mage: 3, rogue: 3 });
    expect(p.bag).toHaveLength(0);
  });

  it('teach only row 1; later rows come by themselves once the tree is open', () => {
    const p = party();
    p.bag.push(bookItem('shaman', 5, 'b2'));
    const mage = p.members[0]!;
    expect(learnFromBook(p, mage.id, 'b2')).toEqual({ ok: true });
    expect(mage.skills).toContain('gust');
    expect(mage.skills).not.toContain('storm_bolt');
    mage.skillLevels.spirit_flame = 4;
    expect(learnUnlocked(mage, 1)).toContain('storm_bolt');
  });

  it('are named after the class, and every class has one', () => {
    for (const cls of classes) {
      const book = bookItem(cls, 5, `b_${cls}`);
      expect(book.teachesClass).toBe(cls);
      expect(book.name).toBe(`Book of the ${CLASS_NAMES[cls]}`);
    }
  });

  it('cannot teach what is already known, and only real books work', () => {
    const p = party();
    p.bag.push(bookItem('mage', 5, 'b3'));
    expect(bookProblem(p.members[0]!, p.level, p.bag[0]!)).toMatch(/already knows/);
    expect(learnFromBook(p, 'm1', 'b3')).toMatchObject({ code: 'cannot_learn' });
    expect(p.bag).toHaveLength(1);
    p.bag.push({
      id: 'x',
      name: 'Rock',
      rarity: 'common',
      itemLevel: 1,
      value: 1,
      favorite: false,
    });
    expect(learnFromBook(p, 'm1', 'x')).toMatchObject({ code: 'not_a_book' });
    expect(learnFromBook(p, 'm1', 'nope')).toMatchObject({ code: 'no_item' });
  });

  it('never drop from monsters', () => {
    const rng = createRng(9);
    for (const level of [1, 30, 80]) {
      for (let i = 0; i < 3000; i++) {
        expect(rollDrop(rng, level, `d${i}`)?.teachesClass).toBeUndefined();
      }
    }
  });

  it('saved single-skill books become the book of the skill class', () => {
    const p = party();
    const old = {
      id: 'old',
      name: 'Book of Stab',
      rarity: 'common',
      itemLevel: 5,
      value: 9,
      favorite: false,
      teaches: 'stab',
    } as unknown as Item;
    p.bag.push(old);
    normalizeParty(p, W);
    expect(old.teachesClass).toBe('rogue');
    expect(old.name).toBe('Book of the Rogue');
    expect('teaches' in old).toBe(false);
  });
});

describe('skill and class skill levels in a fight', () => {
  it('make the skills a member carries stronger, and the unit fights with only what it carries', () => {
    const p = createParty({
      id: 'p',
      name: 'T',
      seed: 1,
      now: 0,
      world: W,
      members: [
        { name: 'M', race: 'elf', cls: 'mage' },
        { name: 'W', race: 'human', cls: 'warrior' },
      ],
    });
    const mage = p.members[0]!;
    const base = memberUnit(p, mage);
    // Three skills at level 1: the Mage tree is at level 3, +3% power.
    expect(base.skillMods!.ember!.power).toBeCloseTo(1 * (1 + 0.03));
    mage.skillLevels.ember = 10;
    const grown = memberUnit(p, mage);
    // Skill level 10 is +45%; the Mage tree (level 12) adds 12%.
    expect(grown.skillMods!.ember!.power).toBeCloseTo(1.45 * 1.12);
    mage.skillLevels.ember = 1;
    mage.skillLevels.frost_shard = 20;
    // Every Mage skill gets the power of the whole tree (level 22), and the tree gives one more
    // round of a status (chill) from level 20.
    expect(memberUnit(p, mage).skillMods!.ember!.power).toBeCloseTo(1.22);
    expect(memberUnit(p, mage).skillMods!.frost_shard!.rounds).toBe(1);
    expect(memberUnit(p, mage).skillMods!.ember!.rounds).toBe(1);
    // A skill that is learned but not carried is not in the unit.
    mage.equipped = mage.equipped.filter((id) => id !== 'ember');
    expect(memberUnit(p, mage).skills).not.toContain('ember');
    expect(memberUnit(p, mage).skills).toContain('frost_shard');
  });
});

describe('the feed events of skill levels', () => {
  it('say what the skill was before and where its class tree stands now', () => {
    const p = createParty({
      id: 'p',
      name: 'T',
      seed: 1,
      now: 0,
      world: W,
      members: [
        { name: 'A', race: 'human', cls: 'warrior' },
        { name: 'B', race: 'human', cls: 'priest' },
      ],
    });
    p.activity = { kind: 'start' };
    p.nextAt = 0;
    const r = advance(p, 24 * 3600_000, W, { ...defaultConfig(60_000), maxSteps: 9000 });
    const levels = r.events.filter((e) => e.kind === 'skill_level');
    expect(levels.length).toBeGreaterThan(0);
    for (const e of levels) {
      const pl = e.payload as { skill: string; level: number; from: number; classLevels: object };
      expect(pl.from).toBeLessThan(pl.level);
      expect(Object.keys(pl.classLevels)).toEqual([SKILL_TREE[pl.skill]!.home]);
    }
  }, 60_000);
});
