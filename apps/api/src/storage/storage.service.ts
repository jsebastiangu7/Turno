import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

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
