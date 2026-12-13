/**
 * The text vendor, behind the same seam mystory uses.
 *
 * Shape and env var names are lifted from the sibling project
 * (src/lib/ai/providers/claude-text.ts, src/lib/config.ts): TEXT_PROVIDER
 * picks the vendor, TEXT_MODEL (or ANTHROPIC_MODEL) picks the model,
 * ANTHROPIC_API_KEY is the credential. No new variable is introduced.
 *
 * It calls the HTTP API with fetch instead of @anthropic-ai/sdk because this
 * project does not depend on the SDK and installing it is out of scope (the
 * checked-in node_modules is a Windows install). One POST to /v1/messages is
 * all this pipeline needs, and the price table below is copied from the
 * sibling so the two agree on what a run costs.
 *
 * THE KEY IS NEVER LOGGED, never written to a file and never put in an error
 * message: errors carry the HTTP status and the API's own text, nothing else.
 */
import type { SpokenProvider, SpokenRequest, SpokenResponse, SpokenUsage } from "./types";

const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";

/** Same default as the sibling's Claude provider. */
export const DEFAULT_MODEL = "claude-opus-5-5";

/** USD per million tokens (input, output). Copied from mystory; an unknown model reports no cost. */
export const PRICES: Record<string, { input: number; output: number }> = {
  "claude-fable-5-1": { input: 10, output: 50 },
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};

function env(name: string): string | undefined {
  const value = process.env[name];
  return value !== undefined && value.trim() !== "" ? value.trim() : undefined;
}

/** TEXT_MODEL first, then the sibling's ANTHROPIC_MODEL, then the default. */
export function resolveModel(): string {
  return env("TEXT_MODEL") ?? env("ANTHROPIC_MODEL") ?? DEFAULT_MODEL;
}

export function costOf(model: string, usage: SpokenUsage): number | undefined {
  const price = PRICES[model];
  if (!price) return undefined;
  return ((usage.inputTokens ?? 0) * price.input + (usage.outputTokens ?? 0) * price.output) / 1_000_000;
}

/** Failures a caller may want to tell apart. Mirrors the sibling's ClaudeTextError. */
export class SpokenProviderError extends Error {
  constructor(
    readonly reason: "auth" | "rate_limit" | "overloaded" | "api" | "max_tokens" | "no_output" | "refusal",
    message: string,
  ) {
    super(message);
    this.name = "SpokenProviderError";
  }
  /** A retry may succeed; a wrong key or a refusal will not. */
  get retryable(): boolean {
    return this.reason === "rate_limit" || this.reason === "overloaded";
  }
}

interface ClaudeOptions {
  model?: string;
  /** Retries for 429 / 5xx. Each waits 2^n seconds plus jitter. */
  retries?: number;
  log?: (line: string) => void;
}

/**
 * The real vendor. Throws at construction when ANTHROPIC_API_KEY is unset, so
 * a run that would cost money fails before it reads the corpus rather than
 * halfway through a book.
 */
export function createClaudeProvider(options: ClaudeOptions = {}): SpokenProvider {
  const configured = env("ANTHROPIC_API_KEY");
  if (configured === undefined) {
    throw new SpokenProviderError(
      "auth",
      "ANTHROPIC_API_KEY is not set. Set it in the environment (never in a file in this repo) or run with --dry-run to use the stub provider.",
    );
  }
  // Held in a typed const so the closures below see a string, never undefined.
  const apiKey: string = configured;
  const model = options.model ?? resolveModel();
  const retries = options.retries ?? 4;
  const log = options.log ?? (() => {});

  async function once(request: SpokenRequest): Promise<SpokenResponse> {
    let response: Response;
    try {
      response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": API_VERSION,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: request.maxTokens,
          system: request.system,
          messages: [{ role: "user", content: request.prompt }],
        }),
      });
    } catch (error) {
      // A transport failure carries no API text; say so without echoing the request.
      throw new SpokenProviderError("overloaded", `network error calling the text API: ${(error as Error).message}`);
    }

    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 400);
      if (response.status === 401 || response.status === 403) {
        throw new SpokenProviderError("auth", `the text API rejected the credentials (HTTP ${response.status})`);
      }
      if (response.status === 429) throw new SpokenProviderError("rate_limit", `rate limited (HTTP 429) ${detail}`);
      if (response.status >= 500) throw new SpokenProviderError("overloaded", `HTTP ${response.status} ${detail}`);
      throw new SpokenProviderError("api", `HTTP ${response.status} ${detail}`);
    }

    const body = (await response.json()) as {
      content?: { type?: string; text?: string }[];
      stop_reason?: string;
      model?: string;
      usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
    };

    if (body.stop_reason === "refusal") throw new SpokenProviderError("refusal", "the model declined the request");
    if (body.stop_reason === "max_tokens") {
      throw new SpokenProviderError("max_tokens", "the answer was cut off at max_tokens — lower the pages per call");
    }

    const raw = (body.content ?? [])
      .filter((block) => block.type === "text" && typeof block.text === "string")
      .map((block) => block.text as string)
      .join("");
    if (raw.trim() === "") throw new SpokenProviderError("no_output", "the model returned no text");

    const inputTokens =
      (body.usage?.input_tokens ?? 0) +
      (body.usage?.cache_creation_input_tokens ?? 0) +
      (body.usage?.cache_read_input_tokens ?? 0);
    const usage: SpokenUsage = { inputTokens, outputTokens: body.usage?.output_tokens ?? 0 };
    const cost = costOf(body.model ?? model, usage);
    return { raw, usage: cost === undefined ? usage : { ...usage, costUsd: cost } };
  }

  return {
    name: "claude",
    isStub: false,
    model,
    async rewrite(request) {
      let lastError: unknown;
      for (let attempt = 0; attempt <= retries; attempt += 1) {
        try {
          return await once(request);
        } catch (error) {
          lastError = error;
          if (!(error instanceof SpokenProviderError) || !error.retryable || attempt === retries) throw error;
          const waitMs = 1000 * 2 ** attempt + Math.floor(Math.random() * 500);
          log(`  ${error.reason}; retrying in ${(waitMs / 1000).toFixed(1)}s (attempt ${attempt + 1}/${retries})`);
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
      }
      throw lastError;
    },
  };
}

// --------------------------------------------------------------------------
// The stub
// --------------------------------------------------------------------------

/**
 * Marks every stubbed line. U+066D, Arabic five-pointed star: it is in the
 * Arabic block so it survives the script check, it is not a letter so it does
 * not shift the length or sentence counts, and it is impossible to mistake for
 * a real rewrite when reading the draft file.
 */
export const STUB_MARKER = "٭";

/** Enough of a transformation to prove the pipeline moves text, not a dialect model. */
const STUB_SUBSTITUTIONS: readonly [RegExp, string][] = [
  [/جِدًّا|جداً?/gu, "كْتِير"],
  [/مُنْخَفِض|منخفض/gu, "وَاطِي"],
  [/الآن/gu, "هَلَّق"],
];
/** Tanwīn only. The rewrite must stay fully pointed, so the rest of the tashkīl is kept. */
const TANWIN_ONLY = /[ًٌٍ]/g;

/**
 * The offline provider. It reads the page numbers and MSA lines back out of
 * the prompt it was handed and answers in the real response format, so a dry
 * run exercises prompt building, response parsing, validation, state and the
 * draft writer — everything except the vendor.
 *
 * It is therefore COUPLED TO buildBookPrompt's layout: if the `page N` /
 * `  MSA:` lines there change, change the two patterns below with them. That
 * is the cost of a dry run that tests the real parser instead of a mock of it.
 */
export function createStubProvider(model = resolveModel()): SpokenProvider {
  return {
    name: "stub",
    isStub: true,
    model,
    async rewrite(request) {
      const pages: { page: number; spoken: string }[] = [];
      const lines = request.prompt.split("\n");
      let current: number | undefined;
      for (const line of lines) {
        const header = /^page (\d+)$/.exec(line.trim());
        if (header) {
          current = Number(header[1]);
          continue;
        }
        const msa = /^\s*MSA:\s*(".*")\s*$/.exec(line);
        if (msa && current !== undefined) {
          // JSON-quoted in the prompt, so a page with line breaks arrives whole.
          let spoken = JSON.parse(msa[1]) as string;
          for (const [pattern, replacement] of STUB_SUBSTITUTIONS) spoken = spoken.replace(pattern, replacement);
          // Tanwīn goes (it is a case ending); every other mark is KEPT,
          // because the rewrite has to come back fully pointed. The stub
          // cannot invent vowels, so a page whose MSA is unpointed comes back
          // unpointed and the validator rejects it — which is the honest
          // answer, and it is how a dry run shows how much of the corpus
          // arrives with no vowels at all.
          spoken = spoken.replace(TANWIN_ONLY, "");
          pages.push({ page: current, spoken: `${STUB_MARKER} ${spoken}` });
          current = undefined;
        }
      }
      return {
        raw: JSON.stringify({ pages }),
        usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 },
      };
    },
  };
}

/**
 * TEXT_PROVIDER=stub, or --dry-run, selects the stub. Anything else is the
 * vendor, which throws without a key. Deliberately NOT the sibling's
 * "fall back to the mock when no key is set": a silent fallback would fill the
 * real review file with stub rows.
 */
export function createProvider(options: { dryRun: boolean; model?: string; log?: (line: string) => void }): SpokenProvider {
  const chosen = env("TEXT_PROVIDER")?.toLowerCase();
  if (options.dryRun || chosen === "stub" || chosen === "mock") return createStubProvider(options.model ?? resolveModel());
  if (chosen !== undefined && chosen !== "claude" && chosen !== "anthropic") {
    throw new SpokenProviderError("api", `TEXT_PROVIDER=${chosen} is not supported here; use "claude" or "stub"`);
  }
  return createClaudeProvider({ ...(options.model ? { model: options.model } : {}), ...(options.log ? { log: options.log } : {}) });
}
