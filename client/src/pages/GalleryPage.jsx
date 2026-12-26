import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import GenerationCard from '../components/GenerationCard';

const TYPE_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'video', label: 'Videos' },
  { value: 'image', label: 'Images' },
];

const STATUS_FILTERS = [
  { value: 'all', label: 'All statuses' },
  { value: 'completed', label: 'Ready' },
  { value: 'processing', label: 'Creating' },
  { value: 'pending', label: 'Queued' },
  { value: 'failed', label: 'Failed' },
];

export default function GalleryPage() {
  const { api, refreshProfile } = useApp();

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadGenerations = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await api.listGenerations({
          type: typeFilter,
          status: statusFilter,
          limit: 60,
        });
        setItems(res.items || []);
        setTotal(res.total || 0);
      } catch (err) {
        setError(err.message || 'Could not load your gallery.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [api, typeFilter, statusFilter]
  );

  useEffect(() => {
    loadGenerations();
  }, [loadGenerations]);

  useEffect(() => {
    const hasActiveJobs = items.some(
      (item) => item.status === 'pending' || item.status === 'processing'
    );
    if (!hasActiveJobs) return undefined;

    const timer = setInterval(async () => {
      await loadGenerations(true);
      refreshProfile();
    }, 2500);

    return () => clearInterval(timer);
  }, [items, loadGenerations, refreshProfile]);

  const handleDelete = async (id) => {
    setError(null);
    try {
      await api.deleteGeneration(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      setTotal((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setError(err.message || 'Could not delete this item.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
      {/* Header */}
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Gallery
          </h1>
          <p className="mt-1 text-[14px] text-[#A1A1AA]">
            {total} {total === 1 ? 'ad' : 'ads'} saved in your library. Hover any card to save, copy prompt, or delete.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadGenerations()}
            aria-label="Refresh gallery"
            className="glass-button inline-flex h-9 w-9 items-center justify-center rounded-full"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <Link
            to="/dashboard"
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            New ad
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="glass inline-flex items-center gap-1 rounded-full p-1">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setTypeFilter(f.value)}
              className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition ${
                typeFilter === f.value
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="glass rounded-full bg-transparent px-4 py-2 text-[12px] font-medium text-zinc-200 focus:outline-none focus:border-white/25"
        >
          {STATUS_FILTERS.map((f) => (
            <option key={f.value} value={f.value} className="bg-zinc-900 text-zinc-100">
              {f.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="glass mb-6 rounded-2xl border-rose-500/25 px-4 py-3 text-[13px] text-rose-200">
          {error}
        </div>
      )}

      {/* Grid */}
      {loading ? (
        <div className="flex min-h-[280px] items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
        </div>
      ) : items.length === 0 ? (
        <div className="glass rounded-3xl p-14 text-center">
          <h2 className="text-[17px] font-semibold text-white">Your library is empty</h2>
          <p className="mt-1.5 text-[13px] text-[#A1A1AA]">
            Create your first vertical video or product still in the Studio.
          </p>
          <Link
            to="/dashboard"
            className="btn-primary mt-6 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-semibold"
          >
            Start creating
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((gen) => (
            <GenerationCard
              key={gen.id}
              generation={gen}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
