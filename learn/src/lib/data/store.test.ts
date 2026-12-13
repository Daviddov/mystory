import { describe, expect, it } from "vitest";

import { isSchemaBehind } from "./store";

/**
 * This set is the kind of list that goes wrong by omission, and an omission
 * here is invisible until it is a 500 on a learner's screen. It cost two in a
 * row: PGRST204 was missing, then 42703 was missing.
 *
 * A table or a column can be absent, and each is reported by two codes —
 * PostgREST's when it answers from its schema cache, Postgres's when the query
 * reaches the database. The test is written as that grid so a gap in it looks
 * like a gap.
 */
describe("isSchemaBehind", () => {
  const codes = {
    table: { postgrest: ["PGRST205", "PGRST202"], postgres: ["42P01"] },
    column: { postgrest: ["PGRST204"], postgres: ["42703"] },
  } as const;

  for (const [what, sources] of Object.entries(codes)) {
    for (const [who, list] of Object.entries(sources)) {
      it(`knows a missing ${what} as ${who} reports it`, () => {
        for (const code of list) expect(isSchemaBehind(code)).toBe(true);
      });
    }
  }

  it("covers both reporters for both kinds — the gap that caused this", () => {
    for (const sources of Object.values(codes)) {
      expect(sources.postgrest.length).toBeGreaterThan(0);
      expect(sources.postgres.length).toBeGreaterThan(0);
    }
  });

  it("does not swallow an error that is not about the schema", () => {
    // These must reach the throw: a revoked key or a dropped connection has to
    // be loud, not quietly divert every write into memory.
    for (const code of ["42501", "PGRST301", "08006", "", undefined]) {
      expect(isSchemaBehind(code)).toBe(false);
    }
  });
});
