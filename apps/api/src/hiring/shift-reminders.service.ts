import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SystemConfigService } from '../system-config/system-config.service.js';
import { hourLabel } from './attendance.service.js';

const TICK_MS = 60_000;

/**
 * Avisos de "tu turno está próximo a iniciar" (persona y empresa) y paso automático del turno a
 * "en curso". Corre cada minuto dentro de la API. Cada aviso se marca con UPDATE … RETURNING,
 * así que aunque haya varias instancias nadie recibe el aviso dos veces.
 */
@Injectable()
export class ShiftRemindersService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('ShiftReminders');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly config: SystemConfigService,
  ) {}

  onApplicationBootstrap() {
    // En pruebas se invoca tick() a mano
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const minutes = Number(await this.config.get('attendance.reminderMinutes'));
      const persons = await this.prisma.$queryRaw<{ user_id: string; shift_id: string; title: string; starts_at: Date; address: string }[]>`
        UPDATE shift_assignments a SET reminder_sent_at = now()
        FROM shifts s, person_profiles p
        WHERE a.shift_id = s.id AND p.id = a.person_id
          AND a.status = 'CONFIRMADA' AND a.reminder_sent_at IS NULL
          AND s.status IN ('PUBLICADO', 'ABIERTO', 'CUPO_COMPLETO')
          AND s.starts_at > now() AND s.starts_at <= now() + make_interval(mins => ${minutes}::int)
        RETURNING p.user_id, s.id AS shift_id, s.title, s.starts_at, s.address`;
      for (const r of persons) {
        void this.notifications.notify({
          userId: r.user_id,
          type: 'TURNO_PROXIMO',
          title: 'Tu turno está por iniciar',
          body: `"${r.title}" empieza a las ${hourLabel(r.starts_at)} en ${r.address}. Al llegar, marca tu llegada en Mis turnos.`,
          data: { shiftId: r.shift_id },
          email: true,
        });
      }

      const companies = await this.prisma.$queryRaw<{ user_id: string; shift_id: string; title: string; starts_at: Date; filled_slots: number; required_slots: number }[]>`
        UPDATE shifts s SET reminder_sent_at = now()
        FROM companies c
        WHERE c.id = s.company_id AND s.reminder_sent_at IS NULL AND s.filled_slots > 0
          AND s.status IN ('PUBLICADO', 'ABIERTO', 'CUPO_COMPLETO')
          AND s.starts_at > now() AND s.starts_at <= now() + make_interval(mins => ${minutes}::int)
        RETURNING c.user_id, s.id AS shift_id, s.title, s.starts_at, s.filled_slots, s.required_slots`;
      for (const r of companies) {
        void this.notifications.notify({
          userId: r.user_id,
          type: 'TURNO_PROXIMO',
          title: 'Turno próximo a iniciar',
          body: `"${r.title}" empieza a las ${hourLabel(r.starts_at)} con ${r.filled_slots} de ${r.required_slots} personas confirmadas. Desde el detalle del turno puedes registrar llegadas.`,
          data: { shiftId: r.shift_id },
          email: true,
        });
      }

      // Turnos que ya empezaron y tienen al menos una llegada registrada antes de la hora
      await this.prisma.$executeRaw`
        UPDATE shifts SET status = 'EN_CURSO'::"ShiftStatus", started_at = COALESCE(started_at, starts_at), updated_at = now()
        WHERE status IN ('PUBLICADO', 'ABIERTO', 'CUPO_COMPLETO') AND starts_at <= now()
          AND EXISTS (SELECT 1 FROM shift_assignments a WHERE a.shift_id = shifts.id AND a.status = 'EN_CURSO')`;
      return { persons: persons.length, companies: companies.length };
    } catch (e) {
      this.logger.error(`Error enviando avisos de turnos: ${(e as Error).message}`);
      return { persons: 0, companies: 0 };
    } finally {
      this.running = false;
    }
  }
}
