'use client';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import ErrorBox from './ErrorBox';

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

export default function FavouriteButton({ type, itemId }: { type: string; itemId: string }) {
  const { user } = useAuth();
  const [favId, setFavId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    api<FavouriteList>('/favourites')
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.items ?? res?.data ?? [];
        const found = list.find((f) => String(f.targetId ?? f.itemId) === itemId && (f.type ?? f.targetType) === type);
        setFavId(found ? found._id ?? found.id ?? null : null);
      })
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [user, type, itemId]);

  if (!user) return null;

  const toggle = async () => {
    setBusy(true);
    setError('');
    try {
      if (favId) {
        await api(`/favourites/${favId}`, { method: 'DELETE', body: JSON.stringify({ confirm: true }) });
        setFavId(null);
      } else {
        const res = await api<FavouriteRecord>('/favourites', { method: 'POST', body: JSON.stringify({ type, targetId: itemId }) });
        setFavId(res?._id ?? res?.id ?? res?.favourite?._id ?? null);
      }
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
        onClick={toggle}
        disabled={busy}
        aria-label={favId ? 'Remove from favourites' : 'Add to favourites'}
        className="text-2xl disabled:opacity-50"
      >
        {favId ? '❤️' : '🤍'}
      </button>
    </>
  );
}
