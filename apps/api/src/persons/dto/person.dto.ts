import {
  ApiProperty,
  ApiPropertyOptional,
  PartialType,
  PickType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DocumentIdType } from '@prisma/client';
import { LatLngDto } from '../../common/dto/location.dto.js';
import { PASSWORD_MESSAGE, PASSWORD_RULE } from '../../auth/dto/auth.dto.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const skillList = ({ value }: { value: unknown }) =>
  Array.isArray(value)
    ? [
        ...new Set(
          value
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean),
        ),
      ]
    : value;

export const SLOTS = ['MANANA', 'TARDE', 'NOCHE', 'MADRUGADA'] as const;

export class AvailabilityDto {
  @ApiProperty({
    description: 'Días disponibles: 1 = lunes … 7 = domingo',
    example: [5, 6, 7],
  })
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  days: number[];

  @ApiProperty({ enum: SLOTS, isArray: true, example: ['TARDE', 'NOCHE'] })
  @IsArray()
  @ArrayMaxSize(4)
  @IsIn(SLOTS, { each: true })
  slots: (typeof SLOTS)[number][];
}

const trimOrUndef = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;
const SIZE = /^[A-Za-z0-9 .\/-]{1,10}$/;
const SIZE_MSG = 'Talla inválida (máx. 10 caracteres)';

/** Tallas y medidas para la dotación. Todas opcionales. */
export class SizesDto {
  @ApiPropertyOptional({ example: 'M' }) @IsOptional() @Transform(trimOrUndef) @Matches(SIZE, { message: SIZE_MSG }) camisa?: string;
  @ApiPropertyOptional({ example: '32' }) @IsOptional() @Transform(trimOrUndef) @Matches(SIZE, { message: SIZE_MSG }) pantalon?: string;
  @ApiPropertyOptional({ example: '40' }) @IsOptional() @Transform(trimOrUndef) @Matches(SIZE, { message: SIZE_MSG }) calzado?: string;
  @ApiPropertyOptional({ example: 'Única' }) @IsOptional() @Transform(trimOrUndef) @Matches(SIZE, { message: SIZE_MSG }) gorra?: string;
  @ApiPropertyOptional({ example: 'L' }) @IsOptional() @Transform(trimOrUndef) @Matches(SIZE, { message: SIZE_MSG }) chaleco?: string;
  @ApiPropertyOptional({ example: 172, description: 'Estatura en cm' }) @IsOptional() @IsInt() @Min(100) @Max(230) estaturaCm?: number;
}

export class RegisterPersonDto {
  @ApiProperty()
  @Transform(lower)
  @IsEmail({}, { message: 'Correo inválido' })
  @MaxLength(254)
  email: string;
  @ApiProperty()
  @IsString()
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  firstName: string;
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  lastName: string;
  @ApiProperty({ enum: DocumentIdType })
  @IsEnum(DocumentIdType)
  documentType: DocumentIdType;
  @ApiProperty()
  @Transform(trim)
  @Matches(/^[A-Za-z0-9]{5,20}$/, { message: 'Número de documento inválido' })
  documentNumber: string;
  @ApiProperty({ example: '1995-04-12' })
  @IsDateString({}, { message: 'Fecha de nacimiento inválida' })
  birthDate: string;
  @ApiProperty()
  @Transform(trim)
  @Matches(/^\+?[0-9 ]{7,20}$/, { message: 'Teléfono inválido' })
  phone: string;
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city: string;
  @ApiProperty({ description: 'Dirección o punto de referencia (privado)' })
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  address: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  occupation?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  experience?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @Transform(skillList)
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  skills?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  sectorIds?: string[];
  @ApiPropertyOptional({ type: AvailabilityDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AvailabilityDto)
  availability?: AvailabilityDto;

  @ApiProperty({
    type: LatLngDto,
    description: 'Ubicación de referencia. Nunca se muestra a otros usuarios.',
  })
  @ValidateNested()
  @Type(() => LatLngDto)
  location: LatLngDto;

  @ApiProperty({
    description:
      'Consentimiento para usar la ubicación en el cálculo de cercanía',
  })
  @IsBoolean()
  locationConsent: boolean;

  @ApiProperty({
    description:
      'Aceptación de términos y tratamiento de datos (Ley 1581 de 2012)',
  })
  @IsBoolean()
  acceptTerms: boolean;
}

export class UpdatePersonDto extends PartialType(
  PickType(RegisterPersonDto, [
    'phone',
    'city',
    'address',
    'occupation',
    'experience',
    'skills',
    'sectorIds',
    'availability',
  ] as const),
) {
  @ApiPropertyOptional({ type: SizesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => SizesDto)
  sizes?: SizesDto;

  @ApiPropertyOptional({
    description:
      'Alergias o restricciones alimentarias. Solo la ven las empresas de turnos con alimentación en los que participes.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  dietaryNotes?: string;
}
