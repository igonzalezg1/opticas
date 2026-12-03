import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { servicesSimulated } from '../common/simulated';
import { mailGreeting } from '../mail/mail-template';
import { MailQueueService } from '../mail/mail-queue.service';
import { MailService } from '../mail/mail.service';
import { Message, MessageChannel } from './message.entity';

export interface OutgoingMessage {
  opticaId: number | null;
  channel: MessageChannel;
  /** Teléfono de 10 dígitos o correo. */
  to: string;
  body: string;
  refType?: string;
  refId?: number;
}

export interface OutgoingEmail extends Omit<OutgoingMessage, 'channel'> {
  subject: string;
  /** A quién va dirigido el saludo. */
  name: string;
}

/**
 * Avisos a pacientes y prospectos. Por ahora todo sale por correo (`email`); WhatsApp y SMS no
 * tienen proveedor contratado y `send` solo los deja en la bitácora `messages` como `simulated`.
 * Nunca lanza: un aviso que no sale no debe tirar la venta o el apartado que lo originó.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  readonly simulated: boolean;

  constructor(
    @InjectRepository(Message) private readonly messages: Repository<Message>,
    private readonly mailQueue: MailQueueService,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.simulated = servicesSimulated(config);
  }

  async send(message: OutgoingMessage): Promise<Message | null> {
    try {
      const saved = await this.messages.save(
        this.messages.create({
          opticaId: message.opticaId,
          channel: message.channel,
          to: message.to,
          body: message.body,
          status: 'simulated',
          refType: message.refType ?? null,
          refId: message.refId ?? null,
        }),
      );
      this.logger.log(
        `[${message.channel} simulado] Para ${message.to}: ${message.body}`,
      );
      return saved;
    } catch (err) {
      this.logger.warn(`No se pudo registrar el aviso: ${String(err)}`);
      return null;
    }
  }

  async email(message: OutgoingEmail): Promise<Message | null> {
    try {
      await this.mailQueue.enqueue({
        to: message.to,
        subject: message.subject,
        text: [mailGreeting(message.name), '', message.body].join('\n'),
      });
      return await this.messages.save(
        this.messages.create({
          opticaId: message.opticaId,
          channel: 'email',
          to: message.to,
          body: message.body,
          status: this.mail.configured ? 'sent' : 'simulated',
          refType: message.refType ?? null,
          refId: message.refId ?? null,
        }),
      );
    } catch (err) {
      this.logger.warn(`No se pudo encolar el correo: ${String(err)}`);
      return null;
    }
  }

  /** Enlace para que el personal mande el mismo texto desde su propio WhatsApp. */
  static whatsappLink(phone: string, body: string): string {
    return `https://wa.me/52${phone}?text=${encodeURIComponent(body)}`;
  }
}
