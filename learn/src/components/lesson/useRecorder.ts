"use client";

/**
 * Record the learner saying one word. Nothing more.
 *
 * THE MICROPHONE IS BORROWED, NEVER HELD. `getUserMedia` is called when the
 * learner presses record and not a moment earlier — no warm-up on mount, no
 * permission prompt the first time a lesson opens — and every track of the
 * stream is stopped the instant the take ends, which is what puts the
 * browser's recording indicator out. A hook that opened the microphone once
 * and kept it for the length of the stage would work exactly as well and would
 * leave a child's microphone live on screen after they had finished speaking.
 * `release()` is called on the way out of every path there is: the stop event,
 * an error from the recorder, a `MediaRecorder` the browser refuses to build,
 * the learner moving to the next word, and unmount.
 *
 * THE CLIP NEVER LEAVES THE TAB. The take becomes a Blob and a Blob URL, and
 * that is as far as it goes: no upload, no `fetch`, no IndexedDB, no
 * localStorage, no filename. A Blob URL keeps its blob alive until it is
 * revoked, so it is revoked on a retake, on a new word and on unmount — see
 * the effect below. Closing the tab takes the rest with it.
 *
 * NOTHING LISTENS TO IT. There is no recogniser here and no call to a speech
 * service; `./StageSpeak.tsx` explains why that is a decision rather than a
 * gap. This hook's entire output is a url the learner can press play on.
 *
 * WHERE THE STATES LIVE. In `./recorder.ts`, pure and tested. This file is the
 * part that cannot be tested — the browser — and it is deliberately thin: it
 * translates browser events into the seven states and gives the microphone
 * back.
 *
 * LATE ANSWERS ARE DROPPED. A permission prompt can be answered after the
 * learner has moved on, and a recorder can report its take after the word has
 * changed. Every request carries a token, exactly as `useWordAudio` does, and
 * an answer whose token has been superseded is thrown away — including the
 * stream, whose tracks are stopped rather than left running for a word nobody
 * is on any more.
 */
import { useCallback, useEffect, useReducer, useRef } from "react";
import { IDLE_RECORDER, reasonForError, reduceRecorder } from "./recorder";
import type { RecorderState } from "./recorder";

/**
 * True when this browser can record at all.
 *
 * Called on mount AND again inside `start`, because the answer is the honest
 * basis for showing a record button and a button must never be offered on the
 * strength of a check that ran at a different time.
 */
export function recordingSupported(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof MediaRecorder === "undefined") return false;
  return typeof navigator.mediaDevices?.getUserMedia === "function";
}

export interface RecorderInput {
  /**
   * Change this and the recorder goes back to a fresh button: the take is
   * revoked, a running recording is stopped and the microphone is released.
   * The stage passes the word's id — one word's recording is not the learner
   * saying the next one.
   */
  resetKey?: string;
}

export interface Recorder extends RecorderState {
  /** Asks for the microphone and starts recording. Safe to press twice. */
  start(): void;
  /** Ends the take and keeps it. Safe to press when nothing is recording. */
  stop(): void;
}

export function useRecorder({ resetKey }: RecorderInput = {}): Recorder {
  const [state, send] = useReducer(reduceRecorder, IDLE_RECORDER);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  /** Bumped on every press, so an answer to an abandoned request is dropped. */
  const tokenRef = useRef(0);

  /**
   * Checked after hydration rather than during the first render: on the server
   * there is no `MediaRecorder` and a status of "unsupported" rendered there
   * would not match the one the browser renders.
   */
  useEffect(() => {
    if (!recordingSupported()) send({ type: "unsupported" });
  }, []);

  /** Gives the microphone back. Idempotent; called from every exit path. */
  const release = useCallback(() => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // Already finished, or a recorder that refuses: the tracks below are
        // what actually closes the microphone.
      }
    }
    const stream = streamRef.current;
    streamRef.current = null;
    for (const track of stream?.getTracks() ?? []) track.stop();
  }, []);

  /**
   * One url, one revoke. The cleanup runs both when the url changes — a
   * retake, a new word — and on unmount, which is the only pair of moments a
   * clip can stop being reachable.
   */
  useEffect(() => {
    const url = state.clipUrl;
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [state.clipUrl]);

  /** A new word, or the screen going away: nothing of the old take survives. */
  useEffect(() => {
    return () => {
      tokenRef.current += 1;
      release();
      send({ type: "reset" });
    };
  }, [resetKey, release]);

  const begin = useCallback(
    (stream: MediaStream, token: number) => {
      let recorder: MediaRecorder;
      try {
        // No mimeType asked for: the browser's own default is the one it can
        // certainly play back, and naming a container is how this breaks on
        // Safari.
        recorder = new MediaRecorder(stream);
      } catch {
        release();
        send({ type: "failed" });
        return;
      }

      const chunks: Blob[] = [];
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      });
      recorder.addEventListener("error", () => {
        release();
        if (token === tokenRef.current) send({ type: "failed" });
      });
      recorder.addEventListener("stop", () => {
        // The microphone closes BEFORE anything is built out of the take, so
        // the indicator goes out at the moment the learner pressed stop.
        release();
        if (token !== tokenRef.current) return;
        // A take with nothing in it is reported as a failure, not as a clip
        // the learner would press and hear silence from.
        if (chunks.length === 0) {
          send({ type: "stopped", clipUrl: null });
          return;
        }
        const blob = new Blob(chunks, { type: chunks[0].type || recorder.mimeType });
        send({ type: "stopped", clipUrl: blob.size > 0 ? URL.createObjectURL(blob) : null });
      });

      recorderRef.current = recorder;
      try {
        recorder.start();
      } catch {
        release();
        send({ type: "failed" });
        return;
      }
      send({ type: "granted" });
    },
    [release],
  );

  const start = useCallback(() => {
    if (!recordingSupported()) {
      send({ type: "unsupported" });
      return;
    }
    // Whatever was being asked for or recorded is no longer what the learner
    // wants, and the state machine drops the old clip on `ask`.
    tokenRef.current += 1;
    const token = tokenRef.current;
    release();
    send({ type: "ask" });

    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (token !== tokenRef.current) {
          // Answered too late. The stream still has to be handed back, or the
          // microphone stays open for a screen the learner has left.
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        begin(stream, token);
      })
      .catch((error: unknown) => {
        if (token !== tokenRef.current) return;
        send({ type: reasonForError(error instanceof Error ? error.name : undefined) });
      });
  }, [begin, release]);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
        return;
      } catch {
        // Fall through: the learner pressed stop and must get a button back.
      }
    }
    tokenRef.current += 1;
    release();
    send({ type: "reset" });
  }, [release]);

  return { ...state, start, stop };
}
