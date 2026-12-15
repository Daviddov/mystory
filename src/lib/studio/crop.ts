/**
 * Cuts part of a picture that is already stored for a book (a page picture or
 * the cover) and stores the part as a new file. The original file is kept, so
 * the book is not changed: the editor puts the returned path in the page or
 * the cover and saves, exactly as after an upload.
 */
import "server-only";
import sharp from "sharp";
import { z } from "zod";
import { bookMediaPrefix, isValidMediaPath } from "../media/url";
import { IMAGE_MAX_BYTES } from "./shared";
import { loadEditableBook, StudioError, storeUpload, type StoredUpload, type StudioContext } from "./service";

/** The part to keep, as fractions (0..1) of the picture's width and height. */
export const CropBoxSchema = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().gt(0).max(1),
  height: z.number().gt(0).max(1),
});
export type CropBox = z.infer<typeof CropBoxSchema>;

/** Below this many pixels on a side the result is not worth a picture. */
const MIN_EDGE = 16;

/** Pixel rectangle of `box` inside a `width` x `height` picture, clamped to the picture. */
export function cropRect(box: CropBox, width: number, height: number) {
  const left = Math.min(width - 1, Math.max(0, Math.round(box.x * width)));
  const top = Math.min(height - 1, Math.max(0, Math.round(box.y * height)));
  const right = Math.min(width, Math.max(left + 1, Math.round((box.x + box.width) * width)));
  const bottom = Math.min(height, Math.max(top + 1, Math.round((box.y + box.height) * height)));
  return { left, top, width: right - left, height: bottom - top };
}

export async function cropBookImage(
  ctx: StudioContext,
  id: string,
  kind: "image" | "cover",
  path: string,
  box: CropBox,
): Promise<StoredUpload> {
  if (!isValidMediaPath(path)) throw new StudioError(400, "נתיב התמונה לא תקין");
  const book = await loadEditableBook(ctx, id);
  // Only this book's own pictures: its folder, or a picture its saved pages or cover point to.
  const ownFolder = path.startsWith(`${bookMediaPrefix(book.id)}/`);
  const referenced = book.coverImage === path || book.pages.some((page) => page.image === path);
  if (!ownFolder && !referenced) throw new StudioError(400, "התמונה לא נמצאה בספר הזה");

  const source = await ctx.media.get(path);
  if (!source) throw new StudioError(400, "התמונה לא נמצאה");

  let image = sharp(source.bytes, { failOn: "none" }).rotate();
  let meta: { width: number; height: number };
  try {
    const { info } = await image.clone().toBuffer({ resolveWithObject: true });
    meta = { width: info.width, height: info.height };
  } catch {
    throw new StudioError(415, "אי אפשר לקרוא את התמונה הזאת");
  }
  const rect = cropRect(box, meta.width, meta.height);
  if (rect.width < MIN_EDGE || rect.height < MIN_EDGE) throw new StudioError(400, "האזור שנבחר קטן מדי");

  image = image.extract(rect);
  let bytes = new Uint8Array(await image.clone().png().toBuffer());
  if (bytes.byteLength > IMAGE_MAX_BYTES) bytes = new Uint8Array(await image.jpeg({ quality: 92 }).toBuffer());
  return storeUpload(ctx, id, kind, bytes);
}
