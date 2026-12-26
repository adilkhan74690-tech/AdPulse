import { useRef, useState } from 'react';
import { Upload, X, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function MediaUploader({ value, onChange, disabled = false }) {
  const { api } = useApp();
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = async (file) => {
    if (!file) return;
    setError(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Upload a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('File size must be under 8 MB.');
      return;
    }

    setUploading(true);
    try {
      const result = await api.uploadReferenceImage(file);
      onChange(result.url);
    } catch (err) {
      setError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled || uploading) return;
    handleFile(e.dataTransfer?.files?.[0]);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label className="text-[12px] font-medium text-zinc-400">
          Product photo <span className="text-zinc-600">(optional)</span>
        </label>
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              if (inputRef.current) inputRef.current.value = '';
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition"
          >
            <X className="h-3 w-3" />
            Remove
          </button>
        )}
      </div>

      {value ? (
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.10] bg-white/[0.04] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <img
            src={value}
            alt="Uploaded product"
            className="h-14 w-14 rounded-xl object-cover ring-1 ring-white/10"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-white">Product attached</p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Colors and packaging will stay consistent.
            </p>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !uploading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !disabled && !uploading && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !disabled && !uploading) {
              inputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-5 text-center transition ${
            isDragging
              ? 'border-white/40 bg-white/[0.08]'
              : 'border-white/[0.12] bg-white/[0.02] hover:border-white/[0.24] hover:bg-white/[0.04]'
          } ${disabled || uploading ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-zinc-300 mb-2" />
              <span className="text-[12px] text-zinc-300">Uploading photo…</span>
            </>
          ) : (
            <>
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.04] text-zinc-300">
                <Upload className="h-4 w-4" />
              </div>
              <span className="text-[12px] font-medium text-zinc-200">
                Drop a product photo, or <span className="text-white underline underline-offset-2">browse</span>
              </span>
              <span className="mt-0.5 text-[11px] text-zinc-500">PNG, JPG, WebP up to 8 MB</span>
            </>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        disabled={disabled || uploading}
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {error && <p className="mt-2 text-[11px] text-rose-400">{error}</p>}
    </div>
  );
}
