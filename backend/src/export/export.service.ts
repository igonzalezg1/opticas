import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Writable } from 'node:stream';
import { DataSource } from 'typeorm';
import { canSignIn, User, UserRole } from '../users/user.entity';
import { EXPORT_TABLES, exportReadme } from './export-tables';
import {
  EXPORT_TICKET_TTL_SECONDS,
  ExportTicketsService,
} from './export-tickets.service';
import { writeExport } from './export-writer';

export interface ExportTarget {
  opticaId: number;
  opticaName: string;
  fileName: string;
}

/** Copia de todos los datos de una óptica, para su dueño. */
@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);

  constructor(
    @InjectDataSource() private readonly data: DataSource,
    private readonly tickets: ExportTicketsService,
  ) {}

  async ticket(userId: number): Promise<{ ticket: string; expiresIn: number }> {
    const user = await this.data
      .getRepository(User)
      .findOneByOrFail({ id: userId });
    return {
      ticket: this.tickets.issue(user.id, user.sessionVersion),
      expiresIn: EXPORT_TICKET_TTL_SECONDS,
    };
  }

  /** La óptica que puede descargar ese boleto; solo su dueño, con la sesión aún vigente. */
  async redeem(ticket: string): Promise<ExportTarget> {
    const claim = this.tickets.redeem(ticket);
    const user = claim
      ? await this.data.getRepository(User).findOne({
          where: { id: claim.userId },
          relations: { optica: true },
        })
      : null;
    if (
      !claim ||
      !user?.optica ||
      user.role !== UserRole.Owner ||
      user.sessionVersion !== claim.sessionVersion ||
      !canSignIn(user)
    ) {
      throw new ForbiddenException(
        'El enlace de descarga venció. Pide la copia otra vez.',
      );
    }
    this.logger.log(
      `Copia de datos de la óptica ${user.optica.id} pedida por el usuario ${user.id}`,
    );
    const day = new Date().toISOString().slice(0, 10);
    return {
      opticaId: user.optica.id,
      opticaName: user.optica.name,
      fileName: `nitido-${user.optica.slug}-${day}.zip`,
    };
  }

  write(target: ExportTarget, out: Writable): Promise<void> {
    const day = new Date().toISOString().slice(0, 10);
    return writeExport(
      this.data,
      out,
      target.opticaId,
      EXPORT_TABLES,
      exportReadme(target.opticaName, day),
    );
  }
}
