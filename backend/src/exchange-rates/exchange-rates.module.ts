import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExchangeRatesController } from './exchange-rates.controller';
import { ExchangeRatesService } from './exchange-rates.service';
import { FxRateCache, FxRateCacheSchema } from './fx-rate-cache.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: FxRateCache.name, schema: FxRateCacheSchema }])],
  controllers: [ExchangeRatesController],
  providers: [ExchangeRatesService],
  exports: [ExchangeRatesService],
})
export class ExchangeRatesModule {}
