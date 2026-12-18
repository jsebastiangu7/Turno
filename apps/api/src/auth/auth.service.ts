import {
  BadRequestException,
  ForbiddenException,
  Logger,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, Role, User } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PasswordService } from './password.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  refreshId: string;
}

/**
 * Ventana en la que un refresh token recién rotado aún se acepta. Cubre peticiones
 * concurrentes legítimas (dos pestañas, reintentos de red) sin abrir la puerta a robos:
 * pasado este tiempo, reutilizarlo revoca toda la sesión.
 */
const ROTATION_GRACE_MS = 15_000;

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

/** Vigencia del enlace de recuperación de contraseña. */
const RESET_TTL_MS = 60 * 60_000;
/** Máximo de correos de recuperación por cuenta en la ventana (evita usar Turnea para hacer spam). */
const RESET_MAX_PER_WINDOW = 3;
const RESET_WINDOW_MS = 15 * 60_000;
const RESET_INVALID = 'El enlace no es válido o ya venció. Solicita uno nuevo.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private get refreshTtlDays(): number {
    return Number(this.config.get('JWT_REFRESH_TTL_DAYS') ?? 14);
  }

  async login(email: string, password: string, meta: RequestMeta) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Mismo mensaje para usuario inexistente o contraseña errada (no revelar cuentas)
    const valid = user
      ? await this.passwords.verify(user.passwordHash, password)
      : false;
    if (!user || !valid) {
      await this.audit.log({
        action: 'AUTH_LOGIN_FAILED',
        entity: 'User',
        entityId: user?.id,
        metadata: { email },
        meta,
      });
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    if (!user.isActive)
      throw new ForbiddenException(
        'Tu cuenta está desactivada. Contacta a soporte.',
      );

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await this.audit.log({
      userId: user.id,
      action: 'AUTH_LOGIN',
      entity: 'User',
      entityId: user.id,
      meta,
    });
    const tokens = await this.issueTokens(user, randomUUID(), meta);
    return { tokens, user: this.publicUser(user) };
  }

  /** Emite access token (JWT corto) y refresh token opaco (rotado, guardado como hash). */
  async issueTokens(
    user: Pick<User, 'id' | 'email' | 'role'>,
    familyId: string,
    meta: RequestMeta,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<IssuedTokens> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role: user.role },
      {
        secret: this.config.getOrThrow<string>('JWT_SECRET'),
        expiresIn: (this.config.get<string>('JWT_ACCESS_TTL') ??
          '15m') as never,
      },
    );
    const refreshToken = `${randomUUID()}.${randomBytes(32).toString('base64url')}`;
    const refreshExpiresAt = new Date(
      Date.now() + this.refreshTtlDays * 86_400_000,
    );
    const row = await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashRefresh(refreshToken),
        familyId,
        expiresAt: refreshExpiresAt,
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
    });
    return { accessToken, refreshToken, refreshExpiresAt, refreshId: row.id };
  }

  private hashRefresh(token: string) {
    // HMAC-like: el secreto de refresh evita que un volcado de la tabla sirva para forjar tokens
    return sha256(
      `${this.config.getOrThrow<string>('JWT_REFRESH_SECRET')}:${token}`,
    );
  }

  /**
   * Rota el refresh token. Si se reutiliza un token ya rotado (posible robo),
   * se revoca toda la familia de sesiones.
   */
  async refresh(refreshToken: string | undefined, meta: RequestMeta) {
    if (!refreshToken) throw new UnauthorizedException('Sesión no encontrada');
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hashRefresh(refreshToken) },
      include: { user: true },
    });
    if (!stored) throw new UnauthorizedException('Sesión inválida');

    if (stored.revokedAt) {
      const rotated = !!stored.replacedBy;
      const withinGrace =
        rotated && Date.now() - stored.revokedAt.getTime() < ROTATION_GRACE_MS;
      if (
        withinGrace &&
        stored.user.isActive &&
        stored.expiresAt > new Date()
      ) {
        // Petición concurrente legítima: se emite otro token de la misma sesión
        const tokens = await this.issueTokens(
          stored.user,
          stored.familyId,
          meta,
        );
        return { tokens, user: this.publicUser(stored.user) };
      }
      if (rotated) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await this.audit.log({
          userId: stored.userId,
          action: 'AUTH_REFRESH_REUSE_DETECTED',
          entity: 'RefreshToken',
          entityId: stored.familyId,
          meta,
        });
      }
      throw new UnauthorizedException('Sesión inválida');
    }
    if (stored.expiresAt < new Date())
      throw new UnauthorizedException('Sesión expirada');
    if (!stored.user.isActive)
      throw new ForbiddenException('Tu cuenta está desactivada');

    const tokens = await this.prisma.$transaction(async (tx) => {
      // Revocación condicional: si dos peticiones rotan a la vez, solo una gana
      const tokens = await this.issueTokens(
        stored.user,
        stored.familyId,
        meta,
        tx,
      );
      const res = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date(), replacedBy: tokens.refreshId },
      });
      if (res.count !== 1) throw new UnauthorizedException('Sesión inválida');
      return tokens;
    });
    return { tokens, user: this.publicUser(stored.user) };
  }

  async logout(
    refreshToken: string | undefined,
    userId: string | undefined,
    meta: RequestMeta,
  ) {
    if (refreshToken) {
      const stored = await this.prisma.refreshToken.findUnique({
        where: { tokenHash: this.hashRefresh(refreshToken) },
      });
      if (stored) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        userId = stored.userId;
      }
    }
    if (userId)
      await this.audit.log({
        userId,
        action: 'AUTH_LOGOUT',
        entity: 'User',
        entityId: userId,
        meta,
      });
  }

  async changePassword(
    userId: string,
    current: string,
    next: string,
    meta: RequestMeta,
  ) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (!(await this.passwords.verify(user.passwordHash, current))) {
      throw new UnauthorizedException('La contraseña actual no es correcta');
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await this.passwords.hash(next) },
      }),
      // Cerrar todas las sesiones abiertas
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      userId,
      action: 'AUTH_PASSWORD_CHANGED',
      entity: 'User',
      entityId: userId,
      meta,
    });
  }

  /**
   * Envía un enlace de recuperación. Responde igual exista o no la cuenta, y el correo
   * sale en segundo plano para que el tiempo de respuesta tampoco revele cuentas.
   */
  async requestPasswordReset(email: string, meta: RequestMeta) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      await this.audit.log({
        action: 'AUTH_PASSWORD_RESET_UNKNOWN',
        entity: 'User',
        entityId: user?.id,
        metadata: { email },
        meta,
      });
      return;
    }
    const recent = await this.prisma.passwordResetToken.count({
      where: {
        userId: user.id,
        createdAt: { gt: new Date(Date.now() - RESET_WINDOW_MS) },
      },
    });
    if (recent >= RESET_MAX_PER_WINDOW) {
      await this.audit.log({
        userId: user.id,
        action: 'AUTH_PASSWORD_RESET_THROTTLED',
        entity: 'User',
        entityId: user.id,
        meta,
      });
      return;
    }

    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction([
      // Solo el último enlace sirve
      this.prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + RESET_TTL_MS),
          ip: meta.ip,
        },
      }),
    ]);
    await this.audit.log({
      userId: user.id,
      action: 'AUTH_PASSWORD_RESET_REQUESTED',
      entity: 'User',
      entityId: user.id,
      meta,
    });

    const web = (this.config.get<string>('WEB_URL') ?? '').replace(/\/$/, '');
    const link = `${web}/restablecer-contrasena?token=${token}`;
    this.notifications
      .sendEmail({
        to: user.email,
        subject: 'Turnea · Restablece tu contraseña',
        text: [
          'Hola,',
          '',
          'Recibimos una solicitud para restablecer la contraseña de tu cuenta en Turnea.',
          'Abre este enlace para crear una nueva (vence en 60 minutos y solo sirve una vez):',
          '',
          link,
          '',
          'Si no fuiste tú, ignora este correo: tu contraseña actual sigue funcionando.',
          '',
          'Equipo Turnea',
        ].join('\n'),
      })
      .catch((e: Error) =>
        this.logger.warn(`Correo de recuperación no enviado: ${e.message}`),
      );
  }

  /** Cambia la contraseña con un enlace válido y cierra todas las sesiones abiertas. */
  async resetPassword(token: string, next: string, meta: RequestMeta) {
    const stored = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (
      !stored ||
      stored.usedAt ||
      stored.expiresAt < new Date() ||
      !stored.user.isActive
    ) {
      throw new BadRequestException(RESET_INVALID);
    }
    const passwordHash = await this.passwords.hash(next);
    await this.prisma.$transaction(async (tx) => {
      // Consumo condicional: dos envíos simultáneos del mismo enlace, solo uno gana
      const used = await tx.passwordResetToken.updateMany({
        where: { id: stored.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (used.count !== 1) throw new BadRequestException(RESET_INVALID);
      await tx.user.update({
        where: { id: stored.userId },
        data: { passwordHash },
      });
      await tx.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
    await this.audit.log({
      userId: stored.userId,
      action: 'AUTH_PASSWORD_RESET',
      entity: 'User',
      entityId: stored.userId,
      meta,
    });
    this.notifications
      .sendEmail({
        to: stored.user.email,
        subject: 'Turnea · Tu contraseña cambió',
        text: [
          'Hola,',
          '',
          'La contraseña de tu cuenta en Turnea se acaba de cambiar y cerramos todas tus sesiones abiertas.',
          'Si no fuiste tú, responde a este correo de inmediato.',
          '',
          'Equipo Turnea',
        ].join('\n'),
      })
      .catch((e: Error) =>
        this.logger.warn(
          `Aviso de cambio de contraseña no enviado: ${e.message}`,
        ),
      );
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        person: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            validationStatus: true,
          },
        },
        company: {
          select: { id: true, tradeName: true, validationStatus: true },
        },
      },
    });
    return {
      ...this.publicUser(user),
      person: user.person,
      company: user.company,
    };
  }

  publicUser(user: Pick<User, 'id' | 'email' | 'role' | 'isActive'>) {
    return {
      id: user.id,
      email: user.email,
      role: user.role as Role,
      isActive: user.isActive,
    };
  }
}
