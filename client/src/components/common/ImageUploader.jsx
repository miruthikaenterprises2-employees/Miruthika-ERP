import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Trash2, RefreshCw } from 'lucide-react';
import { resolveAssetUrl } from '../../api/client';

export default function ImageUploader({ existingUrl, file, removed, onSelect, onRemove }) {
  const inputRef = useRef(null);
  const [error, setError] = useState('');

  const localUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    return () => {
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [localUrl]);

  const displaySrc = localUrl || (!removed ? resolveAssetUrl(existingUrl) : null);

  const handleChange = (e) => {
    const selected = e.target.files?.[0];
    e.target.value = '';
    if (!selected) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)) {
      setError('Please choose a JPG, PNG or WEBP image.');
      return;
    }
    if (selected.size > 20 * 1024 * 1024) {
      setError('Please choose an image smaller than 20 MB.');
      return;
    }
    setError('');
    onSelect(selected);
  };

  return (
    <div>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleChange} className="hidden" />
      {displaySrc ? (
        <div className="space-y-3">
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50 max-h-56 flex justify-center">
            <img src={displaySrc} alt="Service preview" className="max-h-56 w-auto max-w-full object-contain" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Change Image
            </button>
            <button
              type="button"
              onClick={() => {
                onRemove();
                setError('');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove Image
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 hover:border-brand-purple hover:bg-brand-purpleLight/40 transition p-6 flex flex-col items-center justify-center text-center gap-2 group"
        >
          <div className="rounded-xl bg-white p-3 shadow-sm text-brand-purple group-hover:scale-105 transition">
            <ImagePlus className="h-6 w-6" />
          </div>
          <span className="text-sm font-semibold text-slate-700">Click to upload Service Image</span>
          <span className="text-xs text-slate-500">JPG, PNG or WEBP • Automatically optimized for local storage</span>
        </button>
      )}
      {error ? <p className="mt-1.5 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
