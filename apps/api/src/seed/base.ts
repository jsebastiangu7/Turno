import { DocumentAppliesTo, type PrismaClient } from '@prisma/client';
import {
  CONFIG_DEFAULTS,
  CONFIG_DESCRIPTIONS,
  type ConfigKey,
} from '../system-config/defaults.js';

export const SECTORS = [
  'Eventos y logística',
  'Activaciones de marca (BTL)',
  'Restaurantes y hotelería',
  'Comercio y retail',
  'Bodegas e inventarios',
  'Construcción y obras',
  'Aseo y mantenimiento',
  'Atención al cliente',
];

export const BENEFITS = [
  'Alimentación incluida',
  'Transporte',
  'Uniforme / dotación',
  'Pago el mismo día',
  'Propinas',
];

export const DOCUMENT_TYPES = [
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

/** Catálogos y parámetros base. Idempotente: no sobrescribe cambios hechos desde administración. */
export async function seedBase(prisma: PrismaClient) {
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
}
