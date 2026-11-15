import {
  CONDITION_CATALOG,
  WAIT_ID,
  WEAPON_ATTACK_ID,
  MOVE_CATALOG,
  type AiConditionInfo,
  type AiMoveInfo,
  type MemberInfo,
  type AiRuleInfo,
  type AiTargetName,
  type ConditionCatalogEntry,
  type ConditionScopeName,
  type SkillInfo,
  GROUND_CHOICES,
} from '@game/shared';
import { STATUS_INFO, statusInfo } from '../labels.ts';

const CATALOG = new Map(CONDITION_CATALOG.map((c) => [c.kind, c]));

/** How many conditions a row shows in the overview before "+N more". */
export const SHOWN_CONDITIONS = 2;

export const TARGET_LABELS: Record<AiTargetName, string> = {
  self: 'Self',
  ally: 'Ally',
  enemy: 'Enemy',
  ground: 'Ground',
};

/** One condition in words: "Target HP below 50%", "Target within 3 tiles", "Target lacks status Poison". */
export function conditionText(c: AiConditionInfo): string {
  const def = CATALOG.get(c.kind);
  if (!def) return c.kind;
  if (c.value === undefined) return def.label;
  const value =
    def.value === 'percent'
      ? `${c.value}%`
      : def.value === 'status'
        ? statusInfo(String(c.value)).name
        : def.value === 'ground'
          ? (GROUND_CHOICES.find((g) => g.id === c.value)?.name ?? String(c.value))
          : String(c.value);
  return def.label.includes(' X ') || def.label.endsWith(' X')
    ? def.label.replace(/\bX\b/, value)
    : `${def.label} ${value}`;
}

export interface ConditionChip {
  text: string;
  /** Not required: only ranks the targets. */
  optional: boolean;
}

export const chipOf = (c: AiConditionInfo): ConditionChip => ({
  text: conditionText(c),
  optional: c.required === false,
});

/** The conditions of a row for the overview: the first few, and how many more there are. */
export function shownConditions(row: AiRuleInfo): { chips: ConditionChip[]; more: number } {
  const all = (row.conditions ?? []).map(chipOf);
  return {
    chips: all.slice(0, SHOWN_CONDITIONS),
    more: Math.max(0, all.length - SHOWN_CONDITIONS),
  };
}

/** What a row aims at: its own target, else the side of its skill (never the ground). Wait aims at nothing. */
export function effectiveTarget(
  row: AiRuleInfo,
  skills: readonly Pick<SkillInfo, 'id' | 'side'>[],
): AiTargetName | null {
  if (row.skill === WAIT_ID) return null;
  if (row.target) return row.target;
  if (row.skill === WEAPON_ATTACK_ID) return 'enemy';
  const side = skills.find((s) => s.id === row.skill)?.side;
  return side === 'self' ? 'self' : side === 'ally' ? 'ally' : 'enemy';
}

export function actionName(id: string, skills: readonly Pick<SkillInfo, 'id' | 'name'>[]): string {
  if (id === WEAPON_ATTACK_ID) return 'Weapon attack';
  if (id === WAIT_ID) return 'Wait';
  return skills.find((s) => s.id === id)?.name ?? id;
}

/** The hover text of a row's conditions: every one, the optional ones marked. */
export function conditionsTip(row: AiRuleInfo): string {
  const list = row.conditions ?? [];
  if (list.length === 0) return 'No conditions\nThis row is used whenever its skill can be.';
  return [
    `Conditions (${list.length})`,
    ...list.map(
      (c, i) => `${i + 1}. ${conditionText(c)}${c.required === false ? ' (if possible)' : ''}`,
    ),
  ].join('\n');
}

/** Whether a row has a move before or after its skill (shown in the editor only). */
export const hasMoves = (row: AiRuleInfo): boolean => !!row.before || !!row.after;

/** The rows with the one at `index` switched on or off. */
// (A JSON copy: the rows come from reactive state, which structuredClone cannot copy.)
export function toggled(rows: readonly AiRuleInfo[], index: number): AiRuleInfo[] {
  return rows.map((r, i) => {
    if (i !== index) return JSON.parse(JSON.stringify(r)) as AiRuleInfo;
    const next = JSON.parse(JSON.stringify(r)) as AiRuleInfo;
    if (r.on === false) delete next.on;
    else next.on = false;
    return next;
  });
}

// ---- The editor ----

/** What a row can aim at: the targets of its skill (the weapon attack: enemies; wait: nothing). */
export function targetsOf(
  skill: string,
  skills: readonly Pick<SkillInfo, 'id' | 'targets'>[],
): AiTargetName[] {
  if (skill === WAIT_ID) return [];
  if (skill === WEAPON_ATTACK_ID) return ['enemy'];
  return skills.find((s) => s.id === skill)?.targets ?? [];
}

/** The target conditions are checked against (wait aims at nothing, so only "self" conditions fit). */
export const aimOf = (
  row: AiRuleInfo,
  skills: readonly Pick<SkillInfo, 'id' | 'side' | 'targets'>[],
) => effectiveTarget(row, skills) ?? 'self';

/** The conditions that fit a kind of target. */
export const conditionsFor = (target: AiTargetName): ConditionCatalogEntry[] =>
  CONDITION_CATALOG.filter((c) => c.scope === 'self' || c.targets.includes(target));

export const SCOPE_LABELS: Record<ConditionScopeName, string> = {
  self: 'About me',
  filter: 'The target must',
  rank: 'Picks the target',
};

/** A new condition with its starting value. */
export function blankCondition(kind: string): AiConditionInfo {
  const def = CATALOG.get(kind);
  if (!def?.value) return { kind };
  if (def.value === 'status') return { kind, value: 'poison' };
  if (def.value === 'ground') return { kind, value: 'burning' };
  return { kind, value: def.initial ?? 1 };
}

/** A row with another skill: everything but the switch starts over, aimed at the first kind the skill allows. */
export function withSkill(
  row: AiRuleInfo,
  skill: string,
  skills: readonly Pick<SkillInfo, 'id' | 'targets'>[],
): AiRuleInfo {
  const next: AiRuleInfo = { skill };
  if (row.on === false) next.on = false;
  const first = targetsOf(skill, skills)[0];
  if (first) next.target = first;
  return next;
}

/** A row aimed at another target: conditions that do not fit it are dropped. */
export function withTarget(row: AiRuleInfo, target: AiTargetName): AiRuleInfo {
  const fits = new Set(conditionsFor(target).map((c) => c.kind));
  const next: AiRuleInfo = JSON.parse(JSON.stringify(row));
  next.target = target;
  const kept = (next.conditions ?? []).filter((c) => fits.has(c.kind));
  if (kept.length) next.conditions = kept;
  else delete next.conditions;
  return next;
}

/** Rows with two neighbours swapped (or the same rows when off the ends). */
export function swapped<T>(rows: readonly T[], i: number, j: number): T[] {
  const out = [...rows];
  if (i < 0 || j < 0 || i >= out.length || j >= out.length) return out;
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

/** Open editors by row index, after rows i and j swapped places. */
export function swapDrafts<T>(drafts: Record<number, T>, i: number, j: number): Record<number, T> {
  const out = { ...drafts };
  delete out[i];
  delete out[j];
  if (i in drafts) out[j] = drafts[i]!;
  if (j in drafts) out[i] = drafts[j]!;
  return out;
}

/** Open editors by row index, after row i was deleted (the ones below move up). */
export function dropDraft<T>(drafts: Record<number, T>, i: number): Record<number, T> {
  const out: Record<number, T> = {};
  for (const [k, v] of Object.entries(drafts)) {
    const n = Number(k);
    if (n < i) out[n] = v;
    else if (n > i) out[n - 1] = v;
  }
  return out;
}

/** The choices of the status conditions. */
export const STATUS_CHOICES = Object.entries(STATUS_INFO).map(([id, s]) => ({ id, name: s.name }));

/** A copy of a row from reactive state. */
export const copyRow = (row: AiRuleInfo): AiRuleInfo => JSON.parse(JSON.stringify(row));

// ---- Carried skills, weapon attack, moves in words ----

/** The skills a row can use: the active (carried) ones that can be aimed. */
export const carriedSkills = (
  member: Pick<MemberInfo, 'equipped'>,
  catalog: readonly SkillInfo[],
): SkillInfo[] =>
  member.equipped
    .map((id) => catalog.find((s) => s.id === id))
    .filter((s): s is SkillInfo => !!s && !s.passive && s.targets.length > 0);

/** The hover text of the weapon attack: what it is and the damage of the weapon in hand. */
export function weaponAttackTip(m: Pick<MemberInfo, 'combat'>): string {
  const w = m.combat.weapon;
  const hit = w
    ? `Damage ${w.min + m.combat.gains.physical}-${w.max + m.combat.gains.physical} ${w.type.toLowerCase()}`
    : 'No weapon in hand: bare hands.';
  return `Weapon attack\nThe basic attack of the weapon in hand.\n${hit}`;
}

/** The hover text of an action that is not a skill of the catalog. */
export const specialTip = (id: string, m: Pick<MemberInfo, 'combat'>): string =>
  id === WEAPON_ATTACK_ID
    ? weaponAttackTip(m)
    : id === WAIT_ID
      ? 'Wait\nDoes nothing this turn. Nothing below it is tried.'
      : '';

/** A move in words: "Keep a range of 3 from the enemy", with "(ignores free hits)". */
export function moveText(mv: AiMoveInfo): string {
  const def = MOVE_CATALOG.find((m) => m.mode === mv.mode);
  let text = def?.label ?? mv.mode;
  if (mv.value !== undefined) text = text.replace(/\bX\b/, String(mv.value));
  return mv.ignoreFreeHits ? `${text} (ignores free hits)` : text;
}

/** The moves of a row for the edit view: "Before: ...", "After: ...". */
export function moveChips(
  row: AiRuleInfo,
): Array<{ when: 'Before' | 'After' | 'Timing'; text: string }> {
  const out: Array<{ when: 'Before' | 'After' | 'Timing'; text: string }> = [];
  if (row.before) out.push({ when: 'Before', text: moveText(row.before) });
  if (row.after) out.push({ when: 'After', text: moveText(row.after) });
  const timing = timingText(row);
  if (timing) out.push({ when: 'Timing', text: timing });
  return out;
}

/** "From round 3 · every 4 rounds", or '' when the row has no timing of its own. */
export function timingText(row: Pick<AiRuleInfo, 'wait' | 'every'>): string {
  const parts: string[] = [];
  if (row.wait) parts.push(`from round ${row.wait + 1}`);
  if (row.every) parts.push(`every ${row.every} rounds at most`);
  const text = parts.join(' · ');
  return text ? text[0]!.toUpperCase() + text.slice(1) : '';
}
