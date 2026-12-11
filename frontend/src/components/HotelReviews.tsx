'use client';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import ErrorBox from './ErrorBox';
import SuccessBox from './SuccessBox';
import Loading from './Loading';
import EmptyState from './EmptyState';
import ConfirmDialog from './ConfirmDialog';
import ReportButton from './ReportButton';

type ReviewUser = { _id?: string; name?: string } | string | null;

type ReviewReply = {
  body?: string;
  repliedAt?: string;
  editedAt?: string;
};

type Review = {
  _id: string;
  bookingId?: string;
  userId?: ReviewUser;
  rating: number;
  body?: string;
  reply?: ReviewReply;
  createdAt?: string;
};

type ReviewsResponse = {
  items: Review[];
  page: number;
  pageSize: number;
  total: number;
  averageRating: number;
  ratingCount: number;
};

type ConfirmState = {
  title: string;
  message: string;
  action: () => Promise<void>;
} | null;

type Props = {
  hotelId: string;
  /** Completed hotel booking id. When present, the signed-in guest can review that stay. */
  bookingId?: string;
  /** Hide the public list (used on the bookings page). */
  showList?: boolean;
  compact?: boolean;
  onChanged?: () => void;
};

function reviewerId(user: ReviewUser): string {
  if (!user) return '';
  return typeof user === 'string' ? user : user._id ?? '';
}

function reviewerName(user: ReviewUser): string {
  if (!user) return 'Guest';
  if (typeof user === 'string') return 'Guest';
  return user.name?.trim() || 'Guest';
}

function Stars({ rating, size = 'text-base' }: { rating: number; size?: string }) {
  const rounded = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className={`${size} tracking-wide text-amber-500`} aria-label={`${rounded} out of 5 stars`}>
      {'\u2605'.repeat(rounded)}
      <span className="text-slate-300">{'\u2605'.repeat(5 - rounded)}</span>
    </span>
  );
}

function formatDay(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function HotelReviews({ hotelId, bookingId, showList = true, compact, onChanged }: Props) {
  const { user } = useAuth();
  const currentUserId = user?._id ?? user?.id ?? '';
  const isAdmin = user?.role === 'admin';
  const canModerate = isAdmin || user?.role === 'hotel_moderator';

  const [data, setData] = useState<ReviewsResponse>({
    items: [],
    page: 1,
    pageSize: 10,
    total: 0,
    averageRating: 0,
    ratingCount: 0,
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [hasReviewed, setHasReviewed] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editBody, setEditBody] = useState('');

  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyMode, setReplyMode] = useState<'create' | 'edit'>('create');
  const [replyBody, setReplyBody] = useState('');

  const [confirm, setConfirm] = useState<ConfirmState>(null);

  const load = async (targetPage = page) => {
    try {
      const res = await api<ReviewsResponse>(`/hotels/${hotelId}/reviews?page=${targetPage}`);
      setData(res);
      if (bookingId) {
        const mine = res.items.some(
          (review) => String(review.bookingId ?? '') === bookingId && reviewerId(review.userId ?? null) === currentUserId,
        );
        if (mine) setHasReviewed(true);
      }
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      setLoading(true);
      try {
        const res = await api<ReviewsResponse>(`/hotels/${hotelId}/reviews?page=${page}`);
        if (!active) return;
        setData(res);
        if (bookingId) {
          const mine = res.items.some(
            (review) =>
              String(review.bookingId ?? '') === bookingId && reviewerId(review.userId ?? null) === currentUserId,
          );
          if (mine) setHasReviewed(true);
        }
      } catch (err: unknown) {
        if (active) setError(errorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [hotelId, page, bookingId, currentUserId]);

  const createReview = async () => {
    if (!bookingId) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(`/reviews/booking/${bookingId}`, {
        method: 'POST',
        body: JSON.stringify({ rating, body: body.trim() }),
      });
      setSuccess('Your review has been published.');
      setHasReviewed(true);
      setBody('');
      setPage(1);
      await load(1);
      onChanged?.();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editingId) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(`/reviews/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ rating: editRating, body: editBody.trim() }),
      });
      setSuccess('Your review has been updated.');
      setEditingId(null);
      await load();
      onChanged?.();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const removeReview = (reviewId: string) => {
    setConfirm({
      title: 'Delete review?',
      message: 'Your review and its rating will be removed from this hotel.',
      action: async () => {
        await api(`/reviews/${reviewId}`, {
          method: 'DELETE',
          body: JSON.stringify({ confirm: true }),
        });
        setSuccess('Your review has been deleted.');
        setHasReviewed(false);
        await load(1);
        setPage(1);
        onChanged?.();
      },
    });
  };

  const openReply = (review: Review, mode: 'create' | 'edit') => {
    setReplyingId(review._id);
    setReplyMode(mode);
    setReplyBody(review.reply?.body ?? '');
  };

  const saveReply = async () => {
    if (!replyingId || !replyBody.trim()) {
      setError('Write a reply before saving.');
      return;
    }
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(`/reviews/${replyingId}/reply`, {
        method: replyMode === 'edit' ? 'PATCH' : 'POST',
        body: JSON.stringify({ body: replyBody.trim() }),
      });
      setSuccess(replyMode === 'edit' ? 'Reply updated.' : 'Reply published.');
      setReplyingId(null);
      setReplyBody('');
      await load();
      onChanged?.();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const removeReply = (reviewId: string) => {
    setConfirm({
      title: 'Delete reply?',
      message: 'The moderator reply will be removed from this review.',
      action: async () => {
        await api(`/reviews/${reviewId}/reply`, {
          method: 'DELETE',
          body: JSON.stringify({ confirm: true }),
        });
        setSuccess('Reply deleted.');
        await load();
        onChanged?.();
      },
    });
  };

  const startEdit = (review: Review) => {
    setEditingId(review._id);
    setEditRating(review.rating);
    setEditBody(review.body ?? '');
  };

  const alreadyReviewed =
    hasReviewed ||
    (bookingId
      ? data.items.some(
          (review) =>
            String(review.bookingId ?? '') === bookingId && reviewerId(review.userId ?? null) === currentUserId,
        )
      : false);

  return (
    <section className={compact ? '' : 'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={compact ? 'text-base font-semibold text-slate-900' : 'text-lg font-semibold text-slate-900'}>
            Guest reviews
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Stars rating={data.averageRating} />
            <span className="text-sm font-semibold text-slate-800">
              {data.ratingCount ? data.averageRating.toFixed(1) : 'No rating yet'}
            </span>
            <span className="text-xs text-slate-500">
              {data.ratingCount} review{data.ratingCount === 1 ? '' : 's'}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <ErrorBox message={error} />
        <SuccessBox message={success} />
      </div>

      {bookingId && !alreadyReviewed && (
        <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
          <h3 className="text-sm font-semibold text-blue-900">Rate your completed stay</h3>
          <p className="mt-0.5 text-xs text-blue-700">Your review helps other travellers choose with confidence.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              Rating
              <select
                value={rating}
                onChange={(event) => setRating(Number(event.target.value))}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>
                    {value} star{value === 1 ? '' : 's'}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => void createReview()}
              disabled={busy}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'Publishing...' : 'Publish review'}
            </button>
          </div>
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Tell other guests about your stay..."
            className="mt-3 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
      )}

      {showList && (
        <div className="mt-5">
          {loading ? (
            <Loading text="Loading reviews..." />
          ) : data.items.length === 0 ? (
            <EmptyState text="No reviews for this hotel yet." />
          ) : (
            <ul className="space-y-4">
              {data.items.map((review) => {
                const mine = reviewerId(review.userId ?? null) === currentUserId && Boolean(currentUserId);
                return (
                  <li key={review._id} className="rounded-2xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Stars rating={review.rating} size="text-sm" />
                          <span className="text-sm font-semibold text-slate-900">
                            {reviewerName(review.userId ?? null)}
                          </span>
                          {mine && (
                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                              Your review
                            </span>
                          )}
                        </div>
                        {review.createdAt && (
                          <p className="mt-0.5 text-xs text-slate-500">{formatDay(review.createdAt)}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                        {mine && editingId !== review._id && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(review)}
                              className="text-blue-600 transition hover:text-blue-800"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => removeReview(review._id)}
                              className="text-red-600 transition hover:text-red-800"
                            >
                              Delete
                            </button>
                          </>
                        )}
                        {!mine && <ReportButton contentType="review" contentId={review._id} />}
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirm({
                                  title: 'Hide this review?',
                                  message: 'Hidden reviews are removed from public view and hotel ratings.',
                                  action: async () => {
                                    await api(`/admin/content/review/${review._id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ action: 'hide', confirm: true }),
                                    });
                                    setSuccess('Review hidden.');
                                    await load();
                                    onChanged?.();
                                  },
                                })
                              }
                              className="text-amber-700 hover:underline"
                            >
                              Admin hide
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirm({
                                  title: 'Delete this review?',
                                  message: 'This permanently deletes the review and recalculates ratings.',
                                  action: async () => {
                                    await api(`/admin/content/review/${review._id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ action: 'delete', confirm: true }),
                                    });
                                    setSuccess('Review deleted.');
                                    await load();
                                    onChanged?.();
                                  },
                                })
                              }
                              className="text-red-700 hover:underline"
                            >
                              Admin delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {editingId === review._id ? (
                      <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
                        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                          Rating
                          <select
                            value={editRating}
                            onChange={(event) => setEditRating(Number(event.target.value))}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          >
                            {[5, 4, 3, 2, 1].map((value) => (
                              <option key={value} value={value}>
                                {value} star{value === 1 ? '' : 's'}
                              </option>
                            ))}
                          </select>
                        </label>
                        <textarea
                          value={editBody}
                          onChange={(event) => setEditBody(event.target.value)}
                          rows={3}
                          maxLength={1000}
                          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void saveEdit()}
                            disabled={busy}
                            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                          >
                            Save changes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      review.body && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{review.body}</p>
                    )}

                    {review.reply?.body && (
                      <div className="mt-3 rounded-xl border-l-4 border-blue-500 bg-blue-50/70 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Hotel response</p>
                          {canModerate && (
                            <div className="flex gap-3 text-xs font-semibold">
                              <button
                                type="button"
                                onClick={() => openReply(review, 'edit')}
                                className="text-blue-700 transition hover:text-blue-900"
                              >
                                Edit reply
                              </button>
                              <button
                                type="button"
                                onClick={() => removeReply(review._id)}
                                className="text-red-600 transition hover:text-red-800"
                              >
                                Delete reply
                              </button>
                            </div>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-line text-sm text-blue-900">{review.reply.body}</p>
                        {review.reply.editedAt && (
                          <p className="mt-1 text-[11px] text-blue-700">Updated {formatDay(review.reply.editedAt)}</p>
                        )}
                      </div>
                    )}

                    {canModerate && !review.reply?.body && (
                      <button
                        type="button"
                        onClick={() => openReply(review, 'create')}
                        className="mt-3 text-xs font-semibold text-blue-600 transition hover:text-blue-800"
                      >
                        Reply as hotel
                      </button>
                    )}

                    {replyingId === review._id && (
                      <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
                        <textarea
                          value={replyBody}
                          onChange={(event) => setReplyBody(event.target.value)}
                          rows={3}
                          maxLength={1000}
                          placeholder="Write a response to this guest..."
                          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void saveReply()}
                            disabled={busy}
                            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                          >
                            {replyMode === 'edit' ? 'Save reply' : 'Publish reply'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyingId(null)}
                            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {data.total > data.pageSize && (
            <div className="mt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                disabled={page <= 1 || loading}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-xs font-medium text-slate-500">
                Page {data.page} of {Math.max(1, Math.ceil(data.total / data.pageSize))}
              </span>
              <button
                type="button"
                onClick={() => setPage((value) => value + 1)}
                disabled={page >= Math.ceil(data.total / data.pageSize) || loading}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const current = confirm;
          setConfirm(null);
          if (!current) return;
          setBusy(true);
          setError('');
          setSuccess('');
          void current
            .action()
            .catch((err: unknown) => setError(errorMessage(err)))
            .finally(() => setBusy(false));
        }}
      />
    </section>
  );
}
