'use client';
/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from 'react';
import { API_BASE, assetUrl, errorMessage } from '@/lib/api';
import ErrorBox from './ErrorBox';

type Props = {
  value: string[];
  onChange: (next: string[]) => void;
  max?: number;
  label?: string;
  hint?: string;
  disabled?: boolean;
};

export default function ImageUpload({
  value,
  onChange,
  max = 5,
  label = 'Activity images',
  hint,
  disabled,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [url, setUrl] = useState('');

  const addUrl = () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/\S+$/i.test(trimmed)) {
      setError('Enter an absolute http(s) image URL.');
      return;
    }
    if (value.length >= max) {
      setError(`You can add at most ${max} images.`);
      return;
    }
    setError('');
    onChange([...value, trimmed]);
    setUrl('');
  };

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    if (value.length + files.length > max) {
      setError(`You can add at most ${max} images.`);
      return;
    }
    setError('');
    setUploading(true);
    const uploaded: string[] = [];
    try {
      for (const file of files) {
        if (file.size > 5 * 1024 * 1024) throw new Error('Each image must be 5MB or smaller.');
        const form = new FormData();
        form.append('file', file);
        const response = await fetch(`${API_BASE}/uploads/image`, {
          method: 'POST',
          credentials: 'include',
          body: form,
        });
        const data = (await response.json().catch(() => null)) as { url?: string; message?: string } | null;
        if (!response.ok) throw new Error(data?.message ?? 'Could not upload that image.');
        if (data?.url) uploaded.push(data.url);
      }
      if (uploaded.length) onChange([...value, ...uploaded]);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <span className="text-xs text-slate-500">
          {value.length}/{max} images
        </span>
      </div>

      {value.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {value.map((image, index) => (
            <div
              key={`${image}-${index}`}
              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
            >
              <img src={assetUrl(image)} alt={`Image ${index + 1}`} className="h-24 w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}
                disabled={disabled}
                className="absolute right-1.5 top-1.5 rounded-full bg-slate-950/70 px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-red-600 disabled:opacity-50"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg"
          multiple
          onChange={(event) => void upload(event)}
          disabled={disabled || uploading || value.length >= max}
          className="block text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100 disabled:opacity-60"
        />
        {uploading && <span className="text-xs font-medium text-blue-600">Uploading...</span>}
      </div>

      <div className="flex gap-2">
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="Or paste an image URL"
          disabled={disabled || value.length >= max}
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100"
        />
        <button
          type="button"
          onClick={addUrl}
          disabled={disabled || value.length >= max}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
        >
          Add URL
        </button>
      </div>

      <ErrorBox message={error} />
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  );
}
