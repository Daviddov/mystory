/**
 * Spaced review.
 *
 * WHY SPACING EXISTS, AND WHY IT WILL LOOK USELESS IF MEASURED WRONG
 * ------------------------------------------------------------------
 * Spacing out the repetitions of a word costs you performance *now* and buys
 * retention *later*. Massed practice — asking the same word three times in one
 * sitting — produces better answers inside that sitting, which is exactly why
 * it is so tempting to build. The advantage of spacing only appears on a
 * delayed test, days or weeks out, and it grows with the delay.
 *
 * The consequence for this codebase is concrete: any dashboard, A/B test or
 * "accuracy" metric that scores a learner on the session they are currently in
 * will rank this scheduler BELOW simply re-asking the word immediately. If
 * someone measures same-session performance and concludes spacing does not
 * work, the measurement is wrong, not the scheduler. The only honest check is
 * recall of a word the learner has not seen for at least one full interval —
 * i.e. compare `strength` reached over weeks, never answers within an hour.
 *
 * Two things follow for anyone editing this file:
 *   1. Do not shorten the ladder to make the review queue feel busier. A quiet
 *      queue is the scheduler working.
 *   2. Do not re-ask a word in the same session after a correct answer. The
 *      first rung above a correct recall is one DAY, deliberately.
 *
 * This is a Leitner-style ladder, not SM-2: no ease factors, no per-word
 * half-life estimation, no SRS library. The whole schedule is the array below,
 * which means it can be read, argued with and unit-tested, and the learner's
 * row in `learner_words` stays two small integers plus two timestamps.
 */
import { KNOWN_THRESHOLD, type Lemma, type WordState } from "@learn/lib/types";

/**
 * Days until the next review, indexed by the word's NEW strength.
 *
 * 0, 1, 3, 7, 16, 35, 75, 160, 340, 365
 *
 * Each rung is roughly 2.2x the one before it — expanding intervals of about
 * this shape are what the distributed-practice work keeps landing on, and the
 * exact numbers matter far less than the fact that they grow. Read it as:
 * tomorrow, later this week, next week, in a fortnight-ish, next month, next
 * term, then twice a year.
 *
 * Two deliberate irregularities:
 *   - Index 0 is 0 days (due immediately). Strength 0 means "never met", so
 *     the word should surface at the first opportunity. A correct answer never
 *     lands here; it exists so the array covers the whole 0..9 range.
 *   - Index 9 is flattened to 365 instead of ~750. Past a year, re-testing a
 *     word a child has recalled nine times running tells us nothing we can
 *     act on, and a 2-year interval is indistinguishable from dropping the
 *     word — if we are going to keep it, keep it at an annual check.
 *
 * The array has exactly 10 entries because the database constrains strength to
 * 0..9 (`check (strength between 0 and 9)` in 0001_learn.sql). Every reachable
 * strength therefore has its own rung and no index is ever clamped.
 */
export const LADDER_DAYS: readonly number[] = [0, 1, 3, 7, 16, 35, 75, 160, 340, 365];

/** Lowest strength the database accepts. */
export const MIN_STRENGTH = 0;
/** Highest strength the database accepts (`check (strength between 0 and 9)`). */
export const MAX_STRENGTH = LADDER_DAYS.length - 1;

/**
 * Where a missed word lands: strength 1, "met in text but could not recall".
 *
 * A miss does not step down one rung, it drops the word below
 * KNOWN_THRESHOLD outright, because `strength >= KNOWN_THRESHOLD` is what
 * `coverageOf` treats as known. A word the learner cannot produce must not
 * keep inflating a book's coverage — coverage is the number every
 * recommendation keys off, so it has to tell the truth. Strength 0 is not used
 * for a miss: 0 means "never met", and the learner has just met it.
 */
const MISS_STRENGTH = Math.min(1, KNOWN_THRESHOLD - 1);

/**
 * Minutes until a missed word comes back. Short enough to re-appear in the
 * same session, long enough that it is not the very next card — re-asking
 * instantly tests short-term memory and nothing else.
 */
export const RELAPSE_MINUTES = 10;

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

function clampStrength(strength: number): number {
  if (!Number.isFinite(strength)) return MIN_STRENGTH;
  return Math.min(Math.max(Math.trunc(strength), MIN_STRENGTH), MAX_STRENGTH);
}

/**
 * Whether a correct answer may move this word up a rung.
 *
 * Only a word that had come due again. The whole claim of an expanding
 * ladder is that each rung was earned after its interval elapsed, so a
 * correct answer inside the current interval is evidence of nothing but
 * short-term memory — the word is still sitting in it.
 *
 * An unparseable `dueAt` counts as ready. It is a data bug, and laddering
 * writes a well-formed `dueAt`, so letting it through repairs the row; the
 * alternative strands the word at its current strength forever. It cannot be
 * used to cram, because the next answer is measured against the repaired
 * timestamp.
 */
function readyToAdvance(state: WordState, at: number): boolean {
  const dueAtMs = Date.parse(state.dueAt);
  return !Number.isFinite(dueAtMs) || at >= dueAtMs;
}

/**
 * New state after the learner met or answered a lemma. Pure; returns a copy.
 *
 * A correct answer does one of two things. If the word had come due, it moves
 * up a rung and the next interval is set from the new strength. If it had not,
 * the answer is recorded as an exposure: `seenAt` moves, `strength` and
 * `dueAt` do not.
 *
 * That distinction is what keeps this a spaced scheduler rather than a counter
 * of answers. A lesson can put the same eight words through several exercises
 * in one sitting, and without this a word would climb five rungs in ten
 * minutes and be recorded as known for a year. Massed practice feels like
 * progress and does not produce durable recall; worse here, `strength` is what
 * `coverageOf` reads to decide which books a learner can handle, so an
 * inflated strength does not merely flatter the learner, it misroutes every
 * recommendation that follows.
 *
 * A miss is handled whenever it happens, due or not: failing to recall a word
 * is information about the word at any moment, and pretending otherwise would
 * keep a word the learner has just failed above the known threshold.
 */
export function review(state: WordState, correct: boolean, now: Date = new Date()): WordState {
  const current = clampStrength(state.strength);
  const at = now.getTime();
  const seenAt = new Date(at).toISOString();

  if (!correct) {
    return {
      lemma: state.lemma,
      strength: Math.min(current, MISS_STRENGTH),
      dueAt: new Date(at + RELAPSE_MINUTES * MS_PER_MINUTE).toISOString(),
      seenAt,
    };
  }

  if (!readyToAdvance(state, at)) {
    return { lemma: state.lemma, strength: current, dueAt: state.dueAt, seenAt };
  }

  const strength = Math.min(current + 1, MAX_STRENGTH);

  return {
    lemma: state.lemma,
    strength,
    dueAt: new Date(at + LADDER_DAYS[strength] * MS_PER_DAY).toISOString(),
    seenAt,
  };
}

/**
 * The lemmas due for review at `now`, soonest first.
 *
 * Ties are broken by lemma so the queue is deterministic. A state whose
 * `dueAt` does not parse is left out rather than surfaced: an unparseable
 * timestamp is a data bug, and NaN in the comparator would scramble the order
 * of every other word in the queue.
 */
export function due(states: WordState[], now: Date = new Date()): WordState[] {
  const at = now.getTime();

  const ready = states.filter((state) => {
    const dueTime = Date.parse(state.dueAt);
    return Number.isFinite(dueTime) && dueTime <= at;
  });

  ready.sort((a, b) => {
    const diff = Date.parse(a.dueAt) - Date.parse(b.dueAt);
    if (diff !== 0) return diff;
    return compareLemma(a.lemma, b.lemma);
  });

  return ready;
}

function compareLemma(a: Lemma, b: Lemma): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
