/**
 * Who the learner making this request is.
 *
 * This lives here, not in a feature folder, because two modules need it: the
 * reading view and the learn screens each grew their own copy of this cookie
 * logic, and they agreed on the cookie name by luck rather than by design. Two
 * names would mean /learn and /read disagreeing about who is reading.
 *
 * Reading a cookie makes every caller per-request. That is why no page under
 * /learn or /read sets `dynamic = "force-dynamic"` — it would be redundant,
 * and it would hide the fact from whoever reads the route next.
 */
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import type { Learner } from "@learn/lib/types";
import { getLearner } from "./learner";

export const LEARNER_COOKIE = "mystory_learner";

/** Matches the `id` check constraint in supabase/migrations/0001_learn.sql. */
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** The id in the request's cookie, or null before the learner has placed. */
export async function currentLearnerId(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(LEARNER_COOKIE)?.value;
  return raw && ID_RE.test(raw) ? raw : null;
}

/** A fresh id for a learner who has just finished placement. */
export function newLearnerId(): string {
  return crypto.randomUUID();
}

/**
 * The learner making this request, or null when there is no usable one — no
 * cookie, or a cookie pointing at a row that is gone. Callers redirect to
 * the language chooser on null.
 *
 * REQUEST-SCOPED CACHE, for the same reason `listBooks` has one. Two things
 * now ask who the learner is on a single render: the document shell, which
 * needs the interface language for `<html lang/dir>`, and the screen itself.
 * React's `cache` makes that one query per request rather than two — it is
 * per-request memoization, not caching across requests, so a learner who
 * changes their language still sees it on the very next render.
 */
export const getCurrentLearner = cache(async (): Promise<Learner | null> => {
  const id = await currentLearnerId();
  return id ? getLearner(id) : null;
});
