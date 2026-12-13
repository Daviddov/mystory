/**
 * The promotion target: `data/spoken-overlay.json`, the reviewed `ar-spoken`
 * text this project serves on top of mystory's corpus.
 *
 * WHY AN OVERLAY AND NOT THE CORPUS. Every comment upstream of this file —
 * corpus.ts, draft.ts, rewrite-spoken.ts — says the promote step "writes back
 * into the same place", meaning `pages[].extraTranslations` in
 * `../mystory/data/books/<slug>/book.json`. That is the wrong target for two
 * independent reasons, and the second one is fatal on its own:
 *
 *  1. That corpus is mystory's. This project treats its schema and its files
 *     as read-only (docs/ARCHITECTURE.md, corpus.ts's own header), and writing
 *     a generated variety into another project's data would make 249 reviewed
 *     pages someone else's merge conflict. It was not authorised.
 *  2. The app does not read those files. `src/lib/data/books.ts` reads
 *     `public.books` / `public.pages` out of Supabase, and `src/lib/data/map.ts`
 *     turns `pages.extra_translations` into `Page.translations["ar-spoken"]`.
 *     The book.json files are mystory's *import* source, so a rewrite dropped
 *     into them reaches a learner only if somebody re-imports the corpus into
 *     that database. Promoting there would publish nothing today and would
 *     wait on a step nobody has scheduled.
 *
 * So the reviewed rows land here instead, in this project, and
 * `src/lib/data/spoken-overlay.ts` merges them into the page rows on the way
 * out of Supabase — into the same `extra_translations` channel under the same
 * `ar-spoken` key, so `map.ts` keys and shapes them exactly as it would a
 * corpus-borne variety and nothing downstream can tell the difference. The
 * entries are therefore shaped like `PageText`, which is the contract
 * `Page.translations` exposes: `text` plus an optional `translit`.
 *
 * KEYED BY `page_index`, NOT BY POSITION. `pageIndex` here is the page's own
 * index, as `corpus.ts` read it out of book.json and as `pages.page_index`
 * holds it — not the ordinal `toPages()` re-assigns to `Page.index` after
 * sorting. The overlay is applied to the row, before that re-indexing, which
 * is the only place the two are guaranteed to agree.
 *
 * PURE. No fs, no clock, no model: the script passes the time in and does the
 * reading and writing. That is what lets `src/lib/data` import this module at
 * request time even though the rest of src/lib/spoken is offline-only. Import
 * it directly — `@learn/lib/spoken/overlay` — never through the barrel, which also
 * exports the provider and would open an API client inside a request.
 */
import { pageKey } from "./types";

/** Where the overlay lives, relative to the project root. One spelling, two readers. */
export const SPOKEN_OVERLAY_PATH = "data/spoken-overlay.json";

/**
 * One promoted page: the reviewed Levantine text, and the Hebrew reading of it.
 *
 * `text` and `translit` are deliberately named as `PageText` names them, so
 * `map.ts`'s `toPageText()` consumes an entry with no translation layer.
 */
export interface SpokenOverlayEntry {
  bookId: string;
  bookSlug: string;
  /** The page's own `page_index`. See the header. */
  pageIndex: number;
  /** Fully vocalized spoken Levantine, Arabic script. The reviewed text, verbatim. */
  text: string;
  /**
   * Hebrew letters with nikud, derived from `text` by src/lib/translit at
   * promote time. ABSENT, never partial and never guessed: a line with one
   * under-vowelled word has no transliteration at all, because half a
   * transliterated sentence read aloud is a mispronounced sentence.
   */
  translit?: string;
  /** The convention that produced `translit`. Present only when `translit` is. */
  convention?: number;
  /**
   * Of the MSA the reviewer was looking at. The review covers THIS source: if
   * the corpus page changes, the tick no longer describes what is there, and
   * the promote step refuses the row rather than carrying the old approval
   * forward.
   */
  sourceHash: string;
  /** Of the instructions that produced the rewrite. Provenance only. */
  promptHash: string;
  promotedAt: string;
}

export interface SpokenOverlayFile {
  version: 1;
  updatedAt: string;
  note: string;
  entries: SpokenOverlayEntry[];
}

const NOTE =
  "PROMOTED. Reviewed spoken-Levantine rewrites, served as Page.translations['ar-spoken'] by " +
  "src/lib/data/spoken-overlay.ts. Written only by `npm run spoken:promote -- --write`, and only " +
  "from data/spoken-draft.json rows a person set reviewed: true. mystory's corpus is not touched. " +
  "translit is derived from text by src/lib/translit and is absent where the converter needs vowels. " +
  "Edit the draft and re-promote; editing this file by hand loses the next time it is written.";

export function emptyOverlay(): SpokenOverlayFile {
  return { version: 1, updatedAt: new Date(0).toISOString(), note: NOTE, entries: [] };
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/**
 * One entry out of parsed JSON, or undefined.
 *
 * Validated field by field rather than cast, because this file is read at
 * request time: a hand-edit that loses `text` must read as "this page has no
 * spoken variety" and not as a page whose text is `undefined`. Same reasoning
 * as `toWordTimings()` in src/lib/data/map.ts.
 */
export function parseOverlayEntry(value: unknown): SpokenOverlayEntry | undefined {
  if (!value || typeof value !== "object") return undefined;
  const row = value as Record<string, unknown>;

  const bookSlug = nonEmptyString(row.bookSlug);
  const text = nonEmptyString(row.text);
  const pageIndex = row.pageIndex;
  if (!bookSlug || !text) return undefined;
  if (typeof pageIndex !== "number" || !Number.isInteger(pageIndex) || pageIndex < 0) return undefined;

  const entry: SpokenOverlayEntry = {
    bookId: nonEmptyString(row.bookId) ?? "",
    bookSlug,
    pageIndex,
    text,
    sourceHash: nonEmptyString(row.sourceHash) ?? "",
    promptHash: nonEmptyString(row.promptHash) ?? "",
    promotedAt: nonEmptyString(row.promotedAt) ?? "",
  };
  const translit = nonEmptyString(row.translit);
  // The convention rides with the transliteration or not at all: a version
  // number beside no Hebrew says nothing about anything.
  if (translit !== undefined) {
    entry.translit = translit;
    if (typeof row.convention === "number" && Number.isFinite(row.convention)) entry.convention = row.convention;
  }
  return entry;
}

/** A whole overlay file out of parsed JSON. An unusable entry is dropped and reported. */
export function parseOverlay(value: unknown, warn: (line: string) => void = () => {}): SpokenOverlayFile {
  if (!value || typeof value !== "object") {
    warn("spoken overlay: not an object — reading as empty");
    return emptyOverlay();
  }
  const file = value as Partial<SpokenOverlayFile> & Record<string, unknown>;
  if (file.version !== 1) {
    warn(`spoken overlay: version ${String(file.version)}, expected 1 — reading as empty`);
    return emptyOverlay();
  }
  const raw = Array.isArray(file.entries) ? (file.entries as unknown[]) : [];
  const entries: SpokenOverlayEntry[] = [];
  let dropped = 0;
  for (const candidate of raw) {
    const entry = parseOverlayEntry(candidate);
    if (entry) entries.push(entry);
    else dropped += 1;
  }
  if (dropped > 0) warn(`spoken overlay: ${dropped} unusable entr${dropped === 1 ? "y" : "ies"} ignored`);
  return {
    version: 1,
    updatedAt: nonEmptyString(file.updatedAt) ?? new Date(0).toISOString(),
    note: NOTE,
    entries,
  };
}

/** `${bookSlug}#${pageIndex}` -> entry. The lookup both readers use. */
export function overlayIndex(file: SpokenOverlayFile): Map<string, SpokenOverlayEntry> {
  const out = new Map<string, SpokenOverlayEntry>();
  for (const entry of file.entries) out.set(pageKey(entry.bookSlug, entry.pageIndex), entry);
  return out;
}

/**
 * Is `entry` already what `candidate` would write?
 *
 * This is what makes promotion idempotent: a second run computes the same
 * entry from the same reviewed row and writes nothing. `promotedAt` is
 * excluded on purpose — it is when the text arrived, and a no-op run must not
 * move it, or every run would look like a change.
 */
export function sameOverlayEntry(entry: SpokenOverlayEntry, candidate: SpokenOverlayEntry): boolean {
  return (
    entry.text === candidate.text &&
    entry.translit === candidate.translit &&
    entry.convention === candidate.convention &&
    entry.sourceHash === candidate.sourceHash &&
    entry.promptHash === candidate.promptHash &&
    entry.bookId === candidate.bookId
  );
}

/**
 * Fold promoted entries into whatever is already there.
 *
 * A promoted entry replaces the entry for its own page and no other, so
 * promoting one book never disturbs the other eighteen. Nothing is ever
 * removed here: taking published text away from a learner is a decision for
 * the person who put it there, and the script reports the candidates instead
 * of acting on them.
 */
export function mergeOverlay(
  existing: SpokenOverlayFile,
  promoted: readonly SpokenOverlayEntry[],
  now: string,
): SpokenOverlayFile {
  const byKey = overlayIndex(existing);
  for (const entry of promoted) byKey.set(pageKey(entry.bookSlug, entry.pageIndex), entry);
  const entries = [...byKey.values()].sort((a, b) =>
    a.bookSlug < b.bookSlug ? -1 : a.bookSlug > b.bookSlug ? 1 : a.pageIndex - b.pageIndex,
  );
  return { version: 1, updatedAt: now, note: NOTE, entries };
}
