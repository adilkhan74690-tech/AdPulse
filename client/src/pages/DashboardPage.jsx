import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Video,
  Image as ImageIcon,
  Loader2,
  Download,
  Copy,
  Check,
  ArrowUpRight,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import MediaUploader from '../components/MediaUploader';
import JobStatusTracker from '../components/JobStatusTracker';
import {
  ASPECT_RATIOS,
  CREDIT_COSTS,
  SAMPLE_PROMPTS,
  VIDEO_DURATIONS,
} from '../lib/constants';
import {
  formatRelativeTime,
  getAspectRatioClass,
  getDownloadFilename,
  getVideoPosterUrl,
} from '../lib/format';

const POLL_INTERVAL_MS = 1200;

const REASON_LABELS = {
  signup_bonus: 'Welcome bonus',
  generation: 'Ad render',
  refund: 'Auto refund',
  purchase: 'Credit pack',
};

export default function DashboardPage() {
  const [searchParams] = useSearchParams();
  const {
    api,
    creditsBalance,
    setCreditsBalance,
    transactions,
    refreshProfile,
    profileError,
  } = useApp();

  const [type, setType] = useState(() =>
    searchParams.get('type') === 'image' ? 'image' : 'video'
  );
  const [prompt, setPrompt] = useState(() => searchParams.get('prompt') || '');
  const [aspectRatio, setAspectRatio] = useState(() => {
    const param = searchParams.get('aspectRatio');
    return ['9:16', '16:9', '1:1'].includes(param) ? param : '9:16';
  });
  const [durationSeconds, setDurationSeconds] = useState(() => {
    const d = Number.parseInt(searchParams.get('duration'), 10);
    return VIDEO_DURATIONS.includes(d) ? d : 6;
  });
  const [referenceImageUrl, setReferenceImageUrl] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [activeJob, setActiveJob] = useState(null);
  const [copied, setCopied] = useState(false);

  const pollTimerRef = useRef(null);

  const requiredCredits = CREDIT_COSTS[type];
  const hasEnoughCredits = creditsBalance === null || creditsBalance >= requiredCredits;
  const isJobRunning = activeJob?.status === 'pending' || activeJob?.status === 'processing';

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!activeJob?.id || !isJobRunning) {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return undefined;
    }

    const pollJob = async () => {
      try {
        const res = await api.getGeneration(activeJob.id);
        setActiveJob(res.generation);

        if (typeof res.creditsBalance === 'number') {
          setCreditsBalance(res.creditsBalance);
        }

        if (res.status === 'completed' || res.status === 'failed') {
          if (pollTimerRef.current) {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          refreshProfile();
        }
      } catch (err) {
        console.error('Polling error:', err);
      }
    };

    pollTimerRef.current = setInterval(pollJob, POLL_INTERVAL_MS);
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [activeJob?.id, isJobRunning, api, setCreditsBalance, refreshProfile]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);

    if (prompt.trim().length < 5) {
      setSubmitError('Describe your ad idea in at least a few words.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createGeneration({
        type,
        prompt: prompt.trim(),
        aspectRatio,
        durationSeconds: type === 'video' ? durationSeconds : undefined,
        referenceImageUrl,
      });

      setCreditsBalance(res.creditsBalance);
      setActiveJob(res.generation);
      refreshProfile();
    } catch (err) {
      setSubmitError(err.message || 'Could not start your render.');
      if (typeof err.data?.creditsBalance === 'number') {
        setCreditsBalance(err.data.creditsBalance);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPrompt = async () => {
    if (!activeJob?.prompt) return;
    await navigator.clipboard.writeText(activeJob.prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = async () => {
    if (!activeJob?.output_url) return;
    const filename = getDownloadFilename(activeJob);
    try {
      const response = await fetch(activeJob.output_url);
      if (!response.ok) throw new Error('Direct download unavailable');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open(activeJob.output_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
      {/* Studio Header */}
      <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Studio
          </h1>
          <p className="mt-1 text-[14px] text-[#A1A1AA]">
            Describe the shot, attach your product, and generate ready-to-post ads.
          </p>
        </div>

        <Link
          to="/gallery"
          className="glass-button inline-flex w-fit items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium"
        >
          Open gallery
          <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
        </Link>
      </div>

      {profileError && (
        <div className="glass mb-6 flex items-center gap-2.5 rounded-2xl border-white/[0.12] px-4 py-3 text-[13px] text-zinc-200">
          <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
          <span>{profileError}</span>
        </div>
      )}

      {/* Split Workspace */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Floating Glass Controls Sidebar */}
        <form
          onSubmit={handleSubmit}
          className="glass-strong lg:col-span-5 rounded-3xl p-5 sm:p-6 space-y-5 h-fit"
        >
          {/* Segmented Pill: Video / Image */}
          <div>
            <label className="mb-2 block text-[12px] font-medium text-zinc-400">
              Format
            </label>
            <div className="grid grid-cols-2 gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1">
              <button
                type="button"
                onClick={() => setType('video')}
                className={`flex items-center justify-center gap-2 rounded-full py-2 text-[13px] font-medium transition ${
                  type === 'video'
                    ? 'bg-white text-zinc-950 shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                Video
              </button>
              <button
                type="button"
                onClick={() => setType('image')}
                className={`flex items-center justify-center gap-2 rounded-full py-2 text-[13px] font-medium transition ${
                  type === 'image'
                    ? 'bg-white text-zinc-950 shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Image
              </button>
            </div>
          </div>

          {/* Prompt */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="adpulse-prompt" className="text-[12px] font-medium text-zinc-400">
                Creative direction
              </label>
              <span className="text-[11px] tabular-nums text-zinc-600">{prompt.length}/1500</span>
            </div>
            <textarea
              id="adpulse-prompt"
              rows={4}
              maxLength={1500}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                type === 'video'
                  ? 'Describe the opening hook, creator vibe, lighting, and spoken line…'
                  : 'Describe the setting, natural light, and product framing…'
              }
              className="w-full resize-none rounded-2xl border border-white/[0.09] bg-white/[0.03] px-4 py-3 text-[13px] leading-relaxed text-white placeholder:text-zinc-500 transition focus:border-white/[0.25] focus:bg-white/[0.05] focus:outline-none"
            />

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS[type].map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPrompt(sample)}
                  className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[11px] font-medium text-zinc-400 transition hover:bg-white/[0.09] hover:text-zinc-200"
                >
                  Idea {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* Segmented Pill: Aspect Ratio */}
          <div>
            <label className="mb-2 block text-[12px] font-medium text-zinc-400">
              Aspect ratio
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1">
              {ASPECT_RATIOS.map((ratio) => {
                const selected = aspectRatio === ratio.value;
                return (
                  <button
                    key={ratio.value}
                    type="button"
                    onClick={() => setAspectRatio(ratio.value)}
                    className={`rounded-full py-2 text-[12px] font-medium transition ${
                      selected
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {ratio.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Video Duration Pills */}
          {type === 'video' && (
            <div>
              <label className="mb-2 block text-[12px] font-medium text-zinc-400">
                Length
              </label>
              <div className="grid grid-cols-4 gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1">
                {VIDEO_DURATIONS.map((sec) => {
                  const selected = durationSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDurationSeconds(sec)}
                      className={`rounded-full py-1.5 text-[12px] font-medium tabular-nums transition ${
                        selected
                          ? 'bg-white text-zinc-950 shadow-sm'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Drag-and-drop glass upload zone */}
          <MediaUploader
            value={referenceImageUrl}
            onChange={setReferenceImageUrl}
            disabled={submitting || isJobRunning}
          />

          {submitError && (
            <p className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-[12px] text-rose-200">
              {submitError}
            </p>
          )}

          {/* Primary Submit CTA */}
          <button
            type="submit"
            disabled={submitting || isJobRunning || !hasEnoughCredits}
            className="btn-primary flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-[14px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Starting…
              </>
            ) : isJobRunning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating your ad…
              </>
            ) : (
              <>
                <span>Create {type}</span>
                <span className="text-zinc-500 font-medium">
                  · {requiredCredits} {requiredCredits === 1 ? 'credit' : 'credits'}
                </span>
              </>
            )}
          </button>

          {!hasEnoughCredits && (
            <p className="text-center text-[12px] text-amber-300/90">
              You have {creditsBalance} {creditsBalance === 1 ? 'credit' : 'credits'} left ({requiredCredits} needed).
            </p>
          )}
        </form>

        {/* Right Live Preview Stage */}
        <div className="lg:col-span-7 space-y-5">
          <div className="glass rounded-3xl p-5 sm:p-6">
            {activeJob && (
              <div className="mb-4">
                <JobStatusTracker job={activeJob} />
              </div>
            )}

            <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-white/[0.06] bg-zinc-950/60 p-6">
              {!activeJob ? (
                <div className="max-w-xs text-center">
                  <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.09] bg-white/[0.04] text-zinc-400">
                    {type === 'video' ? (
                      <Video className="h-5 w-5" />
                    ) : (
                      <ImageIcon className="h-5 w-5" />
                    )}
                  </div>
                  <h2 className="text-[16px] font-semibold text-white">Preview canvas</h2>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-500">
                    Your finished ad will appear right here as soon as it’s ready to download.
                  </p>
                </div>
              ) : activeJob.status === 'completed' && activeJob.output_url ? (
                <div className="w-full space-y-4">
                  <div
                    className={`mx-auto overflow-hidden rounded-2xl border border-white/[0.10] bg-black ${
                      activeJob.aspect_ratio === '9:16' ? 'max-w-[300px]' : 'w-full'
                    } ${getAspectRatioClass(activeJob.aspect_ratio)}`}
                  >
                    {activeJob.type === 'video' ? (
                      <video
                        key={activeJob.output_url}
                        src={activeJob.output_url}
                        poster={getVideoPosterUrl(activeJob)}
                        autoPlay
                        muted
                        loop
                        playsInline
                        controls
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={activeJob.output_url}
                        alt={activeJob.prompt}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2 text-[13px] font-semibold"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className="glass-button inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy prompt
                        </>
                      )}
                    </button>
                    <Link
                      to="/gallery"
                      className="glass-button inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium"
                    >
                      View in gallery
                      <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
                    </Link>
                  </div>
                </div>
              ) : isJobRunning ? (
                <div className="max-w-xs text-center">
                  <Loader2 className="mx-auto mb-4 h-7 w-7 animate-spin text-zinc-200" />
                  <h2 className="text-[15px] font-semibold text-white">
                    {activeJob.status === 'pending' ? 'Queued your ad…' : 'Rendering your ad…'}
                  </h2>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-zinc-500">
                    This usually takes a few seconds. Feel free to browse your gallery while it finishes.
                  </p>
                </div>
              ) : (
                <div className="max-w-xs text-center">
                  <span className="mx-auto mb-3 block h-2.5 w-2.5 rounded-full bg-rose-400" />
                  <h2 className="text-[15px] font-semibold text-white">Couldn’t finish this render</h2>
                  <p className="mt-1.5 text-[12px] text-zinc-500">
                    Your credits were returned automatically. Tweak the prompt and try again.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Minimal Recent Credit Activity */}
          <div className="glass rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[12px] font-medium text-zinc-400">Recent activity</h3>
              <span className="text-[11px] tabular-nums text-zinc-600">
                {typeof creditsBalance === 'number' ? `${creditsBalance} remaining` : ''}
              </span>
            </div>

            {transactions.length === 0 ? (
              <p className="py-3 text-center text-[12px] text-zinc-500">
                No credit activity yet.
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {transactions.slice(0, 5).map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between py-2.5 text-[13px]">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          tx.amount > 0 ? 'bg-emerald-400' : 'bg-zinc-500'
                        }`}
                      />
                      <span className="text-zinc-200">
                        {REASON_LABELS[tx.reason] || tx.reason}
                      </span>
                      <span className="text-[12px] text-zinc-500">
                        {formatRelativeTime(tx.created_at)}
                      </span>
                    </div>
                    <span
                      className={`font-medium tabular-nums ${
                        tx.amount > 0 ? 'text-emerald-400' : 'text-zinc-400'
                      }`}
                    >
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
