import BlogPostPage, { type Post } from '@/components/BlogPostPage';
import { serverGet } from '@/lib/server-api';

export const revalidate = 60;

type PostSummary = { items: { _id?: string; id?: string }[] };

export async function generateStaticParams() {
  const data = await serverGet<PostSummary>('/posts?page=1');
  return (data?.items ?? [])
    .map((post) => post._id ?? post.id)
    .filter((id): id is string => Boolean(id))
    .map((id) => ({ id }));
}

export default async function PostRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = await serverGet<Post | null>(`/posts/${id}`);
  return <BlogPostPage initialPost={post} />;
}
