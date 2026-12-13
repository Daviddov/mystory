/**
 * Merges the written word glosses (learn/data/gloss-out/batch-NNN.json, one
 * per learn/data/gloss-gaps batch) into learn/src/lib/word-gloss/data/ar-he.json.
 * A sentence is taken only when its gloss list has one entry per word; the
 * rest are reported and left out, so the reader falls back to the aligner.
 *
 *   npx tsx learn/scripts/merge-gloss-gaps.ts
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const GAPS = join(root, "learn", "data", "gloss-gaps");
const OUT = join(root, "learn", "data", "gloss-out");
const TABLE = join(root, "learn", "src", "lib", "word-gloss", "data", "ar-he.json");
const CHECK = join(root, "learn", "data", "gloss-check");

// Corrections of the aligner's exact pairings: gloss-check/part-N.out.json, [{ key, i, fix }].
const fixes = new Map<string, string>();
if (existsSync(CHECK)) {
  for (const name of readdirSync(CHECK).filter((n) => n.endsWith(".out.json"))) {
    for (const f of JSON.parse(readFileSync(join(CHECK, name), "utf8")) as { key: string; i: number; fix: string }[]) {
      if (f.fix?.trim()) fixes.set(`${f.key}\u0000${f.i}`, f.fix.trim());
    }
  }
}

interface Gap {
  key: string;
  words: { ar: string; have?: string }[];
}

const table: Record<string, string[]> = existsSync(TABLE) ? JSON.parse(readFileSync(TABLE, "utf8")) : {};
let added = 0;
const problems: string[] = [];
for (const name of readdirSync(GAPS).sort()) {
  const gaps = JSON.parse(readFileSync(join(GAPS, name), "utf8")) as Gap[];
  const outFile = join(OUT, name);
  if (!existsSync(outFile)) {
    problems.push(`${name}: no output`);
    continue;
  }
  const out = JSON.parse(readFileSync(outFile, "utf8")) as Record<string, unknown>;
  for (const gap of gaps) {
    const list = out[gap.key];
    if (!Array.isArray(list) || list.length !== gap.words.length || !list.every((s) => typeof s === "string")) {
      problems.push(`${name}: ${gap.key}`);
      continue;
    }
    // The aligner's pairing stays unless the check corrected it.
    table[gap.key] = (list as string[]).map((s, i) =>
      (fixes.get(`${gap.key}\u0000${i}`) ?? gap.words[i].have ?? s).trim(),
    );
    added += 1;
  }
}
const sorted = Object.fromEntries(Object.entries(table).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
writeFileSync(TABLE, JSON.stringify(sorted) + "\n");
const words = Object.values(sorted).flat();
console.log(
  JSON.stringify({ sentences: Object.keys(sorted).length, added, fixes: fixes.size, emptyWords: words.filter((w) => !w).length, problems: problems.length }),
);
for (const p of problems.slice(0, 30)) console.log("  " + p);
