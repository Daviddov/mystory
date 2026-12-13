/**
 * What a run would cost, computed from the corpus without calling anything.
 *
 * HOW THE TOKEN NUMBERS ARE ARRIVED AT — they are estimates and the output
 * says so. There is no tokenizer in this project (the vendor SDK is not a
 * dependency and a token-count call would need the key this pipeline must not
 * use), so characters are converted with a per-script ratio:
 *
 *   Arabic and Hebrew are expensive in a byte-pair vocabulary — short pieces,
 *   and the tashkīl this corpus carries (كَانَتْ) is counted mark by mark.
 *   Latin prose (the instructions) is cheap.
 *
 * The ratios below are deliberately pessimistic: an estimate that comes in
 * under the real bill is worse than useless. Expect the real spend to be at or
 * below these figures, and note that the per-book system prompt is identical
 * every time, so a run that turned on prompt caching would pay roughly a tenth
 * for that part — not modelled here.
 */
import { buildBookPrompt, SPOKEN_SYSTEM } from "./prompt";
import { PRICES } from "./provider";
import type { SourceBook } from "./types";

/** Characters per token, by script. Pessimistic on purpose. */
export const CHARS_PER_TOKEN = { arabic: 1.8, hebrew: 2.2, other: 4.0 } as const;

/**
 * The rewrite comes back FULLY POINTED, which makes it longer than its source,
 * because half the corpus's source is not.
 *
 * Measured on this checkout: 229,453 Arabic letters carry 64,308 marks, 0.28
 * per letter. A fully pointed line carries about 0.85 — every consonant that
 * is not word-final or a long vowel. Holding the letters and the punctuation
 * fixed, that is (229,453 + 0.85 x 229,453 + 66,950) / 360,711 = 1.36 times
 * the source characters. Rounded up to 1.4, because a tashkīl mark is often a
 * token of its own and this estimate is meant to over-state, not under-state.
 */
export const OUTPUT_FACTOR = 1.4;
/** JSON scaffolding per page in the answer: `{"page":12,"spoken":"..."}`. */
export const JSON_TOKENS_PER_PAGE = 12;
/**
 * Pages that fail validation are retried, and because the unit of a call is a
 * book, a retry re-pays for that whole book. A 15% allowance on top is the
 * line to budget against.
 */
export const REWORK_ALLOWANCE = 0.15;

const ARABIC = /[؀-ۿ]/;
const HEBREW = /[֐-׿]/;

/** Char-by-char so a mixed prompt (English instructions, Arabic pages, Hebrew twins) is costed per script. */
export function estimateTokens(text: string): number {
  let arabic = 0;
  let hebrew = 0;
  let other = 0;
  for (const char of text) {
    if (ARABIC.test(char)) arabic += 1;
    else if (HEBREW.test(char)) hebrew += 1;
    else other += 1;
  }
  return Math.ceil(
    arabic / CHARS_PER_TOKEN.arabic + hebrew / CHARS_PER_TOKEN.hebrew + other / CHARS_PER_TOKEN.other,
  );
}

export interface RunEstimate {
  books: number;
  pages: number;
  arabicChars: number;
  arabicWords: number;
  hebrewChars: number;
  /** One call per book. */
  calls: number;
  inputTokens: number;
  outputTokens: number;
  model: string;
  /** Undefined when the model is not in the price table. */
  costUsd?: number;
  costWithReworkUsd?: number;
  /** Seconds, at one call at a time. */
  secondsSerial: number;
  largestBookPages: number;
  largestBookOutputTokens: number;
}

/** Wall-clock guess per call: a book-sized answer at a few hundred output tokens a second, plus overhead. */
const SECONDS_PER_CALL_BASE = 4;
const OUTPUT_TOKENS_PER_SECOND = 60;

export function estimateRun(books: readonly SourceBook[], model: string): RunEstimate {
  const systemTokens = estimateTokens(SPOKEN_SYSTEM);
  let pages = 0;
  let arabicChars = 0;
  let arabicWords = 0;
  let hebrewChars = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let largestBookPages = 0;
  let largestBookOutputTokens = 0;

  for (const book of books) {
    pages += book.pages.length;
    let bookOutput = JSON_TOKENS_PER_PAGE * book.pages.length + 8;
    for (const page of book.pages) {
      arabicChars += page.ar.length;
      arabicWords += page.ar.split(/\s+/).filter((word) => word !== "").length;
      hebrewChars += page.he.length;
      bookOutput += Math.ceil(estimateTokens(page.ar) * OUTPUT_FACTOR);
    }
    inputTokens += systemTokens + estimateTokens(buildBookPrompt(book));
    outputTokens += bookOutput;
    largestBookPages = Math.max(largestBookPages, book.pages.length);
    largestBookOutputTokens = Math.max(largestBookOutputTokens, bookOutput);
  }

  const price = PRICES[model];
  const costUsd = price
    ? (inputTokens * price.input + outputTokens * price.output) / 1_000_000
    : undefined;

  return {
    books: books.length,
    pages,
    arabicChars,
    arabicWords,
    hebrewChars,
    calls: books.length,
    inputTokens,
    outputTokens,
    model,
    ...(costUsd === undefined ? {} : { costUsd, costWithReworkUsd: costUsd * (1 + REWORK_ALLOWANCE) }),
    secondsSerial: Math.ceil(books.length * SECONDS_PER_CALL_BASE + outputTokens / OUTPUT_TOKENS_PER_SECOND),
    largestBookPages,
    largestBookOutputTokens,
  };
}

function money(value: number | undefined): string {
  return value === undefined ? "unknown (model not in the price table)" : `$${value.toFixed(2)}`;
}

function clock(seconds: number): string {
  if (seconds < 90) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 90 ? `${minutes} min` : `${(minutes / 60).toFixed(1)} h`;
}

export function formatEstimate(label: string, estimate: RunEstimate): string {
  const lines = [
    `${label}`,
    `  books                ${estimate.books.toLocaleString()}`,
    `  pages                ${estimate.pages.toLocaleString()}`,
    `  Arabic characters    ${estimate.arabicChars.toLocaleString()}`,
    `  Arabic words         ${estimate.arabicWords.toLocaleString()}`,
    `  Hebrew twin chars    ${estimate.hebrewChars.toLocaleString()} (sent as alignment context)`,
    `  calls                ${estimate.calls.toLocaleString()} (one per book)`,
    `  input tokens  (est)  ${estimate.inputTokens.toLocaleString()}`,
    `  output tokens (est)  ${estimate.outputTokens.toLocaleString()}`,
    `  cost at ${estimate.model.padEnd(18)} ${money(estimate.costUsd)}`,
    `  + ${Math.round(REWORK_ALLOWANCE * 100)}% rework allowance ${money(estimate.costWithReworkUsd)}`,
    `  wall clock, serial   ~${clock(estimate.secondsSerial)}`,
    `  largest book         ${estimate.largestBookPages} pages, ~${estimate.largestBookOutputTokens.toLocaleString()} output tokens`,
  ];
  return lines.join("\n");
}
