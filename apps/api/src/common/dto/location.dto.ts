import { ApiProperty } from '@nestjs/swagger';
import { IsLatitude, IsLongitude, IsNumber } from 'class-validator';

export class LatLngDto {
  @ApiProperty({ example: 4.6533 }) @IsNumber() @IsLatitude() lat: number;
  @ApiProperty({ example: -74.0836 }) @IsNumber() @IsLongitude() lng: number;
}
