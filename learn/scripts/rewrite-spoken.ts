/**
 * OFFLINE spoken-Levantine rewrite.  tsx scripts/rewrite-spoken.ts [flags]
 *
 * Reads the Arabic pages of mystory's corpus (read-only) and writes a spoken
 * Levantine rewrite of each into a REVIEW FILE in this project. Nothing is
 * written into the corpus and nothing is published: docs/ARABIC-SPOKEN.md
 * rule 5 says a generated rewrite is a draft until a person has read it, so a
 * separate, later step promotes the rows a reviewer has ticked into
 * `pages[].extraTranslations`.
 *
 *   tsx scripts/rewrite-spoken.ts --estimate      what a run would cost, calls nothing
 *   tsx scripts/rewrite-spoken.ts --dry-run       the whole pipeline on the stub provider
 *   tsx scripts/rewrite-spoken.ts                 the real thing: the first batch (scripts/first-batch.ts)
 *
 * Flags
 *   --books <list>     comma-separated slugs, or `all` for every Arabic book,
 *                      or `gold` for the contract's gold-sample book.
 *                      Default: FIRST_BATCH from scripts/first-batch.ts.
 *   --limit <n>        only the first n books of that list.
 *   --pages <n>        only the first n pages of each book (a cheap smoke test).
 *   --out <file>       review file.  Default data/spoken-draft.json
 *                      (--dry-run:  data/spoken-draft.dry.json)
 *   --state <file>     resume state. Default data/spoken-state.json
 *                      (--dry-run:  data/spoken-state.dry.json)
 *   --force            redo every page, ignoring the state. Costs the full run again.
 *   --skip-rejected    do not retry pages that failed validation last time.
 *   --concurrency <n>  books in flight. Default 1.
 *   --print <n>        also print the first n rows produced, for eyeballing.
 *
 * Environment (the sibling project's names, nothing new)
 *   ANTHROPIC_API_KEY   required for a real run. Never put it in a file in
 *                       this repo; export it in the shell that runs this.
 *   TEXT_PROVIDER       `claude` (default) or `stub`.
 *   TEXT_MODEL          model id. Falls back to ANTHROPIC_MODEL, then
 *                       claude-opus-5-5.
 *   MYSTORY_DATA_DIR    the corpus. Default ../mystory/data/books.
 *
 * Resumable: a page is skipped when its source text AND the prompt are
 * unchanged since it was done. Edit src/lib/spoken/prompt.ts and the cached
 * pages are invalidated by themselves, which is what makes "read the batch,
 * tighten the prompt, run it again" work.
 */
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  corpusDir,
  createProvider,
  estimateRun,
  formatEstimate,
  loadDraft,
  loadState,
  mergeDraft,
  pageKey,
  planBooks,
  promptFingerprint,
  readBooks,
  readCorpus,
  resolveModel,
  rewriteBook,
  saveDraft,
  saveState,
  SpokenProviderError,
  type SourceBook,
  type SpokenDraftRow,
  type SpokenRejection,
} from "@learn/lib/spoken";
import { FIRST_BATCH, GOLD_SAMPLE_BOOK } from "./first-batch";

const PROJECT_ROOT = resolve(fileURLToPath(import.meta.url), "..", "..");

const DEFAULT_OUT = resolve(PROJECT_ROOT, "data", "spoken-draft.json");
const DEFAULT_STATE = resolve(PROJECT_ROOT, "data", "spoken-state.json");
/** A dry run keeps its own files, so a stub answer can never land in the review file. */
const DRY_OUT = resolve(PROJECT_ROOT, "data", "spoken-draft.dry.json");
const DRY_STATE = resolve(PROJECT_ROOT, "data", "spoken-state.dry.json");

interface Args {
  estimate: boolean;
  dryRun: boolean;
  books?: string;
  limit?: number;
  pages?: number;
  out?: string;
  state?: string;
  force: boolean;
  skipRejected: boolean;
  concurrency: number;
  print: number;
  help: boolean;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    estimate: false,
    dryRun: false,
    force: false,
    skipRejected: false,
    concurrency: 1,
    print: 0,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = (): string => {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) throw new Error(`${flag} needs a value`);
      i += 1;
      return next;
    };
    switch (flag) {
      case "--estimate": args.estimate = true; break;
      case "--dry-run": args.dryRun = true; break;
      case "--books": args.books = value(); break;
      case "--limit": args.limit = Number(value()); break;
      case "--pages": args.pages = Number(value()); break;
      case "--out": args.out = resolve(value()); break;
      case "--state": args.state = resolve(value()); break;
      case "--force": args.force = true; break;
      case "--skip-rejected": args.skipRejected = true; break;
      case "--concurrency": args.concurrency = Math.max(1, Number(value())); break;
      case "--print": args.print = Math.max(0, Number(value())); break;
      case "--help": case "-h": args.help = true; break;
      default: throw new Error(`unknown flag ${flag}`);
    }
  }
  return args;
}

/** The selected books, and the full corpus for the comparison --estimate prints. */
function selectBooks(args: Args): { selected: SourceBook[]; corpus: SourceBook[]; label: string } {
  const dir = corpusDir(PROJECT_ROOT);
  const corpus = readCorpus(dir);

  let selected: SourceBook[];
  let label: string;
  if (args.books === "all") {
    selected = corpus;
    label = "the full corpus";
  } else {
    const slugs = args.books === "gold"
      ? [GOLD_SAMPLE_BOOK]
      : args.books
        ? args.books.split(",").map((slug) => slug.trim()).filter((slug) => slug !== "")
        : [...FIRST_BATCH];
    const { books, missing } = readBooks(dir, slugs);
    for (const slug of missing) console.error(`  ! ${slug}: no Arabic pages found, skipped`);
    selected = books;
    label = args.books === "gold" ? "the gold-sample book" : args.books ? "the named books" : "the first batch";
  }

  if (args.limit !== undefined) selected = selected.slice(0, args.limit);
  if (args.pages !== undefined) {
    const limit = args.pages;
    selected = selected.map((book) => ({ ...book, pages: book.pages.slice(0, limit) }));
  }
  return { selected, corpus, label };
}

/** Bounded parallelism, in list order. */
async function pool<T, R>(items: readonly T[], size: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return results;
}

function printRow(row: SpokenDraftRow): void {
  console.log(`\n  ${row.bookSlug} page ${row.pageIndex}`);
  console.log(`    he      ${row.he}`);
  console.log(`    ar      ${row.ar}`);
  console.log(`    spoken  ${row.spoken}`);
  console.log(`    translit ${row.translit === null ? "(src/lib/lang fills this after review)" : row.translit}`);
  if (row.warnings.length > 0) console.log(`    warnings ${row.warnings.join(" | ")}`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(
      "usage: tsx scripts/rewrite-spoken.ts [--estimate | --dry-run] [--books all|gold|<slug,...>]\n" +
        "       [--limit n] [--pages n] [--out file] [--state file] [--force] [--skip-rejected]\n" +
        "       [--concurrency n] [--print n]\n" +
        "see the header of this file for what each flag does.",
    );
    return;
  }

  const model = resolveModel();
  const { selected, corpus, label } = selectBooks(args);
  if (selected.length === 0) throw new Error("no books selected");

  // ---------------------------------------------------------------- estimate
  if (args.estimate) {
    console.log(`corpus: ${corpusDir(PROJECT_ROOT)}`);
    console.log(`model:  ${model}   (nothing is called in --estimate mode)\n`);
    console.log(formatEstimate(`${label} — what this run would do`, estimateRun(selected, model)));
    console.log();
    console.log(formatEstimate("the full corpus — what scaling later would cost", estimateRun(corpus, model)));

    const state = loadState(args.state ?? DEFAULT_STATE);
    const promptHash = promptFingerprint(model);
    const plans = planBooks(selected, state, promptHash, { skipRejected: args.skipRejected, force: args.force });
    const todo = plans.reduce((total, plan) => total + plan.todo.length, 0);
    const skipped = plans.reduce((total, plan) => total + plan.skipped, 0);
    const booksToCall = plans.filter((plan) => plan.todo.length > 0);
    console.log(
      `\nwith the state at ${args.state ?? DEFAULT_STATE}:\n` +
        `  prompt fingerprint   ${promptHash}\n` +
        `  pages already done   ${skipped.toLocaleString()}\n` +
        `  pages to do          ${todo.toLocaleString()}\n` +
        `  books to call        ${booksToCall.length} of ${selected.length}` +
        (booksToCall.some((plan) => plan.skipped > 0)
          ? "\n  note: a book with one stale page is sent whole — the unit of cost is a book, the unit of state is a page."
          : ""),
    );
    console.log("\ntoken counts are estimated from characters (see src/lib/spoken/estimate.ts), not from a tokenizer.");
    return;
  }

  // ---------------------------------------------------------------------- run
  const provider = createProvider({ dryRun: args.dryRun, model, log: (line) => console.log(line) });

  let out = args.out ?? (provider.isStub ? DRY_OUT : DEFAULT_OUT);
  let statePath = args.state ?? (provider.isStub ? DRY_STATE : DEFAULT_STATE);
  if (provider.isStub && out === DEFAULT_OUT) {
    // Asked for the real file with a stub provider: refuse, do not pollute it.
    out = DRY_OUT;
    statePath = DRY_STATE;
    console.log("  ! stub provider: writing to the dry-run files instead of the review file");
  }

  const promptHash = promptFingerprint(provider.model);
  console.log(`provider: ${provider.name}${provider.isStub ? " (STUB — output is a placeholder, not a rewrite)" : ""}`);
  console.log(`model:    ${provider.model}`);
  console.log(`prompt:   ${promptHash}`);
  console.log(`corpus:   ${corpusDir(PROJECT_ROOT)}`);
  console.log(`draft:    ${out}`);
  console.log(`state:    ${statePath}\n`);

  const state = loadState(statePath, (line) => console.log(`  ! ${line}`));
  const plans = planBooks(selected, state, promptHash, { skipRejected: args.skipRejected, force: args.force });
  const work = plans.filter((plan) => plan.todo.length > 0);
  const alreadyDone = plans.reduce((total, plan) => total + plan.skipped, 0);

  console.log(
    `${label}: ${selected.length} books, ${selected.reduce((n, b) => n + b.pages.length, 0)} Arabic pages\n` +
      `  ${alreadyDone} pages already done, ${work.reduce((n, p) => n + p.todo.length, 0)} to do in ${work.length} calls\n`,
  );
  if (work.length === 0) {
    console.log("nothing to do. Edit src/lib/spoken/prompt.ts (or pass --force) to redo pages.");
    return;
  }

  const rows: SpokenDraftRow[] = [];
  const rejections: SpokenRejection[] = [];
  const touched = new Set<string>();
  let inputTokens = 0;
  let outputTokens = 0;
  let costUsd = 0;
  let failed = 0;

  const started = Date.now();
  await pool(work, args.concurrency, async (plan) => {
    for (const index of plan.todo) touched.add(pageKey(plan.book.slug, index));
    try {
      const outcome = await rewriteBook(plan, provider, state);
      rows.push(...outcome.rows);
      rejections.push(...outcome.rejections);
      inputTokens += outcome.usage?.inputTokens ?? 0;
      outputTokens += outcome.usage?.outputTokens ?? 0;
      costUsd += outcome.usage?.costUsd ?? 0;
      const warned = outcome.rows.filter((row) => row.warnings.length > 0).length;
      console.log(
        `  ${plan.book.slug.padEnd(60)} ${String(outcome.rows.length).padStart(3)} ok` +
          `  ${String(outcome.rejections.length).padStart(3)} rejected` +
          `  ${String(warned).padStart(3)} with warnings` +
          (plan.skipped > 0 ? `  (${plan.skipped} pages were already done and were not rewritten)` : ""),
      );
      for (const rejection of outcome.rejections) {
        console.log(`      ! page ${rejection.pageIndex}: ${rejection.reason}`);
      }
    } catch (error) {
      // A vendor failure is not a validation failure: nothing is recorded for
      // these pages, so the next run picks the book up again untouched.
      failed += 1;
      const reason = error instanceof SpokenProviderError ? `${error.reason}: ${error.message}` : (error as Error).message;
      console.log(`  ${plan.book.slug.padEnd(60)} FAILED  ${reason}`);
    }
    // Persist after every book: 228 pages is long enough to be interrupted.
    saveState(statePath, state);
    saveDraft(out, mergeDraft(loadDraft(out), rows, rejections, touched));
  });

  const draft = mergeDraft(loadDraft(out), rows, rejections, touched);
  saveDraft(out, draft);
  saveState(statePath, state);

  for (const row of rows.slice(0, args.print)) printRow(row);

  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(
    `\nwrote ${out}\n` +
      `  rows this run      ${rows.length}\n` +
      `  rejected this run  ${rejections.length}\n` +
      `  books that failed  ${failed}\n` +
      `  rows in the file   ${draft.rows.length} (${draft.rows.filter((row) => row.reviewed).length} reviewed)\n` +
      `  with warnings      ${draft.rows.filter((row) => row.warnings.length > 0).length}\n` +
      `  tokens             ${inputTokens.toLocaleString()} in, ${outputTokens.toLocaleString()} out\n` +
      `  cost               ${provider.isStub ? "$0.00 (stub)" : `$${costUsd.toFixed(2)}`}\n` +
      `  elapsed            ${seconds}s`,
  );
  if (draft.containsStub) {
    console.log("\nThis file contains STUB rows. They are placeholders and must never be promoted.");
  }
  console.log("\nNothing here is published. A person reads the rows and sets reviewed: true; a later step promotes those.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
