import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Airport, AirportSchema, ReferenceValue, ReferenceValueSchema } from './reference.schema';
import { AirportsController, ReferenceDataController } from './reference-data.controller';
import { ReferenceDataService } from './reference-data.service';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Airport.name, schema: AirportSchema },
    { name: ReferenceValue.name, schema: ReferenceValueSchema },
  ])],
  controllers: [ReferenceDataController, AirportsController],
  providers: [ReferenceDataService],
  exports: [MongooseModule, ReferenceDataService],
})
export class ReferenceDataModule {}
