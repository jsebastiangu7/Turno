import { Global, Module } from '@nestjs/common';
import { DocumentsService } from './documents.service.js';
import { DocumentsController } from './documents.controller.js';
import { ValidationService } from './validation.service.js';

@Global()
@Module({
  providers: [DocumentsService, ValidationService],
  controllers: [DocumentsController],
  exports: [DocumentsService, ValidationService],
})
export class DocumentsModule {}
