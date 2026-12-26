import { useState } from 'react';
import { Copy, Check, Download, Trash2, Loader2 } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { formatRelativeTime, getDownloadFilename, getVideoPosterUrl } from '../lib/format';

export default function GenerationCard({ generation, onDelete }) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleCopyPrompt = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(generation.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleDownload = async (e) => {
    e.stopPropagation();
    if (!generation.output_url) return;
    setDownloading(true);
    const filename = getDownloadFilename(generation);

    try {
      const response = await fetch(generation.output_url);
      if (!response.ok) throw new Error('Direct fetch failed');
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(generation.output_url, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloading(false);
    }
  };

  const handleDelete = async (e) => {
    e.stopPropagation();
    if (!onDelete || deleting) return;
    setDeleting(true);
    try {
      await onDelete(generation.id);
    } finally {
      setDeleting(false);
    }
  };

  const isCompleted = generation.status === 'completed' && generation.output_url;
  const isActive = generation.status === 'pending' || generation.status === 'processing';
  const aspectClass =
    generation.aspect_ratio === '9:16'
      ? 'aspect-[3/4]'
      : generation.aspect_ratio === '16:9'
        ? 'aspect-video'
        : 'aspect-square';

  return (
    <article className="glass group relative flex flex-col overflow-hidden rounded-3xl transition duration-300 hover:border-white/[0.16]">
      {/* Media Frame */}
      <div className={`relative ${aspectClass} w-full overflow-hidden bg-zinc-950`}>
        {isCompleted ? (
          generation.type === 'video' ? (
            <video
              src={generation.output_url}
              poster={getVideoPosterUrl(generation)}
              autoPlay
              muted
              loop
              playsInline
              controls
              preload="metadata"
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src={generation.output_url}
              alt={generation.prompt}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              loading="lazy"
            />
          )
        ) : isActive ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-6 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
            <p className="text-[12px] font-medium text-zinc-300">
              {generation.status === 'pending' ? 'Queued…' : 'Creating your ad…'}
            </p>
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-6 text-center">
            <span className="h-2 w-2 rounded-full bg-rose-400 mb-1" />
            <p className="text-[12px] font-medium text-zinc-300">Render failed</p>
            <p className="text-[11px] text-zinc-500 line-clamp-2 max-w-[200px]">
              {generation.credits_cost} {generation.credits_cost === 1 ? 'credit' : 'credits'} returned
            </p>
          </div>
        )}

        {/* Hover-only frosted action bar (always accessible on focus-within / touch) */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-2xl border border-white/[0.12] bg-zinc-950/70 p-1.5 opacity-0 backdrop-blur-2xl transition duration-200 group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!isCompleted || downloading}
              title="Download"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-white px-3 text-[12px] font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={handleCopyPrompt}
              title="Copy prompt"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-white/[0.08] px-3 text-[12px] font-medium text-zinc-100 transition hover:bg-white/[0.16]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copied ? 'Copied' : 'Prompt'}</span>
            </button>
          </div>

          {onDelete && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              title="Delete"
              aria-label="Delete generation"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-50"
            >
              {deleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>

        {/* Subtle format badge top-left */}
        <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/[0.12] bg-zinc-950/60 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200 backdrop-blur-xl">
          {generation.aspect_ratio}
          {generation.type === 'video' && generation.duration_seconds
            ? ` · 0:${String(generation.duration_seconds).padStart(2, '0')}`
            : ''}
        </span>
      </div>

      {/* Minimal Metadata Footer */}
      <div className="flex flex-1 flex-col justify-between gap-3 px-4 py-3.5">
        <p className="text-[13px] leading-snug text-zinc-300 line-clamp-2">
          {generation.prompt}
        </p>
        <div className="flex items-center justify-between text-[11px] text-zinc-500">
          <StatusBadge status={generation.status} />
          <span>{formatRelativeTime(generation.created_at)}</span>
        </div>
      </div>
    </article>
  );
}
