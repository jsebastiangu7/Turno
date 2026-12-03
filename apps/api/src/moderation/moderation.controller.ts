import {
  Body,
  ConflictException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CommentStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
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

class QueueQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CommentStatus })
  @IsOptional()
  @IsEnum(CommentStatus)
  status?: CommentStatus;
}

class DecisionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

/**
 * Moderación de comentarios. REGLA CRÍTICA:
 * - Solo ADMINISTRADOR ve la cola y decide.
 * - Aprobar/rechazar un comentario NUNCA toca el puntaje (Rating.score) ni el promedio.
 */
@ApiTags('moderation')
@ApiBearerAuth()
@Roles(Role.ADMINISTRADOR)
@Controller('moderation')
export class ModerationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('comments')
  @ApiOperation({ summary: 'Cola de comentarios por moderar' })
  async queue(@Query() q: QueueQueryDto) {
    const where = { status: q.status ?? CommentStatus.PENDIENTE_MODERACION };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.ratingComment.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          rating: {
            select: {
              score: true,
              direction: true,
              raterUserId: true,
              rateeUserId: true,
              assignmentId: true,
            },
          },
        },
      }),
      this.prisma.ratingComment.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  @Post('comments/:id/approve')
  @ApiOperation({ summary: 'Aprobar comentario (pasa a ser público)' })
  approve(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.decide(u, id, CommentStatus.APROBADO, dto.reason, meta);
  }

  @Post('comments/:id/reject')
  @ApiOperation({
    summary: 'Rechazar comentario (queda oculto; el puntaje no cambia)',
  })
  reject(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.decide(u, id, CommentStatus.RECHAZADO, dto.reason, meta);
  }

  private async decide(
    u: AuthUser,
    id: string,
    decision: CommentStatus,
    reason: string | undefined,
    meta: RequestMeta,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const res = await tx.ratingComment.updateMany({
        where: { id, status: CommentStatus.PENDIENTE_MODERACION },
        data: { status: decision },
      });
      if (res.count !== 1)
        throw new ConflictException(
          'El comentario no existe o ya fue moderado',
        );
      await tx.commentModeration.create({
        data: { commentId: id, moderatorId: u.id, decision, reason },
      });
      await this.audit.log(
        {
          userId: u.id,
          action:
            decision === CommentStatus.APROBADO
              ? 'COMMENT_APPROVED'
              : 'COMMENT_REJECTED',
          entity: 'RatingComment',
          entityId: id,
          metadata: { reason: reason ?? null },
          meta,
        },
        tx,
      );
      return { id, status: decision };
    });
  }
}
