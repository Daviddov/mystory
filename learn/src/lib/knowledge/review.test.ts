import { describe, expect, it } from "vitest";
import { KNOWN_THRESHOLD, type Lemma, type WordState } from "@learn/lib/types";
import { LADDER_DAYS, MAX_STRENGTH, MIN_STRENGTH, RELAPSE_MINUTES, due, review } from "./review";
import { knownLemmas } from "./coverage";

const NOW = new Date("2026-03-01T09:00:00.000Z");
const MS_PER_DAY = 86_400_000;

function state(lemma: Lemma, strength: number, dueAt = "2026-03-01T09:00:00.000Z"): WordState {
  return { lemma, strength, dueAt, seenAt: "2026-02-01T09:00:00.000Z" };
}

function plusDays(from: Date, days: number): string {
  return new Date(from.getTime() + days * MS_PER_DAY).toISOString();
}

describe("the interval ladder", () => {
  it("has one rung per strength the database allows (0..9)", () => {
    // supabase/migrations/0001_learn.sql: check (strength between 0 and 9)
    expect(LADDER_DAYS).toHaveLength(10);
    expect(MIN_STRENGTH).toBe(0);
    expect(MAX_STRENGTH).toBe(9);
  });

  it("expands: every rung above the first is longer than the one before it", () => {
    for (let i = 1; i < LADDER_DAYS.length; i += 1) {
      expect(LADDER_DAYS[i]).toBeGreaterThan(LADDER_DAYS[i - 1]);
    }
  });

  it("never re-asks a correctly recalled word inside the same session", () => {
    // The first rung above a correct answer is a whole day, deliberately:
    // spacing pays off on delayed recall, so same-session re-asking is exactly
    // the thing this scheduler refuses to do.
    for (let strength = 1; strength < LADDER_DAYS.length; strength += 1) {
      expect(LADDER_DAYS[strength]).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("review — a correct recall", () => {
  it("raises strength by one", () => {
    expect(review(state("שמש", 0), true, NOW).strength).toBe(1);
    expect(review(state("שמש", 3), true, NOW).strength).toBe(4);
  });

  it("pushes dueAt out to the rung of the new strength", () => {
    expect(review(state("שמש", 0), true, NOW).dueAt).toBe(plusDays(NOW, LADDER_DAYS[1]));
    expect(review(state("שמש", 1), true, NOW).dueAt).toBe(plusDays(NOW, LADDER_DAYS[2]));
    expect(review(state("שמש", 4), true, NOW).dueAt).toBe(plusDays(NOW, LADDER_DAYS[5]));
  });

  it("expands the interval on every successive success, each one after its interval elapsed", () => {
    let current = state("שמש", 0);
    const gaps: number[] = [];
    // The clock moves to each due date before the next answer. Answering at a
    // fixed NOW would be the same sitting nine times over, which no longer
    // ladders -- that is what the massed-practice tests below cover.
    let clock = NOW;

    for (let i = 0; i < 9; i += 1) {
      const next = review(current, true, clock);
      gaps.push(Date.parse(next.dueAt) - clock.getTime());
      current = next;
      clock = new Date(Date.parse(next.dueAt));
    }

    expect(current.strength).toBe(MAX_STRENGTH);
    for (let i = 1; i < gaps.length; i += 1) {
      expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
    }
  });

  it("clamps strength at the database ceiling and keeps the top interval", () => {
    const top = review(state("שמש", MAX_STRENGTH), true, NOW);

    expect(top.strength).toBe(MAX_STRENGTH);
    expect(top.dueAt).toBe(plusDays(NOW, LADDER_DAYS[MAX_STRENGTH]));
  });

  it("carries a word over the known threshold on the second success, a day later", () => {
    const once = review(state("שמש", 0), true, NOW);
    const twice = review(once, true, new Date(Date.parse(once.dueAt)));

    expect(knownLemmas([once]).has("שמש")).toBe(false);
    expect(twice.strength).toBe(KNOWN_THRESHOLD);
    expect(knownLemmas([twice]).has("שמש")).toBe(true);
  });
});

describe("review — a miss", () => {
  it("drops the word below the known threshold, whatever it was", () => {
    for (const strength of [2, 3, 5, 9]) {
      const missed = review(state("שמש", strength), false, NOW);

      expect(missed.strength).toBeLessThan(KNOWN_THRESHOLD);
      expect(missed.strength).toBe(1);
      expect(knownLemmas([missed]).has("שמש")).toBe(false);
    }
  });

  it("never raises strength — a word never met stays never met", () => {
    expect(review(state("שמש", 0), false, NOW).strength).toBe(0);
    expect(review(state("שמש", 1), false, NOW).strength).toBe(1);
  });

  it("brings dueAt close, but not to the very next card", () => {
    const missed = review(state("שמש", 5), false, NOW);
    const gapMinutes = (Date.parse(missed.dueAt) - NOW.getTime()) / 60_000;

    expect(gapMinutes).toBe(RELAPSE_MINUTES);
    expect(gapMinutes).toBeGreaterThan(0);
    expect(gapMinutes).toBeLessThan(60);
  });

  it("costs a strong word the coverage it was contributing", () => {
    const solid = state("שמש", 7);
    expect(knownLemmas([solid]).has("שמש")).toBe(true);
    expect(knownLemmas([review(solid, false, NOW)]).has("שמש")).toBe(false);
  });
});

describe("review — purity and bookkeeping", () => {
  it("returns a new object and leaves the input untouched", () => {
    const before = state("שמש", 3, "2026-03-05T00:00:00.000Z");
    const snapshot = { ...before };

    const after = review(before, true, NOW);

    expect(after).not.toBe(before);
    expect(before).toEqual(snapshot);
  });

  it("stamps seenAt with now and keeps the lemma", () => {
    const after = review(state("כדור", 2), true, NOW);

    expect(after.lemma).toBe("כדור");
    expect(after.seenAt).toBe(NOW.toISOString());
  });

  it("emits ISO timestamps the learner_words columns accept", () => {
    const after = review(state("כדור", 2), true, NOW);

    expect(after.dueAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(after.seenAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it("pulls an out-of-range strength back into 0..9", () => {
    expect(review(state("שמש", 99), true, NOW).strength).toBe(MAX_STRENGTH);
    expect(review(state("שמש", -5), true, NOW).strength).toBe(1);
    expect(review(state("שמש", -5), false, NOW).strength).toBe(MIN_STRENGTH);
    expect(review(state("שמש", Number.NaN), true, NOW).strength).toBe(1);
  });

  it("defaults now to the current time", () => {
    const start = Date.now();
    const after = review(state("שמש", 0), false);

    expect(Date.parse(after.seenAt)).toBeGreaterThanOrEqual(start);
    expect(Date.parse(after.seenAt)).toBeLessThanOrEqual(Date.now());
  });
});

describe("due", () => {
  it("returns the states due at now, soonest first", () => {
    const states = [
      state("later", 3, "2026-03-10T09:00:00.000Z"),
      state("overdue", 3, "2026-02-01T09:00:00.000Z"),
      state("yesterday", 3, "2026-02-28T09:00:00.000Z"),
      state("exactly-now", 3, NOW.toISOString()),
    ];

    expect(due(states, NOW).map((s) => s.lemma)).toEqual(["overdue", "yesterday", "exactly-now"]);
  });

  it("includes a word due exactly at now", () => {
    expect(due([state("a", 3, NOW.toISOString())], NOW)).toHaveLength(1);
  });

  it("breaks ties by lemma so the queue is deterministic", () => {
    const same = "2026-02-01T09:00:00.000Z";
    const states = [state("גלגל", 3, same), state("אבא", 3, same), state("בית", 3, same)];

    expect(due(states, NOW).map((s) => s.lemma)).toEqual(["אבא", "בית", "גלגל"]);
  });

  it("is empty when nothing is due, and for no states at all", () => {
    expect(due([state("later", 3, "2027-01-01T00:00:00.000Z")], NOW)).toEqual([]);
    expect(due([], NOW)).toEqual([]);
  });

  it("leaves out a state whose dueAt does not parse", () => {
    const states = [state("broken", 3, "not a date"), state("fine", 3, "2026-02-01T09:00:00.000Z")];

    expect(due(states, NOW).map((s) => s.lemma)).toEqual(["fine"]);
  });

  it("does not reorder the caller's array", () => {
    const states = [state("later", 3, "2026-03-10T09:00:00.000Z"), state("overdue", 3, "2026-02-01T09:00:00.000Z")];
    const order = states.map((s) => s.lemma);

    due(states, NOW);

    expect(states.map((s) => s.lemma)).toEqual(order);
  });

  it("surfaces a missed word in the same session and a recalled one not at all", () => {
    const missed = review(state("שמש", 4), false, NOW);
    const recalled = review(state("כדור", 4), true, NOW);
    const laterToday = new Date(NOW.getTime() + 30 * 60_000);

    expect(due([missed, recalled], laterToday).map((s) => s.lemma)).toEqual(["שמש"]);
  });

  it("defaults now to the current time", () => {
    const past = state("past", 3, new Date(Date.now() - 1000).toISOString());
    const future = state("future", 3, new Date(Date.now() + 600_000).toISOString());

    expect(due([past, future]).map((s) => s.lemma)).toEqual(["past"]);
  });
});

describe("review -- massed practice does not ladder", () => {
  // A lesson puts the same eight words through several exercises in one
  // sitting. Each correct answer used to be a rung, so a word could reach
  // strength 5 in ten minutes and be recorded as known for a year.
  it("does not raise strength when the word is not due yet", () => {
    const tomorrow = plusDays(NOW, 1);
    const again = review(state("שמש", 3, tomorrow), true, NOW);

    expect(again.strength).toBe(3);
  });

  it("leaves the schedule alone, so the interval is not restarted either", () => {
    const tomorrow = plusDays(NOW, 1);
    const again = review(state("שמש", 3, tomorrow), true, NOW);

    expect(again.dueAt).toBe(tomorrow);
  });

  it("still records that the learner saw it", () => {
    const again = review(state("שמש", 3, plusDays(NOW, 1)), true, NOW);

    expect(again.seenAt).toBe(NOW.toISOString());
  });

  it("cannot be climbed by answering the same word repeatedly in one sitting", () => {
    let current = state("שמש", 0);
    for (let i = 0; i < 6; i += 1) current = review(current, true, NOW);

    // One rung for the answer that was due; nothing for the five after it.
    expect(current.strength).toBe(1);
  });

  it("grades a miss whether or not the word was due", () => {
    const notDue = review(state("שמש", 5, plusDays(NOW, 30)), false, NOW);

    expect(notDue.strength).toBeLessThan(KNOWN_THRESHOLD);
    expect(knownLemmas([notDue]).has("שמש")).toBe(false);
  });

  it("advances a word whose dueAt is corrupt, so the row repairs itself", () => {
    const broken = review(state("שמש", 2, "not a timestamp"), true, NOW);

    expect(broken.strength).toBe(3);
    expect(broken.dueAt).toBe(plusDays(NOW, LADDER_DAYS[3]));
  });
});
