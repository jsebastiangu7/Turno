import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaymentType, RateUnit, ShiftStatus, UniformItem } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const list = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? [...new Set(value.filter((s): s is string => typeof s === 'string').map((s) => s.trim()).filter(Boolean))] : value;

/**
 * Ubicación propia del turno. Con `useCompanyLocation` se copia la sede de la empresa;
 * si no, se indica la dirección del evento/obra y sus coordenadas.
 */
export class ShiftLocationDto {
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() useCompanyLocation?: boolean;
  @ApiPropertyOptional({ example: 'Centro de Convenciones Ágora' }) @IsOptional() @Transform(trim) @IsString() @MaxLength(120) locationName?: string;
  @ApiPropertyOptional() @ValidateIf((o: ShiftLocationDto) => !o.useCompanyLocation) @Transform(trim) @IsString() @MinLength(3) @MaxLength(200) address?: string;
  @ApiPropertyOptional() @ValidateIf((o: ShiftLocationDto) => !o.useCompanyLocation) @Transform(trim) @IsString() @MinLength(2) @MaxLength(80) city?: string;
  @ApiPropertyOptional() @ValidateIf((o: ShiftLocationDto) => !o.useCompanyLocation) @IsNumber() @IsLatitude() lat?: number;
  @ApiPropertyOptional() @ValidateIf((o: ShiftLocationDto) => !o.useCompanyLocation) @IsNumber() @IsLongitude() lng?: number;
}

export class CreateShiftDto {
  @ApiProperty() @IsUUID() sectorId: string;
  @ApiProperty({ example: 'Meseros para evento corporativo' }) @Transform(trim) @IsString() @MinLength(5) @MaxLength(120) title: string;
  @ApiProperty() @Transform(trim) @IsString() @MinLength(10) @MaxLength(3000) description: string;
  @ApiProperty({ example: '2027-01-15T23:00:00.000Z' }) @IsDateString() startsAt: string;
  @ApiProperty({ example: '2027-01-16T05:00:00.000Z' }) @IsDateString() endsAt: string;
  @ApiProperty({ enum: PaymentType }) @IsEnum(PaymentType) paymentType: PaymentType;
  @ApiPropertyOptional({ enum: RateUnit, default: RateUnit.POR_TURNO }) @IsOptional() @IsEnum(RateUnit) rateUnit?: RateUnit;
  @ApiProperty({ example: 120000, description: 'Valor en COP' }) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1000) @Max(100_000_000) amount: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @IsUUID('all', { each: true }) benefitIds?: string[];
  @ApiPropertyOptional({ type: [String], description: 'Requisitos descriptivos (ej. camisa blanca)' })
  @IsOptional() @Transform(list) @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(160, { each: true })
  requirements?: string[];
  @ApiPropertyOptional({ type: [String], description: 'Habilidades deseadas (no bloquean: se muestra el % de coincidencia)' })
  @IsOptional() @Transform(list) @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(40, { each: true })
  requiredSkills?: string[];
  @ApiPropertyOptional({ minimum: 18 }) @IsOptional() @IsInt() @Min(18) @Max(80) minAge?: number;
  @ApiPropertyOptional({ enum: UniformItem, isArray: true, description: 'Prendas de dotación que entrega la empresa' })
  @IsOptional() @IsArray() @ArrayMaxSize(5) @IsEnum(UniformItem, { each: true })
  uniformItems?: UniformItem[];
  @ApiPropertyOptional({ description: 'La dotación se devuelve al terminar el turno' }) @IsOptional() @IsBoolean() uniformReturnable?: boolean;
  @ApiPropertyOptional({ description: 'Qué alimentación se ofrece (ej. almuerzo ejecutivo, refrigerio)' })
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500)
  foodDetails?: string;
  @ApiProperty({ example: 10, description: 'Número de personas requeridas' }) @IsInt() @Min(1) @Max(500) requiredSlots: number;
  @ApiProperty({ type: ShiftLocationDto }) @ValidateNested() @Type(() => ShiftLocationDto) location: ShiftLocationDto;
  @ApiPropertyOptional({ default: true, description: 'Publicar de inmediato (si no, queda en borrador)' }) @IsOptional() @IsBoolean() publish?: boolean;
}

/** Cambios permitidos. Con cupos ocupados solo se editan los campos que no alteran lo pactado. */
export class UpdateShiftDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(5) @MaxLength(120) title?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(10) @MaxLength(3000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() @ArrayMaxSize(20) @IsUUID('all', { each: true }) benefitIds?: string[];
  @ApiPropertyOptional() @IsOptional() @Transform(list) @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) requirements?: string[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(500) requiredSlots?: number;
  @ApiPropertyOptional({ enum: UniformItem, isArray: true }) @IsOptional() @IsArray() @ArrayMaxSize(5) @IsEnum(UniformItem, { each: true }) uniformItems?: UniformItem[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() uniformReturnable?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(500) foodDetails?: string;
  // Solo en borrador:
  @ApiPropertyOptional() @IsOptional() @IsUUID() sectorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startsAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endsAt?: string;
  @ApiPropertyOptional({ enum: PaymentType }) @IsOptional() @IsEnum(PaymentType) paymentType?: PaymentType;
  @ApiPropertyOptional({ enum: RateUnit }) @IsOptional() @IsEnum(RateUnit) rateUnit?: RateUnit;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1000) amount?: number;
  @ApiPropertyOptional() @IsOptional() @Transform(list) @IsArray() @IsString({ each: true }) requiredSkills?: string[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(18) minAge?: number;
  @ApiPropertyOptional({ type: ShiftLocationDto }) @IsOptional() @ValidateNested() @Type(() => ShiftLocationDto) location?: ShiftLocationDto;
}

export class MyShiftsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['activos', 'borradores', 'finalizados', 'todos'] }) @IsOptional() @IsIn(['activos', 'borradores', 'finalizados', 'todos']) view?: string;
}

export class SearchShiftsDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() sectorId?: string;
  @ApiPropertyOptional({ enum: PaymentType }) @IsOptional() @IsEnum(PaymentType) paymentType?: PaymentType;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minAmount?: number;
  @ApiPropertyOptional({ description: 'Distancia máxima opcional (km). Sin ella, se ordena por cercanía sin excluir.' })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.5) @Max(500)
  maxKm?: number;
  @ApiPropertyOptional({ enum: ['ranking', 'distancia', 'fecha', 'pago'] }) @IsOptional() @IsIn(['ranking', 'distancia', 'fecha', 'pago']) sort?: string;
}

export class AdminShiftsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ShiftStatus }) @IsOptional() @IsEnum(ShiftStatus) status?: ShiftStatus;
}
