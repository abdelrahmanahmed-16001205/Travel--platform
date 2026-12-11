'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { loginRedirectUrl } from '@/lib/api';
import Loading from './Loading';

export default function ProtectedRoute({
  roles,
  children,
}: {
  roles?: string[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.push(loginRedirectUrl());
    else if (roles && !roles.includes(user.role)) router.push('/');
  }, [user, loading, roles, router]);

  if (loading || !user) return <Loading />;
  if (roles && !roles.includes(user.role)) return <Loading />;
  return <>{children}</>;
}
