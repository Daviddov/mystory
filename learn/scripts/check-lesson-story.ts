/**
 * How well does one story fit one lesson?   (offline, tsx)
 *
 *   npx tsx scripts/check-lesson-story.ts <lang> <theme> <file>
 *
 * <file> is either a mystory spec.json (Hebrew, `pages[].text`) or a
 * translation file (`{ language, pages: string[] }`). Matching is the app's
 * own: `textWords` from src/lib/stories/match.ts against the surface forms in
 * src/lib/groups/data/<lang>.json, so a word counted here is a word the lesson
 * screen will count after `npm run stories:build`.
 *
 * Prints the lesson words the story uses (with how often), the ones it misses,
 * and the share of the lesson covered.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { GroupsFile } from "@learn/lib/groups/types";
import { isLanguageCode } from "@learn/lib/lang";
import { textWords } from "@learn/lib/stories/match";

const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..");
const [lang, theme, file] = process.argv.slice(2);
if (!lang || !isLanguageCode(lang) || !theme || !file) {
  console.error("usage: npx tsx scripts/check-lesson-story.ts <he|ar|en> <theme> <file>");
  process.exit(2);
}

const groups = JSON.parse(
  readFileSync(join(ROOT, "src", "lib", "groups", "data", `${lang}.json`), "utf8"),
) as GroupsFile;
const stories = JSON.parse(
  readFileSync(join(ROOT, "src", "lib", "stories", "data", `${lang}.json`), "utf8"),
) as { lessons: { theme: string; words: string[] }[] };

const group = groups.groups.find((g) => g.id === theme);
const lesson = stories.lessons.find((l) => l.theme === theme);
if (!group || !lesson) {
  console.error(`no lesson "${theme}" for ${lang}`);
  process.exit(2);
}

const raw = JSON.parse(readFileSync(file, "utf8")) as {
  pages: (string | { text?: string })[];
};
const texts = raw.pages.map((p) => (typeof p === "string" ? p : (p.text ?? "")));

const formOf = new Map<string, string>();
for (const w of group.words) {
  if (!lesson.words.includes(w.word)) continue;
  for (const f of w.forms) if (!formOf.has(f.toLowerCase())) formOf.set(f.toLowerCase(), w.word);
  if (!formOf.has(w.word.toLowerCase())) formOf.set(w.word.toLowerCase(), w.word);
}

const hits = new Map<string, number>();
const pagesWith = new Map<string, Set<number>>();
texts.forEach((text, i) => {
  for (const { key } of textWords(text, lang)) {
    const word = formOf.get(key);
    if (!word) continue;
    hits.set(word, (hits.get(word) ?? 0) + 1);
    (pagesWith.get(word) ?? pagesWith.set(word, new Set()).get(word)!).add(i + 1);
  }
});

const used = lesson.words.filter((w) => hits.has(w));
const missing = lesson.words.filter((w) => !hits.has(w));
console.log(`${lang} ${theme}: ${used.length}/${lesson.words.length} lesson words (${Math.round((100 * used.length) / lesson.words.length)}%)`);
console.log("used:    " + used.map((w) => `${w}×${hits.get(w)} [p${[...pagesWith.get(w)!].join(",")}]`).join("  "));
console.log("missing: " + missing.join(" "));
