import {
  ApiProperty,
  ApiPropertyOptional,
  PartialType,
  PickType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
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
const digits = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/[.\s-]/g, '') : value;
const emptyToUndef = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === ''
    ? undefined
    : typeof value === 'string'
      ? value.trim()
      : value;

export const COMPANY_TYPES = [
  'SAS',
  'LTDA',
  'SA',
  'SCA',
  'EU',
  'PERSONA_NATURAL',
  'ESAL',
  'OTRA',
] as const;
const PHONE = /^\+?[0-9 ]{7,20}$/;

export class LegalRepresentativeDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  fullName: string;
  @ApiProperty({ enum: DocumentIdType })
  @IsEnum(DocumentIdType)
  documentType: DocumentIdType;
  @ApiProperty()
  @Transform(trim)
  @Matches(/^[A-Za-z0-9]{5,20}$/, {
    message: 'Documento del representante inválido',
  })
  documentNumber: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(lower)
  @IsEmail()
  email?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @Matches(PHONE, { message: 'Teléfono inválido' })
  phone?: string;
}

export class RegisterCompanyDto {
  @ApiProperty({ description: 'Correo de acceso a la plataforma' })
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
  @MaxLength(200)
  legalName: string;
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  tradeName: string;
  @ApiProperty({ example: '900373913' })
  @Transform(digits)
  @Matches(/^\d{6,15}$/, {
    message: 'NIT inválido (solo números, sin dígito de verificación)',
  })
  nit: string;
  @ApiProperty({ example: '4' })
  @Matches(/^\d$/, { message: 'Dígito de verificación inválido' })
  verificationDigit: string;
  @ApiProperty({ enum: COMPANY_TYPES })
  @IsIn(COMPANY_TYPES)
  companyType: (typeof COMPANY_TYPES)[number];
  @ApiProperty({
    description: 'Actividad económica (código CIIU y descripción)',
    example: '7310 Publicidad',
  })
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  economicActivity: string;
  @ApiProperty() @IsUUID() sectorId: string;
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  address: string;
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city: string;
  @ApiProperty()
  @Transform(trim)
  @Matches(PHONE, { message: 'Teléfono inválido' })
  phone: string;
  @ApiProperty()
  @Transform(lower)
  @IsEmail({}, { message: 'Correo corporativo inválido' })
  corporateEmail: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(emptyToUndef)
  @IsUrl({ require_protocol: false }, { message: 'Sitio web inválido' })
  @MaxLength(200)
  website?: string;

  @ApiProperty({ type: LegalRepresentativeDto })
  @ValidateNested()
  @Type(() => LegalRepresentativeDto)
  legalRepresentative: LegalRepresentativeDto;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  contactName: string;
  @ApiProperty()
  @Transform(trim)
  @Matches(PHONE, { message: 'Teléfono de contacto inválido' })
  contactPhone: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(emptyToUndef)
  @IsEmail()
  contactEmail?: string;

  @ApiProperty({
    type: LatLngDto,
    description: 'Ubicación desde la que normalmente se solicitan los turnos',
  })
  @ValidateNested()
  @Type(() => LatLngDto)
  location: LatLngDto;

  @ApiProperty({ description: 'Aceptación de términos y tratamiento de datos' })
  @IsBoolean()
  acceptTerms: boolean;
}

export class UpdateCompanyDto extends PartialType(
  PickType(RegisterCompanyDto, [
    'tradeName',
    'economicActivity',
    'sectorId',
    'address',
    'city',
    'phone',
    'corporateEmail',
    'website',
    'contactName',
    'contactPhone',
    'contactEmail',
  ] as const),
) {}
