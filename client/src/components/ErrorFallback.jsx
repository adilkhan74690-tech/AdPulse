import { AlertCircle, RefreshCw, Home } from 'lucide-react';

export default function ErrorFallback({ error, resetError }) {
  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex items-center justify-center p-6">
      <div className="glass-strong max-w-md w-full rounded-3xl p-8 text-center">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-zinc-200">
          <AlertCircle className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-semibold text-white mb-2">Something went wrong</h1>
        <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
          We hit an unexpected issue while loading this view. Try reloading the page.
          {error?.message ? (
            <span className="mt-3 block font-mono text-[11px] text-zinc-400 bg-white/[0.04] border border-white/[0.07] rounded-xl px-3 py-2 break-words">
              {error.message}
            </span>
          ) : null}
        </p>
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (resetError) resetError();
              window.location.reload();
            }}
            className="btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload
          </button>
          <a
            href="/"
            className="glass-button inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium"
          >
            <Home className="h-3.5 w-3.5" />
            Home
          </a>
        </div>
      </div>
    </div>
  );
}
