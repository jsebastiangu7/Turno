import { Global, Module } from '@nestjs/common';
import { SystemConfigService } from './system-config.service.js';
import { SystemConfigController } from './system-config.controller.js';

@Global()
@Module({
  providers: [SystemConfigService],
  controllers: [SystemConfigController],
  exports: [SystemConfigService],
})
export class SystemConfigModule {}
