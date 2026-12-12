"use client";

// Shown when a page throws (e.g. the backend is down), instead of a blank screen.
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="font-display text-3xl font-extrabold">Something went wrong.</h1>
      <p className="mt-2 text-ink-500">We couldn&apos;t load this page. Try again in a moment.</p>
      <button onClick={reset} className="btn-primary mt-6">
        Try again
      </button>
    </main>
  );
}
