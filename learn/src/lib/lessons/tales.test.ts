import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TALES, taleAudio, taleCover, talePicture } from "./tales";

const PUBLIC = join(__dirname, "../../../../public");

describe("tale pictures", () => {
  it("names a cover and one picture per page", () => {
    const tale = TALES[0];
    expect(taleCover(tale)).toBe(`/learn/tales/${tale.id}/cover.webp`);
    expect(talePicture(tale, 0)).toBe(`/learn/tales/${tale.id}/page-01.webp`);
    expect(talePicture(tale, tale.pages.length)).toBeUndefined();
    expect(talePicture({ ...tale, pictures: undefined }, 0)).toBeUndefined();
  });

  it("has every picture it names on disk", () => {
    for (const tale of TALES.filter((t) => t.pictures)) {
      const urls = [taleCover(tale), ...tale.pages.map((_, i) => talePicture(tale, i))];
      for (const url of urls) expect(existsSync(join(PUBLIC, url!)), url).toBe(true);
    }
  });

  it("has every recording it names on disk", () => {
    for (const tale of TALES.filter((t) => t.narrated)) {
      for (const [i] of tale.pages.entries()) expect(existsSync(join(PUBLIC, taleAudio(tale, i)!)), tale.id).toBe(true);
    }
    expect(taleAudio({ ...TALES[0], narrated: undefined }, 0)).toBeUndefined();
  });
});
