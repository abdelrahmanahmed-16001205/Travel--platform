import { Itinerary } from './itinerary.schema';
import { buildItineraryPdf } from './itinerary-pdf';

const itinerary = (overrides: Partial<Itinerary> = {}): Itinerary & { _id: unknown } => ({
  _id: '6afdb5a8cbc198d7b789eadd',
  ownerId: '6afdb5a8cbc198d7b789eadd' as never,
  title: 'Egypt Discovery',
  countries: ['EG'],
  startDate: new Date('2027-03-10T00:00:00.000Z'),
  visibility: 'Private',
  hidden: false,
  days: [],
  linkedBookings: [],
  ...overrides,
} as Itinerary & { _id: unknown });

function isPdf(bytes: Uint8Array) {
  return Buffer.from(bytes.slice(0, 5)).toString() === '%PDF-';
}

describe('buildItineraryPdf', () => {
  test.each([
    ['empty itinerary', itinerary()],
    ['single day', itinerary({ days: [{ number: 1, city: 'CAI', notes: 'Arrive', activities: [], budget: [], transport: [] } as never] })],
    ['day with activity', itinerary({ days: [{ number: 1, city: 'CAI', notes: '', activities: [{ name: 'Museum', description: 'Tour', time: '09:00', cost: 20, images: [] }], budget: [], transport: [] } as never] })],
    ['day with budget', itinerary({ days: [{ number: 1, city: 'CAI', notes: '', activities: [], budget: [{ category: 'Food', amount: 10, currency: 'EGP' } as never], transport: [] } as never] })],
    ['day with transport', itinerary({ days: [{ number: 1, city: 'CAI', notes: '', activities: [], budget: [], transport: [{ mode: 'Train', fromCity: 'CAI', toCity: 'LXR', amount: 5, currency: 'EGP' } as never] } as never] })],
    ['multiple countries', itinerary({ countries: ['EG', 'AE'] })],
    ['unicode title', itinerary({ title: 'Cairo - Egypt' })],
    ['long title', itinerary({ title: 'A'.repeat(200) })],
    ['cloned itinerary', itinerary({ clonedFromAuthor: '6afdb5a8cbc198d7b789eadd' as never })],
    ['public itinerary', itinerary({ visibility: 'Public' })],
  ])('generates a valid PDF for %s', async (_label, input) => {
    const bytes = await buildItineraryPdf(input);
    expect(isPdf(bytes)).toBe(true);
    expect(bytes.length).toBeGreaterThan(500);
  });
});
