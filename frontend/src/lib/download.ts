import { API_BASE } from './api';

function safeName(title: string): string {
  return (
    title
      .replace(/[^a-z0-9-_ ]/gi, '')
      .trim()
      .replace(/\s+/g, '-')
      .toLowerCase() || 'itinerary'
  );
}

/** Download an itinerary PDF with the session cookie attached. */
export async function downloadItineraryPdf(id: string, title: string): Promise<void> {
  const response = await fetch(`${API_BASE}/itineraries/${id}/pdf`, { credentials: 'include' });
  if (!response.ok) {
    let message = 'Could not download the itinerary PDF.';
    try {
      const data = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(data?.message)) message = data.message.join(', ');
      else if (typeof data?.message === 'string') message = data.message;
    } catch {
      // Keep the friendly fallback when the server did not return JSON.
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `${safeName(title)}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
