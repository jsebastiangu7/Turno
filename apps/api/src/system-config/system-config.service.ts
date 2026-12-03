import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CONFIG_DEFAULTS,
  CONFIG_DESCRIPTIONS,
  type ConfigKey,
} from './defaults.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';

type ConfigValue<K extends ConfigKey> =
  (typeof CONFIG_DEFAULTS)[K] extends readonly number[]
    ? number[]
    : (typeof CONFIG_DEFAULTS)[K] extends number
      ? number
      : { -readonly [P in keyof (typeof CONFIG_DEFAULTS)[K]]: number };

/** Parámetros del sistema editables desde administración (radios, pesos del ranking…). */
@Injectable()
export class SystemConfigService {
  private cache = new Map<string, { value: unknown; at: number }>();
  private static readonly TTL_MS = 30_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async get<K extends ConfigKey>(key: K): Promise<ConfigValue<K>> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < SystemConfigService.TTL_MS)
      return hit.value as ConfigValue<K>;
    const row = await this.prisma.systemConfiguration.findUnique({
      where: { key },
    });
    const value = (row?.value ?? CONFIG_DEFAULTS[key]) as ConfigValue<K>;
    this.cache.set(key, { value, at: Date.now() });
    return value;
  }

  async list() {
    const rows = await this.prisma.systemConfiguration.findMany();
    return (Object.keys(CONFIG_DEFAULTS) as ConfigKey[]).map((key) => ({
      key,
      value: rows.find((r) => r.key === key)?.value ?? CONFIG_DEFAULTS[key],
      default: CONFIG_DEFAULTS[key],
      description: CONFIG_DESCRIPTIONS[key],
      updatedAt: rows.find((r) => r.key === key)?.updatedAt ?? null,
    }));
  }

  async set(key: string, value: unknown, userId: string, meta: RequestMeta) {
    if (!(key in CONFIG_DEFAULTS))
      throw new BadRequestException('Parámetro desconocido');
    const k = key as ConfigKey;
    this.validate(k, value);
    const previous = await this.get(k);
    await this.prisma.systemConfiguration.upsert({
      where: { key },
      update: { value: value as Prisma.InputJsonValue, updatedById: userId },
      create: {
        key,
        value: value as Prisma.InputJsonValue,
        description: CONFIG_DESCRIPTIONS[k],
        updatedById: userId,
      },
    });
    this.cache.delete(key);
    await this.audit.log({
      userId,
      action: 'CONFIG_UPDATED',
      entity: 'SystemConfiguration',
      entityId: key,
      metadata: {
        previous: previous as Prisma.InputJsonValue,
        value: value as Prisma.InputJsonValue,
      },
      meta,
    });
    return this.get(k);
  }

  private validate(key: ConfigKey, value: unknown) {
    const def = CONFIG_DEFAULTS[key];
    const positive = (n: unknown) =>
      typeof n === 'number' && Number.isFinite(n) && n > 0;
    if (Array.isArray(def)) {
      if (
        !Array.isArray(value) ||
        value.length === 0 ||
        value.length > 12 ||
        !value.every(positive)
      ) {
        throw new BadRequestException(
          'Debe ser una lista de números positivos',
        );
      }
      if (value.some((v, i) => i > 0 && v <= value[i - 1])) {
        throw new BadRequestException(
          'Los radios deben estar en orden ascendente',
        );
      }
    } else if (typeof def === 'number') {
      if (!positive(value))
        throw new BadRequestException('Debe ser un número positivo');
    } else {
      const v = value as Record<string, unknown>;
      if (!v || typeof v !== 'object')
        throw new BadRequestException('Formato inválido');
      for (const k of Object.keys(def)) {
        if (typeof v[k] !== 'number' || (v[k] as number) < 0) {
          throw new BadRequestException(
            `El peso "${k}" debe ser un número mayor o igual a 0`,
          );
        }
      }
      if (Object.keys(v).some((k) => !(k in def)))
        throw new BadRequestException('Peso desconocido');
    }
  }
}
