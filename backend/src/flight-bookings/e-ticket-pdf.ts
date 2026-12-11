import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib';
import { platformCurrencyCode } from '../common/currency';

export type ETicketDocument = {
  ticketNumber: string;
  reference: string;
  status: string;
  issuedAt: string;
  passengerCount: number;
  passengers: { fullName: string; type?: string; passportNumber?: string }[];
  seats: string[];
  cabin: string;
  total?: number;
  flight: {
    flightNumber: string;
    departureAirport: string;
    arrivalAirport: string;
    departureAt: string;
    arrivalAt: string;
  } | null;
  returnFlight?: {
    flightNumber: string;
    departureAirport: string;
    arrivalAirport: string;
    departureAt: string;
    arrivalAt: string;
  } | null;
  returnCabin?: string;
  returnSeats?: string[];
};

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

function clean(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E\n]/g, '?');
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of clean(text).split('\n')) {
    if (!paragraph.trim()) { lines.push(''); continue; }
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
      } else {
        if (line) lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function stamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return clean(value);
  return date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export async function buildETicketPdf(ticket: ETicketDocument): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const muted = rgb(0.42, 0.45, 0.5);
  const ink = rgb(0.1, 0.12, 0.16);
  let y = PAGE_HEIGHT - MARGIN;

  const text = (value: string, size: number, x: number, useBold = false, color = ink) => {
    page.drawText(clean(value), { x, y, size, font: useBold ? bold : font, color });
  };

  text('TRAVEL PLATFORM', 10, MARGIN, true, muted);
  y -= 26;
  text('E-TICKET', 26, MARGIN, true);
  y -= 18;
  text(ticket.ticketNumber, 12, MARGIN, true, muted);
  y -= 28;

  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 1, color: rgb(0.85, 0.87, 0.9) });
  y -= 22;

  const row = (label: string, value: string) => {
    text(label.toUpperCase(), 8, MARGIN, true, muted);
    text(value, 11, MARGIN + 110, false);
    y -= 18;
  };

  row('Booking reference', ticket.reference);
  row('Status', ticket.status);
  row('Passengers', String(ticket.passengerCount));
  row('Cabin', ticket.cabin);
  row('Seats', ticket.seats.length ? ticket.seats.join(', ') : 'Assigned at check-in');
  row('Issued', stamp(ticket.issuedAt));
  if (typeof ticket.total === 'number') row('Total paid', `${ticket.total.toFixed(2)} ${platformCurrencyCode()}`);
  y -= 6;

  if (ticket.flight) {
    text('OUTBOUND FLIGHT', 8, MARGIN, true, muted);
    y -= 16;
    text(ticket.flight.flightNumber, 16, MARGIN, true);
    text(`${ticket.flight.departureAirport} -> ${ticket.flight.arrivalAirport}`, 16, MARGIN + 110, true);
    y -= 22;
    row('Departs', stamp(ticket.flight.departureAt));
    row('Arrives', stamp(ticket.flight.arrivalAt));
    y -= 6;
  }

  if (ticket.returnFlight) {
    text('RETURN FLIGHT', 8, MARGIN, true, muted);
    y -= 16;
    text(ticket.returnFlight.flightNumber, 16, MARGIN, true);
    text(`${ticket.returnFlight.departureAirport} -> ${ticket.returnFlight.arrivalAirport}`, 16, MARGIN + 110, true);
    y -= 22;
    row('Departs', stamp(ticket.returnFlight.departureAt));
    row('Arrives', stamp(ticket.returnFlight.arrivalAt));
    if (ticket.returnCabin) row('Cabin', ticket.returnCabin);
    row('Return seats', ticket.returnSeats?.length ? ticket.returnSeats.join(', ') : 'Assigned at check-in');
    y -= 6;
  }

  text('PASSENGERS', 8, MARGIN, true, muted);
  y -= 14;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 0.7, color: rgb(0.85, 0.87, 0.9) });
  y -= 16;
  text('Name', 9, MARGIN, true, muted);
  text('Type', 9, MARGIN + 250, true, muted);
  text('Passport / ID', 9, MARGIN + 330, true, muted);
  y -= 14;

  const people: { fullName: string; type?: string; passportNumber?: string }[] = ticket.passengers.length
    ? ticket.passengers
    : Array.from({ length: ticket.passengerCount }, (_, index) => ({ fullName: `Passenger ${index + 1}` }));

  for (const passenger of people) {
    if (y < 110) break;
    const lines = wrap(passenger.fullName || 'Passenger', font, 10, 240);
    text(lines[0], 10, MARGIN);
    text((passenger.type || 'adult').toUpperCase(), 9, MARGIN + 250, false, muted);
    text(passenger.passportNumber || '-', 9, MARGIN + 330, false, muted);
    y -= 16;
    for (const extra of lines.slice(1)) {
      text(extra, 10, MARGIN);
      y -= 14;
    }
  }

  y -= 10;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 0.7, color: rgb(0.85, 0.87, 0.9) });
  y -= 16;
  for (const line of wrap('Present this ticket with a valid passport at check-in. Times are shown in UTC; local airport times may differ.', font, 9, CONTENT_WIDTH)) {
    text(line, 9, MARGIN, false, muted);
    y -= 13;
  }

  return pdf.save();
}
