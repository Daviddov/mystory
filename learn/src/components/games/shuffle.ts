/**
 * A shuffle that gives the same order on the server and in the browser.
 *
 * Items are built in a server component and handed to a client component as
 * props, so `Math.random()` would reorder the buttons during hydration: React
 * would reconcile a different list than it rendered, and a learner could watch
 * the answers jump. Every order here is therefore derived from a seed string —
 * the item id — and is reproducible.
 *
 * Not security, and not meant to be: xorshift32 over a string hash.
 */

/** FNV-1a, 32-bit. Stable across runtimes; that is the whole requirement. */
function hash(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0 || 0x9e3779b9;
}

/** A deterministic 0..1 generator. */
export function seeded(seed: string): () => number {
  let state = hash(seed);
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0x100000000;
  };
}

/** Fisher-Yates with a seeded generator. Returns a new array. */
export function shuffled<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  const random = seeded(seed);
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
