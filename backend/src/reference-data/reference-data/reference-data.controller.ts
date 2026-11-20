import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ReferenceDataService } from './reference-data.service';

@ApiTags('Reference data')
@Controller('reference-data')
export class ReferenceDataController {
  constructor(private readonly referenceData: ReferenceDataService) {}

  @Get('airports')
  @ApiOperation({ summary: 'List airports from the uploaded dataset' })
  @ApiQuery({ name: 'search', required: false, example: 'Cairo' })
  airports(@Query('search') search?: string) { return this.referenceData.listAirports(search); }
  @Get('countries') countries() { return this.referenceData.listAirportCountryCodes(); }
  @Get('cities') cities() { return this.referenceData.listAirportCityIds(); }
  @Get('currencies') currencies() { return this.referenceData.listValues('currency'); }
  @Get('attractions') attractions() { return this.referenceData.listValues('attraction'); }
}

/** Top-level alias so the airport list is also discoverable as /api/airports. */
@ApiTags('Reference data')
@Controller('airports')
export class AirportsController {
  constructor(private readonly referenceData: ReferenceDataService) {}

  @Get()
  @ApiOperation({
    summary: 'List airports (alias of GET /api/reference-data/airports)',
    description: 'The complete IATA airport dataset loaded from seed-data/airports.csv at startup. Use `search` to filter by code, name, city or country.',
  })
  @ApiQuery({ name: 'search', required: false, example: 'Cairo' })
  list(@Query('search') search?: string) {
    return this.referenceData.listAirports(search);
  }

  @Get(':code')
  @ApiOperation({ summary: 'Get one airport by IATA code' })
  get(@Param('code') code: string) {
    const airport = this.referenceData.findAirport(code);
    if (!airport) throw new NotFoundException('Airport not found');
    return airport;
  }
}
