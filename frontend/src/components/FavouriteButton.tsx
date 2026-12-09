'use client';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import ErrorBox from './ErrorBox';
import ConfirmDialog from './ConfirmDialog';

type FavouriteRecord = {
  _id?: string;
  id?: string;
  type?: string;
  targetType?: string;
  targetId?: string;
  itemId?: string;
  favourite?: { _id?: string };
};

type FavouriteList = FavouriteRecord[] | { items?: FavouriteRecord[]; data?: FavouriteRecord[] };

export default function FavouriteButton({
  type,
  itemId,
  targetType,
  targetId,
}: {
  type?: string;
  itemId?: string;
  targetType?: string;
  targetId?: string;
}) {
  const { user } = useAuth();
  const kind = type ?? targetType ?? '';
  const id = itemId ?? targetId ?? '';
  const [favId, setFavId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!user || !kind || !id) return;
    api<FavouriteList>('/favourites')
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.items ?? res?.data ?? [];
        const found = list.find((f) => String(f.targetId ?? f.itemId) === id && (f.type ?? f.targetType) === kind);
        setFavId(found ? found._id ?? found.id ?? null : null);
      })
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [user, kind, id]);

  if (!user || !kind || !id) return null;

  const add = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api<FavouriteRecord>('/favourites', {
        method: 'POST',
        body: JSON.stringify({ type: kind, targetId: id }),
      });
      setFavId(res?._id ?? res?.id ?? res?.favourite?._id ?? null);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setConfirmOpen(false);
    if (!favId) return;
    setBusy(true);
    setError('');
    try {
      await api(`/favourites/${favId}`, { method: 'DELETE', body: JSON.stringify({ confirm: true }) });
      setFavId(null);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ErrorBox message={error} />
      <button
        type="button"
        onClick={() => (favId ? setConfirmOpen(true) : void add())}
        disabled={busy}
        aria-label={favId ? 'Remove from favourites' : 'Add to favourites'}
        className="text-2xl disabled:opacity-50"
      >
        {favId ? '❤️' : '🤍'}
      </button>
      <ConfirmDialog
        open={confirmOpen}
        title="Remove from favourites?"
        message="This item will be removed from your favourites."
        onConfirm={() => void remove()}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
