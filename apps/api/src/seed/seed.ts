/**
 * Datos base: catálogos configurables, parámetros del sistema y el primer administrador.
 * Idempotente: se puede ejecutar en cada despliegue.
 * El administrador se crea solo si ADMIN_EMAIL y ADMIN_PASSWORD están definidos en el entorno.
 */
import { DocumentAppliesTo, PrismaClient, Role } from '@prisma/client';
import argon2 from 'argon2';
import {
  CONFIG_DEFAULTS,
  CONFIG_DESCRIPTIONS,
  type ConfigKey,
} from '../system-config/defaults.js';

const prisma = new PrismaClient();

const SECTORS = [
  'Eventos y logística',
  'Activaciones de marca (BTL)',
  'Restaurantes y hotelería',
  'Comercio y retail',
  'Bodegas e inventarios',
  'Construcción y obras',
  'Aseo y mantenimiento',
  'Atención al cliente',
];

const BENEFITS = [
  'Alimentación incluida',
  'Transporte',
  'Uniforme / dotación',
  'Pago el mismo día',
  'Propinas',
];

const DOCUMENT_TYPES = [
  {
    code: 'PERSONA_DOC_IDENTIDAD',
    name: 'Documento de identidad',
    appliesTo: DocumentAppliesTo.PERSONA,
    isRequired: true,
    description: 'Cédula, cédula de extranjería o PPT por ambas caras',
  },
  {
    code: 'PERSONA_RUT',
    name: 'RUT',
    appliesTo: DocumentAppliesTo.PERSONA,
    isRequired: true,
    description:
      'Registro Único Tributario vigente (necesario para emitir cuentas de cobro)',
  },
  {
    code: 'PERSONA_SEGURIDAD_SOCIAL',
    name: 'Afiliación a seguridad social',
    appliesTo: DocumentAppliesTo.PERSONA,
    isRequired: false,
    description: 'Certificado de afiliación a salud (EPS) y pensión',
  },
  {
    code: 'EMPRESA_RUT',
    name: 'RUT de la empresa',
    appliesTo: DocumentAppliesTo.EMPRESA,
    isRequired: true,
    description: 'Registro Único Tributario vigente',
  },
  {
    code: 'EMPRESA_CAMARA_COMERCIO',
    name: 'Certificado de existencia y representación legal',
    appliesTo: DocumentAppliesTo.EMPRESA,
    isRequired: true,
    description: 'Cámara de Comercio, expedido hace menos de 30 días',
  },
  {
    code: 'EMPRESA_DOC_REPRESENTANTE',
    name: 'Documento del representante legal',
    appliesTo: DocumentAppliesTo.EMPRESA,
    isRequired: true,
    description: 'Cédula del representante legal por ambas caras',
  },
];

async function main() {
  for (const name of SECTORS)
    await prisma.sector.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  for (const name of BENEFITS)
    await prisma.benefit.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  for (const dt of DOCUMENT_TYPES)
    await prisma.documentType.upsert({
      where: { code: dt.code },
      update: {},
      create: dt,
    });
  for (const [key, value] of Object.entries(CONFIG_DEFAULTS)) {
    await prisma.systemConfiguration.upsert({
      where: { key },
      update: {},
      create: {
        key,
        value: value as never,
        description: CONFIG_DESCRIPTIONS[key as ConfigKey],
      },
    });
  }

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
