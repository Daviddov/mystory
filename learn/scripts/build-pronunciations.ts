/**
 * Builds the pronunciation dictionary: word -> a span of real narration.
 *
 * About 18% of pages carry `wordTimings`, but the words they time are not
 * confined to those pages. Measured on this corpus, the clips cover 7,830
 * distinct words — 81.7% of all running words, and 489 of the 500 commonest.
 * So a tap on a word almost always has a human reading of that exact word
 * already sitting in the library, in the voice the learner knows from the book.
 *
 * That is the whole point: per-word TTS is the fallback, not the mechanism.
 *
 * Offline. Run with `npm run pronounce:build` after the corpus changes.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Where the mystory corpus is checked out, relative to this project. */
const CORPUS = process.env.CORPUS_DIR ?? join(process.cwd(), "..", "data", "books");
const OUT = fileURLToPath(new URL("../src/lib/pronounce/data/", import.meta.url));

const NIKUD = /[֑-ׇ]/g;
const HEBREW = /[א-ת]+/g;

/** A clip shorter or longer than this is a timing artifact, not a spoken word. */
const MIN_SECONDS = 0.08;
const MAX_SECONDS = 2.0;

interface Clip { path: string; start: number; end: number }

const candidates = new Map<string, Clip[]>();

for (const dir of readdirSync(CORPUS)) {
  let book: Record<string, unknown>;
  try {
    book = JSON.parse(readFileSync(join(CORPUS, dir, "book.json"), "utf8")) as Record<string, unknown>;
  } catch {
    continue;
  }
  if (book.language !== "he") continue;
  for (const page of (book.pages as Array<Record<string, unknown>>) ?? []) {
    const audio = typeof page.audio === "string" ? page.audio : undefined;
    const timings = page.wordTimings as Array<{ word?: string; start?: number; end?: number }> | undefined;
    if (!audio || !timings) continue;
    for (const timing of timings) {
      const { word, start, end } = timing;
      if (typeof word !== "string" || typeof start !== "number" || typeof end !== "number") continue;
      const duration = end - start;
      if (!(duration >= MIN_SECONDS && duration <= MAX_SECONDS)) continue;
      const letters = word.replace(NIKUD, "").match(HEBREW);
      // One word per clip: a timing spanning two words teaches the wrong sound.
      if (!letters || letters.length !== 1) continue;
      const list = candidates.get(letters[0]) ?? [];
      list.push({ path: audio, start, end });
      candidates.set(letters[0], list);
    }
  }
}

/**
 * Pick the clip whose length is the median for that word. An unusually short
 * clip is usually a clipped start, an unusually long one usually swallows the
 * next word; the median is the safest of the readings available.
 */
function best(clips: Clip[]): Clip {
  const sorted = [...clips].sort((a, b) => (a.end - a.start) - (b.end - b.start));
  return sorted[Math.floor(sorted.length / 2)];
}

const dictionary: Record<string, Clip> = {};
for (const [word, clips] of [...candidates].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
  dictionary[word] = best(clips);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "pronunciations.json"), JSON.stringify(dictionary), "utf8");

const readings = [...candidates.values()].reduce((n, c) => n + c.length, 0);
console.log(`words: ${Object.keys(dictionary).length.toLocaleString()}  from ${readings.toLocaleString()} readings`);
