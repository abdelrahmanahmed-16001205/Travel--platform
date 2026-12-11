import PublicItineraryDetailPage from '@/components/itinerary/ItineraryDetail';
import { serverGet } from '@/lib/server-api';
import type { Itinerary } from '@/lib/itinerary';

export const revalidate = 60;

type PublicList = { items: { _id?: string; id?: string }[] };

export async function generateStaticParams() {
  const data = await serverGet<PublicList>('/itineraries/public');
  return (data?.items ?? [])
    .map((itinerary) => itinerary._id ?? itinerary.id)
    .filter((id): id is string => Boolean(id))
    .map((id) => ({ id }));
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const itinerary = await serverGet<Itinerary | null>(`/itineraries/public/${id}`);
  return <PublicItineraryDetailPage initialItinerary={itinerary} />;
}
