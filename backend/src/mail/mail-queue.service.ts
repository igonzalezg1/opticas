import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MailJob } from './mail-job.entity';
import { MailMessage, MailService } from './mail.service';

export const MAX_MAIL_ATTEMPTS = 5;
const POLL_MS = 10_000;
/** Debe superar lo que tarda un envío (ver los timeouts del transporte en `MailService`). */
const LOCK_SECONDS = 120;
const FIRST_RETRY_MS = 15_000;

type ClaimedJob = Pick<
  MailJob,
  'id' | 'to' | 'subject' | 'text' | 'attempts' | 'expiresAt'
>;

/**
 * Cola de correos sobre Postgres: quien pide un correo solo lo encola y la petición HTTP no
 * espera al SMTP. Un fallo se reintenta con espera creciente. Varias instancias del API pueden
 * vaciar la misma cola: cada correo lo toma una sola (`FOR UPDATE SKIP LOCKED`).
 */
@Injectable()
export class MailQueueService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(MailQueueService.name);
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;
  private rerun = false;
  private stopped = false;

  constructor(
    @InjectRepository(MailJob) private readonly jobs: Repository<MailJob>,
    private readonly mail: MailService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => this.drainInBackground(), POLL_MS);
    this.timer.unref();
    this.drainInBackground();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    await this.running?.catch(() => undefined);
  }

  async enqueue(message: MailMessage, expiresAt?: Date): Promise<void> {
    await this.jobs.insert({ ...message, expiresAt: expiresAt ?? null });
    this.drainInBackground();
  }

  /** Envía todo lo que ya toca. Si ya hay una pasada en curso, se suma a ella. */
  drain(): Promise<void> {
    this.rerun = true;
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private drainInBackground(): void {
    if (this.stopped) return;
    this.drain().catch((error) =>
      this.logger.error(
        'No se pudo procesar la cola de correos',
        error instanceof Error ? error.stack : String(error),
      ),
    );
  }

  private async run(): Promise<void> {
    while (this.rerun) {
      this.rerun = false;
      for (let job = await this.claim(); job; job = await this.claim()) {
        await this.deliver(job);
      }
    }
  }

  private async claim(): Promise<ClaimedJob | null> {
    if (this.stopped) return null;
    const result: unknown = await this.jobs.query(
      `UPDATE "mail_jobs"
          SET "lockedUntil" = now() + make_interval(secs => $1)
        WHERE "id" = (
          SELECT "id" FROM "mail_jobs"
           WHERE "runAt" <= now()
             AND ("lockedUntil" IS NULL OR "lockedUntil" < now())
           ORDER BY "id"
           LIMIT 1
           FOR UPDATE SKIP LOCKED
        )
        RETURNING "id", "to", "subject", "text", "attempts", "expiresAt"`,
      [LOCK_SECONDS],
    );
    // Para un UPDATE el driver de Postgres devuelve `[filas, cuántas]`.
    const [rows] = result as [ClaimedJob[], number];
    return rows[0] ?? null;
  }

  private async deliver(job: ClaimedJob): Promise<void> {
    if (job.expiresAt && job.expiresAt.getTime() <= Date.now()) {
      this.logger.warn(`El correo ${job.id} venció sin poder enviarse`);
      await this.jobs.delete(job.id);
      return;
    }
    try {
      await this.mail.send({
        to: job.to,
        subject: job.subject,
        text: job.text,
      });
      await this.jobs.delete(job.id);
    } catch (error) {
      const attempts = job.attempts + 1;
      const detail = error instanceof Error ? error.message : String(error);
      if (attempts >= MAX_MAIL_ATTEMPTS) {
        this.logger.error(
          `El correo ${job.id} se descartó tras ${attempts} intentos: ${detail}`,
        );
        await this.jobs.delete(job.id);
        return;
      }
      this.logger.warn(
        `Falló el envío del correo ${job.id} (intento ${attempts}): ${detail}`,
      );
      await this.jobs.update(job.id, {
        attempts,
        lastError: detail,
        lockedUntil: null,
        runAt: new Date(Date.now() + FIRST_RETRY_MS * 4 ** (attempts - 1)),
      });
    }
  }
}
