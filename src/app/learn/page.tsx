/**
 * `/` — the front door, which did not exist.
 *
 * Every route in this app lived under /learn, /lesson, /read or /games, so
 * `npm run dev` opened on a 404 and the first thing the owner saw was
 * `not-found`. One screen is enough to fix that, and it should not be a
 * marketing page: send a visitor with no learner to the language chooser, and
 * a learner to their lessons.
 *
 * READS THE COOKIE, so it is per-request by construction and sets no
 * `force-dynamic` — `src/lib/data/session.ts` says why that would be
 * redundant and less honest. Nothing public and cacheable is rendered here;
 * the page has no body at all.
 */
import { redirect } from "next/navigation";
import { getCurrentLearner } from "@learn/lib/data";
import { LESSON_ROOT } from "@learn/components/lesson/routes";

export default async function HomePage() {
  const learner = await getCurrentLearner();
  redirect(learner ? LESSON_ROOT : "/learn/learn/language");
}
