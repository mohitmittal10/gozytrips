'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-zinc-950 text-white px-4">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-zinc-900 p-8 text-center space-y-4">
          <h2 className="text-2xl font-bold">Application Error</h2>
          <p className="text-sm text-zinc-400">
            {error?.message ? 'A critical error occurred. Please try reloading.' : 'Something went wrong.'}
          </p>
          <button
            type="button"
            onClick={reset}
            className="px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold cursor-pointer"
          >
            Reload Application
          </button>
        </div>
      </body>
    </html>
  );
}
