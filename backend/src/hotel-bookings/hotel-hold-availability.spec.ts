import { Types } from 'mongoose';
import { HotelBookingsService } from './hotel-bookings.service';

describe('HotelBookingsService room availability', () => {
  it('rejects a hold when the selected room has no covering availability range', async () => {
    const roomId = new Types.ObjectId();
    const hotelId = new Types.ObjectId();
    const session = {
      withTransaction: jest.fn(async (callback: () => Promise<void>) => callback()),
      endSession: jest.fn(),
    };
    const hotel = {
      _id: hotelId,
      rooms: [{
        _id: roomId,
        active: true,
        roomName: 'Standard',
        maxOccupancy: 2,
        pricePerNight: 100,
        availableRanges: [],
        blockedRanges: [],
      }],
    };
    const hotels = {
      updateOne: jest.fn(),
      findOne: jest.fn().mockReturnValue({
        session: jest.fn().mockResolvedValue(hotel),
      }),
    };
    const bookings = {
      exists: jest.fn(),
      create: jest.fn(),
    };
    const connection = { startSession: jest.fn().mockResolvedValue(session) };
    const service = new HotelBookingsService(
      connection as never,
      hotels as never,
      bookings as never,
      {} as never,
      {} as never,
    );

    await expect(service.hold('user-id', {
      hotelId: String(hotelId),
      checkIn: '2035-07-10',
      checkOut: '2035-07-12',
      rooms: [{ roomId: String(roomId), adults: 1, children: 0 }],
      policiesAccepted: true,
    })).rejects.toThrow('A selected room is not available for those dates');

    expect(bookings.create).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalled();
  });
});
