import { describe, expect, it } from 'vitest';
import {
  badgePoint,
  edgePath,
  missingFor,
  NODE_R,
  RING,
  SECTOR,
  sectorAngle,
  sectorBox,
  wheelLayout,
  WHEEL,
  type WheelLayout,
} from '../src/lib/manage/wheelLayout.ts';

const sk = (
  id: string,
  home: string,
  requires: {
    charLevel?: number;
    classes?: Record<string, number>;
    skills?: Record<string, number>;
  } = {},
) => ({ id, home, requires });

const skills = [
  sk('bow_mastery', 'ranger'),
  sk('ricochet_arrow', 'ranger'),
  sk('shoot', 'ranger', { skills: { ricochet_arrow: 2 } }),
  sk('volley', 'ranger', { classes: { ranger: 25 }, skills: { shoot: 2 } }),
  sk('ember', 'mage'),
  sk('fireball', 'mage', { classes: { mage: 10 }, skills: { ember: 2 } }),
  sk('demonology_mastery', 'warlock'),
  sk('summon_imp', 'warlock', { skills: { demonology_mastery: 1 } }),
  sk('fire_imp', 'mage', { skills: { summon_imp: 1 } }),
  sk('late', 'barbarian', { classes: { barbarian: 80 } }),
];

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Every node must lie inside its own sector, with room for the node itself. */
function insideSectors(layout: WheelLayout): void {
  for (const n of layout.nodes) {
    const r = Math.hypot(n.x, n.y);
    expect(r, n.id).toBeGreaterThan(WHEEL.hub + NODE_R);
    expect(r, n.id).toBeLessThan(WHEEL.rim - NODE_R);
    let off = Math.atan2(n.y, n.x) - sectorAngle(n.school);
    off = Math.atan2(Math.sin(off), Math.cos(off));
    // The node's edge, not only its middle, stays on its side of the sector line.
    const margin = Math.asin(Math.min(1, NODE_R / r));
    expect(Math.abs(off) + margin, n.id).toBeLessThanOrEqual((SECTOR * Math.PI) / 360 + 1e-6);
  }
}

describe('the ring of sectors', () => {
  it('has eleven sectors with the Warrior at the top and the Rogue beside it', () => {
    expect(RING).toHaveLength(11);
    expect(SECTOR).toBeCloseTo(360 / 11);
    const top = badgePoint('warrior');
    expect(top.x).toBeCloseTo(0);
    expect(top.y).toBeLessThan(0);
    expect(dist(badgePoint('rogue'), badgePoint('warrior'))).toBeLessThan(
      dist(badgePoint('rogue'), badgePoint('paladin')),
    );
  });
});

describe('where skills go', () => {
  const layout = wheelLayout(skills);
  const at = (id: string) => layout.nodes.find((n) => n.id === id)!;

  it('puts starters on the first ring and advanced skills further out', () => {
    expect(at('bow_mastery').ring).toBe(0);
    expect(at('ricochet_arrow').ring).toBe(0);
    expect(at('shoot').ring).toBe(1);
    expect(at('volley').ring).toBe(2);
    expect(at('late').ring).toBe(4); // class level 80
    const r = (id: string) => Math.hypot(at(id).x, at(id).y);
    expect(r('shoot')).toBeGreaterThan(r('ricochet_arrow'));
    expect(r('volley')).toBeGreaterThan(r('shoot'));
    expect(r('late')).toBeGreaterThan(r('volley'));
  });

  it('keeps every node inside its own sector, never over a boundary', () => {
    insideSectors(layout);
  });

  it('puts every skill in one sector only, the one of its home class', () => {
    const imps = layout.nodes.filter((n) => n.id === 'summon_imp');
    expect(imps).toHaveLength(1);
    expect(imps[0]!.school).toBe('warlock');
    expect(layout.nodes).toHaveLength(skills.length);
    expect(new Set(layout.nodes.map((n) => n.id)).size).toBe(skills.length);
  });

  it('keeps nodes well apart, even in a crowded school', () => {
    // Fourteen skills with nothing to follow all want the first ring.
    const crowded = wheelLayout(Array.from({ length: 14 }, (_, i) => sk(`k${i}`, 'warlock')));
    insideSectors(crowded);
    for (let i = 0; i < crowded.nodes.length; i++) {
      for (let j = i + 1; j < crowded.nodes.length; j++) {
        expect(dist(crowded.nodes[i]!, crowded.nodes[j]!)).toBeGreaterThan(NODE_R * 2 + 12);
      }
    }
    // A full ring pushes the rest outward instead of stacking them.
    expect(Math.max(...crowded.nodes.map((n) => n.ring))).toBeGreaterThan(1);
  });

  it('keeps nodes apart across the whole wheel with a realistic tree', () => {
    const many = [
      ...Array.from({ length: 6 }, (_, i) => sk(`d${i}`, 'warlock')),
      sk('dd', 'warlock', { skills: { d0: 2, d1: 2 } }),
      sk('de', 'warlock', { skills: { d2: 2 } }),
      sk('df', 'warlock', { classes: { warlock: 40 }, skills: { dd: 3 } }),
      ...Array.from({ length: 5 }, (_, i) => sk(`s${i}`, 'warrior')),
      sk('s_up', 'warrior', { skills: { s0: 2 } }),
    ];
    const lay = wheelLayout(many);
    insideSectors(lay);
    for (let i = 0; i < lay.nodes.length; i++) {
      for (let j = i + 1; j < lay.nodes.length; j++) {
        expect(
          dist(lay.nodes[i]!, lay.nodes[j]!),
          `${lay.nodes[i]!.id}/${lay.nodes[j]!.id}`,
        ).toBeGreaterThan(NODE_R * 2 + 8);
      }
    }
  });

  it('places a skill in line with the skill it needs, so branches run straight out', () => {
    const lay = wheelLayout([
      sk('root', 'warrior'),
      sk('child', 'warrior', { skills: { root: 1 } }),
    ]);
    const root = lay.nodes.find((n) => n.id === 'root')!;
    const child = lay.nodes.find((n) => n.id === 'child')!;
    const angle = (n: { x: number; y: number }) => Math.atan2(n.y, n.x);
    expect(angle(child)).toBeCloseTo(angle(root), 5);
    expect(lay.edges[0]!.d).toMatch(/^M [-\d.]+ [-\d.]+ L /); // straight
  });

  it('joins a skill to the skills it needs, dashed when they are in another tree', () => {
    const byPair = (a: string, b: string) => layout.edges.find((e) => e.from === a && e.to === b);
    expect(byPair('ricochet_arrow', 'shoot')).toMatchObject({ cross: false, school: 'ranger' });
    expect(byPair('ember', 'fireball')?.cross).toBe(false);
    // Fire Imp sits in the Mage tree, the skill it needs in the Warlock tree: a line across trees.
    expect(byPair('summon_imp', 'fire_imp')).toMatchObject({ cross: true, school: 'mage' });
    expect(byPair('demonology_mastery', 'summon_imp')?.cross).toBe(false);
    expect(layout.edges).toHaveLength(5);
  });

  it('survives a requirement loop and unknown requirements', () => {
    const odd = wheelLayout([
      sk('a', 'mage', { skills: { b: 1 } }),
      sk('b', 'mage', { skills: { a: 1 } }),
      sk('c', 'mage', { skills: { missing: 1 } }),
    ]);
    expect(odd.nodes).toHaveLength(3);
    insideSectors(odd);
  });
});

describe('lines that keep clear of other skills', () => {
  const a = { x: 0, y: 0 };
  const b = { x: 200, y: 0 };

  it('are straight when nothing is in the way', () => {
    expect(edgePath(a, b, [{ x: 100, y: 120 }])).toBe('M 0 0 L 200 0');
  });

  it('bend around a skill that sits on the line, and clear it', () => {
    const blocker = { x: 100, y: 0 };
    const d = edgePath(a, b, [blocker]);
    expect(d).toMatch(/Q /);
    // The middle of the bent line is far enough from the skill.
    const [, cx, cy] = d.match(/Q ([-\d.]+) ([-\d.]+)/)!.map(Number) as [number, number, number];
    const mid = { x: 0.25 * a.x + 0.5 * cx + 0.25 * b.x, y: 0.25 * a.y + 0.5 * cy + 0.25 * b.y };
    expect(dist(mid, blocker)).toBeGreaterThan(NODE_R + 8);
  });

  it('never run over a node in a laid out wheel', () => {
    // A skill that needs one two rings out, with another skill in between on the straight line.
    const lay = wheelLayout([
      sk('r0', 'warrior'),
      sk('r1', 'warrior', { skills: { r0: 1 } }),
      sk('r2', 'warrior', { skills: { r1: 1 } }),
      sk('far', 'warrior', { skills: { r0: 1 }, classes: { warrior: 60 } }),
    ]);
    const nodes = Object.fromEntries(lay.nodes.map((n) => [n.id, n]));
    const edge = lay.edges.find((e) => e.from === 'r0' && e.to === 'far')!;
    // Walk the path and keep clear of the nodes that are not its ends.
    const pts: Array<{ x: number; y: number }> = [];
    const m = edge.d.match(
      /M ([-\d.]+) ([-\d.]+) (?:L ([-\d.]+) ([-\d.]+)|Q ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+))/,
    )!;
    const n = m.slice(1).map((v) => (v === undefined ? NaN : Number(v)));
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      if (!Number.isNaN(n[2]!)) {
        pts.push({ x: n[0]! + (n[2]! - n[0]!) * t, y: n[1]! + (n[3]! - n[1]!) * t });
      } else {
        pts.push({
          x: (1 - t) ** 2 * n[0]! + 2 * (1 - t) * t * n[4]! + t * t * n[6]!,
          y: (1 - t) ** 2 * n[1]! + 2 * (1 - t) * t * n[5]! + t * t * n[7]!,
        });
      }
    }
    for (const id of ['r1', 'r2']) {
      for (const p of pts) expect(dist(p, nodes[id]!), id).toBeGreaterThan(NODE_R);
    }
  });
});

describe('what a skill still needs', () => {
  const names = (id: string) => id.replace('_', ' ');
  const state = (level: number, levels: Record<string, number>, classLevel = 0) => ({
    level,
    skillLevels: Object.fromEntries(Object.entries(levels).map(([k, v]) => [k, { level: v }])),
    classLevel: () => classLevel,
  });
  const wall = sk('ice_wall', 'mage', {
    charLevel: 15,
    classes: { mage: 20 },
    skills: { ice_shard: 5, rain: 3 },
  });

  it('lists everything missing, and nothing once it is met', () => {
    expect(missingFor(wall, names, state(10, { ice_shard: 2 }, 8))).toEqual([
      'character level 15 (have 10)',
      'Mage level 20 (have 8)',
      'ice shard level 5 (have 2)',
      'rain level 3 (have 0)',
    ]);
    expect(missingFor(wall, names, state(15, { ice_shard: 5, rain: 3 }, 20))).toEqual([]);
  });
});

describe('zooming to a school', () => {
  it('frames the whole wheel, or the skills of one sector', () => {
    const whole = sectorBox(null);
    expect(whole.w).toBe(WHEEL.size * 2);
    const lay = wheelLayout(skills);
    const bow = sectorBox('ranger', lay);
    expect(bow.w).toBeLessThan(whole.w / 2);
    expect(bow.w).toBe(bow.h);
    for (const n of lay.nodes.filter((x) => x.school === 'ranger')) {
      expect(n.x).toBeGreaterThan(bow.x);
      expect(n.x).toBeLessThan(bow.x + bow.w);
      expect(n.y).toBeGreaterThan(bow.y);
      expect(n.y).toBeLessThan(bow.y + bow.h);
    }
    // With no skills, the middle of the sector.
    const empty = sectorBox('warrior');
    expect(empty.x + empty.w / 2).toBeCloseTo(0);
  });
});

describe('what a skill needs from another tree', () => {
  it('names the class of a required skill that is not in the skill own tree', () => {
    const names = (id: string) => id.replace('_', ' ');
    const skill = { home: 'necromancer', requires: { skills: { fire_aura: 3, summon_x: 1 } } };
    const out = missingFor(skill, names, {
      level: 1,
      skillLevels: {},
      classLevel: () => 0,
      homeOf: (id) => (id === 'fire_aura' ? 'mage' : 'necromancer'),
    });
    expect(out).toEqual(['fire aura (Mage) level 3 (have 0)', 'summon x level 1 (have 0)']);
  });
});
