import { describe, expect, it } from "vitest";
import { LANGUAGES, rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { BANDS } from "@/app/learn/learn/placement/estimate";
import {
  CHOOSER_LABELS,
  PLACEMENT_LABELS,
  PRETEACH_LABELS,
  REVIEW_LABELS,
  SHELF_LABELS,
  chooserLabelsFor,
  chooserTitle,
  placementLabelsFor,
  preTeachLabelsFor,
  reviewLabelsFor,
  shelfLabelsFor,
  type ChooserLabels,
  type PlacementLabels,
  type PreTeachLabels,
  type ReviewLabels,
} from "./labels";

/**
 * The three tables of a screen are only useful if they are the SAME table in
 * three languages. TypeScript gets most of the way: a table is typed by its
 * interface, so a missing key does not compile. What it cannot catch is the two
 * things that actually went wrong while /learn was being translated —
 *
 *  1. a key declared on the interface, present in all three tables, and left as
 *     the Hebrew it was copied from in the Arabic and the English one;
 *  2. a value that compiles and says nothing: "", or a nested record (the
 *     nikud levels, the frequency bands) whose own keys drifted.
 *
 * — so those are what is asserted here. The interface's key list is written out
 * once as `Record<keyof X, true>`, which the compiler refuses unless the list
 * is exactly the interface's keys; the tables are then checked against it at
 * runtime. A key added to an interface therefore breaks this file until it is
 * named here, and a key missing from one language breaks it until it is written.
 */

/** Every key `PlacementLabels` declares. Checked against the interface by the compiler. */
const PLACEMENT_KEYS: Record<keyof PlacementLabels, true> = {
  metaTitle: true,
  metaDescription: true,
  title: true,
  lede: true,
  noteLead: true,
  noteBody: true,
  band: true,
  step: true,
  stepCap: true,
  wordsLegend: true,
  marked: true,
  notMarked: true,
  nikudLegend: true,
  nikud: true,
  nikudHint: true,
  nikudNote: true,
  helpLegend: true,
  helpLanguage: true,
  summaryHead: true,
  count: true,
  summaryBoundary: true,
  summaryBody: true,
  summaryNone: true,
  saveFailed: true,
  back: true,
  next: true,
  saving: true,
  finish: true,
};

/** Every key `PreTeachLabels` declares. */
const PRETEACH_KEYS: Record<keyof PreTeachLabels, true> = {
  beforeBook: true,
  lede: true,
  notAnalysed: true,
  tooMany: true,
  coverageNow: true,
  nothingNew: true,
  lessonLabel: true,
  wordOf: true,
  previousWord: true,
  nextWord: true,
  startReading: true,
  finishing: true,
  showAll: true,
  hideAll: true,
  allWordsHead: true,
  saveFailed: true,
  plainSpelling: true,
  meaningFromContext: true,
  page: true,
  noSentence: true,
  moreActions: true,
  toShelf: true,
  toShelfWithout: true,
};

/** Every key `ReviewLabels` declares. */
const REVIEW_KEYS: Record<keyof ReviewLabels, true> = {
  sessionLabel: true,
  summaryLabel: true,
  wordOf: true,
  waitingForSentence: true,
  missingWord: true,
  source: true,
  baseForm: true,
  listen: true,
  reveal: true,
  knewIt: true,
  didNotKnow: true,
  stopAndSave: true,
  saveFailed: true,
  doneTitle: true,
  movedUpCount: true,
  movedUpBody: true,
  doneNote: true,
};

/** Every key `ChooserLabels` declares. */
const CHOOSER_KEYS: Record<keyof ChooserLabels, true> = {
  metaTitle: true,
  metaDescription: true,
};

const CODES = Object.keys(LANGUAGES) as LanguageCode[];

/**
 * Every string a table can produce, by path. A function is called with numbers
 * for its arguments: `3` stands in for a count and for a book's title alike, so
 * the result carries no words from outside the table being read.
 */
function strings(value: unknown, path = ""): Array<[string, string]> {
  if (typeof value === "string") return [[path, value]];
  if (typeof value === "function") {
    const args = Array.from({ length: value.length }, (_, i) => i + 3);
    return strings((value as (...a: number[]) => unknown)(...args), path);
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, inner]) =>
      strings(inner, path ? `${path}.${key}` : key),
    );
  }
  return [[path, String(value)]];
}

function paths(table: object): string[] {
  return strings(table)
    .map(([path]) => path)
    .sort();
}

describe("the /learn label tables", () => {
  const tables = {
    shelf: SHELF_LABELS,
    placement: PLACEMENT_LABELS,
    preteach: PRETEACH_LABELS,
    review: REVIEW_LABELS,
    chooser: CHOOSER_LABELS,
  } as const;

  for (const [screen, byLanguage] of Object.entries(tables)) {
    it(`${screen}: has one table per language in the registry`, () => {
      expect(Object.keys(byLanguage).sort()).toEqual([...CODES].sort());
    });

    it(`${screen}: every language says every key the others do`, () => {
      const reference = paths(byLanguage.he);
      for (const code of CODES) {
        expect(paths(byLanguage[code]), `${screen}/${code}`).toEqual(reference);
      }
    });

    it(`${screen}: says something at every key, in every language`, () => {
      for (const code of CODES) {
        for (const [path, text] of strings(byLanguage[code])) {
          expect(text.trim(), `${screen}/${code}/${path}`).not.toBe("");
        }
      }
    });

    it(`${screen}: writes no table in another language's script`, () => {
      for (const code of CODES) {
        const foreign = CODES.filter((other) => other !== code).map((other) =>
          rulesFor(other).word,
        );
        for (const [path, text] of strings(byLanguage[code])) {
          for (const word of foreign) {
            // matchAll copies the regex, so the shared registry row keeps no
            // lastIndex — the same reason src/lib/lang/scriptOf uses it.
            const found = [...text.matchAll(word)].map((match) => match[0]);
            expect(found, `${screen}/${code}/${path}`).toEqual([]);
          }
        }
      }
    });
  }

  it("keys the interfaces declare are the keys the tables carry", () => {
    const placement = Object.keys(PLACEMENT_KEYS).sort();
    const preteach = Object.keys(PRETEACH_KEYS).sort();
    const review = Object.keys(REVIEW_KEYS).sort();
    const chooser = Object.keys(CHOOSER_KEYS).sort();
    for (const code of CODES) {
      expect(Object.keys(placementLabelsFor(code)).sort(), code).toEqual(placement);
      expect(Object.keys(preTeachLabelsFor(code)).sort(), code).toEqual(preteach);
      expect(Object.keys(reviewLabelsFor(code)).sort(), code).toEqual(review);
      expect(Object.keys(chooserLabelsFor(code)).sort(), code).toEqual(chooser);
    }
  });

  it("names every frequency band the placement test asks about", () => {
    const asked = BANDS.map((band) => band.id).sort();
    for (const code of CODES) {
      expect(Object.keys(placementLabelsFor(code).band).sort(), code).toEqual(asked);
    }
  });

  it("names the three nikud levels and the two help languages", () => {
    for (const code of CODES) {
      const labels = placementLabelsFor(code);
      expect(Object.keys(labels.nikud).sort()).toEqual(["full", "none", "partial"]);
      expect(Object.keys(labels.nikudHint).sort()).toEqual(["full", "none", "partial"]);
      expect(Object.keys(labels.helpLanguage).sort()).toEqual(["ar", "en"]);
    }
  });

  it("looks a table up by code and returns that language's table", () => {
    for (const code of CODES) {
      expect(shelfLabelsFor(code)).toBe(SHELF_LABELS[code]);
      expect(placementLabelsFor(code)).toBe(PLACEMENT_LABELS[code]);
      expect(preTeachLabelsFor(code)).toBe(PRETEACH_LABELS[code]);
      expect(reviewLabelsFor(code)).toBe(REVIEW_LABELS[code]);
      expect(chooserLabelsFor(code)).toBe(CHOOSER_LABELS[code]);
    }
  });

  /**
   * The chooser is reached before the app knows which language the learner
   * reads, so its tab title is the one title that may not be in a single
   * language: it names the screen in all of them and leads with the one the
   * app believes in. A title that ever dropped a language would leave some
   * first-time visitor with a tab they cannot read.
   */
  it("names the chooser in every language, the believed one first", () => {
    for (const code of CODES) {
      const title = chooserTitle(code);
      expect(title.startsWith(chooserLabelsFor(code).metaTitle), code).toBe(true);
      for (const other of CODES) {
        expect(title, `${code} is missing ${other}`).toContain(
          chooserLabelsFor(other).metaTitle,
        );
      }
    }
  });
});
