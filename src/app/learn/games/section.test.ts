import { describe, expect, it, vi } from "vitest";

/**
 * A card that cannot be filled has to say so IN THE LEARNER'S OWN LANGUAGE and
 * has to name the data that is missing. Both used to be untrue: the reasons
 * were Hebrew literals in this module, so an English-reading learner was told
 * in Hebrew why a game was empty, and "no pages with a picture" was said where
 * the real reason was "no page in the language you are learning".
 */
vi.mock("@learn/lib/data", () => ({
  listBooks: async () => [],
  getBook: async () => null,
  listLearnerBooks: async () => [],
}));

import { statusesFor, type Section } from "./section";
import type { GameMaterial } from "./material";
import { gameLabelsFor } from "@learn/components/games/labels";

function material(over: Partial<GameMaterial> = {}): GameMaterial {
  return {
    learning: "ar",
    help: "he",
    clozeSentences: [],
    picturePages: [],
    pictureBooks: 0,
    picturePagesWithoutAlt: 0,
    listenSources: [],
    narratedPages: 0,
    booksRead: 0,
    booksWithLearningText: 0,
    readBooksWithLearningText: 0,
    tallies: [],
    libraryError: false,
    ...over,
  };
}

function section(over: Partial<GameMaterial> = {}): Omit<Section, "statuses"> {
  return {
    material: material(over),
    clozeItems: [],
    pictureRounds: [],
    raceItems: [],
    listenItems: [],
    narrated: 0,
    glossary: false,
    wordPairs: [],
    wordsSkipped: 0,
    learnerWordCount: 0,
  };
}

function reason(status: { live: boolean } | { live: false; waiting: { reason: string } }): string {
  return "waiting" in status ? status.waiting.reason : "";
}

describe("statusesFor", () => {
  it("writes every reason in the language the learner reads the app in", () => {
    const hebrew = statusesFor(section());
    const english = statusesFor(section({ help: "en", learning: "he" }));
    const arabic = statusesFor(section({ help: "ar", learning: "he" }));

    expect(reason(hebrew.words)).toBe(gameLabelsFor("he").waiting.wordsNoGlossary);
    expect(reason(english.words)).toBe(gameLabelsFor("en").waiting.wordsNoGlossary);
    expect(reason(arabic.words)).toBe(gameLabelsFor("ar").waiting.wordsNoGlossary);
  });

  it("names the language being learned when that is what is missing", () => {
    const status = statusesFor(section({ help: "en", booksRead: 2, readBooksWithLearningText: 0 }));
    expect(reason(status.cloze)).toBe(gameLabelsFor("en").waiting.clozeNoText("Arabic"));
  });

  it("says a picture was refused for want of a description, with the count", () => {
    const status = statusesFor(section({ picturePagesWithoutAlt: 17 }));
    expect(reason(status.pictures)).toBe(gameLabelsFor("he").waiting.picturesNoDescribed(17));
  });

  it("says the library could not be read rather than that it is empty", () => {
    const statuses = statusesFor(section({ libraryError: true }));
    for (const status of Object.values(statuses)) {
      expect(reason(status)).toBe(gameLabelsFor("he").waiting.library);
    }
  });

  it("asks for the second language by name when the listening pair is missing", () => {
    const status = statusesFor(section({ help: "he", learning: "ar" }));
    expect(reason(status.listen)).toBe(
      gameLabelsFor("he").waiting.listenNoPairs("ערבית", "עברית"),
    );
  });

  it("opens the cloze from a lesson's stories and says so", () => {
    const base = section();
    const item = {
      id: "b:0:0",
      lang: "ar" as const,
      sentence: "ذهب الولد إلى البيت الكبير",
      answer: "البيت",
      offset: 0,
      choices: [],
      source: { bookSlug: "b", bookTitle: "B", pageIndex: 0 },
    };
    const status = statusesFor({ ...base, clozeItems: [item], clozeLesson: "בעלי חיים" });
    expect(status.cloze).toEqual({
      live: true,
      note: gameLabelsFor("he").clozeFromLesson("בעלי חיים"),
    });
  });

  it("opens the word board from a lesson's words and says so", () => {
    const pair = (n: number) => ({
      id: `ar:w${n}`,
      word: `w${n}`,
      lemma: `w${n}`,
      lang: "ar" as const,
      gloss: `g${n}`,
      help: "he" as const,
    });
    const status = statusesFor({
      ...section(),
      glossary: true,
      wordPairs: [pair(1), pair(2), pair(3)],
      wordsLessons: ["אני ואתה", "פעלים"],
    });
    expect(status.words).toEqual({
      live: true,
      note: gameLabelsFor("he").wordsFromLessons(["אני ואתה", "פעלים"]),
    });
    expect(gameLabelsFor("he").wordsFromLessons(["אני ואתה", "פעלים"])).toContain(
      "השיעורים ”אני ואתה“ ו”פעלים“",
    );
  });

  it("adds no note when the round is the learner's own", () => {
    const pair = (n: number) => ({
      id: `ar:w${n}`,
      word: `w${n}`,
      lemma: `w${n}`,
      lang: "ar" as const,
      gloss: `g${n}`,
      help: "he" as const,
    });
    const status = statusesFor({ ...section(), glossary: true, wordPairs: [pair(1), pair(2), pair(3)] });
    expect(status.words).toEqual({ live: true });
  });
});
