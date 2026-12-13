import { describe, expect, it } from "vitest";
import {
  AUDIO_BUCKET,
  FILE_BUCKET,
  IMAGE_BUCKET,
  bookIdOfMediaPath,
  bucketForPath,
  isValidMediaPath,
} from "./path";
import { mediaUrl } from "./url";

describe("isValidMediaPath", () => {
  it("accepts a real mystory path", () => {
    expect(isValidMediaPath("books/bookdash-a-tiny-seed/page-01.webp")).toBe(true);
  });
  it("needs at least two segments, so a bare file name is not a media path", () => {
    expect(isValidMediaPath("cover.webp")).toBe(false);
  });
  it("refuses traversal, absolute paths and empty segments", () => {
    expect(isValidMediaPath("books/../../etc/passwd")).toBe(false);
    expect(isValidMediaPath("/books/x/a.webp")).toBe(false);
    expect(isValidMediaPath("books//a.webp")).toBe(false);
  });
  it("refuses the empty string and anything absurdly long", () => {
    expect(isValidMediaPath("")).toBe(false);
    expect(isValidMediaPath("books/x/" + "a".repeat(400) + ".webp")).toBe(false);
  });
});

describe("bucketForPath", () => {
  it("routes by extension, the way mystory does", () => {
    expect(bucketForPath("books/x/page-01.webp")).toBe(IMAGE_BUCKET);
    expect(bucketForPath("books/x/narration-01-d4c7eb8dac.mp3")).toBe(AUDIO_BUCKET);
    expect(bucketForPath("books/x/package.zip")).toBe(FILE_BUCKET);
  });
  it("is case-insensitive about the extension", () => {
    expect(bucketForPath("books/x/COVER.WEBP")).toBe(IMAGE_BUCKET);
  });
});

describe("bookIdOfMediaPath", () => {
  it("reads the owning book out of the path", () => {
    expect(bookIdOfMediaPath("books/bookdash-a-tiny-seed/cover.webp")).toBe("bookdash-a-tiny-seed");
  });
  it("returns undefined for anything not under books/", () => {
    expect(bookIdOfMediaPath("avatars/u1/face.webp")).toBeUndefined();
  });
});

describe("mediaUrl", () => {
  it("turns a stored path into a route this app serves", () => {
    expect(mediaUrl("books/x/page-01.webp")).toBe("/learn/media/books/x/page-01.webp");
  });
  it("returns undefined rather than a broken src", () => {
    // An <img src=""> refetches the current document in some browsers.
    expect(mediaUrl("")).toBeUndefined();
    expect(mediaUrl(undefined)).toBeUndefined();
    expect(mediaUrl("books/../secret.webp")).toBeUndefined();
  });
});
