'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from './ProtectedRoute';
import FormField from './FormField';
import ErrorBox from './ErrorBox';
import Loading from './Loading';
import { API_BASE, api, errorMessage } from '@/lib/api';

type Itinerary = { _id: string; title: string; countries?: string[]; visibility?: string };
type Props = { idPromise?: Promise<{ id: string }> };
export default function BlogEditorComplete({ idPromise }: Props) {
  return (
    <ProtectedRoute>
      <Editor idPromise={idPromise} />
    </ProtectedRoute>
  );
}
function Editor({ idPromise }: Props) {
  const router = useRouter();
  const [id, setId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [status, setStatus] = useState<'Draft' | 'Published'>('Published');
  const [images, setImages] = useState<string[]>([]);
  const [itineraries, setItineraries] = useState<Itinerary[]>([]);
  const [itineraryId, setItineraryId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(idPromise));
  useEffect(() => {
    void api<Itinerary[]>('/itineraries/mine')
      .then((x) => setItineraries(x.filter((i) => i.visibility === 'Public')))
      .catch(() => {});
    if (idPromise)
      void idPromise
        .then(({ id: postId }) => {
          setId(postId);
          return api<any>(`/posts/${postId}`);
        })
        .then((p) => {
          setTitle(p.title || '');
          setBody(p.body || '');
          setTags((p.tags || []).join(', '));
          setStatus(p.status || 'Draft');
          setImages(p.images || []);
          setItineraryId(p.itineraries?.[0]?._id || p.itineraries?.[0] || '');
        })
        .catch((e) => setError(errorMessage(e)))
        .finally(() => setLoading(false));
  }, [idPromise]);
  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (images.length >= 5) return setError('A post can have up to 5 images.');
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024)
      return setError('Choose a JPG or PNG image up to 5MB.');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const r = await fetch(`${API_BASE}/uploads/image`, { method: 'POST', credentials: 'include', body: fd });
      const data = await r.json();
      if (!r.ok) throw new Error(data.message || 'Upload failed');
      setImages((x) => [...x, data.url]);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const save = async () => {
    if (!title.trim() || !body.trim()) return setError('Title and body are required.');
    setBusy(true);
    setError('');
    try {
      const data = {
        title,
        body,
        tags: tags
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        images,
        status,
      };
      const post = await api<any>(id ? `/posts/${id}` : '/posts', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(data),
      });
      const postId = id || post._id;
      if (itineraryId)
        await api(`/posts/${postId}/itinerary`, { method: 'PATCH', body: JSON.stringify({ itineraryId }) });
      else if (id)
        await api(`/posts/${postId}/itinerary`, { method: 'PATCH', body: JSON.stringify({ itineraryId: null }) });
      router.push(status === 'Published' ? `/blog/${postId}` : '/blog/my');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  if (loading) return <Loading />;
  return (
    <section className="mx-auto max-w-3xl">
      <div className="mb-6">
        <p className="text-sm font-semibold text-blue-600">COMMUNITY EDITOR</p>
        <h1 className="mt-1 text-3xl font-bold">{id ? 'Edit your story' : 'Write a new story'}</h1>
      </div>
      <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <FormField
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="A memorable journey..."
        />
        <div>
          <label className="text-sm font-medium text-slate-700">Story</label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={14}
            className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-blue-600"
            placeholder="Share the details..."
          />
        </div>
        <FormField
          label="Tags"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="food, city-break, tips"
          hint="Up to 5 comma-separated tags"
        />
        <div>
          <label className="text-sm font-medium text-slate-700">Images</label>
          <input type="file" accept="image/png,image/jpeg" onChange={upload} className="mt-2 block text-sm" />
          <div className="mt-2 flex flex-wrap gap-2">
            {images.map((x, i) => (
              <span key={`${x}-${i}`} className="rounded-full bg-slate-100 px-3 py-1 text-xs">
                Image {i + 1}{' '}
                <button type="button" onClick={() => setImages(images.filter((_, j) => j !== i))}>
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
        <div>
          <label className="text-sm font-medium text-slate-700">Linked public itinerary</label>
          <select
            value={itineraryId}
            onChange={(e) => setItineraryId(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">No linked itinerary</option>
            {itineraries.map((i) => (
              <option key={i._id} value={i._id}>
                {i.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-slate-700">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'Draft' | 'Published')}
            className="mt-1.5 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option>Draft</option>
            <option>Published</option>
          </select>
        </div>
        <ErrorBox message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => router.back()} className="rounded-xl border px-4 py-2 text-sm">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void save()}
            className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Save story'}
          </button>
        </div>
      </div>
    </section>
  );
}
