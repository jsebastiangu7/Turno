import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { PasswordService } from './password.service.js';
import { SessionCookies } from './session-cookies.js';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [AuthService, PasswordService, SessionCookies],
  controllers: [AuthController],
  exports: [AuthService, PasswordService, SessionCookies, JwtModule],
})
export class AuthModule {}
