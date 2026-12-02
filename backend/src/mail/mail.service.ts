import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { MailBrand, mailHtml, mailText } from './mail-template';

export interface MailMessage {
  to: string;
  subject: string;
  /** Solo el cuerpo: el saludo y los párrafos. La firma y el diseño los pone `MailService`. */
  text: string;
}

/**
 * Envía correos por SMTP (cualquier proveedor), en texto plano y en HTML con la plantilla de la
 * plataforma (`mail-template.ts`). Sin `SMTP_HOST` —solo se permite fuera de
 * producción— el correo se escribe en el log para poder probar los flujos en local.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;
  private readonly brand: MailBrand;
  /** `false` sin `SMTP_HOST`: los correos solo se escriben en el log. */
  readonly configured: boolean;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    const port = Number(config.get<string>('SMTP_PORT', '587'));
    const user = config.get<string>('SMTP_USER');
    this.from = config.get<string>('MAIL_FROM', 'Nítido <no-reply@localhost>');
    this.brand = {
      appName: config.get<string>('APP_NAME', 'Nítido'),
      appUrl: config.get<string>('APP_URL', '').trim().replace(/\/+$/, ''),
    };
    this.configured = !!host;
    this.transport = host
      ? createTransport({
          host,
          port,
          // 465 es TLS directo; 587 y 25 suben a TLS con STARTTLS.
          secure: port === 465,
          // Un SMTP colgado no debe retener la cola más de lo que dura su candado.
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 30_000,
          auth: user
            ? { user, pass: config.get<string>('SMTP_PASSWORD', '') }
            : undefined,
        })
      : null;
  }

  async send(message: MailMessage): Promise<void> {
    const text = mailText(message.text, this.brand);
    if (!this.transport) {
      this.logger.warn(
        `SMTP sin configurar; el correo no se envió.\nPara: ${message.to}\nAsunto: ${message.subject}\n\n${text}`,
      );
      return;
    }
    await this.transport.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text,
      html: mailHtml(message.subject, message.text, this.brand),
    });
  }
}
