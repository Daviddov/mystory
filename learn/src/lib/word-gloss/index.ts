/**
 * Hand-checked Hebrew for every word of an Arabic sentence in the study
 * reader, written with the whole sentence and its Hebrew original in view.
 *
 * The automatic aligner (src/app/learn/read/[slug]/align.ts) only pairs an
 * Arabic word with a Hebrew word that is actually in the original sentence. A
 * translation rarely goes word for word, so many words were left with nothing
 * under them. This table fills them: one Hebrew gloss per Arabic word, keyed
 * by the sentence (its words without marks, folded), so it follows the text
 * and not page numbers. A sentence whose Arabic changes simply stops matching
 * and falls back to the aligner until learn/scripts/export-gloss-gaps.ts lists
 * it again.
 *
 * File: learn/src/lib/word-gloss/data/ar-he.json, { [key]: string[] }, one
 * entry per word of the sentence, "" where a word needs no gloss.
 */
import "server-only";
import { readFileSync } from "node:fs";
import { artifactPath } from "@learn/lib/artifact-path";
import { fold } from "@learn/lib/gloss/normalize";

let table: Map<string, string[]> | undefined;

/** The key of a sentence: its words without marks, folded, space-joined. */
export function glossKey(plainWords: readonly string[]): string {
  return plainWords.map((w) => fold(w, "ar")).join(" ");
}

export function loadWordGlosses(): Map<string, string[]> {
  if (table) return table;
  const path = artifactPath(import.meta.url, "./data/ar-he.json", "learn/src/lib/word-gloss/data/ar-he.json");
  try {
    table = new Map(Object.entries(JSON.parse(readFileSync(path, "utf8")) as Record<string, string[]>));
  } catch {
    table = new Map();
  }
  return table;
}

/** The written glosses of one sentence, when its word count still matches. */
export function wordGlosses(plainWords: readonly string[]): string[] | undefined {
  const found = loadWordGlosses().get(glossKey(plainWords));
  return found && found.length === plainWords.length ? found : undefined;
}
