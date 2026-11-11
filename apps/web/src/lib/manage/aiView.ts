import {
  CONDITION_CATALOG,
  WAIT_ID,
  WEAPON_ATTACK_ID,
  type AiConditionInfo,
  type AiRuleInfo,
  type AiTargetName,
  type SkillInfo,
} from '@game/shared';
import { statusInfo } from '../labels.ts';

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
