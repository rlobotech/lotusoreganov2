import type { CityListEntry, QuestInfo } from '@game/shared';

/** The city shown first: the one the party is in, else a visited one, else the first. */
export function firstCity(cities: readonly CityListEntry[]): string | null {
  return (
    cities.find((c) => c.here)?.id ?? cities.find((c) => c.visited)?.id ?? cities[0]?.id ?? null
  );
}

/** The hover text of a quest: its name, what it is about, and each objective with its progress. */
export function questTip(q: QuestInfo): string {
  const lines = [q.name, q.description];
  for (const o of q.objectives) {
    lines.push(
      `${o.done ? '✓ ' : ''}${o.label}${q.status === 'active' ? `: ${o.progress}/${o.target}` : ''}`,
    );
  }
  if (q.opens) lines.push(`Opens ${q.opens}`);
  if (q.reason) lines.push(q.reason);
  return lines.join('\n');
}

/** How far a taken quest is, all objectives together, 0 to 1. */
export function questProgress(q: Pick<QuestInfo, 'objectives'>): number {
  const total = q.objectives.reduce((s, o) => s + o.target, 0);
  if (!total) return 0;
  return q.objectives.reduce((s, o) => s + Math.min(o.progress, o.target), 0) / total;
}

/** "3/10" for one objective, "2/3 done" for several. */
export function progressText(q: Pick<QuestInfo, 'objectives'>): string {
  if (q.objectives.length === 1) {
    const o = q.objectives[0]!;
    return `${Math.min(o.progress, o.target)}/${o.target}`;
  }
  return `${q.objectives.filter((o) => o.done).length}/${q.objectives.length}`;
}

/** The quests of one city by what the player can do with them. */
export function boardOf(quests: readonly QuestInfo[], cityId: string | null) {
  const of = quests.filter((q) => q.giver === cityId);
  return {
    available: of.filter((q) => q.status === 'available'),
    locked: of.filter((q) => q.status === 'locked'),
    completed: of.filter((q) => q.status === 'completed'),
  };
}
