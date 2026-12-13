/**
 * Takes the spoken-Levantine rewrites produced by the rewrite agents, checks
 * every one of them, and merges the survivors into the project's review file.
 *
 *   npm run spoken:merge
 *
 * WHY THIS IS A SEPARATE STEP. `scripts/rewrite-spoken.ts` calls a model
 * through a provider and validates as it goes. These rewrites were produced
 * another way — by agents reading `src/lib/spoken/prompt.ts` and writing JSON
 * — so they arrive without having passed anything. Trusting them because they
 * look like Arabic is exactly the failure this pipeline was built to prevent,
 * so they go through `validatePage`, the same gate, with the same rules and
 * the same rejection list. A row that fails is NOT written; it is reported
 * with its reason so it can be redone.
 *
 * Nothing here publishes. The output is `data/spoken-draft.json`, whose rows
 * all carry `reviewed: false` — contract rule 5 — and a separate, later step
 * promotes what a person has actually read.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Imported from the modules themselves rather than through `@learn/lib/spoken`.
// The barrel also exports the provider, which opens an API client this script
// has no use for: these rewrites were produced by agents, so there is no model
// to call here, and pulling one in would make a checker depend on a key.
import { loadDraft, mergeDraft, saveDraft } from "@learn/lib/spoken/draft";
import { promptFingerprint, sourceFingerprint } from "@learn/lib/spoken/prompt";
import { pageKey, type SpokenDraftRow, type SpokenRejection } from "@learn/lib/spoken/types";
import { validatePage } from "@learn/lib/spoken/validate";

const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..");
const AGENT_DIR = join(ROOT, "data", "spoken", "agent");
const SOURCE_DIR = join(ROOT, "data", "spoken", "source");
const DRAFT = join(ROOT, "data", "spoken-draft.json");

/** What an agent wrote. Deliberately loose: it is checked, not trusted. */
interface AgentRow {
  bookSlug?: unknown;
  bookId?: unknown;
  pageIndex?: unknown;
  ar?: unknown;
  spoken?: unknown;
}

const PROVIDER = "agent";
const MODEL = "claude-opus-5";

function sourceIndex(): Map<string, { he: string; ar: string; arSource: string; bookId: string }> {
  const out = new Map<string, { he: string; ar: string; arSource: string; bookId: string }>();
  if (!existsSync(SOURCE_DIR)) return out;
  for (const name of readdirSync(SOURCE_DIR)) {
    if (!name.endsWith(".json")) continue;
    const books = JSON.parse(readFileSync(join(SOURCE_DIR, name), "utf8")) as {
      slug: string;
      bookId: string;
      pages: { pageIndex: number; he: string; ar: string; arSource: string }[];
    }[];
    for (const book of books) {
      for (const page of book.pages) {
        out.set(pageKey(book.slug, page.pageIndex), {
          he: page.he,
          ar: page.ar,
          arSource: page.arSource,
          bookId: book.bookId,
        });
      }
    }
  }
  return out;
}

function main(): void {
  if (!existsSync(AGENT_DIR)) {
    console.error(`nothing to merge: ${AGENT_DIR} does not exist`);
    process.exit(1);
  }
  const sources = sourceIndex();
  const promptHash = promptFingerprint(MODEL);
  const at = new Date().toISOString();

  const rows: SpokenDraftRow[] = [];
  const rejected: SpokenRejection[] = [];
  const touched = new Set<string>();
  const perFile = new Map<string, { ok: number; bad: number }>();

  for (const name of readdirSync(AGENT_DIR).sort()) {
    if (!name.endsWith(".json")) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(join(AGENT_DIR, name), "utf8"));
    } catch (cause) {
      console.error(`${name}: not valid JSON — ${(cause as Error).message}`);
      continue;
    }
    if (!Array.isArray(parsed)) {
      console.error(`${name}: expected an array of rows`);
      continue;
    }
    const tally = { ok: 0, bad: 0 };
    perFile.set(name, tally);

    for (const raw of parsed as AgentRow[]) {
      const slug = typeof raw.bookSlug === "string" ? raw.bookSlug : "";
      const index = typeof raw.pageIndex === "number" ? raw.pageIndex : NaN;
      if (!slug || !Number.isFinite(index)) {
        console.error(`${name}: a row has no usable bookSlug/pageIndex; skipped`);
        tally.bad += 1;
        continue;
      }
      const key = pageKey(slug, index);
      const source = sources.get(key);
      if (!source) {
        rejected.push({ bookSlug: slug, pageIndex: index, reason: "no such page in the source set", at });
        tally.bad += 1;
        touched.add(key);
        continue;
      }
      // The MSA is taken from the SOURCE, never from the agent's copy of it:
      // a rewrite is only checked against the page it claims to rewrite, and
      // an altered `ar` would let a row grade itself against its own answer.
      const verdict = validatePage(source.ar, raw.spoken);
      touched.add(key);
      if (!verdict.ok) {
        rejected.push({
          bookSlug: slug,
          pageIndex: index,
          reason: verdict.reason ?? "failed validation",
          ...(typeof raw.spoken === "string" ? { got: raw.spoken.slice(0, 160) } : {}),
          at,
        });
        tally.bad += 1;
        continue;
      }
      rows.push({
        bookId: source.bookId,
        bookSlug: slug,
        pageIndex: index,
        he: source.he,
        ar: source.ar,
        spoken: (raw.spoken as string).trim(),
        translit: null,
        arSource: source.arSource as SpokenDraftRow["arSource"],
        sourceHash: sourceFingerprint(source.ar),
        promptHash,
        provider: PROVIDER,
        model: MODEL,
        warnings: verdict.warnings,
        reviewed: false,
        generatedAt: at,
      });
      tally.ok += 1;
    }
  }

  const draft = mergeDraft(loadDraft(DRAFT, (line) => console.warn(line)), rows, rejected, touched);
  saveDraft(DRAFT, draft);

  for (const [name, tally] of perFile) {
    console.log(`${name}: ${tally.ok} accepted, ${tally.bad} rejected`);
  }
  console.log(`\naccepted ${rows.length}, rejected ${rejected.length} -> data/spoken-draft.json`);
  const warned = rows.filter((row) => row.warnings.length > 0).length;
  if (warned > 0) console.log(`${warned} accepted rows carry a warning for the reviewer.`);
  if (rejected.length > 0) {
    console.log("\nrejections:");
    for (const entry of rejected.slice(0, 40)) {
      console.log(`  ${entry.bookSlug}#${entry.pageIndex}: ${entry.reason}`);
    }
    if (rejected.length > 40) console.log(`  … and ${rejected.length - 40} more`);
  }
  console.log("\nNothing is published: every row is reviewed:false, per contract rule 5.");
}

main();
