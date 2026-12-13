/**
 * Row-to-domain mapping. No network, no env vars, no Supabase client: these
 * are the pure functions of ./map, called with rows shaped exactly as
 * PostgREST returns them.
 *
 * Imports from the contract are type-only on purpose, so the suite runs
 * without a bundler alias for "@/".
 */
import { describe, expect, it } from "vitest";
import type { WordState } from "@learn/lib/types";
import {
  LEMMA_MAX_LENGTH,
  clampStrength,
  fromLearner,
  fromWordStates,
  iso,
  toAgeGroup,
  toBook,
  toLearner,
  BOOK_COLUMNS,
  LEARNER_COLUMNS,
  KNOWN_LEMMA_COLUMNS,
  WORD_STATE_COLUMNS,
  SHELF_BOOK_COLUMNS,
  toBookSummary,
  toShelfBook,
  toPage,
  toPages,
  toReadingMinutes,
  toWordState,
  toWordTimings,
  type BookRow,
  type PageRow,
} from "./map";

function pageRow(overrides: Partial<PageRow> = {}): PageRow {
  return {
    page_index: 0,
    text: "דג אחד",
    text_nikud: null,
    image: null,
    image_alt: null,
    audio: null,
    word_timings: null,
    translation: null,
    extra_translations: null,
    ...overrides,
  };
}

function bookRow(overrides: Partial<BookRow> = {}): BookRow {
  return {
    id: "bk_1",
    slug: "shnei-dagim",
    title: "שני דגים",
    summary: "שני דגים בים",
    age_group: "3-5",
    reading_minutes: 4,
    cover_image: "books/bk_1/cover.webp",
    language: "he",
    translation: null,
    extra_translations: null,
    ...overrides,
  };
}

describe("toBook", () => {
  it("maps snake_case columns onto the camelCase contract", () => {
    const book = toBook(bookRow());
    expect(book).toEqual({
      id: "bk_1",
      slug: "shnei-dagim",
      title: "שני דגים",
      summary: "שני דגים בים",
      ageGroup: "3-5",
      readingMinutes: 4,
      coverImage: "/learn/media/books/bk_1/cover.webp",
      language: "he",
      pages: [],
    });
  });

  it("gives a listing row an empty pages array rather than undefined", () => {
    expect(toBook(bookRow()).pages).toEqual([]);
    expect(toBook(bookRow({ pages: null })).pages).toEqual([]);
  });

  it("fills in defaults for nullable columns", () => {
    const book = toBook(
      bookRow({ summary: null, cover_image: null, language: null, reading_minutes: null }),
    );
    expect(book.summary).toBe("");
    expect(book.coverImage).toBe("");
    // books.language was added after the initial migration, default 'he'.
    expect(book.language).toBe("he");
    expect(book.readingMinutes).toBe(1);
  });

  it("reads numeric reading_minutes whether it arrives as a number or a string", () => {
    expect(toReadingMinutes("2.5")).toBe(2.5);
    expect(toReadingMinutes(7)).toBe(7);
    expect(toReadingMinutes("")).toBe(1);
    expect(toReadingMinutes(null)).toBe(1);
    expect(toReadingMinutes(0)).toBe(1);
  });

  it("keeps age_group inside the contract union", () => {
    expect(toAgeGroup("0-2")).toBe("0-2");
    expect(toAgeGroup("6-8")).toBe("6-8");
    // A value a later migration might add must not leak into the union.
    expect(toAgeGroup("9-12")).toBe("3-5");
    expect(toAgeGroup(null)).toBe("3-5");
  });
});

describe("toPages", () => {
  it("orders by page_index and re-indexes from zero", () => {
    const pages = toPages(
      bookRow({
        pages: [
          pageRow({ page_index: 5, text: "ג" }),
          pageRow({ page_index: 1, text: "א" }),
          pageRow({ page_index: 3, text: "ב" }),
        ],
      }),
    );
    expect(pages.map((page) => page.text)).toEqual(["א", "ב", "ג"]);
    expect(pages.map((page) => page.index)).toEqual([0, 1, 2]);
  });

  it("stamps every page with the parent book id", () => {
    const pages = toPages(bookRow({ id: "bk_9", pages: [pageRow(), pageRow({ page_index: 1 })] }));
    expect(pages.every((page) => page.bookId === "bk_9")).toBe(true);
  });

  it("maps text_nikud and leaves absent optional fields out", () => {
    const [page] = toPages(bookRow({ pages: [pageRow({ text_nikud: "דָּג אֶחָד" })] }));
    expect(page.textNikud).toBe("דָּג אֶחָד");
    expect("image" in page).toBe(false);
    expect("audio" in page).toBe(false);
    expect("wordTimings" in page).toBe(false);
  });

  it("treats an empty string column as absent, not as empty content", () => {
    const [page] = toPages(bookRow({ pages: [pageRow({ text_nikud: "", image: "" })] }));
    expect(page.textNikud).toBeUndefined();
    expect(page.image).toBeUndefined();
  });

  it("defaults missing text to an empty string", () => {
    const [page] = toPages(bookRow({ pages: [pageRow({ text: null })] }));
    expect(page.text).toBe("");
  });
});

describe("toWordTimings", () => {
  it("maps a well-formed jsonb array", () => {
    expect(
      toWordTimings([
        { word: "דג", start: 0, end: 0.4 },
        { word: "אחד", start: 0.4, end: 0.9 },
      ]),
    ).toEqual([
      { word: "דג", start: 0, end: 0.4 },
      { word: "אחד", start: 0.4, end: 0.9 },
    ]);
  });

  it("drops extra keys so a row cannot smuggle fields into the contract", () => {
    expect(toWordTimings([{ word: "דג", start: 0, end: 1, confidence: 0.2 }])).toEqual([
      { word: "דג", start: 0, end: 1 },
    ]);
  });

  it("returns undefined for anything malformed, so the reader falls back to TTS", () => {
    expect(toWordTimings(null)).toBeUndefined();
    expect(toWordTimings([])).toBeUndefined();
    expect(toWordTimings("[]")).toBeUndefined();
    expect(toWordTimings([{ word: "דג", start: "0", end: 1 }])).toBeUndefined();
    expect(toWordTimings([{ start: 0, end: 1 }])).toBeUndefined();
    expect(toWordTimings([{ word: "דג", start: 0 }])).toBeUndefined();
    expect(toWordTimings([null])).toBeUndefined();
  });
});

describe("learners", () => {
  it("maps a learner row and normalizes the timestamp to UTC", () => {
    expect(
      toLearner({
        id: "u_1",
        nikud_level: "partial",
        help_language: "ar",
        ui_language: "he",
        learning: "ar",
        created_at: "2026-11-30 08:15:00+02",
      }),
    ).toEqual({
      id: "u_1",
      nikudLevel: "partial",
      uiLanguage: "he",
      learning: "ar",
      helpLanguage: "ar",
      createdAt: "2026-11-30T06:15:00.000Z",
    });
  });

  it("falls back to the table defaults for an unknown enum value", () => {
    const learner = toLearner({
      id: "u_2",
      nikud_level: "some-new-level",
      help_language: null,
      ui_language: null,
      learning: "not-a-language",
      created_at: "2026-01-01T00:00:00Z",
    });
    expect(learner.nikudLevel).toBe("full");
    expect(learner.helpLanguage).toBe("en");
    // Hebrew is the documented learner, so it is the default for both.
    expect(learner.uiLanguage).toBe("he");
    expect(learner.learning).toBe("he");
  });

  it("round-trips a learner back to a row", () => {
    const row = fromLearner({
      id: "u_3",
      nikudLevel: "none",
      uiLanguage: "he",
      learning: "ar",
      helpLanguage: "en",
      createdAt: "2026-05-05T10:00:00.000Z",
    });
    expect(row).toEqual({
      id: "u_3",
      nikud_level: "none",
      help_language: "en",
      ui_language: "he",
      learning: "ar",
      created_at: "2026-05-05T10:00:00.000Z",
    });
    expect(toLearner(row).id).toBe("u_3");
  });

  it("keeps an unparsable timestamp from reaching Postgres", () => {
    const row = fromLearner({
      id: "u_4",
      nikudLevel: "full",
      uiLanguage: "he",
      learning: "ar",
      helpLanguage: "en",
      createdAt: "not a date",
    });
    expect(Number.isNaN(Date.parse(row.created_at))).toBe(false);
  });
});

describe("word states", () => {
  const state = (overrides: Partial<WordState> = {}): WordState => ({
    lemma: "דג",
    strength: 3,
    dueAt: "2026-12-10T00:00:00.000Z",
    seenAt: "2026-12-06T00:00:00.000Z",
    ...overrides,
  });

  it("maps a learner_words row", () => {
    expect(
      toWordState({
        lemma: "דג",
        strength: 4,
        due_at: "2026-12-10 00:00:00+00",
        seen_at: "2026-12-06 00:00:00+00",
      }),
    ).toEqual({
      lemma: "דג",
      strength: 4,
      dueAt: "2026-12-10T00:00:00.000Z",
      seenAt: "2026-12-06T00:00:00.000Z",
    });
  });

  it("builds one row per lemma for a single upsert statement", () => {
    const { rows, skipped } = fromWordStates("u_1", [state(), state({ lemma: "ים" })]);
    expect(skipped).toBe(0);
    expect(rows).toEqual([
      {
        learner_id: "u_1",
        lemma: "דג",
        strength: 3,
        due_at: "2026-12-10T00:00:00.000Z",
        seen_at: "2026-12-06T00:00:00.000Z",
      },
      {
        learner_id: "u_1",
        lemma: "ים",
        strength: 3,
        due_at: "2026-12-10T00:00:00.000Z",
        seen_at: "2026-12-06T00:00:00.000Z",
      },
    ]);
  });

  it("keeps the last state of a repeated lemma: ON CONFLICT cannot hit a row twice", () => {
    const { rows } = fromWordStates("u_1", [
      state({ strength: 1 }),
      state({ strength: 2 }),
      state({ strength: 5 }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].strength).toBe(5);
  });

  it("clamps strength into the smallint check (0..9)", () => {
    expect(clampStrength(-4)).toBe(0);
    expect(clampStrength(12)).toBe(9);
    expect(clampStrength(3.6)).toBe(4);
    expect(clampStrength(Number.NaN)).toBe(0);
    expect(fromWordStates("u_1", [state({ strength: 99 })]).rows[0].strength).toBe(9);
  });

  it("drops a lemma the length check would reject instead of failing the batch", () => {
    const tooLong = "א".repeat(LEMMA_MAX_LENGTH + 1);
    const { rows, skipped } = fromWordStates("u_1", [state({ lemma: tooLong }), state()]);
    expect(skipped).toBe(1);
    expect(rows.map((row) => row.lemma)).toEqual(["דג"]);
  });

  it("substitutes a usable timestamp for an unusable one", () => {
    const { rows } = fromWordStates("u_1", [state({ dueAt: "", seenAt: "" })]);
    expect(Number.isNaN(Date.parse(rows[0].due_at))).toBe(false);
    expect(Number.isNaN(Date.parse(rows[0].seen_at))).toBe(false);
  });
});

describe("iso", () => {
  it("converts a Postgres timestamptz to ISO 8601 UTC", () => {
    expect(iso("2026-12-06 18:30:00+00")).toBe("2026-12-06T18:30:00.000Z");
  });

  it("passes an unparsable value through unchanged", () => {
    expect(iso("infinity")).toBe("infinity");
  });
});

describe("a page's illustration description and its other varieties", () => {
  it("reads image_alt, which went unselected and made 2,430 descriptions invisible", () => {
    const page = toPage("bk_1", pageRow({ image_alt: "ילד מחזיק דג כתום" }));

    expect(page.imageAlt).toBe("ילד מחזיק דג כתום");
  });

  it("leaves imageAlt absent rather than empty, so a caller can tell there is no description", () => {
    expect(toPage("bk_1", pageRow({ image_alt: "   " })).imageAlt).toBeUndefined();
    expect(toPage("bk_1", pageRow()).imageAlt).toBeUndefined();
  });

  it("keys the main translation channel from the book, which is the only place its language is stored", () => {
    const row = pageRow({ translation: { text: "سَمَكَةٌ وَاحِدَة" } });

    expect(toPage("bk_1", row, "ar").translations?.ar?.text).toBe("سَمَكَةٌ وَاحِدَة");
    // Without the book-level language the text cannot be keyed, so it is left
    // out rather than filed under a guess.
    expect(toPage("bk_1", row).translations).toBeUndefined();
  });

  it("reads the page-level channel, which is keyed by language and shaped differently on disk", () => {
    const page = toPage("bk_1", pageRow({ extra_translations: { ar: { text: "سَمَكَة" }, en: { text: "One fish" } } }));

    expect(page.translations?.ar?.text).toBe("سَمَكَة");
    expect(page.translations?.en?.text).toBe("One fish");
  });

  it("lets the main channel win when both carry the same language", () => {
    const page = toPage(
      "bk_1",
       pageRow({ translation: { text: "من الكتاب" }, extra_translations: { ar: { text: "من الصفحة" } } }),
      "ar",
    );

    expect(page.translations?.ar?.text).toBe("من الكتاب");
  });

  it("has no Hebrew key, because the corpus is Hebrew books with other languages hanging off them", () => {
    const page = toPage("bk_1", pageRow({ extra_translations: { he: { text: "דג אחד" } } }));

    expect(page.translations).toBeUndefined();
  });

  it("keeps a variety's own audio and timings with it, not with the Hebrew page", () => {
    const page = toPage(
      "bk_1",
      pageRow({
        audio: "books/bk_1/he.mp3",
        word_timings: [{ word: "דג", start: 0, end: 0.4 }],
        extra_translations: {
          ar: { text: "سَمَكَة", audio: "books/bk_1/ar.mp3", wordTimings: [{ word: "سمكة", start: 1, end: 1.6 }] },
        },
      }),
    );

    // A consumer that read the Hebrew timings while showing Arabic would
    // highlight the wrong words, so the two never share a field.
    expect(page.translations?.ar?.audio).toBe("/learn/media/books/bk_1/ar.mp3");
    expect(page.translations?.ar?.wordTimings?.[0]?.word).toBe("سمكة");
    expect(page.audio).toBe("/learn/media/books/bk_1/he.mp3");
    expect(page.wordTimings?.[0]?.word).toBe("דג");
  });

  it("drops a variety with no text instead of storing an empty panel", () => {
    const page = toPage("bk_1", pageRow({ extra_translations: { ar: { text: "  " }, en: { audio: "x.mp3" } } }));

    expect(page.translations).toBeUndefined();
  });

  it("survives the shapes the database does not constrain", () => {
    expect(toPage("bk_1", pageRow({ extra_translations: ["ar"] })).translations).toBeUndefined();
    expect(toPage("bk_1", pageRow({ extra_translations: "ar" })).translations).toBeUndefined();
    expect(toPage("bk_1", pageRow({ translation: "text" }), "ar").translations).toBeUndefined();
  });

  it("takes the translation language from the book row when mapping a whole book", () => {
    const pages = toPages(
      bookRow({
        translation: { language: "ar", title: "سَمَكَتَان" },
        pages: [pageRow({ translation: { text: "سَمَكَةٌ وَاحِدَة" } })],
      }),
    );

    expect(pages[0]?.translations?.ar?.text).toBe("سَمَكَةٌ وَاحِدَة");
  });
});

describe("LEARNER_COLUMNS", () => {
  it("lists exactly the columns fromLearner writes", () => {
    // This is the invariant whose breach cost a 500 on the first save: the
    // store probed `select("id")`, saw the table, chose Supabase -- and then
    // the write died with PGRST204 because ui_language and learning were not
    // in the schema yet. The probe now selects this same constant, so a
    // column the writer sends is a column the probe has already asked for.
    const row = fromLearner({
      id: "u_1",
      nikudLevel: "full",
      uiLanguage: "he",
      learning: "ar",
      helpLanguage: "ar",
      createdAt: "2026-05-05T10:00:00.000Z",
    });

    expect(LEARNER_COLUMNS.split(",").sort()).toEqual(Object.keys(row).sort());
  });
});

/**
 * Gap 14: /learn reads the whole library on every render, so it reads the
 * seven columns a card shows rather than the ten a BookSummary needs. These
 * tests exist to keep the narrow listing from becoming a second, subtly
 * different mapping of the same row.
 */
describe("toShelfBook", () => {
  it("maps exactly the fields a shelf card renders", () => {
    expect(toShelfBook(bookRow())).toEqual({
      id: "bk_1",
      slug: "shnei-dagim",
      title: "\u05e9\u05e0\u05d9 \u05d3\u05d2\u05d9\u05dd",
      summary: "\u05e9\u05e0\u05d9 \u05d3\u05d2\u05d9\u05dd \u05d1\u05d9\u05dd",
      ageGroup: "3-5",
      readingMinutes: 4,
      coverImage: "/learn/media/books/bk_1/cover.webp",
    });
  });

  it("carries no language, which is the column the narrow listing drops", () => {
    expect("language" in toShelfBook(bookRow())).toBe(false);
  });

  it("agrees with toBookSummary field for field", () => {
    // The summary mapping is BUILT on this one, and this is the test that says
    // so: an absent summary, a `reading_minutes` that arrived as a string and
    // a bare cover path must read the same on the shelf as in a full listing.
    const row = bookRow({ summary: null, reading_minutes: "7", cover_image: null, age_group: "nonsense" });
    const summary = toBookSummary(row);
    const card = toShelfBook(row);

    for (const key of Object.keys(card) as Array<keyof typeof card>) {
      expect(card[key]).toBe(summary[key]);
    }
    expect(card.readingMinutes).toBe(7);
    expect(card.summary).toBe("");
    expect(card.coverImage).toBe("");
    expect(card.ageGroup).toBe("3-5");
  });

  it("names a column for every field it maps, and no column it does not", () => {
    // The listing asks for SHELF_BOOK_COLUMNS and reads the result through
    // toShelfBook; a column in one and not the other is a silently empty card
    // field or a byte paid for and thrown away.
    expect(SHELF_BOOK_COLUMNS.split(",").sort()).toEqual(
      ["age_group", "cover_image", "id", "reading_minutes", "slug", "summary", "title"],
    );
    expect(Object.keys(toShelfBook(bookRow())).length).toBe(SHELF_BOOK_COLUMNS.split(",").length);
  });

  it("asks for fewer columns than a full listing", () => {
    expect(SHELF_BOOK_COLUMNS.split(",").length).toBeLessThan(BOOK_COLUMNS.split(",").length);
  });
});

describe("KNOWN_LEMMA_COLUMNS", () => {
  it("is the one column of a word state that the shelf reads", () => {
    expect(KNOWN_LEMMA_COLUMNS).toBe("lemma");
    expect(WORD_STATE_COLUMNS.split(",")).toContain(KNOWN_LEMMA_COLUMNS);
  });
});
