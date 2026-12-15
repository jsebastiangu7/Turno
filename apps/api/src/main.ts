import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp, setupSwagger } from './setup-app.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });
  const config = setupApp(app);
  if (
    config.get('NODE_ENV') !== 'production' ||
    config.get('SWAGGER_ENABLED') === 'true'
  )
    setupSwagger(app);
  app.enableShutdownHooks();
  const port = Number(config.get('PORT') ?? 3000);
  await app.listen(port, '0.0.0.0');
  Logger.log(`Turnea API escuchando en :${port}`, 'Bootstrap');
}
await bootstrap();
