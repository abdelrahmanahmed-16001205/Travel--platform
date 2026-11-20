import {
  BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Airline } from '../airlines/airline.schema';
import { Flight } from '../flights/flight.schema';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';

type BookingType = 'flight' | 'hotel';

type ProviderPolicy = {
  provider: string;
  description: string;
  baggage: Record<string, unknown>;
  cancellation: { daysBefore: number; refundPercent: number }[];
  timing?: Record<string, unknown>;
};

@ApiTags('Policies & payments')
@Controller('bookings')
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(
    @InjectModel(FlightBooking.name) private readonly flightBookings: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookings: Model<HotelBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
  ) {}

  @Get(':type/:id/policies')
  @ApiOperation({
    summary: 'Read the provider policies that apply to a booking',
    description: 'Returns baggage, cancellation and timing rules plus the recorded policy acceptance. `type` is `flight` or `hotel`; `id` is the booking id.',
  })
  @ApiParam({ name: 'type', example: 'flight', enum: ['flight', 'hotel'] })
  @ApiParam({ name: 'id', example: '6afdb5a8cbc198d7b789eae1' })
  async policies(
    @Param('type') type: string,
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; role: string },
  ) {
    const { booking, policy } = await this.resolve(type, id, user);
    return {
      bookingType: type,
      bookingId: String((booking as unknown as { _id: Types.ObjectId })._id),
      reference: booking.reference,
      status: booking.status,
      total: booking.total,
      policiesAccepted: booking.policiesAccepted,
      policiesAcceptedAt: booking.policiesAcceptedAt ?? null,
      ...policy,
    };
  }

  @Post(':type/:id/accept-policies')
  @HttpPostBody()
  @ApiOperation({
    summary: 'Record acceptance of the policies for a booking',
    description: 'Stores a timestamped acceptance on the booking. Send `{"confirm": true}` after reviewing `GET /api/bookings/:type/:id/policies`.',
  })
  @ApiParam({ name: 'type', example: 'flight', enum: ['flight', 'hotel'] })
  @ApiParam({ name: 'id', example: '6afdb5a8cbc198d7b789eae1' })
  async accept(
    @Param('type') type: string,
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; role: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm that you accept the provider policies');
    const { booking } = await this.resolve(type, id, user);
    booking.policiesAccepted = true;
    booking.policiesAcceptedAt = new Date();
    await booking.save();
    return {
      bookingType: type,
      bookingId: id,
      reference: booking.reference,
      policiesAccepted: booking.policiesAccepted,
      policiesAcceptedAt: booking.policiesAcceptedAt,
    };
  }

  private async resolve(type: string, id: string, user: { userId: string; role: string }) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid booking id');
    if (type !== 'flight' && type !== 'hotel') throw new BadRequestException('Booking type must be flight or hotel');
    const booking = (type === 'flight'
      ? await this.flightBookings.findOne({ _id: id })
      : await this.hotelBookings.findOne({ _id: id })) as (FlightBooking | HotelBooking) & { save(): Promise<unknown> };
    if (!booking) throw new NotFoundException('Booking not found');
    if (String(booking.userId) !== user.userId && user.role !== 'admin') {
      throw new NotFoundException('Booking not found');
    }
    return { booking, policy: await this.policyFor(type, booking) };
  }

  private async policyFor(type: BookingType, booking: FlightBooking | HotelBooking): Promise<ProviderPolicy> {
    if (type === 'flight') {
      const flightBooking = booking as FlightBooking;
      const flight = await this.flights.findById(flightBooking.flightId).populate('airlineId').lean();
      const airline = flight?.airlineId as unknown as Airline | undefined;
      const baggage = airline?.baggagePolicy ?? {
        freeBags: 0, bagWeightKg: 0, extraBagPrice: flight?.extraBagPrice ?? 0, maxExtraBags: flight?.maxExtraBags ?? 0,
      };
      const cancellation = (airline?.cancellationPolicy?.length ? airline.cancellationPolicy : flight?.cancellationTiers) ?? [];
      return {
        provider: airline?.name ?? 'Airline',
        description: 'Baggage allowance, extra-baggage charges and refund tiers agreed before payment.',
        baggage: {
          freeBags: baggage.freeBags ?? 0,
          bagWeightKg: baggage.bagWeightKg ?? 0,
          extraBagPrice: baggage.extraBagPrice ?? flight?.extraBagPrice ?? 0,
          maxExtraBags: baggage.maxExtraBags ?? flight?.maxExtraBags ?? 0,
          cabin: flightBooking.cabin,
        },
        cancellation,
      };
    }

    const hotelBooking = booking as HotelBooking;
    const hotel = await this.hotels.findById(hotelBooking.hotelId).lean();
    return {
      provider: hotel?.name ?? 'Hotel',
      description: 'Check-in/out times, payment terms and refund tiers agreed before payment.',
      baggage: {},
      cancellation: hotel?.cancellationTiers ?? [],
      timing: {
        checkInTime: hotel?.checkInTime ?? '14:00',
        checkOutTime: hotel?.checkOutTime ?? '11:00',
        acceptedPayments: hotel?.acceptedPayments ?? [],
        notes: hotel?.policyNotes ?? '',
        checkIn: new Date(hotelBooking.checkIn).toISOString().slice(0, 10),
        checkOut: new Date(hotelBooking.checkOut).toISOString().slice(0, 10),
      },
    };
  }
}

/** Small decorator alias keeps the generated Swagger body explicit. */
function HttpPostBody() {
  return ApiBody({
    schema: {
      type: 'object',
      properties: { confirm: { type: 'boolean', example: true } },
      required: ['confirm'],
    },
  });
}
