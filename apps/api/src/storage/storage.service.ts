import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';

export interface StorageTestStep {
  name: string;
  ok: boolean;
  ms: number;
  detail?: string;
}

/** Traduce los errores típicos de R2/S3 a algo accionable, sin exponer secretos. */
export function describeStorageError(e: unknown): string {
  const err = e as { name?: string; Code?: string; message?: string; $metadata?: { httpStatusCode?: number } };
  const code = err.Code ?? err.name ?? '';
  const status = err.$metadata?.httpStatusCode;
  const hints: Record<string, string> = {
    NoSuchBucket: 'El bucket no existe. Revisa STORAGE_BUCKET.',
    InvalidAccessKeyId: 'La llave de acceso no es válida. Revisa STORAGE_ACCESS_KEY.',
    SignatureDoesNotMatch: 'La llave secreta no coincide. Revisa STORAGE_SECRET_KEY.',
    AccessDenied: 'El token no tiene permiso sobre el bucket. En R2 debe ser "Object Read & Write" sobre turno-documentos.',
  };
  if (hints[code]) return `${code}: ${hints[code]}`;
  if (/ENOTFOUND|EAI_AGAIN/.test(err.message ?? '')) return 'No se encontró el servidor. Revisa STORAGE_ENDPOINT (https://<ACCOUNT_ID>.r2.cloudflarestorage.com).';
  return `${code || 'Error'}${status ? ` (HTTP ${status})` : ''}: ${err.message ?? String(e)}`;
}

/**
 * Almacenamiento de objetos compatible con S3 (MinIO en desarrollo, Cloudflare R2 en producción).
 * Los archivos son privados: solo se exponen mediante URLs firmadas de corta duración.
 * Con STORAGE_DRIVER=memory (pruebas) se guarda en memoria.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger('Storage');
  private readonly driver: 's3' | 'memory';
  private readonly client?: S3Client;
  private readonly bucket: string;
  private readonly memory = new Map<
    string,
    { body: Buffer; contentType: string }
  >();

  constructor(config: ConfigService) {
    this.driver = config.get<'s3' | 'memory'>('STORAGE_DRIVER') ?? 's3';
    this.bucket = config.get<string>('STORAGE_BUCKET') ?? 'turno-documentos';
    if (this.driver === 's3') {
      this.client = new S3Client({
        endpoint: config.get<string>('STORAGE_ENDPOINT'),
        region: config.get<string>('STORAGE_REGION') ?? 'auto',
        forcePathStyle: true, // MinIO y R2 aceptan path-style
        credentials: {
          accessKeyId: config.get<string>('STORAGE_ACCESS_KEY') ?? '',
          secretAccessKey: config.get<string>('STORAGE_SECRET_KEY') ?? '',
        },
      });
    } else {
      this.logger.warn(
        'STORAGE_DRIVER=memory: los archivos no se persisten (solo para pruebas)',
      );
    }
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    if (this.driver === 'memory') {
      this.memory.set(key, { body, contentType });
      return;
    }
    await this.client!.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  /** URL firmada de lectura, válida por pocos minutos. Nunca URLs públicas permanentes. */
  async signedUrl(
    key: string,
    filename: string,
    expiresInSeconds = 300,
  ): Promise<string> {
    if (this.driver === 'memory') {
      if (!this.memory.has(key)) throw new Error('Objeto no encontrado');
      return `memory://${key}?expires=${expiresInSeconds}`;
    }
    const disposition = `inline; filename="${filename.replace(/[^\w.\- ]/g, '_')}"`;
    return getSignedUrl(
      this.client!,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentDisposition: disposition,
      }),
      { expiresIn: expiresInSeconds },
    );
  }

  get driverName() {
    return this.driver;
  }

  /**
   * Prueba real de punta a punta: sube un archivo pequeño, lo descarga con una URL firmada
   * (igual que un administrador al revisar un documento), compara el contenido y lo borra.
   */
  async selfTest(): Promise<StorageTestStep[]> {
    const steps: StorageTestStep[] = [];
    const key = `diagnostico/${Date.now()}-${randomUUID()}.txt`;
    const body = Buffer.from(`Prueba de almacenamiento de Turnea ${new Date().toISOString()}`);
    const step = async (name: string, fn: () => Promise<string | void>) => {
      const t = Date.now();
      try {
        const detail = await fn();
        steps.push({ name, ok: true, ms: Date.now() - t, detail: detail || undefined });
        return true;
      } catch (e) {
        steps.push({ name, ok: false, ms: Date.now() - t, detail: describeStorageError(e) });
        return false;
      }
    };

    if (!(await step('Subir archivo de prueba', () => this.put(key, body, 'text/plain')))) return steps;
    let url = '';
    const signed = await step('Generar URL firmada', async () => {
      url = await this.signedUrl(key, 'prueba.txt', 60);
    });
    if (signed) {
      await step('Descargar con la URL firmada', async () => {
        if (this.driver === 'memory') {
          if (!this.memory.get(key)?.body.equals(body)) throw new Error('El contenido no coincide');
          return 'memoria';
        }
        const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const got = Buffer.from(await res.arrayBuffer());
        if (!got.equals(body)) throw new Error('El contenido descargado no coincide con el subido');
        return `${got.length} bytes`;
      });
    }
    await step('Borrar archivo de prueba', () => this.delete(key));
    return steps;
  }

  async delete(key: string): Promise<void> {
    if (this.driver === 'memory') {
      this.memory.delete(key);
      return;
    }
    await this.client!.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
}
