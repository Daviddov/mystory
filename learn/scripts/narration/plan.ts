/**
 * Plans the narration of the vocabulary: which words still have no recording,
 * and what to paste into the generator to get them.
 *
 * `npm run narration:plan -- ar`
 *
 * THE UNIT IS A BATCH, not a word. Generating one clip per word by hand would
 * be ~850 trips through a browser; generating one clip per two dozen words is
 * 35, and `narration:split` cuts each clip back into one file per word. The
 * batch is therefore a generation convenience and never reaches the learner.
 *
 * ORDER IS LESSON ORDER. Themes are taught in a fixed order (groups/themes.ts)
 * and the batches follow it, so narrating the first batch narrates lesson 1
 * rather than a scattering of words from everywhere. A run that stops halfway
 * leaves a product that is whole up to some lesson, which is the useful shape
 * for a partial run.
 *
 * WHAT IT NEVER DOES. It does not invent a word, a vowelling or a spelling: a
 * word is sent to the generator exactly as the meanings artifact holds it,
 * vowelled if the artifact vowelled it and bare if not.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

/** Words per generated clip. Verified by the splitter, which rejects a mismatch. */
const BATCH_SIZE = 24;

const THEME_ORDER = [
  "pronouns", "core-verbs", "question-words", "social", "family", "food",
  "body", "home", "place", "describe", "animals", "colours", "numbers",
  "time", "nature", "feelings", "clothes", "objects", "core",
] as const;

const ROOT = process.cwd();
const BATCH_DIR = path.join(ROOT, "data", "narration", "batches");

interface MeaningWord {
  word: string;
  theme: string;
  count: number;
  marked?: string;
}

/** Every word already answerable, from whichever dictionaries exist. */
function alreadyRecorded(language: string): Set<string> {
  const files = [
    path.join(ROOT, "src", "lib", "pronounce", "data", `${language}.json`),
    // Hebrew's dictionary predates the per-language ones and keeps its name.
    ...(language === "he"
      ? [path.join(ROOT, "src", "lib", "pronounce", "data", "pronunciations.json")]
      : []),
  ];
  const have = new Set<string>();
  for (const file of files) {
    if (!existsSync(file)) continue;
    for (const word of Object.keys(JSON.parse(readFileSync(file, "utf8")))) have.add(word);
  }
  return have;
}

/**
 * The highest batch number this language has already used.
 *
 * NUMBERING MUST NEVER RESTART. A batch id names files: the clip in
 * `incoming/`, and every mp3 cut out of it. Planning the REMAINDER of a
 * language after some of it is narrated — which is the normal way this gets
 * done, a few batches at a sitting — would otherwise hand the next 24 words
 * the id `ar-001` and quietly overwrite the audio of the first 24, while the
 * dictionary went on pointing the old words at those paths. Every one of them
 * would then play some other word. So ids continue from what exists, and a
 * number is never reused even after a clip is deleted.
 */
function lastBatchNumber(language: string): number {
  let highest = 0;
  for (const dir of [
    path.join(ROOT, "data", "narration", "incoming"),
    path.join(ROOT, "..", "public", "learn", "audio", language),
    BATCH_DIR,
  ]) {
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const match = new RegExp(`^${language}-(\\d{3})`).exec(name);
      if (match) highest = Math.max(highest, Number.parseInt(match[1], 10));
    }
  }
  return highest;
}

/**
 * HOW A WORD IS TO BE SAID, where the corpus vowels it as a different word.
 *
 * The corpus's own nikud is the default and is usually right. But it is not
 * always right about which SENSE of a spelling it carries, and a synthesizer
 * reads exactly what it is given: `דם` arrives vowelled `דֹּם`, which is
 * *dom*, "halt" — while the word sits in the BODY theme, where it is *dam*,
 * blood. Narrated as written, the lesson would teach a learner to pronounce
 * blood as a command to stop.
 *
 * So this file overrides the reading, and only the reading. It does not touch
 * `src/lib/meaning`: correcting the artifact is a separate decision about the
 * corpus, and this one is only about what the narrator is asked to say.
 */
function sayAs(language: string): Map<string, string> {
  const file = path.join(ROOT, "data", "narration", `vowels.${language}.json`);
  const out = new Map<string, string>();
  if (!existsSync(file)) return out;
  const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
  for (const [word, say] of Object.entries(raw)) {
    if (!word.startsWith("_") && typeof say === "string" && say) out.set(word, say);
  }
  return out;
}

function plan(language: string): void {
  const artifact = path.join(ROOT, "src", "lib", "meaning", "data", `${language}.json`);
  const words = JSON.parse(readFileSync(artifact, "utf8")).words as Record<string, MeaningWord>;
  const have = alreadyRecorded(language);

  const spoken = sayAs(language);
  const ordered = Object.values(words)
    .filter((w) => !have.has(w.word))
    .sort((a, b) => {
      const byTheme =
        THEME_ORDER.indexOf(a.theme as never) - THEME_ORDER.indexOf(b.theme as never);
      return byTheme !== 0 ? byTheme : b.count - a.count;
    });

  mkdirSync(BATCH_DIR, { recursive: true });

  const first = lastBatchNumber(language) + 1;
  const batches: string[] = [];
  for (let i = 0; i < ordered.length; i += BATCH_SIZE) {
    const slice = ordered.slice(i, i + BATCH_SIZE);
    const id = `${language}-${String(first + batches.length).padStart(3, "0")}`;
    const entries = slice.map((w) => ({
      word: w.word,
      say: spoken.get(w.word) ?? w.marked ?? w.word,
      theme: w.theme,
    }));
    writeFileSync(
      path.join(BATCH_DIR, `${id}.json`),
      `${JSON.stringify(
        {
          id,
          language,
          words: entries,
          // One sentence-final stop per word is what makes the clip splittable.
          text: entries.map((e) => `${e.say}.`).join(" "),
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    batches.push(id);
  }

  const total = Object.keys(words).length;
  console.log(
    `${language}: ${total} words, ${have.size ? `${total - ordered.length} already recorded, ` : ""}` +
      `${ordered.length} to narrate in ${batches.length} batches of ${BATCH_SIZE}`,
  );
  // Nothing left is the goal, not an edge case: say so, rather than naming a
  // range of files that were never written.
  if (batches.length === 0) {
    console.log("  nothing to narrate — every word of this language has a recording.");
    return;
  }
  console.log(`  -> ${path.relative(ROOT, BATCH_DIR)}/${batches[0]}.json .. ${batches.at(-1)}.json`);
}

const language = process.argv[2];
if (!language || !/^(he|ar|en)$/.test(language)) {
  console.error("usage: narration:plan -- <he|ar|en>");
  process.exit(1);
}
plan(language);
