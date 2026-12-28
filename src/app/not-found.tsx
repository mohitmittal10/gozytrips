import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-zinc-900/80 p-8 text-center shadow-xl">
        <p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">404</p>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
          Page not found
        </h1>
        <p className="text-sm text-slate-600 dark:text-zinc-400 mb-6">
          The page or link you requested could not be found or is no longer active.
        </p>
        <Link href="/">
          <Button>Return Home</Button>
        </Link>
      </div>
    </div>
  );
}
