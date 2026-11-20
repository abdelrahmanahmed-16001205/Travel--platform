import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { HoldHotelDto } from './dto/hold-hotel.dto';
import { HotelBookingsService } from './hotel-bookings.service';

type Actor = { userId: string; role: Role; assignedProviderId?: string };

@ApiTags('Hotel bookings & reviews')
@Controller('hotel-bookings')
@UseGuards(JwtAuthGuard)
export class HotelBookingsController {
  constructor(private readonly bookings: HotelBookingsService) {}

  @Get()
  @ApiOperation({ summary: 'List your hotel reservations (HTL-20)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  list(@CurrentUser() user: Actor, @Query('page') page = '1', @Query('limit') limit = '10') {
    return this.bookings.list(user.userId, page, limit);
  }

  @Post()
  create(@CurrentUser() user: Actor, @Body() input: HoldHotelDto) {
    return this.bookings.hold(user.userId, input);
  }

  @Post('hold')
  hold(@CurrentUser() user: Actor, @Body() input: HoldHotelDto) {
    return this.bookings.hold(user.userId, input);
  }

  @Post(':id/review')
  @UseGuards(JwtAuthGuard)
  review(
    @Param('id') id: string,
    @CurrentUser() user: Actor,
    @Body() input: { rating: number; body?: string },
  ) {
    return this.bookings.createReview(user.userId, id, input.rating, input.body);
  }

  @Get('mine')
  mine(@CurrentUser() user: Actor) { return this.bookings.mine(user.userId); }

  @Post(':id/cancel')
  cancel(
    @Param('id') id: string,
    @CurrentUser() user: Actor,
    @Body('confirm') confirm: boolean,
  ) { return this.bookings.cancel(user.userId, id, confirm === true); }

  @Get(':id/refund-quote')
  quote(@Param('id') id: string, @CurrentUser() user: Actor) {
    return this.bookings.cancellationQuote(user.userId, id);
  }

  @Get('hotel/:hotelId')
  @UseGuards(RolesGuard)
  @Roles(Role.HOTEL_MODERATOR, Role.ADMIN)
  viewHotelBookings(@Param('hotelId') hotelId: string, @CurrentUser() actor: Actor, @Query('page') page = '1') {
    return this.bookings.forHotel(hotelId, actor, page);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one of your hotel reservations (HTL-20)' })
  detail(@Param('id') id: string, @CurrentUser() user: Actor) {
    return this.bookings.detail(user.userId, id);
  }
}
