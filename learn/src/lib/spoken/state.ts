/**
 * The resume state. data/spoken-state.json by default.
 *
 * A page counts as finished only when the stored source hash AND prompt hash
 * both still match. That is the whole mechanism:
 *
 *   - the corpus page was edited  -> source hash moves -> the page is redone
 *   - src/lib/spoken/prompt.ts was edited, or the model changed
 *                                 -> prompt hash moves -> the page is redone
 *   - neither changed             -> the page is skipped and costs nothing
 *
 * The second case is the one the first batch is for: the reviewer reads the
 * output, tightens the prompt, re-runs, and gets a fresh rewrite instead of
 * yesterday's cached one.
 *
 * A rejection is NOT finished work, so rejected pages are retried on the next
 * run unless --skip-rejected is passed. The state keeps them anyway so a run
 * can report "3 pages failed here last time" without reading the draft.
 *
 * ONE CONSEQUENCE OF BATCHING BY BOOK: the state is page-level, but the unit
 * of cost is a book. A book with one page to redo is sent whole, because
 * splitting it would throw away the cross-page consistency the batching is
 * for. The runner says so when it happens.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import type { SpokenState, SpokenStateEntry } from "./types";

export function emptyState(): SpokenState {
  return { version: 1, updatedAt: new Date().toISOString(), done: {}, rejected: {} };
}

/** A missing or unreadable state file is an empty one: a lost state costs money, never correctness. */
export function loadState(file: string, warn: (line: string) => void = () => {}): SpokenState {
  if (!existsSync(file)) return emptyState();
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as Partial<SpokenState>;
    if (parsed.version !== 1) {
      warn(`state file ${file} has version ${String(parsed.version)}, expected 1 — starting from empty`);
      return emptyState();
    }
    return {
      version: 1,
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      done: parsed.done ?? {},
      rejected: parsed.rejected ?? {},
    };
  } catch (error) {
    warn(`state file ${file} is unreadable (${(error as Error).message}) — starting from empty`);
    return emptyState();
  }
}

/**
 * Write via a temporary file and rename, so an interrupt during the write
 * cannot leave a truncated state behind and lose a run's worth of work.
 */
export function saveState(file: string, state: SpokenState): void {
  mkdirSync(dirname(file), { recursive: true });
  const next: SpokenState = { ...state, updatedAt: new Date().toISOString() };
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  renameSync(temporary, file);
}

/** Both hashes must match. Either one moving means the page is stale. */
export function isFresh(entry: SpokenStateEntry | undefined, sourceHash: string, promptHash: string): boolean {
  return entry !== undefined && entry.sourceHash === sourceHash && entry.promptHash === promptHash;
}

export function markDone(state: SpokenState, key: string, sourceHash: string, promptHash: string): void {
  state.done[key] = { sourceHash, promptHash, at: new Date().toISOString() };
  delete state.rejected[key];
}

export function markRejected(state: SpokenState, key: string, sourceHash: string, promptHash: string): void {
  state.rejected[key] = { sourceHash, promptHash, at: new Date().toISOString() };
  delete state.done[key];
}
