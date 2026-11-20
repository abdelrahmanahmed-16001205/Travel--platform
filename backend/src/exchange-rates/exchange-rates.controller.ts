import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ExchangeRatesService } from './exchange-rates.service';

@ApiTags('Supporting services')
@Controller('exchange-rates')
export class ExchangeRatesController {
  constructor(private readonly rates: ExchangeRatesService) {}

  @Get()
  @ApiOperation({
    summary: 'Retrieve exchange rates from FXRatesAPI',
    description: 'Returns mid-market rates for the requested base currency. When `currencies` is omitted all supported rates are returned. Invalid codes return 400; provider failure returns 503.',
  })
  @ApiQuery({ name: 'base', required: false, example: 'USD' })
  @ApiQuery({ name: 'currencies', required: false, example: 'EUR,GBP,EGP', description: 'Comma-separated ISO currency codes' })
  latest(@Query('base') base = 'USD', @Query('currencies') currencies?: string) {
    return this.rates.getRates(base, currencies);
  }

  @Get('currencies')
  @ApiOperation({ summary: 'List currency codes supported by the exchange-rate provider' })
  currencies() {
    return this.rates.supported();
  }

  @Get('convert')
  @ApiOperation({
    summary: 'Convert an amount between two currencies',
    description: 'Converts using FXRatesAPI rates held by the NestJS backend. `from` and `to` must be three-letter ISO currency codes.',
  })
  @ApiQuery({ name: 'amount', required: true, example: 100 })
  @ApiQuery({ name: 'from', required: true, example: 'USD' })
  @ApiQuery({ name: 'to', required: true, example: 'EUR' })
  convert(
    @Query('amount') amount: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.rates.convert(amount, from, to);
  }
}
