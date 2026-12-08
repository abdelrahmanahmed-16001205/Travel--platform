'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from './ProtectedRoute';
import { api, errorMessage } from '@/lib/api';
import ErrorBox from './ErrorBox';
import EmptyState from './EmptyState';
import ConfirmDialog from './ConfirmDialog';
type Post = { _id: string; title: string; status: 'Draft' | 'Published' };
export default function MyPostsPage() {
  return (
    <ProtectedRoute>
      <MyPosts />
    </ProtectedRoute>
  );
}
function MyPosts() {
  const [items, setItems] = useState<Post[]>([]);
  const [error, setError] = useState('');
  const [del, setDel] = useState('');
  const load = () =>
    void api<Post[]>('/posts/mine')
      .then(setItems)
      .catch((e) => setError(errorMessage(e)));
  useEffect(load, []);
  const publish = async (id: string) => {
    try {
      await api(`/posts/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Published' }) });
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">My posts</h1>
          <p className="mt-1 text-slate-500">Manage drafts and published stories.</p>
        </div>
        <Link href="/blog/new" className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
          New post
        </Link>
      </div>
      <ErrorBox message={error} />
      {items.length ? (
        <div className="space-y-3">
          {items.map((p) => (
            <div
              key={p._id}
              className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div>
                <span className="text-xs font-bold text-blue-600">{p.status}</span>
                <h2 className="mt-1 font-bold">{p.title}</h2>
              </div>
              <div className="flex gap-2">
                {p.status === 'Draft' && (
                  <button
                    onClick={() => void publish(p._id)}
                    className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
                  >
                    Publish
                  </button>
                )}
                <Link href={`/blog/${p._id}/edit`} className="rounded-lg border px-3 py-2 text-sm">
                  Edit
                </Link>
                <button onClick={() => setDel(p._id)} className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState text="You have not written any posts yet." />
      )}
      <ConfirmDialog
        open={Boolean(del)}
        title="Delete this post?"
        onCancel={() => setDel('')}
        onConfirm={async () => {
          try {
            await api(`/posts/${del}`, { method: 'DELETE', body: JSON.stringify({ confirm: true }) });
            setDel('');
            load();
          } catch (e) {
            setError(errorMessage(e));
          }
        }}
      />
    </section>
  );
}
