/**
 * The language to speak to whoever is making this request, for the pieces that
 * render BEFORE any screen has loaded a learner: the document shell and the
 * four layouts under it.
 *
 * WHY IT IS SEPARATE FROM `getCurrentLearner`. A layout cannot redirect and
 * must not fail: if `<html>` throws, the learner gets the global error boundary
 * instead of the screen that would have told them what was wrong. So this reads
 * the learner the normal way and, when that read fails for any reason — no
 * database, a revoked key, a cookie pointing at a row that is gone — it falls
 * back to `DEFAULT_UI_LANGUAGE` and logs the reason on the server.
 *
 * The fallback decides a DIRECTION and four navigation words, never content: no
 * screen shows a learner anything about their languages on the strength of it,
 * and the page inside still loads the learner itself and reports honestly if it
 * cannot. That is the one thing that makes a silent fallback acceptable here.
 */
import "server-only";
import { getCurrentLearner } from "@learn/lib/data";
import { isLanguageCode, type LanguageCode } from "@learn/lib/lang";
import { DEFAULT_UI_LANGUAGE } from "@learn/components/lesson/labels";

export async function uiLanguage(): Promise<LanguageCode> {
  try {
    const learner = await getCurrentLearner();
    if (learner && isLanguageCode(learner.uiLanguage)) return learner.uiLanguage;
  } catch (error) {
    console.error("[ui-language] could not read the learner; using the default", error);
  }
  return DEFAULT_UI_LANGUAGE;
}
