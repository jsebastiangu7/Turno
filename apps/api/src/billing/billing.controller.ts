import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PaymentMethod, Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser, type AuthUser } from '../common/decorators/current-user.decorator.js';
import { ReqMeta, type RequestMeta } from '../common/decorators/request-meta.decorator.js';
import { BillingService } from './billing.service.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value);

class SignDto {
  @ApiProperty({ description: 'Firma dibujada, como data URL PNG (data:image/png;base64,...)' })
  @IsString()
  @MaxLength(85_000)
  @Matches(/^data:image\/png;base64,/, { message: 'La firma debe ser una imagen PNG' })
  signature: string;
}

class PaymentMethodDto {
  @ApiProperty({ enum: PaymentMethod }) @IsEnum(PaymentMethod, { message: 'Elige transferencia o efectivo' }) method: PaymentMethod;
}

class UnpaidDto {
  @ApiProperty({ description: 'Solicitud de pago que se envía al correo de la empresa' })
  @Transform(trim)
  @IsString()
  @MinLength(10, { message: 'Cuéntale a la empresa qué pasó (mínimo 10 caracteres)' })
  @MaxLength(1000)
  message: string;
}

class RatingDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) score: number;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(500) comment?: string;
}

@ApiTags('cuentas de cobro')
@ApiBearerAuth()
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Roles(Role.PERSONA, Role.EMPRESA)
  @Get(':id')
  @ApiOperation({ summary: 'Cuenta de cobro de un turno finalizado (la persona o la empresa del turno)' })
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.billing.get(u, id);
  }

  @Roles(Role.PERSONA, Role.EMPRESA)
  @Get(':id/document')
  @ApiOperation({ summary: 'Enlace temporal al PDF firmado' })
  document(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.billing.documentUrl(u, id);
  }

  @Roles(Role.PERSONA)
  @Post(':id/sign')
  @HttpCode(200)
  @ApiOperation({ summary: 'Firmar la cuenta de cobro: genera el PDF con la firma' })
  sign(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SignDto, @ReqMeta() meta: RequestMeta) {
    return this.billing.sign(u, id, dto.signature, meta);
  }

  @Roles(Role.EMPRESA)
  @Post(':id/payment-method')
  @HttpCode(200)
  @ApiOperation({ summary: 'Elegir cómo se hará el pago (transferencia o efectivo)' })
  paymentMethod(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PaymentMethodDto, @ReqMeta() meta: RequestMeta) {
    return this.billing.choosePayment(u, id, dto.method, meta);
  }

  @Roles(Role.EMPRESA)
  @Post(':id/close')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cerrar: se pide a la persona confirmar que recibió el pago' })
  close(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.billing.close(u, id, meta);
  }

  @Roles(Role.PERSONA)
  @Post(':id/confirm-payment')
  @HttpCode(200)
  @ApiOperation({ summary: 'Confirmar que se recibió el pago' })
  confirm(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.billing.confirmPayment(u, id, meta);
  }

  @Roles(Role.PERSONA)
  @Post(':id/report-unpaid')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reportar que no se recibió el pago: envía la solicitud al correo de la empresa' })
  reportUnpaid(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UnpaidDto, @ReqMeta() meta: RequestMeta) {
    return this.billing.reportUnpaid(u, id, dto.message, meta);
  }

  @Roles(Role.PERSONA, Role.EMPRESA)
  @Post(':id/rating')
  @HttpCode(200)
  @ApiOperation({ summary: 'Calificar (estrellas 1 a 5 y reseña opcional, sujeta a moderación)' })
  rate(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RatingDto, @ReqMeta() meta: RequestMeta) {
    return this.billing.rate(u, id, dto.score, dto.comment, meta);
  }
}
