import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnv } from './config/env.validation.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthController } from './health/health.controller.js';
import { StorageModule } from './storage/storage.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { SystemConfigModule } from './system-config/system-config.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { PersonsModule } from './persons/persons.module.js';
import { CompaniesModule } from './companies/companies.module.js';
import { LocationsModule } from './locations/locations.module.js';
import { AdminModule } from './admin/admin.module.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { MatchingModule } from './matching/matching.module.js';
import { ShiftsModule } from './shifts/shifts.module.js';
import { HiringModule } from './hiring/hiring.module.js';
import { BillingModule } from './billing/billing.module.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
      // Las pruebas automatizadas hacen muchas peticiones seguidas desde la misma IP
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
    PrismaModule,
    AuditModule,
    AuthModule,
    StorageModule,
    NotificationsModule,
    SystemConfigModule,
    CatalogModule,
    DocumentsModule,
    PersonsModule,
    CompaniesModule,
    LocationsModule,
    AdminModule,
    ModerationModule,
    MatchingModule,
    ShiftsModule,
    HiringModule,
    BillingModule,
  ],
  controllers: [HealthController],
  providers: [
    // Orden: rate limiting → autenticación → autorización por rol
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule {}
