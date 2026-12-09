'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import BlogCard from './BlogCard';
import Loading from './Loading';
import EmptyState from './EmptyState';
import ErrorBox from './ErrorBox';
type Post = {
  id: string;
  title: string;
  excerpt: string;
  tags: string[];
  author?: { _id?: string; name?: string };
  likeCount: number;
  commentCount: number;
  createdAt: string;
};
export default function BlogListPage() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [tags, setTags] = useState<{ tag: string; count: number }[]>([]);
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    void api<{ tag: string; count: number }[]>('/posts/tags')
      .then(setTags)
      .catch(() => {});
  }, []);
  useEffect(() => {
    setLoading(true);
    void api<{ items: Post[] }>(
      `/posts?search=${encodeURIComponent(search)}&tag=${encodeURIComponent(tag)}&page=${page}`,
    )
      .then((r) => setPosts(r.items || []))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [search, tag, page]);
  const sorted = useMemo(
    () =>
      [...posts].sort((a, b) =>
        sort === 'popular'
          ? b.likeCount + b.commentCount - (a.likeCount + a.commentCount)
          : sort === 'title'
            ? a.title.localeCompare(b.title)
            : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [posts, sort],
  );
  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-blue-600">TRAVEL COMMUNITY</p>
          <h1 className="mt-1 text-4xl font-bold tracking-tight">Stories from the road</h1>
          <p className="mt-2 text-slate-600">Discover routes, local tips, and journeys shared by fellow travelers.</p>
        </div>
        {user && (
          <div className="flex gap-2">
            <Link href="/blog/new" className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">
              Write a post
            </Link>
            <Link
              href="/blog/my"
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
            >
              My posts
            </Link>
          </div>
        )}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search stories or authors..."
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600"
          />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 text-sm"
          >
            <option value="newest">Newest</option>
            <option value="popular">Most discussed</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => {
              setTag('');
              setPage(1);
            }}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${!tag ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}
          >
            All stories
          </button>
          {tags.slice(0, 12).map((x) => (
            <button
              key={x.tag}
              onClick={() => {
                setTag(x.tag);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tag === x.tag ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}
            >
              #{x.tag} ({x.count})
            </button>
          ))}
        </div>
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : sorted.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {sorted.map((p) => (
            <BlogCard key={p.id} post={p} />
          ))}
        </div>
      ) : (
        <EmptyState text="No stories match your search." />
      )}
      <div className="flex justify-center gap-3">
        <button
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
          className="rounded-xl border px-4 py-2 text-sm disabled:opacity-40"
        >
          Previous
        </button>
        <span className="px-3 py-2 text-sm text-slate-500">Page {page}</span>
        <button
          disabled={posts.length < 10}
          onClick={() => setPage(page + 1)}
          className="rounded-xl border px-4 py-2 text-sm disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </section>
  );
}
