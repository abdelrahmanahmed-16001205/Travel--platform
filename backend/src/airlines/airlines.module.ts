import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Airline, AirlineSchema } from './airline.schema';
import { AirlinesController } from './airlines.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: Airline.name, schema: AirlineSchema }])],
  controllers: [AirlinesController],
  exports: [MongooseModule],
})
export class AirlinesModule {}
