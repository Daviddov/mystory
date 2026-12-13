import { describe, expect, it } from "vitest";

import { scriptOf } from "./index";

/**
 * `scriptOf` exists for one job: labelling the corpus's own `imageAlt` with
 * the language it is actually written in. Many descriptions on this library
 * are English prose on a Hebrew book, and an image marked `lang="he"` makes a
 * screen reader read English words with Hebrew phonics.
 *
 * It answers WHICH OF THE REGISTRY'S SCRIPTS, and these tests say so: it is
 * not a language detector and must not be used as one.
 */
describe("scriptOf", () => {
  it("names the script of a description written in it", () => {
    expect(scriptOf("Cat, Dog, and Elephant wave.")).toBe("en");
    expect(scriptOf("ציור של ילד בגינה")).toBe("he");
    expect(scriptOf("ولد في الحديقة")).toBe("ar");
  });

  it("goes by which script carries the text, not by the first word", () => {
    // A Hebrew sentence with one English word in it is still Hebrew.
    expect(scriptOf("ציור של ילד עם כובע Dad")).toBe("he");
  });

  it("answers nothing when there is no script to go on", () => {
    expect(scriptOf("")).toBeUndefined();
    expect(scriptOf("   ")).toBeUndefined();
    expect(scriptOf("12 — 34 … !")).toBeUndefined();
  });
});
