import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTempData, type TempData } from "@/test/temp-data";
import { pageVersion, type User } from "@/lib/types";
import {
  createStudioBook,
  removeLanguageVersion,
  saveBookPages,
  saveLanguageVersion,
  storeUpload,
  StudioError,
  type StudioContext,
} from "./service";
import { VersionPayloadSchema } from "./shared";

const owner: User = { id: "u_owner", name: "דנה", role: "parent" };

function mp3(): Uint8Array {
  const bytes = new Uint8Array(64);
  bytes.set([0x49, 0x44, 0x33]);
  return bytes;
}

describe("language versions", () => {
  let data: TempData;
  let ctx: StudioContext;
  let id: string;

  beforeEach(async () => {
    data = await createTempData();
    ctx = { repo: data.repo, media: data.media, user: owner };
    const book = await createStudioBook(ctx, { title: "הספר שלי" });
    id = book.id;
    await saveBookPages(ctx, id, { pages: [{ text: "עמוד אחד" }, { text: "עמוד שניים" }] });
  });
  afterEach(async () => {
    await data.cleanup();
  });

  it("stores text and narration per page and keeps the Hebrew", async () => {
    const audio = (await storeUpload(ctx, id, "audio", mp3())).path;
    const book = await saveLanguageVersion(ctx, id, {
      language: "ar",
      title: "كتابي",
      pages: [{ text: "  صفحة   واحدة \n\n", audio }, { text: "صفحة اثنتين", audio: undefined }],
    });
    expect(book.translation).toMatchObject({ language: "ar", title: "كتابي" });
    expect(book.pages.map((p) => p.text)).toEqual(["עמוד אחד", "עמוד שניים"]);
    expect(pageVersion(book, book.pages[0], "ar")).toMatchObject({ text: "صفحة واحدة", audio, audioSource: "recorded" });
    expect(pageVersion(book, book.pages[1], "ar")).toEqual({ text: "صفحة اثنتين" });
  });

  it("puts a second language in the extra slot and removes the first one without losing the second", async () => {
    await saveLanguageVersion(ctx, id, { language: "ar", title: "كتابي", pages: [{ text: "أ", audio: undefined }, { text: "ب", audio: undefined }] });
    const both = await saveLanguageVersion(ctx, id, { language: "en", title: "My book", pages: [{ text: "one", audio: undefined }, { text: "two", audio: undefined }] });
    expect(both.translation?.language).toBe("ar");
    expect(both.extraTranslations?.map((v) => v.language)).toEqual(["en"]);

    const onlyEnglish = await removeLanguageVersion(ctx, id, "ar");
    expect(onlyEnglish.translation).toMatchObject({ language: "en", title: "My book" });
    expect(onlyEnglish.extraTranslations ?? []).toEqual([]);
    expect(pageVersion(onlyEnglish, onlyEnglish.pages[1], "en")).toEqual({ text: "two" });
    expect(pageVersion(onlyEnglish, onlyEnglish.pages[1], "ar")).toBeUndefined();
  });

  it("drops a page's version when its text is emptied, and deletes the removed narration file", async () => {
    const audio = (await storeUpload(ctx, id, "audio", mp3())).path;
    await saveLanguageVersion(ctx, id, { language: "ar", title: "كتابي", pages: [{ text: "أ", audio }, { text: "ب", audio: undefined }] });
    const after = await saveLanguageVersion(ctx, id, { language: "ar", title: "كتابي", pages: [{ text: "", audio: undefined }, { text: "ب", audio: undefined }] });
    expect(pageVersion(after, after.pages[0], "ar")).toBeUndefined();
    expect(await data.media.get(audio)).toBeNull();
  });

  it("refuses the book's own language, a wrong page count, empty text and another book's file", async () => {
    await expect(saveLanguageVersion(ctx, id, { language: "he", title: "x", pages: [{ text: "a", audio: undefined }, { text: "b", audio: undefined }] })).rejects.toBeInstanceOf(StudioError);
    await expect(saveLanguageVersion(ctx, id, { language: "ar", title: "x", pages: [{ text: "a", audio: undefined }] })).rejects.toBeInstanceOf(StudioError);
    await expect(saveLanguageVersion(ctx, id, { language: "ar", title: "x", pages: [{ text: " ", audio: undefined }, { text: "", audio: undefined }] })).rejects.toBeInstanceOf(StudioError);
    await expect(
      saveLanguageVersion(ctx, id, { language: "ar", title: "x", pages: [{ text: "a", audio: "books/other/rec-1.mp3" }, { text: "b", audio: undefined }] }),
    ).rejects.toBeInstanceOf(StudioError);
    await expect(removeLanguageVersion(ctx, id, "en")).rejects.toBeInstanceOf(StudioError);
  });

  it("validates the payload", () => {
    expect(VersionPayloadSchema.safeParse({ language: "xx", title: "a", pages: [{ text: "a" }] }).success).toBe(false);
    expect(VersionPayloadSchema.safeParse({ language: "ar", title: " ", pages: [{ text: "a" }] }).success).toBe(false);
    expect(VersionPayloadSchema.safeParse({ language: "ar", title: "a", pages: [{ text: "a", audio: "" }] }).success).toBe(true);
  });
});
