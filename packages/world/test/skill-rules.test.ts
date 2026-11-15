import { describe, expect, it } from 'vitest';
import {
  addSkillXp,
  BASE_COST,
  equipProblem,
  equippedLimit,
  equipSkill,
  learnable,
  levelUpCost,
  newSkillState,
  classLevelOf,
  describeRequirements,
  classPower,
  skillClassPower,
  skillLevelOf,
  statusBonusRounds,
  trainingFor,
  trainSkills,
  unequipSkill,
  unlockLevel,
  unmetSkillRequirements,
  type SkillState,
} from '../src/skill-levels.ts';
import {
  CLASS_IDS,
  CLASS_NAMES,
  CLASS_START_SKILLS,
  isStarter,
  MAX_CLASS_SKILL_LEVEL,
  MAX_SKILL_LEVEL,
  SKILL_TREE,
  skillsOfClass,
  STARTER_IDS,
  startersOf,
  treeProblems,
  type TreeNode,
  PLANNED_TREE,
} from '../src/skill-tree.ts';
import { NEW_SKILLS } from '../src/new-skills.ts';
import { PASSIVES } from '../src/passives.ts';
import { SKILLS } from '../src/skills.ts';
import type { ClassId } from '../src/types.ts';

/** A tree of made-up skills, to test rules the thirty-two starters cannot show. */
function tree(nodes: TreeNode[]): Record<string, TreeNode> {
  return Object.fromEntries(nodes.map((n) => [n.id, n]));
}
const n = (id: string, home: ClassId, over: Partial<TreeNode> = {}): TreeNode => ({
  id,
  name: id,
  home,
  row: 1,
  col: 0,
  requires: {},
  measure: 'uses',
  ...over,
});

describe('the class trees', () => {
  it('are eleven, one for each class, with names', () => {
    expect([...CLASS_IDS].sort()).toEqual(Object.keys(CLASS_START_SKILLS).sort());
    for (const c of CLASS_IDS) expect(CLASS_NAMES[c]).toBeTruthy();
  });

  it('give every skill exactly one home class', () => {
    for (const k of Object.values(SKILL_TREE)) expect(CLASS_IDS, k.id).toContain(k.home);
    const total = CLASS_IDS.reduce((sum, c) => sum + skillsOfClass(c).length, 0);
    expect(total).toBe(Object.keys(SKILL_TREE).length);
  });
});

describe('the class starts', () => {
  it('only hold skills of the class own tree, and every tree skill that is a starter is carried by its class', () => {
    for (const [cls, ids] of Object.entries(CLASS_START_SKILLS)) {
      for (const id of ids) expect(SKILL_TREE[id]!.home, `${cls}: ${id}`).toBe(cls);
    }
    // The shared starters became one copy per class, with names that fit the class.
    const names = (ids: string[]) => ids.map((id) => SKILL_TREE[id]!.name);
    expect(names(CLASS_START_SKILLS.paladin!)).toEqual([
      'Holy Mace Mastery',
      'Mace Two Handed Mastery',
      'Righteous Strike',
    ]);
    expect(names(CLASS_START_SKILLS.shaman!)).toEqual(['Spirit Focus', 'Spirit Flame', 'Gust']);
    const foci = ['staff_mastery', 'dark_focus', 'death_focus', 'spirit_focus', 'nature_focus'];
    expect(foci.map((id) => SKILL_TREE[id]!.home).sort()).toEqual(
      ['druid', 'mage', 'necromancer', 'shaman', 'warlock'].sort(),
    );
    expect(foci.every((id) => SKILL_TREE[id]!.trainedBy?.by === 'elemental')).toBe(true);
    expect(new Set(foci.map((id) => SKILL_TREE[id]!.name)).size).toBe(5);
    expect(SKILL_TREE.axe_slash!.name).toBe('Savage Chop');
    expect(SKILL_TREE.dagger_slash!.name).toBe('Nick');
  });

  it('give every copy a combat definition that matches the skill it copies', () => {
    for (const [copy, from] of [
      ['righteous_strike', 'blunt_strike'],
      ['lay_on_hands', 'heal'],
      ['spirit_flame', 'ember'],
      ['storm_bolt', 'staff_bolt'],
    ] as const) {
      const a = SKILLS[copy]!;
      const b = SKILLS[from]!;
      expect(a.name).not.toBe(b.name);
      expect({ ...a, id: '', name: '' }).toEqual({ ...b, id: '', name: '' });
    }
  });
});

describe('the starting skills of the sheet', () => {
  it('are thirty-two (row 1 of every tree), and every tree has a start', () => {
    expect(STARTER_IDS).toHaveLength(32);
    for (const c of CLASS_IDS) expect(startersOf(c).length, c).toBeGreaterThan(0);
  });

  it('follow the rules of the tree (no loops, known classes and skills, levels in range)', () => {
    expect(treeProblems()).toEqual([]);
  });

  it('give every class the starts of the sheet and need nothing the class lacks', () => {
    expect(Object.keys(CLASS_START_SKILLS).sort()).toEqual(
      [
        'barbarian',
        'druid',
        'mage',
        'necromancer',
        'paladin',
        'priest',
        'ranger',
        'rogue',
        'shaman',
        'warlock',
        'warrior',
      ].sort(),
    );
    expect(CLASS_START_SKILLS.mage).toEqual(['ember', 'frost_shard', 'staff_mastery']);
    expect(CLASS_START_SKILLS.rogue).toEqual(['dagger_mastery', 'dagger_slash', 'dash']);
    for (const ids of Object.values(CLASS_START_SKILLS)) {
      for (const id of ids) expect(SKILL_TREE[id], id).toBeDefined();
    }
  });

  it('keep Slash as three separate skills, one per class, with a shared family', () => {
    const slashes = Object.values(SKILL_TREE).filter((k) => k.family === 'slash');
    expect(slashes.map((k) => k.id).sort()).toEqual(['axe_slash', 'dagger_slash', 'sword_slash']);
    expect(slashes.map((k) => k.home).sort()).toEqual(['barbarian', 'rogue', 'warrior']);
    const s = newSkillState(['axe_slash', 'sword_slash']);
    s.skillLevels.axe_slash = 5;
    expect(skillLevelOf(s, 'sword_slash')).toBe(1);
    expect(classLevelOf(s, 'barbarian')).toBe(5);
    expect(classLevelOf(s, 'warrior')).toBe(1);
  });

  it('put Summon Imp in row 1 of the Warlock tree, next to Demonology Mastery', () => {
    const imp = SKILL_TREE.summon_imp!;
    expect(imp.home).toBe('warlock');
    expect(skillsOfClass('warlock').map((k) => k.id)).toContain('summon_imp');
    expect(skillsOfClass('mage').map((k) => k.id)).not.toContain('summon_imp');
    expect(imp.requires).toEqual({});
    expect(isStarter(imp)).toBe(true);
    expect(isStarter(SKILL_TREE.ember!)).toBe(true);
  });

  it('make masteries passive and train them by what they are about', () => {
    for (const id of ['bow_mastery', 'staff_mastery', 'dagger_mastery', 'shield_mastery']) {
      expect(SKILL_TREE[id]!.passive, id).toBe(true);
    }
    expect(SKILL_TREE.ember!.passive).toBeUndefined();
    expect(SKILL_TREE.staff_mastery!.trainedBy).toEqual({ by: 'elemental' });
  });
});

describe('class skill level and power', () => {
  const t = tree([n('a1', 'barbarian'), n('a2', 'barbarian'), n('s1', 'warrior'), n('m1', 'mage')]);

  it('is the sum of the skill levels of the tree', () => {
    const s = newSkillState();
    s.skillLevels = { a1: 3, a2: 4, s1: 2 };
    expect(classLevelOf(s, 'barbarian', t)).toBe(7);
    expect(classLevelOf(s, 'warrior', t)).toBe(2);
    expect(classLevelOf(s, 'mage', t)).toBe(0);
  });

  it('is the same for any character: a level in a tree that is not its own class counts', () => {
    // Nothing here knows the character's class: whoever knows the skills has the level.
    const s = newSkillState();
    s.skillLevels = { m1: 4 };
    expect(classLevelOf(s, 'mage', t)).toBe(4);
    expect(skillClassPower(s, t.m1!, t)).toBeCloseTo(classPower(4));
  });

  it('is capped at 100, so a tree with more than ten skills fills sooner', () => {
    const many = tree(Array.from({ length: 14 }, (_, i) => n(`k${i}`, 'mage')));
    const s = newSkillState();
    for (let i = 0; i < 10; i++) s.skillLevels[`k${i}`] = MAX_SKILL_LEVEL;
    expect(classLevelOf(s, 'mage', many)).toBe(MAX_CLASS_SKILL_LEVEL);
    for (let i = 10; i < 14; i++) s.skillLevels[`k${i}`] = MAX_SKILL_LEVEL;
    expect(classLevelOf(s, 'mage', many)).toBe(MAX_CLASS_SKILL_LEVEL);
    const s2 = newSkillState();
    for (let i = 0; i < 9; i++) s2.skillLevels[`k${i}`] = 10;
    s2.skillLevels.k9 = 3;
    s2.skillLevels.k10 = 4;
    expect(classLevelOf(s2, 'mage', many)).toBe(97);
  });

  it('gives one percent of power per class skill point', () => {
    expect(classPower(0)).toBe(1);
    expect(classPower(50)).toBeCloseTo(1.5);
    expect(classPower(100)).toBeCloseTo(2);
  });

  it('gives a skill the power of its home tree only', () => {
    const s = newSkillState();
    s.skillLevels = { a1: 30, a2: 20, s1: 4 };
    expect(skillClassPower(s, t.s1!, t)).toBeCloseTo(classPower(4));
    expect(skillClassPower(s, t.a1!, t)).toBeCloseTo(classPower(50));
  });

  it('stretches a status by one round for every twenty points', () => {
    expect(statusBonusRounds(0)).toBe(0);
    expect(statusBonusRounds(19)).toBe(0);
    expect(statusBonusRounds(20)).toBe(1);
    expect(statusBonusRounds(39)).toBe(1);
    expect(statusBonusRounds(100)).toBe(5);
  });
});

describe('raising a skill level by use', () => {
  const starter = n('starter', 'mage', { measure: 'damage' });
  const hard = n('hard', 'mage', { measure: 'damage', requires: { classes: { mage: 50 } } });
  const t = tree([starter, hard]);

  it('costs more for every level', () => {
    for (let l = 1; l < MAX_SKILL_LEVEL - 1; l++) {
      expect(levelUpCost(starter, l + 1)).toBeGreaterThan(levelUpCost(starter, l));
    }
    expect(levelUpCost(starter, MAX_SKILL_LEVEL)).toBe(0);
    expect(levelUpCost(starter, 0)).toBe(0);
  });

  it('is cheap for a starter and dear for a skill that unlocks late', () => {
    expect(unlockLevel(starter)).toBe(0);
    expect(unlockLevel(hard)).toBe(50);
    expect(levelUpCost(starter, 1)).toBe(BASE_COST.damage);
    expect(levelUpCost(hard, 1)).toBeGreaterThan(levelUpCost(starter, 1) * 4);
    // The character level counts too.
    const gated = n('gated', 'mage', { requires: { charLevel: 60 } });
    expect(unlockLevel(gated)).toBe(60);
    expect(levelUpCost(gated, 1)).toBeGreaterThan(levelUpCost(n('free', 'mage'), 1));
  });

  it('has a measure of its own: damage, healing or uses', () => {
    const heal = n('heal', 'priest', { measure: 'healing' });
    const cast = n('cast', 'priest', { measure: 'uses' });
    expect(levelUpCost(heal, 1)).toBe(BASE_COST.healing);
    expect(levelUpCost(cast, 1)).toBe(BASE_COST.uses);
  });

  it('levels up as experience comes in, keeps the rest, and stops at the top', () => {
    const s = newSkillState(['starter']);
    expect(addSkillXp(s, starter, levelUpCost(starter, 1) - 1)).toBe(0);
    expect(skillLevelOf(s, 'starter')).toBe(1);
    expect(addSkillXp(s, starter, 1)).toBe(1);
    expect(skillLevelOf(s, 'starter')).toBe(2);
    expect(s.skillXp.starter).toBe(0);
    // A big amount can give several levels at once and leave a remainder.
    const big = levelUpCost(starter, 2) + levelUpCost(starter, 3) + 5;
    expect(addSkillXp(s, starter, big)).toBe(2);
    expect(skillLevelOf(s, 'starter')).toBe(4);
    expect(s.skillXp.starter).toBe(5);
    addSkillXp(s, starter, 10 ** 9);
    expect(skillLevelOf(s, 'starter')).toBe(MAX_SKILL_LEVEL);
    expect(s.skillXp.starter).toBe(0);
    expect(addSkillXp(s, starter, 1000)).toBe(0);
  });

  it('gives nothing to a skill that is not known', () => {
    const s = newSkillState();
    expect(addSkillXp(s, starter, 10 ** 6)).toBe(0);
    expect(skillLevelOf(s, 'starter')).toBe(0);
  });

  it('only trains a skill that is carried (one that is not in the AI is never used)', () => {
    const s = newSkillState(['starter']);
    const use = { skillId: 'starter', damage: 500, heal: 0 };
    expect(trainingFor(s, use, t)).toEqual([]);
    s.equipped = ['starter'];
    expect(trainingFor(s, use, t)).toEqual([['starter', 500]]);
    expect(trainSkills(s, use, t)).toEqual(['starter']);
    expect(skillLevelOf(s, 'starter')).toBe(2);
  });
});

describe('what a use trains', () => {
  const s: SkillState = newSkillState(Object.keys(SKILL_TREE));
  s.equipped = ['ember', 'heal', 'ricochet_arrow', 'sword_slash', 'summon_imp'];
  const of = (use: Parameters<typeof trainingFor>[1]) => Object.fromEntries(trainingFor(s, use));

  it('trains a damage skill by the damage, a heal by the healing, a plain skill by the use', () => {
    expect(
      of({ skillId: 'ember', damage: 40, heal: 0, spell: true, element: 'fire' }),
    ).toMatchObject({
      ember: 40,
    });
    // A heal also trains Inner Light (the priest passive grows with the healing spells' uses).
    expect(of({ skillId: 'heal', damage: 0, heal: 25, spell: true })).toEqual({
      heal: 25,
      inner_light: 1,
    });
    expect(of({ skillId: 'summon_imp', damage: 0, heal: 0, spell: true })).toMatchObject({
      summon_imp: 1,
    });
  });

  it('trains Staff Mastery from any elemental spell, and not from a weapon hit', () => {
    const spell = of({ skillId: 'ember', damage: 30, heal: 0, spell: true, element: 'fire' });
    expect(spell.staff_mastery).toBe(1);
    const hit = of({ skillId: 'sword_slash', damage: 30, heal: 0, weaponKind: 'sword', hands: 1 });
    expect(hit.staff_mastery).toBeUndefined();
  });

  it('trains weapon masteries by damage with that weapon, split by hands and dual wield', () => {
    const oneHand = of({
      skillId: 'sword_slash',
      damage: 30,
      heal: 0,
      weaponKind: 'sword',
      hands: 1,
    });
    expect(oneHand.sword_one_hand_mastery).toBe(30);
    expect(oneHand.sword_two_handed_mastery).toBeUndefined();
    expect(oneHand.sword_slash).toBe(30);
    const twoHand = of({
      skillId: 'sword_slash',
      damage: 50,
      heal: 0,
      weaponKind: 'sword',
      hands: 2,
    });
    expect(twoHand.sword_two_handed_mastery).toBe(50);
    expect(twoHand.sword_one_hand_mastery).toBeUndefined();
    const bow = of({ skillId: 'ricochet_arrow', damage: 20, heal: 0, weaponKind: 'bow', hands: 2 });
    expect(bow.bow_mastery).toBe(20);
    const dual = of({
      skillId: 'sword_slash',
      damage: 10,
      heal: 0,
      weaponKind: 'axe',
      hands: 1,
      dual: true,
    });
    expect(dual.axe_dual_wield_mastery).toBe(10);
    expect(dual.axe_two_handed_mastery).toBeUndefined();
    // A mace kind and a hammer kind both train the Mace masteries.
    const hammer = of({
      skillId: 'sword_slash',
      damage: 10,
      heal: 0,
      weaponKind: 'hammer',
      hands: 2,
    });
    expect(hammer.mace_two_handed_mastery).toBe(10);
  });

  it('trains Shield Mastery by the damage the shield stops, and the demon mastery by its skill', () => {
    expect(of({ skillId: 'none', damage: 0, heal: 0, blocked: 12 }).shield_mastery).toBe(12);
    expect(of({ skillId: 'none', damage: 0, heal: 0 }).shield_mastery).toBeUndefined();
    expect(of({ skillId: 'summon_imp', damage: 0, heal: 0, spell: true }).demonology_mastery).toBe(
      1,
    );
    expect(
      of({ skillId: 'ember', damage: 3, heal: 0, spell: true, element: 'fire' }).demonology_mastery,
    ).toBeUndefined();
  });

  it('does not train a mastery the character has not learned', () => {
    const bare = newSkillState(['ember']);
    bare.equipped = ['ember'];
    const got = Object.fromEntries(
      trainingFor(bare, { skillId: 'ember', damage: 5, heal: 0, spell: true, element: 'fire' }),
    );
    expect(got).toEqual({ ember: 5 });
  });
});

describe('requirements', () => {
  const t = tree([
    n('ice_shard', 'mage'),
    n('rain', 'mage'),
    n('ice_wall', 'mage', {
      requires: { charLevel: 15, classes: { mage: 20 }, skills: { ice_shard: 5, rain: 3 } },
    }),
  ]);

  it('need the character level, the class skill level and the skills, all together', () => {
    const s = newSkillState(['ice_shard', 'rain']);
    s.skillLevels = { ice_shard: 5, rain: 3 };
    const wall = t.ice_wall!;
    expect(unmetSkillRequirements(s, 15, wall, t)).toEqual(['Mage level 20 (have 8)']);
    s.skillLevels.ice_shard = 10;
    s.skillLevels.rain = 10;
    expect(unmetSkillRequirements(s, 15, wall, t)).toEqual([]);
    expect(unmetSkillRequirements(s, 14, wall, t)).toEqual(['character level 15 (have 14)']);
    s.skillLevels.rain = 2;
    expect(unmetSkillRequirements(s, 15, wall, t).join()).toMatch(/rain level 3 \(have 2\)/);
  });

  it('say everything that is missing', () => {
    const s = newSkillState();
    expect(unmetSkillRequirements(s, 1, t.ice_wall!, t)).toHaveLength(4);
  });

  it('list what can be learned now, starters first', () => {
    const s = newSkillState();
    expect(learnable(s, 1, t).map((k) => k.id)).toEqual(['ice_shard', 'rain']);
    s.skillLevels = { ice_shard: 10, rain: 10 };
    expect(learnable(s, 15, t).map((k) => k.id)).toEqual(['ice_wall']);
  });

  it('may name skills and class levels of other trees', () => {
    // The example of the design: a Fire Skeleton Warrior in the Necromancer tree.
    const x = tree([
      n('summon_skeleton_warrior', 'necromancer'),
      n('fire_aura', 'mage'),
      n('fire_skeleton_warrior', 'necromancer', {
        requires: { skills: { summon_skeleton_warrior: 5, fire_aura: 3 }, classes: { mage: 3 } },
      }),
    ]);
    const s = newSkillState();
    s.skillLevels = { summon_skeleton_warrior: 5, fire_aura: 2 };
    const fsw = x.fire_skeleton_warrior!;
    expect(unmetSkillRequirements(s, 1, fsw, x)).toEqual([
      'Mage level 3 (have 2)',
      'fire_aura (Mage) level 3 (have 2)',
    ]);
    s.skillLevels.fire_aura = 3;
    expect(unmetSkillRequirements(s, 1, fsw, x)).toEqual([]);
  });

  it('ask for the class level of the row, on top of the skills a node needs', () => {
    const s = newSkillState(['sword_slash']);
    const ps = SKILL_TREE.power_strike!;
    expect(ps.requires).toEqual({ classes: { warrior: 10 }, skills: { sword_slash: 2 } });
    expect(unmetSkillRequirements(s, 1, ps).join()).toMatch(/Warrior level 10/);
    s.skillLevels.sword_slash = 10;
    expect(unmetSkillRequirements(s, 1, ps)).toEqual([]);
  });
});

describe('carried skills', () => {
  it('start at six, seven from level 30 and eight from level 60', () => {
    expect(equippedLimit(1)).toBe(6);
    expect(equippedLimit(29)).toBe(6);
    expect(equippedLimit(30)).toBe(7);
    expect(equippedLimit(59)).toBe(7);
    expect(equippedLimit(60)).toBe(8);
    expect(equippedLimit(100)).toBe(8);
  });

  const many = tree(Array.from({ length: 9 }, (_, i) => n(`k${i}`, 'mage')));
  const known = () => newSkillState(Object.keys(many));

  it('stop at the limit, and the limit grows with the level', () => {
    const s = known();
    for (let i = 0; i < 6; i++) expect(equipSkill(s, 1, `k${i}`, many)).toBeNull();
    expect(equipSkill(s, 1, 'k6', many)).toMatch(/only 6/);
    expect(equipSkill(s, 30, 'k6', many)).toBeNull();
    expect(equipSkill(s, 30, 'k7', many)).toMatch(/only 7/);
    expect(equipSkill(s, 60, 'k7', many)).toBeNull();
    expect(s.equipped).toHaveLength(8);
    expect(equipSkill(s, 100, 'k8', many)).toMatch(/only 8/);
  });

  it('can be put down to make room, and refuse unknown, repeated and unlearned skills', () => {
    const s = known();
    expect(equipProblem(s, 1, 'nope', many)).toBe('unknown skill');
    delete s.skillLevels.k0;
    expect(equipProblem(s, 1, 'k0', many)).toBe('not learned yet');
    equipSkill(s, 1, 'k1', many);
    expect(equipProblem(s, 1, 'k1', many)).toBe('already carried');
    unequipSkill(s, 'k1');
    expect(s.equipped).toEqual([]);
    expect(equipProblem(s, 1, 'k1', many)).toBeNull();
  });

  it('give masteries no slot: they are always on', () => {
    const s = newSkillState(['staff_mastery']);
    expect(equipProblem(s, 1, 'staff_mastery')).toMatch(/takes no slot/);
  });
});

describe('names of the combat skills', () => {
  it('match the names of the tree, so the log, the AI tab and the spellbook agree', () => {
    for (const k of Object.values(SKILL_TREE)) {
      const def = SKILLS[k.id];
      if (def) expect(def.name, k.id).toBe(k.name);
    }
  });
});

describe('describing requirements', () => {
  it('lists the character level, class levels and skills, naming the class of a skill of another tree', () => {
    const x = tree([
      n('summon_skeleton_warrior', 'necromancer'),
      n('fire_aura', 'mage'),
      n('fire_skeleton_warrior', 'necromancer', {
        requires: {
          charLevel: 20,
          classes: { necromancer: 30 },
          skills: { summon_skeleton_warrior: 5, fire_aura: 3 },
        },
      }),
    ]);
    expect(describeRequirements(x.fire_skeleton_warrior!, x)).toEqual([
      'Character level 20',
      'Necromancer level 30',
      'summon_skeleton_warrior level 5',
      'fire_aura (Mage) level 3',
    ]);
    expect(describeRequirements(x.fire_aura!, x)).toEqual([]);
  });
});

describe('the rows of a class tree', () => {
  const at = (id: string, row: number, col: number, over: Partial<TreeNode> = {}): TreeNode => {
    const requires = { ...over.requires };
    if (row > 1) requires.classes = { ...requires.classes, warrior: (row - 1) * 5 };
    return n(id, 'warrior', { ...over, row, col, requires });
  };
  /** The other ten classes get a valid single skill so only the warrior tree is under test. */
  const full = (warrior: TreeNode[]): Record<string, TreeNode> =>
    tree([...warrior, ...CLASS_IDS.filter((c) => c !== 'warrior').map((c) => n(`s_${c}`, c))]);

  it('put every skill in a place: at most 3 per row, rows from 1 (some empty), class level 5 per row', () => {
    for (const cls of CLASS_IDS) {
      const nodes = skillsOfClass(cls);
      const rows = Math.max(...nodes.map((k) => k.row));
      for (let r = 1; r <= rows; r++) {
        const here = nodes.filter((k) => k.row === r);
        expect(here.length, `${cls} row ${r}`).toBeLessThanOrEqual(3);
        for (const k of here) {
          expect(k.requires.classes?.[cls] ?? 0, k.id).toBe(r === 1 ? 0 : (r - 1) * 5);
        }
      }
    }
  });

  it('accept a clean tree (empty rows too) and refuse a fourth skill in a row and a shared place', () => {
    const ok = [at('a', 1, 0), at('b', 1, 1), at('c', 1, 2), at('d', 2, 0)];
    expect(treeProblems(full(ok))).toEqual([]);
    expect(treeProblems(full([...ok, at('e', 1, 3)])).join()).toMatch(/column 3/);
    expect(treeProblems(full([at('a', 1, 0), at('d', 3, 0)]))).toEqual([]);
    expect(treeProblems(full([at('a', 1, 0), at('b', 1, 0)])).join()).toMatch(/share a place/);
  });

  it('refuse arrows that cross or run through another skill', () => {
    const crossing = [
      at('a', 1, 0),
      at('b', 1, 2),
      at('c', 2, 0, { requires: { skills: { b: 1 } } }),
      at('d', 2, 2, { requires: { skills: { a: 1 } } }),
    ];
    expect(treeProblems(full(crossing)).join()).toMatch(/cross/);
    const through = [
      at('a', 1, 0),
      at('m', 2, 0),
      at('x', 3, 0, { requires: { skills: { a: 1 } } }),
    ];
    expect(treeProblems(full(through)).join()).toMatch(/runs through m/);
    const parallel = [
      at('a', 1, 0),
      at('b', 1, 1),
      at('c', 2, 0, { requires: { skills: { a: 1 } } }),
      at('d', 2, 1, { requires: { skills: { b: 1 } } }),
    ];
    expect(treeProblems(full(parallel))).toEqual([]);
  });

  it('keep row 1 free of requirements and an arrow always coming from a row above', () => {
    expect(treeProblems(full([at('a', 1, 0, { requires: { skills: { a: 1 } } })])).join()).toMatch(
      /row 1 needs nothing/,
    );
    const sideways = [
      at('a', 1, 0),
      at('b', 2, 0),
      at('c', 2, 1, { requires: { skills: { b: 1 } } }),
    ];
    expect(treeProblems(full(sideways)).join()).toMatch(/must come from a row above/);
  });
});

describe('the 60 planned skills', () => {
  it('fit in the trees with the skills there now: places, rows and arrows', () => {
    // 33 are in the game (seven classes), the other 27 wait for their combat definitions.
    const live = Object.keys(SKILL_TREE).filter(
      (id) => NEW_SKILLS.some((s) => s.id === id) || PASSIVES[id],
    );
    expect(live).toHaveLength(33);
    expect(Object.keys(PLANNED_TREE)).toHaveLength(27);
    expect(Object.keys(PLANNED_TREE).filter((id) => SKILL_TREE[id])).toEqual([]);
    expect(treeProblems({ ...SKILL_TREE, ...PLANNED_TREE })).toEqual([]);
    expect(Math.max(...Object.values(PLANNED_TREE).map((n) => n.row))).toBe(17);
  });
});
