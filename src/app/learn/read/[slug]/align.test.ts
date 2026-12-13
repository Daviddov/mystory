import { describe, expect, it } from "vitest";
import { alignSentence } from "./align";

const words = (s: string) => s.split(/\s+/).filter((w) => /[ء-ي]/.test(w));

describe("alignSentence", () => {
  it("pairs Arabic words with the Hebrew words they translate", () => {
    const ar = words("استيقظ دودو في الصباح والشمس لم تشرق بعد");
    const got = alignSentence(
      ar,
      "דודו קם בבוקר, והשמש עוד לא זרחה.",
      "ar",
      "דּוּדוּ קָם בַּבֹּקֶר, וְהַשֶּׁמֶשׁ עוֹד לֹא זָרְחָה.",
    );
    const byWord = Object.fromEntries(ar.map((w, i) => [w, got[i]?.hebrew]));
    expect(byWord["دودو"]).toBe("דּוּדוּ");
    expect(byWord["الصباح"]).toBe("בַּבֹּקֶר");
    expect(byWord["لم"]).toBe("לֹא");
    // A preposition is never given a word by position.
    expect(byWord["في"]).toBeUndefined();
  });

  it("matches a name by its letters", () => {
    const got = alignSentence(["نظرت", "تمار", "إلى", "الكرسي"], "תמר הסתכלה על הכיסא.", "ar");
    expect(got[1]?.hebrew).toBe("תמר");
    expect(got[1]?.guess).toBeUndefined();
  });

  it("returns nothing for an empty Hebrew side", () => {
    expect(alignSentence(["في"], "", "ar")).toEqual([undefined]);
  });
});
