import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '../users/user.entity';
import type { AuthUser } from './auth';
import { JwtAuthGuard, Roles, RolesGuard } from './auth';

/** Rutas de la cuenta de cliente del portal. */
export function CustomerOnly() {
  return applyDecorators(
    ApiBearerAuth(),
    UseGuards(JwtAuthGuard, RolesGuard),
    Roles(UserRole.Customer),
  );
}

/** Los clientes solo tienen su propia cuenta: ese id acota todo lo que ven. */
export function customerOf(user: AuthUser): number {
  return user.id;
}
