import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import nodemailer, { type Transporter } from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service.js';

export interface NotificationInput {
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Prisma.InputJsonValue;
  /** Enviar también por correo. */
  email?: boolean;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}

/** Canal de entrega. Preparado para WhatsApp, SMS o push además del correo. */
export interface NotificationChannel {
  readonly name: string;
  send(to: { email: string }, n: NotificationInput): Promise<void>;
}

class EmailChannel implements NotificationChannel {
  readonly name = 'email';
  private readonly logger = new Logger('Email');
  readonly transport?: Transporter;

  constructor(private readonly config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    if (host) {
      const port = Number(config.get('SMTP_PORT') ?? 587);
      this.transport = nodemailer.createTransport({
        host,
        port,
        secure: port === 465 || port === 2465, // SMTPS; 587/2587 usan STARTTLS
        requireTLS: port !== 465 && port !== 2465, // nunca enviar credenciales sin cifrar
        auth: {
          user: config.get<string>('SMTP_USER'),
          pass: config.get<string>('SMTP_PASSWORD'),
        },
        // Sin límites, un SMTP caído deja colgada la petición del usuario hasta 2 minutos
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });
    }
  }

  async send(to: { email: string }, n: NotificationInput) {
    const web = (this.config.get<string>('WEB_URL') ?? '').replace(/\/$/, '');
    await this.sendRaw({ to: to.email, subject: `Turnea · ${n.title}`, text: `${n.body}\n\n${web}` });
  }

  /** Correo libre (por ejemplo, una solicitud de pago dirigida al correo de la empresa). */
  async sendRaw(m: EmailMessage) {
    if (!this.transport) {
      this.logger.log(`[sin SMTP] ${m.to}: ${m.subject}`);
      return;
    }
    await this.transport.sendMail({
      from:
        this.config.get<string>('SMTP_FROM') ?? 'Turnea <no-responder@turnea.co>',
      to: m.to,
      replyTo: m.replyTo,
      subject: m.subject,
      text: m.text,
    });
  }
}

/** Notificaciones internas (bandeja en la app) + canales externos. */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');
  private readonly channels: NotificationChannel[];
  private readonly emailChannel: EmailChannel;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.emailChannel = new EmailChannel(config);
    this.channels = [this.emailChannel];
  }

  /** Envía un correo directo; lanza error si el servidor SMTP lo rechaza. */
  sendEmail(m: EmailMessage) {
    return this.emailChannel.sendRaw(m);
  }

  get emailConfigured() {
    return !!this.emailChannel.transport;
  }

  /** Conecta y se autentica con el servidor SMTP sin enviar nada. Lanza error con la causa. */
  async verifyEmail(): Promise<void> {
    if (!this.emailChannel.transport) throw new Error('SMTP_HOST no está definida');
    await this.emailChannel.transport.verify();
  }

  async notify(input: NotificationInput): Promise<void> {
    try {
      const n = await this.prisma.notification.create({
        data: {
          userId: input.userId,
          type: input.type,
          title: input.title,
          body: input.body,
          data: input.data,
        },
        include: { user: { select: { email: true } } },
      });
      if (input.email) {
        for (const ch of this.channels) {
          ch.send({ email: n.user.email }, input).catch((e: Error) =>
            this.logger.warn(`${ch.name}: ${e.message}`),
          );
        }
      }
    } catch (e) {
      // Una notificación fallida nunca debe tumbar la operación de negocio
      this.logger.error(`No se pudo notificar ${input.type}`, e as Error);
    }
  }

  async notifyAdmins(input: Omit<NotificationInput, 'userId'>) {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMINISTRADOR', isActive: true },
      select: { id: true },
    });
    await Promise.all(
      admins.map((a) => this.notify({ ...input, userId: a.id })),
    );
  }

  list(userId: string, unreadOnly: boolean) {
    return this.prisma.notification.findMany({
      where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markRead(userId: string, id?: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: new Date() },
    });
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }
}
