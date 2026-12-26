import { RotateCcw } from 'lucide-react';
import StatusBadge from './StatusBadge';

const STEPS = [
  { key: 'pending', label: 'Queued' },
  { key: 'processing', label: 'Creating' },
  { key: 'completed', label: 'Ready' },
];

function getStepProgress(status) {
  switch (status) {
    case 'pending':
      return 28;
    case 'processing':
      return 72;
    case 'completed':
      return 100;
    case 'failed':
      return 100;
    default:
      return 0;
  }
}

function getStepState(stepKey, status) {
  if (status === 'failed') {
    return stepKey === 'pending' ? 'done' : stepKey === 'processing' ? 'failed' : 'idle';
  }
  const order = { pending: 0, processing: 1, completed: 2 };
  const current = order[status] ?? 0;
  const idx = order[stepKey];
  if (idx < current || status === 'completed') return 'done';
  if (idx === current) return 'active';
  return 'idle';
}

export default function JobStatusTracker({ job }) {
  if (!job) return null;

  const progress = getStepProgress(job.status);

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3">
          {STEPS.map((step, i) => {
            const state = getStepState(step.key, job.status);
            return (
              <div key={step.key} className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-colors ${
                      state === 'done'
                        ? 'bg-emerald-400'
                        : state === 'active'
                          ? 'bg-white animate-pulse'
                          : state === 'failed'
                            ? 'bg-rose-400'
                            : 'bg-zinc-700'
                    }`}
                  />
                  <span
                    className={`text-[12px] font-medium transition-colors ${
                      state === 'active' || state === 'done'
                        ? 'text-zinc-100'
                        : state === 'failed'
                          ? 'text-rose-300'
                          : 'text-zinc-600'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <span className="h-px w-4 bg-white/[0.08]" />
                )}
              </div>
            );
          })}
        </div>

        <StatusBadge status={job.status} />
      </div>

      {/* Smooth progress bar */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          style={{ width: `${progress}%` }}
          className={`h-full rounded-full transition-all duration-700 ease-out ${
            job.status === 'failed'
              ? 'bg-rose-400/80'
              : job.status === 'completed'
                ? 'bg-emerald-400'
                : 'progress-shimmer'
          }`}
        />
      </div>

      {job.status === 'failed' && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-[12px]">
          <RotateCcw className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-zinc-200">
              {job.error_message || 'This render could not be completed.'}
            </p>
            <p className="text-emerald-400/90 text-[11px]">
              {job.credits_cost} {job.credits_cost === 1 ? 'credit was' : 'credits were'} returned to your balance.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
