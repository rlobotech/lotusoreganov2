import { defaultConfig } from './../sim.ts';

// Usage: pnpm --filter @game/world balance:rates [--tick-ms 60000]
// How often a fight starts while the party walks a road, crosses the wild or hunts an area, from the
// per-10-ticks chances of the config. Walking a hex takes `travelTicksPerHex` ticks; a step of `t`
// ticks starts a fight with chance 1 - (1 - rate)^(t / 10).
const args = process.argv.slice(2);
const i = args.indexOf('--tick-ms');
const tickMs = i >= 0 ? Number(args[i + 1]) : 60_000;
const cfg = defaultConfig(tickMs);
const ticksPerHour = 3_600_000 / tickMs;

console.log(`tick ${tickMs} ms, ${cfg.travelTicksPerHex} ticks per hex (road/open), 10-tick rates`);
console.log(
  'where'.padEnd(10) + 'rate'.padStart(8) + 'fights/hour'.padStart(14) + 'min between'.padStart(14),
);
for (const [name, rate] of [
  ['road', cfg.encounterRoad],
  ['wild', cfg.encounterWild],
  ['hunting', cfg.encounterHunt],
] as const) {
  const perTick = 1 - Math.pow(1 - rate, 1 / 10);
  const perHour = ticksPerHour * perTick;
  const gap = perHour > 0 ? (60 / perHour).toFixed(1) : '-';
  console.log(
    name.padEnd(10) +
      rate.toFixed(2).padStart(8) +
      perHour.toFixed(1).padStart(14) +
      String(gap).padStart(14),
  );
}
