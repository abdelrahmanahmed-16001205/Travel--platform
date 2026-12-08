'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import BlogCard from '@/components/BlogCard';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
export default function AuthorPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>();
  const [error, setError] = useState('');
  useEffect(() => {
    void api<any>(`/posts/authors/${id}`)
      .then(setData)
      .catch((e) => setError(errorMessage(e)));
  }, [id]);
  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;
  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold text-blue-600">TRAVEL WRITER</p>
        <h1 className="mt-1 text-3xl font-bold">{data.author?.name || 'Author'}</h1>
        <p className="mt-2 text-slate-500">Published stories from this community member.</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {data.items.map((p: any) => (
          <BlogCard key={p._id} post={p} />
        ))}
      </div>
    </section>
  );
}
export const dynamic = 'force-dynamic';
