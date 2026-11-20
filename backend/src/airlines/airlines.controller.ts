import {
  BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException,
  Param, Patch, Post, Put, UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { Type } from 'class-transformer';
import {
  IsArray, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min, MinLength, ValidateNested,
} from 'class-validator';
import { Model } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Airline } from './airline.schema';

class AirlineInput {
  @IsString() @MinLength(1) name: string;
  @IsString() @Matches(/^[A-Za-z0-9]{2,3}$/) code: string;
  @IsOptional() @IsString() logoUrl?: string;
}

class BaggagePolicyInput {
  @IsInt() @Min(0) @Max(10) freeBags: number;
  @IsNumber() @Min(0) bagWeightKg: number;
  @IsNumber() @Min(0) extraBagPrice: number;
  @IsInt() @Min(0) @Max(10) maxExtraBags: number;
  @IsOptional() @IsString() notes?: string;
}

class CancellationTierInput {
  @IsInt() @Min(0) @Max(365) daysBefore: number;
  @IsNumber() @Min(0) @Max(100) refundPercent: number;
}

class CancellationPolicyInput {
  @IsArray() @ValidateNested({ each: true }) @Type(() => CancellationTierInput) tiers: CancellationTierInput[];
}

@ApiTags('Airlines & flights')
@Controller('airlines')
export class AirlinesController {
  constructor(@InjectModel(Airline.name) private readonly airlines: Model<Airline>) {}

  @Get(':id')
  get(@Param('id') id: string) { return this.airlines.findById(id).lean(); }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  create(@Body() body: AirlineInput) {
    return this.airlines.create(body);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MODERATOR)
  async update(
    @Param('id') id: string,
    @Body() body: Partial<AirlineInput>,
    @CurrentUser() actor: { userId: string; role: Role },
  ) {
    const airline = await this.ownedAirline(id, actor);
    return this.airlines.findByIdAndUpdate(airline._id, body, { returnDocument: 'after', runValidators: true });
  }

  @Put(':id/baggage-policy')
  @ApiOperation({
    summary: 'Set an airline baggage and extra-baggage policy (FLT-04, FLT-08)',
    description: 'Only the airline moderator assigned to this airline, or an administrator, may update the policy.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        freeBags: { type: 'integer', example: 1 },
        bagWeightKg: { type: 'number', example: 23 },
        extraBagPrice: { type: 'number', example: 35 },
        maxExtraBags: { type: 'integer', example: 2 },
        notes: { type: 'string', example: 'First bag included in all cabins.' },
      },
      required: ['freeBags', 'bagWeightKg', 'extraBagPrice', 'maxExtraBags'],
    },
  })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MODERATOR)
  async updateBaggagePolicy(
    @Param('id') id: string,
    @Body() body: BaggagePolicyInput,
    @CurrentUser() actor: { userId: string; role: Role },
  ) {
    const airline = await this.ownedAirline(id, actor);
    airline.baggagePolicy = body;
    await airline.save();
    return { airlineId: String(airline._id), baggagePolicy: airline.baggagePolicy };
  }

  @Put(':id/cancellation-policy')
  @ApiOperation({
    summary: 'Set airline cancellation and refund tiers (FLT-09)',
    description: 'Each tier says how many days before departure it applies and what percentage of the fare is refunded.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        tiers: {
          type: 'array',
          example: [{ daysBefore: 14, refundPercent: 100 }, { daysBefore: 3, refundPercent: 50 }, { daysBefore: 0, refundPercent: 0 }],
          items: {
            type: 'object',
            properties: { daysBefore: { type: 'integer' }, refundPercent: { type: 'number' } },
            required: ['daysBefore', 'refundPercent'],
          },
        },
      },
      required: ['tiers'],
    },
  })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.AIRLINE_MODERATOR)
  async updateCancellationPolicy(
    @Param('id') id: string,
    @Body() body: CancellationPolicyInput,
    @CurrentUser() actor: { userId: string; role: Role },
  ) {
    const airline = await this.ownedAirline(id, actor);
    const days = body.tiers.map((tier) => tier.daysBefore);
    if (new Set(days).size !== days.length) throw new BadRequestException('Each days-before threshold can only appear once');
    airline.cancellationPolicy = body.tiers.sort((a, b) => b.daysBefore - a.daysBefore);
    await airline.save();
    return { airlineId: String(airline._id), cancellationPolicy: airline.cancellationPolicy };
  }

  @Get(':id/policies')
  @ApiOperation({ summary: 'Read the baggage and cancellation policies stored for an airline' })
  async policies(@Param('id') id: string) {
    const airline = await this.airlines.findById(id).lean();
    if (!airline) throw new NotFoundException('Airline not found');
    return {
      airlineId: String(airline._id),
      name: airline.name,
      baggagePolicy: airline.baggagePolicy ?? {},
      cancellationPolicy: airline.cancellationPolicy ?? [],
    };
  }

  private async ownedAirline(id: string, actor: { userId: string; role: Role }) {
    const airline = await this.airlines.findById(id);
    if (!airline) throw new NotFoundException('Airline not found');
    if (actor.role === Role.AIRLINE_MODERATOR && actor.userId !== String(airline.ownerId)) {
      throw new ForbiddenException('This airline is not assigned to your account');
    }
    return airline;
  }
}
