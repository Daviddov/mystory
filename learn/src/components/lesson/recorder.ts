/**
 * The recording state machine, with no browser in it.
 *
 * WHY THIS FILE IS SEPARATE FROM THE HOOK. `MediaRecorder`, `getUserMedia` and
 * `URL.createObjectURL` cannot be tested here and are not worth faking: a test
 * that asserts a stub was called proves the stub works. What CAN go wrong, and
 * what a learner would feel, is the ORDER of things — a stop that arrives after
 * the learner has moved on, a denial that lands while a clip is already on
 * screen, a retake that leaves two clips in memory. That is this file, it is
 * pure, and `./recorder.test.ts` covers it.
 *
 * THE SEVEN STATES. Six of them are the ones the stage has to be able to say
 * out loud: `idle` (a button, nothing recorded yet), `asking` (the browser's
 * permission prompt is up), `recording`, `clip` (the learner has a take),
 * `denied` and `unsupported`. The seventh, `failed`, is everything else the
 * browser can refuse — no microphone attached, a device already in use, a
 * recorder that produced no audio — and it exists because telling a learner
 * "you denied the microphone" when they did not would be a lie.
 *
 * `unsupported` IS TERMINAL. A browser does not grow a `MediaRecorder` halfway
 * through a lesson, so once the hook has established that there is none, every
 * later event is ignored rather than moving the stage back to a button that
 * cannot work.
 *
 * THE INVARIANT: `clipUrl` is non-null exactly when `status === "clip"`. Every
 * other state has nothing to play, which is what lets the component decide
 * whether to render the learner's own clip by asking one question. It also
 * means a retake drops the old clip the moment it is asked for, so the hook
 * has exactly one url to revoke and never two.
 *
 * NOTHING HERE SCORES ANYTHING. There is no state for "right", none for
 * "close", and no number anywhere. The learner hears the model, hears
 * themselves, and is the judge; see the header of `./StageSpeak.tsx` for why
 * that is a decision and not a missing feature.
 */

/** Where the recorder is. See the header for what each one means. */
export type RecorderStatus =
  | "idle"
  | "asking"
  | "recording"
  | "clip"
  | "denied"
  | "unsupported"
  | "failed";

export interface RecorderState {
  readonly status: RecorderStatus;
  /** The learner's take, as a Blob URL. Non-null exactly when status is "clip". */
  readonly clipUrl: string | null;
  /**
   * True once the learner has pressed record at least once in this stage.
   * The one line saying the clip is never uploaded is shown from here on: a
   * microphone button that does not explain itself is a reason not to press it.
   */
  readonly everRecorded: boolean;
}

/**
 * What the hook tells the machine. `ask` is the learner pressing record — the
 * permission request has not happened yet — and `granted` is the recorder
 * actually running, not merely the stream arriving.
 *
 * `stopped` carries `clipUrl: null` for a take that produced no audio, which a
 * browser does report: that is a `failed`, not an empty clip the learner would
 * press and hear nothing from.
 */
export type RecorderEvent =
  | { type: "ask" }
  | { type: "granted" }
  | { type: "denied" }
  | { type: "failed" }
  | { type: "stopped"; clipUrl: string | null }
  | { type: "reset" }
  | { type: "unsupported" };

/** Before anything has been asked for. */
export const IDLE_RECORDER: RecorderState = {
  status: "idle",
  clipUrl: null,
  everRecorded: false,
};

/**
 * The machine. Returns the SAME object when an event changes nothing, so a
 * late answer from a microphone the learner has already walked away from costs
 * no render.
 */
export function reduceRecorder(state: RecorderState, event: RecorderEvent): RecorderState {
  // A browser with no recorder in it stays a browser with no recorder in it.
  if (state.status === "unsupported") return state;

  switch (event.type) {
    case "unsupported":
      return { status: "unsupported", clipUrl: null, everRecorded: state.everRecorded };

    case "ask":
      // Already busy: a second press is not a second recording.
      if (state.status === "asking" || state.status === "recording") return state;
      // The old take goes now rather than when the new one lands, which keeps
      // the invariant above and gives the hook one url to revoke.
      return { status: "asking", clipUrl: null, everRecorded: true };

    case "granted":
      return state.status === "asking" ? { ...state, status: "recording" } : state;

    case "denied":
      // Only an ask can be denied. A denial arriving at any other moment is
      // the answer to a request the learner has already abandoned.
      return state.status === "asking"
        ? { status: "denied", clipUrl: null, everRecorded: state.everRecorded }
        : state;

    case "failed":
      return state.status === "asking" || state.status === "recording"
        ? { status: "failed", clipUrl: null, everRecorded: state.everRecorded }
        : state;

    case "stopped":
      if (state.status !== "recording") return state;
      return event.clipUrl === null
        ? { status: "failed", clipUrl: null, everRecorded: true }
        : { status: "clip", clipUrl: event.clipUrl, everRecorded: true };

    case "reset":
      // A new word. The previous word's take is not the learner saying this
      // one, so it goes — but that they have used the microphone is not
      // forgotten, or the line about the clip never leaving the tab would be
      // printed at them again on every word.
      if (state.status === "idle" && state.clipUrl === null) return state;
      return { status: "idle", clipUrl: null, everRecorded: state.everRecorded };
  }
}

/**
 * Which failure a rejected `getUserMedia` is.
 *
 * ONLY A REAL REFUSAL IS CALLED A REFUSAL. `NotAllowedError` is the learner (or
 * their administrator) saying no, and `SecurityError` is the same answer from
 * an insecure page; the older `PermissionDeniedError` is Chrome's pre-standard
 * name for it and still reaches us from some embedded webviews. Everything
 * else — `NotFoundError` with no microphone attached, `NotReadableError` when
 * another app holds it, `AbortError`, a plain `TypeError` — is a failure we
 * cannot explain, and saying "you denied this" would be a lie.
 */
export function reasonForError(name: string | undefined): "denied" | "failed" {
  return name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError"
    ? "denied"
    : "failed";
}

/**
 * The one plain line the learner reads, or nothing. Keeps the honest-failure
 * branch out of the component: three states have something to say, and the
 * component looks it up in the labels for the learner's own language.
 */
export type RecorderTrouble = "denied" | "unsupported" | "failed";

export function troubleOf(status: RecorderStatus): RecorderTrouble | null {
  return status === "denied" || status === "unsupported" || status === "failed" ? status : null;
}

/**
 * True when a record button should be on screen at all.
 *
 * NEVER A DEAD BUTTON: a browser that cannot record gets the line saying so
 * and no button, rather than a button that does nothing when pressed. A denial
 * and a failure DO keep their button — the learner can allow the microphone in
 * their browser and press it again.
 */
export function canOfferRecording(status: RecorderStatus): boolean {
  return status !== "unsupported";
}
