/** Share of `max` that `cur` is, as a whole percent: 0 only when really empty, 100 only when really full. */
export function percent(cur: number, max: number): number {
  if (max <= 0 || cur <= 0) return 0;
  if (cur >= max) return 100;
  return Math.min(99, Math.max(1, Math.round((cur / max) * 100)));
}
