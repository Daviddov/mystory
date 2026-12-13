import { describe, expect, it } from "vitest";

import {
  IDLE_RECORDER,
  canOfferRecording,
  reasonForError,
  reduceRecorder,
  troubleOf,
} from "./recorder";
import type { RecorderEvent, RecorderState, RecorderStatus } from "./recorder";

/**
 * The browser APIs are not tested here and are not faked: a test that asserts a
 * stub `MediaRecorder` was constructed proves the stub works. What is tested is
 * the order things can arrive in, because that is what a learner feels — a
 * denial landing after they walked away, a stop arriving for a word they have
 * left, a retake that must not leave two clips in memory.
 */

/** Runs a sequence from idle, which is how the component drives the machine. */
function run(...events: readonly RecorderEvent[]): RecorderState {
  return events.reduce(reduceRecorder, IDLE_RECORDER);
}

const RECORDING = run({ type: "ask" }, { type: "granted" });
const WITH_CLIP = run({ type: "ask" }, { type: "granted" }, { type: "stopped", clipUrl: "blob:one" });

const ALL_STATUSES: readonly RecorderStatus[] = [
  "idle",
  "asking",
  "recording",
  "clip",
  "denied",
  "unsupported",
  "failed",
];

describe("reduceRecorder", () => {
  it("starts with no clip and no microphone asked for", () => {
    expect(IDLE_RECORDER).toEqual({ status: "idle", clipUrl: null, everRecorded: false });
  });

  it("walks idle -> asking -> recording -> clip", () => {
    expect(run({ type: "ask" }).status).toBe("asking");
    expect(RECORDING.status).toBe("recording");
    expect(WITH_CLIP).toEqual({ status: "clip", clipUrl: "blob:one", everRecorded: true });
  });

  it("holds a clip only in the clip state", () => {
    // The invariant the component relies on: one question answers whether
    // there is anything of the learner's to play.
    const states = [
      IDLE_RECORDER,
      run({ type: "ask" }),
      RECORDING,
      WITH_CLIP,
      run({ type: "ask" }, { type: "denied" }),
      run({ type: "ask" }, { type: "failed" }),
      run({ type: "unsupported" }),
    ];
    for (const state of states) {
      expect(state.clipUrl === null).toBe(state.status !== "clip");
    }
  });

  it("remembers that the microphone was used, from the press and not from the clip", () => {
    // The line saying the clip never leaves the tab has to be on screen while
    // the learner is being asked for permission, not only once a take exists.
    expect(run({ type: "ask" }).everRecorded).toBe(true);
    expect(run({ type: "ask" }, { type: "denied" }).everRecorded).toBe(true);
    expect(IDLE_RECORDER.everRecorded).toBe(false);
  });

  it("drops the old clip the moment a retake is asked for", () => {
    const retaking = reduceRecorder(WITH_CLIP, { type: "ask" });
    expect(retaking.status).toBe("asking");
    expect(retaking.clipUrl).toBeNull();
  });

  it("replaces the clip on a retake rather than keeping both", () => {
    const again = run(
      { type: "ask" },
      { type: "granted" },
      { type: "stopped", clipUrl: "blob:one" },
      { type: "ask" },
      { type: "granted" },
      { type: "stopped", clipUrl: "blob:two" },
    );
    expect(again).toEqual({ status: "clip", clipUrl: "blob:two", everRecorded: true });
  });

  it("ignores a second press while the browser is still asking or recording", () => {
    const asking = run({ type: "ask" });
    expect(reduceRecorder(asking, { type: "ask" })).toBe(asking);
    expect(reduceRecorder(RECORDING, { type: "ask" })).toBe(RECORDING);
  });

  it("calls a take with no audio a failure, not an empty clip", () => {
    // A clip the learner can press and hear nothing from is worse than a line
    // saying it did not work.
    expect(reduceRecorder(RECORDING, { type: "stopped", clipUrl: null })).toEqual({
      status: "failed",
      clipUrl: null,
      everRecorded: true,
    });
  });

  it("keeps a denial out of every state but asking", () => {
    for (const state of [IDLE_RECORDER, RECORDING, WITH_CLIP]) {
      expect(reduceRecorder(state, { type: "denied" })).toBe(state);
    }
    expect(run({ type: "ask" }, { type: "denied" }).status).toBe("denied");
  });

  it("drops a stop that arrives when nothing is recording", () => {
    // The learner pressed record, moved to the next word, and the previous
    // word's recorder then reported its take.
    for (const state of [IDLE_RECORDER, run({ type: "ask" }), WITH_CLIP]) {
      expect(reduceRecorder(state, { type: "stopped", clipUrl: "blob:late" })).toBe(state);
    }
  });

  it("lets the learner press record again after a denial or a failure", () => {
    expect(reduceRecorder(run({ type: "ask" }, { type: "denied" }), { type: "ask" }).status).toBe(
      "asking",
    );
    expect(reduceRecorder(run({ type: "ask" }, { type: "failed" }), { type: "ask" }).status).toBe(
      "asking",
    );
  });

  it("fails rather than records when the recorder itself breaks mid-take", () => {
    expect(reduceRecorder(RECORDING, { type: "failed" }).status).toBe("failed");
  });

  it("resets to a fresh button for a new word, without forgetting the microphone line", () => {
    const next = reduceRecorder(WITH_CLIP, { type: "reset" });
    expect(next).toEqual({ status: "idle", clipUrl: null, everRecorded: true });
    // Already idle and empty: nothing to do, and no render.
    expect(reduceRecorder(next, { type: "reset" })).toBe(next);
  });

  it("treats unsupported as terminal", () => {
    const none = run({ type: "unsupported" });
    expect(none).toEqual({ status: "unsupported", clipUrl: null, everRecorded: false });
    const events: readonly RecorderEvent[] = [
      { type: "ask" },
      { type: "granted" },
      { type: "denied" },
      { type: "failed" },
      { type: "stopped", clipUrl: "blob:one" },
      { type: "reset" },
    ];
    for (const event of events) expect(reduceRecorder(none, event)).toBe(none);
  });

  it("can be told it is unsupported from any state, and throws the clip away", () => {
    for (const state of [IDLE_RECORDER, RECORDING, WITH_CLIP]) {
      const none = reduceRecorder(state, { type: "unsupported" });
      expect(none.status).toBe("unsupported");
      expect(none.clipUrl).toBeNull();
    }
  });
});

describe("reasonForError", () => {
  it("calls a refusal a refusal", () => {
    for (const name of ["NotAllowedError", "PermissionDeniedError", "SecurityError"]) {
      expect(reasonForError(name)).toBe("denied");
    }
  });

  it("never blames the learner for a microphone that is missing or busy", () => {
    for (const name of [
      "NotFoundError",
      "NotReadableError",
      "OverconstrainedError",
      "AbortError",
      "TypeError",
      undefined,
    ]) {
      expect(reasonForError(name)).toBe("failed");
    }
  });
});

describe("what the stage asks about a status", () => {
  it("has something plain to say in exactly the three failing states", () => {
    expect(ALL_STATUSES.filter((status) => troubleOf(status) !== null)).toEqual([
      "denied",
      "unsupported",
      "failed",
    ]);
  });

  it("offers a button everywhere a press could still work", () => {
    // A denial keeps its button: the learner can allow the microphone in the
    // browser and press again. Only a browser that cannot record loses it.
    expect(ALL_STATUSES.filter((status) => !canOfferRecording(status))).toEqual(["unsupported"]);
  });
});
