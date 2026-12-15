/**
 * POST /api/studio/books/<id>/crop
 *
 *   { kind: "image" | "cover", path: string, box: { x, y, width, height } }
 *
 * Cuts the part `box` (fractions 0..1 of the picture) out of a picture already
 * stored for the book and stores it as a new file. Returns the upload result
 * ({ path, url, ... }); the editor puts the path in the page or the cover and
 * saves. The original file is not changed.
 */
import { z } from "zod";
import { jsonOk } from "@/lib/api";
import { CropBoxSchema, cropBookImage } from "@/lib/studio/crop";
import { readJson, studioApiError, studioContext } from "@/lib/studio/http";

export const dynamic = "force-dynamic";

const BodySchema = z.strictObject({
  kind: z.enum(["image", "cover"]),
  path: z.string().min(1).max(300),
  box: CropBoxSchema,
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await params;
    const ctx = await studioContext(request, { mutating: true });
    const body = BodySchema.parse(await readJson(request));
    const stored = await cropBookImage(ctx, id, body.kind, body.path, body.box);
    return jsonOk(stored, { status: 201 });
  } catch (err) {
    return studioApiError(err);
  }
}
