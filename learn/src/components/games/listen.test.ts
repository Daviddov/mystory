import { describe, expect, it } from "vitest";

import { buildListenItems, narratedCount, type ListenSource } from "./listen";

/**
 * The exercise is: hear a sentence in the language being LEARNED, choose what
 * it says in the language the learner reads the app in. Both languages travel
 * on the source, and this file is what keeps them from being swapped back —
 * the builder used to take one `HelpLanguage` ("en" | "ar") for the options
 * and the prompt's language from whatever the book happened to be written in.
 */

function source(index: number, over: Partial<ListenSource> = {}): ListenSource {
  return {
    id: `book:${index}:listen`,
    lang: "ar",
    help: "he",
    sentence: `جملة عربية رقم ${index}`,
    translation: `משפט עברי מספר ${index}`,
    source: { bookSlug: "book", bookTitle: "ספר", pageIndex: index },
    ...over,
  };
}

const SOURCES = [0, 1, 2, 3, 4].map((index) => source(index));

describe("buildListenItems", () => {
  it("asks in the language being learned and answers in the interface language", () => {
    const items = buildListenItems(SOURCES);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.lang).toBe("ar");
      expect(item.help).toBe("he");
      expect(item.sentence).toContain("جملة");
      for (const choice of item.choices) expect(choice.text).toContain("משפט");
    }
  });

  it("puts exactly one right answer on every item", () => {
    for (const item of buildListenItems(SOURCES)) {
      expect(item.choices.filter((choice) => choice.correct)).toHaveLength(1);
      expect(new Set(item.choices.map((choice) => choice.text)).size).toBe(item.choices.length);
    }
  });

  it("drops a source whose prompt and answers are the same language", () => {
    const sameLanguage = SOURCES.map((item) => ({ ...item, help: "ar" as const }));
    expect(buildListenItems(sameLanguage)).toHaveLength(0);
  });

  it("never mixes options from two different answer languages", () => {
    const mixed = [
      ...SOURCES.slice(0, 2),
      ...SOURCES.slice(2).map((item) => ({
        ...item,
        help: "en" as const,
        translation: `An English sentence ${item.id}`,
      })),
    ];
    // Two Hebrew answers and three English ones: neither side can fill four
    // options from its own language, so nothing is built rather than an item
    // whose right answer is the one written in a different script.
    expect(buildListenItems(mixed)).toHaveLength(0);
  });

  it("drops an item that cannot find three other real translations", () => {
    expect(buildListenItems(SOURCES.slice(0, 2))).toHaveLength(0);
  });

  it("counts what can actually be heard rather than assuming", () => {
    const withAudio = SOURCES.map((item, index) =>
      index < 2 ? { ...item, audio: `/media/book/page-${index}.mp3` } : item,
    );
    expect(narratedCount(buildListenItems(withAudio))).toBe(2);
  });
});
