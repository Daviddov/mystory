/**
 * The book's versions in other languages (see saveLanguageVersion in src/lib/studio/service.ts).
 *
 *   PUT    { language, title, summary?, pages: [{ text, audio? }] }  one entry per page of the book; `audio` is a
 *          media path returned by POST .../media (kind "audio"). Adds or replaces that language. -> { book }
 *   DELETE { language }                                               removes that language and its narration. -> { book }
 */
import { z } from "zod";
import { jsonOk } from "@/lib/api";
import { readJson, studioApiError, studioContext } from "@/lib/studio/http";
import { removeLanguageVersion, saveLanguageVersion } from "@/lib/studio/service";
import { VersionPayloadSchema } from "@/lib/studio/shared";
import { BookLanguageSchema } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await params;
    const ctx = await studioContext(request, { mutating: true });
    const payload = VersionPayloadSchema.parse(await readJson(request));
    return jsonOk({ book: await saveLanguageVersion(ctx, id, payload) });
  } catch (err) {
    return studioApiError(err);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await params;
    const ctx = await studioContext(request, { mutating: true });
    const { language } = z.strictObject({ language: BookLanguageSchema }).parse(await readJson(request));
    return jsonOk({ book: await removeLanguageVersion(ctx, id, language) });
  } catch (err) {
    return studioApiError(err);
  }
}
