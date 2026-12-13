import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * THE LANGUAGE SELECTION, which is the defect these tests exist to keep fixed.
 *
 * The games used to build every item out of `Book.language` — Hebrew, on this
 * corpus — and to key the listening game off `Learner.helpLanguage`, which is
 * the parallel-text key and not the language anybody is learning. For a Hebrew
 * speaker learning Arabic that meant the cloze blanked a word in the HEBREW
 * sentence: the game drilled the learner's own language.
 *
 * So the two things asserted here are:
 *   1. every item is built in `Learner.learning`, whatever the book is written
 *      in, and the answers of the listening game are in `Learner.uiLanguage`;
 *   2. when the corpus does not carry a page in the language being learned,
 *      NOTHING is built from that page. No fallback to another language — the
 *      fallback is the bug.
 *
 * The data layer is mocked because this is a test of which language is chosen,
 * not of Supabase.
 */
const listBooks = vi.fn();
const getBook = vi.fn();
const listLearnerBooks = vi.fn();

vi.mock("@learn/lib/data", () => ({
  listBooks: () => listBooks(),
  getBook: (slug: string) => getBook(slug),
  listLearnerBooks: (id: string) => listLearnerBooks(id),
}));

import { loadMaterial, textIn } from "./material";
import type { Book, BookSummary, Learner, Page } from "@learn/lib/types";

function learner(overrides: Partial<Learner> = {}): Learner {
  return {
    id: "learner-1",
    nikudLevel: "full",
    uiLanguage: "he",
    learning: "ar",
    helpLanguage: "ar",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

/** A Hebrew corpus page with an Arabic and an English translation hanging off it. */
function page(index: number, options: { alt?: string; image?: boolean; ar?: string } = {}): Page {
  const built: Page = {
    bookId: "book-1",
    index,
    text: `הילד הקטן הלך אל הגן בבוקר ${index}`,
    textNikud: `הַיֶּלֶד הַקָּטָן הָלַךְ אֶל הַגַּן בַּבֹּקֶר ${index}`,
    translations: {
      en: { text: `The small child walked to the garden in the morning ${index}` },
    },
  };
  if (options.ar !== undefined) {
    built.translations = {
      ...built.translations,
      ar: { text: options.ar },
    };
  }
  if (options.image !== false) built.image = `/media/books/book-1/page-${index}.webp`;
  if (options.alt) built.imageAlt = options.alt;
  return built;
}

const SUMMARY: BookSummary = {
  id: "book-1",
  slug: "book-1",
  title: "ספר",
  summary: "",
  ageGroup: "3-5",
  readingMinutes: 2,
  coverImage: "",
  language: "he",
};

function book(pages: Page[]): Book {
  return { ...SUMMARY, pages };
}

beforeEach(() => {
  listBooks.mockReset();
  getBook.mockReset();
  listLearnerBooks.mockReset();
});

describe("textIn", () => {
  const hebrewPage = page(0, { ar: "ذهب الولد الصغير إلى الحديقة في الصباح" });

  it("gives the page's own text when the book is written in that language", () => {
    expect(textIn(hebrewPage, "he", "he", "full")?.text).toBe(hebrewPage.textNikud);
  });

  it("drops the marks when the learner's level has faded them", () => {
    expect(textIn(hebrewPage, "he", "he", "none")?.text).toBe(hebrewPage.text);
  });

  it("gives the stored variety when the book is written in another language", () => {
    expect(textIn(hebrewPage, "he", "ar", "full")?.text).toBe(
      "ذهب الولد الصغير إلى الحديقة في الصباح",
    );
    expect(textIn(hebrewPage, "he", "en", "full")?.text).toContain("The small child");
  });

  it("gives NOTHING when the corpus has no text in that language", () => {
    const noArabic = page(1);
    expect(textIn(noArabic, "he", "ar", "full")).toBeUndefined();
    // And in particular it does not fall back to the Hebrew, which is the bug.
    expect(textIn(noArabic, "he", "ar", "full")?.text).not.toBe(noArabic.text);
  });

  it("never finds Hebrew hanging off a book written in another language", () => {
    const arabicBook: Page = { bookId: "b", index: 0, text: "نص عربي" };
    expect(textIn(arabicBook, "ar", "he", "full")).toBeUndefined();
  });
});

describe("loadMaterial, for a Hebrew speaker learning Arabic", () => {
  const arabic = [
    "ذهب الولد الصغير إلى الحديقة في الصباح",
    "جلست القطة الكبيرة على السياج الطويل",
    "ركض الكلب خلف الكرة الحمراء بسرعة",
    "نامت العصفورة فوق الشجرة الكبيرة",
  ];

  function corpus(pages: Page[]) {
    listBooks.mockResolvedValue([SUMMARY]);
    listLearnerBooks.mockResolvedValue([{ bookId: "book-1", startedAt: "2026-01-02T00:00:00Z" }]);
    getBook.mockResolvedValue(book(pages));
  }

  it("builds the cloze out of the ARABIC sentence, not the Hebrew one", async () => {
    corpus(arabic.map((text, index) => page(index, { ar: text, alt: `وصف ${index}` })));
    const material = await loadMaterial(learner(), []);

    expect(material.learning).toBe("ar");
    expect(material.clozeSentences.length).toBeGreaterThan(0);
    for (const sentence of material.clozeSentences) {
      expect(sentence.lang).toBe("ar");
      expect(arabic).toContain(sentence.text);
    }
  });

  it("builds the picture caption in Arabic too", async () => {
    corpus(arabic.map((text, index) => page(index, { ar: text, alt: `وصف ${index}` })));
    const material = await loadMaterial(learner(), []);

    expect(material.picturePages.length).toBeGreaterThan(0);
    for (const item of material.picturePages) {
      expect(item.lang).toBe("ar");
      expect(arabic).toContain(item.text);
    }
  });

  it("builds nothing at all from pages the corpus has no Arabic for", async () => {
    corpus([page(0), page(1), page(2)]);
    const material = await loadMaterial(learner(), []);

    expect(material.clozeSentences).toHaveLength(0);
    expect(material.picturePages).toHaveLength(0);
    expect(material.listenSources).toHaveLength(0);
    expect(material.readBooksWithLearningText).toBe(0);
    // The pages exist and are illustrated; they are simply not in this
    // learner's language, and nothing pretends otherwise.
    expect(material.tallies).toHaveLength(0);
  });

  it("hears the language being learned and answers in the interface language", async () => {
    corpus(arabic.map((text, index) => page(index, { ar: text, alt: `وصف ${index}` })));
    const material = await loadMaterial(learner(), []);

    expect(material.listenSources.length).toBeGreaterThan(0);
    for (const source of material.listenSources) {
      expect(source.lang).toBe("ar");
      expect(source.help).toBe("he");
      expect(arabic).toContain(source.sentence);
      // The answer is the Hebrew page, because Hebrew is the interface here —
      // pointed, because this learner's level has not faded the marks.
      expect(source.translation).toContain("הַיֶּלֶד");
    }
  });

  it("offers no listening item when both sides would be the same language", async () => {
    corpus(arabic.map((text, index) => page(index, { ar: text })));
    const material = await loadMaterial(learner({ uiLanguage: "ar", learning: "ar" }), []);
    expect(material.listenSources).toHaveLength(0);
  });
});

describe("loadMaterial, the alt-text rule", () => {
  const arabic = [
    "ذهب الولد الصغير إلى الحديقة في الصباح",
    "جلست القطة الكبيرة على السياج الطويل",
    "ركض الكلب خلف الكرة الحمراء بسرعة",
  ];

  it("keeps a described picture and counts the rest instead of using them", async () => {
    listBooks.mockResolvedValue([SUMMARY]);
    listLearnerBooks.mockResolvedValue([]);
    getBook.mockResolvedValue(
      book([
        page(0, { ar: arabic[0], alt: "ولد في الحديقة" }),
        page(1, { ar: arabic[1] }),
        page(2, { ar: arabic[2] }),
      ]),
    );

    const material = await loadMaterial(learner(), []);

    expect(material.picturePages).toHaveLength(1);
    expect(material.picturePages[0].imageAlt).toBe("ولد في الحديقة");
    expect(material.picturePagesWithoutAlt).toBe(2);

    const tally = material.tallies.find((row) => row.lang === "ar");
    expect(tally).toMatchObject({ pages: 3, illustrated: 3, described: 1, pictureItems: 1 });
  });
});

describe("loadMaterial, when the library cannot be read", () => {
  it("says so instead of reporting an empty library", async () => {
    listBooks.mockRejectedValue(new Error("[data] list books: no connection"));
    listLearnerBooks.mockResolvedValue([]);

    const material = await loadMaterial(learner(), []);
    expect(material.libraryError).toBe(true);
    expect(material.booksRead).toBe(0);
  });
});
