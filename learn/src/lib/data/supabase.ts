/**
 * Server-side Supabase clients for mystory-learn.
 *
 * The same Supabase project as mystory: books, pages and media are READ from
 * it, and this project writes only to its own three learner tables (see
 * supabase/migrations/0001_learn.sql).
 *
 * Two clients, as in mystory:
 *   getSupabaseAdmin()           service-role key, bypasses row level
 *                                security; the repository functions in this
 *                                folder use it and callers authorise.
 *   createSupabaseServerClient() anon key bound to the request's cookies, so
 *                                row level security applies as the visitor.
 *                                Create one per request; never cache it.
 *
 * "server-only" makes an accidental client import a build error: the
 * service-role key must never reach a browser bundle.
 *
 * Keys are read from the environment and are never logged, never put in an
 * error message and never stored anywhere that gets serialized. The client
 * cache below is keyed by the URL plus a hash of the key, not by the key.
 * Do not read .env.local: .env.example lists the names and the owner pastes
 * the values.
 */
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey?: string;
}

function env(name: string): string | undefined {
  const value = process.env[name];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

/** Null when the project is not configured. Never returns a partial config. */
export function supabaseConfig(): SupabaseConfig | null {
  const url = env("NEXT_PUBLIC_SUPABASE_URL");
  const anonKey = env("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!url || !anonKey) return null;
  return { url, anonKey, serviceRoleKey: env("SUPABASE_SERVICE_ROLE_KEY") };
}

export function isSupabaseConfigured(): boolean {
  return supabaseConfig() !== null;
}

/** FNV-1a. Only used to key the client cache without keeping the key itself. */
function fingerprint(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16);
}

const globalRef = globalThis as typeof globalThis & {
  __mystoryLearnSupabaseAdmin?: { key: string; client: SupabaseClient };
};

/**
 * The service-role client. Memoized on globalThis so dev-server hot reloads do
 * not open a new client per module instance.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const config = supabaseConfig();
  if (!config) {
    throw new Error(
      "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY " +
        "(copy .env.example to .env.local and paste the values from the mystory project).",
    );
  }
  if (!config.serviceRoleKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is required: the server reads books and writes learner rows with it.",
    );
  }
  const key = `${config.url}|${fingerprint(config.serviceRoleKey)}`;
  const cached = globalRef.__mystoryLearnSupabaseAdmin;
  if (cached && cached.key === key) return cached.client;
  const client = createClient(config.url, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  globalRef.__mystoryLearnSupabaseAdmin = { key, client };
  return client;
}

/**
 * An anon-key client bound to the cookies of the current request, so the
 * visitor's own session and the row level security policies of
 * 0001_learn.sql apply. Per request: never cache the result.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase is not configured.");
  const cookieStore = await cookies();
  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Called while rendering a Server Component, where cookies are
          // read-only. Session refresh belongs to the proxy / route handler.
        }
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Query helpers
// ---------------------------------------------------------------------------

export interface DbError {
  code?: string;
  message: string;
  details?: string | null;
}

/** Throws with the PostgREST message only. Never includes a key or a row. */
export function fail(context: string, error: DbError): never {
  throw new Error(`[data] ${context}: ${error.message}${error.code ? ` (${error.code})` : ""}`);
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** PostgREST caps a response at 1000 rows by default. */
export const PAGE_SIZE = 1000;

/** Guards against an endless loop if a page never comes back short. */
const MAX_PAGES = 200;

/**
 * Reads every row of a range-paginated query. The callback must apply a
 * deterministic .order(), otherwise pages can repeat or skip rows.
 */
export async function selectAll<T>(
  context: string,
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: DbError | null }>,
  pageSize: number = PAGE_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  for (let index = 0; index < MAX_PAGES; index += 1) {
    const from = index * pageSize;
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) fail(context, error);
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
  throw new Error(`[data] ${context}: more than ${MAX_PAGES * pageSize} rows; refusing to keep paging.`);
}
