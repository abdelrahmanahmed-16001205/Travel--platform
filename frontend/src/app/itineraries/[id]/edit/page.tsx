'use client';
import { useParams } from 'next/navigation';
import ProtectedRoute from '@/components/ProtectedRoute';
import ItineraryEditor from '@/components/itinerary/ItineraryEditor';

export default function EditItineraryPage() {
  const params = useParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  return (
    <ProtectedRoute>
      <ItineraryEditor id={id} />
    </ProtectedRoute>
  );
}
