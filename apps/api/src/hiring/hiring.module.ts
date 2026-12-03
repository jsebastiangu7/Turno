import { Module } from '@nestjs/common';
import { HiringService } from './hiring.service.js';
import { HiringController } from './hiring.controller.js';

@Module({ providers: [HiringService], controllers: [HiringController] })
export class HiringModule {}
