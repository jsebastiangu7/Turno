import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { PasswordService } from './password.service.js';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [AuthService, PasswordService],
  controllers: [AuthController],
  exports: [AuthService, PasswordService, JwtModule],
})
export class AuthModule {}
