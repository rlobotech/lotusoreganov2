import type { SkillDef, SurfaceKind } from '@game/engine';
import { PASSIVES } from './passives.ts';
import { SKILLS } from './skills.ts';

const GROUND: Record<SurfaceKind, string> = {
  burning: 'burning ground',
  poison: 'a poison cloud',
  ice: 'ice',
  water: 'water',
  holy: 'holy ground (heals allies, burns enemies)',
  vines: 'vines that root enemies',
  smoke: 'smoke that blinds enemies',
  trap: 'a hidden trap that roots and bleeds',
};

const rounds = (n: number) => `${n} round${n === 1 ? '' : 's'}`;
const tiles = (n: number) => `${n} tile${n === 1 ? '' : 's'}`;

/** Sentences for what a skill does beyond a plain hit, heal or status (moves, shapes, ground...). */
export function mechanicNotes(s: SkillDef): string[] {
  const out: string[] = [];
  if (s.charge) out.push('Runs in a straight line to the target first.');
  if (s.leap) out.push('Leaps beside the target and hits around where it lands.');
  if (s.blink) out.push(`Teleports up to ${tiles(s.range)} away from the enemies.`);
  if (s.swap) out.push('Trades places with the target.');
  if (s.pull) out.push(`Pulls the target up to ${tiles(s.pull.distance)} closer.`);
  if (s.push?.knockdown) out.push('Pushed into a wall or a unit, the target is knocked down.');
  // A shape only says who it reaches when the skill does something to them (not ground alone).
  const verb = s.kind === 'damage' ? 'Hits' : s.status || s.cleanse ? 'Reaches' : null;
  if (verb && s.shape === 'cone') out.push(`${verb} everyone in a cone ${tiles(s.range)} long.`);
  if (verb && s.shape === 'line') out.push(`${verb} everyone in a line ${tiles(s.range)} long.`);
  if (verb && s.shape === 'ring')
    out.push(`${verb} everyone within ${tiles(s.radius ?? s.range)}.`);
  if (!verb && s.shape === 'line') out.push(`A line ${tiles(s.range)} long toward the target.`);
  if (s.surface) {
    const where =
      s.surface.radius !== undefined
        ? s.surface.radius === 0
          ? 'on one tile'
          : `within ${tiles(s.surface.radius)}`
        : s.shape === 'line'
          ? 'along the line'
          : 'where it lands';
    out.push(`Leaves ${GROUND[s.surface.kind]} ${where} for ${rounds(s.surface.rounds)}.`);
  }
  if (s.cleanse) out.push('Removes harmful effects.');
  if (s.lifeSteal) out.push(`Heals for ${s.lifeSteal}% of the damage it deals.`);
  if (s.execute) {
    out.push(`x${s.execute.mult} damage against a target under ${s.execute.belowPct}% health.`);
  }
  if (s.corpseBlast) {
    out.push(`Blows up a corpse: ${s.corpseBlast.pct}% of its health as damage around it.`);
  }
  return out;
}

/** The notes of a skill for its card: the mechanics of an active skill, or what a passive does. */
export function skillNotes(id: string): string[] {
  const p = PASSIVES[id];
  if (p) return p.text;
  const s = SKILLS[id];
  return s ? mechanicNotes(s) : [];
}
