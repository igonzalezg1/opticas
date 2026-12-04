import { Controller, Get, Logger, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { AuthUser } from '../common/auth';
import { CurrentUser } from '../common/auth';
import { OpticaStaff } from '../common/optica-staff';
import { UserRole } from '../users/user.entity';
import { ExportService } from './export.service';

@ApiTags('export')
@Controller('export')
export class ExportController {
  private readonly logger = new Logger(ExportController.name);

  constructor(private readonly exports: ExportService) {}

  /** Solo el dueño. Regresa un boleto para bajar el ZIP desde el navegador. */
  @OpticaStaff(UserRole.Owner)
  @Throttle({ default: { limit: 6, ttl: 3_600_000 } })
  @Post()
  request(@CurrentUser() user: AuthUser) {
    return this.exports.ticket(user.id);
  }

  /** Sin sesión ni cifrado: lo abre el navegador con el boleto en la dirección. */
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Get('download')
  async download(
    @Query('ticket') ticket: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const target = await this.exports.redeem(
      typeof ticket === 'string' ? ticket : '',
    );
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${target.fileName}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    try {
      await this.exports.write(target, res);
      res.end();
    } catch (error) {
      // Los encabezados ya salieron: solo queda cortar para que la descarga se marque incompleta.
      this.logger.warn(
        `La copia de datos de la óptica ${target.opticaId} no terminó: ${String(error)}`,
      );
      res.destroy();
    }
  }
}
