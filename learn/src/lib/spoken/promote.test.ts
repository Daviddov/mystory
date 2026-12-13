/**
 * Tests for the promote step's decisions.
 *
 * This is the last gate before a rewrite reaches a learner, and the only one
 * in the pipeline that a person, not a machine, is supposed to open. So what
 * is pinned here is not the arithmetic — it is the four refusals, because
 * each of them exists to stop something specific:
 *
 *   unreviewed  nobody ticked it. The normal state, and never an error.
 *   stale       the MSA moved under a review that was already given, so the
 *               tick no longer describes what is on the page.
 *   refused     review is editing, and an edit arrives unchecked, so the gate
 *               that let the row into the draft runs again on the way out.
 *   unchanged   it is already there, byte for byte — the idempotent case,
 *               which is what makes running this twice harmless.
 *
 * `planPromotion` takes its clock, its corpus lookup and its overlay as
 * arguments, so all of this is pure and none of it touches a disk.
 */
import { describe, expect, it } from "vitest";

import { entryFor, planPromotion, type PromoteInput } from "./promote";
import { mergeOverlay, emptyOverlay, overlayIndex, sameOverlayEntry, parseOverlay } from "./overlay";
import type { SpokenDraftRow } from "./types";

const NOW = "2026-12-09T00:00:00.000Z";

/** A row that really passes `validatePage`: same sentence, same length, vocalized. */
function row(over: Partial<SpokenDraftRow> = {}): SpokenDraftRow {
  return {
    bookId: "book-1",
    bookSlug: "a-book",
    pageIndex: 3,
    he: "הבית גדול.",
    ar: "البيت كبير.",
    spoken: "الْبَيْت كْبِير.",
    translit: null,
    arSource: "translation",
    sourceHash: "hash-of-the-msa",
    promptHash: "prompt-1",
    provider: "agent",
    model: "claude-opus-5",
    warnings: [],
    reviewed: true,
    generatedAt: NOW,
    ...over,
  };
}

function plan(rows: SpokenDraftRow[], over: Partial<PromoteInput> = {}) {
  return planPromotion({
    rows,
    sourceHashOf: () => "hash-of-the-msa",
    existing: new Map(),
    now: NOW,
    ...over,
  });
}

describe("planPromotion — what it refuses, and why", () => {
  it("promotes a reviewed, fresh row that still passes the gate", () => {
    const result = plan([row()]);
    expect(result.promote).toHaveLength(1);
    expect(result.promote[0].entry?.text).toBe("الْبَيْت كْبِير.");
  });

  it("never promotes a row nobody ticked", () => {
    const result = plan([row({ reviewed: false })]);
    expect(result.promote).toHaveLength(0);
    expect(result.unreviewed).toHaveLength(1);
  });

  it("refuses a row whose MSA has changed since it was reviewed", () => {
    const result = plan([row()], { sourceHashOf: () => "a-different-hash" });
    expect(result.promote).toHaveLength(0);
    expect(result.stale).toHaveLength(1);
    // And it is counted as a review that was spent, which is the costly kind.
    expect(result.staleReviewed).toHaveLength(1);
  });

  it("refuses a row whose page has vanished from the corpus", () => {
    const result = plan([row()], { sourceHashOf: () => undefined });
    expect(result.promote).toHaveLength(0);
    expect(result.stale).toHaveLength(1);
  });

  it("runs the validator again on the way out, because a review can edit", () => {
    // Reviewed, fresh — and someone shortened the rewrite past the floor.
    const result = plan([row({ spoken: "بيت." })]);
    expect(result.promote).toHaveLength(0);
    expect(result.refused).toHaveLength(1);
    expect(result.refused[0].reason).toBeDefined();
  });

  it("reads the tick and never writes one", () => {
    const rows = [row({ reviewed: false })];
    plan(rows);
    expect(rows[0].reviewed).toBe(false);
  });
});

describe("planPromotion — running it twice", () => {
  it("calls an identical entry unchanged rather than promoting it again", () => {
    const first = plan([row()]);
    const overlay = mergeOverlay(emptyOverlay(), first.promote.map((d) => d.entry!), NOW);
    const again = plan([row()], { existing: overlayIndex(overlay) });
    expect(again.promote).toHaveLength(0);
    expect(again.unchanged).toHaveLength(1);
  });

  it("promotes again, marked as a replacement, when the rewrite itself changed", () => {
    const first = plan([row()]);
    const overlay = mergeOverlay(emptyOverlay(), first.promote.map((d) => d.entry!), NOW);
    const edited = row({ spoken: "الْبَيْت كْبِيرْ." });
    const again = plan([edited], { existing: overlayIndex(overlay) });
    expect(again.promote).toHaveLength(1);
    expect(again.promote[0].replaces).toBe(true);
  });

  it("reports an entry whose source has moved, and does not remove it", () => {
    const first = plan([row()]);
    const overlay = mergeOverlay(emptyOverlay(), first.promote.map((d) => d.entry!), NOW);
    const again = plan([row()], {
      existing: overlayIndex(overlay),
      sourceHashOf: () => "moved-on",
    });
    expect(again.orphaned).toHaveLength(1);
    expect(overlay.entries).toHaveLength(1);
  });
});

describe("the entry a row becomes", () => {
  it("omits translit entirely when the converter needs a vowel", () => {
    // Bare Arabic: the converter refuses it rather than guessing the vowels.
    const { entry, needsVowels } = entryFor(row({ spoken: "البيت كبير." }), NOW);
    expect("translit" in entry).toBe(false);
    expect("convention" in entry).toBe(false);
    expect(needsVowels.length).toBeGreaterThan(0);
  });

  it("carries the transliteration, and the convention behind it, when it converts", () => {
    const { entry } = entryFor(row(), NOW);
    expect(entry.translit).toBeDefined();
    expect(entry.convention).toBeDefined();
  });

  it("keeps the reviewed text verbatim", () => {
    const { entry } = entryFor(row(), NOW);
    expect(entry.text).toBe("الْبَيْت كْبِير.");
  });
});

describe("the overlay file", () => {
  it("does not call a re-stamped entry a change", () => {
    const a = entryFor(row(), NOW).entry;
    const b = entryFor(row(), "2027-01-01T00:00:00.000Z").entry;
    expect(b.promotedAt).not.toBe(a.promotedAt);
    expect(sameOverlayEntry(a, b)).toBe(true);
  });

  it("refuses junk instead of trusting it", () => {
    expect(parseOverlay(null).entries).toHaveLength(0);
    expect(parseOverlay({ version: 99, entries: [] }).entries).toHaveLength(0);
    expect(parseOverlay({ version: 1, entries: [{ bookSlug: "x" }] }).entries).toHaveLength(0);
  });
});
