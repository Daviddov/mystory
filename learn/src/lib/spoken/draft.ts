/**
 * The review file. data/spoken-draft.json by default.
 *
 * It lives under THIS project. mystory's data directory is the sibling's and
 * is read-only — nothing here ever writes into the corpus. Promotion into
 * `pages[].extraTranslations` is a separate, later step that reads this file,
 * and docs/ARABIC-SPOKEN.md rule 5 says it may only take rows a person has
 * marked `reviewed: true`.
 *
 * Every row carries the Hebrew, the MSA and the rewrite together, which is
 * what makes review cheap enough to be real (rule 5 again). `translit` is
 * always null: src/lib/lang owns transliteration and runs after review.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { pageKey, type SpokenDraftFile, type SpokenDraftRow, type SpokenRejection } from "./types";

const NOTE =
  "DRAFT. Generated rewrites, unreviewed. Nothing here may be promoted into mystory's " +
  "extraTranslations until a person has read the row and set reviewed: true. Rows with " +
  'provider "stub" are placeholders from a dry run and are never promotable. ' +
  "translit is filled by src/lib/lang after review, not by this pipeline.";

export function emptyDraft(): SpokenDraftFile {
  return { version: 1, updatedAt: new Date().toISOString(), containsStub: false, note: NOTE, rows: [], rejected: [] };
}

export function loadDraft(file: string, warn: (line: string) => void = () => {}): SpokenDraftFile {
  if (!existsSync(file)) return emptyDraft();
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as Partial<SpokenDraftFile>;
    if (parsed.version !== 1) {
      warn(`draft file ${file} has version ${String(parsed.version)}, expected 1 — starting from empty`);
      return emptyDraft();
    }
    return {
      version: 1,
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      containsStub: parsed.containsStub ?? false,
      note: NOTE,
      rows: parsed.rows ?? [],
      rejected: parsed.rejected ?? [],
    };
  } catch (error) {
    warn(`draft file ${file} is unreadable (${(error as Error).message}) — starting from empty`);
    return emptyDraft();
  }
}

/**
 * Fold a run's output into whatever is already there.
 *
 * A fresh row replaces the row for the same page — and only that row, so a run
 * over 20 books never disturbs the other 172. `reviewed` is not carried over:
 * a regenerated row is new text, and a tick that referred to the old text
 * would be a lie. Pages that were skipped are not regenerated, so their rows
 * (and their ticks) are untouched.
 *
 * Rejections are replaced for the pages this run touched and kept for the
 * rest, and a page that now has a row loses its old rejection.
 */
export function mergeDraft(
  existing: SpokenDraftFile,
  fresh: SpokenDraftRow[],
  rejected: SpokenRejection[],
  touched: ReadonlySet<string>,
): SpokenDraftFile {
  const rows = new Map<string, SpokenDraftRow>();
  for (const row of existing.rows) rows.set(pageKey(row.bookSlug, row.pageIndex), row);
  for (const row of fresh) rows.set(pageKey(row.bookSlug, row.pageIndex), row);

  const freshKeys = new Set(fresh.map((row) => pageKey(row.bookSlug, row.pageIndex)));
  const kept = existing.rejected.filter((entry) => {
    const key = pageKey(entry.bookSlug, entry.pageIndex);
    return !touched.has(key) && !freshKeys.has(key);
  });

  const all = [...rows.values()].sort(
    (a, b) => (a.bookSlug < b.bookSlug ? -1 : a.bookSlug > b.bookSlug ? 1 : a.pageIndex - b.pageIndex),
  );

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    containsStub: all.some((row) => row.provider === "stub"),
    note: NOTE,
    rows: all,
    rejected: [...kept, ...rejected].sort(
      (a, b) => (a.bookSlug < b.bookSlug ? -1 : a.bookSlug > b.bookSlug ? 1 : a.pageIndex - b.pageIndex),
    ),
  };
}

/** Temp file then rename: an interrupt cannot truncate the review file. */
export function saveDraft(file: string, draft: SpokenDraftFile): void {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(draft, null, 2)}\n`, "utf8");
  renameSync(temporary, file);
}
