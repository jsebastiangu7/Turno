import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { DocumentAppliesTo, DocumentStatus, Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import {
  ReqMeta,
  type RequestMeta,
} from '../common/decorators/request-meta.decorator.js';
import { PaginationQueryDto } from '../common/dto/pagination.dto.js';
import {
  DocumentsService,
  type UploadedFileLike,
} from './documents.service.js';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

class UploadDocumentDto {
  @ApiProperty() @IsUUID() documentTypeId: string;
}

class ReviewDocumentDto {
  @ApiProperty({ enum: ['APROBADO', 'RECHAZADO'] })
  @IsIn(['APROBADO', 'RECHAZADO'])
  decision: 'APROBADO' | 'RECHAZADO';
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

class ReviewQueueDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: DocumentStatus })
  @IsOptional()
  @IsEnum(DocumentStatus)
  status?: DocumentStatus;
  @ApiPropertyOptional({ enum: DocumentAppliesTo })
  @IsOptional()
  @IsEnum(DocumentAppliesTo)
  appliesTo?: DocumentAppliesTo;
}

@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Roles(Role.PERSONA, Role.EMPRESA)
  @Post()
  @ApiOperation({
    summary: 'Cargar o reemplazar un documento legal (PDF/JPG/PNG)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        documentTypeId: { type: 'string' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file: UploadedFileLike,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.documents.upload(user, dto.documentTypeId, file, meta);
  }

  @Roles(Role.PERSONA, Role.EMPRESA)
  @Get('me')
  @ApiOperation({ summary: 'Mis documentos y su estado' })
  mine(@CurrentUser() user: AuthUser) {
    return this.documents.mine(user);
  }

  @Roles(Role.ADMINISTRADOR)
  @Get('review-queue')
  @ApiOperation({ summary: 'Cola de documentos por revisar (administrador)' })
  queue(@Query() q: ReviewQueueDto) {
    return this.documents.reviewQueue(q);
  }

  @Get(':id/url')
  @ApiOperation({
    summary:
      'URL firmada temporal (5 min) para ver el documento: dueño o administrador',
  })
  url(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.documents.downloadUrl(user, id, meta);
  }

  @Roles(Role.ADMINISTRADOR)
  @Post(':id/review')
  @ApiOperation({ summary: 'Aprobar o rechazar un documento (administrador)' })
  review(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDocumentDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.documents.review(user, id, dto.decision, dto.reason, meta);
  }
}
