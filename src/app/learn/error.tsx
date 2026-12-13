"use client";

/** Global error boundary. Never renders the error text: it can carry internals. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main style={{ maxWidth: "32rem", margin: "4rem auto", padding: "0 1rem" }}>
      <h1>משהו השתבש</h1>
      <p>אפשר לנסות שוב. אם זה חוזר, כדאי לרענן את הדף.</p>
      <button type="button" onClick={reset}>לנסות שוב</button>
    </main>
  );
}
