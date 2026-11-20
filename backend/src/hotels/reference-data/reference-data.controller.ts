import { Controller, Get, Query } from '@nestjs/common';
import { ReferenceDataService } from './reference-data.service';

@Controller('reference-data')
export class ReferenceDataController {
  constructor(private readonly referenceData: ReferenceDataService) {}

  @Get('airports') airports(@Query('search') search?: string) { return this.referenceData.listAirports(search); }
  @Get('countries') countries() { return this.referenceData.listAirportCountryCodes(); }
  @Get('cities') cities() { return this.referenceData.listAirportCityIds(); }
  @Get('currencies') currencies() { return this.referenceData.listValues('currency'); }
  @Get('attractions') attractions() { return this.referenceData.listValues('attraction'); }
}
