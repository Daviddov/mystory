/**
 * POST /api/say  { word }  ->  { url, start?, end? }
 *
 * The audio of ONE word, for a tap in the reading view.
 *
 * HEBREW, ARABIC OR ENGLISH, decided by the script the word is written in:
 * the dictionary reads the language off the word, because the three scripts
 * this product teaches do not overlap and the client has no reason to know.
 *
 * The dictionary answers in one of two shapes and this route passes both
 * through unchanged:
 *  1. A span of real narration from somewhere in the library — `start` and
 *    `end` into a page's own recording. Hebrew only, free, and the voice the
 *    learner already knows. The client seeks and stops at the end.
 *  2. A clip that is the whole word, with no span. Everything generated:
 *    the Hebrew tail, and all of Arabic and English.
 *
 * A word in neither still gets 501 and the reader shows its "could not be
 * played" state, which is the honest outcome. What is left in that tail is now
 * a word the narration run has not reached, not a whole language.
 *
 * The client sends the word with its reading marks or without; the dictionary
 * strips them either way.
 */
import { NextResponse } from "next/server";
import { withBasePath } from "@learn/lib/base-path";
import { pronunciationOf } from "@learn/lib/pronounce";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Long enough for any Hebrew word, short enough that nothing else fits. */
const MAX_WORD_LENGTH = 40;

export async function POST(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "expected JSON" }, { status: 400 });
  }

  const word = (body as { word?: unknown } | null)?.word;
  if (typeof word !== "string" || word.length === 0 || word.length > MAX_WORD_LENGTH) {
    return NextResponse.json({ error: "word must be a short string" }, { status: 400 });
  }

  const clip = pronunciationOf(word);
  if (clip) {
    return NextResponse.json(
      { url: withBasePath(clip.path), start: clip.start, end: clip.end },
      {
        headers: {
          // The dictionary only changes when the corpus is rebuilt, so this is
          // safe to hold for a long time and is why a tap costs nothing twice.
          "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
        },
      },
    );
  }

  // The remaining tail is narrated in batches rather than on demand: see
  // scripts/narration/plan.ts. A word is generated once, ever, and lands in
  // the dictionary above, so nothing is synthesized inside a request and there
  // is no vendor in the serving path at all.
  return NextResponse.json(
    { error: "no recording for this word yet" },
    { status: 501, headers: { "Cache-Control": "no-store" } },
  );
}
