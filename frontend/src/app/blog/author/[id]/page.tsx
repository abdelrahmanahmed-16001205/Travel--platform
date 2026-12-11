import BlogCard from '@/components/BlogCard';
import { serverGet } from '@/lib/server-api';

export const revalidate = 60;

type AuthorPost = { _id?: string; id?: string; title: string };
type AuthorData = { author?: { name?: string } | null; items: AuthorPost[] };
type AuthorSummary = { id: string; name: string; count: number };

export async function generateStaticParams() {
  const authors = await serverGet<AuthorSummary[]>('/posts/authors');
  return (authors ?? []).map((author) => ({ id: author.id }));
}

export default async function AuthorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await serverGet<AuthorData>(`/posts/authors/${id}`);
  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold text-blue-600">TRAVEL WRITER</p>
        <h1 className="mt-1 text-3xl font-bold">{data?.author?.name || 'Author'}</h1>
        <p className="mt-2 text-slate-500">Published stories from this community member.</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {(data?.items ?? []).map((post) => (
          <BlogCard key={post._id ?? post.id} post={post} />
        ))}
      </div>
    </section>
  );
}
