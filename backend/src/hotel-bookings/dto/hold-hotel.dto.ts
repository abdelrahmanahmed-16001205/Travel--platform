import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsInt, IsMongoId, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class HotelRoomGuestDto {
  @IsMongoId() roomId: string;
  @IsInt() @Min(1) adults: number;
  @IsOptional() @IsInt() @Min(0) children = 0;
}

export class HoldHotelDto {
  @IsMongoId() hotelId: string;
  @IsDateString() checkIn: string;
  @IsDateString() checkOut: string;
  @IsBoolean() policiesAccepted: boolean;
  @IsArray() @ValidateNested({ each: true }) @Type(() => HotelRoomGuestDto)
  rooms: HotelRoomGuestDto[];
}
