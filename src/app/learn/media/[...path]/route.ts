/**
 * GET /media/<media path> — the illustrations and narration of published books.
 *
 * mystory stores media as PATHS and keeps its storage private (R2, or
 * Supabase Storage before that), so a path cannot be handed to a browser. This
 * route turns one into a short-lived signed URL from mystory's media store and
 * redirects to it.
 *
 * It is deliberately a fraction of mystory's equivalent: a learner only ever
 * sees published books, so there are no share tokens, no private media and no
 * owner preview here. Anything that is not a published book's file is a 404,
 * which also keeps the route from revealing which ids exist.
 *
 * COST. The redirect carries `s-maxage`, so Vercel's CDN answers it without
 * running this function again, and the signed URL it points at is fetched
 * straight from storage. The per-file work therefore happens about once per
 * cache period, not once per view — which is the whole reason this is a
 * redirect and not a proxy that streams bytes through a function.
 */
import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@learn/lib/data/supabase";
import { bookIdOfMediaPath, isValidMediaPath } from "@learn/lib/media/path";
import { getMediaStore } from "@/lib/media";

/** How long a signed URL stays valid. */
const SIGNED_SECONDS = 60 * 60;
/** How long the CDN may reuse the redirect. Well inside SIGNED_SECONDS. */
const REDIRECT_MAX_AGE = 5 * 60;

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function notFound(): NextResponse {
  return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

/**
 * The storage this route signs URLs against is not configured or not usable.
 *
 * Deliberately NOT a 404: 404 says this file does not exist, which is a claim
 * about the corpus, and the truth is that we cannot ask. `getSupabaseAdmin()`
 * used to throw here instead, which Next turned into a 500 with a stack — on
 * an <img> that meant a broken picture and a server error per illustration on
 * the page.
 */
function unavailable(): NextResponse {
  return new NextResponse("Media storage is not available", {
    status: 503,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const { path: segments } = await context.params;
  const path = (segments ?? []).join("/");
  if (!isValidMediaPath(path)) return notFound();

  const bookId = bookIdOfMediaPath(path);
  if (!bookId) return notFound();

  if (!isSupabaseConfigured()) return unavailable();

  let db;
  try {
    db = getSupabaseAdmin();
  } catch (error) {
    console.error("[media] storage is not configured", error);
    return unavailable();
  }

  // Primary-key lookup, and the redirect above it is CDN-cached, so this runs
  // about once per file per cache period.
  try {
    const { data: book, error: bookError } = await db
      .from("books")
      .select("id")
      .eq("id", bookId)
      .eq("status", "published")
      .maybeSingle();
    if (bookError || !book) return notFound();

    const store = await getMediaStore();
    const signedUrl = store.signedUrl ? await store.signedUrl(path, SIGNED_SECONDS) : null;
    if (!signedUrl) return notFound();

    return NextResponse.redirect(signedUrl, {
      status: 307,
      headers: {
        // Private to nobody: a published book's media is public, so the CDN may
        // hold the redirect. It must expire well before the signature does.
        "Cache-Control": `public, max-age=60, s-maxage=${REDIRECT_MAX_AGE}, stale-while-revalidate=60`,
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (error) {
    console.error("[media] could not reach storage", error);
    return unavailable();
  }
}
