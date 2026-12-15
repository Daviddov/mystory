"use client";

import { useEffect } from "react";

/**
 * Tells the server, once, that the learner opened a story of the lesson path.
 * Renders nothing. A server action rather than a write during render, so
 * a prefetch or a re-render never counts as reading.
 */
export default function MarkStep({ mark }: { mark: () => Promise<void> }) {
  useEffect(() => {
    void mark().catch(() => undefined);
    // Once per mount: `mark` is a bound server action and its identity is new
    // on every render of the parent, which is not a new visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
