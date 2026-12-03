import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * La facturación está apagada mientras no haya un proveedor de timbrado (PAC): sin
 * `INVOICING_ENABLED=true` las rutas de facturas responden 404.
 */
@Injectable()
export class InvoicingEnabledGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(): boolean {
    if (this.config.get<string>('INVOICING_ENABLED') !== 'true') {
      throw new NotFoundException();
    }
    return true;
  }
}
