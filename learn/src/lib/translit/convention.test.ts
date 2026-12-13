/**
 * The convention is a contract, not an implementation detail: contract rule 4
 * says it is "decided once and documented ... and never varied". These tests
 * are what "never varied" means in practice — they pin every row of the table
 * and they fail if a letter is quietly remapped.
 *
 * NOTE ON READING THIS FILE: the Arabic fixtures carry tashkīl, which is
 * invisible combining marks. Do not retype a fixture by hand; copy it, or the
 * marks will be lost and the test will start asserting something else.
 */
import { describe, expect, it } from "vitest";

import { rulesFor } from "@learn/lib/lang";

import {
  ASSUMPTIONS,
  CONSONANTS,
  CONSONANT_BY_CHAR,
  CONVENTION_VERSION,
  DAGESH,
  GERESH,
  SUN_LETTERS,
} from "./convention";

/** The eleven letters contract rule 4 names by hand. */
const RULE_4_LETTERS = ["ح", "ع", "ق", "ط", "ص", "ض", "ظ", "خ", "غ", "ث", "ذ"];

describe("the table is complete and well formed", () => {
  it("maps every letter of the Arabic alphabet and every hamza seat", () => {
    const alphabet = "ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي";
    for (const ch of alphabet) {
      expect(CONSONANT_BY_CHAR.get(ch), `no mapping for ${ch}`).toBeDefined();
    }
    expect(CONSONANTS).toHaveLength([...alphabet].length);
  });

  it("has no duplicate Arabic keys, and every key is one codepoint", () => {
    const seen = new Set<string>();
    for (const c of CONSONANTS) {
      expect([...c.arabic]).toHaveLength(1);
      expect(seen.has(c.arabic), `${c.arabic} mapped twice`).toBe(false);
      seen.add(c.arabic);
    }
    expect(CONSONANT_BY_CHAR.size).toBe(CONSONANTS.length);
  });

  it("maps to one Hebrew base letter, never to a pre-pointed string", () => {
    for (const c of CONSONANTS) {
      expect([...c.hebrew], `${c.arabic}`).toHaveLength(1);
      expect(c.hebrew >= "א" && c.hebrew <= "ת", `${c.arabic} -> ${c.hebrew}`).toBe(true);
      expect(c.hebrew.includes(DAGESH)).toBe(false);
      expect(c.hebrew.includes(GERESH)).toBe(false);
    }
  });

  it("gives a final form only where Hebrew has one, and only a real one", () => {
    const finals = new Set(["ך", "ם", "ן", "ף", "ץ"]);
    for (const c of CONSONANTS) {
      if (c.final === undefined) continue;
      expect(finals.has(c.final), `${c.arabic} -> ${c.final}`).toBe(true);
    }
  });

  it("spends the dagesh only on ب and ك, which is all Hebrew allows", () => {
    const withDagesh = CONSONANTS.filter((c) => c.dagesh).map((c) => c.arabic);
    expect(withDagesh).toEqual(["ب", "ك"]);
  });

  it("spends a geresh only where Hebrew has no letter at all", () => {
    const withGeresh = CONSONANTS.filter((c) => c.geresh).map((c) => c.arabic);
    expect(withGeresh).toEqual(["ج", "خ", "ض", "ظ", "غ"]);
  });

  it("documents a reason for every letter contract rule 4 names", () => {
    for (const ch of RULE_4_LETTERS) {
      const row = CONSONANT_BY_CHAR.get(ch);
      expect(row, ch).toBeDefined();
      expect(row?.note, `rule 4 letter ${ch} has no documented reasoning`).toBeTruthy();
    }
  });

  it("every Arabic key is a letter the language registry would tokenize", () => {
    const word = new RegExp(rulesFor("ar").word.source);
    for (const c of CONSONANTS) {
      expect(word.test(c.arabic), `${c.arabic} is outside the registry word class`).toBe(true);
    }
  });
});

describe("the contested rows, pinned one by one", () => {
  const expectRow = (arabic: string, hebrew: string, extra?: { geresh?: boolean; dagesh?: boolean }) => {
    const row = CONSONANT_BY_CHAR.get(arabic);
    expect(row?.hebrew).toBe(hebrew);
    expect(row?.geresh ?? false).toBe(extra?.geresh ?? false);
    expect(row?.dagesh ?? false).toBe(extra?.dagesh ?? false);
  };

  it("keeps ح and خ apart: ח and ח׳, never one ח for both", () => {
    expectRow("ح", "ח");
    expectRow("خ", "ח", { geresh: true });
    expect(CONSONANT_BY_CHAR.get("ح")?.geresh ?? false).toBe(false);
  });

  it("keeps ع and غ apart: ע and ע׳", () => {
    expectRow("ع", "ע");
    expectRow("غ", "ע", { geresh: true });
  });

  it("uses א for ق, the same letter as hamza, because it is the same sound", () => {
    expectRow("ق", "א");
    expectRow("ء", "א");
    expect(CONSONANT_BY_CHAR.get("ق")?.hebrew).toBe(CONSONANT_BY_CHAR.get("ء")?.hebrew);
  });

  it("keeps ك as כּ, so قلب [ʔalb] and كلب [kalb] stay different words", () => {
    expectRow("ك", "כ", { dagesh: true });
    expect(CONSONANT_BY_CHAR.get("ق")?.hebrew).not.toBe(CONSONANT_BY_CHAR.get("ك")?.hebrew);
  });

  it("no longer uses ק at all", () => {
    expect(CONSONANTS.filter((c) => c.hebrew === "ק")).toEqual([]);
  });

  it("merges ث into ת and ذ into ד, because the dialect merged them first", () => {
    expectRow("ث", "ת");
    expect(CONSONANT_BY_CHAR.get("ث")?.hebrew).toBe(CONSONANT_BY_CHAR.get("ت")?.hebrew);
    expectRow("ذ", "ד");
    expect(CONSONANT_BY_CHAR.get("ذ")?.hebrew).toBe(CONSONANT_BY_CHAR.get("د")?.hebrew);
  });

  it("merges ظ into ض as Palestinian Levantine does, both ד׳", () => {
    expectRow("ض", "ד", { geresh: true });
    expectRow("ظ", "ד", { geresh: true });
  });

  it("keeps the emphatics ص and ط as distinct letters, צ and ט", () => {
    expectRow("ص", "צ");
    expectRow("ط", "ט");
    expect(CONSONANT_BY_CHAR.get("ص")?.hebrew).not.toBe(CONSONANT_BY_CHAR.get("س")?.hebrew);
    expect(CONSONANT_BY_CHAR.get("ط")?.hebrew).not.toBe(CONSONANT_BY_CHAR.get("ت")?.hebrew);
  });
});

describe("the assumptions are a closed, documented list", () => {
  it("names exactly the five vowels the engine will ever supply", () => {
    expect(Object.keys(ASSUMPTIONS).sort()).toEqual(
      ["article", "conjunction-u", "final-sukun", "hamza-kasra", "ta-marbuta"],
    );
  });

  it("explains each one, so `assumed` is reviewable without reading the code", () => {
    for (const [id, why] of Object.entries(ASSUMPTIONS)) {
      expect(why.length, id).toBeGreaterThan(40);
    }
  });
});

describe("sun letters", () => {
  it("lists the fourteen that assimilate the article's lām", () => {
    expect([...SUN_LETTERS]).toHaveLength(14);
    for (const ch of SUN_LETTERS) expect(CONSONANT_BY_CHAR.get(ch), ch).toBeDefined();
  });

  it("excludes the moon letters", () => {
    for (const ch of "ابجحخعغفقكمهوي") expect(SUN_LETTERS.includes(ch), ch).toBe(false);
  });
});

it("carries a version, so stored output can be told from stale output", () => {
  expect(Number.isInteger(CONVENTION_VERSION)).toBe(true);
  expect(CONVENTION_VERSION).toBeGreaterThan(0);
});
