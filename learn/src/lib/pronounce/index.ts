/**
 * The pronunciation dictionary: a word -> a recording of that word.
 *
 * SERVER ONLY (Node). Each file is read once, lazily, and memoized.
 *
 * TWO KINDS OF ENTRY, and the difference is the whole design:
 *
 *  1. A SPAN OF REAL NARRATION. Hebrew only, built by
 *     scripts/build-pronunciations.ts out of the `wordTimings` the corpus
 *     already carries. Only ~18% of pages are timed, but the words those pages
 *     time are not confined to them: measured here, 7,805 distinct words have
 *     a clip, covering 81.7% of running words and 512 of the 561 words the
 *     lessons teach. Those come back with `start` and `end`, and the client
 *     seeks into the page's own mp3 — a human reading that exact word, in the
 *     voice the learner knows, at no cost and with no vendor.
 *
 *  2. A FILE THAT IS THE WORD. Everything else: the Hebrew tail, and all of
 *     Arabic and English, which the corpus never narrates word by word. These
 *     are generated in batches and cut apart by scripts/narration/split.ts,
 *     and come back with a `path` and no span, because the file holds one word
 *     and nothing to seek past.
 *
 * Both shapes answer the same question, so `/api/say` and `AudioButton` do not
 * branch on which one they got — `start`/`end` are simply absent for the
 * second, which those two already treat as "play the whole clip".
 *
 * THE LANGUAGE IS READ OFF THE WORD. The reader sends a word, not a language,
 * and the three scripts this product teaches do not overlap, so `scriptOf`
 * settles it (src/lib/lang). A caller that knows better may say so.
 */
import "server-only";
import { readFileSync, statSync } from "node:fs";
import { artifactPath } from "@learn/lib/artifact-path";
import { rulesFor, scriptOf } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";

export interface Pronunciation {
  /** Already a URL the browser can use: /media/... or /audio/... */
  path: string;
  /** Present only for a span of a longer recording. */
  start?: number;
  end?: number;
}

type Dictionary = Record<string, Pronunciation>;

/**
 * Where each language's entries live, in the order they are consulted.
 *
 * Hebrew looks at the corpus dictionary first and the generated one second, so
 * a real reading always beats a synthesized one for the same word. The file
 * name `pronunciations.json` is the corpus build's and predates the per-
 * language files; it is not renamed because nothing is gained by churning an
 * 830 KB artifact and the build script that writes it.
 */
const SOURCES: Readonly<Record<LanguageCode, readonly string[]>> = {
  he: ["pronunciations.json", "he.json"],
  ar: ["ar.json"],
  en: ["en.json"],
};

const cache = new Map<string, { at: number; dictionary: Dictionary }>();

/**
 * In development the dictionary is re-read when the file changes, because a
 * narration run WRITES that file while the server is up. Memoizing it outright
 * meant the server went on answering from the snapshot it loaded first: after
 * nine batches on disk it still knew the twenty-four words of the first one,
 * and every other word came back "no recording yet" -- which looks exactly
 * like a batch that failed. In a deployment the file cannot change under a
 * running server, so there the stat is skipped and the memo is absolute.
 */
const WATCH = process.env.NODE_ENV === "development";

function changedAt(path: string): number {
  if (!WATCH) return 0;
  try {
    return statSync(path).mtimeMs;
  } catch {
    return 0;
  }
}

/**
 * One dictionary file. A file that is not there yet is an EMPTY dictionary,
 * not an error: a language whose words have not been narrated is the normal
 * early state of this product, and it must degrade to "no recording for this
 * word" — which the reader already shows honestly — rather than to a 500 on
 * every tap. The corpus dictionary is the exception and still throws, because
 * its absence means the build was never run.
 */
function load(file: string): Dictionary {
  const path = artifactPath(
    import.meta.url,
    `./data/${file}`,
    `learn/src/lib/pronounce/data/${file}`,
  );
  const at = changedAt(path);
  const cached = cache.get(file);
  if (cached && cached.at === at) return cached.dictionary;

  let dictionary: Dictionary;
  try {
    dictionary = JSON.parse(readFileSync(path, "utf8")) as Dictionary;
  } catch (cause) {
    if (file === "pronunciations.json") {
      throw new Error(
        `pronunciation dictionary missing: ${path} — run \`npm run pronounce:build\``,
        { cause },
      );
    }
    dictionary = {};
  }
  cache.set(file, { at, dictionary });
  return dictionary;
}

/**
 * The clip for a word, or undefined.
 *
 * The word is matched with its reading marks stripped — nikud or tashkīl —
 * because that is how both dictionaries are keyed and how a learner's tap
 * arrives. A word that is not written in the language's own script at all is
 * refused rather than looked up, so an English alt text cannot reach the
 * Hebrew dictionary by accident.
 */
export function pronunciationOf(
  word: string,
  language: LanguageCode | undefined = scriptOf(word),
): Pronunciation | undefined {
  if (!language) return undefined;
  const rules = rulesFor(language);
  const bare = rules.marks ? word.replace(rules.marks, "") : word;
  if (bare.length === 0) return undefined;
  // `word` is anchored here so the whole string must be one word of this
  // language: matchAll elsewhere, test here.
  const whole = new RegExp(`^(?:${rules.word.source})$`, "u");
  if (!whole.test(bare)) return undefined;

  for (const file of SOURCES[language]) {
    const found = load(file)[bare];
    if (found) return found;
  }
  return undefined;
}

/** How many words each language covers. For diagnostics, not for rendering. */
export function pronunciationCounts(): Record<LanguageCode, number> {
  const counts = {} as Record<LanguageCode, number>;
  for (const [language, files] of Object.entries(SOURCES) as [LanguageCode, string[]][]) {
    const words = new Set<string>();
    for (const file of files) for (const word of Object.keys(load(file))) words.add(word);
    counts[language] = words.size;
  }
  return counts;
}
