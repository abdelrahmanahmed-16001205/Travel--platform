'use client';
import ProtectedRoute from '@/components/ProtectedRoute';

export default function AdminPage() {
  return (
    <ProtectedRoute roles={['admin']}>
      <h1 className="text-2xl font-bold">Admin Dashboard</h1>
      <p>Only admins can see this.</p>
    </ProtectedRoute>
  );
}