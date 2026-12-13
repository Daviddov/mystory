/**
 * Word timings: deciding whether a tap can seek into the page's own audio.
 *
 * About 18% of pages carry `wordTimings`. On those a tap on a word costs
 * nothing: seek the page audio to that word's span and stop at its end. Only
 * when timings are missing or do not belong to the text on screen do we pay
 * for per-word TTS (see ./useWordAudio.ts).
 *
 * The timings are only trustworthy when they describe the words actually
 * rendered. Counting them is not enough: an edit that keeps the word count
 * ("דני" -> "רוני") leaves audio that says the old word, and playing it would
 * teach the learner the wrong pronunciation — worse than paying for TTS. So
 * the words themselves are compared, ignoring vowel points, because the
 * narration is often of the pointed text while the reading view may render the
 * plain one (or, at `partial`, a mix of both).
 *
 * This mirrors `usableTimings` in the sibling mystory project
 * (src/lib/reader/logic.ts) and its `timingWordsMatch` / `timingsMatchText`
 * helpers, with one difference: the comparison is made against the words the
 * reading view decided to render, not against a raw page field, so the
 * `partial` nikud merge is covered by the same check.
 *
 * Pure module: no React, no I/O.
 */
import type { Page, WordTiming } from "@learn/lib/types";
import { stripNikudMarks, wordKey } from "./nikud";

/**
 * The page's timings when they can be used for the words on screen, else null.
 * Null means "fall back to TTS", never "play something approximate".
 */
export function usableWordTimings(
  page: Pick<Page, "audio" | "wordTimings">,
  words: readonly { display: string }[],
): WordTiming[] | null {
  const timings = page.wordTimings;
  if (!page.audio || !timings || timings.length === 0) return null;
  if (timings.length !== words.length) return null;
  const comparable = (value: string) => stripNikudMarks(value).trim();
  const matches = timings.every((timing, i) => comparable(timing.word) === comparable(words[i].display));
  return matches ? timings : null;
}

/**
 * The span of one word, or null when there is none or it is not playable.
 * A zero- or negative-length span is rejected: seeking to it would either play
 * nothing or run on to the end of the page.
 */
export function spanOfWord(timings: readonly WordTiming[] | null, index: number): WordTiming | null {
  if (!timings) return null;
  const timing = timings[index];
  if (!timing) return null;
  if (!Number.isFinite(timing.start) || !Number.isFinite(timing.end)) return null;
  if (timing.end <= timing.start) return null;
  return timing;
}

/**
 * The bare word to ask TTS for: no vowel points (vendors read them
 * inconsistently) and no attached punctuation. Returns "" when nothing is
 * left, which the caller treats as "nothing to say". This is also the memory
 * cache key, so two tappings of the same word in different punctuation
 * contexts share one request.
 */
export function speakableWord(plain: string): string {
  return wordKey(plain);
}
