"use client";

/**
 * Where a learner is in the alphabet, kept on the device.
 *
 * Not in `learner_words`: that store is keyed by a word, and a letter is not
 * one (see `StageCheck`). So the alphabet keeps its own small record in
 * localStorage — which stage was opened last and which stages' checks were
 * finished — enough to show progress on the index and to offer "continue from
 * where you stopped". It needs no learner and no network, like the rest of the
 * alphabet.
 */
import { useMemo, useSyncExternalStore } from "react";

const KEY = "mystory:alphabet-progress";
const EVENT = "mystory:alphabet-progress";

export interface AlphabetProgress {
  /** The stage opened last, or null before the first one. */
  last: string | null;
  /** Stages whose check was finished. */
  done: string[];
}

const EMPTY: AlphabetProgress = { last: null, done: [] };

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): AlphabetProgress {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw) as Partial<AlphabetProgress>;
    return {
      last: typeof value.last === "string" ? value.last : null,
      done: Array.isArray(value.done) ? value.done.filter((id) => typeof id === "string") : [],
    };
  } catch {
    return EMPTY;
  }
}

function write(next: AlphabetProgress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or a full store: progress is a convenience, not a must.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function markStageVisited(stageId: string): void {
  const current = parse(readRaw());
  if (current.last === stageId) return;
  write({ ...current, last: stageId });
}

export function markStageDone(stageId: string): void {
  const current = parse(readRaw());
  if (current.done.includes(stageId)) return;
  write({ last: current.last ?? stageId, done: [...current.done, stageId] });
}

export function resetAlphabetProgress(): void {
  write(EMPTY);
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * The saved progress, or null while rendering on the server and during
 * hydration — callers show the no-progress screen until it is known.
 */
export function useAlphabetProgress(): AlphabetProgress | null {
  const raw = useSyncExternalStore(subscribe, readRaw, () => undefined);
  return useMemo(() => (raw === undefined ? null : parse(raw)), [raw]);
}

/**
 * The stage "continue" should open: the last one opened if its check is not
 * finished yet, otherwise the first unfinished stage after it (then from the
 * start). Null when every stage is done.
 */
export function stageToResume(
  stageIds: readonly string[],
  progress: AlphabetProgress,
): string | null {
  const done = new Set(progress.done);
  if (progress.last && stageIds.includes(progress.last) && !done.has(progress.last)) {
    return progress.last;
  }
  const from = progress.last ? Math.max(0, stageIds.indexOf(progress.last)) : 0;
  const ordered = [...stageIds.slice(from), ...stageIds.slice(0, from)];
  return ordered.find((id) => !done.has(id)) ?? null;
}
