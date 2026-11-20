import { Schema } from 'mongoose';
import { AuditLogSchema } from '../admin/audit-log.schema';
import { AirlineSchema } from '../airlines/airline.schema';
import { FavouriteSchema } from '../favourites/favourite.schema';
import { FlightBookingSchema } from '../flight-bookings/flight-booking.schema';
import { FlightSchema } from '../flights/flight.schema';
import { HotelBookingSchema } from '../hotel-bookings/hotel-booking.schema';
import { HotelSchema } from '../hotels/hotels/hotel.schema';
import { ItinerarySchema } from '../itineraries/itinerary.schema';
import { MailMessageSchema } from '../mail/mail.schema';
import { NotificationSchema } from '../notifications/notification.schema';
import { PaymentSchema } from '../payments/payment.schema';
import { PostSchema } from '../posts/post.schema';
import { ReportSchema } from '../reports/report.schema';
import { ReviewSchema } from '../reviews/review.schema';
import { UserSchema } from '../users/schemas/user.schema';

const definitions: Array<[string, Schema, string[]]> = [
  ['User', UserSchema, ['name', 'email', 'passwordHash', 'refreshTokenHash', 'mustChangePassword', 'termsAccepted', 'emailVerified', 'phone', 'role', 'status', 'failedLoginAttempts', 'lockUntil', 'preferredCurrency', 'assignedProviderId']],
  ['Airline', AirlineSchema, ['name', 'code', 'logoUrl', 'ownerId', 'active', 'baggagePolicy', 'cancellationPolicy']],
  ['Flight', FlightSchema, ['airlineId', 'flightNumber', 'departureAirport', 'arrivalAirport', 'departureAt', 'arrivalAt', 'cabins', 'status', 'extraBagPrice', 'maxExtraBags', 'cancellationTiers']],
  ['FlightBooking', FlightBookingSchema, ['reference', 'userId', 'flightId', 'cabin', 'seats', 'total', 'status', 'holdExpiresAt', 'passengers', 'seatNumbers', 'policiesAccepted', 'policiesAcceptedAt']],
  ['Hotel', HotelSchema, ['name', 'address', 'city', 'country', 'description', 'photos', 'amenities', 'stars', 'checkInTime', 'checkOutTime', 'moderatorId', 'active', 'reservationVersion', 'rooms', 'cancellationTiers', 'acceptedPayments', 'policyNotes', 'averageRating', 'ratingCount']],
  ['HotelBooking', HotelBookingSchema, ['reference', 'userId', 'hotelId', 'rooms', 'checkIn', 'checkOut', 'total', 'status', 'holdExpiresAt', 'policiesAccepted', 'policiesAcceptedAt']],
  ['Review', ReviewSchema, ['bookingId', 'hotelId', 'userId', 'rating', 'body', 'reply', 'hidden']],
  ['Payment', PaymentSchema, ['userId', 'bookingModel', 'bookingId', 'stripePaymentId', 'amount', 'currency', 'status', 'refundStatus', 'stripeRefundId']],
  ['Itinerary', ItinerarySchema, ['ownerId', 'title', 'countries', 'startDate', 'visibility', 'days', 'linkedBookings', 'clonedFromAuthor', 'hidden']],
  ['Post', PostSchema, ['authorId', 'title', 'body', 'tags', 'images', 'itineraries', 'status', 'likes', 'comments', 'hidden']],
  ['Notification', NotificationSchema, ['userId', 'message', 'type', 'data', 'read']],
  ['Report', ReportSchema, ['reporterId', 'contentType', 'contentId', 'reason', 'status', 'resolvedBy', 'resolution']],
  ['Favourite', FavouriteSchema, ['userId', 'type', 'targetId', 'label', 'subtitle']],
  ['AuditLog', AuditLogSchema, ['adminId', 'action', 'entityType', 'entityId', 'details']],
  ['MailMessage', MailMessageSchema, ['to', 'subject', 'body', 'purpose', 'delivered', 'deliveredAt', 'read']],
];

describe('Mongoose schema definitions', () => {
  test.each(definitions.flatMap(([name, schema, fields]) =>
    fields.map((field) => [`${name}.${field}`, schema, field] as [string, Schema, string]),
  ))('%s path exists', (_label, schema, field) => {
    expect(schema.path(field)).toBeDefined();
  });

  const requiredCases: Array<[string, Schema, string, boolean]> = [
    ['User.name', UserSchema, 'name', true],
    ['User.email', UserSchema, 'email', true],
    ['User.passwordHash', UserSchema, 'passwordHash', true],
    ['User.refreshTokenHash', UserSchema, 'refreshTokenHash', false],
    ['Airline.name', AirlineSchema, 'name', true],
    ['Airline.code', AirlineSchema, 'code', true],
    ['Airline.logoUrl', AirlineSchema, 'logoUrl', false],
    ['Flight.flightNumber', FlightSchema, 'flightNumber', true],
    ['Flight.departureAirport', FlightSchema, 'departureAirport', true],
    ['Flight.arrivalAirport', FlightSchema, 'arrivalAirport', true],
    ['Flight.cabins', FlightSchema, 'cabins', false],
    ['FlightBooking.reference', FlightBookingSchema, 'reference', true],
    ['FlightBooking.seats', FlightBookingSchema, 'seats', true],
    ['FlightBooking.seatNumbers', FlightBookingSchema, 'seatNumbers', false],
    ['Hotel.name', HotelSchema, 'name', true],
    ['Hotel.city', HotelSchema, 'city', true],
    ['Hotel.rooms', HotelSchema, 'rooms', false],
    ['HotelBooking.rooms', HotelBookingSchema, 'rooms', true],
    ['HotelBooking.checkIn', HotelBookingSchema, 'checkIn', true],
    ['Review.rating', ReviewSchema, 'rating', true],
    ['Review.reply', ReviewSchema, 'reply', false],
    ['Payment.stripePaymentId', PaymentSchema, 'stripePaymentId', true],
    ['Payment.refundStatus', PaymentSchema, 'refundStatus', false],
    ['Itinerary.title', ItinerarySchema, 'title', true],
    ['Itinerary.ownerId', ItinerarySchema, 'ownerId', true],
    ['Post.title', PostSchema, 'title', true],
    ['Post.comments', PostSchema, 'comments', false],
    ['Notification.userId', NotificationSchema, 'userId', true],
    ['Report.reason', ReportSchema, 'reason', true],
    ['Report.status', ReportSchema, 'status', false],
    ['Favourite.targetId', FavouriteSchema, 'targetId', true],
    ['AuditLog.action', AuditLogSchema, 'action', true],
    ['MailMessage.purpose', MailMessageSchema, 'purpose', true],
    ['MailMessage.deliveredAt', MailMessageSchema, 'deliveredAt', false],
  ];

  test.each(requiredCases)('%s required flag', (_label, schema, field, required) => {
    expect(Boolean(schema.path(field)?.isRequired)).toBe(required);
  });

  test.each([
    ['User email is unique', UserSchema.path('email')?.options?.unique, true],
    ['Flight code index', AirlineSchema.path('code')?.options?.unique, true],
    ['Flight booking reference unique', FlightBookingSchema.path('reference')?.options?.unique, true],
    ['Hotel booking reference unique', HotelBookingSchema.path('reference')?.options?.unique, true],
    ['Payment stripe id unique', PaymentSchema.path('stripePaymentId')?.options?.unique, true],
    ['Report reason maxlength', ReportSchema.path('reason')?.options?.maxlength, 500],
    ['Post comment body maxlength', PostSchema.path('body')?.options?.maxlength, undefined],
    ['Review rating min', ReviewSchema.path('rating')?.options?.min, 1],
    ['Review rating max', ReviewSchema.path('rating')?.options?.max, 5],
    ['Hotel stars max', HotelSchema.path('stars')?.options?.max, 5],
  ])('%s', (_label, actual, expected) => {
    expect(actual).toBe(expected);
  });
});
