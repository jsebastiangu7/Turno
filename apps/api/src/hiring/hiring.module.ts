import { Module } from '@nestjs/common';
import { HiringService } from './hiring.service.js';
import { HiringController } from './hiring.controller.js';
import { AttendanceService } from './attendance.service.js';
import { ShiftRemindersService } from './shift-reminders.service.js';
import { BillingModule } from '../billing/billing.module.js';

@Module({ imports: [BillingModule], providers: [HiringService, AttendanceService, ShiftRemindersService], exports: [ShiftRemindersService], controllers: [HiringController] })
export class HiringModule {}
