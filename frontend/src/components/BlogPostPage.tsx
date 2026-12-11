'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, assetUrl, errorMessage, loginRedirectUrl } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import Loading from './Loading';
import ErrorBox from './ErrorBox';
import ReportButton from './ReportButton';
import ConfirmDialog from './ConfirmDialog';
import EmptyState from './EmptyState';
type Comment = {
  _id: string;
  body: string;
  createdAt: string;
  parentCommentId?: string | { _id?: string };
  likes?: string[];
  userId?: { _id?: string; name?: string } | string;
};
export type Post = {
  _id: string;
  title: string;
  body: string;
  status?: string;
  hidden?: boolean;
  tags?: string[];
  images?: string[];
  likes?: string[];
  comments?: Comment[];
  createdAt: string;
  authorId?: { _id?: string; name?: string } | string;
  itineraries?: { _id: string; title: string; countries?: string[] }[];
};
export default function BlogPostPage({ initialPost = null }: { initialPost?: Post | null }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [post, setPost] = useState<Post | null>(initialPost ?? null);
  const [loaded, setLoaded] = useState(Boolean(initialPost));
  const [comment, setComment] = useState('');
  const [replyText, setReplyText] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [editing, setEditing] = useState('');
  const [editText, setEditText] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState('');
  const [commentPage, setCommentPage] = useState(1);
  const [adminMod, setAdminMod] = useState<{ type: 'post' | 'comment'; id: string; action: 'hide' | 'delete' } | null>(null);
  const [liked, setLiked] = useState(false);
  useEffect(() => {
    if (initialPost) {
      setPost(initialPost);
      // The route may be statically generated/revalidated, so its post can be
      // stale after another user likes or comments. Show it immediately, then
      // always refresh from the API when the page loads in the browser.
      setLoaded(true);
      setLiked(Boolean(initialPost.likes?.some((x) => String(x) === String(user?._id || user?.id))));
    } else {
      setLoaded(false);
    }
    setError('');
    void api<Post | null>(`/posts/${id}`)
      .then((p) => {
        setPost(p);
        setLiked(Boolean(p?.likes?.some((x) => String(x) === String(user?._id || user?.id))));
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoaded(true));
  }, [id, initialPost, user?._id, user?.id]);
  if (error) return <ErrorBox message={error} />;
  if (!loaded) return <Loading />;
  if (!post) return <EmptyState text="This story is not available. It may have been removed, or it is a draft that only its author can read." />;
  const author = typeof post.authorId === 'object' ? post.authorId : undefined;
  const authorId = author?._id || (typeof post.authorId === 'string' ? post.authorId : '');
  const isAuthor = Boolean(user) && String(user?._id || user?.id) === String(authorId);
  const isAdmin = user?.role === 'admin';
  const own = (c: Comment) =>
    Boolean(user && String(typeof c.userId === 'object' ? c.userId._id : c.userId) === String(user._id || user.id));
  const publish = async () => {
    try {
      await api(`/posts/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Published' }) });
      setPost({ ...post, status: 'Published' });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const toggleLike = async () => {
    if (!user) {
      router.push(loginRedirectUrl());
      return;
    }
    try {
      await api(`/posts/${id}/like`, { method: liked ? 'DELETE' : 'POST' });
      setLiked(!liked);
      setPost({ ...post, likes: liked ? (post.likes || []).slice(0, -1) : [...(post.likes || []), 'me'] });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const addComment = async (parentCommentId?: string) => {
    if (!user) {
      router.push(loginRedirectUrl());
      return;
    }
    const body = (parentCommentId ? replyText : comment).trim();
    if (!body) return;
    try {
      const c = await api<Comment>(`/posts/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body, ...(parentCommentId ? { parentCommentId } : {}) }),
      });
      setPost({ ...post, comments: [...(post.comments || []), c] });
      if (parentCommentId) {
        setReplyText('');
        setReplyTo('');
      } else setComment('');
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const toggleCommentLike = async (target: Comment) => {
    const userId = String(user?._id || user?.id || '');
    if (!userId) {
      router.push(loginRedirectUrl());
      return;
    }
    const wasLiked = target.likes?.some((like) => String(like) === userId) ?? false;
    try {
      await api(`/posts/${id}/comments/${target._id}/like`, { method: wasLiked ? 'DELETE' : 'POST' });
      setPost({
        ...post,
        comments: (post.comments || []).map((item) => {
          if (item._id !== target._id) return item;
          const likes = item.likes ?? [];
          return {
            ...item,
            likes: wasLiked
              ? likes.filter((like) => String(like) !== userId)
              : [...likes, userId],
          };
        }),
      });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const saveComment = async (commentId: string) => {
    try {
      const c = await api<Comment>(`/posts/${id}/comments/${commentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: editText }),
      });
      setPost({ ...post, comments: (post.comments || []).map((x) => (x._id === commentId ? c : x)) });
      setEditing('');
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const deleteComment = async () => {
    try {
      await api(`/posts/${id}/comments/${confirm}`, { method: 'DELETE', body: JSON.stringify({ confirm: true }) });
      setPost({
        ...post,
        comments: (post.comments || []).filter((x) => {
          const parentId = typeof x.parentCommentId === 'object'
            ? x.parentCommentId?._id
            : x.parentCommentId;
          return x._id !== confirm && parentId !== confirm;
        }),
      });
      setConfirm('');
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const parentIdOf = (item: Comment) =>
    typeof item.parentCommentId === 'object' ? item.parentCommentId?._id : item.parentCommentId;
  const renderComment = (item: Comment, isReply = false) => {
    const commentLiked = Boolean(user && item.likes?.some((like) =>
      String(like) === String(user._id || user.id)));
    return (
      <div key={item._id} className={`${isReply ? 'ml-5 border-l-2 border-slate-200 pl-4' : ''} border-b border-slate-100 pb-4`}>
        <div className="flex justify-between text-sm">
          <b>{typeof item.userId === 'object' ? item.userId.name || 'Traveler' : 'Traveler'}</b>
          <span className="text-slate-400">{new Date(item.createdAt).toLocaleDateString()}</span>
        </div>
        {editing === item._id ? (
          <div className="mt-2 flex gap-2">
            <input value={editText} onChange={(e) => setEditText(e.target.value)} className="flex-1 rounded-lg border p-2 text-sm" />
            <button type="button" onClick={() => void saveComment(item._id)} className="text-xs font-semibold text-blue-600">Save</button>
          </div>
        ) : <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{item.body}</p>}
        {own(item) && editing !== item._id && (
          <>
            <button type="button" onClick={() => { setEditing(item._id); setEditText(item.body); }} className="mt-2 text-xs text-blue-600">Edit</button>
            <button type="button" onClick={() => setConfirm(item._id)} className="ml-3 mt-2 text-xs text-red-600">Delete</button>
          </>
        )}
        <span className="ml-3"><ReportButton contentType="comment" contentId={item._id} /></span>
        {isAdmin && (
          <span className="ml-3 inline-flex gap-2">
            <button type="button" onClick={() => setAdminMod({ type: 'comment', id: item._id, action: 'hide' })} className="text-xs font-semibold text-amber-700 hover:underline">
              Admin hide
            </button>
            <button type="button" onClick={() => setAdminMod({ type: 'comment', id: item._id, action: 'delete' })} className="text-xs font-semibold text-red-700 hover:underline">
              Admin delete
            </button>
          </span>
        )}
        <div className="mt-2 flex items-center gap-4">
          <button type="button" onClick={() => void toggleCommentLike(item)} className={`text-xs font-semibold ${commentLiked ? 'text-rose-600' : 'text-slate-500 hover:text-rose-600'}`}>
            {commentLiked ? '♥ Liked' : '♡ Like'} · {item.likes?.length ?? 0}
          </button>
          {user && <button type="button" onClick={() => { setReplyTo(replyTo === item._id ? '' : item._id); setReplyText(''); }} className="text-xs font-semibold text-blue-600 hover:text-blue-800">
            {replyTo === item._id ? 'Cancel reply' : 'Reply'}
          </button>}
        </div>
        {replyTo === item._id && user && (
          <div className="mt-3 flex gap-2">
            <input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Write a reply..." className="flex-1 rounded-lg border p-2 text-sm" maxLength={500} />
            <button type="button" onClick={() => void addComment(item._id)} disabled={!replyText.trim()} className="rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white disabled:opacity-50">Reply</button>
          </div>
        )}
      </div>
    );
  };
  return (
    <article className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href="/blog" className="text-sm font-semibold text-blue-600">
          ← Back to blog
        </Link>
        <div className="mt-5 flex items-start justify-between gap-3">
          <div>
            {post.status === 'Draft' && (
              <span className="mb-2 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                Draft
              </span>
            )}
            <h1 className="text-4xl font-bold tracking-tight">{post.title}</h1>
            <p className="mt-3 text-sm text-slate-500">
              By{' '}
              <Link className="font-semibold text-slate-700 hover:text-blue-600" href={`/blog/author/${authorId}`}>
                {author?.name || 'Travel writer'}
              </Link>{' '}
              · {new Date(post.createdAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {isAuthor && (
              <Link href={`/blog/${id}/edit`} className="text-sm font-semibold text-blue-600">
                Edit
              </Link>
            )}
            <ReportButton contentType="post" contentId={id} />
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setAdminMod({ type: 'post', id, action: 'hide' })}
                  className="text-sm font-semibold text-amber-700 hover:underline"
                >
                  Admin hide
                </button>
                <button
                  type="button"
                  onClick={() => setAdminMod({ type: 'post', id, action: 'delete' })}
                  className="text-sm font-semibold text-red-600 hover:underline"
                >
                  Admin delete
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      {isAuthor && post.status === 'Draft' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <p className="text-sm font-medium text-amber-900">
            Draft — only you can see this story. Publish it to share it with the community.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void publish()}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Publish now
            </button>
          </div>
        </div>
      )}
      {post.images?.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {post.images.map((x) => (
            <img key={x} src={assetUrl(x)} alt="" className="max-h-96 w-full rounded-2xl object-cover" />
          ))}
        </div>
      ) : null}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="whitespace-pre-wrap text-base leading-8 text-slate-700">{post.body}</div>
        <div className="mt-6 flex flex-wrap gap-2">
          {(post.tags || []).map((x) => (
            <span key={x} className="rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-700">
              #{x}
            </span>
          ))}
        </div>
        {post.itineraries?.map((itinerary) => (
          <Link
            key={itinerary._id}
            href={`/itineraries/${itinerary._id}`}
            className="mt-6 block rounded-xl border border-blue-100 bg-blue-50 p-4"
          >
            <p className="text-xs font-semibold uppercase text-blue-600">Linked itinerary</p>
            <p className="mt-1 font-semibold text-slate-900">{itinerary.title}</p>
            <p className="text-sm text-slate-600">{itinerary.countries?.join(', ')}</p>
          </Link>
        ))}
        {post.status === 'Published' ? (
          <div className="mt-6 flex items-center gap-4 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => void toggleLike()}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {liked ? '♥ Liked' : '♡ Like'} · {post.likes?.length || 0}
            </button>
          </div>
        ) : (
          <p className="mt-6 border-t border-slate-100 pt-4 text-sm text-slate-500">
            Likes and comments are available after this story is published.
          </p>
        )}
      </div>
      {error && <ErrorBox message={error} />}
      {post.status === 'Published' ? <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold">Comments ({post.comments?.length || 0})</h2>
        {user ? (
          <div className="mt-4 flex gap-2">
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add a comment..."
              className="flex-1 rounded-xl border p-3 text-sm"
            />
            <button
              type="button"
              onClick={() => void addComment()}
              className="rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white"
            >
              Post
            </button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            <button type="button" onClick={() => router.push(loginRedirectUrl())} className="font-semibold text-blue-600 hover:underline">
              Sign in
            </button>{' '}
            to leave a comment or reply.
          </p>
        )}
        {(() => {
          const roots = (post.comments || []).filter((item) => !parentIdOf(item));
          const pageSize = 10;
          const totalPages = Math.max(1, Math.ceil(roots.length / pageSize));
          const current = Math.min(commentPage, totalPages);
          const visible = roots.slice((current - 1) * pageSize, current * pageSize);
          return (
            <>
              <div className="mt-5 space-y-4">
                {visible.map((root) => (
                  <div key={root._id} className="space-y-4">
                    {renderComment(root)}
                    {(post.comments || []).filter((item) => parentIdOf(item) === root._id).map((reply) => renderComment(reply, true))}
                  </div>
                ))}
              </div>
              {roots.length > pageSize && (
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={current <= 1}
                    onClick={() => setCommentPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-xs text-slate-500">Page {current} of {totalPages}</span>
                  <button
                    type="button"
                    disabled={current >= totalPages}
                    onClick={() => setCommentPage((p) => p + 1)}
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          );
        })()}
      </section> : null}
      <ConfirmDialog
        open={Boolean(confirm)}
        title="Delete this comment?"
        onCancel={() => setConfirm('')}
        onConfirm={() => void deleteComment()}
      />
      <ConfirmDialog
        open={Boolean(adminMod)}
        title={`${adminMod?.action === 'hide' ? 'Hide' : 'Delete'} this ${adminMod?.type ?? 'content'}?`}
        message="This moderation action will be logged in the admin audit log."
        onCancel={() => setAdminMod(null)}
        onConfirm={async () => {
          if (!adminMod) return;
          try {
            await api(`/admin/content/${adminMod.type}/${adminMod.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ action: adminMod.action, confirm: true }),
            });
            if (adminMod.type === 'post') router.push('/blog');
            else {
              setPost((curr) =>
                curr
                  ? { ...curr, comments: (curr.comments || []).filter((c) => c._id !== adminMod.id) }
                  : curr,
              );
            }
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setAdminMod(null);
          }
        }}
      />
    </article>
  );
}
