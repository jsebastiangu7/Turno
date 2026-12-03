import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { DocumentAppliesTo } from '@prisma/client';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CatalogItemDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateCatalogItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

const MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

export class DocumentTypeDto {
  @ApiProperty({ example: 'PERSONA_RUT' })
  @Matches(/^[A-Z0-9_]{3,50}$/, {
    message: 'El código usa mayúsculas, números y guion bajo',
  })
  code: string;
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
  @ApiProperty({ enum: DocumentAppliesTo })
  @IsEnum(DocumentAppliesTo)
  appliesTo: DocumentAppliesTo;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isRequired?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ isArray: true, enum: MIMES })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(MIMES, { each: true })
  allowedMime?: string[];
  @ApiPropertyOptional({ description: 'Tamaño máximo en bytes (máx. 15 MB)' })
  @IsOptional()
  @IsInt()
  @Min(10_000)
  @Max(15 * 1024 * 1024)
  maxSizeBytes?: number;
}

export class UpdateDocumentTypeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isRequired?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(MIMES, { each: true })
  allowedMime?: string[];
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(10_000)
  @Max(15 * 1024 * 1024)
  maxSizeBytes?: number;
}
