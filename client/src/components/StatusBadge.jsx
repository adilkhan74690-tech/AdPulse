const STATUS_META = {
  pending: {
    label: 'Queued',
    dot: 'bg-amber-400',
    text: 'text-zinc-300',
  },
  processing: {
    label: 'Creating',
    dot: 'bg-sky-400 animate-pulse',
    text: 'text-zinc-200',
  },
  completed: {
    label: 'Ready',
    dot: 'bg-emerald-400',
    text: 'text-zinc-300',
  },
  failed: {
    label: 'Failed',
    dot: 'bg-rose-400',
    text: 'text-zinc-400',
  },
};

export default function StatusBadge({ status, showLabel = true, className = '' }) {
  const meta = STATUS_META[status] || STATUS_META.pending;

  return (
    <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${meta.text} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${meta.dot}`} />
      {showLabel ? meta.label : null}
    </span>
  );
}
