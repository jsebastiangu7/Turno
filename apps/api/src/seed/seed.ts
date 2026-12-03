/**
 * Datos base: catálogos configurables, parámetros del sistema y el primer administrador.
 * Idempotente: se puede ejecutar en cada despliegue.
 * El administrador se crea solo si ADMIN_EMAIL y ADMIN_PASSWORD están definidos en el entorno.
 */
import { PrismaClient, Role } from '@prisma/client';
import argon2 from 'argon2';
import { seedBase } from './base.js';

const prisma = new PrismaClient();

async function main() {
  await seedBase(prisma);

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const exists = await prisma.user.findUnique({ where: { email } });
    if (!exists) {
      await prisma.user.create({
        data: {
          email,
          role: Role.ADMINISTRADOR,
          passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        },
      });
      console.log(`Administrador creado: ${email}`);
    }
  } else {
    console.log(
      'ADMIN_EMAIL/ADMIN_PASSWORD no definidos: no se crea administrador.',
    );
  }
  console.log('Seed completado.');
}

await main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
