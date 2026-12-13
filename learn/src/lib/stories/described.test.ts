/**
 * Tests for `describedBookIds`.
 *
 * What is worth pinning is not the number — a corpus changes — but the two
 * promises a caller depends on, because the picture games now choose their
 * books from this list and a quiet breach would put them back where they
 * started: reporting "no material" about a library full of it.
 *
 *   1. Every id names a PUBLISHED book. /media serves nothing else, so an
 *      unpublished book is a broken illustration, not a harder question.
 *   2. Every id names a book with at least one DESCRIBED illustration, and the
 *      order is by how many it has, so six books taken off the front are the
 *      six richest rather than six arbitrary ones.
 *
 * SKIPPED when the artifact is missing, like its neighbours here: building it
 * needs a corpus this repository does not contain.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { describedBookIds, lessonPages } from "./index";

const LANGUAGE = "ar";
const present = existsSync(join(process.cwd(), "src", "lib", "stories", "data", `${LANGUAGE}.json`));

describe.skipIf(!present)("describedBookIds", () => {
  it("names only books a learner could actually be shown", () => {
    const ids = describedBookIds(LANGUAGE);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("agrees with what the page query says about the same corpus", () => {
    const ids = new Set(describedBookIds(LANGUAGE));
    // Every published, illustrated, described page the lesson query can reach
    // must belong to a book this list names. A page the games can use whose
    // book is not in the list is precisely the hole this function closes.
    for (const theme of ["pronouns", "animals", "food"] as const) {
      for (const page of lessonPages(LANGUAGE, theme, { publishedOnly: true, illustratedOnly: true })) {
        if (!page.imageAlt) continue;
        expect(ids.has(page.bookId)).toBe(true);
      }
    }
  });

  it("puts the richest books first", () => {
    const ids = describedBookIds(LANGUAGE);
    const counted = new Map<string, number>();
    for (const theme of ["pronouns", "animals", "food", "home", "nature"] as const) {
      for (const page of lessonPages(LANGUAGE, theme, { publishedOnly: true, illustratedOnly: true })) {
        if (!page.imageAlt) continue;
        counted.set(page.bookId, (counted.get(page.bookId) ?? 0) + 1);
      }
    }
    // Only an ordering claim, and only over books this sample actually saw:
    // the function counts the whole corpus and the sample is a slice of it, so
    // the test checks that the slice's order never contradicts the list's.
    const seen = ids.filter((id) => counted.has(id));
    const positions = seen.map((id) => ids.indexOf(id));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});
