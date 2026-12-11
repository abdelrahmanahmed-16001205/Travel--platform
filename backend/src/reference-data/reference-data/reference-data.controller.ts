import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ReferenceDataService } from './reference-data.service';

@ApiTags('Reference data')
@Controller('reference-data')
export class ReferenceDataController {
  constructor(private readonly referenceData: ReferenceDataService) {}

  @Get('airports')
  @ApiOperation({ summary: 'List airports from the official airport dataset' })
  @ApiQuery({ name: 'search', required: false, example: 'Cairo' })
  airports(@Query('search') search?: string) { return this.referenceData.listAirports(search); }

  @Get('countries')
  @ApiOperation({ summary: 'Country codes from the official Countries.csv dataset' })
  countries() { return this.referenceData.listCountries(); }

  @Get('cities')
  @ApiOperation({ summary: 'City ids from the official Cities.csv dataset' })
  cities() { return this.referenceData.listCities(); }

  @Get('currencies')
  @ApiOperation({ summary: 'Supported currencies (currency codes listed in Countries.csv)' })
  currencies() { return this.referenceData.listValues('currency'); }

  @Get('attractions')
  @ApiOperation({ summary: 'Attractions from the official Attractions.csv dataset' })
  attractions() { return this.referenceData.listValues('attraction'); }

  @Get('values/:category')
  @ApiOperation({ summary: 'Full reference records for country, city, currency or attraction' })
  @ApiParam({ name: 'category', enum: ['country', 'city', 'currency', 'attraction'] })
  values(@Param('category') category: string) { return this.referenceData.listValues(category); }
}

/** Top-level alias so the airport list is also discoverable as /api/airports. */
@ApiTags('Reference data')
@Controller('airports')
export class AirportsController {
  constructor(private readonly referenceData: ReferenceDataService) {}

  @Get()
  @ApiOperation({
    summary: 'List airports (alias of GET /api/reference-data/airports)',
    description: 'The IATA airport dataset loaded from seed-data/airports.csv at startup. Use `search` to filter by code, name, city or country.',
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
