import { Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { Roles } from '../common/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import { checkDeployment } from '../config/deployment-check.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { StorageService } from '../storage/storage.service.js';

/** Dirección con la que el navegador llamó a la API (Render pasa el host original). */
function publicApiUrl(req: Request) {
  return `${req.protocol}://${req.get('host')}`;
}

/** Diagnóstico de infraestructura: configuración, correo y almacenamiento de documentos. */
@ApiTags('admin')
@ApiBearerAuth()
@Roles(Role.ADMINISTRADOR)
@Controller('admin/diagnostics')
export class DiagnosticsController {
  constructor(
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Revisión de variables de entorno (sin secretos)' })
  status(@Req() req: Request) {
    const env = Object.fromEntries(
      [
        'NODE_ENV', 'WEB_URL', 'CORS_ORIGINS', 'COOKIE_SAMESITE', 'API_PUBLIC_URL',
        'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM',
        'STORAGE_DRIVER', 'STORAGE_ENDPOINT', 'STORAGE_ACCESS_KEY', 'STORAGE_SECRET_KEY', 'STORAGE_BUCKET',
      ].map((k) => [k, this.config.get<string>(k)]),
    );
    return {
      apiUrl: publicApiUrl(req),
      checks: checkDeployment(env, publicApiUrl(req)),
    };
  }

  @Post('email')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Envía un correo de prueba al administrador que lo pide' })
  async email(@CurrentUser() user: AuthUser) {
    if (!this.notifications.emailConfigured)
      return { ok: false, to: user.email, error: 'SMTP_HOST no está definida en el servicio de la API.' };
    const started = Date.now();
    try {
      await this.notifications.verifyEmail();
      const web = (this.config.get<string>('WEB_URL') ?? '').replace(/\/$/, '');
      await this.notifications.sendEmail({
        to: user.email,
        subject: 'Turnea · Correo de prueba',
        text: [
          'Si lees esto, Turnea ya puede enviar correos (recuperar contraseña, cuentas de cobro y avisos).',
          '',
          `Enlace de la aplicación: ${web || '(WEB_URL no definida)'}`,
          '',
          'Revisa que este correo no haya llegado a spam. Si llegó a spam, falta configurar SPF/DKIM del dominio en tu proveedor de correo.',
        ].join('\n'),
      });
      return { ok: true, to: user.email, ms: Date.now() - started };
    } catch (e) {
      return { ok: false, to: user.email, error: (e as Error).message };
    }
  }

  @Post('storage')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Sube, descarga y borra un archivo de prueba en el bucket' })
  async storageTest() {
    const steps = await this.storage.selfTest();
    return { ok: steps.every((s) => s.ok), driver: this.storage.driverName, steps };
  }
}
