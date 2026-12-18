import { Module } from '@nestjs/common';
import { BillingService } from './billing.service.js';
import { BillingController } from './billing.controller.js';

@Module({ providers: [BillingService], controllers: [BillingController], exports: [BillingService] })
export class BillingModule {}
