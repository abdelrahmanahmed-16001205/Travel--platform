import { HotelBookingsService } from './hotel-bookings.service';

describe('HotelBookingsService cancellation', () => {
  const booking = {
    id: 'booking-id',
    _id: 'booking-id',
    status: 'Confirmed',
  };

  it('keeps the booking confirmed when refund processing fails', async () => {
    const bookings = {
      findOne: jest.fn().mockResolvedValue(booking),
      findOneAndUpdate: jest.fn(),
    };
    const payments = {
      refundBooking: jest.fn().mockRejectedValue(new Error('Stripe unavailable')),
    };
    const service = new HotelBookingsService(
      {} as never,
      {} as never,
      bookings as never,
      payments as never,
      {} as never,
    );
    jest.spyOn(service, 'cancellationQuote').mockResolvedValue({
      bookingId: booking.id,
      total: 100,
      refundPercent: 100,
      refundAmount: 100,
    });

    await expect(service.cancel('user-id', booking.id, true)).rejects.toThrow('Stripe unavailable');

    expect(bookings.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
