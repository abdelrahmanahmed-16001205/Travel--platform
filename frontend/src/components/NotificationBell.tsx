'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

type Notification = { _id: string; title?: string; message?: string; body?: string; read: boolean; createdAt?: string };
export default function NotificationBell() {
  const [items, setItems] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const load = async () => { try { const r = await api<{ items: Notification[] }>('/notifications'); setItems(r.items ?? []); } catch {} };
  useEffect(() => { void load(); }, []);
  const unread = items.filter((n) => !n.read).length;
  const mark = async (id: string) => { try { await api(`/notifications/${id}/read`, { method: 'PATCH' }); setItems((x) => x.map((n) => n._id === id ? { ...n, read: true } : n)); } catch {} };
  return <div className="relative">
    <button type="button" aria-label="Notifications" onClick={() => setOpen((v) => !v)} className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100">
      <span className="text-lg">♢</span>{unread > 0 && <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-4 justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <div className="animate-fade-in absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
      <div className="flex items-center justify-between px-3 py-2"><b className="text-sm">Notifications</b><Link href="/notifications" onClick={() => setOpen(false)} className="text-xs font-semibold text-blue-600">View all</Link></div>
      {items.slice(0, 4).map((n) => <button key={n._id} type="button" onClick={() => void mark(n._id)} className={`block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-50 ${n.read ? 'text-slate-500' : 'bg-blue-50 text-slate-800'}`}><span className="font-semibold">{n.title || 'Travel Platform'}</span><br />{n.message || n.body || 'You have a new notification'}</button>)}
      {!items.length && <p className="p-4 text-center text-sm text-slate-500">You are all caught up.</p>}
    </div>}
  </div>;
}
/* eslint-disable react-hooks/set-state-in-effect */
