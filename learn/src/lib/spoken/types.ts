/**
 * Types for the spoken-Levantine rewrite pipeline.
 *
 * NONE of these belong in src/lib/types.ts: that file is the contract between
 * the app's runtime modules, and nothing here is read at request time. These
 * describe two offline artifacts — the review draft and the resume state —
 * plus the provider seam. The runtime shapes they are *derived from* (`Book`,
 * `Page`) are imported from the contract and never re-declared.
 *
 * What IS missing from the contract is flagged in the report, not patched
 * here: `ar-spoken` is not in `HelpLanguage`, and `Page.translations` is
 * `Partial<Record<HelpLanguage, string>>`, which has nowhere to put the
 * transliteration that docs/ARABIC-SPOKEN.md pairs with every rewrite.
 */
import type { Book, Page } from "@learn/lib/types";

// --------------------------------------------------------------------------
// The corpus side
// --------------------------------------------------------------------------

/** Where a page's Arabic came from in mystory's book.json. */
export type ArabicSource = "text" | "translation" | "extraTranslations";

/** One page to rewrite: the Arabic, and the Hebrew twin it has to stay aligned with. */
export interface SourcePage {
  /** `Page.index` — the page's own index in the book, 0-based. */
  index: Page["index"];
  /** Modern Standard Arabic, exactly as the corpus holds it. Never modified. */
  ar: string;
  /** The Hebrew on the same page. Alignment anchor; empty on an Arabic-first book. */
  he: string;
  /** What the illustration shows, when the page says. Another alignment anchor. */
  imageAlt?: string;
  arSource: ArabicSource;
}

/** One book's worth of work. A narrowing of the shared `Book`, not a redefinition. */
export interface SourceBook {
  id: Book["id"];
  slug: Book["slug"];
  title: Book["title"];
  pages: SourcePage[];
}

// --------------------------------------------------------------------------
// The provider seam
// --------------------------------------------------------------------------

/** Tokens and cost of one call, when the provider can tell. Mirrors mystory's `AiUsage`. */
export interface SpokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
}

export interface SpokenRequest {
  system: string;
  prompt: string;
  maxTokens: number;
}

export interface SpokenResponse {
  /** The model's raw answer. The caller parses and validates it; the provider does not. */
  raw: string;
  usage?: SpokenUsage;
}

/**
 * One text vendor. `isStub` is the same promise mystory's `isMock` makes: when
 * it is true nothing downstream may be published, and the draft file says so
 * in its header as well as on every row.
 */
export interface SpokenProvider {
  readonly name: string;
  readonly isStub: boolean;
  readonly model: string;
  rewrite(request: SpokenRequest): Promise<SpokenResponse>;
}

// --------------------------------------------------------------------------
// The review draft — data/spoken-draft.json
// --------------------------------------------------------------------------

/**
 * One reviewable row: everything docs/ARABIC-SPOKEN.md rule 5 wants on screen
 * at once — the Hebrew, the MSA, the rewrite — plus the slot the
 * transliteration module fills in a later step.
 */
export interface SpokenDraftRow {
  bookId: string;
  bookSlug: string;
  pageIndex: number;
  /** For review: the Hebrew twin. */
  he: string;
  /** For review: the MSA the rewrite came from. Also the promote step's key. */
  ar: string;
  /** The rewrite. Levantine, Arabic script. */
  spoken: string;
  /**
   * Hebrew letters with nikud. Always null here: src/lib/lang owns
   * transliteration and runs after review, so this pipeline never guesses it.
   */
  translit: null;
  arSource: ArabicSource;
  /** Of `ar`. A changed source invalidates this row — see SpokenState. */
  sourceHash: string;
  /** Of the exact instructions that produced it. A prompt edit invalidates it too. */
  promptHash: string;
  provider: string;
  model: string;
  /** Non-fatal observations for the reviewer: residual tanwīn, non-Levantine markers. */
  warnings: string[];
  /**
   * Contract rule 5: nothing is published unreviewed. A re-run never raises
   * this, and resets it to false on any row it regenerates.
   */
  reviewed: boolean;
  generatedAt: string;
}

/** A page whose output failed validation. Quarantined, never written as a row. */
export interface SpokenRejection {
  bookSlug: string;
  pageIndex: number;
  reason: string;
  /** What the model actually said, truncated. Kept so a human can see the failure mode. */
  got?: string;
  at: string;
}

export interface SpokenDraftFile {
  version: 1;
  updatedAt: string;
  /**
   * True when ANY row came from the stub provider. A promote step must refuse
   * the whole file on that alone.
   */
  containsStub: boolean;
  note: string;
  rows: SpokenDraftRow[];
  rejected: SpokenRejection[];
}

// --------------------------------------------------------------------------
// The resume state — data/spoken-state.json
// --------------------------------------------------------------------------

/**
 * One finished page. Keyed by `${slug}#${index}`; a page counts as done only
 * when BOTH hashes still match, so an edited source page and an edited prompt
 * both force the work again.
 */
export interface SpokenStateEntry {
  sourceHash: string;
  promptHash: string;
  at: string;
}

export interface SpokenState {
  version: 1;
  updatedAt: string;
  /** `${bookSlug}#${pageIndex}` -> what was done. */
  done: Record<string, SpokenStateEntry>;
  /**
   * Pages that failed validation last time, same key. Retried by default — a
   * rejection is not finished work — unless --skip-rejected says otherwise.
   */
  rejected: Record<string, SpokenStateEntry>;
}

export function pageKey(bookSlug: string, pageIndex: number): string {
  return `${bookSlug}#${pageIndex}`;
}
