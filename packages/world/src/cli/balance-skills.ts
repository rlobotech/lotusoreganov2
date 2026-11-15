import { measureClass } from '../balance-skills.ts';
import { CLASS_IDS } from '../skill-tree.ts';
import type { ClassId } from '../types.ts';

// Usage: pnpm --filter @game/world balance:skills [--class mage] [--levels 10,30,50,80]
// For each class and level: what one hero deals and heals in 8 rounds using each skill it knows
// (then attacking), against dummies. "x" is the output against a plain attack. New skills have a *.
const args = process.argv.slice(2);
const opt = (name: string, def: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? def) : def;
};
const only = opt('class', '');
const levels = opt('levels', '10,30,50,80').split(',').map(Number);
const classes = only ? [only as ClassId] : CLASS_IDS;

for (const cls of classes) {
  for (const level of levels) {
    const rows = measureClass(cls, level);
    const base = rows.find((r) => r.skill === 'attack')!;
    const ref = Math.max(1, base.damage);
    console.log(`\n${cls} level ${level} (attack: ${base.damage} damage in 8 rounds)`);
    for (const r of rows.filter((x) => x.skill !== 'attack').sort((a, b) => a.row - b.row)) {
      const x = ((r.damage + r.healing) / ref).toFixed(2);
      console.log(
        `  ${r.isNew ? '*' : ' '} row ${String(r.row).padStart(2)}  ${r.skill.padEnd(20)} uses ${String(r.uses).padStart(2)}  dmg ${String(r.damage).padStart(6)}  heal ${String(r.healing).padStart(5)}  x${x}`,
      );
    }
  }
}
