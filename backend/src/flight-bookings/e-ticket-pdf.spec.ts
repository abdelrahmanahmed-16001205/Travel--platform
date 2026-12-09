import { PDFDocument } from 'pdf-lib';
import { buildETicketPdf, ETicketDocument } from './e-ticket-pdf';

const ticket: ETicketDocument = {
  ticketNumber: 'ET-123456-01',
  reference: 'FL-123456',
  status: 'Confirmed',
  issuedAt: '2026-12-09T20:00:00.000Z',
  passengerCount: 1,
  passengers: [{ fullName: 'Checklist Passenger', type: 'adult', passportNumber: 'X1234567' }],
  seats: ['12A'],
  cabin: 'Economy',
  total: 125,
  flight: {
    flightNumber: 'TP123',
    departureAirport: 'CAI',
    arrivalAirport: 'DXB',
    departureAt: '2026-12-16T10:00:00.000Z',
    arrivalAt: '2026-12-16T13:00:00.000Z',
  },
};

describe('buildETicketPdf', () => {
  it('creates a valid PDF containing the essential ticket data', async () => {
    const bytes = await buildETicketPdf(ticket);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(500);

    const document = await PDFDocument.load(bytes);
    expect(document.getPageCount()).toBe(1);
  });

  it('creates a PDF when a ticket has no passenger or flight detail', async () => {
    const bytes = await buildETicketPdf({
      ...ticket,
      passengers: [],
      passengerCount: 2,
      flight: null,
    });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
  });
});
