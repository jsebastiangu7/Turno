import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from '../auth/auth.service.js';
import { PasswordService } from '../auth/password.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { StorageService } from '../storage/storage.service.js';
import { ValidationService } from '../documents/validation.service.js';
import { pointSql } from '../common/utils/geo.js';
import { detectMime, EXTENSION } from '../common/utils/file-signature.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';
import type { UploadedFileLike } from '../documents/documents.service.js';
import type { RegisterPersonDto, UpdatePersonDto } from './dto/person.dto.js';

export const MIN_AGE = 18;

export function ageOn(birth: Date, on = new Date()): number {
  let age = on.getUTCFullYear() - birth.getUTCFullYear();
  const m = on.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < birth.getUTCDate())) age--;
  return age;
}

/** Perfil público de la persona: nunca incluye coordenadas. */
export const PERSON_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  documentType: true,
  documentNumber: true,
  birthDate: true,
  phone: true,
  city: true,
  address: true,
  occupation: true,
  experience: true,
  skills: true,
  availability: true,
  sizes: true,
  dietaryNotes: true,
  validationStatus: true,
  locationConsent: true,
  locationUpdatedAt: true,
  ratingAvg: true,
  ratingCount: true,
  photoKey: true,
  createdAt: true,
  sectors: { select: { sector: { select: { id: true, name: true } } } },
  user: { select: { id: true, email: true, isActive: true } },
} satisfies Prisma.PersonProfileSelect;

@Injectable()
export class PersonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly passwords: PasswordService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly validation: ValidationService,
  ) {}

  async register(dto: RegisterPersonDto, meta: RequestMeta) {
    if (!dto.acceptTerms)
      throw new BadRequestException(
        'Debes aceptar los términos y la política de datos',
      );
    if (!dto.locationConsent)
      throw new BadRequestException(
        'Necesitamos tu consentimiento de ubicación para mostrarte turnos cercanos',
      );
    const birth = new Date(dto.birthDate);
    if (ageOn(birth) < MIN_AGE)
      throw new BadRequestException('Debes ser mayor de edad para registrarte');
    if (ageOn(birth) > 100)
      throw new BadRequestException('Fecha de nacimiento inválida');

    const exists = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (exists)
      throw new ConflictException('Ya existe una cuenta con este correo');
    const passwordHash = await this.passwords.hash(dto.password);

    const { user, tokens } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: dto.email, passwordHash, role: Role.PERSONA },
      });
      const person = await tx.personProfile.create({
        data: {
          userId: user.id,
          firstName: dto.firstName,
          lastName: dto.lastName,
          documentType: dto.documentType,
          documentNumber: dto.documentNumber.toUpperCase(),
          birthDate: birth,
          phone: dto.phone,
          city: dto.city,
          address: dto.address,
          occupation: dto.occupation,
          experience: dto.experience,
          skills: dto.skills ?? [],
          availability: (dto.availability ?? {
            days: [],
            slots: [],
          }) as unknown as Prisma.InputJsonValue,
          locationConsent: true,
          locationUpdatedAt: new Date(),
          sectors: dto.sectorIds?.length
            ? { create: dto.sectorIds.map((sectorId) => ({ sectorId })) }
            : undefined,
        },
      });
      await tx.$executeRaw`UPDATE person_profiles SET location = ${pointSql(dto.location)} WHERE id = ${person.id}::uuid`;
      await this.validation.recompute(user.id, tx);
      await this.audit.log(
        {
          userId: user.id,
          action: 'REGISTER_PERSON',
          entity: 'PersonProfile',
          entityId: person.id,
          meta,
        },
        tx,
      );
      const tokens = await this.auth.issueTokens(user, randomUUID(), meta, tx);
      return { user, tokens };
    });

    void this.notifications.notify({
      userId: user.id,
      type: 'REGISTRO',
      title: `¡Bienvenido a Turnea, ${dto.firstName}!`,
      body: 'Carga tus documentos para validar tu cuenta y empezar a aceptar turnos.',
      email: true,
    });
    return { tokens, user: this.auth.publicUser(user) };
  }

  async me(userId: string) {
    const p = await this.prisma.personProfile.findUnique({
      where: { userId },
      select: PERSON_SELECT,
    });
    if (!p) throw new NotFoundException('Perfil no encontrado');
    return this.present(p);
  }

  present<
    T extends {
      photoKey: string | null;
      sectors: { sector: { id: string; name: string } }[];
    },
  >(p: T) {
    const { photoKey, sectors, ...rest } = p;
    return {
      ...rest,
      hasPhoto: !!photoKey,
      sectors: sectors.map((s) => s.sector),
    };
  }

  async update(userId: string, dto: UpdatePersonDto, meta: RequestMeta) {
    const person = await this.prisma.personProfile.findUniqueOrThrow({
      where: { userId },
    });
    const { sectorIds, availability, sizes, dietaryNotes, ...rest } = dto;
    await this.prisma.$transaction(async (tx) => {
      await tx.personProfile.update({
        where: { id: person.id },
        data: {
          ...rest,
          ...(availability
            ? { availability: availability as unknown as Prisma.InputJsonValue }
            : {}),
          // Las tallas vacías se descartan para no guardar claves sin valor
          ...(sizes
            ? {
                sizes: Object.fromEntries(
                  Object.entries(sizes).filter(
                    ([, v]) => v !== undefined && v !== null && v !== '',
                  ),
                ) as Prisma.InputJsonValue,
              }
            : {}),
          ...(dietaryNotes !== undefined
            ? { dietaryNotes: dietaryNotes || null }
            : {}),
        },
      });
      if (sectorIds) {
        await tx.personSector.deleteMany({ where: { personId: person.id } });
        if (sectorIds.length)
          await tx.personSector.createMany({
            data: sectorIds.map((sectorId) => ({
              personId: person.id,
              sectorId,
            })),
          });
      }
      await this.audit.log(
        {
          userId,
          action: 'PERSON_UPDATED',
          entity: 'PersonProfile',
          entityId: person.id,
          metadata: { fields: Object.keys(dto) },
          meta,
        },
        tx,
      );
    });
    return this.me(userId);
  }

  async uploadPhoto(userId: string, file: UploadedFileLike | undefined) {
    if (!file?.buffer?.length)
      throw new BadRequestException('Adjunta una imagen');
    if (file.size > 5 * 1024 * 1024)
      throw new BadRequestException('La foto no puede superar 5 MB');
    const mime = detectMime(file.buffer);
    if (!mime || !mime.startsWith('image/'))
      throw new BadRequestException('La foto debe ser JPG, PNG o WEBP');
    const person = await this.prisma.personProfile.findUniqueOrThrow({
      where: { userId },
    });
    const key = `fotos/${userId}/${randomUUID()}.${EXTENSION[mime]}`;
    await this.storage.put(key, file.buffer, mime);
    await this.prisma.personProfile.update({
      where: { id: person.id },
      data: { photoKey: key },
    });
    if (person.photoKey)
      await this.storage.delete(person.photoKey).catch(() => undefined);
    return { hasPhoto: true };
  }

  async photoUrl(personId: string) {
    const p = await this.prisma.personProfile.findUnique({
      where: { id: personId },
      select: { photoKey: true },
    });
    if (!p?.photoKey) throw new NotFoundException('Sin foto');
    return { url: await this.storage.signedUrl(p.photoKey, 'foto', 600) };
  }
}
