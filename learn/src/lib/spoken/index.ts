/**
 * The spoken-Levantine rewrite pipeline. Offline only: every module here is
 * imported by scripts/rewrite-spoken.ts and by nothing that serves a request.
 *
 *   prompt.ts    THE PROMPT — edit this, not the code around it
 *   corpus.ts    finds the Arabic in mystory's book.json files (read-only)
 *   provider.ts  the text vendor behind mystory's seam, plus the offline stub
 *   validate.ts  per-page structural checks; rejections vs warnings
 *   run.ts       plan, one call per book, validate per page, quarantine
 *   state.ts     the resume state, keyed on source hash + prompt hash
 *   draft.ts     the review file; nothing here is publishable
 *   estimate.ts  what a run would cost, without calling anything
 *   promote.ts   which reviewed rows may be published, and as what
 *   overlay.ts   the published artifact, data/spoken-overlay.json
 *
 * ONE EXCEPTION to "offline only": overlay.ts is pure and IS read at request
 * time, by src/lib/data/spoken-overlay.ts. It is imported there as
 * `@learn/lib/spoken/overlay`, never through this barrel, which pulls in the
 * provider and would open an API client inside a request.
 */
export * from "./corpus";
export * from "./draft";
export * from "./estimate";
export * from "./overlay";
export * from "./promote";
export * from "./prompt";
export * from "./provider";
export * from "./run";
export * from "./state";
export * from "./types";
export * from "./validate";
