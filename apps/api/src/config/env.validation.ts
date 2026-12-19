import { plainToInstance, Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MinLength,
  validateSync,
} from 'class-validator';

/** Variables de entorno validadas al arrancar. Nunca se guardan secretos en el código. */
class EnvironmentVariables {
  @IsIn(['development', 'production', 'test'])
  NODE_ENV: 'development' | 'production' | 'test' = 'development';

  @Transform(({ value }) => (value === undefined ? 3000 : Number(value)))
  @IsInt()
  PORT = 3000;

  @IsString()
  DATABASE_URL: string;

  @IsString()
  @MinLength(32, { message: 'JWT_SECRET debe tener al menos 32 caracteres' })
  JWT_SECRET: string;

  @IsString()
  @MinLength(32, {
    message: 'JWT_REFRESH_SECRET debe tener al menos 32 caracteres',
  })
  JWT_REFRESH_SECRET: string;

  @IsOptional() @IsString() JWT_ACCESS_TTL?: string;
  @IsOptional() @IsString() JWT_REFRESH_TTL_DAYS?: string;
  /** Orígenes permitidos por CORS, separados por coma. */
  @IsOptional() @IsString() CORS_ORIGINS?: string;
  /** lax (mismo sitio) | none (frontend y API en dominios distintos). */
  @IsOptional() @IsIn(['lax', 'strict', 'none']) COOKIE_SAMESITE?:
    'lax' | 'strict' | 'none';

  @IsOptional() @IsIn(['s3', 'memory']) STORAGE_DRIVER?: 's3' | 'memory';
  @IsOptional() @IsString() STORAGE_ENDPOINT?: string;
  @IsOptional() @IsString() STORAGE_REGION?: string;
  @IsOptional() @IsString() STORAGE_ACCESS_KEY?: string;
  @IsOptional() @IsString() STORAGE_SECRET_KEY?: string;
  @IsOptional() @IsString() STORAGE_BUCKET?: string;

  @IsOptional() @IsString() SMTP_HOST?: string;
  @IsOptional() @IsString() SMTP_PORT?: string;
  @IsOptional() @IsString() SMTP_USER?: string;
  @IsOptional() @IsString() SMTP_PASSWORD?: string;
  @IsOptional() @IsString() SMTP_FROM?: string;
  @IsOptional() @IsString() WEB_URL?: string;
  /** Dirección pública de la API (ej. https://api.tudominio.co), solo para el diagnóstico de cookies. */
  @IsOptional() @IsString() API_PUBLIC_URL?: string;
}

export function validateEnv(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: false,
  });
  const errors = validateSync(validated, {
    skipMissingProperties: false,
    whitelist: false,
  });
  if (errors.length > 0) {
    const detail = errors
      .map((e) => Object.values(e.constraints ?? {}).join(', '))
      .join('; ');
    throw new Error(`Configuración inválida: ${detail}`);
  }
  return { ...config, ...validated };
}
