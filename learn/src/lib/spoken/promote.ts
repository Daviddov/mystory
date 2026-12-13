/**
 * The promote decision, as a pure function: which reviewed rows may become
 * overlay entries, and what each one would look like.
 *
 * Everything that touches the world stays in scripts/promote-spoken.ts — the
 * draft is read there, the corpus is read there, the clock is read there, the
 * overlay is written there. What is left is a verdict per row, which is the
 * part worth being able to reason about and test, and the part that must not
 * be able to surprise anybody:
 *
 *   NOTHING HERE SETS `reviewed`. The planner only ever reads that flag. A
 *   script that could tick its own input would defeat the only human check in
 *   this pipeline (docs/ARABIC-SPOKEN.md rule 5), so no code path in this
 *   module or its caller produces a draft row at all.
 *
 *   A CHANGED SOURCE REVOKES THE REVIEW. `sourceHash` is of the MSA the
 *   reviewer read beside the rewrite. If the corpus page has moved since, the
 *   tick describes a comparison that no longer exists, and the row is refused
 *   as stale rather than promoted on the strength of a stale approval. This is
 *   checked before `reviewed`, so `--status` can report a stale row whether or
 *   not anyone has ticked it yet.
 *
 *   THE GATE IS RE-RUN. `validatePage` already passed when the row was
 *   merged, but a reviewer edits rows — that is the point of review — and an
 *   edit arrives unchecked. So the same gate runs again here, against the same
 *   MSA, and a row that now breaches it is refused with its reason instead of
 *   published. Warnings are not refusals: a machine cannot tell "wrong
 *   dialect" from "a word this dialect shares", and the reviewer has read it.
 *
 *   THE TRANSLITERATION IS DERIVED, NEVER CARRIED. The draft's `translit` is
 *   `null` by construction. It is computed here from the reviewed vocalized
 *   text by src/lib/translit, and when the converter needs a vowel it refuses,
 *   the entry simply has no transliteration — an absent reading is a gap, a
 *   guessed one teaches a wrong word.
 */
import { transliterateText, type TranslitWord } from "@learn/lib/translit/arabic-hebrew";

import type { SpokenOverlayEntry } from "./overlay";
import { sameOverlayEntry } from "./overlay";
import { pageKey, type SpokenDraftRow } from "./types";
import { validatePage } from "./validate";

/** Why a row is not being promoted, or that it is. */
export type PromoteOutcome =
  /** Reviewed, fresh, valid, and not yet in the overlay (or changed since). */
  | "promote"
  /** Reviewed and already in the overlay, byte for byte. The idempotent case. */
  | "unchanged"
  /** No tick yet. Not an error: the normal state of 247 of the 249 rows. */
  | "unreviewed"
  /** The MSA on disk is not the MSA the row was reviewed against. */
  | "stale"
  /** Reached the gate and failed it, or came from the stub provider. */
  | "refused";

export interface PromoteDecision {
  key: string;
  bookSlug: string;
  pageIndex: number;
  outcome: PromoteOutcome;
  /** Set on "stale" and "refused". */
  reason?: string;
  /** Set on "promote" and "unchanged": what the overlay holds, or would. */
  entry?: SpokenOverlayEntry;
  /** True on "promote" when the overlay already had a different entry for this page. */
  replaces?: boolean;
  /** Set on "promote" and "unchanged" when the converter refused: the letters that blocked it. */
  needsVowels?: string[];
  /** The row's own review warnings, carried through for the report. */
  warnings: string[];
  /** The row's tick, as read. Never written: see the header. */
  reviewed: boolean;
}

export interface PromotePlan {
  decisions: PromoteDecision[];
  promote: PromoteDecision[];
  unchanged: PromoteDecision[];
  unreviewed: PromoteDecision[];
  stale: PromoteDecision[];
  refused: PromoteDecision[];
  /** Of the stale rows, the ones somebody had already ticked. The ones that cost a review. */
  staleReviewed: PromoteDecision[];
  /** Entries already in the overlay whose draft row is now stale or gone. Reported, never removed. */
  orphaned: { key: string; reason: string }[];
}

export interface PromoteInput {
  rows: readonly SpokenDraftRow[];
  /** The MSA fingerprint for a page as the corpus holds it NOW, or undefined if the page is gone. */
  sourceHashOf: (bookSlug: string, pageIndex: number) => string | undefined;
  /** What the overlay holds today, by `${bookSlug}#${pageIndex}`. */
  existing: ReadonlyMap<string, SpokenOverlayEntry>;
  /** Stamped on entries this run would write. Passed in: the planner has no clock. */
  now: string;
}

/** The words a line is missing vowels on, with the letters named, for a reviewer to go and write. */
function blockingLetters(words: readonly TranslitWord[]): string[] {
  const out: string[] = [];
  for (const word of words) {
    if (word.missing.length === 0) continue;
    out.push(`${word.arabic} (${[...new Set(word.missing.map((mark) => mark.name))].join(", ")})`);
  }
  return out;
}

/**
 * The entry a row would become. Exported because the script prints it in a dry
 * run, which has to show exactly what a `--write` would store.
 */
export function entryFor(row: SpokenDraftRow, now: string): { entry: SpokenOverlayEntry; needsVowels: string[] } {
  const text = row.spoken.trim();
  const result = transliterateText(text);
  const entry: SpokenOverlayEntry = {
    bookId: row.bookId,
    bookSlug: row.bookSlug,
    pageIndex: row.pageIndex,
    text,
    sourceHash: row.sourceHash,
    promptHash: row.promptHash,
    promotedAt: now,
  };
  if (result.text !== null) {
    entry.translit = result.text;
    entry.convention = result.convention;
  }
  return { entry, needsVowels: result.text === null ? blockingLetters(result.words) : [] };
}

/**
 * One row's verdict. The order of the checks is the policy; see the header.
 */
function decide(row: SpokenDraftRow, input: PromoteInput): PromoteDecision {
  const key = pageKey(row.bookSlug, row.pageIndex);
  const base = {
    key,
    bookSlug: row.bookSlug,
    pageIndex: row.pageIndex,
    warnings: row.warnings,
    reviewed: row.reviewed,
  };

  // A stub row is a dry-run placeholder. It is not text, so it is never
  // publishable whatever anybody ticked.
  if (row.provider === "stub") {
    return { ...base, outcome: "refused", reason: "stub provider: a dry-run placeholder, never publishable" };
  }

  const current = input.sourceHashOf(row.bookSlug, row.pageIndex);
  if (current === undefined) {
    return {
      ...base,
      outcome: "stale",
      reason: "the page's MSA is no longer in the corpus (book or page gone, or its Arabic removed)",
    };
  }
  if (current !== row.sourceHash) {
    return {
      ...base,
      outcome: "stale",
      reason: `the MSA changed since review (reviewed ${row.sourceHash}, on disk ${current})`,
    };
  }

  if (!row.reviewed) return { ...base, outcome: "unreviewed" };

  const verdict = validatePage(row.ar, row.spoken);
  if (!verdict.ok) {
    return { ...base, outcome: "refused", reason: `fails validation: ${verdict.reason ?? "unknown"}` };
  }

  const { entry, needsVowels } = entryFor(row, input.now);
  const held = input.existing.get(key);
  if (held && sameOverlayEntry(held, entry)) {
    // Keep the stored entry, not the freshly built one: its `promotedAt` is
    // when the text actually arrived.
    return { ...base, outcome: "unchanged", entry: held, ...(needsVowels.length > 0 ? { needsVowels } : {}) };
  }
  return {
    ...base,
    outcome: "promote",
    entry,
    ...(held ? { replaces: true } : {}),
    ...(needsVowels.length > 0 ? { needsVowels } : {}),
  };
}

export function planPromotion(input: PromoteInput): PromotePlan {
  const decisions = input.rows.map((row) => decide(row, input));
  const by = (outcome: PromoteOutcome): PromoteDecision[] => decisions.filter((d) => d.outcome === outcome);

  const seen = new Set(decisions.map((d) => d.key));
  const promotable = new Set(decisions.filter((d) => d.outcome === "promote" || d.outcome === "unchanged").map((d) => d.key));
  const orphaned: { key: string; reason: string }[] = [];
  for (const [key, entry] of input.existing) {
    if (promotable.has(key)) continue;
    const current = input.sourceHashOf(entry.bookSlug, entry.pageIndex);
    if (current === entry.sourceHash) continue;
    orphaned.push({
      key,
      reason: seen.has(key)
        ? "promoted earlier; its MSA has changed since"
        : "promoted earlier; no draft row backs it any more",
    });
  }

  const stale = by("stale");
  return {
    decisions,
    promote: by("promote"),
    unchanged: by("unchanged"),
    unreviewed: by("unreviewed"),
    stale,
    refused: by("refused"),
    staleReviewed: stale.filter((decision) => decision.reviewed),
    orphaned,
  };
}
