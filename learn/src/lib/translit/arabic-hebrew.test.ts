/**
 * The engine's tests. The three gold-sample lines from docs/ARABIC-SPOKEN.md
 * are the fixture everything else is built around.
 *
 * NOTE ON READING THIS FILE: the Arabic fixtures carry tashkīl and the Hebrew
 * ones carry nikud — both are invisible combining marks. Do not retype a
 * fixture by hand; copy it. A lost mark turns a passing test into a test of
 * something else.
 */
import { describe, expect, it } from "vitest";

import {
  isVocalized,
  missingVowels,
  transliterateText,
  transliterateWord,
  withTranslit,
} from "./arabic-hebrew";

/**
 * The contract's gold sample. Column 1 is the Levantine rewrite WITH the
 * tashkīl the transliteration needs; column 2 is the contract's expected
 * Hebrew, character for character; column 3 is the rewrite exactly as the
 * contract prints it, which is only partly vocalized — see the refusal block
 * at the bottom of this file, and the module's report.
 */
const GOLD = [
  {
    page: 0,
    vocalized: "مِعْزَقْتُه كَانِتْ قْصِيرَة كْتِير",
    hebrew: "מִעְזַאְתֹה כַּאנֶת אְצִירַה כְּתִיר",
    asPrinted: "مِعْزَقْتُه كانِت قْصيرة كْتير",
  },
  {
    page: 1,
    vocalized: "وْبَابْ بَيْتُه كَانْ وَاطِي كْتِير",
    hebrew: "וּבַּאבּ בֵּיתֹה כַּאן וַאטִי כְּתִיר",
    asPrinted: "وْبابْ بيتُه كان واطي كْتير",
  },
  {
    page: 2,
    vocalized: "وْسْرِيرُه كَانْ قْصِير كْتِير",
    hebrew: "וּסְרִירֹה כַּאן אְצִיר כְּתִיר",
    asPrinted: "وْسْريرُه كان قْصير كْتير",
  },
];

describe("the gold sample", () => {
  for (const g of GOLD) {
    it(`page ${g.page} transliterates to the contract's line exactly`, () => {
      const r = transliterateText(g.vocalized);
      expect(r.status).toBe("ok");
      expect(r.text).toBe(g.hebrew);
    });

    it(`page ${g.page} keeps the nth Hebrew word on the nth Arabic word`, () => {
      const r = transliterateText(g.vocalized);
      const arabicWords = g.vocalized.split(" ");
      const hebrewWords = g.hebrew.split(" ");
      expect(r.words).toHaveLength(arabicWords.length);
      expect(r.words.map((w) => w.arabic)).toEqual(arabicWords);
      expect(r.words.map((w) => w.hebrew)).toEqual(hebrewWords);
    });

    it(`page ${g.page} gives the same line word by word as it does whole`, () => {
      const perWord = g.vocalized.split(" ").map((w) => transliterateWord(w).hebrew);
      expect(perWord.join(" ")).toBe(g.hebrew);
    });
  }

  it("emits NFC: letter, then vowel, then dagesh — the contract's own order", () => {
    for (const g of GOLD) {
      expect(transliterateText(g.vocalized).text).toBe(g.hebrew.normalize("NFC"));
    }
  });

  it("is deterministic and does not carry regex state between calls", () => {
    const line = GOLD[0].vocalized;
    const runs = [transliterateText(line), transliterateText(line), transliterateText(line)];
    for (const r of runs) expect(r.text).toBe(GOLD[0].hebrew);
    expect(transliterateWord("كْتِير").hebrew).toBe("כְּתִיר");
    expect(transliterateWord("كْتِير").hebrew).toBe("כְּתִיר");
  });
});

// --------------------------------------------------------------------------
// Every letter of the mapping table, in a real Levantine word
// --------------------------------------------------------------------------

/** [vocalized Arabic, expected Hebrew, the letters this row pins]. */
const LETTERS: readonly [string, string, string][] = [
  ["شَيْء", "שֵיא", "شء"],
  ["آخِر", "אַאחֶ׳ר", "آخ"],
  ["أَنَا", "אַנַא", "أ"],
  ["سُؤَال", "סֻאַאל", "ؤ"],
  ["إِجَا", "אִגַ׳א", "إج"],
  ["رَئِيس", "רַאִיס", "ئ"],
  ["كَانْ", "כַּאן", "كان"],
  ["بَابْ", "בַּאבּ", "ب"],
  ["قْصِيرَة", "אְצִירַה", "قصرة"],
  ["كْتِير", "כְּתִיר", "تي"],
  ["ثَلَاثَة", "תַלַאתַה", "ثل"],
  ["حَدّ", "חַדְד", "حد"],
  ["خَالِد", "חַ׳אלֶד", "خد"],
  ["دَرْب", "דַרְבּ", "در"],
  ["ذَهَب", "דַהַבּ", "ذه"],
  ["زَيْت", "זֵית", "ز"],
  ["سَلَامْ", "סַלַאם", "سم"],
  ["لَيْش", "לֵיש", "ش"],
  ["ضَهْر", "דַ׳הְר", "ض"],
  ["ظَهْر", "דַ׳הְר", "ظ"],
  ["وَاطِي", "וַאטִי", "وط"],
  ["مِعْزَقْتُه", "מִעְזַאְתֹה", "عه"],
  ["غَالِي", "עַ׳אלִי", "غ"],
  ["فِي", "פִי", "ف"],
  ["قَلْب", "אַלְבּ", "ق"],
  ["كَلْب", "כַּלְבּ", "ك"],
  ["عَلَى", "עַלַא", "ى"],
];

describe("every letter of the convention, in context", () => {
  for (const [arabic, hebrew] of LETTERS) {
    it(`${arabic} -> ${hebrew}`, () => {
      expect(transliterateWord(arabic).hebrew).toBe(hebrew);
    });
  }

  it("covers every row of the table between them", () => {
    const covered = new Set<string>();
    for (const [, , letters] of LETTERS) for (const ch of letters) covered.add(ch);
    const alphabet = "ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي";
    const uncovered = [...alphabet].filter((ch) => !covered.has(ch));
    expect(uncovered).toEqual([]);
  });
});

describe("word-final Hebrew forms", () => {
  it("uses the final form of the last letter, as the gold sample does for ن", () => {
    expect(transliterateWord("كَانْ").hebrew).toBe("כַּאן");
    expect(transliterateWord("سَلَامْ").hebrew).toBe("סַלַאם");
    expect(transliterateWord("عَارِف").hebrew).toBe("עַארֶף");
    expect(transliterateWord("خَلَصْ").hebrew).toBe("חַ׳לַץ");
  });

  it("keeps the dagesh on a final kāf: ךּ, not ך", () => {
    expect(transliterateWord("عِنْدِك").hebrew).toBe("עִנְדֶךּ");
  });

  it("leaves a medial letter medial when a mater follows it", () => {
    // بيتُه ends in a silent ה, so the ت before it must NOT take a final form.
    expect(transliterateWord("بَيْتُه").hebrew).toBe("בֵּיתֹה");
  });

  it("writes no sheva on a word-final vowelless letter", () => {
    // Hebrew orthography, and the gold sample: وْبابْ -> וּבַּאבּ, no sheva.
    expect(transliterateWord("بَابْ").hebrew).toBe("בַּאבּ");
  });
});

describe("long vowels and the diphthongs — the reason vowels cannot be guessed", () => {
  it("reads fatha + ي as tsere and kasra + ي as hiriq, from the same bare ي", () => {
    expect(transliterateWord("بَيْتُه").hebrew).toBe("בֵּיתֹה");
    expect(transliterateWord("كْتِير").hebrew).toBe("כְּתִיר");
  });

  it("reads fatha + و as holam male and damma + و as shuruk", () => {
    expect(transliterateWord("يَوْم").hebrew).toBe("יוֹם");
    expect(transliterateWord("مَكْتُوب").hebrew).toBe("מַכְּתוּבּ");
  });

  it("reads fatha + ا as patah + alef", () => {
    expect(transliterateWord("كَانْ").hebrew).toBe("כַּאן");
  });

  it("drops the silent alif of the ـوا ending", () => {
    expect(transliterateWord("قَالُوا").hebrew).toBe("אַאלוּ");
  });

  it("treats the dagger alif as a long ā", () => {
    expect(transliterateWord("هٰذَا").hebrew).toBe("הַאדַא");
  });

  it("treats ي and و as consonants when they carry a vowel of their own", () => {
    expect(transliterateWord("وَلَد").hebrew).toBe("וַלַד");
    expect(transliterateWord("دُنْيَا").hebrew).toBe("דֻנְיַא");
  });
});

describe("the 3ms suffix", () => {
  it("writes ـُه as holam + silent ה, which is Levantine -o, not MSA -u", () => {
    expect(transliterateWord("بَيْتُه").hebrew).toBe("בֵּיתֹה");
    expect(transliterateWord("مِعْزَقْتُه").hebrew).toBe("מִעְזַאְתֹה");
  });
});

describe("kasra in a word-final closed syllable", () => {
  it("is segol, as the gold sample's كانِت -> כַּאנֶת requires", () => {
    expect(transliterateWord("كَانِتْ").hebrew).toBe("כַּאנֶת");
    expect(transliterateWord("عِنْدِك").hebrew).toBe("עִנְדֶךּ");
  });

  it("is hiriq anywhere else, including a closed syllable that is not final", () => {
    expect(transliterateWord("مِعْزَقْتُه").hebrew).toBe("מִעְזַאְתֹה");
    expect(transliterateWord("بِنْت").hebrew).toBe("בִּנְת");
  });
});

describe("shadda", () => {
  it("doubles the letter rather than adding a dagesh, which is already taken", () => {
    expect(transliterateWord("مُعَلِّم").hebrew).toBe("מֻעַלְלֶם");
    expect(transliterateWord("شَبَّاكْ").hebrew).toBe("שַבְּבַּאךּ");
    expect(transliterateWord("سَيَّارَة").hebrew).toBe("סַיְיַארַה");
  });

  it("doubles a word-final geminate too, taking the final form on the second", () => {
    expect(transliterateWord("حَقّ").hebrew).toBe("חַאְא");
    expect(transliterateWord("أُمّ").hebrew).toBe("אֻמְם");
  });

  it("does not care which order shadda and the harakah were typed in", () => {
    const shaddaFirst = "مُعَلِّم";
    const vowelFirst = shaddaFirst.normalize("NFD");
    expect(transliterateWord(vowelFirst).hebrew).toBe(transliterateWord(shaddaFirst).hebrew);
  });
});

describe("the definite article and the sun letters", () => {
  it("writes אַלְ before a moon letter", () => {
    expect(transliterateWord("القَمَر").hebrew).toBe("אַלְאַמַר");
    expect(transliterateWord("الوَلَد").hebrew).toBe("אַלְוַלַד");
  });

  it("drops the lām and doubles a sun letter, marked with shadda or not", () => {
    expect(transliterateWord("الشَّمْس").hebrew).toBe("אַשְשַמְס");
    expect(transliterateWord("الشَمْس").hebrew).toBe("אַשְשַמְס");
    expect(transliterateWord("النَّاسْ").hebrew).toBe("אַנְנַאס");
  });

  it("reports the article as an assumption, because its points are never written", () => {
    expect(transliterateWord("القَمَر").assumed).toContain("article");
  });

  it("does not mistake إلى, ألف or الّذي for the article", () => {
    expect(transliterateWord("إِلَى").assumed).not.toContain("article");
    expect(transliterateWord("الَّذِي").assumed).not.toContain("article");
  });
});

describe("the conjunction", () => {
  it("writes وْ at the head of a word as וּ, as the gold sample does", () => {
    expect(transliterateWord("وْبَابْ").hebrew).toBe("וּבַּאבּ");
    expect(transliterateWord("و").hebrew).toBe("וּ");
  });

  it("leaves a vowelled و as the consonant ו", () => {
    expect(transliterateWord("وَلَد").hebrew).toBe("וַלַד");
  });
});

describe("tanwīn, which the rewrite is supposed to remove", () => {
  it("renders a surviving -an, written on the consonant or on the alif", () => {
    expect(transliterateWord("أَبَدًا").hebrew).toBe("אַבַּדַן");
    expect(transliterateWord("أَبَدَاً").hebrew).toBe("אַבַּדַן");
  });
});

describe("unvowelled input is refused, never guessed", () => {
  for (const g of GOLD) {
    it(`refuses the contract's own page ${g.page} line as printed`, () => {
      const r = transliterateText(g.asPrinted);
      expect(r.status).toBe("needs-vowels");
      expect(r.text).toBeNull();
    });

    it(`still aligns the words of page ${g.page} when it refuses`, () => {
      const r = transliterateText(g.asPrinted);
      expect(r.words.map((w) => w.arabic)).toEqual(g.asPrinted.split(" "));
    });
  }

  it("names the letters that block it", () => {
    const r = transliterateWord("كتير");
    expect(r.status).toBe("needs-vowels");
    expect(r.hebrew).toBeNull();
    expect(r.missing.map((m) => m.letter)).toEqual(["ك", "ت", "ي"]);
    expect(r.missing[0].name).toBe("kāf");
    expect(r.missing[0].letterIndex).toBe(0);
  });

  it("refuses a word whose only missing vowel is one letter", () => {
    // كانِت lacks the fatha on ك. One letter is enough to refuse.
    const r = transliterateWord("كانِت");
    expect(r.status).toBe("needs-vowels");
    expect(r.missing.map((m) => m.letter)).toEqual(["ك"]);
  });

  it("refuses the whole line when one word of it is under-vowelled", () => {
    const r = transliterateText("كَانْ كتير");
    expect(r.status).toBe("needs-vowels");
    expect(r.text).toBeNull();
    expect(r.words[0].hebrew).toBe("כַּאן");
    expect(r.words[1].hebrew).toBeNull();
  });

  it("reports missing vowels per word for review", () => {
    expect(missingVowels("كَانْ كتير")).toEqual([
      {
        word: "كتير",
        missing: [
          { letterIndex: 0, letter: "ك", name: "kāf" },
          { letterIndex: 1, letter: "ت", name: "tāʾ" },
          { letterIndex: 2, letter: "ي", name: "yāʾ" },
        ],
      },
    ]);
  });

  it("answers isVocalized honestly, which is not the same as 'has tashkīl'", () => {
    expect(isVocalized("كْتِير")).toBe(true);
    expect(isVocalized("كْتير")).toBe(false); // has a mark, still not readable
    expect(isVocalized("كتير")).toBe(false);
  });
});

describe("the five assumptions are reported, never silent", () => {
  it("reports a supplied fatha before ة", () => {
    expect(transliterateWord("قْصِيرَة").assumed).toEqual([]);
    const r = transliterateWord("قْصِيرة");
    expect(r.hebrew).toBe("אְצִירַה");
    expect(r.assumed).toContain("ta-marbuta");
  });

  it("reports the implicit sukun on a bare final consonant", () => {
    expect(transliterateWord("كَان").assumed).toContain("final-sukun");
    expect(transliterateWord("كَان").hebrew).toBe("כַּאן");
  });

  it("reports the kasra إ carries by definition", () => {
    const r = transliterateWord("إجَا");
    expect(r.hebrew).toBe("אִגַ׳א");
    expect(r.assumed).toContain("hamza-kasra");
  });

  it("collects the assumptions of a whole line, deduplicated", () => {
    const r = transliterateText(GOLD[1].vocalized);
    expect(r.assumed).toContain("conjunction-u");
    expect(new Set(r.assumed).size).toBe(r.assumed.length);
  });
});

describe("text handling around the words", () => {
  it("keeps spacing and converts Arabic punctuation", () => {
    const r = transliterateText("كَانْ، وَلَد؟");
    expect(r.text).toBe("כַּאן, וַלַד?");
  });

  it("keeps a full stop where it was", () => {
    expect(transliterateText("كَانْ وَلَد.").text).toBe("כַּאן וַלַד.");
  });

  it("ignores tatweel, which is decoration", () => {
    expect(transliterateWord("كْــتِير").hebrew).toBe("כְּתִיר");
  });

  it("handles an empty string and whitespace without inventing a word", () => {
    const empty = transliterateText("");
    expect(empty.status).toBe("ok");
    expect(empty.text).toBe("");
    expect(empty.words).toEqual([]);
    expect(transliterateText("   ").words).toEqual([]);
    expect(transliterateWord("").hebrew).toBe("");
  });

  it("passes non-Arabic characters through rather than dropping them", () => {
    expect(transliterateWord("7").hebrew).toBe("7");
  });

  it("stamps the convention version on the result", () => {
    expect(transliterateText("كَانْ").convention).toBe(2);
  });
});

// --------------------------------------------------------------------------
// Checked against the one genuinely colloquial book in the corpus
// --------------------------------------------------------------------------

/**
 * `hershele-vehashabbat-hareeva` is the only corpus book whose Arabic is real
 * spoken Levantine, and it has narration and word timings on all ten pages.
 * Its text carries almost no tashkīl, so this module refuses it as it stands
 * — these are its own words with the tashkīl a Levantine speaker would read
 * into them, which is the check the scheme can actually be held to.
 *
 * The divergences this sample exposes are listed in the module report, not
 * papered over here: ج read as [dʒ] where the recording says [ʒ], and the
 * article as [a] where it says [i]. ق is no longer among them — since the
 * owner's decision it is א, and these words now read the way the narration
 * says them.
 */
const LEVANTINE_FROM_AUDIO: readonly [string, string][] = [
  ["شُو", "שוּ"],
  ["مِتْل", "מִתְל"],
  ["يَلَّا", "יַלְלַא"],
  ["إِيدُه", "אִידֹה"],
  ["مَرْتُه", "מַרְתֹה"],
  ["كُلُّه", "כֻּלְלֹה"],
  ["عِنَّا", "עִנְנַא"],
  ["بِدِّي", "בִּדְדִי"],
  ["طَنْجَرَة", "טַנְגַ׳רַה"],
  ["رَيْب", "רֵיבּ"],
  ["شُكْرًا", "שֻכְּרַן"],
  ["غَمَّض", "עַ׳מְמַד׳"],
  ["حَدّ", "חַדְד"],
  ["اللِي", "אַלְלִי"],
  ["عَالْبَيْت", "עַאלְבֵּית"],
  // ق words from the same book: with א these read as the narration says them.
  ["قِلِّي", "אִלְלִי"],
  ["بِتْقَرْقِر", "בִּתְאַרְאֶר"],
  ["عَالْقَلْب", "עַאלְאַלְבּ"],
];

describe("real colloquial Levantine, vocalized", () => {
  for (const [arabic, hebrew] of LEVANTINE_FROM_AUDIO) {
    it(`${arabic} -> ${hebrew}`, () => {
      expect(transliterateWord(arabic).hebrew).toBe(hebrew);
    });
  }

  it("refuses a 3ms suffix whose vowel is missing rather than writing a bare ה", () => {
    // تِمّه, "his mouth": without the damma the -o is gone and תִמְמה is not a
    // word. The suffix vowel IS the word, so this is a refusal.
    const r = transliterateWord("تِمّه");
    expect(r.status).toBe("needs-vowels");
    expect(r.hebrew).toBeNull();
  });

  it("refuses a fused proclitic article whose lām is unpointed", () => {
    // عالبيت, "to the house": the article rule only fires word-initially, so a
    // fused ع+ال needs the sukun written. Flagged to the rewrite pipeline.
    expect(transliterateWord("عَالبَيْت").status).toBe("needs-vowels");
  });
});

describe("what ق -> א costs a reader, named rather than hidden", () => {
  it("writes a VOWELLESS ق as a sheva'd alef, a shape Hebrew does not have", () => {
    // The harmful cases. A Hebrew reader has no rule for אְ and will either
    // insert a vowel or skip the letter; see convention.ts item 6.
    expect(transliterateWord("قْصِيرَة").hebrew).toBe("אְצִירַה");
    expect(transliterateWord("مِعْزَقْتُه").hebrew).toBe("מִעְזַאְתֹה");
    expect(transliterateWord("حَقّ").hebrew).toBe("חַאְא");
  });

  it("cannot tell a consonantal alef from the long-ā mater beside it", () => {
    // بَاقْ "remaining": nothing on the page says which alef is the consonant.
    expect(transliterateWord("بَاقْ").hebrew).toBe("בַּאא");
  });

  it("reads a VOWELLED ق correctly, which is the ordinary case", () => {
    expect(transliterateWord("قَالُوا").hebrew).toBe("אַאלוּ");
    expect(transliterateWord("قَلْب").hebrew).toBe("אַלְבּ");
    expect(transliterateWord("قِلِّي").hebrew).toBe("אִלְלִי");
  });

  it("never emits ק, which the convention no longer uses", () => {
    const outputs = [
      ...GOLD.map((g) => transliterateText(g.vocalized).text ?? ""),
      ...LETTERS.map(([arabic]) => transliterateWord(arabic).hebrew ?? ""),
      ...LEVANTINE_FROM_AUDIO.map(([arabic]) => transliterateWord(arabic).hebrew ?? ""),
    ];
    for (const out of outputs) expect(out.includes("ק")).toBe(false);
  });
});

describe("withTranslit, the contract slot", () => {
  it("fills PageText.translit when the text can be transliterated", () => {
    const filled = withTranslit({ text: GOLD[0].vocalized, audio: "a.mp3" });
    expect(filled.translit).toBe(GOLD[0].hebrew);
    expect(filled.text).toBe(GOLD[0].vocalized);
    expect(filled.audio).toBe("a.mp3");
  });

  it("leaves the variety untouched when it cannot, rather than storing a stub", () => {
    const variety = { text: GOLD[0].asPrinted };
    const same = withTranslit(variety);
    expect(same.translit).toBe(undefined);
    expect(same).toEqual(variety);
  });
});
