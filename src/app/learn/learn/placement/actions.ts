"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentLearner, putWordStates, upsertLearner } from "@learn/lib/data";
import { starterList } from "@learn/lib/vocab";
import { KNOWN_THRESHOLD } from "@learn/lib/types";
import type { Learner, Lemma, NikudLevel, WordState } from "@learn/lib/types";
import { LEARNER_COOKIE, currentLearnerId, newLearnerId } from "@learn/lib/data";
import { estimateBoundary } from "./estimate";
import type { BandResult } from "./estimate";

export interface PlacementSubmission {
  /** Every band shown, with how many items were asked and claimed. */
  bands: BandResult[];
  /** The lemmas the learner ticked, exactly as shown. */
  claimed: Lemma[];
  nikudLevel: NikudLevel;
  helpLanguage: Learner["helpLanguage"];
}

const NIKUD: readonly NikudLevel[] = ["full", "partial", "none"];
const HELP: readonly Learner["helpLanguage"][] = ["en", "ar"];

/** Spread seeded words over two weeks so the first review is not a wall. */
const SPREAD_DAYS = 14;

function dueIn(days: number, now: Date): string {
  return new Date(now.getTime() + days * 86_400_000).toISOString();
}

/**
 * Writes the placement result and sends the learner to the shelf.
 *
 * Two kinds of word are seeded at `KNOWN_THRESHOLD`:
 *
 *  1. the lemmas the learner actually ticked, and
 *  2. every corpus lemma at or above the inferred frequency boundary.
 *
 * (2) is what makes the test worth taking: the architecture doc's numbers
 * assume a base of ~500 known words, and 40 ticked items can never produce
 * one. `KNOWN_THRESHOLD` is the *lowest* strength that counts as known, so a
 * word assumed wrongly is demoted by the first failed review rather than
 * sitting in the known set forever.
 */
export async function savePlacement(submission: PlacementSubmission): Promise<void> {
  const nikudLevel: NikudLevel = NIKUD.includes(submission.nikudLevel) ? submission.nikudLevel : "full";
  const helpLanguage = HELP.includes(submission.helpLanguage) ? submission.helpLanguage : "en";

  const boundary = estimateBoundary(submission.bands);
  const now = new Date();

  const existing = await getCurrentLearner();
  const id = existing?.id ?? (await currentLearnerId()) ?? newLearnerId();
  const learner: Learner = {
    id,
    nikudLevel,
    helpLanguage,
    // Placement measures which BOOKS are readable and has nothing to say about
    // which language the learner wants. /learn/language asks that, so the
    // answer is kept rather than overwritten with a guess; the fallbacks are
    // only for a learner who reached placement first.
    uiLanguage: existing?.uiLanguage ?? "he",
    learning: existing?.learning ?? "ar",
    createdAt: existing?.createdAt ?? now.toISOString(),
  };
  await upsertLearner(learner);

  const seeded = new Map<Lemma, WordState>();

  if (boundary > 0) {
    for (const entry of starterList()) {
      if (entry.rank > boundary) continue;
      seeded.set(entry.lemma, {
        lemma: entry.lemma,
        strength: KNOWN_THRESHOLD,
        dueAt: dueIn(1 + (entry.rank % SPREAD_DAYS), now),
        seenAt: now.toISOString(),
      });
    }
  }

  for (const lemma of submission.claimed) {
    if (typeof lemma !== "string" || lemma.length === 0 || lemma.length > 40) continue;
    if (seeded.has(lemma)) continue;
    seeded.set(lemma, {
      lemma,
      strength: KNOWN_THRESHOLD,
      dueAt: dueIn(1 + (seeded.size % SPREAD_DAYS), now),
      seenAt: now.toISOString(),
    });
  }

  await putWordStates(id, [...seeded.values()]);

  const jar = await cookies();
  jar.set(LEARNER_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  redirect("/learn/learn");
}
