/**
 * The alphabet is a FIXED INVENTORY, which is what makes it testable: there is
 * no judgement in "28 letters, each with four positional forms, six of which
 * do not join to the left", so every one of those claims is pinned here and a
 * hand-edit that breaks one fails this file.
 *
 * The tests that matter most are the ones about the Hebrew column. It is not
 * this module's decision — `src/lib/translit/convention.ts` owns it, including
 * the owner's ق → א and the mergers of ث ذ ض ظ — so these assertions check
 * AGREEMENT, letter for letter, and they are written to fail if the lessons
 * ever grow a competing table of their own.
 *
 * NOTE ON READING THIS FILE: the Arabic letters and the Hebrew letters with
 * their dagesh and geresh are combining sequences. Do not retype a fixture by
 * hand; copy it, or the marks will be lost and the test will start asserting
 * something else.
 */
import { describe, expect, it } from "vitest";

import { rulesFor } from "@learn/lib/lang";
import { CONSONANT_BY_CHAR, DAGESH, GERESH } from "@learn/lib/translit/convention";

import {
  ALPHABET,
  ALPHABET_SIZE,
  ALPHABET_STAGES,
  FAMILIES,
  LETTER_BY_CHAR,
  NON_JOINING,
  NON_JOINING_LETTERS,
  OFF_ALPHABET,
  STAGE_COUNT,
  hebrewFor,
  letterFor,
  lettersOf,
  stageById,
} from "./index";
import { POSITIONS, ZWJ, withoutJoiners } from "./forms";
import { LETTER_SHAPES } from "./letters";
import { MIN_LETTER_OPTIONS, checkFor, positionFor } from "./questions";

/** The 28, in the standard order, as one string. Copied, never retyped. */
const ALPHABET_STRING = "ابتثجحخدذرزسشصضطظعغفقكلمنهوي";

describe("the inventory", () => {
  it("has the 28 letters of the alphabet, each exactly once", () => {
    const chars = [...ALPHABET_STRING];
    expect(chars).toHaveLength(ALPHABET_SIZE);
    expect(ALPHABET.map((letter) => letter.arabic)).toEqual(chars);
    expect(new Set(ALPHABET.map((letter) => letter.arabic)).size).toBe(ALPHABET_SIZE);
    expect(LETTER_BY_CHAR.size).toBe(ALPHABET_SIZE);
  });

  it("numbers them 1..28 in that order, with no gap", () => {
    expect(ALPHABET.map((letter) => letter.order)).toEqual(
      Array.from({ length: ALPHABET_SIZE }, (_, index) => index + 1),
    );
  });

  it("is every letter of the Arabic script and nothing else", () => {
    // Asked of the language registry's own word pattern, so no letter range
    // is written in this project's test either.
    const word = new RegExp(rulesFor("ar").word.source, "u");
    for (const letter of ALPHABET) {
      expect(word.test(letter.arabic), letter.arabic).toBe(true);
      expect([...letter.arabic], letter.arabic).toHaveLength(1);
    }
  });

  it("teaches no hamza seat, no tāʾ marbūṭa and no alif maqṣūra as a letter", () => {
    for (const spelling of OFF_ALPHABET) {
      expect(letterFor(spelling), spelling).toBeUndefined();
    }
    expect(OFF_ALPHABET).toHaveLength(8);
  });
});

describe("the four positional forms", () => {
  it("gives every letter all four, and every one of them is that letter", () => {
    for (const letter of ALPHABET) {
      const forms = letter.forms;
      expect(Object.keys(forms).sort()).toEqual([...POSITIONS].sort());
      for (const position of POSITIONS) {
        const form = forms[position];
        expect(form, `${letter.arabic} ${position}`).toBeTruthy();
        // The form IS the letter plus joiners: nothing else, and nothing from
        // the presentation-forms block.
        expect(withoutJoiners(form), `${letter.arabic} ${position}`).toBe(letter.arabic);
      }
    }
  });

  it("puts the joiner on the side being joined, and only there", () => {
    for (const letter of ALPHABET) {
      expect(letter.forms.isolated).toBe(letter.arabic);
      expect(letter.forms.initial).toBe(letter.arabic + ZWJ);
      expect(letter.forms.medial).toBe(ZWJ + letter.arabic + ZWJ);
      expect(letter.forms.final).toBe(ZWJ + letter.arabic);
    }
  });

  it("counts four shapes for a joining letter and two for a non-joining one", () => {
    for (const letter of ALPHABET) {
      expect(letter.shapes, letter.arabic).toBe(letter.joinsLeft ? 4 : 2);
    }
  });
});

describe("the letters that do not join to the left", () => {
  it("is exactly ا د ذ ر ز و", () => {
    expect([...NON_JOINING]).toEqual([...NON_JOINING_LETTERS]);
    expect(NON_JOINING.size).toBe(6);
  });

  it("agrees with every row's own joinsLeft", () => {
    for (const letter of ALPHABET) {
      expect(NON_JOINING.has(letter.arabic), letter.arabic).toBe(!letter.joinsLeft);
    }
  });

  it("asks a non-joining letter about a shape it actually has", () => {
    for (const letter of ALPHABET) {
      if (letter.joinsLeft) continue;
      for (let index = 0; index < POSITIONS.length; index += 1) {
        const position = positionFor(letter, index);
        expect(position === "initial" || position === "medial", letter.arabic).toBe(false);
      }
    }
  });
});

describe("the dots", () => {
  it("has a position exactly when there is a dot to position", () => {
    for (const letter of ALPHABET) {
      const { count, position } = letter.dots;
      expect(count, letter.arabic).toBeGreaterThanOrEqual(0);
      expect(count, letter.arabic).toBeLessThanOrEqual(3);
      expect(position === null, letter.arabic).toBe(count === 0);
    }
  });

  it("tells every member of a shape family apart by its dots alone", () => {
    for (const family of FAMILIES) {
      const letters = lettersOf(family.letters);
      const patterns = letters.map((letter) => `${letter.dots.count}:${letter.dots.position}`);
      expect(new Set(patterns).size, family.id).toBe(letters.length);
    }
  });
});

describe("the Hebrew column comes from convention.ts", () => {
  it("is the convention's base letter with its dagesh and its geresh, for all 28", () => {
    for (const letter of ALPHABET) {
      const mapping = CONSONANT_BY_CHAR.get(letter.arabic);
      expect(mapping, `convention has no row for ${letter.arabic}`).toBeDefined();
      if (!mapping) continue;
      expect(letter.hebrew, letter.arabic).toBe(hebrewFor(mapping));
      expect(letter.hebrew, letter.arabic).toBe(
        mapping.hebrew + (mapping.dagesh ? DAGESH : "") + (mapping.geresh ? GERESH : ""),
      );
      expect(letter.name, letter.arabic).toBe(mapping.name);
      expect(letter.levantine, letter.arabic).toBe(mapping.levantine);
      expect(letter.conventionNote, letter.arabic).toBe(mapping.note);
    }
  });

  it("never invents one: a letter the convention does not carry is null", () => {
    // Every row of the alphabet is in the convention today, which is what the
    // test above asserts. This one pins the SHAPE of the alternative, so a
    // future gap is a visible null rather than an empty string on a card.
    for (const letter of ALPHABET) {
      const known = CONSONANT_BY_CHAR.has(letter.arabic);
      expect(letter.hebrew === null, letter.arabic).toBe(!known);
      expect(letter.name === null, letter.arabic).toBe(!known);
    }
  });

  it("agrees with the convention's contested decisions, letter for letter", () => {
    // Copied from convention.ts, which is the only place these are decided.
    // ق is א by the owner's decision, and ث ذ ض ظ are merged into the letters
    // the dialect actually says.
    const pinned: Record<string, string> = {
      ا: "א",
      ب: "בּ",
      ت: "ת",
      ث: "ת",
      ج: "ג׳",
      ح: "ח",
      خ: "ח׳",
      د: "ד",
      ذ: "ד",
      ر: "ר",
      ز: "ז",
      س: "ס",
      ش: "ש",
      ص: "צ",
      ض: "ד׳",
      ط: "ט",
      ظ: "ד׳",
      ع: "ע",
      غ: "ע׳",
      ف: "פ",
      ق: "א",
      ك: "כּ",
      ل: "ל",
      م: "מ",
      ن: "נ",
      ه: "ה",
      و: "ו",
      ي: "י",
    };
    for (const letter of ALPHABET) {
      expect(letter.hebrew, letter.arabic).toBe(pinned[letter.arabic]);
    }
    expect(Object.keys(pinned)).toHaveLength(ALPHABET_SIZE);
  });

  it("emits no ק, which the convention says is now a bug", () => {
    for (const letter of ALPHABET) {
      expect(letter.hebrew?.includes("ק"), letter.arabic).not.toBe(true);
    }
  });

  it("merges exactly the letters the dialect merges, and no others", () => {
    const byHebrew = new Map<string, string[]>();
    for (const letter of ALPHABET) {
      if (letter.hebrew === null) continue;
      const seen = byHebrew.get(letter.hebrew) ?? [];
      seen.push(letter.arabic);
      byHebrew.set(letter.hebrew, seen);
    }
    const shared = [...byHebrew.entries()]
      .filter(([, letters]) => letters.length > 1)
      .map(([hebrew, letters]) => `${hebrew}=${letters.join("")}`)
      .sort();
    expect(shared).toEqual(["א=اق", "ד=دذ", "ד׳=ضظ", "ת=تث"].sort());
  });
});

describe("the notes", () => {
  it("are one line, in Hebrew, and only where the letter needs one", () => {
    const hebrew = new RegExp(rulesFor("he").word.source, "u");
    for (const letter of ALPHABET) {
      if (letter.note === undefined) continue;
      expect(letter.note.includes("\n"), letter.arabic).toBe(false);
      expect(letter.note.length, letter.arabic).toBeLessThanOrEqual(200);
      expect(hebrew.test(letter.note), letter.arabic).toBe(true);
    }
    // Not every letter has one, and a module that gave all 28 a note would be
    // padding rather than teaching.
    expect(ALPHABET.filter((letter) => letter.note !== undefined).length).toBeLessThan(
      ALPHABET_SIZE,
    );
  });

  it("gives a note to every letter whose shape is another letter's", () => {
    for (const family of FAMILIES) {
      if (family.letters.length < 2) continue;
      expect(family.note, family.id).toBeTruthy();
      for (const letter of lettersOf(family.letters)) {
        expect(letter.note, `${letter.arabic} shares a skeleton and says nothing`).toBeTruthy();
      }
    }
  });
});

describe("the shape families", () => {
  it("claims every letter exactly once", () => {
    const claimed = FAMILIES.flatMap((family) => family.letters);
    expect(claimed.slice().sort()).toEqual([...ALPHABET_STRING].sort());
  });

  it("agrees with each letter's own family", () => {
    for (const family of FAMILIES) {
      for (const arabic of family.letters) {
        expect(letterFor(arabic)?.family, arabic).toBe(family.id);
      }
    }
  });

  it("has the nine multi-member families the script is taught by", () => {
    const multi = FAMILIES.filter((family) => family.letters.length > 1).map((family) =>
      family.letters.join(""),
    );
    expect(multi).toEqual(["بتث", "جحخ", "دذ", "رز", "سش", "صض", "طظ", "عغ", "فق"]);
  });
});

describe("the six stages", () => {
  it("is six of them", () => {
    expect(STAGE_COUNT).toBe(6);
    expect(ALPHABET_STAGES).toHaveLength(6);
    expect(ALPHABET_STAGES.map((stage) => stage.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(ALPHABET_STAGES.map((stage) => stage.id)).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  it("teaches all 28 letters between them, each one once", () => {
    const taught = ALPHABET_STAGES.flatMap((stage) => [...stage.letters]);
    expect(taught).toHaveLength(ALPHABET_SIZE);
    expect(taught.slice().sort()).toEqual([...ALPHABET_STRING].sort());
  });

  it("never splits a shape family across two stages", () => {
    const families = ALPHABET_STAGES.flatMap((stage) => [...stage.families]);
    expect(new Set(families).size).toBe(families.length);
    expect(new Set(families).size).toBe(FAMILIES.length);
    for (const stage of ALPHABET_STAGES) {
      for (const familyId of stage.families) {
        const family = FAMILIES.find((candidate) => candidate.id === familyId);
        expect(family, familyId).toBeDefined();
        for (const arabic of family?.letters ?? []) {
          expect(stage.letters, `${arabic} is not in the stage that teaches its family`).toContain(
            arabic,
          );
        }
      }
    }
  });

  it("is four to six letters a stage", () => {
    for (const stage of ALPHABET_STAGES) {
      expect(stage.letters.length, stage.id).toBeGreaterThanOrEqual(4);
      expect(stage.letters.length, stage.id).toBeLessThanOrEqual(6);
    }
  });

  it("is found by its id, and nothing else is", () => {
    expect(stageById("1")?.number).toBe(1);
    expect(stageById("6")?.number).toBe(6);
    expect(stageById("7")).toBeUndefined();
    expect(stageById("")).toBeUndefined();
  });

  it("lists its letters in alphabet order", () => {
    for (const stage of ALPHABET_STAGES) {
      const orders = lettersOf(stage.letters).map((letter) => letter.order);
      expect(orders, stage.id).toEqual([...orders].sort((a, b) => a - b));
    }
  });
});

describe("the recognition check", () => {
  it("asks something in every stage, and only about that stage's letters", () => {
    for (const stage of ALPHABET_STAGES) {
      const questions = checkFor(stage);
      expect(questions.length, stage.id).toBeGreaterThanOrEqual(stage.letters.length);
      for (const question of questions) {
        expect(stage.letters, `${question.id} is about a letter from elsewhere`).toContain(
          question.letter.arabic,
        );
      }
    }
  });

  it("has exactly one right answer in every question, and it is one of the options", () => {
    for (const stage of ALPHABET_STAGES) {
      for (const question of checkFor(stage)) {
        const right = question.options.filter((option) => option.correct);
        expect(right, question.id).toHaveLength(1);
        expect(right[0].id, question.id).toBe(question.answerId);
        expect(new Set(question.options.map((option) => option.id)).size, question.id).toBe(
          question.options.length,
        );
      }
    }
  });

  it("offers a real choice: three or more for a letter, two or more for the dots", () => {
    for (const stage of ALPHABET_STAGES) {
      for (const question of checkFor(stage)) {
        const floor = question.kind === "which-letter" ? MIN_LETTER_OPTIONS : 2;
        expect(question.options.length, question.id).toBeGreaterThanOrEqual(floor);
        expect(question.options.length, question.id).toBeLessThanOrEqual(4);
      }
    }
  });

  it("never offers the same text twice, so a right answer cannot look wrong", () => {
    for (const stage of ALPHABET_STAGES) {
      for (const question of checkFor(stage)) {
        const texts = question.options.map((option) => option.text);
        expect(new Set(texts).size, question.id).toBe(texts.length);
      }
    }
  });

  it("asks which letter this is with the letter itself as the prompt", () => {
    for (const stage of ALPHABET_STAGES) {
      for (const question of checkFor(stage)) {
        if (question.kind !== "which-letter") continue;
        expect(question.position, question.id).toBeDefined();
        expect(withoutJoiners(question.prompt), question.id).toBe(question.letter.arabic);
        expect(question.options.every((option) => option.text.includes(ZWJ))).toBe(false);
      }
    }
  });

  it("asks about a dot pattern only where the dots are the whole difference", () => {
    for (const stage of ALPHABET_STAGES) {
      for (const question of checkFor(stage)) {
        if (question.kind !== "which-dots") continue;
        expect(question.dots, question.id).toEqual(question.letter.dots);
        const families = new Set(
          question.options.map((option) => letterFor(withoutJoiners(option.text))?.family),
        );
        expect(families.size, `${question.id} mixes shape families`).toBe(1);
      }
    }
  });

  it("is the same questions, in the same order, every time it is built", () => {
    for (const stage of ALPHABET_STAGES) {
      const once = checkFor(stage);
      const twice = checkFor(stage);
      expect(twice.map((question) => question.id)).toEqual(once.map((question) => question.id));
      expect(twice.map((question) => question.options.map((option) => option.id))).toEqual(
        once.map((question) => question.options.map((option) => option.id)),
      );
    }
  });
});

describe("the rows the derived table is built from", () => {
  it("is one row per letter, with no duplicate and no stray", () => {
    expect(LETTER_SHAPES).toHaveLength(ALPHABET_SIZE);
    expect(new Set(LETTER_SHAPES.map((shape) => shape.arabic)).size).toBe(ALPHABET_SIZE);
  });
});
