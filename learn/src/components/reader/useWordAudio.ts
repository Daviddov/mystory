"use client";

/**
 * Tap a word, hear that word.
 *
 * Two sources, in this order:
 *
 * 1. THE PAGE'S OWN NARRATION. When the page has `wordTimings` that match the
 *    words on screen (~18% of pages, see ./timings.ts) the tap seeks the page
 *    audio to that word's span and stops at its end. No request, no cost, and
 *    it is the voice the learner already knows from listening to the book.
 * 2. THE PRONUNCIATION DICTIONARY. Otherwise `POST /api/say { word }` answers
 *    `{ url, start?, end? }`. With a span it is still real narration — the same
 *    word read aloud somewhere else in the library — and it is played exactly
 *    like case 1. Without one it is a whole clip of synthesized speech. The
 *    client does not care which, and most answers are the former: clips cover
 *    about 82% of the corpus's running words.
 *
 * Every TTS url is cached in memory by word for the life of the tab, so a
 * repeated tap on the same word — which is exactly what a learner does — costs
 * nothing after the first. Concurrent taps on the same word share one request.
 *
 * A word with neither a clip nor synthesis available gets 501, and the reader
 * shows its "could not be played" state. Nothing else breaks.
 */

import { useEffect, useRef, useState } from "react";
import { withBasePath } from "@learn/lib/base-path";
import type { WordTiming } from "@learn/lib/types";
import { spanOfWord, speakableWord } from "./timings";

/** The per-word TTS endpoint. Owned by someone else; see the note above. */
export const SAY_ENDPOINT = withBasePath("/api/say");

/** What /api/say answers: a whole clip, or a span of a longer recording. */
export interface SpokenWord {
  url: string;
  span?: WordTiming;
}

/** word -> its audio. Module scope on purpose: it survives page turns. */
const urlCache = new Map<string, SpokenWord>();
/** word -> in-flight request, so two taps never pay twice. */
const pendingRequests = new Map<string, Promise<SpokenWord>>();

function toSpokenWord(payload: unknown, word: string): SpokenWord {
  const body = (payload ?? {}) as { url?: unknown; start?: unknown; end?: unknown };
  if (typeof body.url !== "string" || body.url.length === 0) {
    throw new Error(`${SAY_ENDPOINT} answered without a url`);
  }
  const { start, end } = body;
  // A span is only usable if both ends are real numbers in the right order;
  // a half-filled answer plays the whole file, which would read a sentence
  // aloud when the learner asked for one word.
  const span =
    typeof start === "number" && typeof end === "number" && Number.isFinite(start) &&
    Number.isFinite(end) && end > start
      ? { word, start, end }
      : undefined;
  return span ? { url: body.url, span } : { url: body.url };
}

async function requestWordAudio(word: string): Promise<SpokenWord> {
  const cached = urlCache.get(word);
  if (cached) return cached;
  const inFlight = pendingRequests.get(word);
  if (inFlight) return inFlight;

  const request = (async () => {
    const response = await fetch(SAY_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ word }),
    });
    if (!response.ok) throw new Error(`${SAY_ENDPOINT} answered ${response.status}`);
    const spoken = toSpokenWord(await response.json(), word);
    urlCache.set(word, spoken);
    return spoken;
  })();

  pendingRequests.set(word, request);
  try {
    return await request;
  } finally {
    pendingRequests.delete(word);
  }
}

export interface WordAudioInput {
  /** The page's narration, when it has one. */
  audioSrc?: string;
  /** Timings already checked against the words on screen, or null. */
  timings: WordTiming[] | null;
}

export interface WordAudio {
  /** Index of the word being played, or null. */
  playing: number | null;
  /** Index of the word waiting for TTS, or null. */
  loading: number | null;
  /** True when the last attempt could not be played. */
  failed: boolean;
  /** Plays one word. Safe to call again while another word is playing. */
  play(word: { index: number; plain: string }): void;
  stop(): void;
}

export function useWordAudio({ audioSrc, timings }: WordAudioInput): WordAudio {
  const pageAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  /** Undoes whatever is playing right now. */
  const haltRef = useRef<(() => void) | null>(null);
  /** Bumped on every play/stop so a late TTS answer for an old tap is dropped. */
  const tokenRef = useRef(0);

  const [playing, setPlaying] = useState<number | null>(null);
  const [loading, setLoading] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  // A page turn (or unmount) silences whatever the previous page was saying.
  useEffect(() => {
    return () => {
      tokenRef.current += 1;
      haltRef.current?.();
      haltRef.current = null;
      pageAudioRef.current?.pause();
      ttsAudioRef.current?.pause();
    };
  }, [audioSrc]);

  function current(): number {
    return tokenRef.current;
  }

  function pageAudio(): HTMLAudioElement | null {
    if (!audioSrc || typeof window === "undefined") return null;
    let element = pageAudioRef.current;
    if (!element) {
      element = new Audio();
      element.preload = "metadata";
      pageAudioRef.current = element;
    }
    const absolute = new URL(audioSrc, window.location.href).href;
    if (element.src !== absolute) {
      // An <audio> element is an imperative object: it is created once, kept
      // in a ref so a page turn does not throw away a buffered file, and
      // pointed at a new source by assignment — there is no declarative form
      // of `load()`. The rule reads the assignment as mutating state an effect
      // depends on; what is actually here is a media element being told which
      // file to play, which is the only way the platform offers.
      // eslint-disable-next-line react-hooks/immutability
      element.src = absolute;
      element.load();
    }
    return element;
  }

  function ttsAudio(): HTMLAudioElement {
    let element = ttsAudioRef.current;
    if (!element) {
      element = new Audio();
      element.preload = "auto";
      ttsAudioRef.current = element;
    }
    return element;
  }

  /** Plays [span.start, span.end) of `element` and stops there. */
  function playSpan(element: HTMLAudioElement, span: WordTiming, index: number, token: number): void {
    const begin = () => {
      if (current() !== token) return;
      try {
        element.currentTime = span.start;
      } catch {
        // A browser that refuses the seek plays from where it is; the stop
        // below still bounds it.
      }
      let timer = 0;
      const halt = () => {
        window.clearTimeout(timer);
        element.removeEventListener("timeupdate", onTime);
        element.pause();
        if (current() === token) setPlaying(null);
      };
      const onTime = () => {
        if (element.currentTime >= span.end) halt();
      };
      // timeupdate fires only about four times a second, which would overrun a
      // short word, so the span length is also timed directly.
      const rate = element.playbackRate > 0 ? element.playbackRate : 1;
      timer = window.setTimeout(halt, Math.max(80, ((span.end - span.start) / rate) * 1000 + 40));
      element.addEventListener("timeupdate", onTime);
      haltRef.current = halt;
      setPlaying(index);
      void element.play().catch(() => {
        halt();
        if (current() === token) setFailed(true);
      });
    };

    if (element.readyState >= 1) {
      begin();
      return;
    }
    // Seeking before the metadata is known is ignored by some browsers.
    const onReady = () => {
      element.removeEventListener("loadedmetadata", onReady);
      begin();
    };
    element.addEventListener("loadedmetadata", onReady);
    haltRef.current = () => element.removeEventListener("loadedmetadata", onReady);
    element.load();
  }

  /** Plays a whole clip: one word of TTS. */
  function playClip(url: string, index: number, token: number): void {
    const element = ttsAudio();
    const halt = () => {
      element.removeEventListener("ended", halt);
      element.pause();
      if (current() === token) setPlaying(null);
    };
    element.addEventListener("ended", halt);
    if (element.src !== url) element.src = url;
    element.currentTime = 0;
    haltRef.current = halt;
    setPlaying(index);
    void element.play().catch(() => {
      halt();
      if (current() === token) setFailed(true);
    });
  }

  function stop(): void {
    tokenRef.current += 1;
    haltRef.current?.();
    haltRef.current = null;
    setPlaying(null);
    setLoading(null);
  }

  function play(word: { index: number; plain: string }): void {
    haltRef.current?.();
    haltRef.current = null;
    tokenRef.current += 1;
    const token = tokenRef.current;
    setFailed(false);
    setLoading(null);

    // 1. The page's own narration, when it fits the words on screen.
    const span = spanOfWord(timings, word.index);
    const element = span ? pageAudio() : null;
    if (span && element) {
      playSpan(element, span, word.index, token);
      return;
    }

    // 2. /api/say: a clip from the pronunciation dictionary, else synthesis.
    const text = speakableWord(word.plain);
    if (!text) {
      setPlaying(null);
      return;
    }
    const speak = (spoken: SpokenWord) => {
      if (!spoken.span) {
        playClip(spoken.url, word.index, token);
        return;
      }
      const clip = ttsAudio();
      if (clip.src !== spoken.url) {
        clip.src = spoken.url;
        clip.load();
      }
      playSpan(clip, spoken.span, word.index, token);
    };

    const cached = urlCache.get(text);
    if (cached) {
      speak(cached);
      return;
    }
    setLoading(word.index);
    void requestWordAudio(text)
      .then((spoken) => {
        if (current() !== token) return;
        setLoading(null);
        speak(spoken);
      })
      .catch(() => {
        if (current() !== token) return;
        setLoading(null);
        setFailed(true);
      });
  }

  return { playing, loading, failed, play, stop };
}
