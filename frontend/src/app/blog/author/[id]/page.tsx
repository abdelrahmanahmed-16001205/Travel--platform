import Link from 'next/link';
import BlogCard from '@/components/BlogCard';
import { serverGet } from '@/lib/server-api';
import { countryName, formatDate } from '@/lib/itinerary';

export const revalidate = 60;

type AuthorPost = { _id?: string; id?: string; title: string };
type AuthorItinerary = { _id: string; title: string; countries?: string[]; startDate?: string; days?: unknown[] };
type AuthorData = {
  author?: { name?: string; createdAt?: string } | null;
  items: AuthorPost[];
  itineraries?: AuthorItinerary[];
};
type AuthorSummary = { id: string; name: string; count: number };

export async function generateStaticParams() {
  const authors = await serverGet<AuthorSummary[]>('/posts/authors');
  return (authors ?? []).map((author) => ({ id: author.id }));
}

export default async function AuthorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await serverGet<AuthorData>(`/posts/authors/${id}`);
  const joined = data?.author?.createdAt
    ? new Date(data.author.createdAt).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' })
    : null;
  const itineraries = data?.itineraries ?? [];
  return (
    <section className="space-y-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold text-blue-600">TRAVEL WRITER</p>
        <h1 className="mt-1 text-3xl font-bold">{data?.author?.name || 'Author'}</h1>
        <p className="mt-2 text-slate-500">
          Published stories and public trips from this community member
          {joined ? ` · Joined ${joined}` : ''}.
        </p>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Published stories ({data?.items?.length ?? 0})</h2>
        {data?.items?.length ? (
          <div className="grid gap-5 md:grid-cols-2">
            {data.items.map((post) => (
              <BlogCard key={post._id ?? post.id} post={post} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            No published stories yet.
          </p>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Public itineraries ({itineraries.length})</h2>
        {itineraries.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {itineraries.map((it) => (
              <Link
                key={it._id}
                href={`/itineraries/${it._id}`}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md"
              >
                <h3 className="font-semibold text-slate-900">{it.title}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {it.startDate ? `Starts ${formatDate(it.startDate)}` : ''} · {it.days?.length ?? 0} day(s)
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  {(it.countries ?? []).map((code) => countryName(code)).join(', ')}
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            No public itineraries yet.
          </p>
        )}
      </div>
    </section>
  );
}
