import Link from 'next/link';
type Post = {
  _id?: string;
  id?: string;
  title: string;
  body?: string;
  excerpt?: string;
  tags?: string[];
  images?: string[];
  authorId?: { _id?: string; name?: string } | string;
  author?: { _id?: string; name?: string };
  likeCount?: number;
  commentCount?: number;
  likes?: string[];
  comments?: unknown[];
  createdAt?: string;
  status?: string;
};
export default function BlogCard({ post }: { post: Post }) {
  const id = String(post._id ?? post.id);
  const author = post.author ?? post.authorId;
  const authorId = typeof author === 'string' ? author : author?._id;
  const name = typeof author === 'string' ? 'Author' : author?.name || 'Travel writer';
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-blue-600">
          {post.status || 'Published'}
        </span>
        <time className="text-xs text-slate-400">
          {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : ''}
        </time>
      </div>
      <Link href={`/blog/${id}`} className="mt-2 block text-xl font-bold text-slate-900 hover:text-blue-600">
        {post.title}
      </Link>
      <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{post.excerpt || post.body}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {(post.tags || []).map((tag) => (
          <span key={tag} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
            #{tag}
          </span>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
        {authorId ? (
          <Link href={`/blog/author/${authorId}`} className="font-semibold text-slate-700 hover:text-blue-600">
            By {name}
          </Link>
        ) : (
          <span className="font-semibold text-slate-600">By {name}</span>
        )}
        <span>
          ♡ {post.likeCount ?? post.likes?.length ?? 0} · {post.commentCount ?? post.comments?.length ?? 0} comments
        </span>
      </div>
    </article>
  );
}
