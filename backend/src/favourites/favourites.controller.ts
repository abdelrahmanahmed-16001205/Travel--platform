import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException,
  Param, Post, UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { IsIn, IsMongoId } from 'class-validator';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Flight } from '../flights/flight.schema';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { Itinerary } from '../itineraries/itinerary.schema';
import { Favourite } from './favourite.schema';

class CreateFavouriteInput {
  @IsIn(['flight', 'hotel', 'itinerary']) type: 'flight' | 'hotel' | 'itinerary';
  @IsMongoId() targetId: string;
}

type FavouriteType = 'flight' | 'hotel' | 'itinerary';

@Controller('favourites')
@UseGuards(JwtAuthGuard)
export class FavouritesController {
  constructor(
    @InjectModel(Favourite.name) private readonly favourites: Model<Favourite>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
  ) {}

  @Get()
  async list(@CurrentUser() user: { userId: string }) {
    const favourites = await this.favourites.find({ userId: user.userId }).sort({ createdAt: -1 }).lean();
    const items = await Promise.all(favourites.map(async (favourite) => {
      const live = await this.describe(favourite.type as FavouriteType, String(favourite.targetId), user.userId);
      return {
        ...favourite,
        label: live?.label ?? favourite.label,
        subtitle: live?.subtitle ?? favourite.subtitle,
        target: live?.target ?? null,
        available: Boolean(live),
      };
    }));
    return { items, total: items.length };
  }

  @Post()
  async create(@CurrentUser() user: { userId: string }, @Body() input: CreateFavouriteInput) {
    const live = await this.describe(input.type, input.targetId, user.userId);
    if (!live) throw new NotFoundException(`That ${input.type} is not available to save`);
    const existing = await this.favourites.findOne({ userId: user.userId, type: input.type, targetId: input.targetId });
    if (existing) throw new ConflictException('This item is already in your favourites');
    return this.favourites.create({
      userId: new Types.ObjectId(user.userId),
      type: input.type,
      targetId: new Types.ObjectId(input.targetId),
      label: live.label,
      subtitle: live.subtitle,
    });
  }

  @Delete(':id')
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm removing the favourite to continue');
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid favourite id');
    const removed = await this.favourites.findOneAndDelete({ _id: id, userId: user.userId });
    if (!removed) throw new NotFoundException('Favourite not found');
    return { message: 'Removed from favourites' };
  }

  private async describe(type: FavouriteType, targetId: string, userId: string) {
    if (!Types.ObjectId.isValid(targetId)) return null;
    if (type === 'hotel') {
      const hotel = await this.hotels.findOne({ _id: targetId, active: true })
        .select('name city country stars').lean();
      if (!hotel) return null;
      return {
        label: hotel.name,
        subtitle: `${hotel.city}, ${hotel.country} - ${hotel.stars} star(s)`,
        target: hotel,
      };
    }
    if (type === 'flight') {
      const flight = await this.flights.findOne({ _id: targetId, status: 'Scheduled' })
        .select('flightNumber departureAirport arrivalAirport departureAt arrivalAt').lean();
      if (!flight) return null;
      return {
        label: `${flight.flightNumber} ${flight.departureAirport} -> ${flight.arrivalAirport}`,
        subtitle: `Departs ${new Date(flight.departureAt).toISOString().slice(0, 16).replace('T', ' ')}`,
        target: flight,
      };
    }
    const itinerary = await this.itineraries.findOne({
      _id: targetId,
      hidden: false,
      $or: [{ visibility: 'Public' }, { ownerId: userId }],
    }).select('title countries startDate visibility').lean();
    if (!itinerary) return null;
    return {
      label: itinerary.title,
      subtitle: `${itinerary.countries.join(', ')} - starts ${new Date(itinerary.startDate).toISOString().slice(0, 10)}`,
      target: itinerary,
    };
  }
}
