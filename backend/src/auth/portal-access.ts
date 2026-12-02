import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '../users/user.entity';
import type { WebClient } from './session-cookie';

export const WRONG_PORTAL = 'WRONG_PORTAL';

/** Cada rol solo entra por su cliente; la app móvil (sin cliente web) es del personal. */
function expectedClient(role: UserRole): WebClient {
  if (role === UserRole.Customer) return 'portal';
  return role === UserRole.Admin ? 'admin' : 'panel';
}

const WHERE: Record<WebClient, string> = {
  portal: 'Esta cuenta es de cliente. Entra desde el portal de Nítido.',
  panel:
    'Esta cuenta es del personal de una óptica. Entra desde el panel de tu óptica.',
  admin:
    'Esta cuenta es de administrador de la plataforma. Entra desde la consola de administrador.',
};

export function assertRightPortal(
  role: UserRole,
  client: WebClient | null,
): void {
  const expected = expectedClient(role);
  if (client === expected || (client === null && expected === 'panel')) return;
  throw new ForbiddenException({
    message: WHERE[expected],
    code: WRONG_PORTAL,
    portal: expected,
  });
}
