import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';

/**
 * Prepara una base de datos de pruebas limpia con todas las migraciones aplicadas.
 * Por seguridad solo opera sobre bases cuyo nombre termina en "_test".
 */
export default async function setup() {
  config({ path: '.env.test', override: true, quiet: true });
  const url = process.env.DATABASE_URL ?? '';
  if (!/\/[\w-]+_test(\?|$)/.test(url))
    throw new Error('Las pruebas e2e requieren una base de datos *_test');
  const prisma = new PrismaClient();
  await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS public CASCADE');
  await prisma.$executeRawUnsafe('CREATE SCHEMA public');
  await prisma.$disconnect();
  execSync('npx prisma migrate deploy', { stdio: 'pipe', env: process.env });
}
